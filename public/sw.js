/**
 * Diplomacia Motorsport — Progressive Web App Service Worker
 * Versão: 1.1.0
 *
 * Estratégia de Cache Motorsport-Grade:
 * - Requisições de API (/api/*): STRICT NETWORK-ONLY (telemetria e tempos de volta 100% ao vivo).
 * - Chunks estáticos do Next.js (/_next/static/*), imagens e fontes: CACHE-FIRST (carregamento instantâneo < 100ms).
 * - Navegação HTML de páginas: NETWORK-FIRST com fallback offline para manter dados sempre atualizados.
 */

const CACHE_NAME = "dpm-cache-v1.1.0";

const PRECACHE_ASSETS = [
  "/",
  "/manifest.json",
  "/favicon.ico",
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon.svg",
  "/icons/apple-touch-icon.png",
];

// Instalação: Pré-armazena em cache a casca do app
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.warn("[PWA SW] Falha ao pré-carregar recursos:", err);
      })
  );
});

// Ativação: Limpa versões anteriores de cache e assume o controle dos clientes
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((name) => {
            if (name !== CACHE_NAME) {
              return caches.delete(name);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// Interceptação inteligente de requisições
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Ignora requisições de outros domínios
  if (url.origin !== self.location.origin) {
    return;
  }

  // 1. APIs e WebSockets/Server-Sent Events: SEMPRE NETWORK-ONLY
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // 2. Chunks estáticos do Next.js, fontes, imagens e ícones: CACHE-FIRST
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".jpg") ||
    url.pathname.endsWith(".jpeg") ||
    url.pathname.endsWith(".webp") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".ico") ||
    url.pathname.endsWith(".woff2")
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (!response || response.status !== 200 || response.type !== "basic") {
            return response;
          }
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseToCache);
          });
          return response;
        });
      })
    );
    return;
  }

  // 3. Navegação de páginas HTML: NETWORK-FIRST com Fallback para Cache
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseToCache);
            });
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const fallbackHome = await caches.match("/");
          if (fallbackHome) return fallbackHome;
          return new Response(
            `<!DOCTYPE html>
            <html lang="pt-BR">
            <head>
              <meta charset="utf-8"/>
              <meta name="viewport" content="width=device-width, initial-scale=1"/>
              <title>Offline • Diplomacia Motorsport</title>
              <style>
                body { margin:0; background:#08090E; color:#FFF; font-family:sans-serif; display:flex; align-items:center; justify-content:center; height:100vh; text-align:center; padding:20px; }
                .box { border:1px solid #1E293B; background:#0F121E; padding:32px; border-radius:20px; max-width:400px; }
                h1 { color:#E10600; font-size:20px; margin-bottom:8px; text-transform:uppercase; }
                p { color:#94A3B8; font-size:13px; line-height:1.5; }
                button { margin-top:16px; background:#E10600; color:#fff; border:none; padding:10px 20px; border-radius:10px; font-weight:bold; cursor:pointer; }
              </style>
            </head>
            <body>
              <div class="box">
                <h1>Você está Offline</h1>
                <p>O Diplomacia Motorsport precisa de conexão com a internet para sincronizar a telemetria ao vivo e o grid de largada.</p>
                <button onclick="window.location.reload()">Tentar Reconectar</button>
              </div>
            </body>
            </html>`,
            {
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          );
        })
    );
  }
});

// Suporte a mensagens do cliente (ex: atualizar versão)
self.addEventListener("message", (event) => {
  if (event.data && event.data.action === "skipWaiting") {
    self.skipWaiting();
  }
});
