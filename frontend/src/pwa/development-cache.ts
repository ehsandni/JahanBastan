let reloading = false;

export async function clearDevelopmentPwa(): Promise<void> {
  const ownedWorker = (worker: ServiceWorker | null) =>
    Boolean(worker && new URL(worker.scriptURL).origin === window.location.origin &&
      new URL(worker.scriptURL).pathname === "/sw.js");
  const controlled = ownedWorker(navigator.serviceWorker.controller);
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.filter(registration =>
    [registration.active, registration.waiting, registration.installing].some(ownedWorker),
  ).map(registration => registration.unregister()));
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("jahan-bastan-pwa-")).map(key => caches.delete(key)));
  }
  // Reload once to release an existing production worker's control of this tab.
  if (controlled && !reloading) {
    reloading = true;
    window.location.reload();
  }
}
