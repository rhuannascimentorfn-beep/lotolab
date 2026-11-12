/*
 * LotoLab — de onde vêm os concursos.
 *
 * 1. O histórico completo viaja dentro do app (dados/sementes.js, gerado por
 *    ferramentas/atualizar-base.mjs). O app abre e já mostra tudo, sem internet.
 * 2. Ao abrir (e no botão Atualizar) o app pergunta à API pública da CAIXA qual
 *    é o último concurso e baixa só os que faltam. Esses ficam no aparelho
 *    (localStorage), poucos KB.
 * 3. O detalhe de um concurso (rateio, ganhadores, estimativa) vem da mesma
 *    API e fica guardado para os últimos concursos vistos.
 *
 * No APK as chamadas à CAIXA passam pelo código nativo (MainActivity); no
 * navegador vão direto — a API responde com Access-Control-Allow-Origin: *.
 */
(function (LL) {
  'use strict';

  const API = 'https://servicebus2.caixa.gov.br/portaldeloterias/api/';
  const PREFIXO = 'lotolab.v4.';
  const DIA0 = Date.UTC(1990, 0, 1);
  const MAX_DETALHES = 40;

  /* ---------- armazenamento que nunca derruba o app ---------- */
  const guarda = {
    ler(chave, padrao) {
      try {
        const v = localStorage.getItem(PREFIXO + chave);
        return v == null ? padrao : JSON.parse(v);
      } catch (e) { return padrao; }
    },
    gravar(chave, valor) {
      try { localStorage.setItem(PREFIXO + chave, JSON.stringify(valor)); return true; } catch (e) { return false; }
    },
    apagar(chave) {
      try { localStorage.removeItem(PREFIXO + chave); } catch (e) { /* nada */ }
    }
  };

  /* ---------- datas ---------- */
  function isoDeBr(br) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(br || '').trim());
    return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
  }
  function isoDeDia(dia) {
    return new Date(DIA0 + dia * 86400000).toISOString().slice(0, 10);
  }
  function diaDeIso(iso) {
    const [a, m, d] = iso.split('-').map(Number);
    return Math.round((Date.UTC(a, m - 1, d) - DIA0) / 86400000);
  }

  function mesDeNome(nome) {
    const limpo = String(nome || '').replace(/\u0000/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
    if (!limpo) return 0;
    // até o concurso 207 a CAIXA manda o mês como número ("2"), depois pelo nome
    if (/^\d{1,2}$/.test(limpo)) { const m = Number(limpo); return m >= 1 && m <= 12 ? m : 0; }
    const i = LL.MESES.findIndex((m) => m && m.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() === limpo);
    return i > 0 ? i : 0;
  }

  /* ---------- resposta da CAIXA -> formato do app ---------- */
  function normalizar(jogoId, a) {
    const j = LL.LOTERIAS[jogoId];
    const n = Number(a && a.numero);
    if (!Number.isInteger(n) || n < 1) throw new Error('resposta sem número de concurso');
    const d = (a.listaDezenas || []).map(Number).sort((x, y) => x - y);
    if (d.length !== j.sorteadas || d.some((x) => !Number.isInteger(x) || x < j.min || x > j.max) ||
        new Set(d).size !== d.length) {
      throw new Error(`concurso ${n} veio com dezenas incompletas`);
    }
    const data = isoDeBr(a.dataApuracao);
    if (!data) throw new Error(`concurso ${n} veio sem data`);
    const mes = j.temMes ? mesDeNome(a.nomeTimeCoracaoMesSorte) : 0;
    const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
    return {
      n, data, d, mes,
      ordem: (a.dezenasSorteadasOrdemSorteio || []).map(Number),
      acumulado: !!a.acumulado,
      rateio: (a.listaRateioPremio || []).map((f) => ({
        faixa: Number(f.faixa), desc: String(f.descricaoFaixa || ''),
        ganhadores: num(f.numeroDeGanhadores), premio: num(f.valorPremio)
      })),
      ganhadoresLocais: (a.listaMunicipioUFGanhadores || []).map((g) => ({
        cidade: String(g.municipio || '').trim(), uf: String(g.uf || '').trim(), qtd: num(g.ganhadores)
      })),
      proximo: {
        n: num(a.numeroConcursoProximo) || n + 1,
        data: isoDeBr(a.dataProximoConcurso),
        estimativa: num(a.valorEstimadoProximoConcurso)
      },
      arrecadado: num(a.valorArrecadado),
      acumuladoProximo: num(a.valorAcumuladoProximoConcurso),
      especial: num(a.valorAcumuladoConcursoEspecial),
      local: String(a.localSorteio || '').trim(),
      cidade: String(a.nomeMunicipioUFSorteio || '').trim()
    };
  }

  /* ---------- sementes (histórico que vem no app) ---------- */
  function decodificarSemente(jogoId) {
    const raiz = (typeof window !== 'undefined' ? window : globalThis).LL_SEMENTES;
    const s = raiz && raiz.jogos && raiz.jogos[jogoId];
    if (!s) return [];
    const j = LL.LOTERIAS[jogoId];
    const largura = 2 * j.sorteadas;
    const lista = [];
    for (let i = 0, n = s.primeiro; n <= s.ultimo; i++, n++) {
      const dia = parseInt(s.datas.substr(i * 3, 3), 36);
      const bloco = s.nums.substr(i * largura, largura);
      const d = [];
      for (let k = 0; k < largura; k += 2) d.push(Number(bloco.substr(k, 2)));
      lista.push({ n, data: isoDeDia(dia), d, mes: s.meses ? s.meses.charCodeAt(i) - 65 : 0 });
    }
    return lista;
  }

  function sementeInfo(jogoId) {
    const raiz = (typeof window !== 'undefined' ? window : globalThis).LL_SEMENTES;
    return raiz && raiz.jogos && raiz.jogos[jogoId];
  }

  /* ---------- histórico em memória ---------- */
  const cache = {};

  function historico(jogoId) {
    if (cache[jogoId]) return cache[jogoId];
    const base = decodificarSemente(jogoId);
    const ultimoBase = base.length ? base[base.length - 1].n : 0;
    const delta = guarda.ler('delta.' + jogoId, { c: [] });
    const extras = [];
    for (const c of delta.c || []) {
      if (c[0] <= ultimoBase) continue;          // o app novo já trouxe esse concurso
      const d = [];
      for (let k = 0; k < c[2].length; k += 2) d.push(Number(c[2].substr(k, 2)));
      extras.push({ n: c[0], data: c[1], d, mes: c[3] || 0 });
    }
    extras.sort((a, b) => a.n - b.n);
    // só entra o que continua a sequência, sem buraco
    let esperado = ultimoBase + 1;
    for (const e of extras) {
      if (e.n !== esperado) break;
      base.push(e);
      esperado++;
    }
    if ((delta.c || []).some((c) => c[0] <= ultimoBase)) {
      guarda.gravar('delta.' + jogoId, { c: (delta.c || []).filter((c) => c[0] > ultimoBase) });
    }
    cache[jogoId] = base;
    return base;
  }

  function anexar(jogoId, novos) {
    const delta = guarda.ler('delta.' + jogoId, { c: [] });
    const ja = new Set((delta.c || []).map((c) => c[0]));
    for (const r of novos) {
      if (ja.has(r.n)) continue;
      delta.c.push([r.n, r.data, r.d.map((x) => String(x).padStart(2, '0')).join(''), r.mes || 0]);
    }
    delta.c.sort((a, b) => a[0] - b[0]);
    guarda.gravar('delta.' + jogoId, delta);
    delete cache[jogoId];
  }

  function ultimoNumero(jogoId) {
    const h = historico(jogoId);
    return h.length ? h[h.length - 1].n : 0;
  }

  /* ---------- detalhes guardados ---------- */
  function guardarDetalhe(jogoId, det) {
    const todos = guarda.ler('det.' + jogoId, {});
    todos[det.n] = det;
    const chaves = Object.keys(todos).map(Number).sort((a, b) => b - a);
    for (const k of chaves.slice(MAX_DETALHES)) delete todos[k];
    guarda.gravar('det.' + jogoId, todos);
  }

  function detalheGuardado(jogoId, n) {
    const todos = guarda.ler('det.' + jogoId, {});
    if (todos[n]) return todos[n];
    const s = sementeInfo(jogoId);
    if (s && s.detalhe && s.detalhe.n === n) return s.detalhe;
    return null;
  }

  /* detalhe do concurso mais recente que o app conhece */
  function ultimoDetalhe(jogoId) {
    const todos = guarda.ler('det.' + jogoId, {});
    const s = sementeInfo(jogoId);
    let melhor = s && s.detalhe ? s.detalhe : null;
    for (const k of Object.keys(todos)) {
      if (!melhor || todos[k].n > melhor.n) melhor = todos[k];
    }
    return melhor;
  }

  /* ---------- rede ---------- */
  async function buscarJson(url, tentativas) {
    let erro;
    for (let t = 0; t < (tentativas || 2); t++) {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const relogio = ctl ? setTimeout(() => ctl.abort(), 12000) : null;
      try {
        const r = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store', signal: ctl && ctl.signal });
        if (!r.ok) throw new Error('a CAIXA respondeu ' + r.status);
        return await r.json();
      } catch (e) {
        erro = e && e.name === 'AbortError' ? new Error('a CAIXA demorou para responder') : e;
        await new Promise((ok) => setTimeout(ok, 400 * (t + 1)));
      } finally {
        if (relogio) clearTimeout(relogio);
      }
    }
    throw erro;
  }

  async function detalhe(jogoId, n) {
    const ja = detalheGuardado(jogoId, n);
    if (ja) return ja;
    const j = LL.LOTERIAS[jogoId];
    const det = normalizar(jogoId, await buscarJson(API + j.slug + '/' + n));
    guardarDetalhe(jogoId, det);
    return det;
  }

  const emAndamento = {};

  /* Traz os concursos que faltam. Nunca rejeita: devolve { novos, erro }. */
  function sincronizar(jogoId, aoProgredir) {
    if (emAndamento[jogoId]) return emAndamento[jogoId];
    const j = LL.LOTERIAS[jogoId];
    const tarefa = (async () => {
      const estado = guarda.ler('sinc', {});
      try {
        const ultimo = normalizar(jogoId, await buscarJson(API + j.slug));
        guardarDetalhe(jogoId, ultimo);
        const local = ultimoNumero(jogoId);
        const faltam = [];
        for (let n = local + 1; n < ultimo.n; n++) faltam.push(n);
        const obtidos = new Map();
        obtidos.set(ultimo.n, ultimo);
        let feitos = 0, falhou = null;
        const total = faltam.length;
        if (aoProgredir && total) aoProgredir(0, total);
        let cursor = 0;
        const trabalhador = async () => {
          while (cursor < faltam.length && !falhou) {
            const n = faltam[cursor++];
            try {
              obtidos.set(n, normalizar(jogoId, await buscarJson(API + j.slug + '/' + n, 3)));
            } catch (e) { falhou = falhou || e; }
            feitos++;
            if (aoProgredir) aoProgredir(feitos, total);
          }
        };
        await Promise.all([trabalhador(), trabalhador(), trabalhador(), trabalhador()]);
        // guarda a parte contínua (sem buraco) do que chegou
        const novos = [];
        for (let n = local + 1; n <= ultimo.n && obtidos.has(n); n++) novos.push(obtidos.get(n));
        if (novos.length) anexar(jogoId, novos);
        estado[jogoId] = { em: new Date().toISOString(), ultimo: ultimoNumero(jogoId), erro: falhou ? String(falhou.message || falhou) : '' };
        guarda.gravar('sinc', estado);
        return { novos: novos.length, ultimo: ultimoNumero(jogoId), erro: estado[jogoId].erro };
      } catch (e) {
        const msg = String((e && e.message) || e);
        estado[jogoId] = Object.assign({}, estado[jogoId] || {}, { tentativa: new Date().toISOString(), erro: msg });
        guarda.gravar('sinc', estado);
        return { novos: 0, ultimo: ultimoNumero(jogoId), erro: msg };
      }
    })();
    emAndamento[jogoId] = tarefa;
    tarefa.finally(() => { delete emAndamento[jogoId]; });
    return tarefa;
  }

  function estadoSinc(jogoId) {
    return guarda.ler('sinc', {})[jogoId] || null;
  }

  function geradoEm() {
    const raiz = (typeof window !== 'undefined' ? window : globalThis).LL_SEMENTES;
    return raiz ? raiz.geradoEm : '';
  }

  LL.dados = {
    API, guarda, normalizar, historico, ultimoNumero, ultimoDetalhe, detalhe, detalheGuardado,
    sincronizar, estadoSinc, isoDeBr, isoDeDia, diaDeIso, mesDeNome, geradoEm,
    _limparCache() { for (const k of Object.keys(cache)) delete cache[k]; }
  };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
