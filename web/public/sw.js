// Service worker minimal : rend l'application installable. Aucune donnée n'est mise en cache
// (les notes et absences sont toujours lues en direct, jamais conservées sur le téléphone).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
