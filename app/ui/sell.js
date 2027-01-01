// Caisse tactile : on touche les produits, le panier se remplit, puis on encaisse.
import {activeProducts, amountHtml, api, commands, dialog, dialogForm, empty, esc, fcfa, field, formError, hasExpired, heading, hooks, icon, input, main, number,
  pick, productVisual, requestKey, searchText, state, toast} from "./core.js";

const STORE = "bya-panier", EXTRA = "bya-panier-options";
const cart = new Map();
let query = "", category = "";
// tariff : "" (détail) ou "wholesale" (gros). exchange : retour en attente, enregistré avec la nouvelle vente.
let tariff = "", exchange = null;

try { for (const [id, quantity] of JSON.parse(localStorage.getItem(STORE) || "[]")) cart.set(id, quantity); } catch { /* panier vide */ }
try { ({tariff = "", exchange = null} = JSON.parse(localStorage.getItem(EXTRA) || "{}")); } catch { /* options par défaut */ }

function keep() {
  try { localStorage.setItem(STORE, JSON.stringify([...cart])); localStorage.setItem(EXTRA, JSON.stringify({tariff, exchange})); } catch { /* le panier reste valable pour cette page */ }
}

const priceOf = p => tariff && p.wholesale || p.price;
const hasWholesale = () => activeProducts().some(p => p.wholesale);

// Unités encore vendables, en tenant compte des packs et des produits déjà au panier
function room(id) {
  const products = new Map(state.data.products.map(p => [p.id, p])), used = new Map();
  const partsOf = p => p.pack ? p.components : [{product_id: p.id, quantity: 1}];
  for (const [other, quantity] of cart) {
    if (other === id || !products.has(other)) continue;
    for (const c of partsOf(products.get(other))) used.set(c.product_id, (used.get(c.product_id) || 0) + c.quantity * quantity);
  }
  return Math.max(0, Math.min(...partsOf(products.get(id)).map(c => Math.floor((products.get(c.product_id).stock - (used.get(c.product_id) || 0)) / c.quantity))));
}

// Retire du panier ce qui n’est plus disponible et plafonne au stock
function lines() {
  const products = new Map(activeProducts().map(p => [p.id, p]));
  for (const [id, quantity] of cart) {
    const stock = products.has(id) ? room(id) : 0;
    if (!stock || !(quantity > 0)) cart.delete(id);
    else if (quantity > stock) cart.set(id, stock);
  }
  return [...cart].map(([id, quantity]) => ({product: products.get(id), quantity}));
}
const subtotal = () => lines().reduce((sum, l) => sum + priceOf(l.product) * l.quantity, 0);
const units = () => lines().reduce((sum, l) => sum + l.quantity, 0);
const plural = (n, word) => number.format(n) + " " + word + (n > 1 ? "s" : "");

function change(id, quantity) {
  const product = activeProducts().find(p => p.id === id);
  if (!product) return;
  const free = room(id);
  if (quantity > free) {
    toast("Il reste " + plural(free, "unité") + " de « " + product.name + " »" + (free < product.stock ? ", en comptant votre panier." : "."), true);
    quantity = free;
  }
  if (quantity > 0) cart.set(id, quantity);
  else cart.delete(id);
  keep();
  update();
}

function tiles() {
  const text = searchText(query.trim()), sold = state.data.forecast;
  const items = activeProducts().filter(p => (!category || p.category === category) && searchText(p.name + " " + p.sku).includes(text))
    .sort((a, b) => Boolean(b.stock) - Boolean(a.stock) || sold[b.id].units - sold[a.id].units || a.name.localeCompare(b.name, "fr"));
  if (!items.length) return '<p class="pos-none">Aucun produit ne correspond. Essayez un autre nom ou une autre catégorie.</p>';
  return items.map(p => {
    const quantity = cart.get(p.id) || 0;
    return '<button type="button" class="pos-tile" data-add="' + p.id + '"' + (p.stock ? "" : " disabled") + (quantity ? ' data-picked' : '') +
      ' aria-label="' + esc("Ajouter " + p.name + ", " + fcfa(priceOf(p))) + '">' + productVisual(p) +
      '<b class="pos-count"' + (quantity ? "" : " hidden") + '>' + quantity + '</b><strong>' + esc(p.name) + '</strong><span class="pos-price">' + amountHtml(priceOf(p)) +
      '</span><small class="' + (p.stock > p.threshold && !hasExpired(p) ? "" : "low") + '">' + (hasExpired(p) ? "Périmé, à vérifier" : p.stock ? number.format(p.stock) + (p.pack ? " possibles" : " en stock") : "Rupture") + '</small></button>';
  }).join("");
}

function cartLines() {
  return '<ul class="cart-lines">' + lines().map(({product: p, quantity}) => '<li>' + productVisual(p) + '<div><strong>' + esc(p.name) + '</strong><small>' +
    amountHtml(priceOf(p)) + ' l’unité' + (tariff && p.wholesale ? ", prix de gros" : "") + '</small></div><b>' + amountHtml(priceOf(p) * quantity) + '</b><div class="stepper" role="group" aria-label="' + esc("Quantité de " + p.name) + '">' +
    '<button type="button" data-step="-1" data-id="' + p.id + '" aria-label="Retirer une unité">' + icon("minus") + '</button>' +
    '<input type="number" inputmode="numeric" min="0" max="' + room(p.id) + '" step="1" value="' + quantity + '" data-quantity="' + p.id + '" aria-label="Quantité">' +
    '<button type="button" data-step="1" data-id="' + p.id + '" aria-label="Ajouter une unité"' + (quantity >= room(p.id) ? " disabled" : "") + '>' + icon("plus") + '</button></div></li>').join("") + '</ul>';
}

function ticket() {
  if (!cart.size || !lines().length) return '<div class="cart-empty">' + icon("cart") + '<h2>Panier vide</h2><p>Touchez un produit pour l’ajouter.</p></div>';
  return '<div class="cart-head"><h2>Panier</h2><button type="button" class="btn subtle small" data-action="clear-cart">Vider</button></div>' + cartLines() +
    '<div class="cart-foot"><p><span>' + plural(units(), "article") + '</span><strong>' + amountHtml(subtotal()) + '</strong></p>' +
    '<button type="button" class="btn light large" data-action="checkout">Encaisser</button></div>';
}

const tariffPicker = () => '<div class="segments small" role="group" aria-label="Tarif">' + [["", "Détail"], ["wholesale", "Gros"]].map(([key, label]) =>
  '<button type="button" data-tariff="' + key + '" aria-pressed="' + (key === tariff) + '">' + label + '</button>').join("") + '</div>';

function setTariff(value) {
  tariff = value;
  keep();
  for (const control of document.querySelectorAll("[data-tariff]")) control.setAttribute("aria-pressed", String(control.dataset.tariff === tariff));
  const grid = main.querySelector(".pos-grid");
  if (grid) grid.innerHTML = tiles();
  update();
}

const exchangeNote = () => exchange ? '<div class="exchange-note">' + icon("swap") + '<p><strong>Échange du ticket ' + esc(exchange.number) + '</strong><small>' + amountHtml(exchange.value) +
  ' à déduire. Choisissez les nouveaux articles.</small></p><button type="button" class="btn subtle small" data-action="stop-exchange">Abandonner</button></div>' : "";

const bar = () => cart.size && lines().length ? '<button type="button" class="pos-bar" data-action="checkout"><b>' + number.format(units()) + '</b><span>Encaisser</span><strong>' +
  amountHtml(subtotal()) + '</strong></button>' : "";

function update() {
  const root = main.querySelector(".pos");
  if (root) {
    for (const tile of root.querySelectorAll("[data-add]")) {
      const quantity = cart.get(Number(tile.dataset.add)) || 0, count = tile.querySelector(".pos-count");
      count.hidden = !quantity;
      count.textContent = quantity;
      tile.toggleAttribute("data-picked", quantity > 0);
    }
    root.querySelector(".pos-ticket").innerHTML = ticket();
    root.querySelector(".pos-dock").innerHTML = bar();
  }
  const form = dialog.querySelector(".checkout");
  if (dialog.open && form) {
    if (!lines().length) { dialog.close(); return; }
    form.querySelector(".checkout-lines").innerHTML = cartLines();
    form.dispatchEvent(new Event("input", {bubbles: true}));
  }
}

export function renderSell() {
  if (!hasWholesale()) tariff = "";
  lines();
  if (!activeProducts().length) return heading("Vendre") + '<div class="list-panel">' + empty("Votre catalogue est vide", "Ajoutez un premier produit, puis enregistrez un achat pour l’avoir en stock.",
    '<button type="button" class="btn primary" data-action="new-product">' + icon("plus") + 'Ajouter un produit</button>') + '</div>';
  const categories = [...new Set(activeProducts().map(p => p.category))].sort((a, b) => a.localeCompare(b, "fr"));
  if (!categories.includes(category)) category = "";
  return '<div class="pos"><section class="pos-catalog" aria-label="Produits"><h1 class="sr">Vendre</h1>' + exchangeNote() + '<div class="pos-filter"><div class="pos-top">' +
    '<label class="search-field">' + icon("search") + '<input type="search" id="pos-search" placeholder="Chercher un produit" aria-label="Chercher un produit" value="' + esc(query) + '"></label>' + (hasWholesale() ? tariffPicker() : "") + '</div>' +
    '<div class="chips" role="group" aria-label="Catégories">' + ["", ...categories].map(c => '<button type="button" data-category="' + esc(c) + '" aria-pressed="' + (c === category) + '">' +
      esc(c || "Tout") + '</button>').join("") + '</div></div><div class="pos-grid">' + tiles() + '</div></section>' +
    '<aside class="pos-ticket" aria-label="Panier">' + ticket() + '</aside><div class="pos-dock">' + bar() + '</div></div>';
}

// Billets proposés pour calculer la monnaie : montant juste, puis arrondis aux coupures courantes
export function cashChoices(total) {
  return [...new Set([500, 1000, 2000, 5000, 10000].map(note => Math.ceil(total / note) * note))].filter(n => n > total).sort((a, b) => a - b).slice(0, 4);
}

function checkout() {
  if (!lines().length) return;
  const request_key = requestKey(), today = state.data.today, methods = state.data.payments, cashMethod = methods[0];
  const people = state.data.contacts.filter(c => c.kind === "client"), swap = exchange;
  let created = null;
  const form = dialogForm({title: swap ? "Encaisser l’échange" : "Encaisser", wide: true, label: "Valider la vente", message: swap ? "Échange enregistré." : "Vente enregistrée.",
    fields: '<div class="checkout-cart full"><div class="checkout-head"><h3>Panier</h3>' + (hasWholesale() ? tariffPicker() : "") + '</div><div class="checkout-lines">' + cartLines() + '</div>' +
      field("Remise (FCFA)", input("discount", "", 'type="number" min="0" step="1" inputmode="numeric" placeholder="0"')) + '</div>' +
      '<div class="checkout-pay full">' +
      field("Client", pick("contact_id", [["", "Client de passage"], ["new", "+ Nouveau client"], ...people.map(p => [p.id, p.name])], swap?.contact_id || "")) +
      '<div class="new-client" hidden>' + field("Nom", input("new_name", "", 'maxlength="120" autocomplete="off"')) + field("Téléphone", input("new_phone", "", 'type="tel" maxlength="40" autocomplete="off"')) + '</div>' +
      '<fieldset class="choice"' + (swap ? " hidden" : "") + '><legend>Paiement</legend><div class="segments">' +
      [["full", "Payé en totalité"], ["partial", "Acompte ou crédit"]].map(([v, l], i) => '<label><input type="radio" name="payment_mode" value="' + v + '"' + (i ? "" : " checked") + '><span>' + l + '</span></label>').join("") + '</div></fieldset>' +
      '<div class="credit" hidden>' + field("Montant reçu aujourd’hui (FCFA)", input("deposit", "", 'type="number" min="0" step="1" inputmode="numeric" placeholder="0"')) +
      field("À payer avant le (facultatif)", input("due", "", 'type="date" min="' + today + '"')) + '</div>' +
      '<fieldset class="choice"><legend>Moyen de paiement</legend><div class="methods">' +
      methods.map((m, i) => '<label><input type="radio" name="method" value="' + esc(m) + '"' + (i ? "" : " checked") + '><span>' + esc(m) + '</span></label>').join("") + '</div></fieldset>' +
      '<div class="mixed-box"' + (swap ? " hidden" : "") + '><label class="check"><input type="checkbox" name="mixed"><span>Payer avec deux moyens</span></label>' +
      '<div class="credit mixed" hidden>' + field("Deuxième moyen", pick("method2", methods.map(m => [m, m]), methods[1])) +
      field("Montant (FCFA)", input("amount2", "", 'type="number" min="1" step="1" inputmode="numeric"')) + '<p class="mixed-rest" aria-live="polite"></p></div></div>' +
      '<div class="cash">' + field("Somme donnée en espèces (facultatif)", input("given", "", 'type="number" min="0" step="1" inputmode="numeric"')) +
      '<div class="cash-notes"></div><p class="cash-change" aria-live="polite" hidden></p></div>' +
      '<details class="more"' + (swap ? " hidden" : "") + '><summary>Date et note</summary><div>' + field("Date de la vente", input("day", today, 'type="date" required max="' + today + '"')) +
      field("Note", '<textarea name="note" maxlength="300"></textarea>') + '</div></details>' +
      '<dl class="checkout-total" aria-live="polite"><div' + (swap ? '><dt>Nouveaux articles</dt><dd data-new></dd></div><div><dt>Articles rendus</dt><dd>− ' + amountHtml(swap.value) + '</dd></div><div' : '') +
      '><dt data-total-label>Total à payer</dt><dd data-total></dd></div><div data-rest hidden><dt>Reste à payer</dt><dd></dd></div></dl></div>',
    submit: async data => {
      const total = subtotal() - (Number(data.get("discount")) || 0);
      let contact_id = Number(data.get("contact_id")) || null;
      if (data.get("contact_id") === "new") {
        created ??= await api("/api/contacts", {kind: "client", name: data.get("new_name"), phone: data.get("new_phone"), note: ""});
        contact_id = created.id;
      }
      const partial = data.get("payment_mode") === "partial";
      if (partial && !contact_id) throw new Error("Choisissez le client pour suivre ce qu’il reste à payer.");
      if (partial && Number(data.get("deposit")) >= total) throw new Error("L’acompte couvre tout le ticket. Choisissez « Payé en totalité ».");
      const received = partial ? Number(data.get("deposit")) || 0 : total, amount2 = Number(data.get("amount2")) || 0;
      if (data.has("mixed") && (amount2 < 1 || amount2 >= received)) throw new Error("Le montant du deuxième moyen doit être compris entre 1 FCFA et la somme reçue.");
      return api("/api/operations/sale", {request_key, day: data.get("day"), note: data.get("note"), method: data.get("method"), contact_id, tariff,
        discount: Number(data.get("discount")) || 0, lines: lines().map(l => ({product_id: l.product.id, quantity: l.quantity, unit: priceOf(l.product)})),
        ...(partial ? {payment_mode: "partial", deposit: received, due: data.get("due")} : {}),
        ...(data.has("mixed") ? {split: [{method: data.get("method"), amount: received - amount2}, {method: data.get("method2"), amount: amount2}]} : {}),
        ...(swap ? {exchange: {request_key: swap.request_key, sale_id: swap.sale_id, reason: swap.reason, restock: swap.restock, lines: swap.lines}} : {})});
    },
    saved: () => { cart.clear(); tariff = ""; exchange = null; keep(); },
    after: item => hooks.receipt(item)});
  form.classList.add("checkout");
  form.querySelector('[type="submit"]').classList.replace("primary", "light");
  const el = form.elements, part = name => form.querySelector(name);
  const redraw = () => {
    const sum = subtotal(), total = sum - (Number(el.discount.value) || 0);
    const partial = el.payment_mode.value === "partial", mixed = el.mixed.checked;
    // Somme à encaisser maintenant. En cas d’échange, elle est réduite des articles rendus et peut être négative.
    const received = partial ? Number(el.deposit.value) || 0 : total - (swap?.value || 0);
    el.discount.max = sum;
    part(".credit").hidden = !partial;
    part(".mixed").hidden = !mixed;
    for (const option of el.method2.options) option.disabled = option.value === el.method.value;
    if (el.method2.value === el.method.value) el.method2.value = methods.find(m => m !== el.method.value);
    el.amount2.required = mixed;
    el.amount2.max = Math.max(1, received - 1);
    const second = mixed ? Math.min(Number(el.amount2.value) || 0, received) : 0, first = received - second;
    part(".mixed-rest").textContent = el.method.value + " : " + fcfa(Math.max(0, first));
    part(".new-client").hidden = el.contact_id.value !== "new";
    el.new_name.required = el.contact_id.value === "new";
    el.due.min = el.day.value;
    if (swap) part("[data-new]").textContent = fcfa(Math.max(0, total));
    part("[data-total-label]").textContent = swap ? (received < 0 ? "À rendre au client" : "À encaisser") : "Total à payer";
    part("[data-total]").textContent = total >= 0 ? fcfa(swap ? Math.abs(received) : total) : "—";
    part("[data-rest]").hidden = !partial;
    part("[data-rest] dd").textContent = fcfa(Math.max(0, total - received));
    const cash = el.method.value === cashMethod ? first : mixed && el.method2.value === cashMethod ? second : 0;
    part(".cash").hidden = cash <= 0;
    part(".cash-notes").innerHTML = cashChoices(cash).map(n => '<button type="button" data-given="' + n + '">' + esc(number.format(n)) + '</button>').join("");
    const gap = Number(el.given.value) - cash, line = part(".cash-change");
    line.hidden = !el.given.value;
    line.classList.toggle("short", gap < 0);
    line.textContent = gap < 0 ? "Il manque " + fcfa(-gap) : "Monnaie à rendre : " + fcfa(gap);
    form.querySelector('.form-footer [type="submit"]').textContent = swap ? (total < 0 || !received ? "Valider l’échange" : (received < 0 ? "Rendre " : "Encaisser ") + fcfa(Math.abs(received))) : total >= 0 ? "Valider la vente, " + fcfa(received) : "Valider la vente";
    if (total < 0) formError(form, "La remise dépasse le montant du panier.");
    else if (part(".form-error").textContent.startsWith("La remise")) formError(form, "");
  };
  form.addEventListener("input", redraw);
  // Un client au tarif de gros fait passer tout le panier à ce tarif
  el.contact_id.addEventListener("change", () => {
    if (!tariff && hasWholesale() && people.find(p => p.id === Number(el.contact_id.value))?.wholesale) {
      setTariff("wholesale");
      toast("Prix de gros appliqué pour ce client.");
    }
  });
  form.addEventListener("click", event => {
    const note = event.target.closest("[data-given]");
    if (note) { el.given.value = note.dataset.given; redraw(); }
  });
  redraw();
  delete form.dataset.dirty;
}

// Appelé depuis le ticket : le retour attend le choix des nouveaux articles
export function startExchange(value) {
  exchange = value;
  keep();
  if (location.hash === "#sell") void hooks.render(true);
  else location.hash = "sell";
}

document.addEventListener("click", event => {
  const tile = event.target.closest("[data-add]"), step = event.target.closest("[data-step]"), chip = event.target.closest("[data-category]"), rate = event.target.closest("[data-tariff]");
  if (rate) setTariff(rate.dataset.tariff);
  if (tile) { const id = Number(tile.dataset.add); change(id, (cart.get(id) || 0) + 1); }
  if (step) {
    const id = Number(step.dataset.id), selector = '[data-step="' + step.dataset.step + '"][data-id="' + id + '"]', inDialog = dialog.contains(step);
    change(id, (cart.get(id) || 0) + Number(step.dataset.step));
    (inDialog ? dialog : main).querySelector(selector)?.focus();
  }
  if (chip) {
    category = chip.dataset.category;
    for (const other of main.querySelectorAll("[data-category]")) other.setAttribute("aria-pressed", String(other === chip));
    main.querySelector(".pos-grid").innerHTML = tiles();
  }
});
document.addEventListener("change", event => {
  if (event.target.dataset?.quantity) change(Number(event.target.dataset.quantity), Math.floor(Number(event.target.value)) || 0);
});
main.addEventListener("input", event => {
  if (event.target.id !== "pos-search") return;
  query = event.target.value;
  main.querySelector(".pos-grid").innerHTML = tiles();
});

Object.assign(commands, {
  checkout,
  "stop-exchange": () => { exchange = null; keep(); void hooks.render(true); toast("Échange abandonné. Rien n’a été enregistré."); },
  "clear-cart": () => { const kept = [...cart]; cart.clear(); keep(); update();
    toast("Panier vidé.", false, {label: "Annuler", run: () => { for (const [id, q] of kept) cart.set(id, q); keep(); update(); }}); },
  "sell-product": id => { dialog.close(); change(id, (cart.get(id) || 0) + 1); location.hash = "sell"; }
});
