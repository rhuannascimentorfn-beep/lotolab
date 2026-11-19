/*
 * LotoLab — avaliação de uma aposta (nota de 0 a 10).
 *
 * A chance de ganhar é igual para toda aposta do mesmo tamanho, então a nota
 * NÃO mede chance. Ela mede duas coisas reais:
 *
 *  1. Formato (metade da nota): o quanto a aposta se parece com apostas e
 *     sorteios comuns. Para cada medida (pares, soma, repetidas, moldura,
 *     primos, maior sequência) calcula a probabilidade de uma aposta ao acaso
 *     ser tão extrema quanto esta, pelas distribuições exatas. Até 10% de
 *     ponta é normal (nota cheia); abaixo disso a nota cai. A medida mais
 *     fora do comum vale metade da nota de formato.
 *
 *  2. Divisão do prêmio (outra metade): padrões que muita gente joga fazem o
 *     prêmio, se sair, ser dividido com mais gente. Sequências, progressões (05-10-15-20),
 *     linhas ou colunas inteiras do volante, só números até 31 (datas) e
 *     resultado antigo copiado. "Padrão" quer dizer: menos de 2% das apostas
 *     ao acaso teriam aquilo — medido simulando apostas ao acaso.
 */
(function (LL) {
  'use strict';
  const M = () => LL.mat;
  const RARO = 0.02;             // abaixo disso é padrão de gente, não acaso
  const AMOSTRAS = 3000;

  /* maior progressão aritmética (passo 2 ou mais) dentro da aposta */
  function maiorProgressao(d) {
    const s = new Set(d);
    let melhor = { tam: 0, passo: 0, ini: 0 };
    for (let i = 0; i < d.length; i++) {
      for (let k = i + 1; k < d.length; k++) {
        const passo = d[k] - d[i];
        if (passo < 2 || s.has(d[i] - passo)) continue;     // só começa do primeiro termo
        let tam = 2, x = d[k];
        while (s.has(x + passo)) { tam++; x += passo; }
        if (tam > melhor.tam) melhor = { tam, passo, ini: d[i] };
      }
    }
    return melhor;
  }

  /* linhas e colunas do volante que a aposta preenche inteiras */
  function linhasDoVolante(j) {
    if (j._linhas) return j._linhas;
    const cols = j.colunasVolante, ov = j.ordemVolante;
    const linhas = [];
    for (let r = 0; r * cols < ov.length; r++) linhas.push({ tipo: 'linha', num: r + 1, dezenas: ov.slice(r * cols, r * cols + cols) });
    const nLin = Math.ceil(ov.length / cols);
    for (let c = 0; c < cols; c++) {
      const col = [];
      for (let r = 0; r < nLin; r++) if (ov[r * cols + c] != null) col.push(ov[r * cols + c]);
      linhas.push({ tipo: 'coluna', num: c + 1, dezenas: col });
    }
    j._linhas = linhas;
    return linhas;
  }
  function linhasCheias(j, d) {
    const s = new Set(d);
    return linhasDoVolante(j).filter((l) => l.dezenas.every((x) => s.has(x)));
  }

  const ateTrintaUm = (d) => d.filter((x) => x >= 1 && x <= 31).length;

  /* o que uma aposta ao acaso de n dezenas costuma ter (simulado uma vez por loteria e tamanho) */
  const cacheSim = new Map();
  function simulacao(j, n) {
    const chave = j.id + ':' + n;
    if (cacheSim.has(chave)) return cacheSim.get(chave);
    const rnd = M().semente(4091 + n);
    const prog = [], lin = [], datas = [];
    for (let i = 0; i < AMOSTRAS; i++) {
      const d = M().amostra(j.universo, n, rnd).sort((a, b) => a - b);
      prog.push(maiorProgressao(d).tam);
      lin.push(linhasCheias(j, d).length);
      datas.push(ateTrintaUm(d));
    }
    const r = { prog, lin, datas };
    cacheSim.set(chave, r);
    return r;
  }
  /* fração das apostas ao acaso com valor >= v */
  const caudaSim = (lista, v) => lista.filter((x) => x >= v).length / lista.length;

  /* probabilidade de uma aposta ao acaso ser tão extrema quanto v (as duas pontas) */
  function pontaTeorica(teo, v) {
    const i = v - teo.inicio;
    let baixo = 0, alto = 0;
    for (let k = 0; k < teo.p.length; k++) {
      if (k <= i) baixo += teo.p[k];
      if (k >= i) alto += teo.p[k];
    }
    return Math.min(1, 2 * Math.min(baixo, alto));
  }

  /*
   * j: loteria; dezenas: a aposta; ultimo: concurso mais recente (para repetidas);
   * historico: lista de concursos (para resultado copiado e retrospecto).
   */
  function avaliar(j, dezenas, ultimo, historico) {
    const d = dezenas.map(Number).sort((a, b) => a - b);
    const n = d.length;
    const tipicos = LL.gerador.filtrosPadrao(j, n);

    // ---------- 1. formato ----------
    const medidas = j.metricas.map((nome) => {
      const valor = LL.analise.metrica(j, nome, d, ultimo ? ultimo.d : null);
      if (valor == null) return null;
      const teo = LL.analise.teorica(j, nome, n);
      const ponta = pontaTeorica(teo, valor);
      const nota = ponta >= 0.1 ? 10 : 10 * ponta / 0.1;
      return { nome, valor, ponta, nota, tipico: [tipicos[nome].min, tipicos[nome].max], ok: ponta >= 0.1 };
    }).filter(Boolean);
    // a medida mais fora do comum pesa metade: 14 seguidas não se compensa com pares normais
    const media = medidas.reduce((s, m) => s + m.nota, 0) / (medidas.length || 1);
    const pior = medidas.reduce((s, m) => Math.min(s, m.nota), 10);
    const notaFormato = (media + pior) / 2;

    // ---------- 2. divisão do prêmio ----------
    const sim = simulacao(j, n);
    const alertas = [];
    const seq = LL.analise.metrica(j, 'sequencia', d);
    const teoSeq = LL.analise.teorica(j, 'sequencia', n);
    const caudaSeq = teoSeq.p.slice(Math.max(0, seq - teoSeq.inicio)).reduce((a, b) => a + b, 0);
    if (seq >= 3 && caudaSeq < RARO) {
      alertas.push({ tipo: 'sequencia', peso: 4, texto: `${seq} números seguidos: sequência é dos desenhos mais jogados.` });
    }
    const prog = maiorProgressao(d);
    if (prog.tam >= 3 && caudaSim(sim.prog, prog.tam) < RARO) {
      const termos = Array.from({ length: prog.tam }, (_, i) => prog.ini + i * prog.passo);
      alertas.push({ tipo: 'progressao', peso: 4, texto: `Progressão de ${prog.tam} números de ${prog.passo} em ${prog.passo} (${termos.map((x) => String(x).padStart(2, '0')).join('-')}): é um desenho que muita gente joga.` });
    }
    const cheias = linhasCheias(j, d);
    if (cheias.length && caudaSim(sim.lin, cheias.length) < RARO) {
      alertas.push({ tipo: 'linhas', peso: Math.min(5, 2 + cheias.length), texto: `${cheias.length === 1 ? 'Uma' : cheias.length} ${cheias.length === 1 ? (cheias[0].tipo === 'linha' ? 'linha inteira' : 'coluna inteira') : 'linhas ou colunas inteiras'} do volante (${cheias.map((l) => `${l.tipo} ${l.num}`).join(', ')}): marcar o volante em fileira é comum.` });
    }
    if (j.max > 31) {
      const ate31 = ateTrintaUm(d);
      if (ate31 === n && caudaSim(sim.datas, ate31) < RARO) {
        alertas.push({ tipo: 'datas', peso: 3, texto: 'Todos os números vão até 31: parece data (aniversário, casamento). Muita gente joga assim, e o prêmio sairia dividido com mais gente.' });
      }
    }
    const copiado = [];
    if (historico && n >= j.sorteadas) {
      const s = new Set(d);
      for (const c of historico) if (c.d.every((x) => s.has(x))) copiado.push(c);
    }
    if (copiado.length) {
      const c = copiado[copiado.length - 1];
      alertas.push({ tipo: 'copia', peso: 3, texto: `${n === j.sorteadas ? 'É o resultado' : 'Contém o resultado inteiro'} do concurso ${c.n.toLocaleString('pt-BR')}. Repetir resultado antigo é comum, e a chance de esse resultado sair de novo é a mesma de qualquer outro.` });
    }
    const notaDivisao = Math.max(0, 10 - alertas.reduce((s, a) => s + a.peso, 0));

    const nota = Math.round((notaFormato + notaDivisao) / 2 * 10) / 10;
    return {
      dezenas: d, n, nota,
      veredito: nota >= 8 ? 'boa' : nota >= 6 ? 'razoavel' : 'fraca',
      formato: { nota: Math.round(notaFormato * 10) / 10, medidas },
      divisao: { nota: notaDivisao, alertas },
      copiado: copiado.map((c) => c.n),
      chance: LL.conferencia.chanceAcertos(j, n, j.faixas[0])
    };
  }

  LL.avaliacao = { avaliar, maiorProgressao, linhasCheias };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
