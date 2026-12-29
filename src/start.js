import {backupAsFile, download, request} from "./local-api.js";
import {tidyPhotos} from "./storage.js";

const status = document.getElementById("offline-status");
window.byaLocal = Object.freeze({request, download, backupAsFile});

// Une version plus récente attend : l’interface propose de l’activer (voir offerUpdate dans app.js)
function watchUpdates(registration) {
  const ready = worker => {
    if (!worker || !navigator.serviceWorker.controller) return;
    window.byaUpdate = () => {
      navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), {once: true});
      worker.postMessage({type: "SKIP_WAITING"});
    };
    window.dispatchEvent(new Event("bya-update"));
  };
  ready(registration.waiting);
  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    worker?.addEventListener("statechange", () => { if (worker.state === "installed") ready(worker); });
  });
}

async function prepareOffline() {
  if (!navigator.serviceWorker) {
    status.textContent = "Hors connexion indisponible ici";
    return;
  }
  status.textContent = "Préparation du mode hors connexion";
  try {
    watchUpdates(await navigator.serviceWorker.register("./sw.js", {updateViaCache: "none"}));
    await navigator.serviceWorker.ready;
    status.textContent = "Application prête hors connexion";
  } catch {
    status.textContent = "Hors connexion indisponible. Rouvrez la page avec Internet.";
  }
}

void prepareOffline();
// Un échec ici n’empêche pas d’ouvrir la boutique : le rangement sera refait à la prochaine ouverture
try { await tidyPhotos(); } catch (error) { console.warn(error); }
await import("../ui/app.js");
