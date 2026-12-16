/*
 * LotoLab — app instalável a partir do site (PC e celular).
 * Registra o sw.js só no site publicado (https de verdade). No APK (origem
 * https://loto.local, com a ponte Android) e no LotoLab.html (file://) não faz nada.
 */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' || location.hostname === 'loto.local' || window.Android) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () { /* sem offline, o site segue funcionando */ });
  });
})();
