// Custom service worker source — bundled and imported into the generated
// PWA service worker by @ducanh2912/next-pwa (see customWorkerSrc in
// next.config.mjs). Runs in the same service worker global scope, so
// `self` here is the same `self` the generated sw.js uses.

self.addEventListener("push", (event) => {
  let payload = { title: "WorkSphere" };
  try {
    if (event.data) payload = event.data.json();
  } catch {
    // Non-JSON push payload — fall back to the default title above.
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || "WorkSphere", {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { link: payload.link || "/notifications" },
    })
  );
});

function safeNotificationLink(raw) {
  if (typeof raw !== "string") return "/notifications";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/notifications";
  }
  return raw;
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = safeNotificationLink(event.notification.data?.link);

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && client.url.includes(link) && "focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(link);
    })
  );
});
