/* global self, clients */
function notificationHref(href) {
  if (href === "/vendor/assistant" || /^\/messages\/[0-9a-f-]{36}$/i.test(href)) return href;
  if (/^\/support\/chat\?reply=[0-9a-f-]{36}$/.test(href)) return href;
  return "/open";
}

self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    return;
  }
  if (!payload || typeof payload.body !== "string") return;
  event.waitUntil(self.registration.showNotification("Eventus", {
    body: payload.body,
    icon: "/icons/icon-192.png",
    tag: notificationHref(payload.href),
    data: { href: notificationHref(payload.href) },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(notificationHref(event.notification.data?.href), self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => client.url === url);
    if (existing) return existing.focus();
    const current = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (current) {
      const navigated = await current.navigate(url);
      if (navigated) return navigated.focus();
    }
    return clients.openWindow(url);
  })());
});
