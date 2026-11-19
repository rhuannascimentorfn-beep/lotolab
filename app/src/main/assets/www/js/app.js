/*
 * LotoLab — as telas.
 *
 * Mesmo desenho dos outros apps (Oficina Maneger, Loja CarManager): o início tem
 * o cabeçalho na cor da loteria, a faixa de números e os cartões de menu; cada
 * cartão abre uma tela com barra de título e "voltar". Cada tela é desenhada por
 * uma função render*() a partir do estado; os toques chegam por delegação
 * (data-acao).
 */
(function (LL) {
  'use strict';
  const F = LL.fmt, D = LL.dados, A = LL.analise, C = LL.conferencia, G = LL.gerador, J = LL.jogos, S = LL.sugestao;
  const $ = (s, r) => (r || document).querySelector(s);
  const TELAS = ['inicio', 'resultado', 'sugestao', 'estatisticas', 'gerador', 'conferir', 'jogos'];
  const PERIODOS = [[50, 'Últimos 50'], [100, '100'], [500, '500'], [0, 'Todos']];

  /* ícones de traço, no jeito dos outros apps */
  const TRACOS = {
    voltar: '<path d="m15 18-6-6 6-6"/>',
    seta: '<path d="m9 18 6-6-6-6"/>',
    desce: '<path d="m6 9 6 6 6-6"/>',
    resultado: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    sugestao: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    estatisticas: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    gerador: '<path d="M16 4h4v4"/><path d="M4 20 20 4"/><path d="M20 16v4h-4"/><path d="M15 15l5 5"/><path d="M4 4l5 5"/>',
    conferir: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.5 9.5"/>',
    jogos: '<path d="M6.5 3.5h11a1 1 0 0 1 1 1V21l-6.5-4.2L5.5 21V4.5a1 1 0 0 1 1-1z"/>',
    copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
    salvar: '<path d="M6.5 3.5h11a1 1 0 0 1 1 1V21l-6.5-4.2L5.5 21V4.5a1 1 0 0 1 1-1z"/><path d="M12 7.5v6M9 10.5h6"/>',
    excluir: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    alerta: '<path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="9"/>',
    atualizar: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    backup: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5v.01"/>',
    lupa: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    ordenar: '<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/>'
  };
  const ico = (n, t) => `<svg width="${t || 20}" height="${t || 20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRACOS[n]}</svg>`;
  const marca = (t) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" aria-hidden="true"><use href="#marca"/></svg>`;

  /* ---------------- estado ---------------- */
  const pref = D.guarda.ler('pref', {});
  const estado = {
    loteria: LL.LOTERIAS[pref.loteria] ? pref.loteria : 'lotofacil',
    tela: 'inicio',
    periodo: PERIODOS.some((p) => p[0] === pref.periodo) ? pref.periodo : 0,
    metrica: null,
    ordem: { campo: 'dezena', dir: 1 },
    selDezena: null,
    selClasse: null,
    selMes: null,
    tabelaEstrutura: false,
    tabelaAberta: false,
    anteriores: 10,
    sinc: {},                 // por loteria: { rodando, feitos, total, erro }
    ger: {},
    conf: {},
    digitar: false,
    filtroJogos: 'todas',
    ordemJogos: ['recentes', 'antigas', 'acertos', 'melhor', 'loteria'].includes(pref.ordemJogos) ? pref.ordemJogos : 'recentes',
    formatoJogo: null,
    av: {},                   // "avalie seus números", por loteria
    novidades: D.guarda.ler('novidades', 0)
  };
  const lot = () => LL.LOTERIAS[estado.loteria];
  const dz = (n) => String(n).padStart(2, '0');
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const tentouDetalhe = new Set();
  const hojeIso = () => new Date().toISOString().slice(0, 10);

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
    D.guarda.gravar('pref', { loteria: estado.loteria, periodo: estado.periodo, ordemJogos: estado.ordemJogos });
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

  function descrevePremios(j, c) {
    if (!c.premiado) return 'sem prêmio';
    const partes = c.premios.map((p) => (p.qtd > 1 ? `${F.int(p.qtd)} × ` : '') + LL.nomeFaixa(j, p.k));
    if (c.mesAcertou) partes.push((c.premioMes && c.premioMes.qtd > 1 ? `${F.int(c.premioMes.qtd)} × ` : '') + 'Mês de Sorte');
    let s = partes.join(' + ');
    if (c.total) s += ` · ${c.totalExato ? '' : 'a partir de '}${F.moeda(c.total)}`;
    return s;
  }

  const aviso = (txt, tipo) => `<p class="aviso-linha${tipo ? ' ' + tipo : ''}">${ico('alerta', 16)}<span>${txt}</span></p>`;

  function appbar(titulo, sub, direita) {
    return `<header class="appbar">
      <button class="back" type="button" data-acao="inicio" aria-label="Voltar ao início">${ico('voltar', 22)}</button>
      <div class="appbar-t"><b>${titulo}</b><small>${sub}</small></div>
      ${direita == null ? `<button class="lot-chip" type="button" data-acao="escolher-loteria" aria-label="Trocar de loteria (agora ${lot().nome})">${lot().nome}${ico('desce', 16)}</button>` : direita}
    </header>`;
  }

  /* ---------------- situação da atualização ---------------- */
  function conexaoInfo() {
    const j = lot();
    const s = estado.sinc[j.id] || {};
    const info = D.estadoSinc(j.id);
    const ultData = D.historico(j.id).slice(-1)[0].data;
    if (s.rodando) {
      return { cls: 'rodando', txt: s.total ? `<b>Baixando da CAIXA</b> · ${s.feitos} de ${s.total} concursos` : '<b>Consultando a CAIXA</b>…', troca: 'aguarde' };
    }
    if (info && info.erro && !(info.em && info.tentativa && info.em > info.tentativa)) {
      return { cls: 'off', txt: `<b>Sem conexão</b> · dados até ${F.data(ultData)}`, troca: 'tentar' };
    }
    if (info && info.em) return { cls: 'ok', txt: `<b>Atualizado</b> · ${F.quando(info.em)}`, troca: 'atualizar' };
    return { cls: '', txt: `<b>Dados até</b> ${F.data(ultData)} · toque para buscar os novos`, troca: 'atualizar' };
  }
  const conexaoHtml = () => {
    const c = conexaoInfo();
    return `<button class="conexao ${c.cls}" type="button" data-acao="atualizar"><span class="pt"></span><span class="tx">${c.txt}</span><span class="troca">${c.troca}</span></button>`;
  };
  function atualizarConexao() {
    const c = conexaoInfo();
    for (const el of document.querySelectorAll('.conexao')) {
      el.className = 'conexao ' + c.cls;
      el.innerHTML = `<span class="pt"></span><span class="tx">${c.txt}</span><span class="troca">${c.troca}</span>`;
    }
  }

  /* ---------------- navegação ---------------- */
  function ir(tela, empilhar) {
    if (!TELAS.includes(tela)) tela = 'inicio';
    const antes = estado.tela;
    estado.tela = tela;
    for (const id of TELAS) $('#s-' + id).hidden = id !== tela;
    if (tela === 'jogos' && estado.novidades) {
      estado.novidades = 0;
      D.guarda.gravar('novidades', 0);
    }
    renderAtual();
    window.scrollTo(0, 0);
    // o "voltar" do navegador (e do Android) volta para o início
    if (empilhar !== false && tela !== 'inicio') {
      try {
        if (antes === 'inicio' || (antes === 'jogos' && tela === 'conferir')) history.pushState({ tela }, '');
        else history.replaceState({ tela }, '');
      } catch (e) { /* sem histórico: o botão de voltar da barra resolve */ }
    }
  }

  function voltarInicio() {
    if (history.state && history.state.tela && history.state.tela !== 'inicio') { history.back(); return; }
    ir('inicio', false);
  }

  function renderAtual() {
    ({ inicio: renderInicio, resultado: renderResultado, sugestao: renderSugestao, estatisticas: renderEstatisticas, gerador: renderGerador,
      conferir: renderConferir, jogos: renderJogos })[estado.tela]();
  }

  function trocarLoteria(id) {
    if (!LL.LOTERIAS[id]) return;
    const mudou = id !== estado.loteria;
    estado.loteria = id;
    if (mudou) {
      estado.selDezena = null; estado.selClasse = null; estado.selMes = null;
      estado.metrica = null; estado.anteriores = 10; estado.digitar = false;
    }
    LL.cores.aplicar(lot().cor);
    renderAtual();
    salvarPref();
    const info = D.estadoSinc(id);
    // passa na CAIXA se esta loteria não foi conferida há mais de 10 minutos
    if (mudou && (!info || !info.em || Date.now() - new Date(info.em).getTime() > 600000)) sincronizar(id);
  }

  /* ================= INÍCIO ================= */
  function menuBtn(tela, titulo, sub, primario, alerta) {
    return `<button class="menu-btn${primario ? ' primary' : ''}" type="button" data-acao="ir" data-tela="${tela}">
      <span class="ico">${ico(tela, 21)}</span>
      <span class="tx"><b>${titulo}</b><small>${sub}</small></span>
      ${alerta || ''}
      <span class="arw">${ico('seta', 17)}</span>
    </button>`;
  }

  function renderInicio() {
    const j = lot();
    const h = D.historico(j.id);
    const ult = h[h.length - 1];
    const det0 = D.ultimoDetalhe(j.id);
    const det = det0 && det0.n === ult.n ? det0 : null;
    const prox = det && det.proximo;

    $('#loterias').innerHTML = LL.ORDEM.map((id) =>
      `<button type="button" data-acao="loteria" data-id="${id}" aria-pressed="${id === estado.loteria}">${LL.LOTERIAS[id].nome}</button>`).join('');

    $('#strip').innerHTML = `
      <div><b>${F.int(ult.n)}</b><small>Último concurso</small></div>
      <div><b>${prox && prox.estimativa ? F.moedaMini(prox.estimativa) : '—'}</b><small>Próximo prêmio</small></div>
      <div><b>${prox && prox.data ? F.diaCurto(prox.data) : '—'}</b><small>Próximo sorteio</small></div>`;

    const fr = A.frequencias(j, h, 0);
    const mais = fr.linhas.slice().sort((a, b) => b.vezes - a.vezes || a.dezena - b.dezena)[0];
    const meus = J.listar();
    const alerta = estado.novidades
      ? `<span class="alerta ok">${F.plural(estado.novidades, 'prêmio', 'prêmios')}</span>`
      : '';
    const estadoUlt = det ? (det.acumulado ? ' · acumulou' : ' · saiu a faixa principal') : '';
    $('#menu').innerHTML = [
      menuBtn('resultado', 'Resultado', `Concurso ${F.int(ult.n)} · ${F.diaCurto(ult.data)}${estadoUlt}`, true),
      menuBtn('sugestao', 'Sugestão do dia', subSugestao(j)),
      menuBtn('estatisticas', 'Estatísticas', j.aposta[0] === j.sorteadas ? 'Dê nota aos seus números, estude o formato e monte seu jogo' : `Dê nota aos seus números · ${F.int(h.length)} concursos`),
      menuBtn('gerador', 'Gerador de apostas', `Ao acaso, no formato que você escolher · ${F.moeda(j.preco)}`),
      menuBtn('jogos', 'Meus jogos', meus.length ? `${F.plural(meus.length, 'aposta guardada', 'apostas guardadas')} · conferidas sozinhas` : 'Guarde apostas e o app confere sozinho', alerta)
    ].join('');

    atualizarConexao();
    $('#versaoApp').textContent = 'versão ' + (window.LOTOLAB_VERSAO || '—');
  }

  /* ================= SUGESTÃO DO DIA ================= */
  function subSugestao(j) {
    const pl = S.placar(j.id, 10);
    return `Concurso ${F.int(S.proximo(j.id))} · últimos 10: média ${F.dec(pl.media, 1)} acertos`;
  }

  function dezenasComAcertos(d, acertadas) {
    const a = new Set(acertadas);
    return d.map((n) => (a.has(n) ? `<b>${dz(n)}</b>` : dz(n))).join(' ');
  }

  function renderSugestao() {
    const j = lot();
    const n = S.proximo(j.id);
    const s = S.doConcurso(j.id, n);
    const det = D.ultimoDetalhe(j.id);
    const prox = det && det.proximo && det.proximo.n === n ? det.proximo : null;
    const pl = S.placar(j.id, 10);
    const b = j.aposta[0];

    const topo = `<div class="ficha-top">
      <span class="eyebrow">Sugestão para o concurso ${F.int(n)}</span>
      <div class="nm">${prox && prox.data ? cap(F.dataLonga(prox.data)) : 'Próximo sorteio'}</div>
      ${s ? `${j.temMes ? `<div class="tg"><span class="badge acc">Mês de Sorte: ${LL.MESES[s.mes] || '—'}</span></div>` : ''}
      ${bolas(s.dezenas, { tam: j.total > 60 ? 'p' : 'g' })}
      <div class="acoes-linha">
        <button type="button" class="btn gho sm" data-acao="sug-copiar">${ico('copiar')}Copiar</button>
        <button type="button" class="btn pri sm" data-acao="sug-salvar">${ico('salvar')}Salvar em Meus jogos</button>
      </div>` : '<p class="texto">Não deu para montar a sugestão agora.</p>'}
    </div>`;

    const dif = pl.media - pl.esperadoAcertos;
    const leitura = dif > pl.margem ? 'acima do que o acaso costuma dar' : dif < -pl.margem ? 'abaixo do que o acaso costuma dar' : 'dentro do que o acaso costuma dar';
    const secPlacar = `<section class="sec">
      <div class="sec-h"><h2>Como as sugestões se saíram</h2><span class="count">últimos ${pl.linhas.length}</span></div>
      <div class="sec-b">
        <div class="hist-strip">
          <div><b>${F.dec(pl.media, 1)}</b><small>Média de acertos</small></div>
          <div><b>${F.int(pl.premiadas)}</b><small>${pl.premiadas === 1 ? 'Premiada' : 'Premiadas'}</small></div>
          <div><b>${F.int(pl.melhor)}</b><small>Melhor</small></div>
        </div>
        <p class="nota" style="margin:0">Uma aposta qualquer de ${b} dezenas acerta em média <b>${F.dec(pl.esperadoAcertos, 1)}</b> e seria premiada em ${F.dec(pl.esperadoPremiadas, 1)} de ${pl.linhas.length} concursos. A média das sugestões está <b>${leitura}</b> (±${F.dec(pl.margem, 1)} em ${pl.linhas.length} concursos).</p>
      </div>
      ${pl.linhas.map((x) => `<button type="button" class="linha" data-acao="abrir-concurso" data-n="${x.c.n}" aria-label="Concurso ${x.c.n}">
        <span class="plate">${F.int(x.c.n)}</span>
        <span class="nm">${cap(F.diaSemana(x.c.data))}, ${F.data(x.c.data)}</span>
        <span class="badge ${x.r.premiado ? 'ok' : 'mut'}">${x.r.premiado ? ico('ok', 12) : ''}${F.plural(x.r.h, 'acerto', 'acertos')}${x.r.mesAcertou ? ' + mês' : ''}</span>
        <span class="d2 dezenas-mono">${dezenasComAcertos(x.s.dezenas, x.r.acertadas)}${j.temMes ? ' · ' + (LL.MESES[x.s.mes] || '') : ''}</span>
        ${x.r.premiado ? `<span class="d2 nota" style="margin:0">${descrevePremios(j, x.r)}</span>` : ''}
      </button>`).join('')}
    </section>`;

    const nota = `<div class="legal"><p>A sugestão de cada concurso é sorteada ao acaso, com os filtros padrão do Gerador, a partir de uma semente fixa pelo número do concurso: sai sempre a mesma e fica decidida antes do resultado. Em negrito, as dezenas que saíram.</p>
      <p>Ficar perto do esperado é o normal. Nenhuma sugestão, filtro ou estatística aumenta a chance de acerto.</p></div>`;

    const segLot = `<div class="seg-lot" role="group" aria-label="Loteria">${LL.ORDEM.map((id) =>
      `<button type="button" data-acao="loteria" data-id="${id}" aria-pressed="${id === estado.loteria}"><i style="background:${LL.LOTERIAS[id].cor}"></i>${LL.LOTERIAS[id].nome}</button>`).join('')}</div>`;

    $('#s-sugestao').innerHTML = appbar('Sugestão do dia', `concurso ${F.int(n)}${prox && prox.data ? ' · ' + F.diaCurto(prox.data) : ''}`, '') +
      `<div class="corpo">${segLot}${topo}${secPlacar}${nota}</div>`;
  }

  /* ================= RESULTADO ================= */
  function tabelaRateio(j, det) {
    return `<div class="tab-rola"><table class="tabela">
      <thead><tr><th>Faixa</th><th class="d">Ganhadores</th><th class="d">Prêmio</th></tr></thead>
      <tbody>${det.rateio.map((f) => `<tr><td>${nomeFaixaN(j, f.faixa)}</td>
        <td class="d">${f.ganhadores ? F.int(f.ganhadores) : '—'}</td>
        <td class="d">${f.ganhadores ? F.moeda(f.premio) : (f.faixa === 1 ? 'acumulou' : '—')}</td></tr>`).join('')}</tbody>
    </table></div>`;
  }

  function renderResultado() {
    const j = lot();
    const h = D.historico(j.id);
    const ult = h[h.length - 1];
    const det0 = D.ultimoDetalhe(j.id);
    const det = det0 && det0.n === ult.n ? det0 : null;
    if (!det && !tentouDetalhe.has(j.id + ult.n)) {
      tentouDetalhe.add(j.id + ult.n);
      D.detalhe(j.id, ult.n).then(() => { if (estado.tela === 'resultado' && lot() === j) renderResultado(); }).catch(() => {});
    }

    const topo = `<div class="ficha-top">
      <span class="eyebrow">Concurso ${F.int(ult.n)}</span>
      <div class="nm">${cap(F.dataLonga(ult.data))}</div>
      ${det || j.temMes ? `<div class="tg">${det ? (det.acumulado ? '<span class="badge new">Acumulou</span>' : '<span class="badge ok">Saiu a faixa principal</span>') : ''}
        ${j.temMes ? `<span class="badge acc">Mês de Sorte: ${LL.MESES[ult.mes] || '—'}</span>` : ''}</div>` : ''}
      ${bolas(ult.d, { tam: 'g' })}
    </div>`;

    const local = det && det.local ? F.esc(nomeProprio(det.local)) + (det.cidade ? ', ' + F.esc(nomeProprio(det.cidade)) : '') : '—';
    const premiacao = `<section class="sec">
      <div class="sec-h"><h2>Premiação</h2>${det ? `<span class="count">${F.plural(det.rateio.length, 'faixa', 'faixas')}</span>` : ''}</div>
      <div class="sec-b">${det ? `${tabelaRateio(j, det)}
        <div class="dados">
          <div><small>Arrecadação</small><b class="mono">${F.moeda(det.arrecadado)}</b></div>
          <div><small>Sorteio</small><b>${local}</b></div>
          ${det.ganhadoresLocais.length ? `<div class="largo"><small>Ganhadores da faixa principal</small><b>${det.ganhadoresLocais.map(lugar).join(', ')}</b></div>` : ''}
        </div>` : '<p class="texto">A premiação deste concurso ainda não chegou. Toque em atualizar quando houver conexão.</p>'}</div>
    </section>`;

    const prox = det && det.proximo;
    const proximo = prox && prox.data ? `<section class="sec">
      <div class="hero"><small>Próximo concurso · ${F.int(prox.n)}</small>
        <div class="v">${prox.estimativa ? F.moeda(prox.estimativa) : '—'}</div>
        <span class="sub">Estimativa de prêmio · sorteio ${F.diaSemana(prox.data)}, ${F.data(prox.data)}</span>
      </div>
      <div class="sec-b" style="padding-top:10px">
        ${prox.data < hojeIso() ? aviso('Este sorteio já passou. Toque em atualizar para buscar o resultado.') : ''}
        ${det.acumuladoProximo ? `<p class="nota" style="margin:0">Já acumulado para a faixa principal: <b class="mono">${F.moeda(det.acumuladoProximo)}</b></p>` : ''}
      </div>
    </section>` : '';

    // seus jogos que valem para este concurso
    const meus = J.listar().filter((g) => g.jogo === j.id && J.inicio(g) <= ult.n);
    let secMeus = '';
    if (meus.length) {
      const confs = meus.map((g) => ({ g, c: C.conferirConcurso(j, g.dezenas, g.mes, ult, det) }));
      const premiados = confs.filter((x) => x.c.premiado);
      const total = premiados.reduce((s, x) => s + x.c.total, 0);
      secMeus = `<section class="sec">
        <div class="sec-h"><h2>Seus jogos neste concurso</h2>
          ${premiados.length ? `<span class="badge ok">${ico('ok', 12)}${F.plural(premiados.length, 'premiada', 'premiadas')}</span>` : '<span class="badge mut">sem prêmio</span>'}</div>
        <div class="sec-b">
          ${confs.slice(0, 4).map((x) => `<div>${bolas(x.g.dezenas, { tam: 'p', acertos: x.c.acertadas })}
            <p class="nota" style="margin-top:5px"><b>${x.c.h} acertos${x.c.mesAcertou ? ' + mês' : ''}</b> · ${descrevePremios(j, x.c)}</p></div>`).join('')}
          ${premiados.length && total ? `<p class="texto">Total em prêmios: <b class="mono">${F.moeda(total)}</b></p>` : ''}
          <div class="acoes-linha"><button type="button" class="btn gho sm" data-acao="ir" data-tela="jogos">Ver Meus jogos ${ico('seta', 15)}</button></div>
        </div>
      </section>`;
    }

    // concursos anteriores
    const anteriores = h.slice(Math.max(0, h.length - 1 - estado.anteriores), h.length - 1).reverse();
    const secAnteriores = `<section class="sec">
      <div class="grupo"><b>Concursos anteriores</b><small>toque para ver a premiação</small></div>
      ${anteriores.map((c) => `<button type="button" class="linha" data-acao="abrir-concurso" data-n="${c.n}" aria-label="Concurso ${c.n}">
        <span class="plate">${F.int(c.n)}</span>
        <span class="nm">${cap(F.diaSemana(c.data))}, ${F.data(c.data)}${j.temMes ? ' · ' + (LL.MESES[c.mes] || '') : ''}</span>
        <span class="arw">${ico('seta', 16)}</span>
        <span class="d2 dezenas-mono">${c.d.map(dz).join(' ')}</span>
      </button>`).join('')}
      <div class="sec-b" style="padding-top:12px;border-top:1px solid var(--line)">
        ${h.length - 1 > estado.anteriores ? '<div class="acoes-linha"><button type="button" class="btn gho sm" data-acao="mais-anteriores">Mostrar mais 10</button></div>' : ''}
        <form class="busca" data-form="ir-concurso">
          <span class="lupa">${ico('lupa', 16)}</span>
          <input class="entrada mono" name="n" type="number" inputmode="numeric" min="1" max="${ult.n}" placeholder="Abrir o concurso nº" aria-label="Número do concurso">
          <button class="btn gho" type="submit">Abrir</button>
        </form>
      </div>
    </section>`;

    const secRegras = `<details class="sec">
      <summary class="sec-h"><h2>Preços e chances</h2><span class="seta-sum">${ico('seta', 16)}</span></summary>
      <div class="sec-b">${tabelaRegras(j)}</div>
    </details>`;

    $('#s-resultado').innerHTML = appbar('Resultado', `concurso ${F.int(ult.n)} · ${F.data(ult.data)}`) + conexaoHtml() +
      `<div class="corpo">${topo}${premiacao}${proximo}${secMeus}${secAnteriores}${secRegras}${legal()}</div>`;
  }

  function tabelaRegras(j) {
    const linhas = [];
    for (let n = j.aposta[0]; n <= j.aposta[1]; n++) {
      linhas.push(`<tr><td class="num">${n}</td><td class="d">${F.int(C.apostasSimples(j, n))}</td>
        <td class="d">${F.moeda(C.custo(j, n))}</td><td class="d">${F.umEm(C.chanceAcertos(j, n, j.faixas[0]))}</td></tr>`);
    }
    const fixos = j.faixas.filter((k) => j.fixos[k] != null).map((k) => `${LL.nomeFaixa(j, k)}: ${F.moeda(j.fixos[k])}`);
    return `<p class="texto">${j.descricao}</p>
      <div class="tab-rola"><table class="tabela">
        <thead><tr><th>Dezenas</th><th class="d">Apostas</th><th class="d">Preço</th><th class="d">${F.esc(LL.nomeFaixa(j, j.faixas[0]))}</th></tr></thead>
        <tbody>${linhas.join('')}</tbody></table></div>
      <p class="nota" style="margin:0">Prêmios fixos: ${fixos.length ? fixos.join(' · ') : 'nenhum'}${j.temMes ? ` · Mês de Sorte: ${F.moeda(j.premioMes)}` : ''}. As demais faixas dividem o valor arrecadado entre os ganhadores. Preços da CAIXA conferidos em 12/11/2026.</p>`;
  }

  function legal() {
    return `<div class="legal"><p>Fonte dos resultados: Loterias CAIXA. App independente, sem vínculo com a CAIXA.</p>
      <p>Loteria é jogo de azar: nenhum método aumenta a chance de acerto. Proibido para menores de 18 anos.</p></div>`;
  }

  /* ---------- detalhe de um concurso (folha de baixo) ---------- */
  function conteudoConcurso(j, c, det, carregando) {
    const meus = J.listar().filter((g) => g.jogo === j.id && J.inicio(g) <= c.n);
    return `<div class="sec-b">
      <div><span class="eyebrow">${cap(F.dataLonga(c.data))}</span></div>
      ${bolas(c.d, { tam: 'g' })}
      ${j.temMes ? `<div><span class="badge acc">Mês de Sorte: ${LL.MESES[c.mes] || '—'}</span></div>` : ''}
      ${det && det.ordem.length ? `<p class="nota" style="margin:0">Ordem do sorteio: <span class="dezenas-mono">${det.ordem.map(dz).join(' · ')}</span></p>` : ''}
      ${det ? `${tabelaRateio(j, det)}
        <div class="dados">
          <div><small>Arrecadação</small><b class="mono">${F.moeda(det.arrecadado)}</b></div>
          <div><small>Faixa principal</small><b>${det.acumulado ? 'acumulou' : 'saiu'}</b></div>
          ${det.ganhadoresLocais.length ? `<div class="largo"><small>Ganhadores da faixa principal</small><b>${det.ganhadoresLocais.map(lugar).join(', ')}</b></div>` : ''}
        </div>`
        : `<p class="texto">${carregando ? 'Buscando a premiação na CAIXA…' : 'Sem conexão: a premiação deste concurso não pôde ser carregada.'}</p>`}
      ${meus.length ? `<div class="grupo" style="padding:8px 0 0"><b>Seus jogos</b></div>${meus.map((g) => {
        const r = C.conferirConcurso(j, g.dezenas, g.mes, c, det);
        return `<div>${bolas(g.dezenas, { tam: 'p', acertos: r.acertadas })}<p class="nota" style="margin-top:5px"><b>${r.h} acertos</b> · ${descrevePremios(j, r)}</p></div>`;
      }).join('')}` : ''}
    </div>`;
  }

  function abrirConcurso(n) {
    const j = lot();
    const h = D.historico(j.id);
    const c = h[n - h[0].n];
    if (!c || c.n !== n) { toast(`O concurso ${F.int(n)} não existe na ${j.nome}.`); return; }
    const det = D.detalheGuardado(j.id, n);
    const chave = 'concurso-' + j.id + '-' + n;
    abrirFolha(`${j.nome} · concurso ${F.int(n)}`, conteudoConcurso(j, c, det, !det), chave);
    if (!det) {
      D.detalhe(j.id, n).then((d) => {
        if (folhaAberta === chave) $('#folhaCorpo').innerHTML = conteudoConcurso(j, c, d, false);
      }).catch(() => {
        if (folhaAberta === chave) $('#folhaCorpo').innerHTML = conteudoConcurso(j, c, null, false);
      });
    }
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

    const chipsPeriodo = `<div class="chips" role="group" aria-label="Período">${PERIODOS.map(([v, r]) =>
      `<button type="button" data-acao="periodo" data-valor="${v}" aria-pressed="${estado.periodo === v}">${r}</button>`).join('')}</div>`;

    const hero = `<div class="hero">
      <small>Uniformidade das dezenas</small>
      <div class="v">${pTexto}</div>
      <span class="delta ${p >= 0.05 ? 'ok' : 'sinal'}">${leitura}</span>
    </div>
    <div class="tiles">
      <div><b>${F.int(fr.T)}</b><small>Concursos</small><i>${estado.periodo ? 'os mais recentes' : 'todo o histórico'}</i></div>
      <div><b>${dz(mais.dezena)}</b><small>Mais sorteada</small><i>${F.int(mais.vezes)} · ${F.pct(mais.pct)}</i></div>
      <div><b>${dz(menos.dezena)}</b><small>Menos sorteada</small><i>${F.int(menos.vezes)} · ${F.pct(menos.pct)}</i></div>
    </div>`;

    // mapa de frequência no formato do volante
    const porDezena = new Map(fr.linhas.map((l) => [l.dezena, l]));
    const denso = j.total > 60;
    const sel = estado.selDezena != null ? porDezena.get(estado.selDezena) : null;
    const atSel = sel ? at.linhas.find((l) => l.dezena === sel.dezena) : null;
    const infoSel = sel
      ? `<b>Dezena ${dz(sel.dezena)}:</b> ${F.int(sel.vezes)} vezes em ${F.int(fr.T)} concursos (${F.pct(sel.pct)}), esperado ${F.int(fr.esperado)} · desvio ${sel.z >= 0 ? '+' : '−'}${F.dec(Math.abs(sel.z), 1)}σ · atraso atual ${F.int(atSel.atual)}, recorde ${F.int(atSel.maior)}`
      : `Toque numa dezena para ver os números. Esperado por dezena: <b>${F.int(fr.esperado)} vezes</b> (${F.pct(fr.pEsperado)}).`;
    const blocoMapa = `<div class="bloco">
      <h3>Frequência no período</h3>
      <p class="sub">Quanto cada dezena saiu, comparado com o esperado</p>
      <div class="calor${denso ? ' denso' : ''}" style="--cols:${j.colunasVolante}">${j.ordemVolante.map((n) => {
        const l = porDezena.get(n);
        return `<button type="button" class="${LL.graficos.classeDesvio(l.z)}" data-acao="sel-dezena" data-n="${n}" aria-pressed="${estado.selDezena === n}" title="${dz(n)}: ${l.vezes} vezes"><b>${dz(n)}</b><small>${F.int(l.vezes)}</small></button>`;
      }).join('')}</div>
      <div class="escala" aria-label="Legenda">
        <span><i class="cl-n2"></i>≤ −2σ</span><span><i class="cl-n1"></i>−1 a −2σ</span><span><i></i>±1σ</span><span><i class="cl-p1"></i>+1 a +2σ</span><span><i class="cl-p2"></i>≥ +2σ</span>
      </div>
      <p class="info-sel">${infoSel}</p>
      ${p < 0.05 ? aviso(`Neste período as diferenças entre dezenas passam do que o acaso costuma produzir (${pTexto}). O efeito é pequeno: a mais sorteada saiu em ${F.pct(mais.pct)} dos concursos e a menos sorteada em ${F.pct(menos.pct)}, contra ${F.pct(fr.pEsperado)} esperados. Um desvio do passado não garante que se repita no próximo sorteio.`) : ''}
      <p class="nota">σ é o desvio-padrão: mede a distância do esperado. Entre ${j.total} dezenas é normal que ${foraDe2} ${foraDe2 === 1 ? 'passe' : 'passem'} de 2σ só por acaso; o teste de uniformidade (p) olha todas juntas — p acima de 0,05 quer dizer que as diferenças cabem no acaso.</p>
    </div>`;

    // atrasos
    const atrasadas = at.linhas.slice().sort((a, b) => b.atual - a.atual || a.dezena - b.dezena).slice(0, 8);
    const seguidas = at.linhas.filter((l) => l.seguidas >= 2).sort((a, b) => b.seguidas - a.seguidas || a.dezena - b.dezena).slice(0, 8);
    const pDez = j.sorteadas / j.total;
    const blocoAtraso = `<div class="bloco">
      <h3>Atrasos</h3>
      <p class="sub">As dezenas há mais tempo sem sair; a barra compara com o recorde de cada uma</p>
      <div class="rank">${atrasadas.map((l) => `<div>
        <div class="rk-l"><span class="dz">${dz(l.dezena)}</span><span>${l.atual === 1 ? '1 concurso sem sair' : F.int(l.atual) + ' concursos sem sair'}</span><small>recorde ${F.int(l.maior)}</small></div>
        <div class="rk-t" title="atraso atual contra o recorde da dezena"><i style="width:${Math.min(100, l.atual / Math.max(1, l.maior) * 100).toFixed(1)}%"></i></div></div>`).join('')}</div>
      ${seguidas.length ? `<p class="info-sel"><b>Saindo seguidas:</b> ${seguidas.map((l) => `${dz(l.dezena)} (${l.seguidas})`).join(', ')}</p>` : ''}
      <p class="nota">Cada dezena tem ${F.pct(pDez, pDez < 0.1 ? 1 : 0)} de chance em qualquer concurso, tenha saído ou não no anterior: o sorteio não tem memória. Atraso descreve o passado; não deixa a dezena mais perto de sair.</p>
    </div>`;

    // formato dos sorteios: explica cada medida, escolhe uma faixa de cada e gera o jogo
    const est = A.estrutura(j, h, estado.periodo, estado.metrica);
    const met = A.METRICAS[estado.metrica];
    const vale = formatoValeAposta(j);
    const esc = escolhasDe(j);
    const ult = h[h.length - 1], ant = h[h.length - 2], ant2 = h[h.length - 3];
    const lista = est.classes.lista;
    const vUlt = A.metrica(j, estado.metrica, ult.d, ant.d);
    const vAnt = A.metrica(j, estado.metrica, ant.d, ant2.d);
    const idxUlt = classeDoValor(lista, vUlt);
    const idxEsc = vale && esc[estado.metrica] ? lista.findIndex((c) => c.rotulo === esc[estado.metrica].rotulo) : -1;
    const idxSel = vale ? (idxEsc >= 0 ? idxEsc : null) : estado.selClasse;
    const itens = lista.map((c) => ({ rotulo: c.rotulo, valor: c.pct, esperado: c.esperado,
      titulo: `${c.rotulo}: ${F.pct(c.pct)} (esperado ${F.pct(c.esperado)})` }));
    const selC = idxSel != null ? lista[idxSel] : null;
    const tipicos = G.filtrosPadrao(j, j.sorteadas);
    const infoFormato = vale
      ? (selC ? `Sua escolha: <b>${F.esc(selC.rotulo)} ${met.curto}</b> · saiu em ${F.int(selC.vezes)} sorteios (${F.pct(selC.pct)}), esperado pelo acaso ${F.pct(selC.esperado)}. <button type="button" class="btn link" data-acao="formato-tirar">tirar</button>`
        : `Toque numa barra para escolher essa faixa no seu jogo. Último concurso: <b>${vUlt}</b> · anterior: <b>${vAnt}</b> · média ${F.dec(est.media, 2)} (acaso ${F.dec(est.teorica.media, 2)}).`)
      : (selC ? `<b>${F.esc(selC.rotulo)}:</b> ${F.int(selC.vezes)} sorteios (${F.pct(selC.pct)}), esperado ${F.pct(selC.esperado)}`
        : `Último concurso: <b>${vUlt}</b> · anterior: <b>${vAnt}</b> · média ${F.dec(est.media, 2)} (acaso ${F.dec(est.teorica.media, 2)}).`);
    const comparacao = `<div class="tab-rola" style="margin-top:12px"><table class="tabela">
      <thead><tr><th>Medida</th><th class="d">${F.int(ult.n)}</th><th class="d">${F.int(ant.n)}</th><th class="d">Típico</th>${vale ? '<th class="d">Sua escolha</th>' : ''}</tr></thead>
      <tbody>${j.metricas.map((m) => `<tr${m === estado.metrica ? ' class="destaque"' : ''}><td>${A.METRICAS[m].nome}</td>
        <td class="d">${A.metrica(j, m, ult.d, ant.d)}</td><td class="d">${A.metrica(j, m, ant.d, ant2.d)}</td>
        <td class="d">${tipicos[m].min}–${tipicos[m].max}</td>${vale ? `<td class="d">${esc[m] ? `<b>${F.esc(esc[m].rotulo)}</b>` : '—'}</td>` : ''}</tr>`).join('')}</tbody>
    </table></div>`;
    const blocoEstrutura = `<div class="bloco" id="blocoFormato">
      <h3>${vale ? 'Formato · monte seu jogo' : 'Formato dos sorteios'}</h3>
      <p class="sub">${vale ? 'Em cada medida, toque numa barra do gráfico para escolher a faixa do seu jogo. No fim, gere o jogo com o formato que você montou.'
        : 'Na Lotomania a aposta tem 50 dezenas e o sorteio 20: o formato do sorteio não serve para montar a aposta. Para gerar, use o Gerador.'}</p>
      <div class="chips solto" role="group" aria-label="Medida">${j.metricas.map((m) =>
        `<button type="button" data-acao="metrica" data-valor="${m}" aria-pressed="${m === estado.metrica}">${A.METRICAS[m].nome}${vale && esc[m] ? `<i>${F.esc(esc[m].rotulo)}</i>` : ''}</button>`).join('')}</div>
      <p class="texto" style="margin:14px 0 10px"><b>${met.nome}:</b> ${met.explica}</p>
      ${visualFormato(j, estado.metrica, ult, ant)}
      <div class="legenda" style="margin-top:14px"><span><i></i>Sorteios no período</span><span><i class="esp"></i>Esperado pelo acaso</span><span>▼ último concurso</span></div>
      <div class="grafico" id="graficoEstrutura" data-marcado="${idxUlt}" data-itens='${JSON.stringify(itens).replace(/'/g, '&#39;')}'></div>
      <p class="info-sel">${infoFormato}</p>
      ${comparacao}
      <div class="acoes-linha" style="margin-top:10px"><button type="button" class="btn gho sm" data-acao="tabela-estrutura">${estado.tabelaEstrutura ? 'Esconder tabela' : 'Ver tabela da medida'}</button></div>
      ${estado.tabelaEstrutura ? `<div class="tab-rola" style="margin-top:10px"><table class="tabela">
        <thead><tr><th>${met.nome}</th><th class="d">Sorteios</th><th class="d">%</th><th class="d">Esperado</th></tr></thead>
        <tbody>${lista.map((c) => `<tr><td>${F.esc(c.rotulo)}</td><td class="d">${F.int(c.vezes)}</td><td class="d">${F.pct(c.pct)}</td><td class="d">${F.pct(c.esperado)}</td></tr>`).join('')}</tbody>
      </table></div>` : ''}
    </div>`;

    let barraFormato = '';
    if (vale) {
      const k = j.metricas.filter((m) => esc[m]).length;
      const cobH = k ? G.coberturaHistorica(j, filtrosEscolhidos(j), h, 0) : 1;
      barraFormato = `<div class="bar">
        <div class="amt"><small>${k ? `seu formato (${k} de ${j.metricas.length}) saiu em` : 'nenhuma medida escolhida'}</small><b>${k ? F.pct(cobH, 1) + ' dos sorteios' : 'jogo livre'}</b></div>
        ${k ? '<button type="button" class="btn gho" data-acao="formato-limpar">Limpar</button>' : ''}
        <button type="button" class="btn pri" data-acao="formato-gerar">${ico('gerador')}Gerar jogo</button>
      </div>`;
    }

    // mês da sorte
    let blocoMes = '';
    if (j.temMes) {
      const ms = A.meses(h, estado.periodo);
      const itensMes = ms.linhas.map((l) => ({ rotulo: LL.MESES[l.mes].slice(0, 3), valor: l.pct, esperado: 1 / 12,
        titulo: `${LL.MESES[l.mes]}: ${F.pct(l.pct)}` }));
      const sm = estado.selMes != null ? ms.linhas[estado.selMes] : null;
      blocoMes = `<div class="bloco">
        <h3>Mês de Sorte</h3>
        <p class="sub">Quantas vezes cada mês saiu · teste de uniformidade p = ${F.dec(ms.teste.p, 2)}</p>
        <div class="legenda"><span><i></i>Sorteios no período</span><span><i class="esp"></i>Esperado (1 em 12)</span></div>
        <div class="grafico" id="graficoMes" data-itens='${JSON.stringify(itensMes)}'></div>
        <p class="info-sel">${sm ? `<b>${LL.MESES[sm.mes]}:</b> ${F.int(sm.vezes)} sorteios (${F.pct(sm.pct)}), esperado ${F.pct(1 / 12)}`
          : `${F.int(ms.T)} sorteios no período · ${ms.teste.p >= 0.05 ? 'distribuição compatível com o acaso' : 'distribuição pouco comum para o acaso'}`}</p>
      </div>`;
    }

    // tabela completa
    const linhasTab = fr.linhas.map((l) => {
      const a = at.linhas[l.dezena - j.min];
      return { dezena: l.dezena, vezes: l.vezes, pct: l.pct, z: l.z, atual: a.atual, maior: a.maior, seguidas: a.seguidas };
    });
    const { campo, dir } = estado.ordem;
    linhasTab.sort((a, b) => (a[campo] - b[campo]) * dir || a.dezena - b.dezena);
    const th = (c, r) => `<th class="${c === 'dezena' ? '' : 'd'}"><button type="button" data-acao="ordenar" data-campo="${c}" ${campo === c ? `aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}>${r}</button></th>`;
    const secTabela = `<details class="sec" style="margin-top:18px;border-top:1px solid var(--line)" ${estado.tabelaAberta ? 'open' : ''} data-acao-toggle="tabela-dezenas">
      <summary class="sec-h"><h2>Tabela por dezena</h2><span class="seta-sum">${ico('seta', 16)}</span></summary>
      <div class="sec-b">
        <div class="tab-rola"><table class="tabela">
          <thead><tr>${th('dezena', 'Dezena')}${th('vezes', 'Vezes')}${th('pct', '%')}${th('z', 'Desvio')}${th('atual', 'Atraso')}${th('maior', 'Recorde')}${th('seguidas', 'Seguidas')}</tr></thead>
          <tbody>${linhasTab.map((l) => `<tr${l.dezena === estado.selDezena ? ' class="destaque"' : ''}><td class="num"><b>${dz(l.dezena)}</b></td><td class="d">${F.int(l.vezes)}</td><td class="d">${F.pct(l.pct)}</td>
            <td class="d ${l.z >= 2 ? 'pos' : l.z <= -2 ? 'neg' : ''}">${l.z >= 0 ? '+' : '−'}${F.dec(Math.abs(l.z), 1)}σ</td><td class="d">${F.int(l.atual)}</td><td class="d">${F.int(l.maior)}</td><td class="d">${l.seguidas || '—'}</td></tr>`).join('')}</tbody>
        </table></div>
        <p class="nota" style="margin:0">Vezes, % e desvio no período escolhido; atraso, recorde e seguidas em todo o histórico.</p>
      </div>
    </details>`;

    $('#s-estatisticas').classList.toggle('com-barra', !!barraFormato);
    $('#s-estatisticas').innerHTML = appbar('Estatísticas', `${F.int(fr.T)} concursos · ${F.data(ini.data)} a ${F.data(h[h.length - 1].data)}`) +
      `<div class="corpo">${chipsPeriodo}${hero}${blocoAvaliar(j, h)}${blocoEstrutura}${blocoMapa}${blocoMes}${blocoAtraso}${secTabela}</div>${barraFormato}`;
    desenharGraficos();
  }

  /* ---------- avalie seus números: nota de 0 a 10 ---------- */
  function cfgAv(j) {
    if (!estado.av[j.id]) estado.av[j.id] = { aposta: [], mes: 0, digitar: false };
    return estado.av[j.id];
  }

  function blocoAvaliar(j, h) {
    const a = cfgAv(j);
    const n = a.aposta.length;
    const marcadas = new Set(a.aposta);
    const valido = n >= j.aposta[0] && n <= j.aposta[1];
    const faixaTxt = j.aposta[0] === j.aposta[1] ? `${j.aposta[0]}` : `${j.aposta[0]} a ${j.aposta[1]}`;
    const salvos = J.listar().filter((g) => g.jogo === j.id).length;
    const falta = n < j.aposta[0] ? `Marque mais ${j.aposta[0] - n} ${j.aposta[0] - n === 1 ? 'dezena' : 'dezenas'} para ver a nota.` : `A aposta passou do máximo de ${j.aposta[1]} dezenas.`;
    return `<div class="bloco" id="blocoAvaliar">
      <h3>Avalie seus números</h3>
      <p class="sub">Marque a sua aposta (${faixaTxt} dezenas) e o app dá uma nota de 0 a 10.</p>
      <div class="volante${j.total > 60 ? ' denso' : ''}" style="--cols:${j.colunasVolante}">${j.ordemVolante.map((d) =>
        `<button type="button" class="cel${marcadas.has(d) ? ' marcada' : ''}" data-acao="av-dezena" data-n="${d}" aria-pressed="${marcadas.has(d)}" aria-label="Dezena ${dz(d)}">${dz(d)}</button>`).join('')}</div>
      <div class="acoes-linha" style="margin-top:10px">
        <span class="badge num ${valido ? 'acc' : 'mut'}">${n} marcadas</span>
        <button type="button" class="btn gho sm" data-acao="av-limpar" ${n ? '' : 'disabled'}>Limpar</button>
        <button type="button" class="btn gho sm" data-acao="av-digitar">Digitar</button>
        ${salvos ? '<button type="button" class="btn gho sm" data-acao="av-salvos">Um jogo salvo</button>' : ''}
      </div>
      ${a.digitar ? `<form class="campo" data-form="av-digitar" style="margin-top:10px"><span>Cole ou digite as dezenas separadas por espaço</span>
        <div class="busca"><input class="entrada mono" name="texto" inputmode="numeric" autocomplete="off" placeholder="Ex.: 01 04 07 10 …" style="padding-left:11px">
        <button class="btn pri" type="submit">Avaliar</button></div></form>` : ''}
      ${valido ? cartaoNota(j, h, a) : `<p class="info-sel">${falta}</p>`}
    </div>`;
  }

  function cartaoNota(j, h, a) {
    const r = LL.avaliacao.avaliar(j, a.aposta, h[h.length - 1], h);
    const ret = C.retrospecto(j, a.aposta, 0, h);
    const tab = C.tabelaChances(j, r.n);
    const rotulo = { boa: 'Boa aposta', razoavel: 'Razoável', fraca: 'Fraca' }[r.veredito];
    const foraDoComum = r.formato.medidas.filter((m) => !m.ok);
    const resumo = r.veredito === 'boa' ? 'Formato comum e sem desenho que muita gente joga.'
      : r.divisao.alertas.length && foraDoComum.length ? 'Formato fora do comum e com desenho que muita gente joga.'
        : r.divisao.alertas.length ? 'Formato comum, mas com desenho que muita gente joga.'
          : 'Formato fora do comum em ' + foraDoComum.map((m) => A.METRICAS[m.nome].nome.toLowerCase()).join(', ') + '.';
    const barra = (rot, v, expl) => `<div class="nota-parte"><div class="np-l"><span>${rot}</span><b>${F.dec(v, 1)}</b></div>
      <div class="medidor"><i style="width:${v * 10}%"></i></div><small>${expl}</small></div>`;
    return `<div class="nota-card nota-${r.veredito}">
      <div class="nota-topo">
        <div class="nota-num"><b>${F.dec(r.nota, 1)}</b><small>de 10</small></div>
        <div class="nota-tx"><span class="badge ${r.veredito === 'boa' ? 'ok' : r.veredito === 'razoavel' ? 'new' : 'warn'}">${rotulo}</span><p>${resumo}</p></div>
      </div>
      ${barra('Formato', r.formato.nota, 'o quanto parece com os sorteios de verdade')}
      ${barra('Divisão do prêmio', r.divisao.nota, 'sem desenhos populares, se ganhar divide com menos gente')}
      <div class="tab-rola"><table class="tabela">
        <thead><tr><th>Medida</th><th class="d">Sua aposta</th><th class="d">Típico</th><th class="d"></th></tr></thead>
        <tbody>${r.formato.medidas.map((m) => `<tr><td>${A.METRICAS[m.nome].nome}</td><td class="d"><b>${m.valor}</b></td><td class="d">${m.tipico[0]}–${m.tipico[1]}</td>
          <td class="d">${m.ok ? '<span class="badge ok">comum</span>' : `<span class="badge ${m.ponta < 0.01 ? 'warn' : 'new'}">${m.ponta < 0.01 ? 'muito raro' : 'incomum'}</span>`}</td></tr>`).join('')}</tbody>
      </table></div>
      ${r.divisao.alertas.length ? r.divisao.alertas.map((x) => aviso(F.esc(x.texto), x.peso >= 4 ? 'bad' : '')).join('')
        : `<p class="aviso-linha info">${ico('ok', 16)}<span>Nenhum desenho que muita gente joga: sem sequência longa, progressão, fileira do volante${j.max > 31 ? ', datas' : ''} ou resultado antigo.</span></p>`}
      <p class="texto">Na história: melhor resultado <b>${ret.melhor} acertos</b>; teria sido premiada em <b>${F.int(ret.concursosPremiados)}</b> dos ${F.int(ret.T)} concursos (o acaso dá ${F.int(ret.T * tab.algum)}).</p>
      <p class="nota" style="margin:0">A nota não mede chance: ${LL.nomeFaixa(j, j.faixas[0]).toLowerCase()} continua ${F.umEm(r.chance)}, igual a qualquer aposta de ${r.n} dezenas.</p>
      ${j.temMes ? `<label class="campo"><span>Mês de Sorte (para salvar)</span><select class="entrada" data-campo="av-mes"><option value="0">Escolha o mês</option>${LL.MESES.slice(1).map((m, i) => `<option value="${i + 1}" ${a.mes === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></label>` : ''}
      <div class="acoes-linha">
        <button type="button" class="btn gho sm" data-acao="av-copiar">${ico('copiar')}Copiar</button>
        <button type="button" class="btn pri sm" data-acao="av-salvar">${ico('salvar')}Salvar em Meus jogos</button>
      </div>
    </div>`;
  }

  function abrirSalvosAv() {
    const j = lot();
    const lista = J.listar().filter((g) => g.jogo === j.id);
    abrirFolha('Avaliar um jogo salvo', lista.map((g) => `<button class="opt" type="button" data-acao="av-usar" data-id="${g.id}">
      <span class="ico">${ico('jogos', 17)}</span><span class="d"><span class="dezenas-mono">${g.dezenas.map(dz).join(' ')}</span>
      <small>salva em ${F.data(g.criadoEm.slice(0, 10))}${g.origem ? ' · ' + F.esc(g.origem) : ''}</small></span></button>`).join(''), 'av-salvos');
  }

  /* ---------- formato: uma escolha por medida, guardada por loteria ---------- */
  const escolhas = D.guarda.ler('escolhas', {}) || {};
  const escolhasDe = (j) => (escolhas[j.id] = escolhas[j.id] || {});
  const gravarEscolhas = () => D.guarda.gravar('escolhas', escolhas);
  /* a aposta mínima tem o mesmo tamanho do sorteio (não vale na Lotomania: 50 contra 20) */
  const formatoValeAposta = (j) => j.aposta[0] === j.sorteadas;

  function classeDoValor(lista, v) {
    return lista.findIndex((c) => (c.pontaBaixa || v >= c.de) && (c.pontaAlta || v <= c.ate));
  }

  /* filtros do gerador: as medidas escolhidas na faixa escolhida, as outras livres */
  function filtrosEscolhidos(j) {
    const f = G.filtrosPadrao(j, j.sorteadas);
    const e = escolhasDe(j);
    for (const nome of Object.keys(f)) {
      if (e[nome]) { f[nome].ativo = true; f[nome].min = e[nome].min; f[nome].max = e[nome].max; }
      else f[nome].ativo = false;
    }
    return f;
  }

  /* desenho que explica a medida em cima do último concurso */
  function visualFormato(j, nome, ult, ant) {
    const conjuntos = {
      moldura: [j.molduraSet, 'moldura (borda do volante)'],
      primos: [j.primosSet, 'números primos'],
      pares: [new Set(j.universo.filter((x) => x % 2 === 0)), 'números pares']
    };
    if (conjuntos[nome]) {
      const [alvo, rot] = conjuntos[nome];
      const saiu = new Set(ult.d);
      const dentro = ult.d.filter((x) => alvo.has(x));
      return `<div class="mv${j.total > 60 ? ' denso' : ''}" style="--cols:${j.colunasVolante}">${j.ordemVolante.map((n) =>
        `<span class="${alvo.has(n) ? 'ouro' : ''}${saiu.has(n) ? ' saiu' : ''}">${dz(n)}</span>`).join('')}</div>
        <div class="legenda-volante"><span><i class="ouro"></i>${rot}</span><span><i class="ouro saiu"></i>saiu e é ${nome === 'moldura' ? 'da moldura' : nome === 'primos' ? 'primo' : 'par'}</span><span><i class="saiu"></i>saiu, fora</span></div>
        <p class="info-sel">No concurso ${F.int(ult.n)}: <b>${dentro.length} ${A.METRICAS[nome].curto}</b>${dentro.length ? ' — ' + dentro.map(dz).join(' ') : ''}</p>`;
    }
    if (nome === 'repetidas') {
      const rep = new Set(ult.d.filter((x) => ant.d.includes(x)));
      const linha = (c) => `<div class="cmp-linha"><span class="plate">${F.int(c.n)}</span><div class="bolas p">${c.d.map((x) =>
        `<span class="bola${rep.has(x) ? ' ouro' : ' vazia'}">${dz(x)}</span>`).join('')}</div></div>`;
      return `<div class="cmp">${linha(ant)}${linha(ult)}</div>
        <p class="info-sel"><b>${rep.size} repetidas</b> do ${F.int(ant.n)} para o ${F.int(ult.n)}. Em ouro, as que saíram nos dois${rep.size ? ': ' + Array.from(rep).map(dz).join(' ') : ''}.</p>`;
    }
    if (nome === 'soma') {
      return `<p class="info-sel"><span class="dezenas-mono">${ult.d.map(dz).join(' + ')}</span> = <b class="mono">${A.metrica(j, 'soma', ult.d)}</b> no concurso ${F.int(ult.n)}</p>`;
    }
    if (nome === 'sequencia') {
      let melhor = [ult.d[0]], atual = [ult.d[0]];
      for (let i = 1; i < ult.d.length; i++) {
        atual = ult.d[i] === ult.d[i - 1] + 1 ? atual.concat(ult.d[i]) : [ult.d[i]];
        if (atual.length > melhor.length) melhor = atual;
      }
      const run = new Set(melhor);
      return `<div class="bolas p">${ult.d.map((x) => `<span class="bola${run.has(x) ? ' ouro' : ' vazia'}">${dz(x)}</span>`).join('')}</div>
        <p class="info-sel">Maior sequência no concurso ${F.int(ult.n)}: <b>${melhor.length} ${melhor.length === 1 ? 'dezena' : 'seguidas'}</b>${melhor.length > 1 ? ' — ' + melhor.map(dz).join('-') : ''}</p>`;
    }
    return '';
  }

  function escolherFaixa(i) {
    const j = lot();
    const est = A.estrutura(j, D.historico(j.id), estado.periodo, estado.metrica);
    const c = est.classes.lista[i];
    if (!c) return;
    const e = escolhasDe(j);
    const teo = est.teorica;
    if (e[estado.metrica] && e[estado.metrica].rotulo === c.rotulo) delete e[estado.metrica];
    else e[estado.metrica] = { min: c.pontaBaixa ? teo.inicio : c.de, max: c.pontaAlta ? teo.inicio + teo.p.length - 1 : c.ate, rotulo: c.rotulo };
    gravarEscolhas();
  }

  function gerarPeloFormato(evitar) {
    const j = lot();
    const h = D.historico(j.id);
    const r = G.gerar(j, { n: j.sorteadas, quantidade: 1, filtros: filtrosEscolhidos(j), ultimo: h[h.length - 1], evitar: evitar || [] });
    estado.formatoJogo = r.jogos[0] ? { jogo: j.id, dezenas: r.jogos[0].dezenas, mes: r.jogos[0].mes } : null;
    abrirFormatoJogo(r.aviso);
  }

  function abrirFormatoJogo(avisoGerador) {
    const j = lot();
    const x = estado.formatoJogo;
    if (!x || x.jogo !== j.id) {
      abrirFolha('Seu jogo pelo formato', `<div class="sec-b">${aviso(F.esc(avisoGerador || 'Nenhuma aposta tem esse formato. Tire alguma escolha.'))}</div>`, 'formato');
      return;
    }
    const h = D.historico(j.id), ult = h[h.length - 1];
    const esc = escolhasDe(j);
    const m = A.todasMetricas(j, x.dezenas, ult.d);
    const f = filtrosEscolhidos(j);
    const k = j.metricas.filter((n) => esc[n]).length;
    const cob = G.cobertura(j, j.sorteadas, f, ult, 6000);
    const cobH = G.coberturaHistorica(j, f, h, 0);
    abrirFolha('Seu jogo pelo formato', `<div class="sec-b">
      ${bolas(x.dezenas, { tam: 'g' })}
      ${j.temMes ? `<div><span class="badge acc">Mês de Sorte: ${LL.MESES[x.mes] || '—'}</span></div>` : ''}
      <div class="tab-rola"><table class="tabela">
        <thead><tr><th>Medida</th><th class="d">Seu jogo</th><th class="d">Sua escolha</th></tr></thead>
        <tbody>${j.metricas.map((n) => `<tr><td>${A.METRICAS[n].nome}</td><td class="d"><b>${m[n]}</b></td>
          <td class="d">${esc[n] ? `${F.esc(esc[n].rotulo)} <span class="badge ok">${ico('ok', 12)}</span>` : 'livre'}</td></tr>`).join('')}</tbody>
      </table></div>
      ${k ? `<div class="hist-strip" style="--n:2">
        <div><b>${F.pct(cob, cob < 0.1 ? 1 : 0)}</b><small>Das combinações</small></div>
        <div><b>${F.pct(cobH, cobH < 0.1 ? 1 : 0)}</b><small>Dos sorteios já feitos</small></div>
      </div>` : ''}
      <div class="acoes-linha">
        <button type="button" class="btn gho sm" data-acao="formato-outro">${ico('gerador')}Gerar outro</button>
        <button type="button" class="btn gho sm" data-acao="formato-copiar">${ico('copiar')}Copiar</button>
        <button type="button" class="btn pri sm" data-acao="formato-salvar">${ico('salvar')}Salvar em Meus jogos</button>
      </div>
      <div class="acoes-linha"><button type="button" class="btn link" data-acao="formato-gerador">Mais opções no Gerador</button></div>
      <p class="nota" style="margin:0">${k ? `Esse formato aparece em ${F.pct(cob, 1)} de todas as apostas possíveis e saiu em ${F.pct(cobH, 1)} dos sorteios. ` : ''}O formato só escolhe a cara do jogo: toda combinação tem a mesma chance de sair.</p>
    </div>`, 'formato');
  }

  function desenharGraficos() {
    const ge = $('#graficoEstrutura');
    if (ge) {
      const j = lot(), esc = escolhasDe(j);
      const lista = JSON.parse(ge.dataset.itens);
      const idx = formatoValeAposta(j) ? (esc[estado.metrica] ? lista.findIndex((c) => c.rotulo === esc[estado.metrica].rotulo) : -1) : estado.selClasse;
      const marcado = Number(ge.dataset.marcado);
      LL.graficos.barras(ge, lista, { selecionado: idx != null && idx >= 0 ? idx : null, marcado: marcado >= 0 ? marcado : null, titulo: 'Formato dos sorteios' });
    }
    const gm = $('#graficoMes');
    if (gm) LL.graficos.barras(gm, JSON.parse(gm.dataset.itens), { selecionado: estado.selMes, titulo: 'Mês de Sorte', altura: 150 });
  }

  /* ================= GERADOR ================= */
  function cfgGerador(j) {
    if (!estado.ger[j.id]) {
      const n = j.aposta[0];
      estado.ger[j.id] = { n, quantidade: j.id === 'lotomania' ? 3 : 5, mes: 0, fixas: [], excluidas: [],
        filtros: G.filtrosPadrao(j, n), resultado: null, volanteAberto: false };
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

    const secAposta = `<section class="sec">
      <div class="sec-h"><h2>Aposta</h2></div>
      <div class="sec-b">
        <div class="linha-config"><div class="tx"><b>Dezenas por aposta</b><small>${F.moeda(custo1)} cada${C.apostasSimples(j, g.n) > 1 ? ` · ${F.int(C.apostasSimples(j, g.n))} apostas simples` : ''}</small></div>
          ${fixo ? `<b class="mono" style="font-size:16px">${g.n}</b>` : passo('ger-n', g.n, j.aposta[0], j.aposta[1])}</div>
        <div class="linha-config"><div class="tx"><b>Quantas apostas</b><small>de 1 a 20 por vez</small></div>${passo('ger-qtd', g.quantidade, 1, 20)}</div>
        ${j.temMes ? `<div class="linha-config"><div class="tx"><b>Mês de Sorte</b><small>${g.mes ? 'O mesmo em todas' : 'Um ao acaso para cada aposta'}</small></div>
          <select class="entrada" data-campo="ger-mes" style="width:150px"><option value="0">Ao acaso</option>${LL.MESES.slice(1).map((m, i) => `<option value="${i + 1}" ${g.mes === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></div>` : ''}
      </div>
    </section>`;

    const cob = G.cobertura(j, g.n, g.filtros, ult, 8000);
    const cobH = g.n === j.sorteadas ? G.coberturaHistorica(j, g.filtros, h, 0) : null;
    const filtros = j.metricas.map((nome) => {
      const f = g.filtros[nome];
      const padrao = G.filtrosPadrao(j, g.n)[nome];
      const [a, b] = f.limites;
      return `<div class="filtro${f.ativo ? '' : ' desligado'}">
        <button type="button" class="liga" data-acao="filtro-ativo" data-nome="${nome}" aria-pressed="${f.ativo}" aria-label="Usar filtro ${A.METRICAS[nome].nome}">
          <span class="sw"></span><span class="tx"><b>${A.METRICAS[nome].nome}</b><small>${nome === 'repetidas' ? `do ${F.int(ult.n)} · ` : ''}típico ${padrao.min} a ${padrao.max}</small></span>
        </button>
        <div class="faixa">${passo('filtro-min:' + nome, f.min, a, f.max, true)}<span>a</span>${passo('filtro-max:' + nome, f.max, f.min, b, true)}</div>
      </div>`;
    }).join('');
    const secFiltros = `<section class="sec">
      <div class="sec-h"><h2>Filtros de formato</h2><button type="button" class="btn gho sm" data-acao="filtros-padrao">Padrão</button></div>
      <div class="sec-b">
        <div>${filtros}</div>
        <div class="hist-strip" style="--n:${cobH != null ? 2 : 1}">
          <div><b>${F.pct(cob, 0)}</b><small>Combinações aceitas</small><div class="medidor"><i style="width:${(cob * 100).toFixed(1)}%"></i></div></div>
          ${cobH != null ? `<div><b>${F.pct(cobH, 0)}</b><small>Sorteios que passariam</small><div class="medidor"><i style="width:${(cobH * 100).toFixed(1)}%"></i></div></div>` : ''}
        </div>
        <p class="nota" style="margin:0">${cobH != null ? `À esquerda, a parte de todas as apostas possíveis de ${g.n} dezenas que passa nos filtros; à direita, quantos dos ${F.int(h.length - 1)} sorteios reais passariam. Os dois ficam parecidos porque os filtros não sabem nada sobre o próximo sorteio: só escolhem o formato da aposta. ` : `Parte de todas as apostas possíveis de ${g.n} dezenas que passa nos filtros. `}Toda combinação tem a mesma chance de sair.</p>
      </div>
    </section>`;

    const fx = new Set(g.fixas), ex = new Set(g.excluidas);
    const marcadas = g.fixas.length + g.excluidas.length;
    const secVolante = `<details class="sec" data-acao-toggle="ger-volante" ${g.volanteAberto || marcadas ? 'open' : ''}>
      <summary class="sec-h"><h2>Fixar ou excluir dezenas</h2>${marcadas ? `<span class="count">${g.fixas.length} fixas · ${g.excluidas.length} fora</span>` : '<span class="count">opcional</span>'}<span class="seta-sum" style="margin-left:6px">${ico('seta', 16)}</span></summary>
      <div class="sec-b">
        <div class="legenda-volante"><span><i class="fixa"></i>1 toque: fixa</span><span><i class="excluida"></i>2 toques: fora</span><span><i></i>3 toques: livre</span></div>
        <div class="volante${j.total > 60 ? ' denso' : ''}" style="--cols:${j.colunasVolante}">${j.ordemVolante.map((n) =>
          `<button type="button" class="cel${fx.has(n) ? ' fixa' : ex.has(n) ? ' excluida' : ''}" data-acao="ger-dezena" data-n="${n}" aria-label="Dezena ${dz(n)}${fx.has(n) ? ', fixa' : ex.has(n) ? ', excluída' : ''}">${dz(n)}</button>`).join('')}</div>
        <div class="acoes-linha"><span class="contagem"><b>${g.fixas.length}</b> fixas · <b>${g.excluidas.length}</b> fora · ${j.total - g.fixas.length - g.excluidas.length} livres</span>
          ${marcadas ? '<button type="button" class="btn gho sm" data-acao="ger-limpar" style="margin-left:auto">Limpar</button>' : ''}</div>
      </div>
    </details>`;

    let secResultado = '';
    if (g.resultado) {
      const r = g.resultado;
      secResultado = `<section class="sec" id="apostasGeradas" style="scroll-margin-top:110px">
        <div class="sec-h"><h2>Apostas geradas</h2><span class="count">${r.jogos.length}</span></div>
        <div class="sec-b">
          ${r.aviso ? aviso(F.esc(r.aviso)) : ''}
          ${r.jogos.length > 1 ? `<div class="acoes-linha"><button type="button" class="btn gho sm" data-acao="ger-copiar-todas">${ico('copiar')}Copiar todas</button><button type="button" class="btn gho sm" data-acao="ger-salvar-todas">${ico('salvar')}Salvar todas</button></div>` : ''}
          ${r.jogos.map((x, i) => {
            const m = A.todasMetricas(j, x.dezenas, ult.d);
            const resumo = j.metricas.map((nome) => `${A.METRICAS[nome].curto === 'soma' ? 'soma ' + m[nome] : m[nome] + ' ' + A.METRICAS[nome].curto}`).join(' · ');
            return `<div class="aposta">
              <div class="aposta-cab"><b>Aposta ${i + 1}${j.temMes ? ' · ' + LL.MESES[x.mes] : ''}</b>
                <button type="button" class="icob-sm" data-acao="ger-copiar" data-i="${i}" title="Copiar" aria-label="Copiar aposta ${i + 1}">${ico('copiar')}</button>
                <button type="button" class="icob-sm" data-acao="ger-salvar" data-i="${i}" title="Salvar em Meus jogos" aria-label="Salvar aposta ${i + 1}">${ico('salvar')}</button>
              </div>
              ${bolas(x.dezenas, { tam: j.total > 60 ? 'p' : '' })}
              <p class="resumo">${resumo}</p>
            </div>`;
          }).join('')}
          <p class="nota" style="margin:0">Cada aposta acima tem a mesma chance de qualquer outra de ${g.n} dezenas: ${F.umEm(C.chanceAcertos(j, g.n, j.faixas[0]))} para ${LL.nomeFaixa(j, j.faixas[0]).toLowerCase()}.</p>
        </div>
      </section>`;
    }

    const barra = `<div class="bar">
      <div class="amt"><small>${F.plural(g.quantidade, 'aposta', 'apostas')} de ${g.n} dezenas</small><b>${F.moeda(custo1 * g.quantidade)}</b></div>
      <button type="button" class="btn pri" data-acao="gerar">${ico('gerador')}Gerar ${F.plural(g.quantidade, 'aposta', 'apostas')}</button>
    </div>`;

    $('#s-gerador').innerHTML = appbar('Gerador', `apostas ao acaso · ${F.moeda(custo1)} cada`) +
      `<div class="corpo">${secAposta}${secFiltros}${secVolante}${secResultado}</div>${barra}`;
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
    if (alvo && alvo.scrollIntoView) alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

    const secAposta = `<section class="sec">
      <div class="sec-h"><h2>Sua aposta</h2><span class="badge num ${n >= j.aposta[0] && n <= j.aposta[1] ? 'acc' : 'mut'}">${n} marcadas</span></div>
      <div class="sec-b">
        <div class="volante${j.total > 60 ? ' denso' : ''}" style="--cols:${j.colunasVolante}">${j.ordemVolante.map((d) =>
          `<button type="button" class="cel${marcadas.has(d) ? ' marcada' : ''}" data-acao="conf-dezena" data-n="${d}" aria-pressed="${marcadas.has(d)}" aria-label="Dezena ${dz(d)}">${dz(d)}</button>`).join('')}</div>
        ${j.temMes ? `<label class="campo"><span>Mês de Sorte</span><select class="entrada" data-campo="conf-mes"><option value="0">Escolha o mês</option>${LL.MESES.slice(1).map((m, i) => `<option value="${i + 1}" ${cf.mes === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></label>` : ''}
        <div class="acoes-linha">
          <button type="button" class="btn gho sm" data-acao="conf-limpar" ${n ? '' : 'disabled'}>Limpar</button>
          <button type="button" class="btn gho sm" data-acao="conf-completar" ${n >= j.aposta[0] ? 'disabled' : ''}>Completar ao acaso</button>
          <button type="button" class="btn gho sm" data-acao="conf-digitar">Digitar números</button>
        </div>
        ${estado.digitar ? `<form class="campo" data-form="conf-digitar"><span>Cole ou digite as dezenas separadas por espaço</span>
          <div class="busca"><input class="entrada mono" name="texto" inputmode="numeric" autocomplete="off" placeholder="Ex.: 01 04 07 10 …" style="padding-left:11px">
          <button class="btn pri" type="submit">Usar</button></div></form>` : ''}
      </div>
    </section>`;

    const chaveAposta = cf.aposta.join('-') + ':' + (j.temMes ? cf.mes : 0);
    const jaSalva = J.listar().some((g) => g.jogo === j.id && g.dezenas.join('-') + ':' + (g.mes || 0) === chaveAposta);
    let falta = '';
    if (!valido) {
      falta = n < j.aposta[0] ? `marque mais ${j.aposta[0] - n} ${j.aposta[0] - n === 1 ? 'dezena' : 'dezenas'}`
        : j.temMes && !cf.mes ? 'escolha o Mês de Sorte' : `passou do máximo de ${j.aposta[1]}`;
    }
    const barra = `<div class="bar">
      <div class="amt"><small>${valido ? `${n} dezenas · ${F.plural(C.apostasSimples(j, n), 'aposta simples', 'apostas simples')}` : falta}</small><b>${valido ? F.moeda(C.custo(j, n)) : '—'}</b></div>
      <button type="button" class="btn gho" data-acao="conf-copiar" ${valido ? '' : 'disabled'}>${ico('copiar')}Copiar</button>
      ${jaSalva ? `<span class="badge ok">${ico('ok', 12)}Em Meus jogos</span>` : `<button type="button" class="btn pri" data-acao="conf-salvar" ${valido ? '' : 'disabled'}>${ico('salvar')}Salvar</button>`}
    </div>`;

    if (!valido) {
      $('#s-conferir').innerHTML = appbar('Detalhes da aposta', `marque ${faixaTxt} dezenas`) +
        `<div class="corpo">${secAposta}<div class="nada"><span class="mark">${ico('conferir', 26)}</span><b>${cap(falta)}</b>
          <p>Com a aposta completa aparecem o custo, as chances e como ela teria se saído em todos os ${F.int(h.length)} concursos.</p></div></div>${barra}`;
      return;
    }

    const aposta = cf.aposta;
    const det = D.ultimoDetalhe(j.id);
    const tab = C.tabelaChances(j, n);
    const secCusto = `<section class="sec">
      <div class="sec-h"><h2>Custo e chances</h2></div>
      <div class="sec-b">
        <div class="hist-strip" style="--n:2">
          <div><b>${F.moeda(C.custo(j, n))}</b><small>Custo da aposta</small></div>
          <div><b>${F.int(C.apostasSimples(j, n))}</b><small>${C.apostasSimples(j, n) === 1 ? 'Aposta simples' : 'Apostas simples'}</small></div>
        </div>
        <div class="tab-rola"><table class="tabela">
          <thead><tr><th>Acertos</th><th class="d">Chance por concurso</th></tr></thead>
          <tbody>${tab.linhas.map((l) => `<tr><td>${LL.nomeFaixa(j, l.k)}</td><td class="d">${F.umEm(l.p)}</td></tr>`).join('')}
          <tr class="forte"><td>Algum prêmio</td><td class="d">${F.umEm(tab.algum)}</td></tr></tbody></table></div>
        ${j.temMes ? '<p class="nota" style="margin:0">O Mês de Sorte é um prêmio à parte: 1 chance em 12.</p>' : ''}
      </div>
    </section>`;

    const cu = C.conferirConcurso(j, aposta, cf.mes, ult, det && det.n === ult.n ? det : null);
    const secUltimo = `<section class="sec">
      <div class="sec-h"><h2>Último concurso</h2><span class="count">${F.int(ult.n)} · ${F.dataCurta(ult.data)}</span></div>
      <div class="sec-b">
        <div class="linha-config"><div class="tx"><b style="font-family:var(--cond);font-size:21px">${cu.h} ${cu.h === 1 ? 'acerto' : 'acertos'}${cu.mesAcertou ? ' + Mês de Sorte' : ''}</b>
          <small>${cu.premiado ? cap(descrevePremios(j, cu)) : 'Nenhuma faixa premiada neste concurso.'}</small></div>
          ${cu.premiado ? `<span class="badge ok">${ico('ok', 12)}Premiada</span>` : '<span class="badge mut">Sem prêmio</span>'}</div>
        ${bolas(aposta, { acertos: cu.acertadas, tam: j.total > 60 ? 'p' : '' })}
        <p class="nota" style="margin:0">Bolas cheias são as dezenas que saíram no concurso ${F.int(ult.n)} (${F.data(ult.data)}).</p>
      </div>
    </section>`;

    const ret = C.retrospecto(j, aposta, cf.mes, h);
    const multipla = n > j.aposta[0];
    const esperadoPremio = h.length * tab.algum;
    const melhor = ret.melhores[0];
    const secRetro = `<section class="sec">
      <div class="sec-h"><h2>Retrospecto</h2><span class="count">${F.int(ret.T)} concursos</span></div>
      <div class="sec-b">
        <div class="tab-rola"><table class="tabela">
          <thead><tr><th>Acertos</th><th class="d">Concursos</th><th class="d">Esperado</th>${multipla ? '<th class="d">Prêmios</th>' : ''}</tr></thead>
          <tbody>${ret.faixas.map((f) => `<tr><td>${LL.nomeFaixa(j, f.k)}</td><td class="d">${F.int(f.vezes)}</td>
            <td class="d">${f.esperado < 10 ? F.dec(f.esperado, f.esperado < 0.1 ? 3 : 1) : F.int(f.esperado)}</td>${multipla ? `<td class="d">${F.int(f.premios)}</td>` : ''}</tr>`).join('')}</tbody></table></div>
        <p class="texto">Teria ganhado algum prêmio em <b>${F.int(ret.concursosPremiados)}</b> concursos (${F.pct(ret.concursosPremiados / ret.T)}). Pelo acaso, o esperado é ${F.int(esperadoPremio)} (${F.pct(tab.algum)}).${j.temMes ? ` O mês teria saído ${F.int(ret.mesesAcertados)} vezes.` : ''}</p>
        <p class="texto">Melhor resultado: <b>${ret.melhor} acertos</b>${melhor ? `, ${ret.vezesMelhor > 1 ? `${F.int(ret.vezesMelhor)} vezes, a última no concurso` : 'no concurso'} <button type="button" class="btn link" data-acao="abrir-concurso" data-n="${melhor.n}">${F.int(melhor.n)}</button> (${F.data(melhor.data)})` : ''}.</p>
        <p class="nota" style="margin:0">"Esperado" é quanto uma aposta qualquer de ${n} dezenas acertaria em média nesse número de concursos. Ficar perto do esperado é o normal; o passado não muda a chance do próximo sorteio.</p>
      </div>
    </section>`;

    const estr = C.estrutura(j, aposta, ult);
    const secFormato = `<section class="sec">
      <div class="sec-h"><h2>Formato da aposta</h2></div>
      <div class="sec-b">
        <div class="tab-rola"><table class="tabela">
          <thead><tr><th>Medida</th><th class="d">Sua aposta</th><th class="d">Típico</th><th class="d"></th></tr></thead>
          <tbody>${estr.map((e) => `<tr><td>${A.METRICAS[e.nome].nome}</td><td class="d"><b>${e.valor}</b></td><td class="d">${e.lo} a ${e.hi}</td>
            <td class="d">${e.tipico ? '<span class="badge ok">típico</span>' : '<span class="badge new">incomum</span>'}</td></tr>`).join('')}</tbody></table></div>
        <p class="nota" style="margin:0">"Típico" é a faixa onde caem 90% das apostas de ${n} dezenas feitas ao acaso. Uma aposta incomum tem a mesma chance de ganhar; só é diferente da maioria.</p>
      </div>
    </section>`;

    $('#s-conferir').innerHTML = appbar('Detalhes da aposta', `${n} dezenas · ${F.moeda(C.custo(j, n))}`) +
      `<div class="corpo">${secAposta}${secCusto}${secUltimo}${secRetro}${secFormato}</div>${barra}`;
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

  const ORDENS_JOGOS = {
    recentes: 'Mais recentes', antigas: 'Mais antigas', acertos: 'Mais acertos no último concurso',
    melhor: 'Melhor resultado desde que foi salva', loteria: 'Por loteria'
  };
  function abrirOrdemJogos() {
    abrirFolha('Ordenar apostas', Object.keys(ORDENS_JOGOS).map((k) => `<button class="opt" type="button" data-acao="ordem-jogos" data-valor="${k}" aria-current="${k === estado.ordemJogos}">
      <span class="ico">${ico('ordenar', 17)}</span><span class="d">${ORDENS_JOGOS[k]}</span>${k === estado.ordemJogos ? `<span class="p">${ico('ok', 18)}</span>` : ''}</button>`).join(''), 'ordem');
  }

  function renderJogos() {
    const todos = J.listar();
    const contagem = {};
    for (const g of todos) contagem[g.jogo] = (contagem[g.jogo] || 0) + 1;
    if (estado.filtroJogos !== 'todas' && !contagem[estado.filtroJogos]) estado.filtroJogos = 'todas';
    const lista = (estado.filtroJogos === 'todas' ? todos : todos.filter((g) => g.jogo === estado.filtroJogos)).slice();
    const sit = new Map(lista.map((g) => [g.id, situacaoJogo(g)]));
    const quando = (g) => Date.parse(g.criadoEm) || 0;
    const acertos = (g) => { const x = sit.get(g.id); return x.aguardando ? -1 : x.c.h; };
    const melhor = (g) => { const x = sit.get(g.id); return x.aguardando ? -1 : x.ret.melhor; };
    const ordens = {
      recentes: (a, b) => quando(b) - quando(a),
      antigas: (a, b) => quando(a) - quando(b),
      acertos: (a, b) => acertos(b) - acertos(a) || quando(b) - quando(a),
      melhor: (a, b) => melhor(b) - melhor(a) || quando(b) - quando(a),
      loteria: (a, b) => LL.ORDEM.indexOf(a.jogo) - LL.ORDEM.indexOf(b.jogo) || quando(b) - quando(a)
    };
    lista.sort(ordens[estado.ordemJogos] || ordens.recentes);

    const filtros = todos.length ? `<div class="chips" role="group" aria-label="Filtrar">
      <button type="button" data-acao="filtro-jogos" data-valor="todas" aria-pressed="${estado.filtroJogos === 'todas'}">Todas<i>${todos.length}</i></button>
      ${LL.ORDEM.filter((id) => contagem[id]).map((id) => `<button type="button" data-acao="filtro-jogos" data-valor="${id}" aria-pressed="${estado.filtroJogos === id}">${LL.LOTERIAS[id].nome}<i>${contagem[id]}</i></button>`).join('')}
    </div>` : '';

    const itens = lista.map((g) => {
      const s = sit.get(g.id);
      const j = s.j;
      const pal = LL.cores.paletaDe(j.cor);
      let status, dts = '', texto = '';
      if (s.aguardando) {
        const det = D.ultimoDetalhe(g.jogo);
        const quando = det && det.proximo && det.proximo.n === s.ini && det.proximo.data ? ` · ${F.diaCurto(det.proximo.data)}` : '';
        status = `<span class="badge info">aguardando o ${F.int(s.ini)}${quando}</span>`;
      } else {
        status = `<span class="badge ${s.c.premiado ? 'ok' : 'mut'}">${s.c.premiado ? ico('ok', 12) : ''}${F.int(s.ult.n)}: ${s.c.h} acertos</span>`;
        texto = `<p class="texto">${s.c.premiado ? cap(descrevePremios(j, s.c)) : 'Sem prêmio no último concurso.'}</p>`;
        if (s.ret.T > 1) {
          dts = `<div class="dts">desde o concurso <b>${F.int(s.ini)}</b> · ${F.plural(s.ret.T, 'concurso', 'concursos')} · ${s.ret.concursosPremiados ? `<b>${F.plural(s.ret.concursosPremiados, 'premiado', 'premiados')}</b>` : 'nenhum premiado'} · melhor: ${s.ret.melhor} acertos</div>`;
        }
      }
      return `<div class="jogo" style="--acc-l:${pal.L.accent};--acc-e:${pal.E.accent}">
        <div class="jogo-cab"><span class="tit"><span class="pt" style="background:${j.cor}"></span>${j.nome} · ${g.dezenas.length} dezenas${j.temMes ? ' · ' + LL.MESES[g.mes] : ''}</span>${status}</div>
        ${bolas(g.dezenas, { tam: 'p', acertos: s.aguardando ? null : s.c.acertadas })}
        ${texto}${dts}
        <div class="rodape-jogo">
          <span class="quando">Salva em ${F.data(g.criadoEm.slice(0, 10))}${g.origem ? ' · ' + F.esc(g.origem) : ''}</span>
          <button type="button" class="icob-sm" data-acao="jogo-conferir" data-id="${g.id}" title="Ver detalhes" aria-label="Ver detalhes da aposta">${ico('conferir')}</button>
          <button type="button" class="icob-sm" data-acao="jogo-copiar" data-id="${g.id}" title="Copiar" aria-label="Copiar">${ico('copiar')}</button>
          <button type="button" class="icob-sm" data-acao="jogo-excluir" data-id="${g.id}" title="Excluir" aria-label="Excluir">${ico('excluir')}</button>
        </div>
      </div>`;
    }).join('');

    const backup = `<button class="icob" type="button" data-acao="backup" aria-label="Backup de Meus jogos" title="Backup">${ico('backup', 21)}</button>`;
    $('#s-jogos').innerHTML = appbar('Meus jogos', todos.length ? `${F.plural(todos.length, 'aposta', 'apostas')} · conferidas a cada concurso` : 'conferidos sozinhos a cada concurso', backup) +
      `<div class="corpo">${filtros}${todos.length ? `<div class="barra-ordem"><span>${F.plural(lista.length, 'aposta', 'apostas')}</span>
        <button type="button" class="btn gho sm" data-acao="ordenar-jogos">${ico('ordenar')}${ORDENS_JOGOS[estado.ordemJogos]}</button></div><div>${itens}</div>`
        : `<div class="nada"><span class="mark">${ico('jogos', 26)}</span><b>Nenhuma aposta guardada</b><p>Gere ou confira uma aposta e toque em <i>Salvar</i>. Ela passa a ser conferida sozinha a cada concurso novo.</p>
           <button type="button" class="btn pri" data-acao="ir" data-tela="gerador" style="margin-top:6px">${ico('gerador')}Gerar apostas</button></div>`}</div>`;
  }

  /* ---------- folhas: loteria, ajustes, sobre, backup ---------- */
  function abrirLoterias() {
    abrirFolha('Loteria', LL.ORDEM.map((id) => {
      const j = LL.LOTERIAS[id];
      const h = D.historico(id);
      const u = h[h.length - 1];
      const atual = id === estado.loteria;
      return `<button class="opt" type="button" data-acao="loteria" data-id="${id}" aria-current="${atual}">
        <span class="ico cor" style="background:${j.cor};color:#fff">${marca(17)}</span>
        <span class="d">${j.nome}<small>concurso ${F.int(u.n)} · ${F.diaCurto(u.data)}</small></span>
        ${atual ? `<span class="p">${ico('ok', 18)}</span>` : ''}
      </button>`;
    }).join(''), 'loterias');
  }

  function abrirAjustes() {
    abrirFolha('Ajustes', `
      <button class="opt" type="button" data-acao="atualizar-todas"><span class="ico">${ico('atualizar', 18)}</span>
        <span class="d">Atualizar todas as loterias<small>Busca agora na CAIXA os concursos que faltam</small></span></button>
      <button class="opt" type="button" data-acao="backup"><span class="ico">${ico('backup', 18)}</span>
        <span class="d">Backup de Meus jogos<small>Copiar as apostas ou trazer de outro aparelho</small></span></button>
      <button class="opt" type="button" data-acao="sobre"><span class="ico">${ico('info', 18)}</span>
        <span class="d">Sobre o LotoLab<small>Versão, de onde vêm os dados e como ler as estatísticas</small></span></button>`, 'ajustes');
  }

  function abrirSobre() {
    const linhas = LL.ORDEM.map((id) => {
      const h = D.historico(id);
      const u = h[h.length - 1];
      const info = D.estadoSinc(id);
      return `<tr><td><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${LL.LOTERIAS[id].cor};margin-right:7px"></span>${LL.LOTERIAS[id].nome}</td>
        <td class="d">${F.int(u.n)}</td><td class="d">${F.dataCurta(u.data)}</td><td class="d">${info && info.em ? F.quando(info.em) : '—'}</td></tr>`;
    }).join('');
    const gerado = D.geradoEm();
    abrirFolha('Sobre o LotoLab', `<div class="sec-b">
      <div class="logo sm foot"><span class="tile">${marca(22)}</span><span class="logo-word"><b>LOTO</b><i>LAB</i></span></div>
      <p class="texto">Versão <b class="mono">${F.esc(window.LOTOLAB_VERSAO || '')}</b> · resultados, estatística, gerador e conferência das loterias da CAIXA.</p>
      <div class="tab-rola"><table class="tabela"><thead><tr><th>Loteria</th><th class="d">Último</th><th class="d">Data</th><th class="d">Conferido</th></tr></thead><tbody>${linhas}</tbody></table></div>
      ${aviso('Loteria é jogo de azar. Toda combinação tem a mesma chance de sair, e nenhuma estatística, filtro ou sistema muda isso. Aposte só o que pode perder. Proibido para menores de 18 anos.', 'bad')}
      <p class="nota" style="margin:0"><b>De onde vêm os dados.</b> O histórico completo vem dentro do app${gerado ? ` (base de ${F.data(gerado.slice(0, 10))})` : ''}; os concursos novos são baixados da API pública da CAIXA ao abrir. Sem internet, o app funciona com o que já tem.</p>
      <p class="nota" style="margin:0"><b>Como ler as estatísticas.</b> Tudo é comparado com o que um sorteio honesto produziria. O "p" do teste de uniformidade abaixo de 0,05 indicaria um desvio difícil de explicar pelo acaso.</p>
      <p class="nota" style="margin:0">App independente, sem vínculo com a CAIXA. Preços conferidos em loterias.caixa.gov.br em 12/11/2026.</p>
    </div>`, 'sobre');
  }

  function abrirBackup() {
    abrirFolha('Backup de Meus jogos', `<div class="sec-b">
      <p class="texto">Os jogos ficam guardados só neste aparelho. Para levar para outro (ou guardar antes de desinstalar), copie o texto abaixo e cole no outro LotoLab.</p>
      <label class="campo"><span>Seus jogos (${J.listar().length})</span><textarea class="entrada" id="backupSaida" readonly>${F.esc(J.exportar())}</textarea></label>
      <div class="acoes-linha"><button type="button" class="btn gho" data-acao="backup-copiar">${ico('copiar')}Copiar texto</button></div>
      <label class="campo" style="margin-top:8px"><span>Trazer jogos de um backup</span><textarea class="entrada" id="backupEntrada" placeholder="Cole aqui o texto do backup"></textarea></label>
      <div class="acoes-linha"><button type="button" class="btn pri" data-acao="backup-importar">Importar</button></div>
    </div>`, 'backup');
  }

  /* ---------------- folha e toast ---------------- */
  let folhaAberta = null;
  function abrirFolha(titulo, html, id) {
    $('#folhaTitulo').textContent = titulo;
    $('#folhaCorpo').innerHTML = html;
    $('#folhaCorpo').scrollTop = 0;
    $('#folha').hidden = false;
    document.body.style.overflow = 'hidden';
    folhaAberta = id || 'folha';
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
    if (id === estado.loteria) atualizarConexao();
    const r = await D.sincronizar(id, (feitos, total) => {
      estado.sinc[id] = { rodando: true, feitos, total };
      if (id === estado.loteria) atualizarConexao();
    });
    estado.sinc[id] = { rodando: false, erro: r.erro };
    if (r.novos > 0) verificarPremios();
    // concurso novo, ou só o detalhe do último que chegou agora
    if (id === estado.loteria && (r.novos > 0 || ['inicio', 'resultado', 'sugestao'].includes(estado.tela))) renderAtual();
    else if (estado.tela === 'jogos' && r.novos > 0) renderJogos();
    else if (estado.tela === 'inicio') renderInicio();
    if (id === estado.loteria) {
      atualizarConexao();
      if (r.erro && !silencioso) toast('Sem resposta da CAIXA agora. Mostrando os dados que o app já tem.');
      else if (!silencioso && r.novos) toast(`${F.plural(r.novos, 'concurso novo', 'concursos novos')} da ${LL.LOTERIAS[id].nome}.`);
      else if (!silencioso && !r.erro) toast(`${LL.LOTERIAS[id].nome} em dia: o último concurso é o ${F.int(D.ultimoNumero(id))}.`);
    }
    return r;
  }

  /* ---------------- prêmio: "Parabéns, você ganhou!" ----------------
     Ao abrir o app (e a cada concurso novo que chega) confere as apostas de Meus
     jogos nos sorteios dos últimos 7 dias. Prêmio que ainda não foi comemorado
     abre a festa; cada um é comemorado uma vez só (guardado em "comemorados"). */
  const DIAS_FESTA = 7;
  let verificando = false, verificarDeNovo = false;
  async function verificarPremios() {
    if (verificando) { verificarDeNovo = true; return; }
    verificando = true;
    try {
      const comemorados = new Set(D.guarda.ler('comemorados', []) || []);
      const limite = new Date(Date.now() - DIAS_FESTA * 864e5).toISOString().slice(0, 10);
      const ganhos = [];
      for (const g of J.listar()) {
        const j = LL.LOTERIAS[g.jogo];
        const h = D.historico(g.jogo);
        const ini = J.inicio(g);
        for (let i = h.length - 1; i >= 0 && h[i].data >= limite && h[i].n >= ini; i--) {
          const c = h[i];
          const chave = g.id + ':' + c.n;
          if (comemorados.has(chave)) continue;
          const r = C.conferirConcurso(j, g.dezenas, g.mes, c, D.detalheGuardado(g.jogo, c.n));
          if (r.premiado) ganhos.push({ g, j, c, r, chave });
        }
      }
      if (!ganhos.length) return;
      // o valor certo do prêmio vem do rateio do concurso: busca na CAIXA se ainda não tem
      for (const x of ganhos) {
        if (x.r.totalExato && x.r.total) continue;
        try {
          const d = await D.detalhe(x.g.jogo, x.c.n);
          if (d) x.r = C.conferirConcurso(x.j, x.g.dezenas, x.g.mes, x.c, d);
        } catch (e) { /* sem internet: mostra o que dá */ }
      }
      for (const x of ganhos) comemorados.add(x.chave);
      D.guarda.gravar('comemorados', Array.from(comemorados).slice(-300));
      estado.novidades += ganhos.length;
      D.guarda.gravar('novidades', estado.novidades);
      if (estado.tela === 'inicio') renderInicio();
      festa(ganhos);
    } finally {
      verificando = false;
      if (verificarDeNovo) { verificarDeNovo = false; verificarPremios(); }
    }
  }

  let festaAtual = null;
  function valorPremio(lista) {
    const total = lista.reduce((t, x) => t + (x.r.total || 0), 0);
    const exato = lista.every((x) => x.r.totalExato);
    return { total, exato };
  }

  function festa(novos) {
    const lista = (festaAtual ? festaAtual.lista : []).concat(novos);
    fecharFesta();
    const v = valorPremio(lista);
    const pal = LL.cores.paletaDe(lista[0].j.cor);
    const el = document.createElement('div');
    el.className = 'festa';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'festaTitulo');
    el.innerHTML = `<canvas class="confete" aria-hidden="true"></canvas>
      <div class="festa-card" style="--festa-grad:${pal.L.cta}">
        <div class="festa-topo">
          <div class="raios" aria-hidden="true"></div>
          <div class="trofeu"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg></div>
          <small>${lista.length > 1 ? F.plural(lista.length, 'aposta premiada', 'apostas premiadas') : `${F.esc(lista[0].j.nome)} · concurso ${F.int(lista[0].c.n)}`}</small>
          <h2 id="festaTitulo">Parabéns,<br>você ganhou!</h2>
          <div class="valor" data-total="${v.total}">${v.total ? (v.exato ? '' : 'a partir de ') + F.moeda(v.total) : 'valor a confirmar na CAIXA'}</div>
        </div>
        <div class="festa-lista">${lista.map((x) => {
          const p = LL.cores.paletaDe(x.j.cor);
          return `<div class="festa-item" style="--acc-l:${p.L.accent};--acc-e:${p.E.accent}">
            <div class="jogo-cab"><span class="tit"><span class="pt" style="background:${x.j.cor}"></span>${x.j.nome} · concurso ${F.int(x.c.n)}</span><span class="badge ok">${F.plural(x.r.h, 'acerto', 'acertos')}${x.r.mesAcertou ? ' + mês' : ''}</span></div>
            ${bolas(x.g.dezenas, { tam: 'p', acertos: x.r.acertadas })}
            <p class="nota" style="margin:0">${cap(descrevePremios(x.j, x.r))} · sorteio de ${F.data(x.c.data)}</p>
          </div>`;
        }).join('')}</div>
        <div class="festa-acoes">
          <button type="button" class="btn gho" data-acao="festa-fechar">Fechar</button>
          <button type="button" class="btn pri" data-acao="festa-ver" style="background:${pal.L.cta}">Ver em Meus jogos</button>
        </div>
        <p class="festa-aviso">Confira o bilhete na lotérica ou no app da CAIXA antes de comemorar de vez: o prêmio é pago só com o comprovante da aposta.</p>
      </div>`;
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
    festaAtual = { el, lista, parar: confete(el.querySelector('canvas'), [...new Set(lista.map((x) => x.j.cor))]) };
    contarValor(el.querySelector('.valor'), v);
  }

  function fecharFesta() {
    if (!festaAtual) return;
    if (festaAtual.parar) festaAtual.parar();
    festaAtual.el.remove();
    festaAtual = null;
    if ($('#folha').hidden) document.body.style.overflow = '';
  }

  const semMovimento = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* o valor sobe de zero até o prêmio */
  function contarValor(el, v) {
    if (!v.total || semMovimento()) return;
    const prefixo = v.exato ? '' : 'a partir de ';
    const t0 = performance.now(), dur = 1400;
    const passo = (t) => {
      if (!el.isConnected) return;
      const k = Math.min(1, (t - t0 - 350) / dur);
      const x = k <= 0 ? 0 : 1 - Math.pow(1 - k, 3);
      el.textContent = prefixo + F.moeda(v.total * x);
      if (k < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  /* chuva de confete em canvas, nas cores da loteria + dourado e branco */
  function confete(canvas, cores) {
    if (semMovimento() || !canvas.getContext) return null;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0, H = 0;
    const medir = () => { W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    medir();
    const paleta = cores.concat(['#FFD54A', '#FFC107', '#FFFFFF', '#FF6F91', '#4FC3F7']);
    const pecas = [];
    const rajada = (q) => {
      for (let i = 0; i < q; i++) {
        pecas.push({
          x: W * (0.15 + Math.random() * 0.7), y: H * (0.28 + Math.random() * 0.1),
          vx: (Math.random() - 0.5) * 10, vy: -4 - Math.random() * 10,
          w: 6 + Math.random() * 6, h: 9 + Math.random() * 8, a: Math.random() * 6.3, va: (Math.random() - 0.5) * 0.35,
          cor: paleta[Math.floor(Math.random() * paleta.length)], circ: Math.random() < 0.3
        });
      }
    };
    rajada(150);
    const tempos = [setTimeout(() => rajada(110), 650), setTimeout(() => rajada(90), 1500), setTimeout(() => rajada(70), 2600)];
    let vivo = true, fim = performance.now() + 7000;
    const quadro = (t) => {
      if (!vivo) return;
      ctx.clearRect(0, 0, W, H);
      for (const p of pecas) {
        p.vx *= 0.99; p.vy = Math.min(p.vy + 0.22, 6); p.x += p.vx + Math.sin((t / 300) + p.a) * 0.6; p.y += p.vy; p.a += p.va;
        if (p.y > H + 20) continue;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.cor;
        if (p.circ) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, 6.3); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.a)));
        ctx.restore();
      }
      if (t < fim || pecas.some((p) => p.y < H + 20)) requestAnimationFrame(quadro);
    };
    window.addEventListener('resize', medir);
    requestAnimationFrame(quadro);
    return () => { vivo = false; tempos.forEach(clearTimeout); window.removeEventListener('resize', medir); };
  }

  async function atualizarTodas() {
    await sincronizar(estado.loteria, true);
    for (const id of LL.ORDEM) if (id !== estado.loteria) await sincronizar(id, true);
    const erro = LL.ORDEM.some((id) => estado.sinc[id] && estado.sinc[id].erro);
    toast(erro ? 'Algumas loterias ficaram sem resposta da CAIXA. Tente de novo mais tarde.' : 'Todas as loterias estão em dia.');
    if (folhaAberta === 'sobre') abrirSobre();
  }

  /* ---------------- ações ---------------- */
  const acoes = {
    'ir': (b) => ir(b.dataset.tela),
    'inicio': () => voltarInicio(),
    'loteria': (b) => { trocarLoteria(b.dataset.id); if (folhaAberta === 'loterias') fecharFolha(); },
    'escolher-loteria': () => abrirLoterias(),
    'ajustes': () => abrirAjustes(),
    'sobre': () => abrirSobre(),
    'atualizar': () => { if (!(estado.sinc[estado.loteria] || {}).rodando) sincronizar(estado.loteria); },
    'atualizar-todas': () => { fecharFolha(); atualizarTodas(); },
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
      g.volanteAberto = true;
      renderGerador();
    },
    'ger-limpar': () => { const g = cfgGerador(lot()); g.fixas = []; g.excluidas = []; renderGerador(); },
    'filtro-ativo': (b) => {
      const g = cfgGerador(lot());
      const f = g.filtros[b.dataset.nome];
      f.ativo = !f.ativo;
      g.resultado = null;
      renderGerador();
    },
    'filtros-padrao': () => { const j = lot(), g = cfgGerador(j); g.filtros = G.filtrosPadrao(j, g.n); g.resultado = null; renderGerador(); },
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
    // avalie seus números
    'av-dezena': (b) => {
      const j = lot(), a = cfgAv(j), n = Number(b.dataset.n);
      if (a.aposta.includes(n)) a.aposta = a.aposta.filter((x) => x !== n);
      else {
        if (a.aposta.length >= j.aposta[1]) { toast(`A ${j.nome} aceita no máximo ${j.aposta[1]} dezenas.`); return; }
        a.aposta = a.aposta.concat(n).sort((x, y) => x - y);
      }
      renderEstatisticas();
    },
    'av-limpar': () => { cfgAv(lot()).aposta = []; renderEstatisticas(); },
    'av-digitar': () => { const a = cfgAv(lot()); a.digitar = !a.digitar; renderEstatisticas(); const i = $('[data-form="av-digitar"] input'); if (i) i.focus(); },
    'av-salvos': () => abrirSalvosAv(),
    'av-usar': (b) => {
      const g = J.listar().find((x) => x.id === b.dataset.id);
      if (!g) return;
      cfgAv(lot()).aposta = g.dezenas.slice();
      cfgAv(lot()).mes = g.mes || 0;
      fecharFolha();
      renderEstatisticas();
      const el = $('#blocoAvaliar .nota-card');
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    'av-copiar': () => { const j = lot(), a = cfgAv(j); copiar(textoAposta(j, a.aposta, a.mes)); },
    'av-salvar': () => {
      const j = lot(), a = cfgAv(j);
      if (j.temMes && !a.mes) { toast('Escolha o Mês de Sorte para salvar.'); return; }
      const r = J.salvar(j.id, a.aposta, a.mes, 'avaliada');
      toast(r.ok ? `Salva em Meus jogos. Vale a partir do concurso ${F.int(J.inicio(r.jogo))}.` : cap(r.motivo) + '.');
    },
    // formato (estatísticas)
    'formato-tirar': () => { delete escolhasDe(lot())[estado.metrica]; gravarEscolhas(); renderEstatisticas(); },
    'formato-limpar': () => { escolhas[lot().id] = {}; gravarEscolhas(); renderEstatisticas(); },
    'formato-gerar': () => gerarPeloFormato(),
    'formato-outro': () => gerarPeloFormato(estado.formatoJogo ? [estado.formatoJogo.dezenas] : []),
    'formato-copiar': () => { const x = estado.formatoJogo; if (x) copiar(textoAposta(LL.LOTERIAS[x.jogo], x.dezenas, x.mes)); },
    'formato-salvar': () => {
      const x = estado.formatoJogo;
      if (!x) return;
      const r = J.salvar(x.jogo, x.dezenas, x.mes, 'formato');
      toast(r.ok ? `Salva em Meus jogos. Vale a partir do concurso ${F.int(J.inicio(r.jogo))}.` : cap(r.motivo) + '.');
    },
    'formato-gerador': () => {
      const j = lot(), g = cfgGerador(j);
      g.n = j.sorteadas;
      g.filtros = filtrosEscolhidos(j);
      g.resultado = null;
      fecharFolha();
      ir('gerador');
    },
    // ordem de Meus jogos
    'ordenar-jogos': () => abrirOrdemJogos(),
    'ordem-jogos': (b) => { estado.ordemJogos = b.dataset.valor; salvarPref(); fecharFolha(); renderJogos(); },
    // festa
    'festa-fechar': () => fecharFesta(),
    'festa-ver': () => { fecharFesta(); ir('jogos'); },
    // sugestão do dia
    'sug-copiar': () => { const j = lot(), x = S.doConcurso(j.id, S.proximo(j.id)); if (x) copiar(textoAposta(j, x.dezenas, x.mes)); },
    'sug-salvar': () => {
      const j = lot(), x = S.doConcurso(j.id, S.proximo(j.id));
      if (!x) return;
      const r = J.salvar(j.id, x.dezenas, x.mes, 'sugestão do dia');
      toast(r.ok ? `Salva em Meus jogos. Vale a partir do concurso ${F.int(J.inicio(r.jogo))}.` : cap(r.motivo) + '.');
    },
    // meus jogos
    'filtro-jogos': (b) => { estado.filtroJogos = b.dataset.valor; renderJogos(); },
    'jogo-conferir': (b) => {
      const g = J.listar().find((x) => x.id === b.dataset.id);
      if (!g) return;
      estado.conf[g.jogo] = { aposta: g.dezenas.slice(), mes: g.mes || 0 };
      if (g.jogo !== estado.loteria) { estado.loteria = g.jogo; LL.cores.aplicar(lot().cor); salvarPref(); }
      ir('conferir');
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
      renderAtual();
      toast(`${F.plural(r.importados, 'aposta importada', 'apostas importadas')}${r.ignorados ? ` · ${r.ignorados} ignorada${r.ignorados > 1 ? 's' : ''} (repetidas ou inválidas)` : ''}.`);
    }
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
      if (alvo.disabled) return;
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
      else if (formatoValeAposta(lot())) escolherFaixa(i);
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
    if (c === 'av-mes') { cfgAv(j).mes = Number(e.target.value); }
  });

  document.addEventListener('toggle', (e) => {
    const t = e.target.dataset && e.target.dataset.acaoToggle;
    if (t === 'tabela-dezenas') estado.tabelaAberta = e.target.open;
    if (t === 'ger-volante') cfgGerador(lot()).volanteAberto = e.target.open;
  }, true);

  document.addEventListener('submit', (e) => {
    const f = e.target.dataset.form;
    if (!f) return;
    e.preventDefault();
    if (f === 'ir-concurso') {
      const n = Number(new FormData(e.target).get('n'));
      if (n) abrirConcurso(n);
    }
    if (f === 'av-digitar') {
      const j = lot();
      const nums = String(new FormData(e.target).get('texto') || '').match(/\d+/g) || [];
      const d = Array.from(new Set(nums.map(Number))).filter((x) => x >= j.min && x <= j.max).sort((a, b) => a - b);
      if (!d.length) { toast('Nenhuma dezena válida no texto.'); return; }
      const a = cfgAv(j);
      a.aposta = d.slice(0, j.aposta[1]);
      a.digitar = false;
      renderEstatisticas();
      if (nums.length > d.length || d.length > j.aposta[1]) toast('Algumas dezenas repetidas ou fora do volante foram ignoradas.');
      const el = $('#blocoAvaliar .nota-card');
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (festaAtual) fecharFesta();
    else if (!$('#folha').hidden) fecharFolha();
    else if (estado.tela !== 'inicio') voltarInicio();
  });

  window.addEventListener('popstate', (e) => {
    if (!$('#folha').hidden) fecharFolha();
    ir((e.state && e.state.tela) || 'inicio', false);
  });

  let relogioResize = null;
  window.addEventListener('resize', () => {
    clearTimeout(relogioResize);
    relogioResize = setTimeout(() => { if (estado.tela === 'estatisticas') desenharGraficos(); }, 150);
  });

  /* botão "voltar" do Android (chamado pelo MainActivity): true = tratado aqui */
  window.voltar = function () {
    if (festaAtual) { fecharFesta(); return true; }
    if (!$('#folha').hidden) { fecharFolha(); return true; }
    if (estado.tela !== 'inicio') { voltarInicio(); return true; }
    return false;
  };

  /* ---------------- início ---------------- */
  async function iniciar() {
    try { history.replaceState(null, ''); } catch (e) { /* sem histórico */ }
    LL.cores.aplicar(lot().cor);
    const migrados = J.migrarAntigos();
    ir('inicio', false);
    if (migrados) toast(`${F.plural(migrados, 'jogo do app antigo foi trazido', 'jogos do app antigo foram trazidos')} para Meus jogos.`, null, 6000);
    verificarPremios();                  // prêmio que já está nos dados do aparelho
    await sincronizar(estado.loteria, true);
    for (const id of LL.ORDEM) if (id !== estado.loteria) await sincronizar(id, true);
  }

  LL.app = { estado, ir, trocarLoteria, renderAtual, abrirConcurso, toast };
  iniciar();
})(window.LL);
