import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import {home} from "../app/src/insights.js";
import {addOperation, blank, offset, saveProduct, today} from "../app/src/model.js";

const app = path => readFile(new URL("../app/" + path, import.meta.url), "utf8");

// Exécute sw.js avec un faux navigateur et rend ce que reçoit une page ouverte à l’adresse donnée
async function open(address, mode = "navigate") {
  const handlers = {}, scope = "https://exemple.test/boutique/";
  const cached = {match: async href => "copie " + href};
  const context = {URL, Request, Set, Promise, console, fetch: async () => "réseau", caches: {open: async () => cached, keys: async () => []},
    self: {registration: {scope}, addEventListener: (type, run) => { handlers[type] = run; }}};
  vm.runInNewContext(await app("sw.js"), context);
  let answer = "réseau";
  handlers.fetch({request: {method: "GET", mode, url: scope + address}, respondWith: value => { answer = value; }});
  return answer;
}

test("une adresse avec rubrique ouvre la page gardée en mémoire", async () => {
  for (const address of ["", "#sell", "index.html#dashboard", "?source=accueil#cash"]) assert.equal(await open(address), "copie https://exemple.test/boutique/index.html");
  assert.equal(await open("ui/app.js", "cors"), "copie https://exemple.test/boutique/ui/app.js");
  assert.equal(await open("autre.html"), "réseau");
});

test("la page garde les repères utilisés par les versions 3.0 à 3.2 pendant leur mise à jour", async () => {
  const html = await app("index.html");
  for (const id of ["toggle-menu", "top-shop", "mobile-menu", "mobile-pages", "navigation", "settings-link", "brand-name", "section-title",
    "version", "offline-status", "close-menu", "nav-shade", "sidebar", "main", "dialog", "toast"]) assert.ok(html.includes('id="' + id + '"'), id);
});

test("tous les fichiers annoncés à la mémoire hors connexion existent", async () => {
  const list = [...(await app("sw.js")).matchAll(/"((?:assets|ui|src)\/[^"]+)"/g)].map(m => m[1]);
  assert.ok(list.length > 20);
  for (const file of list) await readFile(new URL("../app/" + file, import.meta.url));
});

test("l’accueil rappelle les ventes du mois précédent, même au passage d’une année", () => {
  const state = blank(), soap = saveProduct(state, {sku: "S1", name: "Savon", category: "Savons", price: 1500, threshold: 2});
  const order = (kind, day, line) => addOperation(state, kind, {request_key: "accueil-mois-" + kind + day, day, method: "Espèces", lines: [{product_id: soap.id, ...line}]});
  const now = today(), first = now.slice(0, 8) + "01", before = offset(first, -1), earlier = offset(before.slice(0, 8) + "01", -1);
  order("purchase", earlier, {quantity: 20, unit: 800});
  order("sale", earlier, {quantity: 1});
  order("sale", before, {quantity: 3});
  order("sale", now, {quantity: 2});
  const {month} = home(state);
  assert.deepEqual([month.revenue, month.before], [3000, 4500]);
});
