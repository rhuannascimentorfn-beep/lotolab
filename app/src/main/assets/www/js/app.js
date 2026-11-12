/*
 * LotoLab — as telas.
 *
 * Cinco abas (Resultado, Estatísticas, Gerador, Conferir, Meus jogos) para a
 * loteria escolhida no topo. Cada aba é desenhada por uma função render*() a
 * partir do estado; os toques chegam por delegação (data-acao).
 */
(function (LL) {
  'use strict';
  const F = LL.fmt, D = LL.dados, A = LL.analise, C = LL.conferencia, G = LL.gerador, J = LL.jogos;
  const $ = (s, r) => (r || document).querySelector(s);
  const ABAS = ['resultado', 'estatisticas', 'gerador', 'conferir', 'jogos'];
  const PERIODOS = [[50, 'Últimos 50'], [100, '100'], [500, '500'], [0, 'Todos']];

  const ICO = {
    copiar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>',
    salvar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6.5 3.5h11a1 1 0 0 1 1 1V21l-6.5-4.2L5.5 21V4.5a1 1 0 0 1 1-1z"/></svg>',
    excluir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    conferir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.5 9.5"/></svg>',
    seta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    alerta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="9"/></svg>',
    vazio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M6.5 3.5h11a1 1 0 0 1 1 1V21l-6.5-4.2L5.5 21V4.5a1 1 0 0 1 1-1z"/></svg>'
  };

  /* ---------------- estado ---------------- */
  const pref = D.guarda.ler('pref', {});
  const estado = {
    loteria: LL.LOTERIAS[pref.loteria] ? pref.loteria : 'lotofacil',
    aba: ABAS.includes(pref.aba) ? pref.aba : 'resultado',
    periodo: PERIODOS.some((p) => p[0] === pref.periodo) ? pref.periodo : 0,
    metrica: null,
    ordem: { campo: 'dezena', dir: 1 },
    selDezena: null,
    selClasse: null,
    selMes: null,
    tabelaEstrutura: false,
    anteriores: 10,
    sinc: {},                 // por loteria: { rodando, feitos, total, erro }
    ger: {},
    conf: {},
    digitar: false,
    filtroJogos: 'todas',
    novidades: D.guarda.ler('novidades', 0)
  };
  const lot = () => LL.LOTERIAS[estado.loteria];
  const dz = (n) => String(n).padStart(2, '0');
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const tentouDetalhe = new Set();

  /* "ESPAÇO DA SORTE" -> "Espaço da Sorte"; "SÃO PAULO, SP" -> "São Paulo, SP" */
  function nomeProprio(s) {
    const t = String(s || '').trim();
    if (/^canal eletr[oô]nico$/i.test(t)) return 'Internet (canal eletrônico)';
    return t.toLowerCase().split(/(\s+|,\s*|\/)/).map((p, i) => {
      if (/^[a-zà-ú]{2}$/i.test(p) && /^(sp|rj|mg|es|pr|sc|rs|ms|mt|go|df|ba|se|al|pe|pb|rn|ce|pi|ma|pa|ap|am|rr|ro|ac|to)$/.test(p) && i > 0) return p.toUpperCase();
      if (i > 0 && /^(da|de|do|das|dos|e)$/.test(p)) return p;
      return p ? p[0].toUpperCase() + p.slice(1) : p;
    }).join('');
  }
  const lugar = (g) => F.esc(nomeProprio(g.cidade)) + (g.uf && g.uf !== '--' && !/canal/i.test(g.cidade) ? '/' + F.esc(g.uf) : '') + (g.qtd > 1 ? ` (${g.qtd})` : '');

  function salvarPref() {
    D.guarda.gravar('pref', { loteria: estado.loteria, aba: estado.aba, periodo: estado.periodo });
  }

  /* ---------------- peças ---------------- */
  function bolas(dezenas, opcoes) {
    const o = opcoes || {};
    const acertos = o.acertos ? new Set(o.acertos) : null;
    return `<div class="bolas ${o.tam || ''}">${dezenas.map((n) =>
      `<span class="bola${acertos && !acertos.has(n) ? ' vazia' : ''}">${dz(n)}</span>`).join('')}</div>`;
  }

  function passo(acao, valor, min, max, mini) {
    return `<div class="passo${mini ? ' mini' : ''}" role="group">
      <button type="button" data-acao="${acao}" data-delta="-1" ${valor <= min ? 'disabled' : ''} aria-label="Menos">−</button>
      <output>${valor}</output>
      <button type="button" data-acao="${acao}" data-delta="1" ${valor >= max ? 'disabled' : ''} aria-label="Mais">+</button>
    </div>`;
  }

  function nomeFaixaN(j, faixaN) {
    if (j.temMes && faixaN === j.faixas.length + 1) return 'Mês de Sorte';
    const k = j.faixas[faixaN - 1];
    return k == null ? 'Faixa ' + faixaN : LL.nomeFaixa(j, k);
  }

  function textoAposta(j, dezenas, mes) {
    return `${j.nome}: ${dezenas.map(dz).join(' ')}${j.temMes && mes ? ' · Mês de Sorte: ' + LL.MESES[mes] : ''}`;
  }

  function descrevePremios(c) {
    if (!c.premiado) return 'sem prêmio';
    const partes = c.premios.map((p) => (p.qtd > 1 ? `${F.int(p.qtd)} × ` : '') + LL.nomeFaixa(lot(), p.k));
    if (c.mesAcertou) partes.push((c.premioMes.qtd > 1 ? `${F.int(c.premioMes.qtd)} × ` : '') + 'Mês de Sorte');
    let s = partes.join(' + ');
    if (c.total) s += ` · ${c.totalExato ? '' : 'a partir de '}${F.moeda(c.total)}`;
    return s;
  }

  /* ---------------- topo ---------------- */
  function renderLoterias() {
    $('#loterias').innerHTML = LL.ORDEM.map((id) => {
      const j = LL.LOTERIAS[id];
      return `<button type="button" class="chip-loteria cor-${id}" data-acao="loteria" data-id="${id}" aria-pressed="${id === estado.loteria}"><i></i>${j.nome}</button>`;
    }).join('');
    const ativo = $('#loterias [aria-pressed="true"]');
    if (ativo && ativo.scrollIntoView) ativo.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function renderStatus() {
    const j = lot();
    const s = estado.sinc[j.id] || {};
    const info = D.estadoSinc(j.id);
    const btn = $('#btnAtualizar');
    btn.classList.toggle('girando', !!s.rodando);
    let txt;
    if (s.rodando) {
      txt = s.total ? `Baixando concursos… ${s.feitos}/${s.total}` : 'Consultando a CAIXA…';
    } else if (info && info.erro && !(info.em && info.tentativa && info.em > info.tentativa)) {
      txt = 'Sem conexão · dados até ' + F.dataCurta(D.historico(j.id).slice(-1)[0].data);
    } else if (info && info.em) {
      txt = 'Atualizado ' + F.quando(info.em);
    } else {
      txt = 'Dados até ' + F.data(D.historico(j.id).slice(-1)[0].data);
    }
    $('#statusTopo').textContent = txt;
  }

  function atualizarContador() {
    const el = $('#contadorJogos');
    el.hidden = !estado.novidades;
    el.textContent = estado.novidades > 9 ? '9+' : String(estado.novidades);
  }

  /* ---------------- navegação ---------------- */
  function mostrarAba(aba, rolarTopo) {
    estado.aba = aba;
    for (const b of document.querySelectorAll('.aba')) b.setAttribute('aria-selected', String(b.dataset.aba === aba));
    for (const id of ABAS) $('#s-' + id).hidden = id !== aba;
    if (aba === 'jogos' && estado.novidades) {
      estado.novidades = 0;
      D.guarda.gravar('novidades', 0);
      atualizarContador();
    }
    renderAtual();
    salvarPref();
    if (rolarTopo) window.scrollTo(0, 0);
  }

  function renderAtual() {
    document.documentElement.dataset.loteria = estado.loteria;
    renderStatus();
    ({ resultado: renderResultado, estatisticas: renderEstatisticas, gerador: renderGerador,
      conferir: renderConferir, jogos: renderJogos })[estado.aba]();
  }

  function trocarLoteria(id) {
    if (!LL.LOTERIAS[id] || id === estado.loteria) return;
    estado.loteria = id;
    estado.selDezena = null; estado.selClasse = null; estado.selMes = null;
    estado.metrica = null; estado.anteriores = 10; estado.digitar = false;
    renderLoterias();
    renderAtual();
    salvarPref();
    const info = D.estadoSinc(id);
    // passa na CAIXA se esta loteria não foi conferida há mais de 10 minutos
    if (!info || !info.em || Date.now() - new Date(info.em).getTime() > 600000) sincronizar(id);
  }

  /* ================= RESULTADO ================= */
  function renderResultado() {
    const j = lot();
    const h = D.historico(j.id);
    const ult = h[h.length - 1];
    const det0 = D.ultimoDetalhe(j.id);
    const det = det0 && det0.n === ult.n ? det0 : null;
    if (!det && !tentouDetalhe.has(j.id + ult.n)) {
      tentouDetalhe.add(j.id + ult.n);
      D.detalhe(j.id, ult.n).then(() => { if (estado.aba === 'resultado' && lot() === j) renderResultado(); }).catch(() => {});
    }

    const rateio = det ? det.rateio.map((f) => `<tr>
        <td>${nomeFaixaN(j, f.faixa)}</td>
        <td class="d">${f.ganhadores ? F.int(f.ganhadores) : '—'}</td>
        <td class="d">${f.ganhadores ? F.moeda(f.premio) : (f.faixa === 1 ? 'acumulou' : '—')}</td></tr>`).join('') : '';
    const locais = det && det.ganhadoresLocais.length
      ? `<p class="ganhadores-locais"><b>Ganhadores da faixa principal:</b> ${det.ganhadoresLocais.map(lugar).join(', ')}</p>` : '';

    const cartaoUltimo = `<article class="cartao" style="order:1">
      <div class="concurso-cab">
        <div><span class="sobre-titulo">Concurso ${F.int(ult.n)}</span><h2>${cap(F.dataLonga(ult.data))}</h2></div>
        ${det ? (det.acumulado ? '<span class="selo warn">Acumulou</span>' : '<span class="selo ok">Saiu a faixa principal</span>') : ''}
      </div>
      ${bolas(ult.d, { tam: 'g' })}
      ${j.temMes ? `<div class="mes-sorte">Mês de Sorte <b>${LL.MESES[ult.mes] || '—'}</b></div>` : ''}
      ${det ? `<div class="rolagem-x"><table class="tabela">
        <thead><tr><th>Faixa</th><th class="d">Ganhadores</th><th class="d">Prêmio</th></tr></thead>
        <tbody>${rateio}</tbody></table></div>
        ${locais}
        <p class="nota">Arrecadação ${F.moeda(det.arrecadado)}${det.local ? ' · Sorteio no ' + F.esc(nomeProprio(det.local)) + (det.cidade ? ', ' + F.esc(nomeProprio(det.cidade)) : '') : ''}</p>`
        : '<p class="nota">Premiação deste concurso ainda não carregada. Toque em atualizar quando houver conexão.</p>'}
    </article>`;

    const prox = det && det.proximo;
    const hoje = new Date().toISOString().slice(0, 10);
    const cartaoProximo = prox && prox.data ? `<article class="cartao" style="order:2">
      <span class="sobre-titulo">Próximo concurso · ${F.int(prox.n)}</span>
      <div><div class="valor-grande">${prox.estimativa ? F.moedaCurta(prox.estimativa) : '—'}</div>
      <p class="sub">Estimativa de prêmio · sorteio ${F.diaSemana(prox.data)}, ${F.data(prox.data)}</p></div>
      ${prox.data < hoje ? `<p class="faixa-aviso">${ICO.alerta.replace('<svg', '<svg width="16" height="16"')}Este sorteio já passou. Toque em atualizar para buscar o resultado.</p>` : ''}
      ${det.acumuladoProximo ? `<p class="nota">Valor já acumulado para a faixa principal: ${F.moeda(det.acumuladoProximo)}.</p>` : ''}
    </article>` : '';

    // seus jogos que valem para este concurso
    const meus = J.listar().filter((g) => g.jogo === j.id && J.inicio(g) <= ult.n);
    let cartaoMeus = '';
    if (meus.length) {
      const confs = meus.map((g) => ({ g, c: C.conferirConcurso(j, g.dezenas, g.mes, ult, det) }));
      const premiados = confs.filter((x) => x.c.premiado);
      const total = premiados.reduce((s, x) => s + x.c.total, 0);
      cartaoMeus = `<article class="cartao" style="order:3">
        <div class="cartao-topo"><div><span class="sobre-titulo">Seus jogos neste concurso</span>
          <h2>${F.plural(meus.length, 'aposta conferida', 'apostas conferidas')}</h2></div>
          ${premiados.length ? `<span class="selo ok">${ICO.ok}${F.plural(premiados.length, 'premiada', 'premiadas')}</span>` : '<span class="selo">sem prêmio</span>'}</div>
        ${confs.slice(0, 4).map((x) => `<div>${bolas(x.g.dezenas, { tam: 'p', acertos: x.c.acertadas })}
          <p class="sub" style="margin-top:4px">${x.c.h} acertos${x.c.mesAcertou ? ' + mês' : ''} · ${descrevePremios(x.c)}</p></div>`).join('')}
        ${premiados.length && total ? `<p class="texto">Total em prêmios: <b>${F.moeda(total)}</b></p>` : ''}
        <button type="button" class="btn texto" data-acao="ir-aba" data-aba="jogos">Ver Meus jogos ${ICO.seta}</button>
      </article>`;
    }

    // concursos anteriores
    const anteriores = h.slice(Math.max(0, h.length - 1 - estado.anteriores), h.length - 1).reverse();
    const cartaoAnteriores = `<article class="cartao" style="order:4">
      <div class="cartao-topo"><div><span class="sobre-titulo">Concursos anteriores</span><h2>Resultados</h2></div></div>
      <div class="lista-concursos">${anteriores.map((c) => `
        <button type="button" class="linha-concurso" data-acao="abrir-concurso" data-n="${c.n}" aria-label="Concurso ${c.n}">
          <span class="quem"><b class="num">${F.int(c.n)}</b>${F.diaSemana(c.data)}, ${F.data(c.data)}${j.temMes ? ' · ' + (LL.MESES[c.mes] || '') : ''}</span>
          <span class="dezenas-texto">${c.d.map(dz).join(' ')}</span>${ICO.seta}
        </button>`).join('')}</div>
      <div class="acoes">
        ${h.length - 1 > estado.anteriores ? '<button type="button" class="btn pequeno" data-acao="mais-anteriores">Mostrar mais 10</button>' : ''}
        <form class="acoes" data-form="ir-concurso" style="margin-left:auto">
          <input class="entrada num" name="n" type="number" inputmode="numeric" min="1" max="${ult.n}" placeholder="Nº do concurso" style="width:150px;height:32px" aria-label="Número do concurso">
          <button class="btn pequeno" type="submit">Abrir</button>
        </form>
      </div>
    </article>`;

    const cartaoRegras = `<details class="cartao" style="order:5">
      <summary style="cursor:pointer;font-weight:650">Preços e chances da ${j.nome}</summary>
      ${tabelaRegras(j)}
    </details>`;

    $('#s-resultado').innerHTML = `<div class="duas">
      <div class="coluna">${cartaoUltimo}${cartaoAnteriores}</div>
      <div class="coluna">${cartaoProximo}${cartaoMeus}${cartaoRegras}${rodape()}</div>
    </div>`;
  }

  function tabelaRegras(j) {
    const linhas = [];
    for (let n = j.aposta[0]; n <= j.aposta[1]; n++) {
      linhas.push(`<tr><td class="num">${n}</td><td class="d">${F.int(C.apostasSimples(j, n))}</td>
        <td class="d">${F.moeda(C.custo(j, n))}</td><td class="d">${F.umEm(C.chanceAcertos(j, n, j.faixas[0]))}</td></tr>`);
    }
    const fixos = j.faixas.filter((k) => j.fixos[k] != null).map((k) => `${LL.nomeFaixa(j, k)}: ${F.moeda(j.fixos[k])}`);
    return `<p class="texto">${j.descricao}</p>
      <div class="rolagem-x"><table class="tabela">
        <thead><tr><th>Dezenas</th><th class="d">Apostas</th><th class="d">Preço</th><th class="d">${F.esc(LL.nomeFaixa(j, j.faixas[0]))}</th></tr></thead>
        <tbody>${linhas.join('')}</tbody></table></div>
      <p class="nota">Prêmios fixos: ${fixos.length ? fixos.join(' · ') : 'nenhum'}${j.temMes ? ` · Mês de Sorte: ${F.moeda(j.premioMes)}` : ''}. As demais faixas dividem o valor arrecadado entre os ganhadores. Preços da CAIXA conferidos em 12/11/2026.</p>`;
  }

  function rodape() {
    return `<p class="rodape" style="order:9">Fonte dos resultados: Loterias CAIXA. App independente, sem vínculo com a CAIXA.<br>
      Loteria é jogo de azar: nenhum método aumenta a chance de acerto. Proibido para menores de 18 anos.</p>`;
  }

  /* ---------- detalhe de um concurso (painel) ---------- */
  function conteudoConcurso(j, c, det, carregando) {
    const meus = J.listar().filter((g) => g.jogo === j.id && J.inicio(g) <= c.n);
    return `<p class="sub">${cap(F.dataLonga(c.data))}</p>
      ${bolas(c.d, { tam: 'g' })}
      ${j.temMes ? `<div class="mes-sorte">Mês de Sorte <b>${LL.MESES[c.mes] || '—'}</b></div>` : ''}
      ${det && det.ordem.length ? `<p class="nota">Ordem do sorteio: ${det.ordem.map(dz).join(' · ')}</p>` : ''}
      ${det ? `<div class="rolagem-x"><table class="tabela">
          <thead><tr><th>Faixa</th><th class="d">Ganhadores</th><th class="d">Prêmio</th></tr></thead>
          <tbody>${det.rateio.map((f) => `<tr><td>${nomeFaixaN(j, f.faixa)}</td><td class="d">${f.ganhadores ? F.int(f.ganhadores) : '—'}</td>
            <td class="d">${f.ganhadores ? F.moeda(f.premio) : '—'}</td></tr>`).join('')}</tbody></table></div>
          ${det.ganhadoresLocais.length ? `<p class="ganhadores-locais"><b>Ganhadores da faixa principal:</b> ${det.ganhadoresLocais.map(lugar).join(', ')}</p>` : ''}
          <p class="nota">Arrecadação ${F.moeda(det.arrecadado)} · ${det.acumulado ? 'acumulou' : 'saiu a faixa principal'}</p>`
        : `<p class="nota">${carregando ? 'Buscando a premiação na CAIXA…' : 'Sem conexão: a premiação deste concurso não pôde ser carregada.'}</p>`}
      ${meus.length ? `<hr class="separa"><span class="sobre-titulo">Seus jogos</span>${meus.map((g) => {
        const r = C.conferirConcurso(j, g.dezenas, g.mes, c, det);
        return `<div>${bolas(g.dezenas, { tam: 'p', acertos: r.acertadas })}<p class="sub" style="margin-top:4px">${r.h} acertos · ${descrevePremios(r)}</p></div>`;
      }).join('')}` : ''}`;
  }

  function abrirConcurso(n) {
    const j = lot();
    const h = D.historico(j.id);
    const c = h[n - h[0].n];
    if (!c || c.n !== n) { toast(`O concurso ${F.int(n)} não existe na ${j.nome}.`); return; }
    const det = D.detalheGuardado(j.id, n);
    abrirFolha(`${j.nome} · concurso ${F.int(n)}`, conteudoConcurso(j, c, det, !det));
    if (!det) {
      D.detalhe(j.id, n).then((d) => {
        if (folhaAberta === 'concurso-' + j.id + '-' + n) $('#folhaCorpo').innerHTML = conteudoConcurso(j, c, d, false);
      }).catch(() => {
        if (folhaAberta === 'concurso-' + j.id + '-' + n) $('#folhaCorpo').innerHTML = conteudoConcurso(j, c, null, false);
      });
    }
    folhaAberta = 'concurso-' + j.id + '-' + n;
  }

  /* ================= ESTATÍSTICAS ================= */
  function renderEstatisticas() {
    const j = lot();
    const h = D.historico(j.id);
    const fr = A.frequencias(j, h, estado.periodo);
    const at = A.atrasos(j, h);
    const ini = h[h.length - fr.T];
    const ord = fr.linhas.slice().sort((a, b) => b.vezes - a.vezes || a.dezena - b.dezena);
    const mais = ord[0], menos = ord[ord.length - 1];
    const p = fr.teste.p;
    const leitura = p >= 0.05 ? 'compatível com o acaso' : p >= 0.01 ? 'desvio leve para o acaso' : 'desvio acima do acaso';
    const pTexto = p < 0.001 ? 'p < 0,001' : 'p = ' + F.dec(p, p < 0.01 ? 3 : 2);
    const foraDe2 = Math.max(1, Math.round(j.total * 0.0455));
    if (!estado.metrica || !j.metricas.includes(estado.metrica)) estado.metrica = 'soma';

    const segPeriodo = `<div class="seg" role="group" aria-label="Período">${PERIODOS.map(([v, r]) =>
      `<button type="button" data-acao="periodo" data-valor="${v}" aria-pressed="${estado.periodo === v}">${r}</button>`).join('')}</div>`;

    const ladrilhos = `<div class="ladrilhos">
      <div class="ladrilho"><span>Concursos</span><strong>${F.int(fr.T)}</strong><small>${F.data(ini.data)} a ${F.data(h[h.length - 1].data)}</small></div>
      <div class="ladrilho"><span>Mais sorteada</span><strong>${dz(mais.dezena)}</strong><small>${F.int(mais.vezes)} vezes · ${F.pct(mais.pct)}</small></div>
      <div class="ladrilho"><span>Menos sorteada</span><strong>${dz(menos.dezena)}</strong><small>${F.int(menos.vezes)} vezes · ${F.pct(menos.pct)}</small></div>
      <div class="ladrilho"><span>Uniformidade</span><strong>${pTexto}</strong><small>${leitura}</small></div>
    </div>`;

    // mapa de frequência no formato do volante
    const porDezena = new Map(fr.linhas.map((l) => [l.dezena, l]));
    const denso = j.total > 60;
    const sel = estado.selDezena != null ? porDezena.get(estado.selDezena) : null;
    const atSel = sel ? at.linhas.find((l) => l.dezena === sel.dezena) : null;
    const infoSel = sel
      ? `<b>Dezena ${dz(sel.dezena)}:</b> ${F.int(sel.vezes)} vezes em ${F.int(fr.T)} concursos (${F.pct(sel.pct)}), esperado ${F.int(fr.esperado)} · desvio ${sel.z >= 0 ? '+' : '−'}${F.dec(Math.abs(sel.z), 1)}σ · atraso atual ${F.int(atSel.atual)}, recorde ${F.int(atSel.maior)}`
      : `Toque numa dezena para ver os números. Esperado por dezena: ${F.int(fr.esperado)} vezes (${F.pct(fr.pEsperado)}).`;
    const cartaoMapa = `<article class="cartao">
      <div class="cartao-topo"><div><span class="sobre-titulo">Frequência no período</span><h2>Quanto cada dezena saiu</h2></div></div>
      <div class="calor${denso ? ' denso' : ''}" style="--cols:${j.colunasVolante}">${j.ordemVolante.map((n) => {
        const l = porDezena.get(n);
        return `<button type="button" class="${LL.graficos.classeDesvio(l.z)}" data-acao="sel-dezena" data-n="${n}" aria-pressed="${estado.selDezena === n}" title="${dz(n)}: ${l.vezes} vezes"><b>${dz(n)}</b><small>${F.int(l.vezes)}</small></button>`;
      }).join('')}</div>
      <div class="escala" aria-label="Legenda">
        <span><i class="cl-n2"></i>≤ −2σ</span><span><i class="cl-n1"></i>−1 a −2σ</span><span><i class="cl-0"></i>dentro de ±1σ</span><span><i class="cl-p1"></i>+1 a +2σ</span><span><i class="cl-p2"></i>≥ +2σ</span>
      </div>
      <p class="info-sel">${infoSel}</p>
      ${p < 0.05 ? `<p class="aviso-forte">Neste período as diferenças entre dezenas passam do que o acaso costuma produzir (${pTexto}). O efeito é pequeno: a mais sorteada saiu em ${F.pct(mais.pct)} dos concursos e a menos sorteada em ${F.pct(menos.pct)}, contra ${F.pct(fr.pEsperado)} esperados. Um desvio do passado não garante que se repita no próximo sorteio.</p>` : ''}
      <p class="nota">σ é o desvio-padrão: mede a distância do esperado. Entre ${j.total} dezenas é normal que ${foraDe2} ${foraDe2 === 1 ? 'passe' : 'passem'} de 2σ só por acaso; o teste de uniformidade (p) olha todas juntas — p acima de 0,05 quer dizer que as diferenças cabem no acaso.</p>
    </article>`;

    // atrasos
    const atrasadas = at.linhas.slice().sort((a, b) => b.atual - a.atual || a.dezena - b.dezena).slice(0, 8);
    const seguidas = at.linhas.filter((l) => l.seguidas >= 2).sort((a, b) => b.seguidas - a.seguidas || a.dezena - b.dezena).slice(0, 8);
    const pDez = j.sorteadas / j.total;
    const cartaoAtraso = `<article class="cartao">
      <div class="cartao-topo"><div><span class="sobre-titulo">Todo o histórico</span><h2>Atrasos</h2></div></div>
      <div class="rolagem-x"><table class="tabela">
        <thead><tr><th>Dezena</th><th class="d">Sem sair há</th><th class="d">Recorde dela</th><th class="d">Último</th></tr></thead>
        <tbody>${atrasadas.map((l) => `<tr><td><span class="bola" style="width:28px;height:28px;font-size:12px">${dz(l.dezena)}</span></td>
          <td class="d">${F.plural(l.atual, 'concurso', 'concursos')}</td><td class="d">${F.int(l.maior)}</td><td class="d">${l.ultimo ? F.int(l.ultimo) : '—'}</td></tr>`).join('')}</tbody>
      </table></div>
      ${seguidas.length ? `<p class="texto"><b>Saindo seguidas:</b> ${seguidas.map((l) => `${dz(l.dezena)} (${l.seguidas})`).join(', ')}</p>` : ''}
      <p class="nota">Cada dezena tem ${F.pct(pDez, pDez < 0.1 ? 1 : 0)} de chance em qualquer concurso, tenha saído ou não no anterior: o sorteio não tem memória. Atraso descreve o passado; não deixa a dezena mais perto de sair.</p>
    </article>`;

    // estrutura
    const est = A.estrutura(j, h, estado.periodo, estado.metrica);
    const met = A.METRICAS[estado.metrica];
    const itens = est.classes.lista.map((c) => ({ rotulo: c.rotulo, valor: c.pct, esperado: c.esperado,
      titulo: `${c.rotulo}: ${F.pct(c.pct)} (esperado ${F.pct(c.esperado)})` }));
    const selC = estado.selClasse != null ? est.classes.lista[estado.selClasse] : null;
    const cartaoEstrutura = `<article class="cartao">
      <div class="cartao-topo"><div><span class="sobre-titulo">Estrutura dos sorteios</span><h2>${met.nome}</h2></div></div>
      <div class="seg quebra" role="group" aria-label="Medida">${j.metricas.map((m) =>
        `<button type="button" data-acao="metrica" data-valor="${m}" aria-pressed="${m === estado.metrica}">${A.METRICAS[m].nome}</button>`).join('')}</div>
      <p class="sub">${met.explica}</p>
      <div class="legenda"><span><i></i>Sorteios no período</span><span><i class="esp"></i>Esperado pelo acaso</span></div>
      <div class="grafico" id="graficoEstrutura" data-itens='${JSON.stringify(itens).replace(/'/g, '&#39;')}'></div>
      <p class="info-sel">${selC ? `<b>${F.esc(selC.rotulo)}:</b> ${F.int(selC.vezes)} sorteios (${F.pct(selC.pct)}), esperado ${F.pct(selC.esperado)}`
        : `Média no período: <b>${F.dec(est.media, 2)}</b> · esperada pelo acaso: <b>${F.dec(est.teorica.media, 2)}</b>`}</p>
      <button type="button" class="btn texto" data-acao="tabela-estrutura">${estado.tabelaEstrutura ? 'Esconder tabela' : 'Ver tabela'}</button>
      ${estado.tabelaEstrutura ? `<div class="rolagem-x"><table class="tabela">
        <thead><tr><th>${met.nome}</th><th class="d">Sorteios</th><th class="d">%</th><th class="d">Esperado</th></tr></thead>
        <tbody>${est.classes.lista.map((c) => `<tr><td>${F.esc(c.rotulo)}</td><td class="d">${F.int(c.vezes)}</td><td class="d">${F.pct(c.pct)}</td><td class="d">${F.pct(c.esperado)}</td></tr>`).join('')}</tbody>
      </table></div>` : ''}
    </article>`;

    // mês da sorte
    let cartaoMes = '';
    if (j.temMes) {
      const ms = A.meses(h, estado.periodo);
      const itensMes = ms.linhas.map((l) => ({ rotulo: LL.MESES[l.mes].slice(0, 3), valor: l.pct, esperado: 1 / 12,
        titulo: `${LL.MESES[l.mes]}: ${F.pct(l.pct)}` }));
      const sm = estado.selMes != null ? ms.linhas[estado.selMes] : null;
      cartaoMes = `<article class="cartao">
        <div class="cartao-topo"><div><span class="sobre-titulo">Dia de Sorte</span><h2>Mês de Sorte</h2></div>
          <span class="selo">p = ${F.dec(ms.teste.p, 2)}</span></div>
        <div class="legenda"><span><i></i>Sorteios no período</span><span><i class="esp"></i>Esperado (1 em 12)</span></div>
        <div class="grafico" id="graficoMes" data-itens='${JSON.stringify(itensMes)}'></div>
        <p class="info-sel">${sm ? `<b>${LL.MESES[sm.mes]}:</b> ${F.int(sm.vezes)} sorteios (${F.pct(sm.pct)}), esperado ${F.pct(1 / 12)}`
          : `${F.int(ms.T)} sorteios no período · ${ms.teste.p >= 0.05 ? 'distribuição compatível com o acaso' : 'distribuição pouco comum para o acaso'}`}</p>
      </article>`;
    }

    // tabela completa
    const linhasTab = fr.linhas.map((l) => {
      const a = at.linhas[l.dezena - j.min];
      return { dezena: l.dezena, vezes: l.vezes, pct: l.pct, z: l.z, atual: a.atual, maior: a.maior, seguidas: a.seguidas };
    });
    const { campo, dir } = estado.ordem;
    linhasTab.sort((a, b) => (a[campo] - b[campo]) * dir || a.dezena - b.dezena);
    const th = (c, r) => `<th class="${c === 'dezena' ? '' : 'd'}"><button type="button" data-acao="ordenar" data-campo="${c}" ${campo === c ? `aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}>${r}</button></th>`;
    const cartaoTabela = `<details class="cartao" ${estado.tabelaAberta ? 'open' : ''} data-acao-toggle="tabela-dezenas">
      <summary style="cursor:pointer;font-weight:650">Tabela por dezena</summary>
      <div class="rolagem-x"><table class="tabela">
        <thead><tr>${th('dezena', 'Dezena')}${th('vezes', 'Vezes')}${th('pct', '%')}${th('z', 'Desvio')}${th('atual', 'Atraso')}${th('maior', 'Recorde')}${th('seguidas', 'Seguidas')}</tr></thead>
        <tbody>${linhasTab.map((l) => `<tr${l.dezena === estado.selDezena ? ' class="destaque"' : ''}><td class="num"><b>${dz(l.dezena)}</b></td><td class="d">${F.int(l.vezes)}</td><td class="d">${F.pct(l.pct)}</td>
          <td class="d ${l.z >= 2 ? 'pos' : l.z <= -2 ? 'neg' : ''}">${l.z >= 0 ? '+' : '−'}${F.dec(Math.abs(l.z), 1)}σ</td><td class="d">${F.int(l.atual)}</td><td class="d">${F.int(l.maior)}</td><td class="d">${l.seguidas || '—'}</td></tr>`).join('')}</tbody>
      </table></div>
      <p class="nota">Vezes, % e desvio no período escolhido; atraso, recorde e seguidas em todo o histórico.</p>
    </details>`;

    $('#s-estatisticas').innerHTML = `
      <div class="cabeca-tela"><div><h1>Estatísticas</h1><p>O que saiu, comparado com o que o acaso produziria</p></div>${segPeriodo}</div>
      ${ladrilhos}
      <div class="duas">
        <div class="coluna">${cartaoMapa}${cartaoMes}</div>
        <div class="coluna">${cartaoEstrutura}${cartaoAtraso}</div>
      </div>
      ${cartaoTabela}`;
    desenharGraficos();
  }

  function desenharGraficos() {
    const ge = $('#graficoEstrutura');
    if (ge) LL.graficos.barras(ge, JSON.parse(ge.dataset.itens), { selecionado: estado.selClasse, titulo: 'Estrutura dos sorteios' });
    const gm = $('#graficoMes');
    if (gm) LL.graficos.barras(gm, JSON.parse(gm.dataset.itens), { selecionado: estado.selMes, titulo: 'Mês de Sorte', altura: 150 });
  }

  /* ================= GERADOR ================= */
  function cfgGerador(j) {
    if (!estado.ger[j.id]) {
      const n = j.aposta[0];
      estado.ger[j.id] = { n, quantidade: j.id === 'lotomania' ? 3 : 5, mes: 0, fixas: [], excluidas: [],
        filtros: G.filtrosPadrao(j, n), resultado: null };
    }
    return estado.ger[j.id];
  }

  function renderGerador() {
    const j = lot();
    const g = cfgGerador(j);
    const h = D.historico(j.id);
    const ult = h[h.length - 1];
    const custo1 = C.custo(j, g.n);
    const fixo = j.aposta[0] === j.aposta[1];

    const cartaoAposta = `<article class="cartao">
      <span class="sobre-titulo">Aposta</span>
      <div>
        <div class="linha-config"><div><b>Dezenas por aposta</b><small>${F.moeda(custo1)} cada${C.apostasSimples(j, g.n) > 1 ? ` (${F.int(C.apostasSimples(j, g.n))} apostas simples)` : ''}</small></div>
          ${fixo ? `<b class="num">${g.n}</b>` : passo('ger-n', g.n, j.aposta[0], j.aposta[1])}</div>
        <div class="linha-config"><div><b>Quantas apostas</b><small>Total ${F.moeda(custo1 * g.quantidade)}</small></div>${passo('ger-qtd', g.quantidade, 1, 20)}</div>
        ${j.temMes ? `<div class="linha-config"><div><b>Mês de Sorte</b><small>${g.mes ? 'O mesmo em todas' : 'Um ao acaso para cada aposta'}</small></div>
          <select class="escolha" data-campo="ger-mes" style="width:150px"><option value="0">Ao acaso</option>${LL.MESES.slice(1).map((m, i) => `<option value="${i + 1}" ${g.mes === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></div>` : ''}
      </div>
    </article>`;

    const fx = new Set(g.fixas), ex = new Set(g.excluidas);
    const cartaoVolante = `<article class="cartao">
      <div class="cartao-topo"><div><span class="sobre-titulo">Opcional</span><h2>Fixar ou excluir dezenas</h2></div>
        ${g.fixas.length || g.excluidas.length ? '<button type="button" class="btn texto pequeno" data-acao="ger-limpar">Limpar</button>' : ''}</div>
      <div class="legenda-volante"><span><i class="fixa"></i>1 toque: fixa</span><span><i class="excluida"></i>2 toques: fora</span><span><i></i>3 toques: livre</span></div>
      <div class="volante${j.total > 60 ? ' denso' : ''}" style="--cols:${j.colunasVolante}">${j.ordemVolante.map((n) =>
        `<button type="button" class="cel${fx.has(n) ? ' fixa' : ex.has(n) ? ' excluida' : ''}" data-acao="ger-dezena" data-n="${n}" aria-label="Dezena ${dz(n)}${fx.has(n) ? ', fixa' : ex.has(n) ? ', excluída' : ''}">${dz(n)}</button>`).join('')}</div>
      <p class="contagem-sel"><b>${g.fixas.length}</b> fixas · <b>${g.excluidas.length}</b> fora · ${j.total - g.fixas.length - g.excluidas.length} livres</p>
    </article>`;

    const cob = G.cobertura(j, g.n, g.filtros, ult, 8000);
    const cobH = g.n === j.sorteadas ? G.coberturaHistorica(j, g.filtros, h, 0) : null;
    const filtros = j.metricas.map((nome) => {
      const f = g.filtros[nome];
      const padrao = G.filtrosPadrao(j, g.n)[nome];
      const [a, b] = f.limites;
      return `<div class="filtro${f.ativo ? '' : ' desligado'}">
        <label class="chave"><input type="checkbox" data-campo="filtro-ativo" data-nome="${nome}" ${f.ativo ? 'checked' : ''} aria-label="Usar filtro ${A.METRICAS[nome].nome}"><span></span></label>
        <div class="nome"><b>${A.METRICAS[nome].nome}</b><small>${nome === 'repetidas' ? `do concurso ${F.int(ult.n)} · ` : ''}típico ${padrao.min} a ${padrao.max}</small></div>
        <div class="faixa">${passo('filtro-min:' + nome, f.min, a, f.max, true)}<span>a</span>${passo('filtro-max:' + nome, f.max, f.min, b, true)}</div>
      </div>`;
    }).join('');
    const cartaoFiltros = `<article class="cartao">
      <div class="cartao-topo"><div><span class="sobre-titulo">Filtros de estrutura</span><h2>Formato das apostas</h2></div>
        <button type="button" class="btn texto pequeno" data-acao="filtros-padrao">Padrão</button></div>
      <div>${filtros}</div>
      <div class="cobertura">
        <div class="linha-config" style="border:0;padding:0"><div><b>Combinações aceitas</b><small>de todas as apostas possíveis de ${g.n} dezenas</small></div><b class="num">${F.pct(cob, 0)}</b></div>
        <div class="medidor"><i style="width:${(cob * 100).toFixed(1)}%"></i></div>
        ${cobH != null ? `<div class="linha-config" style="border:0;padding:0"><div><b>Sorteios reais que passariam</b><small>nos ${F.int(h.length - 1)} concursos da história</small></div><b class="num">${F.pct(cobH, 0)}</b></div>
        <div class="medidor"><i style="width:${(cobH * 100).toFixed(1)}%"></i></div>` : ''}
        <p class="nota">${cobH != null ? 'Os dois números ficam parecidos porque os filtros não sabem nada sobre o próximo sorteio: eles só escolhem o formato da aposta. ' : ''}Toda combinação tem a mesma chance de sair.</p>
      </div>
    </article>`;

    let cartaoResultado = '';
    if (g.resultado) {
      const r = g.resultado;
      cartaoResultado = `<article class="cartao" id="apostasGeradas">
        <div class="cartao-topo"><div><span class="sobre-titulo">Resultado</span><h2>${F.plural(r.jogos.length, 'aposta gerada', 'apostas geradas')}</h2></div>
          ${r.jogos.length > 1 ? `<div class="acoes"><button type="button" class="btn pequeno" data-acao="ger-copiar-todas">${ICO.copiar}Copiar</button><button type="button" class="btn pequeno" data-acao="ger-salvar-todas">${ICO.salvar}Salvar todas</button></div>` : ''}</div>
        ${r.aviso ? `<p class="faixa-aviso">${F.esc(r.aviso)}</p>` : ''}
        <div class="apostas">${r.jogos.map((x, i) => {
          const m = A.todasMetricas(j, x.dezenas, ult.d);
          const resumo = j.metricas.map((nome) => `${A.METRICAS[nome].curto === 'soma' ? 'soma ' + m[nome] : m[nome] + ' ' + A.METRICAS[nome].curto}`).join(' · ');
          return `<div class="aposta">
            <div class="aposta-cab"><b>Aposta ${i + 1}${j.temMes ? ' · ' + LL.MESES[x.mes] : ''}</b>
              <div class="acoes">
                <button type="button" class="icone" data-acao="ger-copiar" data-i="${i}" title="Copiar" aria-label="Copiar aposta ${i + 1}">${ICO.copiar}</button>
                <button type="button" class="icone" data-acao="ger-conferir" data-i="${i}" title="Conferir" aria-label="Conferir aposta ${i + 1}">${ICO.conferir}</button>
                <button type="button" class="icone" data-acao="ger-salvar" data-i="${i}" title="Salvar" aria-label="Salvar aposta ${i + 1}">${ICO.salvar}</button>
              </div></div>
            ${bolas(x.dezenas, {})}
            <p class="resumo">${resumo}</p>
          </div>`;
        }).join('')}</div>
        <p class="nota">Cada aposta acima tem a mesma chance de qualquer outra de ${g.n} dezenas: ${F.umEm(C.chanceAcertos(j, g.n, j.faixas[0]))} para ${LL.nomeFaixa(j, j.faixas[0]).toLowerCase()}.</p>
      </article>`;
    }

    $('#s-gerador').innerHTML = `
      <div class="cabeca-tela"><div><h1>Gerador</h1><p>Apostas ao acaso, no formato que você escolher</p></div></div>
      <div class="duas">
        <div class="coluna">${cartaoAposta}${cartaoFiltros}</div>
        <div class="coluna">${cartaoVolante}
          <button type="button" class="btn primario cheio" data-acao="gerar" style="height:46px">Gerar ${F.plural(g.quantidade, 'aposta', 'apostas')}</button>
          ${cartaoResultado}</div>
      </div>`;
  }

  function gerar() {
    const j = lot();
    const g = cfgGerador(j);
    const h = D.historico(j.id);
    const r = G.gerar(j, { n: g.n, quantidade: g.quantidade, fixas: g.fixas, excluidas: g.excluidas,
      filtros: g.filtros, mes: g.mes, ultimo: h[h.length - 1] });
    g.resultado = r;
    renderGerador();
    const alvo = $('#apostasGeradas');
    if (alvo && alvo.scrollIntoView && window.innerWidth < 900) alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ================= CONFERIR ================= */
  function cfgConf(j) {
    if (!estado.conf[j.id]) estado.conf[j.id] = { aposta: [], mes: 0 };
    return estado.conf[j.id];
  }

  function renderConferir() {
    const j = lot();
    const cf = cfgConf(j);
    const h = D.historico(j.id);
    const ult = h[h.length - 1];
    const n = cf.aposta.length;
    const marcadas = new Set(cf.aposta);
    const valido = n >= j.aposta[0] && n <= j.aposta[1] && (!j.temMes || cf.mes);
    const faixaTxt = j.aposta[0] === j.aposta[1] ? `${j.aposta[0]}` : `${j.aposta[0]} a ${j.aposta[1]}`;

    const cartaoAposta = `<article class="cartao">
      <div class="cartao-topo"><div><span class="sobre-titulo">Sua aposta</span><h2>Marque ${faixaTxt} dezenas</h2></div>
        <span class="selo ${n >= j.aposta[0] && n <= j.aposta[1] ? 'acc' : ''} num">${n} marcadas</span></div>
      <div class="volante${j.total > 60 ? ' denso' : ''}" style="--cols:${j.colunasVolante}">${j.ordemVolante.map((d) =>
        `<button type="button" class="cel${marcadas.has(d) ? ' marcada' : ''}" data-acao="conf-dezena" data-n="${d}" aria-pressed="${marcadas.has(d)}" aria-label="Dezena ${dz(d)}">${dz(d)}</button>`).join('')}</div>
      ${j.temMes ? `<label class="campo"><span>Mês de Sorte</span><select class="escolha" data-campo="conf-mes"><option value="0">Escolha o mês</option>${LL.MESES.slice(1).map((m, i) => `<option value="${i + 1}" ${cf.mes === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></label>` : ''}
      <div class="acoes">
        <button type="button" class="btn pequeno" data-acao="conf-limpar" ${n ? '' : 'disabled'}>Limpar</button>
        <button type="button" class="btn pequeno" data-acao="conf-completar" ${n >= j.aposta[0] ? 'disabled' : ''}>Completar ao acaso</button>
        <button type="button" class="btn pequeno" data-acao="conf-digitar">Digitar números</button>
      </div>
      ${estado.digitar ? `<form class="campo" data-form="conf-digitar"><span>Cole ou digite as dezenas separadas por espaço</span>
        <input class="entrada num" name="texto" inputmode="numeric" autocomplete="off" placeholder="Ex.: 01 04 07 10 …">
        <div class="acoes"><button class="btn pequeno primario" type="submit">Usar estas dezenas</button></div></form>` : ''}
    </article>`;

    if (!valido) {
      $('#s-conferir').innerHTML = `
        <div class="cabeca-tela"><div><h1>Conferir</h1><p>Custo, chances e como a aposta teria se saído</p></div></div>
        <div class="duas"><div class="coluna">${cartaoAposta}</div>
        <div class="coluna"><article class="cartao"><p class="texto">${n < j.aposta[0]
          ? `Marque mais ${j.aposta[0] - n} ${j.aposta[0] - n === 1 ? 'dezena' : 'dezenas'} para ver o custo, as chances e o retrospecto da aposta em todos os ${F.int(h.length)} concursos.`
          : j.temMes && !cf.mes ? 'Escolha o Mês de Sorte para completar a aposta.' : `A aposta passou do máximo de ${j.aposta[1]} dezenas.`}</p></article></div></div>`;
      return;
    }

    const aposta = cf.aposta;
    const det = D.ultimoDetalhe(j.id);
    const tab = C.tabelaChances(j, n);
    const cartaoCusto = `<article class="cartao">
      <div class="cartao-topo"><div><span class="sobre-titulo">Custo e chances</span><h2>${F.moeda(C.custo(j, n))}</h2></div>
        <span class="selo">${F.plural(C.apostasSimples(j, n), 'aposta simples', 'apostas simples')}</span></div>
      <div class="rolagem-x"><table class="tabela">
        <thead><tr><th>Acertos</th><th class="d">Chance por concurso</th></tr></thead>
        <tbody>${tab.linhas.map((l) => `<tr><td>${LL.nomeFaixa(j, l.k)}</td><td class="d">${F.umEm(l.p)}</td></tr>`).join('')}
        <tr><td><b>Algum prêmio</b></td><td class="d"><b>${F.umEm(tab.algum)}</b></td></tr></tbody></table></div>
      ${j.temMes ? '<p class="nota">O Mês de Sorte é um prêmio à parte: 1 chance em 12.</p>' : ''}
    </article>`;

    const cu = C.conferirConcurso(j, aposta, cf.mes, ult, det);
    const cartaoUltimo = `<article class="cartao">
      <div class="cartao-topo"><div><span class="sobre-titulo">Último concurso · ${F.int(ult.n)}</span><h2>${cu.h} ${cu.h === 1 ? 'acerto' : 'acertos'}${cu.mesAcertou ? ' + Mês de Sorte' : ''}</h2></div>
        ${cu.premiado ? `<span class="selo ok">${ICO.ok}Premiada</span>` : '<span class="selo">Sem prêmio</span>'}</div>
      ${bolas(aposta, { acertos: cu.acertadas })}
      <p class="texto">${cu.premiado ? cap(descrevePremios(cu)) : 'Nenhuma faixa premiada neste concurso.'}</p>
      <p class="nota">Bolas cheias são as dezenas que saíram no concurso ${F.int(ult.n)} (${F.data(ult.data)}).</p>
    </article>`;

    const ret = C.retrospecto(j, aposta, cf.mes, h);
    const multipla = n > j.aposta[0];
    const esperadoPremio = h.length * tab.algum;
    const melhor = ret.melhores[0];
    const cartaoRetro = `<article class="cartao">
      <div class="cartao-topo"><div><span class="sobre-titulo">Retrospecto</span><h2>Se tivesse jogado nos ${F.int(ret.T)} concursos</h2></div></div>
      <div class="rolagem-x"><table class="tabela">
        <thead><tr><th>Acertos</th><th class="d">Concursos</th><th class="d">Esperado</th>${multipla ? '<th class="d">Prêmios</th>' : ''}</tr></thead>
        <tbody>${ret.faixas.map((f) => `<tr><td>${LL.nomeFaixa(j, f.k)}</td><td class="d">${F.int(f.vezes)}</td>
          <td class="d">${f.esperado < 10 ? F.dec(f.esperado, f.esperado < 0.1 ? 3 : 1) : F.int(f.esperado)}</td>${multipla ? `<td class="d">${F.int(f.premios)}</td>` : ''}</tr>`).join('')}</tbody></table></div>
      <p class="texto">Teria ganhado algum prêmio em <b>${F.int(ret.concursosPremiados)}</b> concursos (${F.pct(ret.concursosPremiados / ret.T)}). Pelo acaso, o esperado é ${F.int(esperadoPremio)} (${F.pct(tab.algum)}).${j.temMes ? ` O mês teria saído ${F.int(ret.mesesAcertados)} vezes.` : ''}</p>
      <p class="texto">Melhor resultado: <b>${ret.melhor} acertos</b>${melhor ? `, ${ret.vezesMelhor > 1 ? `${F.int(ret.vezesMelhor)} vezes, a última no concurso` : 'no concurso'} <button type="button" class="link" data-acao="abrir-concurso" data-n="${melhor.n}">${F.int(melhor.n)}</button> (${F.data(melhor.data)})` : ''}.</p>
      <p class="nota">"Esperado" é quanto uma aposta qualquer de ${n} dezenas acertaria em média nesse número de concursos. Ficar perto do esperado é o normal; o passado não muda a chance do próximo sorteio.</p>
    </article>`;

    const estr = C.estrutura(j, aposta, ult);
    const cartaoFormato = `<article class="cartao">
      <span class="sobre-titulo">Formato da aposta</span>
      <div class="rolagem-x"><table class="tabela">
        <thead><tr><th>Medida</th><th class="d">Sua aposta</th><th class="d">Típico</th><th class="d"></th></tr></thead>
        <tbody>${estr.map((e) => `<tr><td>${A.METRICAS[e.nome].nome}</td><td class="d"><b>${e.valor}</b></td><td class="d">${e.lo} a ${e.hi}</td>
          <td class="d">${e.tipico ? '<span class="selo ok">típico</span>' : '<span class="selo warn">incomum</span>'}</td></tr>`).join('')}</tbody></table></div>
      <p class="nota">"Típico" é a faixa onde caem 90% das apostas de ${n} dezenas feitas ao acaso. Uma aposta incomum tem a mesma chance de ganhar; só é diferente da maioria.</p>
    </article>`;

    $('#s-conferir').innerHTML = `
      <div class="cabeca-tela"><div><h1>Conferir</h1><p>Custo, chances e como a aposta teria se saído</p></div>
        <div class="acoes"><button type="button" class="btn pequeno" data-acao="conf-copiar">${ICO.copiar}Copiar</button><button type="button" class="btn pequeno primario" data-acao="conf-salvar">${ICO.salvar}Salvar em Meus jogos</button></div></div>
      <div class="duas">
        <div class="coluna">${cartaoAposta}${cartaoCusto}</div>
        <div class="coluna">${cartaoUltimo}${cartaoRetro}${cartaoFormato}</div>
      </div>`;
  }

  /* ================= MEUS JOGOS ================= */
  function situacaoJogo(g) {
    const j = LL.LOTERIAS[g.jogo];
    const h = D.historico(g.jogo);
    const ultN = h[h.length - 1].n;
    const ini = J.inicio(g);
    if (ini > ultN) return { j, aguardando: true, ini };
    const lista = h.slice(ini - h[0].n);
    const ult = h[h.length - 1];
    const det = D.ultimoDetalhe(g.jogo);
    const c = C.conferirConcurso(j, g.dezenas, g.mes, ult, det && det.n === ult.n ? det : null);
    const ret = C.retrospecto(j, g.dezenas, g.mes, lista);
    return { j, ult, c, ret, ini };
  }

  function renderJogos() {
    const todos = J.listar();
    const contagem = {};
    for (const g of todos) contagem[g.jogo] = (contagem[g.jogo] || 0) + 1;
    if (estado.filtroJogos !== 'todas' && !contagem[estado.filtroJogos]) estado.filtroJogos = 'todas';
    const lista = estado.filtroJogos === 'todas' ? todos : todos.filter((g) => g.jogo === estado.filtroJogos);

    const filtros = todos.length ? `<div class="seg" role="group" aria-label="Filtrar">
      <button type="button" data-acao="filtro-jogos" data-valor="todas" aria-pressed="${estado.filtroJogos === 'todas'}">Todas (${todos.length})</button>
      ${LL.ORDEM.filter((id) => contagem[id]).map((id) => `<button type="button" data-acao="filtro-jogos" data-valor="${id}" aria-pressed="${estado.filtroJogos === id}">${LL.LOTERIAS[id].nome} (${contagem[id]})</button>`).join('')}
    </div>` : '';

    const cartoes = lista.map((g) => {
      const s = situacaoJogo(g);
      const j = s.j;
      let status, hist = '';
      if (s.aguardando) {
        const det = D.ultimoDetalhe(g.jogo);
        const quando = det && det.proximo && det.proximo.n === s.ini && det.proximo.data ? ` (${F.diaSemana(det.proximo.data)}, ${F.dataCurta(det.proximo.data)})` : '';
        status = `<span class="selo">Aguardando o concurso ${F.int(s.ini)}${quando}</span>`;
      } else {
        status = `<span class="selo ${s.c.premiado ? 'ok' : ''}">${s.c.premiado ? ICO.ok : ''}Concurso ${F.int(s.ult.n)}: ${s.c.h} acertos</span>`;
        if (s.ret.T > 1) {
          hist = `<p class="historico-jogo">Desde o concurso ${F.int(s.ini)}: ${F.plural(s.ret.T, 'concurso', 'concursos')} · ${s.ret.concursosPremiados ? F.plural(s.ret.concursosPremiados, 'premiado', 'premiados') : 'nenhum premiado'} · melhor: ${s.ret.melhor} acertos</p>`;
        }
      }
      return `<article class="cartao jogo-salvo cor-${g.jogo}">
        <div class="jogo-cab"><div class="tit"><i></i>${j.nome} · ${g.dezenas.length} dezenas${j.temMes ? ' · ' + LL.MESES[g.mes] : ''}</div>${status}</div>
        ${bolas(g.dezenas, { tam: 'p', acertos: s.aguardando ? null : s.c.acertadas })}
        ${!s.aguardando ? `<p class="texto">${s.c.premiado ? cap(descrevePremiosDe(j, s.c)) : 'Sem prêmio no último concurso.'}</p>` : ''}
        ${hist}
        <div class="acoes" style="justify-content:space-between">
          <span class="sub">Salva em ${F.data(g.criadoEm.slice(0, 10))}${g.origem ? ' · ' + F.esc(g.origem) : ''}</span>
          <span class="acoes">
            <button type="button" class="icone" data-acao="jogo-conferir" data-id="${g.id}" title="Conferir em detalhe" aria-label="Conferir">${ICO.conferir}</button>
            <button type="button" class="icone" data-acao="jogo-copiar" data-id="${g.id}" title="Copiar" aria-label="Copiar">${ICO.copiar}</button>
            <button type="button" class="icone" data-acao="jogo-excluir" data-id="${g.id}" title="Excluir" aria-label="Excluir">${ICO.excluir}</button>
          </span>
        </div>
      </article>`;
    }).join('');

    $('#s-jogos').innerHTML = `
      <div class="cabeca-tela"><div><h1>Meus jogos</h1><p>Conferidos sozinhos a cada concurso novo</p></div>
        <button type="button" class="btn pequeno" data-acao="backup">Backup</button></div>
      ${filtros}
      ${todos.length ? `<div class="duas" style="align-items:start">${lista.length ? `<div class="coluna">${cartoes}</div>` : ''}</div>`
        : `<article class="cartao vazio">${ICO.vazio}<b>Nenhuma aposta guardada</b>Gere ou confira uma aposta e toque em <i>Salvar</i>. Ela passa a ser conferida sozinha a cada concurso.</article>`}`;
    // duas colunas no computador: reparte os cartões
    const dois = $('#s-jogos .duas .coluna');
    if (dois && window.innerWidth >= 900 && lista.length > 1) {
      const cards = Array.from(dois.children);
      const col2 = document.createElement('div');
      col2.className = 'coluna';
      cards.forEach((c, i) => { if (i % 2) col2.appendChild(c); });
      dois.parentNode.appendChild(col2);
    }
  }

  function descrevePremiosDe(j, c) {
    if (!c.premiado) return 'sem prêmio';
    const partes = c.premios.map((p) => (p.qtd > 1 ? `${F.int(p.qtd)} × ` : '') + LL.nomeFaixa(j, p.k));
    if (c.mesAcertou) partes.push('Mês de Sorte');
    return partes.join(' + ') + (c.total ? ` · ${c.totalExato ? '' : 'a partir de '}${F.moeda(c.total)}` : '');
  }

  /* ---------- sobre ---------- */
  function abrirSobre() {
    const linhas = LL.ORDEM.map((id) => {
      const h = D.historico(id);
      const u = h[h.length - 1];
      const info = D.estadoSinc(id);
      return `<tr><td><span class="cor-${id}" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--dot);margin-right:7px"></span>${LL.LOTERIAS[id].nome}</td>
        <td class="d num">${F.int(u.n)}</td><td class="d">${F.dataCurta(u.data)}</td><td class="d">${info && info.em ? F.quando(info.em) : '—'}</td></tr>`;
    }).join('');
    const gerado = D.geradoEm();
    abrirFolha('Sobre o LotoLab', `
      <div><b style="font-size:16px">LotoLab ${F.esc(window.LOTOLAB_VERSAO || '')}</b><p class="sub">Resultados, estatística, gerador e conferência das loterias da CAIXA.</p></div>
      <div class="rolagem-x"><table class="tabela"><thead><tr><th>Loteria</th><th class="d">Último</th><th class="d">Data</th><th class="d">Conferido</th></tr></thead><tbody>${linhas}</tbody></table></div>
      <button type="button" class="btn cheio" data-acao="atualizar-todas">Atualizar todas agora</button>
      <div class="aviso-forte">Loteria é jogo de azar. Toda combinação tem a mesma chance de sair, e nenhuma estatística, filtro ou sistema muda isso. Aposte só o que pode perder. Proibido para menores de 18 anos.</div>
      <p class="nota"><strong>De onde vêm os dados.</strong> O histórico completo vem dentro do app${gerado ? ` (base de ${F.data(gerado.slice(0, 10))})` : ''}; os concursos novos são baixados da API pública da CAIXA ao abrir. Sem internet, o app funciona com o que já tem.</p>
      <p class="nota"><strong>Como ler as estatísticas.</strong> Tudo é comparado com o que um sorteio honesto produziria. O "p" do teste de uniformidade abaixo de 0,05 indicaria um desvio difícil de explicar pelo acaso.</p>
      <p class="nota">App independente, sem vínculo com a CAIXA. Preços conferidos em loterias.caixa.gov.br em 12/11/2026.</p>`);
    folhaAberta = 'sobre';
  }

  /* ---------- backup ---------- */
  function abrirBackup() {
    abrirFolha('Backup de Meus jogos', `
      <p class="texto">Os jogos ficam guardados só neste aparelho. Para levar para outro aparelho (ou guardar antes de desinstalar), copie o texto abaixo e cole no outro LotoLab.</p>
      <label class="campo"><span>Seus jogos (${J.listar().length})</span><textarea class="entrada" id="backupSaida" readonly>${F.esc(J.exportar())}</textarea></label>
      <button type="button" class="btn" data-acao="backup-copiar">${ICO.copiar}Copiar texto</button>
      <hr class="separa">
      <label class="campo"><span>Trazer jogos de um backup</span><textarea class="entrada" id="backupEntrada" placeholder="Cole aqui o texto do backup"></textarea></label>
      <button type="button" class="btn primario" data-acao="backup-importar">Importar</button>`);
    folhaAberta = 'backup';
  }

  /* ---------------- folha e toast ---------------- */
  let folhaAberta = null;
  function abrirFolha(titulo, html) {
    $('#folhaTitulo').textContent = titulo;
    $('#folhaCorpo').innerHTML = html;
    $('#folha').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function fecharFolha() {
    $('#folha').hidden = true;
    document.body.style.overflow = '';
    folhaAberta = null;
  }

  let relogioToast = null;
  function toast(msg, acao, ms) {
    const t = $('#toast');
    t.innerHTML = `<span>${F.esc(msg)}</span>${acao ? `<button type="button">${F.esc(acao.rotulo)}</button>` : ''}`;
    if (acao) t.querySelector('button').onclick = () => { t.classList.remove('visivel'); acao.fn(); };
    t.classList.add('visivel');
    clearTimeout(relogioToast);
    relogioToast = setTimeout(() => t.classList.remove('visivel'), ms || (acao ? 6000 : 3500));
  }

  async function copiar(texto) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(texto); toast('Copiado.'); return; }
    } catch (e) { /* cai no método antigo */ }
    const ta = document.createElement('textarea');
    ta.value = texto; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    toast(ok ? 'Copiado.' : 'Não deu para copiar neste aparelho.');
  }

  /* ---------------- sincronização ---------------- */
  async function sincronizar(id, silencioso) {
    const antes = D.ultimoNumero(id);
    estado.sinc[id] = { rodando: true };
    if (id === estado.loteria) renderStatus();
    const r = await D.sincronizar(id, (feitos, total) => {
      estado.sinc[id] = { rodando: true, feitos, total };
      if (id === estado.loteria) renderStatus();
    });
    estado.sinc[id] = { rodando: false, erro: r.erro };
    if (r.novos > 0) {
      avisarPremios(id, antes);
      if (id === estado.loteria) renderAtual();
      else if (estado.aba === 'jogos') renderJogos();
    } else if (id === estado.loteria && estado.aba === 'resultado') {
      renderResultado();          // o detalhe do último pode ter chegado agora
    }
    if (id === estado.loteria) {
      renderStatus();
      if (r.erro && !silencioso) toast('Sem resposta da CAIXA agora. Mostrando os dados que o app já tem.');
      else if (!silencioso && r.novos) toast(`${F.plural(r.novos, 'concurso novo', 'concursos novos')} da ${LL.LOTERIAS[id].nome}.`);
    }
    return r;
  }

  function avisarPremios(id, antes) {
    const j = LL.LOTERIAS[id];
    const h = D.historico(id);
    const det = D.ultimoDetalhe(id);
    const ganhos = [];
    for (const g of J.listar().filter((x) => x.jogo === id)) {
      const ini = J.inicio(g);
      for (const c of h.slice(Math.max(antes, ini - 1) - h[0].n + 1)) {
        if (c.n < ini) continue;
        const r = C.conferirConcurso(j, g.dezenas, g.mes, c, det && det.n === c.n ? det : null);
        if (r.premiado) ganhos.push({ c, r });
      }
    }
    if (!ganhos.length) return;
    estado.novidades += ganhos.length;
    D.guarda.gravar('novidades', estado.novidades);
    atualizarContador();
    const x = ganhos[ganhos.length - 1];
    toast(ganhos.length === 1
      ? `Prêmio: sua aposta da ${j.nome} fez ${x.r.h} acertos no concurso ${F.int(x.c.n)}.`
      : `${ganhos.length} prêmios nas suas apostas da ${j.nome}. Veja em Meus jogos.`,
      { rotulo: 'Ver', fn: () => mostrarAba('jogos', true) }, 8000);
  }

  async function atualizarTodas() {
    await sincronizar(estado.loteria);
    for (const id of LL.ORDEM) if (id !== estado.loteria) await sincronizar(id, true);
    if (folhaAberta === 'sobre') abrirSobre();
  }

  /* ---------------- ações ---------------- */
  const acoes = {
    'loteria': (b) => trocarLoteria(b.dataset.id),
    'ir-aba': (b) => mostrarAba(b.dataset.aba, true),
    'fechar-folha': () => fecharFolha(),
    'abrir-concurso': (b) => abrirConcurso(Number(b.dataset.n)),
    'mais-anteriores': () => { estado.anteriores += 10; renderResultado(); },
    'periodo': (b) => { estado.periodo = Number(b.dataset.valor); estado.selClasse = null; estado.selMes = null; renderEstatisticas(); salvarPref(); },
    'metrica': (b) => { estado.metrica = b.dataset.valor; estado.selClasse = null; renderEstatisticas(); },
    'sel-dezena': (b) => { const n = Number(b.dataset.n); estado.selDezena = estado.selDezena === n ? null : n; renderEstatisticas(); },
    'tabela-estrutura': () => { estado.tabelaEstrutura = !estado.tabelaEstrutura; renderEstatisticas(); },
    'ordenar': (b) => {
      const c = b.dataset.campo;
      estado.ordem = { campo: c, dir: estado.ordem.campo === c ? -estado.ordem.dir : (c === 'dezena' ? 1 : -1) };
      estado.tabelaAberta = true;
      renderEstatisticas();
    },
    // gerador
    'ger-n': (b) => {
      const j = lot(), g = cfgGerador(j);
      const novo = Math.max(j.aposta[0], Math.min(j.aposta[1], g.n + Number(b.dataset.delta)));
      if (novo === g.n) return;
      if (g.fixas.length > novo) { toast(`Há ${g.fixas.length} dezenas fixas: tire algumas antes.`); return; }
      g.n = novo;
      const padrao = G.filtrosPadrao(j, novo);
      for (const nome of Object.keys(padrao)) padrao[nome].ativo = g.filtros[nome] ? g.filtros[nome].ativo : true;
      g.filtros = padrao;
      g.resultado = null;
      renderGerador();
    },
    'ger-qtd': (b) => { const g = cfgGerador(lot()); g.quantidade = Math.max(1, Math.min(20, g.quantidade + Number(b.dataset.delta))); renderGerador(); },
    'ger-dezena': (b) => {
      const j = lot(), g = cfgGerador(j), n = Number(b.dataset.n);
      if (g.fixas.includes(n)) { g.fixas = g.fixas.filter((x) => x !== n); g.excluidas.push(n); }
      else if (g.excluidas.includes(n)) { g.excluidas = g.excluidas.filter((x) => x !== n); }
      else {
        if (g.fixas.length >= g.n) { toast(`No máximo ${g.n} dezenas fixas numa aposta de ${g.n}.`); return; }
        g.fixas.push(n);
      }
      g.fixas.sort((a, c) => a - c); g.excluidas.sort((a, c) => a - c);
      renderGerador();
    },
    'ger-limpar': () => { const g = cfgGerador(lot()); g.fixas = []; g.excluidas = []; renderGerador(); },
    'filtros-padrao': () => { const j = lot(), g = cfgGerador(j); g.filtros = G.filtrosPadrao(j, g.n); renderGerador(); },
    'gerar': () => gerar(),
    'ger-copiar': (b) => { const j = lot(), x = cfgGerador(j).resultado.jogos[Number(b.dataset.i)]; copiar(textoAposta(j, x.dezenas, x.mes)); },
    'ger-copiar-todas': () => { const j = lot(); copiar(cfgGerador(j).resultado.jogos.map((x) => textoAposta(j, x.dezenas, x.mes)).join('\n')); },
    'ger-salvar': (b) => {
      const j = lot(), x = cfgGerador(j).resultado.jogos[Number(b.dataset.i)];
      const r = J.salvar(j.id, x.dezenas, x.mes, 'gerador');
      toast(r.ok ? `Salva em Meus jogos. Vale a partir do concurso ${F.int(J.inicio(r.jogo))}.` : cap(r.motivo) + '.');
    },
    'ger-salvar-todas': () => {
      const j = lot();
      let ok = 0, rep = 0;
      for (const x of cfgGerador(j).resultado.jogos) { const r = J.salvar(j.id, x.dezenas, x.mes, 'gerador'); if (r.ok) ok++; else if (r.repetido) rep++; }
      toast(ok ? `${F.plural(ok, 'aposta salva', 'apostas salvas')} em Meus jogos.${rep ? ` ${rep} já estava${rep > 1 ? 'm' : ''} lá.` : ''}` : 'Essas apostas já estão em Meus jogos.');
    },
    'ger-conferir': (b) => {
      const j = lot(), x = cfgGerador(j).resultado.jogos[Number(b.dataset.i)];
      estado.conf[j.id] = { aposta: x.dezenas.slice(), mes: x.mes || 0 };
      mostrarAba('conferir', true);
    },
    // conferir
    'conf-dezena': (b) => {
      const j = lot(), cf = cfgConf(j), n = Number(b.dataset.n);
      if (cf.aposta.includes(n)) cf.aposta = cf.aposta.filter((x) => x !== n);
      else {
        if (cf.aposta.length >= j.aposta[1]) { toast(`A ${j.nome} aceita no máximo ${j.aposta[1]} dezenas.`); return; }
        cf.aposta = cf.aposta.concat(n).sort((a, c) => a - c);
      }
      renderConferir();
    },
    'conf-limpar': () => { cfgConf(lot()).aposta = []; renderConferir(); },
    'conf-completar': () => {
      const j = lot(), cf = cfgConf(j);
      const livres = j.universo.filter((x) => !cf.aposta.includes(x));
      cf.aposta = cf.aposta.concat(LL.mat.amostra(livres, j.aposta[0] - cf.aposta.length, LL.mat.aleatorio())).sort((a, c) => a - c);
      if (j.temMes && !cf.mes) cf.mes = 1 + Math.floor(Math.random() * 12);
      renderConferir();
    },
    'conf-digitar': () => { estado.digitar = !estado.digitar; renderConferir(); const i = $('[data-form="conf-digitar"] input'); if (i) i.focus(); },
    'conf-copiar': () => { const j = lot(), cf = cfgConf(j); copiar(textoAposta(j, cf.aposta, cf.mes)); },
    'conf-salvar': () => {
      const j = lot(), cf = cfgConf(j);
      const r = J.salvar(j.id, cf.aposta, cf.mes, 'conferir');
      toast(r.ok ? `Salva em Meus jogos. Vale a partir do concurso ${F.int(J.inicio(r.jogo))}.` : cap(r.motivo) + '.');
    },
    // meus jogos
    'filtro-jogos': (b) => { estado.filtroJogos = b.dataset.valor; renderJogos(); },
    'jogo-conferir': (b) => {
      const g = J.listar().find((x) => x.id === b.dataset.id);
      if (!g) return;
      estado.conf[g.jogo] = { aposta: g.dezenas.slice(), mes: g.mes || 0 };
      if (g.jogo !== estado.loteria) { estado.loteria = g.jogo; renderLoterias(); }
      mostrarAba('conferir', true);
    },
    'jogo-copiar': (b) => { const g = J.listar().find((x) => x.id === b.dataset.id); if (g) copiar(textoAposta(LL.LOTERIAS[g.jogo], g.dezenas, g.mes)); },
    'jogo-excluir': (b) => {
      const info = J.remover(b.dataset.id);
      if (!info) return;
      renderJogos();
      toast('Aposta excluída.', { rotulo: 'Desfazer', fn: () => { J.restaurar(info); renderJogos(); } });
    },
    'backup': () => abrirBackup(),
    'backup-copiar': () => copiar($('#backupSaida').value),
    'backup-importar': () => {
      const r = J.importar($('#backupEntrada').value);
      if (r.erro) { toast(cap(r.erro) + '.'); return; }
      fecharFolha();
      renderJogos();
      toast(`${F.plural(r.importados, 'aposta importada', 'apostas importadas')}${r.ignorados ? ` · ${r.ignorados} ignorada${r.ignorados > 1 ? 's' : ''} (repetidas ou inválidas)` : ''}.`);
    },
    'atualizar-todas': () => atualizarTodas()
  };

  /* passos dos filtros: "filtro-min:soma" / "filtro-max:soma" */
  function acaoFiltro(nomeAcao, b) {
    const [tipo, nome] = nomeAcao.split(':');
    const j = lot(), g = cfgGerador(j), f = g.filtros[nome];
    const d = Number(b.dataset.delta) * (nome === 'soma' ? (j.total > 60 ? 10 : 5) : 1);
    if (tipo === 'filtro-min') f.min = Math.max(f.limites[0], Math.min(f.max, f.min + d));
    else f.max = Math.min(f.limites[1], Math.max(f.min, f.max + d));
    g.resultado = null;
    renderGerador();
  }

  document.addEventListener('click', (e) => {
    const alvo = e.target.closest('[data-acao]');
    if (alvo) {
      const a = alvo.dataset.acao;
      if (a.startsWith('filtro-min:') || a.startsWith('filtro-max:')) { acaoFiltro(a, alvo); return; }
      if (acoes[a]) { e.preventDefault(); acoes[a](alvo, e); }
      return;
    }
    // toque numa barra do gráfico
    const barra = e.target.closest('.grafico .alvo');
    if (barra) {
      const i = Number(barra.dataset.indice);
      if (barra.closest('#graficoMes')) estado.selMes = estado.selMes === i ? null : i;
      else estado.selClasse = estado.selClasse === i ? null : i;
      renderEstatisticas();
      return;
    }
    if (e.target === $('#folha')) fecharFolha();
  });

  document.addEventListener('change', (e) => {
    const c = e.target.dataset && e.target.dataset.campo;
    if (!c) return;
    const j = lot();
    if (c === 'ger-mes') { cfgGerador(j).mes = Number(e.target.value); renderGerador(); }
    if (c === 'conf-mes') { cfgConf(j).mes = Number(e.target.value); renderConferir(); }
    if (c === 'filtro-ativo') {
      const g = cfgGerador(j);
      g.filtros[e.target.dataset.nome].ativo = e.target.checked;
      g.resultado = null;
      renderGerador();
    }
  });

  document.addEventListener('toggle', (e) => {
    if (e.target.dataset && e.target.dataset.acaoToggle === 'tabela-dezenas') estado.tabelaAberta = e.target.open;
  }, true);

  document.addEventListener('submit', (e) => {
    const f = e.target.dataset.form;
    if (!f) return;
    e.preventDefault();
    if (f === 'ir-concurso') {
      const n = Number(new FormData(e.target).get('n'));
      if (n) abrirConcurso(n);
    }
    if (f === 'conf-digitar') {
      const j = lot();
      const nums = String(new FormData(e.target).get('texto') || '').match(/\d+/g) || [];
      const d = Array.from(new Set(nums.map(Number))).filter((x) => x >= j.min && x <= j.max).sort((a, b) => a - b);
      const fora = nums.length - d.length;
      if (!d.length) { toast('Nenhuma dezena válida no texto.'); return; }
      cfgConf(j).aposta = d.slice(0, j.aposta[1]);
      estado.digitar = false;
      renderConferir();
      if (fora > 0 || d.length > j.aposta[1]) toast('Algumas dezenas repetidas ou fora do volante foram ignoradas.');
    }
  });

  for (const b of document.querySelectorAll('.aba')) b.addEventListener('click', () => mostrarAba(b.dataset.aba, true));
  $('#btnAtualizar').addEventListener('click', () => sincronizar(estado.loteria));
  $('#btnSobre').addEventListener('click', abrirSobre);

  let relogioResize = null;
  window.addEventListener('resize', () => {
    clearTimeout(relogioResize);
    relogioResize = setTimeout(() => { if (estado.aba === 'estatisticas') desenharGraficos(); }, 150);
  });

  /* botão "voltar" do Android (chamado pelo MainActivity): true = tratado aqui */
  window.voltar = function () {
    if (!$('#folha').hidden) { fecharFolha(); return true; }
    if (estado.aba !== 'resultado') { mostrarAba('resultado', true); return true; }
    return false;
  };

  /* ---------------- início ---------------- */
  async function iniciar() {
    document.documentElement.dataset.loteria = estado.loteria;
    const migrados = J.migrarAntigos();
    renderLoterias();
    mostrarAba(estado.aba);
    atualizarContador();
    if (migrados) toast(`${F.plural(migrados, 'jogo do app antigo foi trazido', 'jogos do app antigo foram trazidos')} para Meus jogos.`, null, 6000);
    await sincronizar(estado.loteria, true);
    for (const id of LL.ORDEM) if (id !== estado.loteria) await sincronizar(id, true);
  }

  LL.app = { estado, mostrarAba, trocarLoteria, renderAtual, abrirConcurso, toast };
  iniciar();
})(window.LL);
