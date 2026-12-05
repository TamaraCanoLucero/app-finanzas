// Service worker mínimo: hace la app instalable ("Agregar a pantalla de inicio").
// No cachea datos a propósito: los números siempre vienen frescos del servidor.
// Sin conexión muestra un aviso en vez de la pantalla de error del navegador.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
            '<title>Sin conexión</title><body style="font-family:system-ui;padding:20vh 24px;text-align:center;color:#1f2420;background:#f6f5f0">' +
            "<h1 style=\"font-size:1.3rem\">Sin conexión</h1><p>Finanzas necesita internet para mostrar tus números.</p>" +
            '<button onclick="location.reload()" style="margin-top:12px;padding:10px 18px;border:0;border-radius:10px;background:#2b4c6f;color:#fff;font-size:1rem">Reintentar</button></body>',
          { headers: { "Content-Type": "text/html; charset=utf-8" } },
        ),
    ),
  );
});
