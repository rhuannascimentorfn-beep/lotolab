/*
 * LotoLab — a matemática por trás das telas.
 *
 * Tudo aqui é exato quando dá para ser exato: chances de cada faixa
 * (hipergeométrica), distribuição da soma e da maior sequência (contagem por
 * programação dinâmica) e o teste qui-quadrado de uniformidade, já corrigido
 * para sorteio sem reposição (as dezenas de um mesmo concurso não se repetem,
 * então a variância é menor que a do qui-quadrado de livro).
 */
(function (LL) {
  'use strict';

  /* ---------- combinatória ---------- */
  function comb(n, k) {
    if (k < 0 || k > n) return 0;
    k = Math.min(k, n - k);
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return r < 9e15 ? Math.round(r) : r;   // tira o 3268759,9999 do ponto flutuante
  }

  /* P(X = k): população N com K "marcados", amostra de n sem reposição */
  function hiper(N, K, n, k) {
    if (k < 0 || k > n || k > K || n - k > N - K) return 0;
    return (comb(K, k) * comb(N - K, n - k)) / comb(N, n);
  }

  function distHiper(N, K, n) {
    const p = [];
    for (let k = 0; k <= n; k++) p.push(hiper(N, K, n, k));
    return p;
  }

  /* ---------- soma de k números distintos de um conjunto ---------- */
  const cacheSoma = new Map();
  function distSoma(valores, k) {
    const chave = valores.length + ':' + valores[0] + ':' + k;
    if (cacheSoma.has(chave)) return cacheSoma.get(chave);
    const ord = valores.slice().sort((a, b) => a - b);
    const min = ord.slice(0, k).reduce((s, v) => s + v, 0);
    const max = ord.slice(-k).reduce((s, v) => s + v, 0);
    let res;
    if (ord.length * k * (max + 1) <= 4e7) {
      // linhas[j][s] = quantos subconjuntos de j números somam s
      const linhas = [];
      for (let j = 0; j <= k; j++) linhas.push(new Float64Array(max + 1));
      linhas[0][0] = 1;
      for (const v of ord) {
        for (let j = k; j >= 1; j--) {
          const de = linhas[j - 1], para = linhas[j];
          for (let s = max; s >= v; s--) if (de[s - v]) para[s] += de[s - v];
        }
      }
      const total = comb(ord.length, k);
      const p = new Float64Array(max - min + 1);
      for (let s = min; s <= max; s++) p[s - min] = linhas[k][s] / total;
      res = { min, max, p };
    } else {
      // grande demais para contar: normal com a variância exata da amostra sem reposição
      const N = ord.length;
      const mu = ord.reduce((s, v) => s + v, 0) / N;
      const s2 = ord.reduce((s, v) => s + (v - mu) * (v - mu), 0) / N;
      const media = k * mu, dp = Math.sqrt((k * s2 * (N - k)) / (N - 1));
      const p = new Float64Array(max - min + 1);
      for (let s = min; s <= max; s++) p[s - min] = normalCdf((s + 0.5 - media) / dp) - normalCdf((s - 0.5 - media) / dp);
      res = { min, max, p };
    }
    cacheSoma.set(chave, res);
    return res;
  }

  /* ---------- maior sequência de consecutivos em k números de 1..N ---------- */
  const cacheSeq = new Map();
  function distMaiorSequencia(N, k) {
    const chave = N + ':' + k;
    if (cacheSeq.has(chave)) return cacheSeq.get(chave);
    // ate(r) = quantas escolhas de k posições em N têm todas as sequências <= r
    const ate = (r) => {
      // estado: [usados][tamanho da sequência atual]
      let atual = [];
      for (let j = 0; j <= k; j++) atual.push(new Float64Array(r + 1));
      atual[0][0] = 1;
      for (let pos = 0; pos < N; pos++) {
        const prox = [];
        for (let j = 0; j <= k; j++) prox.push(new Float64Array(r + 1));
        for (let j = 0; j <= k; j++) {
          for (let c = 0; c <= r; c++) {
            const v = atual[j][c];
            if (!v) continue;
            prox[j][0] += v;                                   // posição vazia
            if (j < k && c < r) prox[j + 1][c + 1] += v;       // marca e alonga a sequência
          }
        }
        atual = prox;
      }
      let s = 0;
      for (let c = 0; c <= r; c++) s += atual[k][c];
      return s;
    };
    const total = comb(N, k);
    const p = new Float64Array(k + 1);
    let anterior = 0;
    for (let r = 1; r <= k; r++) {
      const g = ate(r);
      p[r] = (g - anterior) / total;
      anterior = g;
      if (anterior >= total * (1 - 1e-12)) break;
    }
    cacheSeq.set(chave, p);
    return p;
  }

  /* ---------- normal e qui-quadrado ---------- */
  function normalCdf(z) {
    // Abramowitz-Stegun 7.1.26 via erf
    const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t *
      Math.exp(-(z * z) / 2);
    return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
  }

  function lnGamma(x) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x;
    const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j++) ser += c[j] / ++y;
    return -tmp + Math.log((2.5066282746310005 * ser) / x);
  }

  /* Q(a, x): gama incompleta superior regularizada */
  function gamaQ(a, x) {
    if (x <= 0) return 1;
    if (x < a + 1) {
      let soma = 1 / a, termo = soma, ap = a;
      for (let n = 0; n < 500; n++) {
        ap += 1; termo *= x / ap; soma += termo;
        if (Math.abs(termo) < Math.abs(soma) * 1e-14) break;
      }
      return 1 - soma * Math.exp(-x + a * Math.log(x) - lnGamma(a));
    }
    let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
    for (let i = 1; i < 500; i++) {
      const an = -i * (i - a);
      b += 2;
      d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
      c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-14) break;
    }
    return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
  }

  function quiQuadradoP(x, gl) {
    return gamaQ(gl / 2, x / 2);
  }

  /*
   * Teste de uniformidade das frequências.
   * T concursos, d dezenas por concurso, N dezenas possíveis. Cada contagem
   * tem variância T·p·(1−p) e as contagens são negativamente correlacionadas
   * (somam T·d). Projetando no subespaço de soma zero, a estatística correta é
   *   X² = Σ(O−E)² · (N−1) / (T·p·(1−p)·N),  com N−1 graus de liberdade.
   */
  function testeUniformidade(contagens, T, d) {
    const N = contagens.length;
    const p = d / N;
    const E = T * p;
    let soma = 0;
    for (const o of contagens) soma += (o - E) * (o - E);
    const x2 = (soma * (N - 1)) / (T * p * (1 - p) * N);
    const gl = N - 1;
    return { x2, gl, p: quiQuadradoP(x2, gl) };
  }

  /* qui-quadrado clássico (categorias independentes, ex.: mês da sorte) */
  function testeCategorias(contagens, esperadas) {
    let x2 = 0;
    for (let i = 0; i < contagens.length; i++) {
      x2 += ((contagens[i] - esperadas[i]) ** 2) / esperadas[i];
    }
    const gl = contagens.length - 1;
    return { x2, gl, p: quiQuadradoP(x2, gl) };
  }

  /* ---------- distribuições discretas: resumo ---------- */
  function mediaDist(p, inicio) {
    let m = 0;
    for (let i = 0; i < p.length; i++) m += (i + inicio) * p[i];
    return m;
  }

  /* Faixa central que deixa no máximo (1 − massa)/2 de cada lado. */
  function faixaCentral(p, inicio, massa) {
    const cauda = (1 - massa) / 2;
    let acc = 0, lo = 0;
    while (lo < p.length - 1 && acc + p[lo] <= cauda) { acc += p[lo]; lo++; }
    acc = 0;
    let hi = p.length - 1;
    while (hi > lo && acc + p[hi] <= cauda) { acc += p[hi]; hi--; }
    return [lo + inicio, hi + inicio];
  }

  function percentil(p, inicio, valor) {
    let acc = 0;
    for (let i = 0; i < p.length && i + inicio < valor; i++) acc += p[i];
    const meio = valor - inicio >= 0 && valor - inicio < p.length ? p[valor - inicio] / 2 : 0;
    return Math.max(0, Math.min(1, acc + meio));
  }

  /* ---------- sorteio aleatório ---------- */
  function aleatorio() {
    const c = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto : null;
    if (!c) return Math.random;
    const buf = new Uint32Array(256);
    let i = buf.length;
    return function () {
      if (i >= buf.length) { c.getRandomValues(buf); i = 0; }
      return buf[i++] / 4294967296;
    };
  }

  function semente(s) {
    // mulberry32: sequência reproduzível, usada nos testes
    let a = s >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* k elementos distintos de lista, em ordem crescente */
  function amostra(lista, k, rnd) {
    const a = lista.slice();
    for (let i = 0; i < k; i++) {
      const j = i + Math.floor(rnd() * (a.length - i));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a.slice(0, k).sort((x, y) => x - y);
  }

  LL.mat = {
    comb, hiper, distHiper, distSoma, distMaiorSequencia,
    normalCdf, quiQuadradoP, testeUniformidade, testeCategorias,
    mediaDist, faixaCentral, percentil, aleatorio, semente, amostra
  };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
