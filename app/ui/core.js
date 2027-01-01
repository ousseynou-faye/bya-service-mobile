// Socle de l’interface : état partagé, formats, composants HTML, fenêtres et notifications.
import {productArt} from "./art.js";

const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  cart: '<path d="M2 4h3l2.4 11h11.7l2-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',
  box: '<path d="m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 9v9M3 8l9 5 9-5M7.5 5.5l9 5"/>',
  stack: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  people: '<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a6 6 0 1 1 12 0v2M17 4a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 4v2"/>',
  trend: '<path d="M3 3v18h18M7 15l4-4 3 3 6-7m-4 0h4v4"/>',
  wallet: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M21 10h-6a2.5 2.5 0 0 0 0 5h6m-5-2.5h.01M4 5l14-2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M10 3h4l.5 2.2 1.6.9 2.2-.7 2 3.5-1.7 1.5v1.9l1.7 1.5-2 3.5-2.2-.7-1.6.9-.5 2.2h-4l-.5-2.2-1.6-.9-2.2.7-2-3.5 1.7-1.5v-1.9L3.7 9l2-3.5 2.2.7 1.6-.9.5-2.3Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v5m10-5v5M3 10h18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  receipt: '<path d="M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2V3Zm4 7h6m-6 4h6"/>',
  alert: '<path d="M10.4 4.3 3 17.2A1.8 1.8 0 0 0 4.6 20h14.8a1.8 1.8 0 0 0 1.6-2.8L13.6 4.3a1.8 1.8 0 0 0-3.2 0ZM12 9v4m0 3h.01"/>',
  leaf: '<path d="M20 4c-8-1-16 2-16 9a6 6 0 0 0 6 6c7 0 10-8 10-15ZM4 21l10-10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  minus: '<path d="M5 12h14"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  chat: '<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19L4 20Z"/><path d="M9 9.500c0 3 2.500 5.500 5.500 5.500l1-1.700-2-1-1 .8a4 4 0 0 1-1.600-1.600l.8-1-1-2L9 9.500Z"/>',
  shield: '<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Zm-3 9 2 2 4-4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3m-4 4v2"/>',
  swap: '<path d="M4 8h14l-4-4m6 12H6l4 4"/>',
  print: '<path d="M7 8V3h10v5m-10 9H3V9h18v8h-4m-10-3h10v7H7v-7Z"/>'
};

// Rubriques : [titre, icône], puis leur classement dans le menu
const sections = {
  dashboard: ["Accueil", "grid"], sell: ["Vendre", "cart"], cash: ["Caisse et tickets", "receipt"],
  products: ["Produits", "box"], stock: ["Achats et stock", "stack"], replenish: ["À commander", "alert"],
  contacts: ["Contacts", "people"], reports: ["Finances", "trend"], expenses: ["Dépenses", "wallet"], settings: ["Paramètres", "gear"]
};

const menu = [["Vente", ["dashboard", "sell", "cash"]], ["Stock", ["products", "stock", "replenish"]], ["Gestion", ["reports", "expenses", "contacts"]]];

const state = {
  page: "dashboard", view: 0, data: null, periods: {},
  productQuery: "", category: "", productStatus: "active",
  ticketQuery: "", cashSales: [],
  stockFilter: "", contactKind: "client", contactQuery: "", contactFilter: "all", replenishment: [],
  inventoryQuery: "", inventoryLevel: "",
  finance: {kind: "", status: "", report: null, preset: "month"}
};

// Fonctions fournies par app.js et commandes déclenchées par data-action
const hooks = {};
const commands = {};

const main = document.getElementById("main");
const dialog = document.getElementById("dialog");
const money = new Intl.NumberFormat("fr-SN", {maximumFractionDigits: 0});
const number = new Intl.NumberFormat("fr-SN");
const longDate = new Intl.DateTimeFormat("fr-SN", {day: "numeric", month: "long", year: "numeric", timeZone: "UTC"});
const shortDate = new Intl.DateTimeFormat("fr-SN", {day: "2-digit", month: "short", timeZone: "UTC"});
const mediumDate = new Intl.DateTimeFormat("fr-SN", {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
const weekday = new Intl.DateTimeFormat("fr-SN", {weekday: "short", timeZone: "UTC"});
const compactNumber = new Intl.NumberFormat("fr-SN", {notation: "compact", maximumFractionDigits: 1});
const channels = {sale: "Vente", purchase: "Achat", adjust: "Ajustement", return: "Vente annulée", correction: "Correction de vente", back: "Retour client", void: "Achat annulé"};
const journalTypes = {sale: "Vente", purchase: "Achat", expense: "Dépense", withdrawal: "Retrait", settlement: "Règlement", payout: "Règlement fournisseur", refund: "Remboursement"};
const financePresets = {today: "Aujourd’hui", week: "7 jours", month: "Ce mois", previous: "Mois dernier", year: "Cette année"};
let toastTimer;

function icon(name) {
  return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>';
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function fcfa(value) { return money.format(value).replace("-", "−") + " FCFA"; }
// Montant en HTML : l’unité reste plus discrète que le chiffre
const quietUnit = html => html.replace(/ FCFA/g, '\u00a0<span class="unit">FCFA</span>');
const amountHtml = value => quietUnit(esc(fcfa(value)));
function stockCost(cents) { return number.format((cents + 50n) / 100n) + " FCFA"; }
function pretty(day) { return longDate.format(new Date(day + "T00:00:00Z")); }
function dayOffset(day, offset) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function requestKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}

// options.short : libellé réduit affiché sur téléphone. options.wide : bouton masqué sur téléphone.
function button(label, action, options = {}) {
  const style = options.style || "secondary";
  return '<button type="button" class="btn ' + style + (options.small ? " small" : "") + (options.wide ? " wide-only" : "") +
    '" data-action="' + esc(action) + '"' + (options.id == null ? "" : ' data-id="' + esc(options.id) + '"') +
    (options.pressed == null ? "" : ' aria-pressed="' + options.pressed + '"') + (options.short ? ' aria-label="' + esc(label) + '"' : "") +
    '>' + (options.icon ? icon(options.icon) : "") + (options.short ? '<span class="long">' + esc(label) + '</span><span class="short">' + esc(options.short) + '</span>' : esc(label)) + '</button>';
}

function link(label, href, style = "subtle", symbol = "arrow") {
  if (href.startsWith("/api/")) {
    return '<button type="button" class="btn ' + style + '" data-download="' + esc(href) + '">' +
      (symbol ? icon(symbol) : "") + esc(label) + '</button>';
  }
  return '<a class="btn ' + style + '" href="' + esc(href) + '">' + esc(label) +
    (symbol ? icon(symbol) : "") + '</a>';
}

function badge(label, tone = "") {
  return '<span class="badge ' + tone + '">' + esc(label) + '</span>';
}

// État vide illustré, avec une action pour avancer
function empty(title, description = "", action = "") {
  return '<div class="empty"><div class="empty-art" aria-hidden="true">' + ["Savon curcuma", "Savon aloe", "Savon rose"].map(name => productArt({name, category: "Savons"})).join("") + '</div><p><strong>' +
    esc(title) + '</strong></p>' + (description ? '<p>' + esc(description) + '</p>' : '') + action + '</div>';
}

// Haut de page. Le titre visible et l’action principale (primary) sont dans la barre du haut ;
// la page garde une ligne facultative : une précision à gauche, une action secondaire (side) à droite.
function heading(title, {note = "", side = "", primary = ""} = {}) {
  return '<header class="page-heading"><p class="print-only">' + esc(state.data.settings.shop) + '</p><h1>' + esc(title) + '</h1>' +
    (primary ? '<div data-top hidden>' + primary + '</div>' : '') +
    (note || side ? '<div class="page-line"><p>' + esc(note) + '</p>' + side + '</div>' : '') + '</header>';
}

// Message placé dans la page, avec une action facultative
function notice(tone, symbol, text, action = "") {
  return '<div class="notice ' + tone + '">' + icon(symbol) + '<p>' + esc(text) + '</p>' + action + '</div>';
}

// Réglage : explication à gauche, commandes à droite
function setting(title, description, body, id = "") {
  return '<section class="setting"' + (id ? ' id="' + id + '"' : '') + '><div><h2>' + esc(title) + '</h2><p>' + esc(description) + '</p></div><div class="setting-body">' + body + '</div></section>';
}

function titlebar(title, description = "", action = "") {
  return '<div class="section-heading"><div><h2>' + esc(title) + '</h2>' +
    (description ? '<p>' + esc(description) + '</p>' : '') + '</div>' + action + '</div>';
}

// Tableau accessible. Les en-têtes des colonnes chiffrées sont alignés à droite.
// Les tableaux courts (3 colonnes au plus, sans actions) restent des tableaux sur mobile ;
// les autres deviennent des cartes. options.compact force le mode tableau, options.className ajoute une classe.
// options.open(item) rend [action, id] : toute la ligne devient cliquable (le clavier passe par opener()).
function table(headers, items, render, emptyMessage, emptyHint = "", options = {}) {
  if (!items.length) return empty(emptyMessage, emptyHint);
  const rows = items.map(item => {
    let column = 0;
    return render(item).replace(/<td(?=[ >])/g, () => '<td role="cell" data-label="' + esc(headers[column++]) + '"');
  });
  const numeric = (rows[0].match(/<td[^>]*>/g) || []).map(tag => /class="[^"]*numeric/.test(tag));
  const compact = options.compact ?? (headers.length <= 3 && !headers.includes("Actions"));
  return '<div class="table-wrap' + (compact ? " compact" : "") + (options.className ? " " + options.className : "") +
    '" tabindex="0" role="region" aria-label="Tableau"><table role="table"><thead role="rowgroup"><tr role="row">' +
    headers.map((label, i) => '<th role="columnheader" scope="col"' + (numeric[i] ? ' class="numeric"' : '') + '>' + (label === "Actions" ? '<span class="sr">Actions</span>' : esc(label)) + '</th>').join("") +
    '</tr></thead><tbody role="rowgroup">' + rows.map((cells, i) => {
      const [action, id] = options.open?.(items[i]) || [];
      return '<tr role="row"' + (action ? ' data-action="' + action + '" data-id="' + esc(id) + '"' : '') + '>' + cells + '</tr>';
    }).join("") +
    '</tbody></table></div>';
}

// Premier intitulé d’une ligne cliquable : accessible au clavier
const opener = (label, action, id) => '<button type="button" class="opener" data-action="' + action + '" data-id="' + esc(id) + '">' + esc(label) + '</button>';

// Initiales d’un contact, affichées dans une pastille colorée (couleur stable selon le nom)
function avatar(name) {
  const initials = String(name || "?").trim().split(/\s+/).slice(0, 2).map(word => word[0] || "").join("").toLocaleUpperCase("fr");
  const tone = [...String(name)].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5;
  return '<span class="avatar tone-' + tone + '" aria-hidden="true">' + esc(initials || "?") + '</span>';
}

const td = (html, cls = "") => '<td' + (cls ? ' class="' + cls + '"' : '') +
  '><div class="cell-value">' + html + '</div></td>';

// Bandeau d’indicateurs : une seule surface, séparée par des filets
const figures = (items, extra = "") => '<div class="figures"' + extra + '>' + items.join("") + '</div>';

function stat(label, value, blurb = "", options = {}) {
  return '<div class="figure' + (options.tone ? " " + options.tone : "") + '"><span>' + esc(label) + '</span><strong>' + quietUnit(esc(value)) + '</strong>' +
    (options.delta || "") + (blurb ? '<small>' + esc(blurb) + '</small>' : '') + '</div>';
}

// Évolution par rapport à la période précédente. goodUp = false pour les dépenses.
function delta(current, previous, goodUp = true) {
  if (!(previous > 0)) return "";
  const percent = Math.round((current - previous) / previous * 100);
  const tone = percent === 0 ? "" : (percent > 0) === goodUp ? " good" : " bad";
  return '<span class="delta' + tone + '">' + (percent > 0 ? "+" : percent < 0 ? "−" : "") + number.format(Math.abs(percent)) + ' %</span>';
}

function selectOptions(options, current) {
  return options.map(([key, label]) => '<option value="' + esc(key) + '"' +
    (String(key) === String(current) ? " selected" : "") + '>' + esc(label) + '</option>').join("");
}

function field(label, input, full = false) {
  return '<label class="field' + (full ? " full" : "") + '"><span>' + esc(label) + '</span>' + input + '</label>';
}

function input(name, value, extra = "") {
  return '<input name="' + name + '" value="' + esc(value ?? "") + '" ' + extra + '>';
}

function pick(name, options, value, extra = "") {
  return '<select name="' + name + '" ' + extra + '>' + selectOptions(options, value) + '</select>';
}

function toast(message, error = false, action = null) {
  const banner = document.getElementById("toast");
  banner.textContent = message;
  banner.classList.toggle("error", error);
  if (action) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = action.label;
    control.addEventListener("click", () => { banner.hidden = true; action.run(); });
    banner.append(control);
  }
  banner.hidden = false;
  // Placée dans la fenêtre ouverte, la notification reste au premier plan
  (dialog.open ? dialog : document.body).append(banner);
  clearTimeout(toastTimer);
  if (!action?.sticky) toastTimer = setTimeout(() => { banner.hidden = true; }, action ? 9000 : 4200);
}

function api(url, data) {
  return window.byaLocal.request(url, data);
}

const activeProducts = () => state.data.products.filter(p => p.active);
// Les packs n’ont pas de stock propre : ni achat, ni comptage, ni seuil
const stockedProducts = () => activeProducts().filter(p => !p.pack);
const stockAlerts = () => stockedProducts().filter(p => p.stock <= p.threshold)
  .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, "fr"));
const initialPeriod = () => ({start: state.data.today.slice(0, 8) + "01", end: state.data.today});
const currentPeriod = key => state.periods[key] || initialPeriod();
const queryPeriod = period => new URLSearchParams(period).toString();

function paymentField(label) {
  return field(label, pick("method", [["", "Sélectionner"], ...state.data.payments.map(p => [p, p])], "", "required"));
}

function productName(p) {
  return '<span class="row-product">' + productVisual(p) + '<span><strong>' + esc(p.name) +
    '</strong><span class="item-sub">' + esc(p.sku) + '</span></span></span>';
}

function productVisual(p) {
  return p.photo ? '<img class="product-photo" src="' + esc(p.photo) + '" loading="lazy" alt="">' :
    productArt(p);
}

const hasExpired = p => state.data.expiring.some(lot => lot.id === p.id && lot.expired);

// État d’un produit. exception : ne signale que ce qui demande une action.
function productStatus(p, exception = false) {
  if (!p.active) return badge("Archivé");
  if (hasExpired(p)) return badge("Périmé", "bad");
  if (p.pack) return p.stock ? (exception ? "" : badge("Pack")) : badge("Pack incomplet", "bad");
  if (!p.stock) return badge("Rupture", "bad");
  return p.stock <= p.threshold ? badge("Stock bas", "warn") : exception ? "" : badge("Disponible", "good");
}

function searchText(value) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr");
}

// Numéro sénégalais à 9 chiffres affiché par groupes (77 123 45 67) ; les autres formats restent tels quels
function phoneDisplay(phone) {
  const raw = String(phone || "").trim();
  return /^\d{9}$/.test(raw) ? raw.replace(/^(\d{2})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4") : raw || "—";
}

function showDialog(title, body, wide = false) {
  dialog.classList.toggle("wide", wide);
  const banner = document.getElementById("toast");
  if (dialog.contains(banner)) document.body.append(banner);
  dialog.innerHTML = '<div class="dialog-head"><h2 id="dialog-title">' + esc(title) +
    '</h2><button type="button" class="icon-button" aria-label="Fermer" data-action="close-dialog">' +
    icon("close") + '</button></div><div class="dialog-body">' + body + '</div>';
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector('.dialog-head button').focus();
  hooks.keepLocked?.();
}

function formHtml(fields, label, danger = false) {
  return '<form class="form-grid">' + fields + '<div class="form-error" role="alert" hidden></div>' +
    '<div class="form-footer"><button type="button" data-action="close-dialog" class="btn secondary">Fermer</button>' +
    '<button type="submit" class="btn ' + (danger ? "danger" : "primary") + '">' + esc(label) +
    '</button></div></form>';
}

function formError(form, message) {
  const error = form.querySelector(".form-error");
  error.textContent = message;
  error.hidden = !message;
}

function dialogForm({title, fields, label, submit, message, danger = false, wide = false, after, saved}) {
  showDialog(title, formHtml(fields, label, danger), wide);
  const form = dialog.querySelector("form");
  let saving = false;
  form.addEventListener("input", () => { form.dataset.dirty = "true"; });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (saving) return;
    saving = true;
    const submitButton = form.querySelector('[type="submit"]');
    submitButton.disabled = true;
    formError(form, "");
    try {
      const result = await submit(new FormData(form), form);
      dialog.close();
      saved?.(result);
      toast(typeof message === "function" ? message(result) : message);
      try {
        await hooks.refresh();
        await hooks.render(true);
        if (after) after(result);
      } catch (error) {
        toast("L’opération est enregistrée. Rechargez la page pour actualiser les données.", true);
      }
    } catch (error) {
      formError(form, error.message);
    } finally {
      saving = false;
      submitButton.disabled = false;
    }
  });
  return form;
}

function closeDialog() {
  const form = dialog.querySelector("form");
  if (form?.querySelector('[type="submit"]:disabled')) return;
  if (form?.dataset.dirty && !form.hidden) {
    askInline("Fermer et perdre la saisie en cours ?", "Fermer sans enregistrer", () => dialog.close());
    return;
  }
  dialog.close();
}

// Confirmation affichée dans la fenêtre elle-même (les boîtes du navigateur sont parfois bloquées)
function askInline(question, label, confirmed) {
  dialog.querySelector(".discard")?.remove();
  const box = document.createElement("div");
  box.className = "discard";
  box.setAttribute("role", "alertdialog");
  box.setAttribute("aria-label", question);
  box.innerHTML = '<p>' + esc(question) + '</p><div class="actions"><button type="button" class="btn secondary">Continuer la saisie</button>' +
    '<button type="button" class="btn danger">' + esc(label) + '</button></div>';
  const [keep, leave] = box.querySelectorAll("button");
  keep.addEventListener("click", () => box.remove());
  leave.addEventListener("click", () => { box.remove(); confirmed(); });
  dialog.append(box);
  keep.focus();
}

dialog.addEventListener("cancel", event => {
  event.preventDefault();
  closeDialog();
});

dialog.addEventListener("close", () => {
  const banner = document.getElementById("toast");
  if (dialog.contains(banner)) document.body.append(banner);
});

const formObject = form => Object.fromEntries(form.entries());
const applySizes = root => {
  for (const bar of root.querySelectorAll("[data-h]")) bar.style.height = bar.dataset.h + "%";
  for (const bar of root.querySelectorAll("[data-w]")) bar.style.width = bar.dataset.w + "%";
};
for (const target of [main, dialog]) new MutationObserver(() => applySizes(target)).observe(target, {childList: true, subtree: true});

function share(value, total, tone = "") {
  const percent = total > 0 ? Math.max(0, Math.min(100, value / total * 100)) : 0;
  return '<span class="share ' + tone + '"><span class="track"><i data-w="' + percent.toFixed(1) + '"></i></span><small>' + Math.round(percent) + ' %</small></span>';
}

// Téléphone et tablette : les listes remplacent les tableaux
const phone = matchMedia("(max-width: 900px)");
phone.addEventListener("change", () => { if (state.data) void hooks.render(true); });

// Ligne de liste : repère visuel, titre et précision à gauche, valeur et état à droite
function row({lead = "", title, sub = "", value = "", note = "", action, id}) {
  const content = lead + '<span class="row-main"><strong>' + esc(title) + '</strong>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' +
    '<span class="row-end">' + (value ? '<b>' + value + '</b>' : '') + note + '</span>';
  return '<li>' + (action ? '<button type="button" class="row" data-action="' + action + '" data-id="' + esc(id) + '">' + content + '</button>' : '<div class="row">' + content + '</div>') + '</li>';
}
const rows = items => '<ul class="rows">' + items.join("") + '</ul>';
const leadIcon = (name, tone = "") => '<span class="lead-icon ' + tone + '">' + icon(name) + '</span>';

const groupDay = new Intl.DateTimeFormat("fr-SN", {weekday: "long", day: "numeric", month: "long", timeZone: "UTC"});
function dayTitle(day) {
  return day === state.data.today ? "Aujourd’hui" : day === dayOffset(state.data.today, -1) ? "Hier" : groupDay.format(new Date(day));
}

// Regroupe des lignes par jour ; total(day) ajoute un montant à droite de la date
function rowsByDay(items, render, total) {
  const groups = new Map();
  for (const item of items) groups.set(item.day, [...(groups.get(item.day) || []), item]);
  return [...groups].map(([day, list]) => '<section class="day-group"><h3><span>' + esc(dayTitle(day)) + '</span>' + (total ? '<span>' + esc(total(day)) + '</span>' : '') + '</h3>' + rows(list.map(render)) + '</section>').join("");
}

// Affiche les longues listes par tranches de 40
const PAGE = 40, limits = {};
function paged(key, items, draw) {
  const limit = limits[key] || PAGE, left = items.length - limit;
  return draw(items.slice(0, limit)) + (left > 0 ? '<button type="button" class="btn secondary more-rows" data-more="' + key + '">Afficher la suite (' + number.format(left) + ')</button>' : '');
}
main.addEventListener("click", event => {
  const more = event.target.closest("[data-more]");
  if (!more) return;
  limits[more.dataset.more] = (limits[more.dataset.more] || PAGE) + PAGE;
  void hooks.render(true);
});

// Lien vers une discussion WhatsApp, ouvert hors de l’application
const chatLink = (label, href, style = "secondary", small = false) =>
  '<a class="btn ' + style + (small ? " small" : "") + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + icon("chat") + esc(label) + '</a>';

export {activeProducts, amountHtml, api, askInline, avatar, badge, button, channels, chatLink, closeDialog, commands, compactNumber, currentPeriod, dayOffset, delta, dialog, dialogForm, empty, esc, fcfa, field, figures, financePresets, formError, formHtml, formObject, hasExpired, heading, hooks, icon, icons, initialPeriod, input, journalTypes, leadIcon, link, longDate, main, mediumDate, menu, money, notice, number, opener, paged, paymentField, phone, phoneDisplay, pick, pretty, productName, productStatus, productVisual, queryPeriod, quietUnit, requestKey, row, rows, rowsByDay, searchText, sections, selectOptions, setting, share, shortDate, showDialog, stat, state, stockAlerts, stockCost, stockedProducts, table, td, titlebar, toast, weekday};
