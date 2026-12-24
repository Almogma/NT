// Loaded by sw.js with importScripts("./push.js"). Shows what the scheduled job sends.
self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Browsers require a visible notification for every push, even an unreadable one.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "TCG MA", {
      body: message.body || "",
      icon: "./icon-192.png",
      dir: "auto",
      data: { url: message.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url } = event.notification.data ?? {};
  event.waitUntil(self.clients.openWindow(/^https:\/\//.test(url) ? url : "./"));
});
