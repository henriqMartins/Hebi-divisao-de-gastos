// Service worker mínimo: só existe para o navegador considerar o Hebi instalável.
// Não guarda cache e só toca na navegação de páginas; chamadas ao Supabase passam direto.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request));
});
