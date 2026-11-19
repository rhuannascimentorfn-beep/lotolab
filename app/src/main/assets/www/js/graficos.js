/*
 * LotoLab — gráficos em SVG puro, sem biblioteca.
 *
 * Um só tipo: barras do observado (na cor da loteria) com um traço do esperado
 * pelo acaso (tinta escura) em cada classe. Ponta arredondada, grade tracejada
 * e números em fonte mono, como os gráficos dos outros apps. O valor de cada
 * barra aparece ao tocar (linha de informação embaixo) e sempre na tabela.
 */
(function (LL) {
  'use strict';

  function passoBonito(max) {
    const alvo = max / 4;
    const pot = Math.pow(10, Math.floor(Math.log10(alvo)));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * pot >= alvo) return m * pot;
    return 10 * pot;
  }

  function barraArredondada(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    if (h <= 0.5) return '';
    return `M${x},${y + h}V${y + r}a${r},${r} 0 0 1 ${r},${-r}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${y + h}Z`;
  }

  /*
   * itens: [{ rotulo, valor (0..1), esperado (0..1 ou null) }]
   * opcoes: { altura, selecionado, formatoEixo }
   */
  function barras(el, itens, opcoes) {
    opcoes = opcoes || {};
    const W = Math.max(260, Math.round(el.clientWidth || 600));
    const H = opcoes.altura || 168;
    const marcado = opcoes.marcado != null ? opcoes.marcado : -1;
    const m = { e: 38, d: 6, c: marcado >= 0 ? 20 : 10, b: 24 };
    const pw = W - m.e - m.d, ph = H - m.c - m.b;
    const maxV = Math.max(0.0001, ...itens.map((i) => Math.max(i.valor, i.esperado || 0)));
    const passo = passoBonito(maxV * 1.08);
    const topo = Math.ceil((maxV * 1.08) / passo) * passo;
    const y = (v) => m.c + ph - (v / topo) * ph;
    const slot = pw / itens.length;
    const bw = Math.max(3, Math.min(30, slot - 4));
    const fmtEixo = opcoes.formatoEixo || ((v) => LL.fmt.dec(v * 100, passo * 100 < 1 ? 1 : 0) + '%');

    // com uma barra escolhida, as outras ficam apagadas (como nos KPIs da Loja CarManager)
    const esmaece = opcoes.selecionado != null ? ' class="esmaece"' : '';
    let s = `<svg${esmaece} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${LL.fmt.esc(opcoes.titulo || 'gráfico')}">`;
    for (let v = 0; v <= topo + 1e-9; v += passo) {
      const yy = Math.round(y(v)) + 0.5;
      s += `<line class="${v === 0 ? 'base' : 'grade'}" x1="${m.e}" x2="${W - m.d}" y1="${yy}" y2="${yy}"/>`;
      s += `<text x="${m.e - 6}" y="${yy + 3.5}" text-anchor="end">${fmtEixo(v)}</text>`;
    }
    // rótulos do eixo x: só os que cabem
    const largRot = Math.max(...itens.map((i) => String(i.rotulo).length)) * 6.2 + 6;
    const cada = Math.max(1, Math.ceil(largRot / slot));
    itens.forEach((it, i) => {
      const cx = m.e + slot * i + slot / 2;
      const x = cx - bw / 2;
      const h = (it.valor / topo) * ph;
      const cls = i === opcoes.selecionado ? 'barra sel' : 'barra';
      s += `<path class="${cls}" d="${barraArredondada(x, m.c + ph - h, bw, h, 4)}"/>`;
      if (it.esperado != null) {
        const ye = Math.round(y(it.esperado)) + 0.5;
        const meia = Math.min(slot * 0.42, bw / 2 + 5);
        s += `<line class="esp" x1="${cx - meia}" x2="${cx + meia}" y1="${ye}" y2="${ye}"/>`;
      }
      if (i === marcado) {
        // triângulo do último concurso, em cima da barra (ou do traço do esperado, o que for mais alto)
        const topoBarra = Math.min(m.c + ph - h, it.esperado != null ? y(it.esperado) : Infinity);
        const pt = topoBarra - 4;
        s += `<path class="marca-ult" d="M${cx - 5},${pt - 8}h10l-5,8z"><title>último concurso</title></path>`;
      }
      if (i % cada === 0) s += `<text x="${cx}" y="${H - 7}" text-anchor="middle">${LL.fmt.esc(it.rotulo)}</text>`;
      s += `<rect class="alvo" data-indice="${i}" x="${m.e + slot * i}" y="${m.c}" width="${slot}" height="${ph + m.b}"><title>${LL.fmt.esc(it.titulo || it.rotulo)}</title></rect>`;
    });
    s += '</svg>';
    el.innerHTML = s;
  }

  /* classe de cor do mapa de frequência, pelo desvio em sigmas */
  function classeDesvio(z) {
    if (z <= -2) return 'cl-n2';
    if (z <= -1) return 'cl-n1';
    if (z < 1) return 'cl-0';
    if (z < 2) return 'cl-p1';
    return 'cl-p2';
  }

  LL.graficos = { barras, classeDesvio };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
