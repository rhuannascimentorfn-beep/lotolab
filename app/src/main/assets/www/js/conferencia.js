/*
 * LotoLab — conferência de apostas: custo, chances, acertos e retrospecto.
 *
 * Aposta múltipla: uma aposta de n dezenas equivale a C(n, b) apostas simples
 * de b dezenas (b = a menor aposta da loteria). Com h acertos, quantas dessas
 * apostas simples acertam exatamente k? C(h, k)·C(n − h, b − k). É assim que
 * a CAIXA paga, e é assim que contamos os prêmios aqui. Na Lotomania a aposta
 * é sempre de 50, então cada aposta é uma só e a faixa é o próprio h.
 */
(function (LL) {
  'use strict';
  const M = () => LL.mat;

  function base(j) { return j.aposta[0]; }

  function apostasSimples(j, n) { return M().comb(n, base(j)); }

  function custo(j, n) { return apostasSimples(j, n) * j.preco; }

  /* chance de acertar exatamente h das dezenas sorteadas com uma aposta de n */
  function chanceAcertos(j, n, h) {
    return M().hiper(j.total, n, j.sorteadas, h);
  }

  /* quantos prêmios de cada faixa uma aposta de n dezenas recebe com h acertos */
  function premiosPorAcertos(j, n, h) {
    const b = base(j);
    const r = [];
    for (const k of j.faixas) {
      const qtd = M().comb(h, k) * M().comb(n - h, b - k);
      if (qtd > 0) r.push({ k, qtd });
    }
    return r;
  }

  /* tabela de chances por faixa para o tamanho de aposta n */
  function tabelaChances(j, n) {
    const linhas = j.faixas.map((k) => ({ k, p: chanceAcertos(j, n, k) }));
    let algum = 0;
    for (let h = 0; h <= j.sorteadas; h++) {
      if (premiosPorAcertos(j, n, h).length) algum += chanceAcertos(j, n, h);
    }
    return { linhas, algum };
  }

  function acertos(aposta, sorteio) {
    const s = sorteio instanceof Set ? sorteio : new Set(sorteio);
    let h = 0;
    for (const x of aposta) if (s.has(x)) h++;
    return h;
  }

  /* confere uma aposta contra um concurso; com o detalhe, já traz o valor */
  function conferirConcurso(j, aposta, mes, concurso, detalhe) {
    const n = aposta.length;
    const set = new Set(concurso.d);
    const acertadas = aposta.filter((x) => set.has(x));
    const h = acertadas.length;
    const premios = premiosPorAcertos(j, n, h).map((p) => {
      const faixaN = j.faixas.indexOf(p.k) + 1;
      let unit = null;
      if (detalhe && detalhe.n === concurso.n) {
        const f = detalhe.rateio.find((r) => r.faixa === faixaN);
        if (f) unit = f.premio;
      } else if (j.fixos[p.k] != null) unit = j.fixos[p.k];
      return { k: p.k, faixa: faixaN, qtd: p.qtd, unit, total: unit != null ? unit * p.qtd : null };
    });
    let mesAcertou = false, premioMes = null;
    if (j.temMes && mes && concurso.mes === mes) {
      mesAcertou = true;
      const qtd = apostasSimples(j, n);
      let unit = j.premioMes;
      if (detalhe && detalhe.n === concurso.n) {
        const f = detalhe.rateio.find((r) => r.faixa === j.faixas.length + 1);
        if (f && f.premio) unit = f.premio;
      }
      premioMes = { qtd, unit, total: unit * qtd };
    }
    const somaConhecida = premios.every((p) => p.total != null);
    const total = premios.reduce((s, p) => s + (p.total || 0), 0) + (premioMes ? premioMes.total : 0);
    return {
      concurso: concurso.n, data: concurso.data, h, acertadas, premios, mesAcertou, premioMes,
      premiado: premios.length > 0 || mesAcertou, total, totalExato: somaConhecida
    };
  }

  /* como a aposta teria se saído em cada concurso de "lista" */
  function retrospecto(j, aposta, mes, lista) {
    const n = aposta.length;
    const porAcertos = new Array(j.sorteadas + 1).fill(0);
    const premiosFaixa = {};
    for (const k of j.faixas) premiosFaixa[k] = 0;
    let melhor = -1, melhores = [], ultimoPremio = null, concursosPremiados = 0, mesesAcertados = 0;
    const set = new Set(aposta);
    for (const c of lista) {
      let h = 0;
      for (const x of c.d) if (set.has(x)) h++;
      porAcertos[h]++;
      const pr = premiosPorAcertos(j, n, h);
      for (const p of pr) premiosFaixa[p.k] += p.qtd;
      const mesOk = j.temMes && mes && c.mes === mes;
      if (mesOk) mesesAcertados++;
      if (pr.length || mesOk) { concursosPremiados++; ultimoPremio = { n: c.n, data: c.data, h, mes: mesOk }; }
      if (h > melhor) { melhor = h; melhores = [c]; } else if (h === melhor) melhores.push(c);
    }
    const T = lista.length;
    const faixas = j.faixas.map((k) => ({
      k, vezes: porAcertos[k], esperado: T * chanceAcertos(j, n, k), premios: premiosFaixa[k]
    }));
    return {
      T, porAcertos, faixas, concursosPremiados, mesesAcertados, ultimoPremio,
      melhor, melhores: melhores.slice(-5).reverse(), vezesMelhor: melhores.length
    };
  }

  /* estrutura da aposta comparada com apostas do mesmo tamanho feitas ao acaso */
  function estrutura(j, aposta, ultimo) {
    const n = aposta.length;
    return j.metricas.map((nome) => {
      const v = LL.analise.metrica(j, nome, aposta, ultimo ? ultimo.d : null);
      if (v == null) return null;
      const teo = LL.analise.teorica(j, nome, n);
      const [lo, hi] = M().faixaCentral(teo.p, teo.inicio, 0.9);
      const pc = M().percentil(teo.p, teo.inicio, v);
      return { nome, valor: v, lo, hi, percentil: pc, tipico: v >= lo && v <= hi, media: teo.media };
    }).filter(Boolean);
  }

  LL.conferencia = {
    base, apostasSimples, custo, chanceAcertos, premiosPorAcertos, tabelaChances,
    acertos, conferirConcurso, retrospecto, estrutura
  };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
