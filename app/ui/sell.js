// Caisse tactile : on touche les produits, le panier se remplit, puis on encaisse.
import {activeProducts, api, commands, dialog, dialogForm, esc, fcfa, field, formError, heading, hooks, icon, input, main, number,
  pick, productVisual, requestKey, searchText, state, toast} from "./core.js";

const STORE = "bya-panier";
const cart = new Map();
let query = "", category = "";

try { for (const [id, quantity] of JSON.parse(localStorage.getItem(STORE) || "[]")) cart.set(id, quantity); } catch { /* panier vide */ }

function keep() {
  try { localStorage.setItem(STORE, JSON.stringify([...cart])); } catch { /* le panier reste valable pour cette page */ }
}

// Retire du panier ce qui n’est plus disponible et plafonne au stock
function lines() {
  const products = new Map(activeProducts().map(p => [p.id, p]));
  for (const [id, quantity] of cart) {
    const stock = products.get(id)?.stock || 0;
    if (!stock || !(quantity > 0)) cart.delete(id);
    else if (quantity > stock) cart.set(id, stock);
  }
  return [...cart].map(([id, quantity]) => ({product: products.get(id), quantity}));
}
const subtotal = () => lines().reduce((sum, l) => sum + l.product.price * l.quantity, 0);
const units = () => lines().reduce((sum, l) => sum + l.quantity, 0);
const plural = (n, word) => number.format(n) + " " + word + (n > 1 ? "s" : "");

function change(id, quantity) {
  const product = activeProducts().find(p => p.id === id);
  if (!product) return;
  if (quantity > product.stock) {
    toast("Il reste " + plural(product.stock, "unité") + " de « " + product.name + " ».", true);
    quantity = product.stock;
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
      ' aria-label="' + esc("Ajouter " + p.name + ", " + fcfa(p.price)) + '">' + productVisual(p) +
      '<b class="pos-count"' + (quantity ? "" : " hidden") + '>' + quantity + '</b><strong>' + esc(p.name) + '</strong><span class="pos-price">' + esc(fcfa(p.price)) +
      '</span><small class="' + (p.stock > p.threshold ? "" : "low") + '">' + (p.stock ? number.format(p.stock) + " en stock" : "Rupture") + '</small></button>';
  }).join("");
}

function cartLines() {
  return '<ul class="cart-lines">' + lines().map(({product: p, quantity}) => '<li>' + productVisual(p) + '<div><strong>' + esc(p.name) + '</strong><small>' +
    esc(fcfa(p.price)) + ' l’unité</small></div><b>' + esc(fcfa(p.price * quantity)) + '</b><div class="stepper" role="group" aria-label="' + esc("Quantité de " + p.name) + '">' +
    '<button type="button" data-step="-1" data-id="' + p.id + '" aria-label="Retirer une unité">' + icon("minus") + '</button>' +
    '<input type="number" inputmode="numeric" min="0" max="' + p.stock + '" step="1" value="' + quantity + '" data-quantity="' + p.id + '" aria-label="Quantité">' +
    '<button type="button" data-step="1" data-id="' + p.id + '" aria-label="Ajouter une unité"' + (quantity >= p.stock ? " disabled" : "") + '>' + icon("plus") + '</button></div></li>').join("") + '</ul>';
}

function ticket() {
  if (!cart.size || !lines().length) return '<div class="cart-empty"><h2>Panier</h2><p>Touchez un produit pour l’ajouter.</p></div>';
  return '<div class="cart-head"><h2>Panier</h2><button type="button" class="btn subtle small" data-action="clear-cart">Vider</button></div>' + cartLines() +
    '<div class="cart-foot"><p><span>' + plural(units(), "article") + '</span><strong>' + esc(fcfa(subtotal())) + '</strong></p>' +
    '<button type="button" class="btn primary large" data-action="checkout">Encaisser</button></div>';
}

const bar = () => cart.size && lines().length ? '<button type="button" class="pos-bar" data-action="checkout"><b>' + number.format(units()) + '</b><span>Encaisser</span><strong>' +
  esc(fcfa(subtotal())) + '</strong></button>' : "";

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
  lines();
  if (!activeProducts().length) return heading("Vendre", "") + '<section class="panel start"><h2>Votre catalogue est vide</h2>' +
    '<p>Ajoutez un premier produit, puis enregistrez un achat pour l’avoir en stock.</p>' +
    '<button type="button" class="btn primary" data-action="new-product">' + icon("plus") + 'Ajouter un produit</button></section>';
  const categories = [...new Set(activeProducts().map(p => p.category))].sort((a, b) => a.localeCompare(b, "fr"));
  if (!categories.includes(category)) category = "";
  return '<div class="pos"><section class="pos-catalog" aria-label="Produits"><h1 class="sr">Vendre</h1><div class="pos-filter">' +
    '<label class="search-field">' + icon("search") + '<input type="search" id="pos-search" placeholder="Chercher un produit" aria-label="Chercher un produit" value="' + esc(query) + '"></label>' +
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
  const request_key = requestKey(), today = state.data.today;
  const people = state.data.contacts.filter(c => c.kind === "client");
  let created = null;
  const form = dialogForm({title: "Encaisser", wide: true, label: "Valider la vente", message: "Vente enregistrée.",
    fields: '<div class="checkout-cart full"><h3>Panier</h3><div class="checkout-lines">' + cartLines() + '</div>' +
      field("Remise (FCFA)", input("discount", "", 'type="number" min="0" step="1" inputmode="numeric" placeholder="0"')) + '</div>' +
      '<div class="checkout-pay full">' +
      field("Cliente", pick("contact_id", [["", "Cliente de passage"], ["new", "+ Nouvelle cliente"], ...people.map(p => [p.id, p.name])], "")) +
      '<div class="new-client" hidden>' + field("Nom", input("new_name", "", 'maxlength="120" autocomplete="off"')) + field("Téléphone", input("new_phone", "", 'type="tel" maxlength="40" autocomplete="off"')) + '</div>' +
      '<fieldset class="choice"><legend>Paiement</legend><div class="segments">' +
      [["full", "Payé en totalité"], ["partial", "Acompte ou crédit"]].map(([v, l], i) => '<label><input type="radio" name="payment_mode" value="' + v + '"' + (i ? "" : " checked") + '><span>' + l + '</span></label>').join("") + '</div></fieldset>' +
      '<div class="credit" hidden>' + field("Montant reçu aujourd’hui (FCFA)", input("deposit", "", 'type="number" min="0" step="1" inputmode="numeric" placeholder="0"')) +
      field("À payer avant le (facultatif)", input("due", "", 'type="date" min="' + today + '"')) + '</div>' +
      '<fieldset class="choice"><legend>Moyen de paiement</legend><div class="methods">' +
      state.data.payments.map((m, i) => '<label><input type="radio" name="method" value="' + esc(m) + '"' + (i ? "" : " checked") + '><span>' + esc(m) + '</span></label>').join("") + '</div></fieldset>' +
      '<div class="cash">' + field("Somme donnée par la cliente (facultatif)", input("given", "", 'type="number" min="0" step="1" inputmode="numeric"')) +
      '<div class="cash-notes"></div><p class="cash-change" aria-live="polite" hidden></p></div>' +
      '<details class="more"><summary>Date et note</summary><div>' + field("Date de la vente", input("day", today, 'type="date" required max="' + today + '"')) +
      field("Note", '<textarea name="note" maxlength="300"></textarea>') + '</div></details>' +
      '<dl class="checkout-total" aria-live="polite"><div><dt>Total à payer</dt><dd data-total></dd></div><div data-rest hidden><dt>Reste à payer</dt><dd></dd></div></dl></div>',
    submit: async data => {
      const total = subtotal() - (Number(data.get("discount")) || 0);
      let contact_id = Number(data.get("contact_id")) || null;
      if (data.get("contact_id") === "new") {
        created ??= await api("/api/contacts", {kind: "client", name: data.get("new_name"), phone: data.get("new_phone"), note: ""});
        contact_id = created.id;
      }
      const partial = data.get("payment_mode") === "partial";
      if (partial && !contact_id) throw new Error("Choisissez la cliente pour suivre ce qu’il reste à payer.");
      if (partial && Number(data.get("deposit")) >= total) throw new Error("L’acompte couvre tout le ticket. Choisissez « Payé en totalité ».");
      return api("/api/operations/sale", {request_key, day: data.get("day"), note: data.get("note"), method: data.get("method"), contact_id,
        discount: Number(data.get("discount")) || 0, lines: lines().map(l => ({product_id: l.product.id, quantity: l.quantity, unit: l.product.price})),
        ...(partial ? {payment_mode: "partial", deposit: Number(data.get("deposit")) || 0, due: data.get("due")} : {})});
    },
    saved: () => { cart.clear(); keep(); },
    after: item => hooks.receipt(item)});
  form.classList.add("checkout");
  const el = form.elements, part = name => form.querySelector(name);
  const redraw = () => {
    const sum = subtotal(), total = sum - (Number(el.discount.value) || 0);
    const partial = el.payment_mode.value === "partial", cash = el.method.value === state.data.payments[0];
    const received = partial ? Number(el.deposit.value) || 0 : total;
    el.discount.max = sum;
    part(".credit").hidden = !partial;
    part(".new-client").hidden = el.contact_id.value !== "new";
    el.new_name.required = el.contact_id.value === "new";
    el.due.min = el.day.value;
    part("[data-total]").textContent = total >= 0 ? fcfa(total) : "—";
    part("[data-rest]").hidden = !partial;
    part("[data-rest] dd").textContent = fcfa(Math.max(0, total - received));
    part(".cash").hidden = !cash || received <= 0;
    part(".cash-notes").innerHTML = cashChoices(received).map(n => '<button type="button" data-given="' + n + '">' + esc(number.format(n)) + '</button>').join("");
    const gap = Number(el.given.value) - received, line = part(".cash-change");
    line.hidden = !el.given.value;
    line.classList.toggle("short", gap < 0);
    line.textContent = gap < 0 ? "Il manque " + fcfa(-gap) : "Monnaie à rendre : " + fcfa(gap);
    form.querySelector('.form-footer [type="submit"]').textContent = "Valider la vente · " + (total >= 0 ? fcfa(received) : "—");
    if (total < 0) formError(form, "La remise dépasse le montant du panier.");
    else if (part(".form-error").textContent.startsWith("La remise")) formError(form, "");
  };
  form.addEventListener("input", redraw);
  form.addEventListener("click", event => {
    const note = event.target.closest("[data-given]");
    if (note) { el.given.value = note.dataset.given; redraw(); }
  });
  redraw();
  delete form.dataset.dirty;
}

document.addEventListener("click", event => {
  const tile = event.target.closest("[data-add]"), step = event.target.closest("[data-step]"), chip = event.target.closest("[data-category]");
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
  "clear-cart": () => { const kept = [...cart]; cart.clear(); keep(); update();
    toast("Panier vidé.", false, {label: "Annuler", run: () => { for (const [id, q] of kept) cart.set(id, q); keep(); update(); }}); },
  "sell-product": id => { dialog.close(); change(id, (cart.get(id) || 0) + 1); location.hash = "sell"; }
});
