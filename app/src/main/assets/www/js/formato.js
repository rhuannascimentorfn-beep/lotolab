/* LotoLab — números, dinheiro e datas no padrão brasileiro. */
(function (LL) {
  'use strict';

  const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const INT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro',
    'outubro', 'novembro', 'dezembro'];

  const moeda = (v) => BRL.format(v || 0);
  const int = (v) => INT.format(Math.round(v || 0));
  const dec = (v, casas) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v);
  const pct = (x, casas) => dec((x || 0) * 100, casas == null ? 1 : casas) + '%';

  /* "R$ 5 milhões", "R$ 1,2 bilhão": para estimativas, que já são arredondadas */
  function moedaCurta(v) {
    if (v >= 1e9) { const x = v / 1e9; return 'R$ ' + dec(x, x % 1 ? 1 : 0) + (x >= 2 ? ' bilhões' : ' bilhão'); }
    if (v >= 1e6) { const x = v / 1e6; return 'R$ ' + dec(x, Math.abs(x - Math.round(x)) < 0.05 ? 0 : 1) + (x >= 2 ? ' milhões' : ' milhão'); }
    if (v >= 1e3) { const x = v / 1e3; return 'R$ ' + dec(x, x % 1 ? 1 : 0) + ' mil'; }
    return moeda(v);
  }

  /* "R$ 5 mi", "R$ 1,6 bi", "R$ 600 mil": cabe na faixa de números do início */
  function moedaMini(v) {
    const casa = (x) => dec(x, x < 10 && Math.abs(x - Math.round(x)) >= 0.05 ? 1 : 0);
    if (v >= 1e9) return 'R$ ' + casa(v / 1e9) + ' bi';
    if (v >= 1e6) return 'R$ ' + casa(v / 1e6) + ' mi';
    if (v >= 1e3) return 'R$ ' + int(v / 1e3) + ' mil';
    return moeda(v);
  }

  /* chance como "1 em 3.268.760" */
  function umEm(p) {
    if (!p) return '—';
    const x = 1 / p;
    if (x < 10) return '1 em ' + dec(x, 1);
    return '1 em ' + int(x);
  }

  function partes(iso) {
    const [a, m, d] = String(iso).split('-').map(Number);
    return { a, m, d, dt: new Date(Date.UTC(a, m - 1, d)) };
  }
  const data = (iso) => { if (!iso) return '—'; const p = partes(iso); return `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}/${p.a}`; };
  const dataCurta = (iso) => { if (!iso) return '—'; const p = partes(iso); return `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}`; };
  const diaSemana = (iso) => (iso ? DIAS[partes(iso).dt.getUTCDay()] : '');
  /* "qui 12/11" */
  const diaCurto = (iso) => (iso ? DIAS[partes(iso).dt.getUTCDay()].slice(0, 3) + ' ' + dataCurta(iso) : '—');
  const dataLonga = (iso) => { if (!iso) return '—'; const p = partes(iso); return `${DIAS[p.dt.getUTCDay()]}, ${p.d} de ${MESES[p.m - 1]} de ${p.a}`; };
  const hora = (isoDataHora) => {
    const t = new Date(isoDataHora);
    return isNaN(t) ? '' : String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
  };

  /* "hoje às 13:52", "ontem às 20:10", "12/11 às 09:00" */
  function quando(isoDataHora) {
    const t = new Date(isoDataHora);
    if (isNaN(t)) return '';
    const hoje = new Date();
    const dia = (x) => x.getFullYear() * 400 + x.getMonth() * 32 + x.getDate();
    const h = hora(isoDataHora);
    if (dia(t) === dia(hoje)) return 'hoje às ' + h;
    const ontem = new Date(hoje.getTime() - 86400000);
    if (dia(t) === dia(ontem)) return 'ontem às ' + h;
    return `${String(t.getDate()).padStart(2, '0')}/${String(t.getMonth() + 1).padStart(2, '0')} às ${h}`;
  }

  const plural = (n, um, varios) => `${int(n)} ${n === 1 ? um : varios}`;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  LL.fmt = { moeda, moedaCurta, moedaMini, int, dec, pct, umEm, data, dataCurta, diaSemana, diaCurto, dataLonga, hora, quando, plural, esc };
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
