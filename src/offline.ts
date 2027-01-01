import { Capacitor } from '@capacitor/core';

/**
 * The web app works offline through its service worker. The Android app has every file on the phone
 * already; there a worker would only show the old version once more after an update, so one that an
 * older version left behind is removed.
 */
export function setUpOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  if (!Capacitor.isNativePlatform()) {
    window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'));
    return;
  }
  void navigator.serviceWorker.getRegistrations().then(async (workers) => {
    if (workers.length === 0) return;
    await Promise.all(workers.map((w) => w.unregister()));
    await Promise.all((await caches.keys()).map((key) => caches.delete(key)));
  });
}
