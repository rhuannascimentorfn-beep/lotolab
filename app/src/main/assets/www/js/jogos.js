/*
 * LotoLab — "Meus jogos": apostas guardadas no aparelho.
 *
 * Sem conta e sem servidor: cada aposta fica no localStorage com o concurso a
 * partir do qual ela vale. A cada concurso novo o app confere sozinho.
 *
 * Migração: o app antigo (v2/v3) rodava um servidor dentro do WebView e
 * guardava os jogos em "lotolab:file:data/saved-games.json", na mesma origem
 * https://loto.local. Na primeira abertura da v4 eles são trazidos para cá.
 */
(function (LL) {
  'use strict';
  const CHAVE = 'jogos';

  function guarda() { return LL.dados.guarda; }

  function listar() {
    const lista = guarda().ler(CHAVE, []);
    return Array.isArray(lista) ? lista.filter((g) => LL.LOTERIAS[g.jogo]) : [];
  }

  function gravar(lista) { return guarda().gravar(CHAVE, lista); }

  function novoId() {
    return Date.now().toString(36) + Math.floor(Math.random() * 1e8).toString(36);
  }

  function chaveDe(g) { return g.jogo + ':' + g.dezenas.join('-') + ':' + (g.mes || 0); }

  function validar(j, dezenas, mes) {
    const d = dezenas.map(Number);
    if (d.some((x) => !Number.isInteger(x) || x < j.min || x > j.max)) return 'há dezena fora do volante';
    if (new Set(d).size !== d.length) return 'há dezena repetida';
    if (d.length < j.aposta[0] || d.length > j.aposta[1]) {
      return j.aposta[0] === j.aposta[1] ? `a aposta precisa de ${j.aposta[0]} dezenas`
        : `a aposta precisa de ${j.aposta[0]} a ${j.aposta[1]} dezenas`;
    }
    if (j.temMes && !(mes >= 1 && mes <= 12)) return 'falta o Mês de Sorte';
    return '';
  }

  /* guarda uma aposta; ela passa a valer no próximo concurso */
  function salvar(jogoId, dezenas, mes, origem) {
    const j = LL.LOTERIAS[jogoId];
    const d = dezenas.map(Number).sort((a, b) => a - b);
    const erro = validar(j, d, mes);
    if (erro) return { ok: false, motivo: erro };
    const lista = listar();
    const novo = {
      id: novoId(), jogo: jogoId, dezenas: d, mes: j.temMes ? mes : 0,
      desde: LL.dados.ultimoNumero(jogoId) + 1, criadoEm: new Date().toISOString(), origem: origem || ''
    };
    if (lista.some((g) => chaveDe(g) === chaveDe(novo))) return { ok: false, motivo: 'essa aposta já está em Meus jogos', repetido: true };
    lista.unshift(novo);
    if (!gravar(lista)) return { ok: false, motivo: 'o aparelho não deixou gravar' };
    return { ok: true, jogo: novo };
  }

  /*
   * Primeiro concurso que vale para a aposta: o maior entre o "desde" gravado e
   * o primeiro sorteio (20h de Brasília = 23h UTC) depois do momento em que ela
   * foi salva. Sem isso, uma aposta salva com o app desatualizado (sem internet,
   * ou o servidor parado do app antigo) seria conferida contra sorteios que já
   * tinham acontecido — e quem salvou o próprio resultado "ganharia" o prêmio.
   */
  function inicio(g) {
    const h = LL.dados.historico(g.jogo);
    const t = Date.parse(g.criadoEm);
    let porData = 0;
    if (h.length && isFinite(t)) {
      let i = h.length;
      while (i > 0 && Date.parse(h[i - 1].data + 'T23:00:00Z') > t) i--;
      porData = i < h.length ? h[i].n : h[h.length - 1].n + 1;
    }
    return Math.max(Number(g.desde) || 0, porData);
  }

  function remover(id) {
    const lista = listar();
    const i = lista.findIndex((g) => g.id === id);
    if (i < 0) return null;
    const [tirado] = lista.splice(i, 1);
    gravar(lista);
    return { jogo: tirado, posicao: i };
  }

  function restaurar(info) {
    const lista = listar();
    if (lista.some((g) => g.id === info.jogo.id)) return;
    lista.splice(Math.min(info.posicao, lista.length), 0, info.jogo);
    gravar(lista);
  }

  function exportar() {
    return JSON.stringify({ app: 'LotoLab', formato: 1, exportadoEm: new Date().toISOString(), jogos: listar() });
  }

  function importar(texto) {
    let dados;
    try { dados = JSON.parse(String(texto || '').trim()); } catch (e) { return { erro: 'o texto colado não é um backup do LotoLab' }; }
    const entrada = Array.isArray(dados) ? dados : dados && dados.jogos;
    if (!Array.isArray(entrada)) return { erro: 'o texto colado não é um backup do LotoLab' };
    const lista = listar();
    const ja = new Set(lista.map(chaveDe));
    let importados = 0, ignorados = 0;
    for (const g of entrada) {
      const j = g && LL.LOTERIAS[g.jogo];
      if (!j || !Array.isArray(g.dezenas)) { ignorados++; continue; }
      const d = g.dezenas.map(Number).sort((a, b) => a - b);
      const mes = j.temMes ? Number(g.mes) : 0;
      if (validar(j, d, mes)) { ignorados++; continue; }
      const novo = {
        id: novoId(), jogo: g.jogo, dezenas: d, mes, desde: Number(g.desde) || LL.dados.ultimoNumero(g.jogo) + 1,
        criadoEm: g.criadoEm || new Date().toISOString(), origem: g.origem || 'importado'
      };
      if (ja.has(chaveDe(novo))) { ignorados++; continue; }
      ja.add(chaveDe(novo));
      lista.push(novo);
      importados++;
    }
    gravar(lista);
    return { importados, ignorados };
  }

  /* jogos salvos no app antigo, do mesmo aparelho */
  function migrarAntigos() {
    const g = guarda();
    if (g.ler('migrado', false)) return 0;
    let antigos = [];
    try {
      const bruto = localStorage.getItem('lotolab:file:data/saved-games.json');
      if (bruto) antigos = JSON.parse(bruto);
    } catch (e) { antigos = []; }
    const lista = listar();
    const ja = new Set(lista.map(chaveDe));
    let trazidos = 0;
    for (const a of Array.isArray(antigos) ? antigos : []) {
      const j = LL.LOTERIAS[a && a.modalidade];
      if (!j) continue;                                     // Super Sete e afins ficaram de fora
      const d = String(a.dezenas || '').split('-').map(Number).sort((x, y) => x - y);
      const mes = j.temMes ? Number(a.mes) : 0;
      if (validar(j, d, mes)) continue;
      const novo = {
        id: novoId(), jogo: j.id, dezenas: d, mes,
        desde: (Number(a.concurso_base) || LL.dados.ultimoNumero(j.id)) + 1,
        criadoEm: a.criado_em || new Date().toISOString(), origem: 'app antigo'
      };
      if (ja.has(chaveDe(novo))) continue;
      ja.add(chaveDe(novo));
      lista.push(novo);
      trazidos++;
    }
    if (trazidos) gravar(lista);
    g.gravar('migrado', true);
    return trazidos;
  }

  LL.jogos = { listar, salvar, remover, restaurar, exportar, importar, migrarAntigos, validar, inicio };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
