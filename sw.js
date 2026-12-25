const CACHE = "basstab-v157";
// Programm und Aussehen werden mit Versionsanhang geladen (siehe vite.config.js), z. B. assets/app.js?v=147 und assets/app.css?v=147
const VERSION = CACHE.replace("basstab-v", "");
const APP = "./assets/app.js?v=" + VERSION;
const CSS = "./assets/app.css?v=" + VERSION;
const DATEIEN = [
  "./manifest.json", "./icon-192.png", "./icon-512.png", "./icon-maskable-192.png", "./icon-maskable-512.png",
  "./favicon-16.png", "./favicon-32.png", "./apple-touch-icon.png", "./icons/logo-32.svg", "./icons/logo.svg",
  "./octaver.js", // Oktav-Effekt im Bereich „Klang“
  // Für die PDF, damit sie auch ohne Internet geht. „reload“: nicht die alte Fassung aus dem Zwischenspeicher des Browsers nehmen
  new Request("./assets/sheet-to-pdf.js", {cache: "reload"}),
  "./fonts/lab-sans-regular.ttf", "./fonts/lab-sans-bold.ttf", "./fonts/lab-sans-italic.ttf", "./fonts/lab-sans-bold-italic.ttf",
  "./fonts/lab-serif-bold.ttf", "./fonts/lab-serif-italic.ttf"
];

// index.html, app.js und app.css gehören zusammen. Sie werden nur gemeinsam gespeichert, nie einzeln,
// sonst könnte offline eine neue Seite auf ein altes (oder fehlendes) Programm treffen.
function speichereApp(c) {
  return Promise.all([fetch("./index.html", {cache: "reload"}), fetch(APP, {cache: "reload"}), fetch(CSS, {cache: "reload"})]).then(([seite, app, css]) => {
    if (!seite.ok || !app.ok || !css.ok) throw new Error("App unvollständig geladen");
    return seite.clone().text().then(text => {
      // Die Seite muss zu dieser Version gehören (auf dem Server könnte schon eine neuere liegen)
      if (!text.includes(APP.slice(2)) || !text.includes(CSS.slice(2))) throw new Error("Seite gehört zu einer anderen Version");
      return Promise.all([c.put("./", seite.clone()), c.put("./index.html", seite), c.put(APP, app), c.put(CSS, css), c.addAll(DATEIEN)]);
    });
  });
}

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => speichereApp(c).then(() =>
    // Bibliothek gleich mit speichern, damit sie offline geht (Fehler hier verhindern die Installation nicht)
    fetch("./lib/index.json").then(r => r.json()).then(j =>
      c.addAll(["./lib/index.json"].concat(j.pieces.map(p => "./lib/" + p.file)))
    ).catch(() => {})
  )).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const istSeite = e.request.mode === "navigate";
  const pfad = new URL(e.request.url).pathname;
  const istApp = pfad.endsWith("/assets/app.js") || pfad.endsWith("/assets/app.css");
  e.respondWith(
    fetch(e.request, {cache: "no-cache"}).then(r => {
      if (istSeite) {
        // Der Knopf „neueste laden“ leert den Speicher: Dann das Paar neu holen
        e.waitUntil(caches.open(CACHE).then(c => Promise.all([c.match(APP), c.match(CSS)]).then(([app, css]) => (app && css) || speichereApp(c))).catch(() => {}));
      } else if (!istApp) {
        const copy = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return r;
    }).catch(() => caches.match(e.request).then(genau => {
      if (genau) return genau;
      // Beim Programm zählt die Version genau. Bei allem anderen darf der Anhang abweichen.
      if (istApp) return Response.error();
      return caches.match(e.request, {ignoreSearch: true})
        .then(r => r || (istSeite ? caches.match("./index.html") : Response.error()));
    }))
  );
});
