/*
 * LotoLab — service worker do site (GitHub Pages).
 *
 * Só existe para o site instalado no PC/celular abrir sem internet.
 * Rede primeiro: com internet sempre vem a versão publicada mais nova; o que
 * chega fica guardado e é usado quando a rede cai. Chamadas para fora (CAIXA)
 * não passam por aqui. No APK e no LotoLab.html ele nem é registrado (js/pwa.js).
 */
'use strict';

const CACHE = 'lotolab-site';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(req, { cache: 'no-cache' });
      if (r.ok && r.type === 'basic') {
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
      }
      return r;
    } catch (erro) {
      const guardado = await caches.match(req, { ignoreSearch: true })
        || (req.mode === 'navigate' ? await caches.match('./') || await caches.match('./index.html') : null);
      return guardado || Response.error();
    }
  })());
});
