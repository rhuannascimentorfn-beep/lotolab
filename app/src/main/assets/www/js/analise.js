/*
 * LotoLab — estatística descritiva do histórico.
 *
 * Tudo que aparece em "Estatísticas" sai daqui, sempre lado a lado com o que
 * o acaso puro produziria (a distribuição teórica). É essa comparação que
 * separa estudo de palpite: se o observado cai dentro do esperado, o
 * histórico não carrega informação sobre o próximo sorteio.
 */
(function (LL) {
  'use strict';
  const M = () => LL.mat;

  const METRICAS = {
    pares: { nome: 'Pares', curto: 'pares', explica: 'Quantas dezenas são pares.' },
    soma: { nome: 'Soma', curto: 'soma', explica: 'Soma de todas as dezenas.' },
    repetidas: { nome: 'Repetidas', curto: 'repetidas', explica: 'Quantas dezenas repetem o concurso anterior.' },
    moldura: { nome: 'Moldura', curto: 'na moldura', explica: 'Quantas dezenas estão na borda do volante (16 das 25).' },
    primos: { nome: 'Primos', curto: 'primos', explica: 'Quantas dezenas são números primos.' },
    sequencia: { nome: 'Maior sequência', curto: 'seguidas', explica: 'Maior trecho de dezenas consecutivas (07-08-09 conta 3).' }
  };

  /* valor de uma métrica para um conjunto ordenado de dezenas */
  function metrica(j, nome, dezenas, anterior) {
    switch (nome) {
      case 'pares': return dezenas.reduce((s, x) => s + (x % 2 === 0 ? 1 : 0), 0);
      case 'soma': return dezenas.reduce((s, x) => s + x, 0);
      case 'primos': return dezenas.reduce((s, x) => s + (j.primosSet.has(x) ? 1 : 0), 0);
      case 'moldura': return dezenas.reduce((s, x) => s + (j.molduraSet.has(x) ? 1 : 0), 0);
      case 'repetidas': {
        if (!anterior) return null;
        const prev = anterior instanceof Set ? anterior : new Set(anterior);
        return dezenas.reduce((s, x) => s + (prev.has(x) ? 1 : 0), 0);
      }
      case 'sequencia': {
        let maior = dezenas.length ? 1 : 0, atual = 1;
        for (let i = 1; i < dezenas.length; i++) {
          atual = dezenas[i] === dezenas[i - 1] + 1 ? atual + 1 : 1;
          if (atual > maior) maior = atual;
        }
        return maior;
      }
      default: return null;
    }
  }

  function todasMetricas(j, dezenas, anterior) {
    const r = {};
    for (const m of j.metricas) r[m] = metrica(j, m, dezenas, anterior);
    return r;
  }

  /* distribuição teórica de uma métrica para k dezenas escolhidas ao acaso */
  const cacheTeorica = new Map();
  function teorica(j, nome, k) {
    const chave = j.id + ':' + nome + ':' + k;
    if (cacheTeorica.has(chave)) return cacheTeorica.get(chave);
    const N = j.total;
    let r;
    switch (nome) {
      case 'pares': r = { inicio: 0, p: M().distHiper(N, j.pares.length, k) }; break;
      case 'primos': r = { inicio: 0, p: M().distHiper(N, j.primos.length, k) }; break;
      case 'moldura': r = { inicio: 0, p: M().distHiper(N, j.moldura.length, k) }; break;
      case 'repetidas': r = { inicio: 0, p: M().distHiper(N, j.sorteadas, k) }; break;
      case 'soma': { const s = M().distSoma(j.universo, k); r = { inicio: s.min, p: Array.from(s.p) }; break; }
      case 'sequencia': { const p = Array.from(M().distMaiorSequencia(N, k)); r = { inicio: 0, p }; break; }
      default: r = { inicio: 0, p: [1] };
    }
    r.media = M().mediaDist(r.p, r.inicio);
    cacheTeorica.set(chave, r);
    return r;
  }

  function recorte(h, periodo) {
    return periodo > 0 && periodo < h.length ? h.slice(h.length - periodo) : h;
  }

  /* ---------- frequência ---------- */
  function frequencias(j, h, periodo) {
    const lista = recorte(h, periodo);
    const T = lista.length;
    const cont = new Array(j.total).fill(0);
    for (const c of lista) for (const x of c.d) cont[x - j.min]++;
    const p = j.sorteadas / j.total;
    const E = T * p;
    const dp = Math.sqrt(T * p * (1 - p));
    const linhas = j.universo.map((x, i) => ({
      dezena: x, vezes: cont[i], pct: T ? cont[i] / T : 0, z: dp ? (cont[i] - E) / dp : 0
    }));
    return { T, esperado: E, dp, pEsperado: p, linhas, teste: M().testeUniformidade(cont, T, j.sorteadas) };
  }

  /* ---------- atraso e sequência atual (sempre o histórico inteiro) ---------- */
  function atrasos(j, h) {
    const T = h.length;
    const ultimaVez = new Array(j.total).fill(-1);
    const maior = new Array(j.total).fill(0);
    for (let i = 0; i < T; i++) {
      for (const x of h[i].d) {
        const k = x - j.min;
        const lacuna = i - ultimaVez[k] - 1;      // concursos sem sair antes deste
        if (lacuna > maior[k]) maior[k] = lacuna;
        ultimaVez[k] = i;
      }
    }
    const seguidas = new Array(j.total).fill(0);
    for (let k = 0; k < j.total; k++) {
      const x = k + j.min;
      for (let i = T - 1; i >= 0; i--) {
        if (h[i].d.includes(x)) seguidas[k]++; else break;
      }
    }
    const p = j.sorteadas / j.total;
    return {
      p,
      linhas: j.universo.map((x, k) => {
        const atual = ultimaVez[k] < 0 ? T : T - 1 - ultimaVez[k];
        return {
          dezena: x, atual, maior: Math.max(maior[k], atual), seguidas: seguidas[k],
          ultimo: ultimaVez[k] >= 0 ? h[ultimaVez[k]].n : null,
          chance: Math.pow(1 - p, atual)         // chance de um atraso desse tamanho, por acaso
        };
      })
    };
  }

  /* ---------- estrutura dos sorteios: observado x teórico ---------- */
  function estrutura(j, h, periodo, nome) {
    const ini = periodo > 0 && periodo < h.length ? h.length - periodo : 0;
    const valores = [];
    for (let i = ini; i < h.length; i++) {
      const anterior = i > 0 ? h[i - 1].d : null;
      const v = metrica(j, nome, h[i].d, anterior);
      if (v != null) valores.push(v);
    }
    const teo = teorica(j, nome, j.sorteadas);
    const media = valores.reduce((s, v) => s + v, 0) / (valores.length || 1);
    return { nome, valores, n: valores.length, media, teorica: teo, classes: classes(nome, valores, teo) };
  }

  /* agrupa em classes legíveis (a soma vira faixas de 5, 10, 20...) */
  function classes(nome, valores, teo) {
    const cont = new Map();
    let largura = 1, lo, hi;
    const [a, b] = M().faixaCentral(teo.p, teo.inicio, 0.998);
    if (nome === 'soma') {
      const passos = [5, 10, 20, 25, 50, 100];
      largura = passos.find((s) => (b - a) / s <= 14) || 100;
      lo = Math.floor(a / largura) * largura;
      hi = Math.ceil((b + 1) / largura) * largura - 1;
    } else {
      lo = a; hi = b;
    }
    const ultimaClasse = Math.floor((hi - lo) / largura);
    const chaveDe = (v) => lo + Math.max(0, Math.min(ultimaClasse, Math.floor((v - lo) / largura))) * largura;
    for (const v of valores) {
      const c = chaveDe(v);
      cont.set(c, (cont.get(c) || 0) + 1);
    }
    const lista = [];
    for (let c = lo; c <= hi; c += largura) {
      let pt = 0;
      const ate = c + largura - 1;
      for (let v = c; v <= ate; v++) {
        const i = v - teo.inicio;
        if (i >= 0 && i < teo.p.length) pt += teo.p[i];
      }
      // as pontas absorvem a cauda (o que ficou antes de lo e depois de hi)
      if (c === lo) for (let v = teo.inicio; v < lo; v++) pt += teo.p[v - teo.inicio] || 0;
      if (c + largura > hi) for (let v = hi + 1; v < teo.inicio + teo.p.length; v++) pt += teo.p[v - teo.inicio] || 0;
      const pontaBaixa = c === lo && teo.inicio < lo;
      const pontaAlta = c + largura > hi && teo.inicio + teo.p.length - 1 > hi;
      let rotulo = largura === 1 ? String(c) : `${c}–${ate}`;
      if (pontaBaixa) rotulo = '≤' + (largura === 1 ? c : ate);
      if (pontaAlta) rotulo = '≥' + c;
      lista.push({
        de: c, ate, rotulo, vezes: cont.get(c) || 0,
        pct: valores.length ? (cont.get(c) || 0) / valores.length : 0, esperado: pt,
        pontaBaixa, pontaAlta
      });
    }
    return { largura, lista };
  }

  /* ---------- mês da sorte (Dia de Sorte) ---------- */
  function meses(h, periodo) {
    const lista = recorte(h, periodo).filter((c) => c.mes >= 1 && c.mes <= 12);
    const cont = new Array(12).fill(0);
    for (const c of lista) cont[c.mes - 1]++;
    const E = lista.length / 12;
    return {
      T: lista.length, esperado: E,
      linhas: cont.map((v, i) => ({ mes: i + 1, vezes: v, pct: lista.length ? v / lista.length : 0 })),
      teste: M().testeCategorias(cont, new Array(12).fill(E))
    };
  }

  LL.analise = { METRICAS, metrica, todasMetricas, teorica, recorte, frequencias, atrasos, estrutura, meses };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
