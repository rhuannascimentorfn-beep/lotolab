/*
 * LotoLab — cores.
 *
 * Cada loteria tem a sua cor (a da CAIXA, em loterias.js). Daqui sai a paleta
 * inteira do app, para o tema claro e o escuro: o degradê do cabeçalho, a cor de
 * destaque (sempre com contraste de leitura sobre o fundo), o tom suave atrás
 * dos ícones e o botão principal. É a mesma conta do Oficina Maneger e da Loja
 * CarManager (paletaDe), para os apps terem a mesma cara.
 */
(function (LL) {
  'use strict';
  const BRANCO = [255, 255, 255], PRETO = [0, 0, 0];
  const FUNDO_ESCURO = [0x17, 0x1A, 0x1D];

  function rgb(h) {
    h = String(h || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    if (isNaN(n) || h.length !== 6) return [0x93, 0x00, 0x89];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function hx(c) {
    return '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  }
  function misturar(a, b, q) { return a.map((x, i) => x + (b[i] - x) * q); }
  function luz(c) {
    const f = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  }
  function contraste(a, b) {
    const x = luz(a), y = luz(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  /* escurece (ou clareia) até dar para ler em cima do fundo */
  function ateContrastar(cor, fundo, minimo) {
    let c = cor.slice(), voltas = 0;
    const rumo = luz(fundo) > 0.5 ? PRETO : BRANCO;
    while (contraste(c, fundo) < minimo && voltas < 50) { c = misturar(c, rumo, 0.06); voltas++; }
    return c;
  }
  const degrade = (a, b) => `linear-gradient(135deg,${hx(a)} 0%,${hx(b)} 100%)`;

  /* L = tema claro, E = tema escuro. "topo" é a cor do alto do degradê (barra de
     status do Android antigo); "clara" diz se o cabeçalho leva letra escura. */
  function paletaDe(hex) {
    const base = rgb(hex);
    const clara = luz(base) > 0.30;

    const acc = ateContrastar(base, BRANCO, 4.6);
    // o brilho do começo do degradê não pode tirar o contraste da letra branca
    const ini = ateContrastar(misturar(acc, BRANCO, 0.06), BRANCO, 4.6);
    const L = {
      accent: hx(acc), accent2: hx(misturar(base, BRANCO, 0.12)), accentSoft: hx(misturar(acc, BRANCO, 0.88)),
      cta: degrade(ini, misturar(acc, PRETO, 0.30)), ctaInk: '#FFFFFF',
      ctaSoft: 'rgba(255,255,255,.18)', selInk: hx(acc)
    };
    if (clara) {
      L.grad = `linear-gradient(135deg,${hx(misturar(base, BRANCO, 0.74))} 0%,${hx(misturar(base, BRANCO, 0.34))} 46%,${hx(misturar(base, PRETO, 0.05))} 100%)`;
      L.gradInk = hx(misturar(base, PRETO, 0.84));
      L.mark = hx(misturar(base, BRANCO, 0.30));
      L.onGrad = 'rgba(255,255,255,.5)'; L.onGrad2 = 'rgba(255,255,255,.75)';
      L.stripBg = 'rgba(255,255,255,.42)'; L.stripLine = 'rgba(0,0,0,.10)';
      L.topo = hx(misturar(base, BRANCO, 0.74));
    } else {
      L.grad = L.cta; L.gradInk = '#FFFFFF'; L.mark = L.accent;
      L.onGrad = 'rgba(255,255,255,.16)'; L.onGrad2 = 'rgba(255,255,255,.26)';
      L.stripBg = 'rgba(0,0,0,.13)'; L.stripLine = 'rgba(255,255,255,.22)';
      L.topo = hx(ini);
    }

    const esc = ateContrastar(base, FUNDO_ESCURO, 4.6);
    const E = {
      accent: hx(esc), accent2: hx(misturar(esc, BRANCO, 0.18)), accentSoft: hx(misturar(base, [0x15, 0x18, 0x1B], 0.80)),
      selInk: hx(acc)
    };
    if (clara) {
      E.grad = degrade(misturar(base, FUNDO_ESCURO, 0.58), misturar(base, [0x10, 0x12, 0x14], 0.82));
      E.gradInk = '#F1F3F5';
      E.mark = hx(misturar(base, PRETO, 0.62));
      E.cta = `linear-gradient(135deg,${hx(misturar(base, BRANCO, 0.40))} 0%,${hx(base)} 100%)`;
      E.ctaInk = hx(misturar(base, PRETO, 0.86)); E.ctaSoft = 'rgba(0,0,0,.10)';
      E.onGrad = 'rgba(255,255,255,.12)'; E.onGrad2 = 'rgba(255,255,255,.2)';
      E.stripBg = 'rgba(0,0,0,.22)'; E.stripLine = 'rgba(255,255,255,.12)';
      E.topo = hx(misturar(base, FUNDO_ESCURO, 0.58));
    } else {
      // parte do tom já fechado do tema claro: verde, laranja e dourado puros
      // deixariam a letra branca do cabeçalho sem contraste
      const gi = misturar(acc, PRETO, 0.08);
      E.grad = degrade(gi, misturar(gi, PRETO, 0.34)); E.gradInk = '#FFFFFF';
      E.mark = hx(ateContrastar(base, BRANCO, 3));
      E.cta = E.grad; E.ctaInk = '#FFFFFF'; E.ctaSoft = 'rgba(255,255,255,.18)';
      E.onGrad = 'rgba(255,255,255,.16)'; E.onGrad2 = 'rgba(255,255,255,.26)';
      E.stripBg = 'rgba(0,0,0,.2)'; E.stripLine = 'rgba(255,255,255,.18)';
      E.topo = hx(gi);
    }
    return { L, E, clara };
  }

  function varsCss(p) {
    return `--accent:${p.accent};--accent-2:${p.accent2};--accent-soft:${p.accentSoft};` +
      `--grad:${p.grad};--grad-ink:${p.gradInk};--mark:${p.mark};` +
      `--cta:${p.cta};--cta-ink:${p.ctaInk};--cta-soft:${p.ctaSoft};` +
      `--on-grad:${p.onGrad};--on-grad-2:${p.onGrad2};` +
      `--strip-bg:${p.stripBg};--strip-line:${p.stripLine};--sel-ink:${p.selInk}`;
  }

  const escuroAgora = () => {
    const t = document.documentElement.dataset.theme;
    if (t === 'dark') return true;
    if (t === 'light') return false;
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  };

  let atual = null;
  /* pinta o app na cor da loteria; o :root repetido sobe a especificidade acima
     das regras de tema da folha, que usam os mesmos seletores */
  function aplicar(hex) {
    const p = paletaDe(hex);
    atual = p;
    const css = `:root:root{${varsCss(p.L)}}` +
      `@media (prefers-color-scheme:dark){:root:root:not([data-theme="light"]){${varsCss(p.E)}}}` +
      `:root:root[data-theme="dark"]{${varsCss(p.E)}}`;
    let el = document.getElementById('corDaLoteria');
    if (!el) { el = document.createElement('style'); el.id = 'corDaLoteria'; }
    el.textContent = css;
    document.head.appendChild(el);
    avisarAparelho();
  }

  /* barra de status do celular e cor da aba do navegador acompanham o topo */
  function avisarAparelho() {
    if (!atual) return;
    const escuro = escuroAgora();
    const t = escuro ? atual.E : atual.L;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t.topo);
    const fundo = escuro ? '#171A1D' : '#FFFFFF';
    try {
      if (window.Android && window.Android.barras) window.Android.barras(t.topo, atual.clara && !escuro, fundo, !escuro);
    } catch (e) { /* fora do APK não há ponte */ }
  }
  if (typeof window !== 'undefined' && window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', avisarAparelho);
  }

  LL.cores = { paletaDe, aplicar, contraste, rgb };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
