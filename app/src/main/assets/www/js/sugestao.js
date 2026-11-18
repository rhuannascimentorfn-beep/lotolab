/*
 * LotoLab — sugestão do dia.
 *
 * Uma aposta sugerida por concurso (na Lotofácil, um por dia), sorteada ao acaso
 * com os filtros padrão do Gerador. A semente é o número do concurso: a
 * sugestão sai sempre a mesma, em qualquer aparelho, e fica decidida antes do
 * resultado (o único dado usado é o concurso anterior, para o filtro de
 * repetidas). A que o app mostrou fica guardada, para o placar não mudar se a
 * regra mudar numa versão futura.
 *
 * O placar dos últimos 10 concursos compara os acertos com o que uma aposta
 * qualquer faria — é para ver como as sugestões se saíram, não uma promessa.
 */
(function (LL) {
  'use strict';
  const CHAVE = 'sugestoes';
  const GUARDAR = 40;            // concursos guardados por loteria

  /* FNV-1a: transforma "lotofacil:3828" num número para a semente */
  function hash(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h;
  }

  function calcular(j, n, anterior) {
    const b = j.aposta[0];
    const rnd = LL.mat.semente(hash('lotolab:' + j.id + ':' + n));
    const r = LL.gerador.gerar(j, { n: b, quantidade: 1, filtros: LL.gerador.filtrosPadrao(j, b), ultimo: anterior || null }, rnd);
    const x = r.jogos[0];
    return x ? { dezenas: x.dezenas, mes: x.mes || 0 } : null;
  }

  /* sugestão para o concurso n (o próximo ou um que já saiu) */
  function doConcurso(jogoId, n) {
    const j = LL.LOTERIAS[jogoId];
    const g = LL.dados.guarda;
    const todas = g.ler(CHAVE, {}) || {};
    const daLoteria = todas[jogoId] || {};
    const guardada = daLoteria[n];
    if (guardada && Array.isArray(guardada.dezenas) && !LL.jogos.validar(j, guardada.dezenas, guardada.mes)) return guardada;
    const h = LL.dados.historico(jogoId);
    const anterior = h[n - 1 - h[0].n];
    const s = calcular(j, n, anterior && anterior.n === n - 1 ? anterior : null);
    if (s) {
      daLoteria[n] = s;
      const chaves = Object.keys(daLoteria).map(Number).sort((a, b) => b - a);
      for (const k of chaves.slice(GUARDAR)) delete daLoteria[k];
      todas[jogoId] = daLoteria;
      g.gravar(CHAVE, todas);
    }
    return s;
  }

  const proximo = (jogoId) => LL.dados.ultimoNumero(jogoId) + 1;

  /* como as sugestões dos últimos `qtd` concursos teriam se saído */
  function placar(jogoId, qtd) {
    qtd = qtd || 10;
    const j = LL.LOTERIAS[jogoId];
    const h = LL.dados.historico(jogoId);
    const ult = h[h.length - 1].n;
    const linhas = [];
    for (let n = ult; n > ult - qtd && n > h[0].n; n--) {
      const c = h[n - h[0].n];
      const s = doConcurso(jogoId, n);
      if (!s) continue;
      const det = LL.dados.detalheGuardado(jogoId, n);
      const r = LL.conferencia.conferirConcurso(j, s.dezenas, s.mes, c, det || null);
      linhas.push({ c, s, r });
    }
    const b = j.aposta[0];
    const tab = LL.conferencia.tabelaChances(j, b);
    const soma = linhas.reduce((t, x) => t + x.r.h, 0);
    // desvio-padrão da média de acertos (hipergeométrica): o tamanho normal da flutuação
    const N = j.total, K = j.sorteadas;
    const variancia = b * (K / N) * (1 - K / N) * (N - b) / (N - 1);
    return {
      margem: linhas.length ? 2 * Math.sqrt(variancia / linhas.length) : 0,
      linhas,
      media: linhas.length ? soma / linhas.length : 0,
      esperadoAcertos: b * j.sorteadas / j.total,
      premiadas: linhas.filter((x) => x.r.premiado).length,
      esperadoPremiadas: linhas.length * tab.algum,
      melhor: linhas.reduce((m, x) => Math.max(m, x.r.h), 0)
    };
  }

  LL.sugestao = { doConcurso, proximo, placar, calcular };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
