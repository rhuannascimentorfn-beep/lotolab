/*
 * LotoLab — gerador de apostas com filtros de estrutura.
 *
 * Sorteia apostas ao acaso e descarta as que fogem dos filtros (soma, pares,
 * repetidas...). Isso NÃO muda a chance de ganhar: toda combinação tem a mesma
 * probabilidade. O filtro só faz a aposta se parecer com os resultados comuns.
 * Para deixar isso à vista, o gerador mede quanto do universo os filtros
 * deixam passar — nas combinações possíveis e nos sorteios que já aconteceram.
 * Se os dois números são parecidos, o filtro não "sabe" nada sobre o sorteio.
 */
(function (LL) {
  'use strict';
  const M = () => LL.mat;

  const MASSA_PADRAO = 0.9;

  /* filtros que já vêm ligados, com a faixa onde caem 90% das apostas ao acaso */
  function filtrosPadrao(j, n) {
    const f = {};
    for (const nome of j.metricas) {
      const teo = LL.analise.teorica(j, nome, n);
      const [lo, hi] = M().faixaCentral(teo.p, teo.inicio, MASSA_PADRAO);
      const limites = [teo.inicio, teo.inicio + teo.p.length - 1];
      f[nome] = { ativo: true, min: lo, max: hi, limites };
    }
    return f;
  }

  function passa(j, filtros, dezenas, anterior) {
    for (const nome of Object.keys(filtros)) {
      const f = filtros[nome];
      if (!f.ativo) continue;
      const v = LL.analise.metrica(j, nome, dezenas, anterior);
      if (v == null) continue;
      if (v < f.min || v > f.max) return false;
    }
    return true;
  }

  /* fração das apostas de n dezenas, feitas ao acaso, que passam nos filtros */
  function cobertura(j, n, filtros, ultimo, amostras) {
    const rnd = M().semente(20261112);
    const total = amostras || 12000;
    const prev = ultimo ? new Set(ultimo.d) : null;
    let ok = 0;
    for (let i = 0; i < total; i++) {
      if (passa(j, filtros, M().amostra(j.universo, n, rnd), prev)) ok++;
    }
    return ok / total;
  }

  /* fração dos sorteios reais que passariam (só faz sentido com n = dezenas sorteadas) */
  function coberturaHistorica(j, filtros, h, periodo) {
    const ini = periodo > 0 && periodo < h.length ? h.length - periodo : 1;
    let ok = 0, T = 0;
    for (let i = Math.max(1, ini); i < h.length; i++) {
      T++;
      if (passa(j, filtros, h[i].d, h[i - 1].d)) ok++;
    }
    return T ? ok / T : 0;
  }

  function sobreposicao(a, b) {
    const s = new Set(b);
    let c = 0;
    for (const x of a) if (s.has(x)) c++;
    return c;
  }

  /*
   * cfg: { n, quantidade, fixas:[...], excluidas:[...], filtros, mes (0 = sortear), ultimo }
   * Devolve { jogos:[{dezenas, mes}], pedidos, tentativas, aviso }
   */
  function gerar(j, cfg, rnd) {
    rnd = rnd || M().aleatorio();
    const n = cfg.n;
    const fixas = (cfg.fixas || []).slice().sort((a, b) => a - b);
    const excl = new Set(cfg.excluidas || []);
    const livres = j.universo.filter((x) => !excl.has(x) && !fixas.includes(x));
    const faltam = n - fixas.length;
    if (faltam < 0) return { jogos: [], aviso: `Há ${fixas.length} dezenas fixas para uma aposta de ${n}.` };
    if (livres.length < faltam) return { jogos: [], aviso: 'Sobraram poucas dezenas livres: tire algumas exclusões.' };
    const prev = cfg.ultimo ? new Set(cfg.ultimo.d) : null;
    const jogos = [];
    const vistos = new Set((cfg.evitar || []).map((d) => d.join('-')));
    let tentativas = 0;
    const limite = 400000;
    const inicio = Date.now();
    while (jogos.length < cfg.quantidade && tentativas < limite && Date.now() - inicio < 1500) {
      // junta alguns candidatos válidos e fica com o que menos repete os já escolhidos
      const candidatos = [];
      while (candidatos.length < (jogos.length ? 8 : 1) && tentativas < limite) {
        tentativas++;
        const d = fixas.concat(M().amostra(livres, faltam, rnd)).sort((a, b) => a - b);
        const chave = d.join('-');
        if (vistos.has(chave)) continue;
        if (!passa(j, cfg.filtros || {}, d, prev)) continue;
        candidatos.push(d);
      }
      if (!candidatos.length) break;
      let melhor = candidatos[0], nota = Infinity;
      for (const c of candidatos) {
        const pior = jogos.reduce((m, g) => Math.max(m, sobreposicao(c, g.dezenas)), 0);
        if (pior < nota) { nota = pior; melhor = c; }
      }
      vistos.add(melhor.join('-'));
      const mes = j.temMes ? (cfg.mes || 1 + Math.floor(rnd() * 12)) : 0;
      jogos.push({ dezenas: melhor, mes });
    }
    let aviso = '';
    if (jogos.length < cfg.quantidade) {
      aviso = jogos.length
        ? `Só deu para montar ${jogos.length} de ${cfg.quantidade}: os filtros estão apertados demais.`
        : 'Nenhuma aposta passa em todos os filtros. Afrouxe algum deles.';
    }
    return { jogos, pedidos: cfg.quantidade, tentativas, aviso };
  }

  LL.gerador = { MASSA_PADRAO, filtrosPadrao, passa, cobertura, coberturaHistorica, gerar };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
