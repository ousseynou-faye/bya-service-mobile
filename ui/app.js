// Bya Service : pages de gestion, formulaires et navigation.
import {methodLabel, netTotal, remaining, returnedAmount, salePayments, shareOfTotal, soldLines, stockLines} from "../src/model.js";
import {whatsappNumber} from "../src/outreach.js";
import {catalogMessage, reminderMessage, ticketMessage, whatsappLink} from "../src/messages.js";
import {stockLevel, stockTotals} from "../src/reports.js";
import {bucket, columns} from "./charts.js";
import {renderHome, saleStatus} from "./home.js";
import {guard, lockPanel} from "./lock.js";
import {renderSell, startExchange} from "./sell.js";
import "./search.js";
import {activeProducts, amountHtml, api, askInline, avatar, badge, button, channels, chatLink, closeDialog, commands, currentPeriod, dayOffset, delta, dialog, dialogForm, empty, esc, fcfa, field, figures, financePresets, formError, formHtml, formObject, hasExpired, heading, hooks, icon, initialPeriod, input, journalTypes, leadIcon, link, main, mediumDate, menu, notice, number, opener, paged, paymentField, phone, phoneDisplay, pick, pretty, productName, productStatus, productVisual, queryPeriod, quietUnit, requestKey, row, rows, rowsByDay, searchText, sections, selectOptions, setting, share, shortDate, showDialog, stat, state, stockAlerts, stockCost, stockedProducts, table, td, titlebar, toast} from "./core.js";

const menuButton = document.getElementById("mobile-menu"), topAction = document.getElementById("page-action");

function navLink(key, count) {
  return '<a class="nav-link' + (key === "sell" ? " sell" : "") + '" href="#' + key + '"' + (key === state.page ? ' aria-current="page"' : '') +
    '>' + icon(sections[key][1]) + '<span>' + sections[key][0] + '</span>' +
    (count ? '<b class="nav-count" title="' + count + ' produit(s) à surveiller">' + count + '</b>' : '') + '</a>';
}

phone.addEventListener("change", () => { if (state.data) navigation(); });
function navigation() {
  const count = stockAlerts().length;
  document.getElementById("navigation").innerHTML = menu.map(([title, keys]) => '<section><h2>' + title + '</h2>' +
    keys.map(key => navLink(key, key === "replenish" ? count : 0)).join("") + '</section>').join("");
  document.getElementById("settings-link").innerHTML = navLink("settings");
  const mobileLink = ([page, label, cls = ""]) => '<a href="#' + page + '"' + (cls ? ' class="' + cls + '"' : '') + (page === state.page ? ' aria-current="page"' : '') + '>' +
    icon(sections[page][1]) + '<span>' + label + '</span></a>';
  // Barre du bas : quatre accès, le bouton Menu suit dans index.html
  document.getElementById("mobile-pages").innerHTML = [["dashboard", "Accueil"], ["products", "Produits"], ["sell", "Vendre", "main-link"], ["cash", "Caisse"]].map(mobileLink).join("");
  // Le bouton Menu porte le repère de la page quand elle n’a pas sa place dans la barre
  menuButton.toggleAttribute("data-current", !["dashboard", "products", "sell", "cash"].includes(state.page));
  document.getElementById("brand-name").textContent = state.data.settings.shop;
  // Sur téléphone, l’accueil porte le nom de la boutique : le menu, qui l’affiche ailleurs, est fermé
  document.getElementById("section-title").textContent = state.page === "dashboard" && phone.matches ? state.data.settings.shop : sections[state.page][0];
  document.getElementById("version").textContent = "Version " + state.data.version;
  document.title = sections[state.page][0] + ", " + state.data.settings.shop;
}

// Tickets : tableau sur ordinateur, cartes sur téléphone
// Tickets : tableau sur ordinateur, lignes groupées par jour sur téléphone
function recentSales(items) {
  const totals = day => fcfa(items.filter(s => s.day === day && !s.canceled_at).reduce((sum, s) => sum + s.total, 0));
  return paged("tickets", items, shown => phone.matches && shown.length ? rowsByDay(shown, sale => row({
    lead: sale.contact_name ? avatar(sale.contact_name) : leadIcon("receipt"), title: sale.contact_name || "Client de passage", sub: sale.number + ", " + sale.method,
    value: amountHtml(sale.total), note: saleStatus(sale), action: "detail", id: sale.id}), totals) :
  table(["Ticket", "Date", "Client", "Paiement", "Montant", "Statut"], shown, sale =>
    td(opener(sale.number, "detail", sale.id)) + td(esc(pretty(sale.day))) +
    td(esc(sale.contact_name || "Client de passage"), "wrap-cell") + td(esc(sale.method)) +
    td("<strong>" + amountHtml(sale.total) + "</strong>", "numeric") + td(saleStatus(sale)),
    "Aucune vente sur cette période", "Choisissez une autre période ou enregistrez une vente.", {open: sale => ["detail", sale.id]}));
}

function reminderLink(name, phone, tickets, style, small) {
  return chatLink("Relancer", whatsappLink(phone, reminderMessage({name, tickets, shop: state.data.settings.shop})), style, small);
}

function expectedPayments() {
  const phones = new Map(state.data.contacts.map(c => [c.id, c.phone]));
  showDialog("Paiements attendus", state.data.expected.length ? '<ul class="due-list">' + state.data.expected.map(s => '<li>' + avatar(s.name) +
    '<div><strong>' + esc(s.name) + '</strong><small>' + esc(s.number + ", prévu le " + pretty(s.due)) + '</small></div><div class="due-end"><b>' + amountHtml(s.balance) + '</b>' +
    (s.due < state.data.today ? badge("En retard", "bad") : badge("Aujourd’hui", "warn")) + '</div><div class="actions">' +
    button("Encaisser", "settle-sale", {id: s.id, small: true, style: "primary"}) + reminderLink(s.name, phones.get(s.contact_id), [s], "secondary", true) + '</div></li>').join("") + '</ul>' :
    empty("Aucune échéance à traiter.", "Les tickets avec un reste à payer arrivé à échéance apparaissent ici."));
}

// Période d’une page : choix rapides, puis dates libres
// Période d’une page : choix rapides (liste sur téléphone), puis dates libres
const firstOf = text => text.replace(/^1(?= |$)/, "1er");
const rangeText = ({start, end}) => {
  // L’année en cours est sous-entendue
  const day = value => firstOf(value.slice(0, 4) === state.data.today.slice(0, 4) ? pretty(value).replace(/ \d{4}$/, "") : pretty(value));
  return start === end ? day(start) : "Du " + (start.slice(0, 7) === end.slice(0, 7) ? firstOf(String(Number(start.slice(8)))) : day(start)) + " au " + day(end);
};

function periodPicker(key) {
  const period = currentPeriod(key);
  const active = Object.keys(financePresets).find(preset => {
    const range = financeRange(preset);
    return range.start === period.start && range.end === period.end;
  });
  const choices = phone.matches ? '<label class="period-select">' + icon("calendar") + '<select data-period-select="' + key + '" aria-label="Période">' +
      selectOptions([...Object.entries(financePresets), ["custom", "Autres dates"]], active || "custom") + '</select></label>' :
    '<div class="segments" role="group" aria-label="Période">' + Object.entries(financePresets).map(([preset, label]) =>
      '<button type="button" data-preset="' + preset + '" data-key="' + key + '" aria-pressed="' + (preset === active) + '">' + label + '</button>').join("") +
      '<button type="button" data-dates aria-pressed="' + !active + '" aria-expanded="' + !active + '">Autres dates</button></div>';
  return '<div class="period">' + choices + '<p class="period-range">' + esc(rangeText(period)) + '</p>' +
    '<form class="period-dates" data-period="' + key + '"' + (active ? ' hidden' : '') + '>' +
    field("Du", input("start", period.start, 'type="date" required')) + field("Au", input("end", period.end, 'type="date" required')) +
    '<button class="btn secondary" type="submit">Appliquer</button></form></div>';
}

const searchBox = (id, value, label) => '<label class="search-field">' + icon("search") + '<input id="' + id + '" type="search" placeholder="' + label + '" aria-label="' + label + '" value="' + esc(value) + '"></label>';

function matchingTickets() {
  const query = state.ticketQuery.trim().toLocaleLowerCase("fr");
  const matches = state.cashSales.filter(sale => [sale.number, sale.contact_name || "Client de passage", sale.method]
    .some(value => (value || "").toLocaleLowerCase("fr").includes(query)));
  return query && !matches.length ? empty("Aucun ticket correspondant.", "Essayez un numéro, un client ou un moyen de paiement.") : recentSales(matches);
}

const fullDay = new Intl.DateTimeFormat("fr-SN", {weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC"});
const capital = text => text[0].toUpperCase() + text.slice(1);

let drawerDay = "";
let currentDrawer;

const workspaceViews = {
  cash: [["day", "Journée"], ["tickets", "Tickets"]],
  stock: [["inventory", "Inventaire"], ["purchases", "Achats"], ["movements", "Mouvements"]],
  reports: [["summary", "Bilan"], ["analysis", "Analyses"], ["journal", "Journal"]]
};
const selectedView = {cash: "day", stock: "inventory", reports: "summary"};

function viewPicker(page) {
  return '<div class="view-picker" role="group" aria-label="Vues de la rubrique">' +
    workspaceViews[page].map(([key, label]) => '<button type="button" data-view="' + key + '" aria-pressed="' +
      (key === selectedView[page]) + '">' + label + '</button>').join("") + '</div>';
}

function displayView(page) {
  main.querySelectorAll("[data-panel]").forEach(panel => { panel.hidden = panel.dataset.panel !== selectedView[page]; });
  main.querySelectorAll("[data-view]").forEach(control => {
    control.setAttribute("aria-pressed", String(control.dataset.view === selectedView[page]));
  });
}

main.addEventListener("click", event => {
  const control = event.target.closest("[data-view]");
  if (!control) return;
  selectedView[state.page] = control.dataset.view;
  displayView(state.page);
});

function drawerPanel(view) {
  const {day, session, expected, unknown, history, withdrawals} = view, {today} = state.data;
  const closed = session?.closed, channels = closed?.channels || view.channels;
  const step = (offset, symbol, label) => '<button type="button" class="icon-button" data-day="' + dayOffset(day, offset) + '" aria-label="' + label + '"' + (offset > 0 && day >= today ? " disabled" : "") + '>' + icon(symbol) + '</button>';
  const head = '<div class="day-head"><div><h2>' + esc(weekdayDate.format(new Date(day))) + '</h2>' + badge(closed ? "Clôturée" : session ? "Ouverte" : "À ouvrir", closed ? "" : session ? "good" : "warn") + '</div>' +
    '<div class="day-switch" role="group" aria-label="Changer de journée">' + step(-1, "back", "Jour précédent") +
    input("drawer-day", day, 'type="date" id="drawer-day" aria-label="Choisir une date" max="' + today + '"') + step(1, "next", "Jour suivant") + '</div></div>';
  const past = history.filter(d => d !== day).slice(0, 7);
  const side = (withdrawals.length ? '<section class="panel">' + titlebar("Retraits") + rows(withdrawals.map(w => row({title: w.note, sub: w.method, value: amountHtml(w.amount)}))) + '</section>' : "") +
    '<section class="panel">' + titlebar("Clôtures précédentes") + (past.length ? '<ul class="rows">' + past.map(d => '<li><button type="button" class="row" data-day="' + d + '"><span class="row-main"><strong>' +
      esc(weekdayDate.format(new Date(d))) + '</strong></span><span class="row-end">' + icon("next") + '</span></button></li>').join("") + '</ul>' : '<p class="quiet">Les journées clôturées apparaîtront ici.</p>') + '</section>';
  if (!session) return '<div data-panel="day">' + head + '<div class="columns"><section class="panel drawer-start">' + icon("wallet") + '<h3>Combien d’espèces ce matin ?</h3>' +
    '<p>Comptez le tiroir avant la première vente. Le soir, Bya Service calcule ce qu’il doit contenir.</p>' + button("Ouvrir la caisse", "drawer-open", {style: "primary"}) + '</section><div>' + side + '</div></div></div>';
  const net = r => r.sales - r.purchases - r.expenses - r.withdrawals + r.reversals;
  const parts = r => [["ventes", r.sales], ["achats", r.purchases], ["dépenses", r.expenses], ["retraits", r.withdrawals], ["annulations", r.reversals]].filter(([, n]) => n).map(([label, n]) => label + " " + number.format(n)).join(", ");
  return '<div data-panel="day">' + head +
    (unknown.length ? notice("warn", "alert", unknown.length + (unknown.length > 1 ? " opérations sans moyen de paiement" : " opération sans moyen de paiement"), button("Préciser", "drawer-classify", {small: true})) : "") +
    figures([stat("Espèces attendues", unknown.length ? "À vérifier" : fcfa(closed?.expected ?? expected), "Dans le tiroir", {tone: "lead"}), stat("Fonds du matin", fcfa(session.opening), "Au début de la journée"),
      ...(closed ? [stat("Espèces comptées", fcfa(closed.counted), "À la clôture"), stat("Écart de caisse", fcfa(closed.gap), closed.reason || "Comptage conforme", {tone: closed.gap ? "bad" : ""})] : [])]) +
    (closed ? "" : '<div class="actions day-actions">' + button("Clôturer la caisse", "drawer-close", {style: "primary"}) + button("Enregistrer un retrait", "drawer-withdraw") + '</div>') +
    '<div class="columns"><section class="panel">' + titlebar("Par moyen de paiement") + (phone.matches ? rows(channels.map(r => row({title: r.method, sub: parts(r) || "Aucun mouvement", value: amountHtml(net(r))}))) :
      table(["Moyen", "Ventes", "Achats", "Dépenses", "Retraits", "Annulations", "Solde du jour"], channels, r => td("<strong>" + esc(r.method) + "</strong>") +
        [r.sales, r.purchases, r.expenses, r.withdrawals, r.reversals].map(n => td(n ? esc(number.format(n)) : '<span class="quiet">0</span>', "numeric")).join("") + td("<strong>" + amountHtml(net(r)) + "</strong>", "numeric"), "")) +
    '</section><div>' + side + '</div></div></div>';
}
const weekdayDate = {format: date => capital(fullDay.format(date))};

function editDrawer(action) {
  const {day, expected, unknown} = currentDrawer;
  const amount = (label, name) => field(label + " (FCFA)", input(name, "", 'type="number" min="0" step="1" inputmode="numeric" required'));
  const note = (label, name, required) => field(label, '<textarea name="' + name + '" maxlength="300" ' +
    (required ? 'required' : '') + '></textarea>', true);
  const request_key = requestKey();
  let title, fields;
  if (action === "open") {
    title = "Ouvrir la caisse";
    fields = amount("Fonds présent avant les opérations du jour", "opening");
  } else if (action === "withdraw") {
    title = "Enregistrer un retrait";
    fields = amount("Montant retiré", "amount") + paymentField("Moyen débité") + note("Motif du retrait", "note", true);
  } else if (action === "classify") {
    title = "Préciser le paiement";
    fields = field("Opération", pick("entry", unknown.map((e,i) => [i, [journalTypes[e.kind] + " n° " + e.id, e.label, fcfa(e.amount)].filter(Boolean).join(", ")]), 0)) + paymentField("Moyen utilisé");
  } else {
    if (unknown.length) return editDrawer("classify");
    title = "Clôturer la caisse";
    fields = '<p class="field full">Espèces attendues dans le tiroir : <strong>' + amountHtml(expected) + '</strong></p>' +
      amount("Espèces réellement comptées", "counted") + '<output class="count-gap" aria-live="polite"></output>' +
      note("Explication en cas d’écart", "reason", false);
  }
  const form = dialogForm({title, fields: '<p class="field full quiet">' + esc(weekdayDate.format(new Date(day))) + '</p>' + fields, label: title, message: "Journée de caisse actualisée.",
    submit: data => {
      const values = formObject(data);
      for (const key of ["opening", "amount", "counted"]) if (key in values) values[key] = Number(values[key]);
      if (action === "classify") Object.assign(values, unknown[Number(values.entry)]);
      return api("/api/drawer/" + action, {...values, day, expected, request_key});
    }});
  if (action === "close") form.elements.counted.addEventListener("input", () => {
    const input = form.elements.counted;
    const gap = input.valueAsNumber - expected;
    form.querySelector("output").textContent = input.validity.valid ? "Écart : " + fcfa(gap) : "";
    form.elements.reason.required = input.validity.valid && gap !== 0;
  });
}

function renderCash(report) {
  state.cashSales = report.sales;
  return heading("Caisse et tickets") + viewPicker("cash") + drawerPanel(currentDrawer) +
    '<div data-panel="tickets">' + periodPicker("cash") + figures([stat("Encaissé", fcfa(report.collected), "Remboursements déduits", {tone: "lead"}),
      stat("Tickets", number.format(report.sale_count), "Hors annulations"), stat("Articles vendus", number.format(report.units_sold)),
      stat("Panier moyen", report.sale_count ? fcfa(report.revenue / report.sale_count) : "—")]) +
    '<div class="filters">' + searchBox("ticket-search", state.ticketQuery, "Ticket, client ou paiement") +
    '</div><div id="ticket-results" class="list-panel">' + matchingTickets() + '</div></div>';
}

function productRows() {
  const query = searchText(state.productQuery.trim());
  const items = state.data.products.filter(p =>
    (state.productStatus === "all" || Boolean(p.active) === (state.productStatus === "active")) &&
    (!state.category || p.category === state.category) &&
    searchText(p.name + " " + p.sku).includes(query)).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  if (!items.length) return state.data.products.length
    ? empty("Aucun produit ne correspond", "Modifiez la recherche ou les filtres.")
    : empty("Votre catalogue est vide", "Ajoutez votre premier savon ou produit cosmétique.", button("Ajouter un produit", "new-product", {style: "primary", icon: "plus"}));
  const margin = p => p.average ? amountHtml(p.price - p.average / 100) + (p.price ? '<small>' + Math.round((1 - p.average / 100 / p.price) * 100) + ' %</small>' : '') : '<span class="quiet">Coût inconnu</span>';
  return '<div class="catalog-head" aria-hidden="true"><span>Produit</span><span>Catégorie</span><span>Prix de vente</span><span>Prix de gros</span><span>Marge</span><span>En stock</span></div>' +
    '<ul class="catalog">' + items.map(p => '<li><button type="button" class="catalog-card" data-action="product-history" data-id="' + p.id + '">' +
    productVisual(p) + '<span class="catalog-text"><strong>' + esc(p.name) + '</strong><small>' + esc(p.sku) + '</small></span><span class="catalog-category">' + esc(p.category) + '</span>' +
    '<span class="catalog-price">' + amountHtml(p.price) + '</span><span class="catalog-wholesale">' + (p.wholesale ? '<i>Gros </i>' + amountHtml(p.wholesale) : '<span class="quiet">—</span>') + '</span>' +
    '<span class="catalog-margin">' + margin(p) + '</span><span class="catalog-stock">' + (p.active ? '<span><b>' + number.format(p.stock) + '</b><i>' + (p.pack ? ' possibles' : ' en stock') + '</i></span>' : '') + productStatus(p, true) + '</span></button></li>').join("") + '</ul>';
}

function renderProducts() {
  const categories = [...new Set([...state.data.categories, ...state.data.products.map(p => p.category)])]
    .filter(c => c === state.category || state.data.products.some(p => p.category === c));
  const active = activeProducts();
  return heading("Produits", {note: active.length + (active.length > 1 ? " produits" : " produit"),
      side: active.some(p => p.stock) ? button("Partager le catalogue", "share-catalog", {icon: "share", style: "subtle"}) : "",
      primary: button("Ajouter un produit", "new-product", {style: "primary", icon: "plus", short: "Ajouter"})}) +
    '<div class="filters">' + searchBox("product-search", state.productQuery, "Nom ou référence") +
    pick("category-filter", [["", "Catégories"], ...categories.map(c => [c, c])], state.category, 'id="category-filter" aria-label="Catégorie"') +
    pick("product-status", [["active", "Actifs"], ["archived", "Archivés"], ["all", "Tous"]], state.productStatus, 'id="product-status" aria-label="Statut"') +
    '</div><div id="product-results" class="list-panel">' + productRows() + '</div>';
}

function renderReplenishment(items) {
  const shortages = items.filter(p => p.stock === 0).length;
  const total = items.reduce((units, p) => units + p.quantity, 0);
  if (!items.length) return heading("À commander") + '<div class="list-panel">' + empty("Aucun produit à commander",
    activeProducts().length ? "Tous les produits sont au-dessus de leur seuil d’alerte." : "Ajoutez vos premiers produits au catalogue.", link("Voir les produits", "#products", "secondary", "")) + '</div>';
  return heading("À commander", {note: "Cochez pour préparer l’achat.", side: link("Exporter la liste", "/api/replenishment/export", "subtle", "download")}) +
    figures([stat("Produits à suivre", number.format(items.length), "Au seuil ou en rupture"),
      stat("Ruptures", number.format(shortages), "Plus aucun stock", {tone: shortages ? "bad" : ""}), stat("Unités suggérées", number.format(total), "Pour atteindre deux fois le seuil")]) +
    '<form class="list-panel replenishment-form" id="replenishment-form">' +
    '<div class="replenishment-toolbar"><label class="stock-choice"><input type="checkbox" id="select-stock-all">Tout sélectionner</label>' +
    '<span id="stock-choice-count" role="status">0 produit sélectionné</span></div>' +
    (phone.matches ? '<ul class="rows">' + items.map(p => '<li><label class="row pick-row"><input class="stock-check" type="checkbox" name="stock-choice" value="' + p.id + '" aria-label="' + esc("Sélectionner " + p.name) + '">' + productVisual(p) +
      '<span class="row-main"><strong>' + esc(p.name) + '</strong><small>' + (p.stock ? number.format(p.stock) + " en stock, " + autonomy(p) : "Rupture de stock") + '</small></span><span class="row-end"><b>' + number.format(p.quantity) + '</b><small>à commander</small></span></label></li>').join("") + '</ul>' :
    table(["Produit", "Stock", "Seuil", "Autonomie estimée", "État", "À commander"], items, p =>
      td('<label class="pick-product"><input class="stock-check" type="checkbox" name="stock-choice" value="' + p.id +
        '" aria-label="Sélectionner ' + esc(p.name + ', ' + p.sku) + '">' + productName(p) + '</label>') +
      td(number.format(p.stock), "numeric") + td(number.format(p.threshold), "numeric") + td(autonomy(p), "numeric") +
      td(p.stock ? badge("Stock bas", "warn") : badge("Rupture", "bad")) +
      td('<strong class="suggested-quantity">' + number.format(p.quantity) + '</strong>', "numeric"), "Aucun produit.")) +
    '<div class="form-error" role="alert" hidden></div><div class="replenishment-footer">' +
    '<p class="inline-help">Vous pourrez modifier les quantités et les coûts avant d’enregistrer.</p>' +
    '<button type="submit" class="btn primary" disabled>Préparer l’achat</button></div></form>';
}

// Jours de stock restants au rythme des ventes des 30 derniers jours
function autonomy(p) {
  const {days} = state.data.forecast[p.id];
  return days === null ? '<span class="muted">Pas de vente récente</span>' : !p.stock ? '<span class="muted">0 jour</span>' : number.format(days) + (days > 1 ? " jours" : " jour");
}

function updateReplenishmentSelection(control) {
  const form = control.form;
  const all = form.querySelector("#select-stock-all");
  const choices = [...form.querySelectorAll('[name="stock-choice"]')];
  if (control === all) for (const choice of choices) choice.checked = all.checked;
  const count = choices.filter(choice => choice.checked).length;
  all.checked = count === choices.length;
  all.indeterminate = count > 0 && !all.checked;
  form.querySelector("#stock-choice-count").textContent = number.format(count) +
    (count <= 1 ? " produit sélectionné" : " produits sélectionnés");
  form.querySelector('[type="submit"]').disabled = count === 0;
  formError(form, count > 100 ? "Sélectionnez au maximum 100 produits par achat." : "");
}

async function showProductHistory(id) {
  showDialog("Fiche produit", '<p class="initial" data-product-load role="status">Chargement de la fiche…</p>', true);
  const marker = dialog.querySelector("[data-product-load]");
  const current = () => dialog.open && dialog.contains(marker);
  try {
    const history = await api("/api/products/" + id + "/history");
    if (current()) renderProductHistory(history);
  } catch (error) {
    if (current()) showDialog("Fiche produit", empty("La fiche n’a pas pu être chargée", error.message, button("Réessayer", "product-history", {id})), true);
  }
}

const partsText = parts => parts.map(c => c.quantity + " × " + (state.data.products.find(p => p.id === c.product_id)?.name || "Produit")).join(", ");

function renderProductHistory({product, sales, movements}) {
  const cost = product.average / 100, gain = product.price - cost, {days} = state.data.forecast[product.id] || {}, lots = product.lots || [];
  const dated = lots.reduce((sum, lot) => sum + lot.quantity, 0), today = state.data.today;
  const content = product.pack ? '<section>' + titlebar("Contenu du pack") + rows(product.components.map(c => {
      const part = state.data.products.find(p => p.id === c.product_id);
      return row({lead: productVisual(part), title: c.quantity + " × " + part.name, sub: number.format(part.stock) + " en stock", value: amountHtml(part.price * c.quantity), action: "product-history", id: part.id});
    })) + '</section>' :
    '<div class="sheet-columns"><section>' + titlebar("Derniers mouvements", "", button("Tout voir", "product-movements", {id: product.id, style: "subtle", small: true})) +
      (movements.length ? rows(movements.map(m => row({title: channels[m.kind], sub: pretty(m.day), value: change(m.delta), note: '<small>reste ' + number.format(m.balance) + '</small>', action: "detail", id: m.operation_id}))) :
        '<p class="quiet">Aucun mouvement pour ce produit.</p>') + '</section><section>' +
      titlebar("Dates de péremption", "", product.stock ? button(lots.length ? "Modifier" : "Ajouter", "edit-lots", {id: product.id, style: "subtle", small: true}) : "") +
      (lots.length ? rows(lots.map(lot => row({title: pretty(lot.expiry), sub: number.format(lot.quantity) + (lot.quantity > 1 ? " unités" : " unité"), note: expiryBadge(lot, today)}))) +
          (product.stock > dated ? '<p class="quiet">' + number.format(product.stock - dated) + (product.stock - dated > 1 ? " unités sans date" : " unité sans date") + '</p>' : "") :
        '<p class="quiet">Aucune date enregistrée. Vous pouvez l’indiquer lors d’un achat.</p>') + '</section></div>';
  showDialog("Fiche produit", '<div class="product-hero">' + productVisual(product) + '<div><h3>' + esc(product.name) + '</h3><p>' + esc(product.category + ", réf. " + product.sku) + '</p>' +
    productStatus(product) + '</div></div>' +
    figures([stat("Prix de vente", fcfa(product.price), cost ? "Marge " + fcfa(gain) + (product.price ? ", soit " + Math.round(gain / product.price * 100) + "\u00a0%" : "") : "Coût d’achat à renseigner", {tone: "lead"}),
      ...(product.wholesale ? [stat("Prix de gros", fcfa(product.wholesale), cost ? "Marge " + fcfa(product.wholesale - cost) : "")] : []),
      stat(product.pack ? "Packs possibles" : "En stock", number.format(product.stock), product.pack ? "Selon le stock des produits" : days == null || !product.stock ? "Seuil d’alerte : " + number.format(product.threshold) : "Environ " + number.format(days) + " jours de vente"),
      stat("Vendus en 30 jours", number.format(sales.units), sales.last_day ? "Dernière vente le " + shortDate.format(new Date(sales.last_day)) : "Aucune vente récente")]) +
    '<div class="actions sheet-actions">' + (product.active && product.stock ? button("Vendre", "sell-product", {id: product.id, style: "light", icon: "cart"}) : "") +
    button("Modifier", "edit-product", {id: product.id, icon: "edit"}) + (product.active && !product.pack ? button("Compter le stock", "count-stock", {id: product.id, icon: "stack", short: "Compter"}) : "") +
    button(product.active ? "Archiver" : "Réactiver", "toggle-product", {id: product.id, style: "subtle"}) + '</div>' + content, true);
}

function expiryBadge(lot, today = state.data.today) {
  const days = Math.round((Date.parse(lot.expiry) - Date.parse(today)) / 86400000);
  return days < 0 ? badge("Périmé", "bad") : days === 0 ? badge("Dernier jour", "bad") : days <= 60 ? badge("Dans " + number.format(days) + (days > 1 ? " jours" : " jour"), "warn") : badge("Bon", "good");
}

// Liste des lots périmés ou bientôt périmés, avec retrait du stock en un geste
function expiringList() {
  showDialog("Dates de péremption", state.data.expiring.length ? '<ul class="due-list">' + state.data.expiring.map((lot, i) => {
    const product = state.data.products.find(p => p.id === lot.id);
    return '<li>' + productVisual(product) + '<div><strong>' + esc(lot.name) + '</strong><small>' + esc(number.format(lot.quantity) + (lot.quantity > 1 ? " unités, " : " unité, ") + (lot.expired ? "périmé le " : "à vendre avant le ") + pretty(lot.expiry)) + '</small></div><div class="due-end">' + expiryBadge(lot) + '</div>' +
      '<div class="actions">' + (lot.expired ? button("Retirer du stock", "discard-lot", {id: i, small: true, style: "danger"}) : "") + button("Voir la fiche", "product-history", {id: lot.id, small: true}) + '</div></li>';
  }).join("") + '</ul>' : empty("Aucun produit bientôt périmé", "L’alerte s’affiche 60 jours avant la date indiquée."));
}

function discardLot(index) {
  const lot = state.data.expiring[index], request_key = requestKey();
  dialogForm({title: "Retirer du stock", label: "Retirer " + number.format(lot.quantity) + (lot.quantity > 1 ? " unités" : " unité"), danger: true, message: "Produit périmé retiré du stock.",
    fields: '<p class="field full">' + esc("« " + lot.name + " », périmé le " + pretty(lot.expiry) + ". Le retrait apparaîtra dans les mouvements de stock.") + '</p>',
    submit: () => api("/api/operations/adjust", {request_key, note: "Périmé le " + pretty(lot.expiry), lines: [{product_id: lot.id, quantity: -lot.quantity}]})});
}

function editLots(id) {
  const product = state.data.products.find(p => p.id === id);
  const line = (lot = {}) => '<div class="lot-line">' + field("Date", input("expiry", lot.expiry || "", 'type="date" required')) +
    field("Quantité", input("quantity", lot.quantity || "", 'type="number" min="1" max="' + product.stock + '" step="1" inputmode="numeric" required')) +
    '<button type="button" class="icon-button" data-remove-lot aria-label="Retirer cette date">' + icon("close") + '</button></div>';
  const form = dialogForm({title: "Dates de péremption", label: "Enregistrer les dates", message: "Dates enregistrées.",
    fields: '<p class="field full">' + esc(product.name + " : " + number.format(product.stock) + " en stock. Les unités vendues sont retirées de la date la plus proche.") + '</p><div class="full lot-lines">' +
      (product.lots?.length ? product.lots : [{}]).map(line).join("") + '</div><div class="full">' + '<button type="button" class="btn secondary small" data-add-lot>' + icon("plus") + 'Ajouter une date</button></div>',
    submit: () => api("/api/products/" + id + "/lots", {lots: [...form.querySelectorAll(".lot-line")].map(row => ({expiry: row.querySelector('[type="date"]').value, quantity: Number(row.querySelector('[type="number"]').value)}))})});
  form.addEventListener("click", event => {
    if (event.target.closest("[data-add-lot]")) form.querySelector(".lot-lines").insertAdjacentHTML("beforeend", line());
    else if (event.target.closest("[data-remove-lot]")) event.target.closest(".lot-line").remove();
    else return;
    form.dataset.dirty = "true";
  });
}

const change = value => '<b class="change ' + (value > 0 ? "in" : "out") + '">' + (value > 0 ? "+" : "−") + number.format(Math.abs(value)) + '</b>';

function openProductMovements(id) {
  selectedView.stock = "movements";
  state.stockFilter = String(id);
  dialog.close();
  if (state.page === "stock") {
    render().then(() => document.getElementById("stock-filter")?.focus());
  } else {
    location.hash = "stock";
  }
}

function stockOverview() {
  const {units, cost, retail, zeroCost} = stockTotals(state.data.products), lots = state.data.expiring, expired = lots.filter(lot => lot.expired).length;
  return (lots.length ? notice(expired ? "bad" : "warn", "calendar", (expired ? expired + (expired > 1 ? " lots périmés" : " lot périmé") : "") + (expired && lots.length > expired ? ", " : "") +
      (lots.length > expired ? lots.length - expired + (lots.length - expired > 1 ? " lots bientôt périmés" : " lot bientôt périmé") : ""), button("Voir les lots", "expiring-list", {small: true})) : "") +
    (zeroCost ? notice("warn", "alert", number.format(zeroCost) + (zeroCost === 1 ? " produit en stock n’a pas de coût d’achat." : " produits en stock n’ont pas de coût d’achat.") + " La marge affichée est donc trop élevée.") : "") +
    figures([stat("Articles en stock", number.format(units), "", {tone: "lead"}), stat("Valeur d’achat", stockCost(cost), "Au coût moyen"),
      stat("Valeur de vente", fcfa(retail), "Au tarif actuel")]);
}

function inventoryRows() {
  const query = searchText(state.inventoryQuery.trim());
  const order = {empty: 0, low: 1, available: 2};
  const items = stockedProducts().filter(p => (!state.inventoryLevel || stockLevel(p) === state.inventoryLevel) &&
    searchText(p.name + " " + p.sku).includes(query)).sort((a, b) => order[stockLevel(a)] - order[stockLevel(b)] || a.name.localeCompare(b.name, "fr"));
  const filtered = Boolean(query || state.inventoryLevel);
  const totals = filtered && items.length ? stockTotals(items) : null;
  const value = p => quietUnit(esc(stockCost(BigInt(p.average) * BigInt(p.stock))));
  return (totals ? '<p class="list-note">' + number.format(items.length) + (items.length > 1 ? " produits, " : " produit, ") +
    number.format(totals.units) + (totals.units > 1 ? " unités, " : " unité, ") + esc(stockCost(totals.cost)) + ' au coût d’achat</p>' : '') +
    (phone.matches && items.length ? rows(items.map(p => row({lead: productVisual(p), title: p.name, sub: p.stock ? stockCost(BigInt(p.average) * BigInt(p.stock)) : "Seuil d’alerte : " + number.format(p.threshold),
      value: number.format(p.stock), note: productStatus(p, true) || '<small>' + autonomy(p) + '</small>', action: "product-history", id: p.id}))) : table(["Produit", "En stock", "Seuil", "Autonomie estimée", "Valeur au coût", "État", "Actions"], items, p =>
      td('<span class="row-product">' + productVisual(p) + '<span>' + opener(p.name, "product-history", p.id) + '<span class="item-sub">' + esc(p.sku) + '</span></span></span>') +
      td('<strong class="inventory-qty">' + number.format(p.stock) + '</strong>', "numeric") +
      td(number.format(p.threshold), "numeric") + td(autonomy(p), "numeric") + td(value(p), "numeric") +
      td(productStatus(p, true)) + td(button("Compter", "count-stock", {id: p.id, small: true, style: "subtle"})),
      filtered ? "Aucun produit ne correspond" : "Aucun produit actif",
      filtered ? "Modifiez la recherche ou choisissez « Tous les états »." : "Ajoutez un produit pour commencer.", {open: p => ["product-history", p.id]}));
}

const purchaseStatus = item => item.canceled_at ? badge("Annulé", "bad") : item.balance ? badge("À payer " + fcfa(item.balance), "warn") : '<span class="settled">Payé</span>';

function renderStock(movements, report) {
  const products = new Map(state.data.products.map(p => [p.id, p]));
  return heading("Achats et stock", {primary: button("Enregistrer un achat", "new-purchase", {style: "primary", icon: "plus", short: "Achat"})}) + viewPicker("stock") +
    '<div data-panel="inventory">' + stockOverview() + '<div class="filters">' + searchBox("inventory-query", state.inventoryQuery, "Nom ou référence") +
      pick("inventory-level", [["", "Tous les états"], ["empty", "Rupture"], ["low", "Stock bas"], ["available", "Disponible"]], state.inventoryLevel, 'id="inventory-level" aria-label="État du stock"') +
      button("Ajuster le stock", "new-adjust", {short: "Ajuster"}) + '</div><div id="inventory-results" class="list-panel">' + inventoryRows() + '</div></div>' +
    '<div data-panel="purchases">' + periodPicker("stock") + '<div class="list-panel">' + paged("purchases", report.purchases, shown => phone.matches && shown.length ? rowsByDay(shown, item => row({lead: leadIcon("stack"),
        title: item.contact_name || "Sans fournisseur", sub: item.number + (item.method ? ", " + item.method : ""), value: amountHtml(item.total), note: purchaseStatus(item), action: "detail", id: item.id})) :
      table(["Référence", "Date", "Fournisseur", "Paiement", "Montant", "Statut"], shown, item => td(opener(item.number, "detail", item.id)) + td(esc(pretty(item.day))) +
        td(esc(item.contact_name || "Sans fournisseur"), "wrap-cell") + td(esc(item.method || "—")) + td("<strong>" + amountHtml(item.total) + "</strong>", "numeric") + td(purchaseStatus(item)),
        "Aucun achat sur cette période", "Choisissez une autre période ou enregistrez un achat.", {open: item => ["detail", item.id]})) + '</div></div>' +
    '<div data-panel="movements"><div class="filters">' + pick("stock-filter", [["", "Tous les produits"], ...state.data.products.filter(p => !p.pack).map(p => [p.id, p.name])], state.stockFilter, 'id="stock-filter" aria-label="Produit"') +
      '</div><div class="list-panel">' + paged("movements", movements, shown => phone.matches && shown.length ? rowsByDay(shown, m => row({lead: productVisual(products.get(m.product_id)), title: m.name,
        sub: channels[m.kind], value: change(m.delta), note: '<small>reste ' + number.format(m.balance) + '</small>', action: "detail", id: m.operation_id})) :
      table(["Produit", "Date", "Mouvement", "Quantité", "Stock après"], shown, m => td(opener(m.name, "detail", m.operation_id), "wrap-cell") + td(esc(pretty(m.day))) + td(esc(channels[m.kind])) +
        td(change(m.delta), "numeric") + td(number.format(m.balance), "numeric"), "Aucun mouvement de stock", "", {open: m => ["detail", m.operation_id]})) + '</div></div>';
}

function renderContacts() {
  const kind = state.contactKind, client = kind === "client", count = key => state.data.contacts.filter(c => c.kind === key).length;
  return heading("Contacts", {primary: button(client ? "Ajouter un client" : "Ajouter un fournisseur", "new-contact", {style: "primary", icon: "plus", short: "Ajouter"})}) +
    '<div class="view-picker" role="group" aria-label="Type de contact">' + [["client", "Clients"], ["supplier", "Fournisseurs"]].map(([key, label]) =>
      '<button type="button" data-kind="' + key + '" aria-pressed="' + (key === kind) + '">' + label + ' <small>' + number.format(count(key)) + '</small></button>').join("") + '</div>' +
    '<div class="filters">' + searchBox("contact-search", state.contactQuery, "Nom ou téléphone") +
    (client ? pick("contact-filter", [["all", "Tous les clients"], ["open", "Reste à payer"], ["loyal", "Fidèles"], ["dormant", "À relancer"]],
      state.contactFilter, 'id="contact-filter" aria-label="Afficher" title="Fidèles : 5 achats et plus. À relancer : 45 jours sans achat."') + button("Offre WhatsApp", "whatsapp-offer", {icon: "chat", short: "Offre"}) : "") +
    '</div><div id="contact-results" class="list-panel">' + contactRows() + '</div>';
}

function contactRows() {
  const kind = state.contactKind, client = kind === "client", filter = state.contactFilter, stats = state.data.clients;
  const query = searchText(state.contactQuery).trim();
  const digits = /^[+\d\s().-]+$/.test(query) ? query.replace(/\D/g, "") : "";
  const items = state.data.contacts.filter(c => c.kind === kind &&
    (!client || filter === "all" || (filter === "open" ? state.data.balances[c.id] > 0 : stats[c.id]?.segment === filter)) &&
    (!query || searchText(c.name).includes(query) || (digits && (c.phone || "").replace(/\D/g, "").includes(digits))));
  if (!items.length) return query || filter !== "all" ? empty(client ? "Aucun client ne correspond" : "Aucun fournisseur ne correspond", "Modifiez la recherche ou le filtre.") :
    empty(client ? "Aucun client pour le moment" : "Aucun fournisseur pour le moment", "Ajoutez un premier contact pour suivre ses achats.", button(client ? "Ajouter un client" : "Ajouter un fournisseur", "new-contact", {style: "primary", icon: "plus"}));
  return '<div class="people-head ' + kind + '" aria-hidden="true"><span>Nom</span><span>Téléphone</span>' + (client ? '<span>Dernier achat</span><span>Achats</span><span>Total</span>' : '<span>À payer</span>') + '</div><ul class="people ' + kind + '">' + items.map(c => {
    const row = stats[c.id], due = state.data.balances[c.id] || 0;
    const tags = (client && due ? badge("Doit " + fcfa(due), "warn") : "") + (c.wholesale ? badge("Gros") : "") + (row?.segment === "loyal" ? badge("Fidèle", "good") : row?.segment === "dormant" ? badge("À relancer") : "");
    return '<li><button type="button" data-action="' + (client ? "client-account" : "supplier-account") + '" data-id="' + c.id + '">' + avatar(c.name) +
      '<span class="person-name"><strong>' + esc(c.name) + '</strong>' + (c.note ? '<small>' + esc(c.note) + '</small>' : '') + '</span><span class="person-phone">' + esc(c.phone ? phoneDisplay(c.phone) : "Téléphone à renseigner") + '</span>' +
      (tags ? '<span class="person-tags">' + tags + '</span>' : '') +
      (client ? '<span class="person-last">' + (row ? esc(pretty(row.last)) : '<span class="quiet">Aucun achat</span>') + '</span><span class="person-count">' + (row ? number.format(row.count) + '<i>' + (row.count > 1 ? " achats" : " achat") + '</i>' : "") +
        '</span><b class="person-total">' + (row ? amountHtml(row.total) : "") + '</b>' : '<b class="person-total">' + (due ? badge(fcfa(due), "warn") : '<span class="settled">Rien à payer</span>') + '</b>') + '</button></li>';
  }).join("") + '</ul>';
}

function renderExpenses(report) {
  indexExpenses(report);
  const totals = day => fcfa(report.expenses.filter(e => e.day === day && !e.canceled_at).reduce((sum, e) => sum + e.amount, 0));
  return heading("Dépenses", {primary: button("Ajouter une dépense", "new-expense", {style: "primary", icon: "plus", short: "Ajouter"})}) + periodPicker("expenses") +
    figures([stat("Total de la période", fcfa(report.expenses_total), "Hors achats de produits", {tone: "lead"}),
      ...report.expense_categories.slice(0, 4).map(([category, amount]) => stat(category, fcfa(amount), Math.round(amount / report.expenses_total * 100) + " % des dépenses"))]) +
    '<div class="list-panel">' + paged("expenses", report.expenses, shown => phone.matches && shown.length ? rowsByDay(shown, expenseRow, totals) :
      table(["Catégorie", "Date", "Libellé", "Paiement", "Montant"], shown, item => td(opener(item.category, "expense", item.id)) + td(esc(pretty(item.day))) + td(esc(item.note), "wrap-cell") +
        td(esc(item.method || "—")) + td((item.canceled_at ? badge("Annulée", "bad") + " " : "") + "<strong>" + amountHtml(item.amount) + "</strong>", "numeric"),
        "Aucune dépense sur cette période", "Transport, emballage, loyer : notez-les pour connaître votre vrai résultat.", {open: item => ["expense", item.id]})) + '</div>';
}

const expenseRow = item => row({lead: leadIcon("wallet"), title: item.category, sub: item.note, value: amountHtml(item.amount), note: item.canceled_at ? badge("Annulée", "bad") : "", action: "expense", id: item.id});

let expenseIndex = new Map();
function indexExpenses(report) { expenseIndex = new Map(report.expenses.map(e => [e.id, e])); }

function showExpense(id) {
  const item = expenseIndex.get(id);
  const line = (label, value) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>';
  showDialog("Dépense", '<p class="big">' + amountHtml(item.amount) + '</p><dl class="ledger wide">' + line("Catégorie", item.category) + line("Date", pretty(item.day)) + line("Payé depuis", item.method || "Non précisé") +
    line("Statut", item.canceled_at ? "Annulée" : "Validée") + '</dl><p class="expense-note">' + esc(item.note) + '</p>' +
    (item.canceled_at ? "" : '<div class="actions dialog-actions">' + button("Annuler la dépense", "cancel-expense", {id, style: "danger"}) + '</div>'));
}

function financeJournal(report) {
  const {kind, status} = state.finance;
  const entries = report.journal.filter(entry => (!kind || entry.kind === kind) && (!status || entry.status === status));
  const symbols = {sale: "cart", purchase: "stack", expense: "wallet", withdrawal: "arrow", settlement: "check", payout: "stack", refund: "swap"};
  const target = entry => entry.kind === "withdrawal" ? null : [entry.kind === "expense" ? "expense" : "detail", entry.id];
  const flow = entry => '<span class="change ' + (entry.flow > 0 ? "in" : "out") + '">' + (entry.flow > 0 ? "+" : "") + amountHtml(entry.flow) + '</span>';
  return paged("journal", entries, shown => phone.matches && shown.length ? rowsByDay(shown, entry => row({lead: leadIcon(symbols[entry.kind]), title: journalTypes[entry.kind] + (entry.party ? ", " + entry.party : ""),
    sub: entry.number + (entry.method ? ", " + entry.method : ""), value: flow(entry),
    note: entry.status === "canceled" ? badge("Annulée", "bad") : entry.flow !== entry.amount && entry.kind === "sale" ? '<small>sur ' + amountHtml(entry.amount) + '</small>' : "",
    action: target(entry)?.[0] || "", id: entry.id})) : table(["Opération", "Date", "Contact ou catégorie", "Montant", "Entrée ou sortie"], shown, entry => {
    const title = journalTypes[entry.kind] + " " + entry.number;
    return td((target(entry) ? opener(title, ...target(entry)) : '<strong>' + esc(title) + '</strong>') +
      (entry.note ? '<span class="item-sub">' + esc(entry.note) + '</span>' : ''), "wrap-cell") + td(esc(pretty(entry.day))) +
      td(esc(entry.party || entry.method || "—") + (entry.party && entry.method ? '<span class="item-sub">' + esc(entry.method) + '</span>' : ''), "wrap-cell") +
      td((entry.status === "canceled" ? badge("Annulée", "bad") + " " : "") + amountHtml(entry.amount), "numeric") + td('<strong>' + flow(entry) + '</strong>', "numeric");
  }, "Aucune opération pour ces filtres", "Modifiez la période, le type ou le statut pour élargir la recherche.", {open: entry => target(entry) || []}));
}

function financeExportUrl() {
  const {kind, status} = state.finance;
  return "/api/export?" + queryPeriod({...currentPeriod("reports"), kind, status});
}

function renderReports(report, detail) {
  const period = currentPeriod("reports"), before = detail.previous;
  indexExpenses(report);
  const {kind, status} = state.finance;
  const income = Object.entries(report.channels).filter(([, amount]) => amount !== 0);
  const incomeTotal = income.reduce((sum, [, amount]) => sum + Math.max(0, amount), 0);
  const minus = value => (value ? "− " : "") + fcfa(value);
  const line = (label, value, cls = "") => '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + label + '</dt><dd>' + quietUnit(esc(value)) + '</dd></div>';
  const best = Math.max(...detail.weekdays), products = new Map(state.data.products.map(p => [p.id, p]));
  return heading("Finances", {primary: button("Imprimer le bilan", "print-report", {icon: "print", short: "Imprimer"})}) + '<p class="print-only">' + esc("Du " + firstOf(pretty(period.start)) + " au " + firstOf(pretty(period.end))) + '</p>' +
    viewPicker("reports") + periodPicker("reports") +
    '<div data-panel="summary">' + figures([stat("Ventes", fcfa(report.revenue), "", {tone: "lead", delta: delta(report.revenue, before.revenue)}),
      stat("Marge brute", fcfa(report.gross_margin), "", {delta: delta(report.gross_margin, before.margin)}),
      stat("Dépenses", fcfa(report.expenses_total), "", {delta: delta(report.expenses_total, before.expenses, false)}),
      stat("Résultat estimé", fcfa(report.result), "", {tone: report.result < 0 ? "bad" : "", delta: delta(report.result, before.result)})]) +
    (before.revenue || before.expenses ? '<p class="figures-note">Comparé à la période précédente, ' + esc(rangeText(before).replace("Du", "du")) + '</p>' : '') +
    '<section class="panel">' + titlebar("Ventes sur la période", report.sale_count + (report.sale_count > 1 ? " tickets" : " ticket") + (report.sale_count ? ", panier moyen de " + fcfa(report.revenue / report.sale_count) : "")) +
      columns(bucket(report.series), "Ventes en FCFA") + '</section>' +
    '<div class="split"><section class="panel">' + titlebar("Du chiffre d’affaires au résultat") + '<dl class="ledger wide">' +
      line("Ventes avant remise", fcfa(report.gross_sales)) + line("Remises accordées", minus(report.discounts)) + line("Coût des produits vendus", minus(report.cost_of_sales)) +
      line("Marge brute", fcfa(report.gross_margin), "sum") + line("Dépenses", minus(report.expenses_total)) + line("Résultat estimé", fcfa(report.result), "sum total") + '</dl></section>' +
    '<section class="panel">' + titlebar("Argent encaissé et dépensé") + '<ul class="shares">' + (income.map(([method, amount]) => '<li><span>' + esc(method) + '</span><b>' + amountHtml(amount) + '</b>' + share(amount, incomeTotal) + '</li>').join("") ||
      '<li class="quiet">Aucun encaissement sur cette période.</li>') + '</ul><dl class="ledger wide">' + line("Total encaissé", fcfa(report.collected), "sum") + line("Achats payés", minus(report.purchases_paid)) +
      line("Dépenses", minus(report.expenses_total)) + line("Retraits", minus(report.withdrawals_total)) + line("Mouvement net", fcfa(report.net_flow), "sum total") + '</dl>' +
      (state.data.owed.length ? '<p class="quiet">' + button("Dettes fournisseurs : " + fcfa(state.data.owed.reduce((sum, o) => sum + o.balance, 0)), "owed-list", {style: "text"}) + '</p>' : '') + '</section></div></div>' +
    '<div data-panel="analysis"><section class="panel flush">' + titlebar("Rentabilité par produit", "Marge après remises, du produit le plus rentable au moins rentable") +
      paged("profit", detail.products, shown => phone.matches && shown.length ? rows(shown.map(p => row({lead: productVisual(products.get(p.id)), title: p.name, sub: number.format(p.units) + (p.units > 1 ? " vendus" : " vendu") + ", " + fcfa(p.revenue),
          value: amountHtml(p.margin), note: p.rate === null ? "" : '<small>marge ' + p.rate + ' %</small>', action: "product-history", id: p.id}))) :
        table(["Produit", "Vendus", "Ventes", "Marge", "Taux"], shown, p => td('<span class="row-product">' + productVisual(products.get(p.id)) + opener(p.name, "product-history", p.id) + '</span>', "wrap-cell") + td(number.format(p.units), "numeric") +
          td(amountHtml(p.revenue), "numeric") + td('<strong>' + amountHtml(p.margin) + '</strong>', "numeric") + td(p.rate === null ? "—" : p.rate + " %", "numeric"), "Aucune vente sur la période", "", {open: p => ["product-history", p.id]})) + '</section>' +
    '<div class="split"><section class="panel">' + titlebar("Ventes par jour de la semaine") + '<ul class="shares">' + ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"].map((name, i) =>
      '<li><span>' + name + '</span><b>' + amountHtml(detail.weekdays[i]) + '</b><span class="track' + (best && detail.weekdays[i] === best ? " best" : "") + '"><i data-w="' + (best ? detail.weekdays[i] / best * 100 : 0).toFixed(1) + '"></i></span></li>').join("") + '</ul></section>' +
    '<section class="panel">' + titlebar("Meilleurs clients") + (detail.clients.length ? '<ol class="ranking">' + detail.clients.map(c => '<li><button type="button" data-action="client-account" data-id="' + c.id + '">' + avatar(c.name) +
      '<span><strong>' + esc(c.name) + '</strong><small>' + number.format(c.count) + (c.count > 1 ? " achats" : " achat") + '</small></span><b>' + amountHtml(c.total) + '</b></button></li>').join("") + '</ol>' :
      '<p class="quiet">Aucune vente liée à un client.</p>') + (detail.walkin ? '<p class="quiet">Clients de passage : ' + amountHtml(detail.walkin) + '</p>' : '') + '</section></div>' +
    '<section class="panel">' + titlebar("Dépenses par catégorie") + '<ul class="shares">' + (report.expense_categories.map(([category, amount]) => '<li><span>' + esc(category) + '</span><b>' + amountHtml(amount) + '</b>' + share(amount, report.expenses_total) + '</li>').join("") ||
      '<li class="quiet">Aucune dépense sur cette période.</li>') + '</ul></section></div>' +
    '<div data-panel="journal"><div class="filters">' + pick("finance-kind", [["", "Types"], ...Object.entries(journalTypes)], kind, 'id="finance-kind" aria-label="Type d’opération"') +
    pick("finance-status", [["", "Statuts"], ["valid", "Validées"], ["canceled", "Annulées"]], status, 'id="finance-status" aria-label="Statut"') +
    link("Exporter", financeExportUrl(), "secondary", "download").replace('<button', '<button id="finance-export"') + '</div>' +
    '<div id="finance-journal" class="list-panel" aria-live="polite">' + financeJournal(report) + '</div></div>';
}

function financeRange(preset) {
  const month = initialPeriod();
  if (preset === "today") return {start: month.end, end: month.end};
  if (preset === "week") return {start: dayOffset(month.end, -6), end: month.end};
  if (preset === "year") return {start: month.end.slice(0, 4) + "-01-01", end: month.end};
  if (preset === "previous") {
    const last = dayOffset(month.start, -1);
    return {start: last.slice(0, 8) + "01", end: last};
  }
  return month;
}

function renderSettings() {
  const values = state.data.settings, {backup} = state.data;
  const theme = document.documentElement.dataset.choice || "system";
  return heading("Paramètres") + '<div class="settings">' +
    setting("Votre boutique", "Ces informations figurent sur vos tickets.", '<div class="identity"><form class="form-grid" id="settings-form">' + field("Nom de la boutique", input("shop", values.shop, 'required maxlength="100"'), true) +
      field("Téléphone", input("phone", values.phone, 'type="tel" maxlength="50"')) + field("Adresse", input("address", values.address, 'maxlength="200"')) +
      field("Objectif de ventes par mois (FCFA)", input("goal", values.goal || "", 'type="number" min="0" max="1000000000" step="1" inputmode="numeric" placeholder="Ex. 500000"'), true) +
      '<div class="form-error" role="alert" hidden></div><div class="form-footer"><button type="submit" class="btn primary">Enregistrer</button></div></form>' +
      '<figure class="ticket-preview"><figcaption>Aperçu du ticket</figcaption>' +
      '<div class="paper"><strong id="preview-shop">' + esc(values.shop) + '</strong><span id="preview-details">' +
      esc([values.address, values.phone].filter(Boolean).join(", ")) + '</span><hr><span>2 × Savon karité pur</span><b>3 000 FCFA</b></div></figure></div>') +
    setting("Sauvegarde", "Vos données sont uniquement sur cet appareil. Gardez une copie ailleurs chaque semaine.",
      notice(backup.last && (backup.days < 7 || !backup.pending) ? "good" : "warn", backup.last ? "shield" : "alert", (backup.last ? "Dernière copie le " + pretty(backup.last) : "Aucune copie enregistrée") +
        (backup.pending ? ", " + number.format(backup.pending) + (backup.pending > 1 ? " opérations" : " opération") + (backup.last ? " depuis" : " à protéger") : ", tout est sauvegardé")) +
      '<div class="actions">' + button("Sauvegarder", "backup", {style: "primary", icon: "shield"}) + button("Protéger le stockage", "protect-storage", {style: "subtle"}) + '</div>', "backup-panel") +
    setting("Restaurer une copie", "Remplace les données de cet appareil. La version actuelle est conservée par sécurité.",
      '<div class="actions">' + button("Restaurer une copie", "restore") + link("Copie avant restauration", "/api/before-restore", "subtle", "download") + '</div>') +
    lockPanel() +
    setting("Apparence", "Le thème automatique suit le réglage de votre appareil.", '<div class="segments" role="group" aria-label="Thème">' + [["system", "Automatique"], ["light", "Clair"], ["dark", "Sombre"]].map(([key, label]) =>
      '<button type="button" data-theme-choice="' + key + '" aria-pressed="' + (key === theme) + '">' + label + '</button>').join("") + '</div>') +
    setting("Application", "Installez-la pour l’ouvrir depuis l’écran d’accueil, même sans Internet. Version " + state.data.version + ".",
      '<div class="actions">' + button("Installer l’application", "install", {icon: "download"}) + '</div>') + '</div>';
}

async function refresh() {
  state.data = await api("/api/bootstrap");
  navigation();
}

// Dessine la rubrique courante. quiet conserve l’affichage pendant le rechargement.
async function render(quiet = false) {
  const view = ++state.view, page = state.page;
  if (!quiet || main.dataset.page !== page) { main.innerHTML = '<div class="initial" role="status">Chargement…</div>'; topAction.replaceChildren(); }
  main.dataset.page = page;
  const pages = {
    dashboard: async () => renderHome(await api("/api/home")),
    sell: renderSell, products: renderProducts, contacts: renderContacts, settings: renderSettings,
    replenish: async () => {
      state.replenishment = await api("/api/replenishment");
      return renderReplenishment(state.replenishment);
    },
    stock: async () => {
      const [report, movements] = await Promise.all([api("/api/report?" + queryPeriod(currentPeriod(page))),
        api("/api/movements?" + new URLSearchParams(state.stockFilter ? {product_id: state.stockFilter} : {}))]);
      return renderStock(movements, report);
    },
    cash: async () => {
      const [report, drawer] = await Promise.all([api("/api/report?" + queryPeriod(currentPeriod(page))),
        api("/api/drawer?" + new URLSearchParams({day: drawerDay || state.data.today}))]);
      currentDrawer = drawer;
      return renderCash(report);
    },
    expenses: async () => renderExpenses(await api("/api/report?" + queryPeriod(currentPeriod(page)))),
    reports: async () => {
      const period = queryPeriod(currentPeriod(page));
      const [report, detail] = await Promise.all([api("/api/report?" + period), api("/api/insights?" + period)]);
      state.finance.report = report;
      return renderReports(report, detail);
    }
  };
  try {
    const html = await pages[page]();
    if (view !== state.view) return;
    main.innerHTML = html;
    // L’action principale de la page prend place dans la barre du haut
    topAction.replaceChildren(...(main.querySelector("[data-top]")?.childNodes || []));
    if (workspaceViews[page]) displayView(page);
  } catch (error) {
    if (view !== state.view) return;
    main.innerHTML = '<div class="list-panel">' + empty("La page n’a pas pu être chargée", error.message, button("Réessayer", "reload")) + '</div>';
  }
}

function setMenu(open, restoreFocus = false) {
  document.getElementById("sidebar").classList.toggle("open", open);
  document.getElementById("nav-shade").hidden = !open;
  menuButton.setAttribute("aria-expanded", String(open));
  if (restoreFocus) menuButton.focus();
}

function navigate(event) {
  const key = location.hash.slice(1);
  if (key === "main") return;
  state.page = Object.hasOwn(sections, key) ? key : "dashboard";
  setMenu(false);
  if (state.data) {
    navigation();
    render();
    if (event) {
      window.scrollTo(0, 0);
      main.focus({preventScroll: true});
    }
  }
}

async function preparePhoto(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 15 * 1024 * 1024)
    throw new Error("Choisissez une photo JPEG, PNG ou WebP de 15 Mo maximum.");
  const source = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Impossible de lire cette photo."));
    reader.readAsDataURL(file);
  });
  const img = new Image();
  img.src = source;
  try { await img.decode(); } catch { throw new Error("Cette image ne peut pas être ouverte."); }
  const scale = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.72);
}

function editProduct(id) {
  const item = state.data.products.find(p => p.id === id) || {};
  const options = state.data.categories.map(c => '<option value="' + esc(c) + '"></option>').join("");
  const parts = state.data.products.filter(p => !p.pack && (p.active || item.components?.some(c => c.product_id === p.id)));
  const partLine = (c = {}) => '<div class="pack-line">' + field("Produit", pick("part", [["", "Choisir"], ...parts.map(p => [p.id, p.name])], c.product_id || "", "required")) +
    field("Quantité", input("part_quantity", c.quantity || 1, 'type="number" min="1" max="1000" step="1" inputmode="numeric" required')) +
    '<button type="button" class="icon-button" data-remove-part aria-label="Retirer ce produit du pack">' + icon("close") + '</button></div>';
  let photo, revision = 0, processing = false, photoError = "";
  const form = dialogForm({title: id ? "Modifier le produit" : "Ajouter un produit",
    fields: (id || !parts.length ? "" : '<div class="segments full" role="group" aria-label="Type de fiche">' + [["simple", "Produit"], ["pack", "Pack de produits"]].map(([key, label], i) =>
        '<label><input type="radio" name="type" value="' + key + '"' + (i ? "" : " checked") + '><span>' + label + '</span></label>').join("") + '</div>') + field("Nom du produit", input("name", item.name, 'maxlength="120" required'), true) +
      field("Référence", input("sku", item.sku, 'maxlength="40" required placeholder="Ex. SAV-001"')) +
      field("Catégorie", input("category", item.category, 'list="categories" maxlength="60" required') +
        '<datalist id="categories">' + options + '</datalist>') +
      field("Prix de vente (FCFA)", input("price", item.price, 'type="number" min="0" max="10000000" step="1" required')) +
      field("Prix de gros (facultatif)", input("wholesale", item.wholesale || "", 'type="number" min="1" max="10000000" step="1" inputmode="numeric"')) +
      field("Seuil d’alerte", input("threshold", item.threshold ?? 5, 'type="number" min="0" max="100000" step="1" required')) +
      '<fieldset class="full pack-editor" hidden><legend>Contenu du pack</legend><div class="pack-lines">' + (item.components || []).map(partLine).join("") + '</div>' +
      '<button type="button" class="btn secondary small" data-add-part>' + icon("plus") + 'Ajouter un produit</button><p class="inline-help pack-sum" aria-live="polite"></p></fieldset>' +
      '<div class="photo-editor field full"><div data-photo-preview>' + productVisual(item) + '</div><div>' +
      field("Photo (facultative)", '<input type="file" data-photo-file accept="image/jpeg,image/png,image/webp">') +
      '<button type="button" class="btn subtle small" data-remove-photo' + (item.photo ? '' : ' hidden') + '>Retirer la photo</button></div></div>' +
      (!id ? '<p class="field full inline-help" data-stock-help>Le stock démarre à zéro. Enregistrez un achat pour saisir la première entrée.</p>' : ''),
    label: "Enregistrer le produit",
    submit: data => {
      if (processing || photoError) throw new Error(photoError || "La photo est en cours de préparation.");
      const quantities = data.getAll("part_quantity");
      return api("/api/products" + (id ? "/" + id : ""), {name: data.get("name"), sku: data.get("sku"), category: data.get("category"), photo,
        price: Number(data.get("price")), threshold: isPack() ? 0 : Number(data.get("threshold")), wholesale: Number(data.get("wholesale")) || null,
        ...(isPack() ? {components: data.getAll("part").map((part, i) => ({product_id: Number(part), quantity: Number(quantities[i])}))} : {})});
    },
    message: id ? "Produit mis à jour." : "Produit ajouté au catalogue."});
  const isPack = () => Boolean(item.pack) || form.elements.type?.value === "pack";
  const packBox = form.querySelector(".pack-editor"), packLines = form.querySelector(".pack-lines");
  const drawPack = () => {
    const pack = isPack();
    if (pack && !packLines.children.length) packLines.insertAdjacentHTML("beforeend", partLine());
    packBox.hidden = packBox.disabled = !pack;
    form.elements.threshold.closest("label").hidden = form.elements.threshold.disabled = pack;
    form.querySelector("[data-stock-help]")?.toggleAttribute("hidden", pack);
    let price = 0, cost = 0;
    for (const row of packLines.children) {
      const part = parts.find(p => p.id === Number(row.querySelector("select").value)), quantity = Number(row.querySelector("input").value) || 0;
      if (part) { price += part.price * quantity; cost += part.average / 100 * quantity; }
    }
    form.querySelector(".pack-sum").textContent = price ? "Vendus séparément : " + fcfa(price) + ". Coût d’achat : " + fcfa(cost) + "." : "";
  };
  form.addEventListener("input", drawPack);
  form.addEventListener("click", event => {
    if (event.target.closest("[data-add-part]")) packLines.insertAdjacentHTML("beforeend", partLine());
    else if (event.target.closest("[data-remove-part]")) event.target.closest(".pack-line").remove();
    else return;
    form.dataset.dirty = "true";
    drawPack();
  });
  drawPack();
  const file = form.querySelector("[data-photo-file]");
  const remove = form.querySelector("[data-remove-photo]");
  const preview = form.querySelector("[data-photo-preview]");
  file.addEventListener("change", async () => {
    if (!file.files.length) return;
    const current = ++revision;
    processing = true;
    photoError = "";
    remove.hidden = false;
    formError(form, "");
    try {
      const value = await preparePhoto(file.files[0]);
      if (current !== revision) return;
      photo = value;
      preview.innerHTML = productVisual({...item, photo});
    } catch (error) {
      if (current === revision) { photoError = error.message; formError(form, photoError); }
    } finally { if (current === revision) processing = false; }
  });
  remove.addEventListener("click", () => {
    revision++;
    processing = false;
    photoError = "";
    photo = null;
    file.value = "";
    preview.innerHTML = productVisual({...item, photo});
    remove.hidden = true;
    form.dataset.dirty = "true";
    formError(form, "");
  });
}

function toggleProduct(id) {
  const item = state.data.products.find(p => p.id === id);
  if (!item) return;
  dialogForm({title: item.active ? "Archiver le produit" : "Réactiver le produit",
    fields: '<p class="field full">' + esc(item.active ? "Archiver « " + item.name + " » ? Son historique sera conservé." :
      "Remettre « " + item.name + " » dans le catalogue actif ?") + '</p>',
    label: item.active ? "Archiver" : "Réactiver", danger: Boolean(item.active),
    submit: () => api("/api/products/" + id + "/active", {active: item.active ? 0 : 1}),
    message: item.active ? "Produit archivé." : "Produit réactivé."});
}

function editContact(id, forced) {
  const item = state.data.contacts.find(p => p.id === id) || {};
  const kind = item.kind || forced || state.contactKind;
  const label = kind === "client" ? "un client" : "un fournisseur";
  dialogForm({title: id ? "Modifier la fiche" : "Ajouter " + label,
    fields: field("Nom", input("name", item.name, 'maxlength="120" required'), true) +
      field("Téléphone", input("phone", item.phone, 'type="tel" maxlength="40"'), true) +
      field("Note", '<textarea name="note" maxlength="300">' + esc(item.note) + '</textarea>', true) +
      (kind === "client" ? field("Offres commerciales sur WhatsApp", pick("offers",
        [["no", "Ne pas contacter pour des offres"], ["yes", "Le client a accepté les offres"]], item.offers === true ? "yes" : "no"), true) +
        field("Tarif habituel", pick("wholesale", [["no", "Prix de détail"], ["yes", "Prix de gros (revendeuse, boutique)"]], item.wholesale === true ? "yes" : "no"), true) : ""),
    label: "Enregistrer", submit: form => {
      const offers = form.get("offers") === "yes";
      if (offers && !whatsappNumber(form.get("phone"))) throw new Error("Renseignez les 9 chiffres du numéro sénégalais ou un numéro avec indicatif international.");
      return api("/api/contacts" + (id ? "/" + id : ""), {...formObject(form), kind, offers, wholesale: form.get("wholesale") === "yes"});
    },
    message: "Contact enregistré."});
}

function openOffer(id) {
  const contacts = state.data.contacts.filter(c => c.kind === "client");
  const eligible = contacts.filter(c => c.offers === true && whatsappNumber(c.phone));
  const products = activeProducts().filter(p => p.stock > 0);
  if (!eligible.length || (id && !eligible.some(c => c.id === id))) {
    const client = contacts.find(c => c.id === id);
    showDialog("Offres WhatsApp", empty(client ? client.name : "Aucun client disponible pour une offre",
      "Dans la fiche client, renseignez son numéro et indiquez s’il a accepté de recevoir des offres sur WhatsApp.",
      (client ? button("Modifier sa fiche", "edit-contact", {id}) :
        contacts.length ? button("Voir les contacts", "offer-contacts") : button("Ajouter un client", "offer-add-client"))));
    return;
  }
  if (!products.length) {
    showDialog("Offres WhatsApp", empty("Aucun produit disponible", "Pour proposer une offre, le produit doit être actif et avoir du stock.", button("Fermer", "close-dialog")));
    return;
  }
  const fields = field("Client", pick("clientId", [["", "Choisir un client"], ...eligible.map(c => [c.id, c.name + ", " + phoneDisplay(c.phone)])], id || "", "required"), true) +
    field("Type de message", pick("kind", [["promo", "Promotion"], ["new", "Nouveau produit"]], "promo")) +
    field("Produit disponible", pick("productId", [["", "Choisir un produit"], ...products.map(p => [p.id, p.name + ", " + fcfa(p.price)])], "", "required")) +
    field("Prix promotionnel (FCFA)", input("price", "", 'type="number" min="1" step="1" inputmode="numeric" required')) +
    field("Fin de la promotion (facultatif)", input("until", "", 'type="date" min="' + esc(state.data.today) + '"'));
  showDialog("Préparer une offre WhatsApp", formHtml(fields, "Préparer le message") +
    '<section class="offer-preview" hidden><p class="offer-recipient"></p>' +
    field("Message à relire et à personnaliser", '<textarea name="offer-text" rows="9" maxlength="3000"></textarea>', true) +
    '<div class="form-footer"><button type="button" class="btn secondary" data-revise>Revenir à l’offre</button>' +
    '<a class="btn primary" target="_blank" rel="noopener noreferrer" data-chat>Ouvrir WhatsApp</a></div>' +
    '<div class="offer-confirm" hidden><p>Après avoir envoyé le message dans WhatsApp, confirmez son envoi ici.</p>' +
    button("Marquer comme envoyée", "offer-sent", {icon:"receipt"}) + '</div></section>', true);
  const form = dialog.querySelector("form");
  const preview = dialog.querySelector(".offer-preview");
  const editor = preview.querySelector("textarea");
  const chat = preview.querySelector("[data-chat]");
  const {kind, price, until} = form.elements;
  const confirmBox = preview.querySelector(".offer-confirm");
  let draft, lastValues, key;
  function updateLink() {
    const message = editor.value.trim();
    if (message) chat.href = "https://wa.me/" + draft.phone + "?text=" + encodeURIComponent(message);
    else chat.removeAttribute("href");
    chat.setAttribute("aria-disabled", String(!message));
  }
  kind.addEventListener("change", () => {
    for (const control of [price, until]) {
      control.disabled = kind.value !== "promo";
      control.closest("label").hidden = control.disabled;
    }
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    const data = new FormData(form);
    try {
      const values = {kind: data.get("kind"), price: Number(data.get("price")), until: data.get("until"),
        clientId: Number(data.get("clientId")), productId: Number(data.get("productId"))};
      const signature = JSON.stringify(values);
      if (lastValues !== signature) { key = requestKey(); lastValues = signature; }
      const result = await api("/api/offers", {...values, request_key:key});
      if (!form.isConnected || !dialog.open) return;
      draft = result;
      confirmBox.hidden = true;
      confirmBox.querySelector("button").dataset.id = draft.id;
      editor.value = draft.message;
      preview.querySelector(".offer-recipient").textContent = draft.name + ", +" + draft.phone;
      formError(form, "");
      form.hidden = true;
      preview.hidden = false;
      updateLink();
      editor.focus();
    } catch (error) { formError(form, error.message); }
    finally { submit.disabled = false; }
  });
  chat.addEventListener("click", () => { if (chat.hasAttribute("href")) confirmBox.hidden = false; });
  editor.addEventListener("input", () => { form.dataset.dirty = "true"; updateLink(); });
  preview.querySelector("[data-revise]").addEventListener("click", () => {
    const back = () => {
      delete form.dataset.dirty;
      preview.hidden = true;
      form.hidden = false;
      form.elements.clientId.focus();
    };
    if (editor.value === draft.message) back();
    else askInline("Revenir à l’offre et remplacer le texte personnalisé ?", "Remplacer le texte", back);
  });
}

function addExpense() {
  const request_key = requestKey();
  dialogForm({title: "Ajouter une dépense",
    fields: field("Date", input("day", state.data.today, 'type="date" required max="' + state.data.today + '"')) +
      field("Montant (FCFA)", input("amount", "", 'type="number" min="1" max="10000000" step="1" required')) +
      paymentField("Payé depuis") +
      field("Catégorie", input("category", "", 'list="expense-categories" maxlength="60" required') +
        '<datalist id="expense-categories"><option>Transport</option><option>Emballage</option><option>Loyer</option>' +
        '<option>Communication</option><option>Autres</option></datalist>', true) +
      field("Libellé", '<textarea name="note" maxlength="300" required></textarea>', true),
    label: "Valider la dépense", submit: form => api("/api/expenses", {...formObject(form), request_key,
      amount: Number(form.get("amount"))}), message: "Dépense enregistrée."});
}

function cancelExpense(id) {
  dialogForm({title: "Annuler la dépense",
    fields: '<p class="field full">La dépense restera dans le journal avec le statut « Annulée » et sera exclue du total.</p>',
    label: "Confirmer l’annulation", danger: true,
    submit: () => api("/api/expenses/" + id + "/cancel", {}), message: "Dépense annulée."});
}

function restore() {
  dialogForm({title: "Restaurer une sauvegarde",
    fields: '<p class="field full form-note">Les données de cet appareil seront remplacées par celles du fichier choisi.</p>' +
      field("Sauvegarde Bya Service Mobile", '<input name="backup" type="file" accept=".json,application/json" required>', true) +
      field("Confirmation", '<span class="inline-help">Saisissez RESTAURER pour confirmer.</span>' +
        input("confirmation", "", 'required pattern="RESTAURER" autocomplete="off"'), true),
    label: "Restaurer les données", danger: true,
    submit: form => {
      const file = form.get("backup");
      if (file.size > 100 * 1024 * 1024) throw new Error("La taille maximale est de 100 Mo.");
      return api("/api/restore", file);
    },
    message: "Sauvegarde restaurée. La copie précédente a été conservée."});
}

const orderLabels = {
  sale: ["Nouvelle vente", "Valider la vente", "Vente enregistrée."],
  purchase: ["Enregistrer un achat", "Valider l’achat", "Achat enregistré. Le stock a été mis à jour."],
  adjust: ["Ajuster le stock", "Valider l’ajustement", "Stock ajusté."]
};

// ticket : vente à modifier. fix : achat à corriger, remplacé par la nouvelle saisie.
function orderForm(kind, initialLines = [], ticket = null, fix = null) {
  const released = stockLines(ticket?.lines || []);
  const original = new Map((ticket?.lines || []).map(l => [l.product_id, l]));
  const list = ticket ? state.data.products.filter(p => p.active || original.has(p.id)).map(p => ({
    ...p, stock: p.stock + ((p.pack ? original.get(p.id) : released.get(p.id))?.quantity || 0), price: original.get(p.id)?.unit ?? p.price
  })) : fix ? state.data.products.filter(p => !p.pack && (p.active || fix.lines.some(l => l.product_id === p.id))) : stockedProducts();
  const sale = kind === "sale";
  const adjust = kind === "adjust", purchase = kind === "purchase", source = ticket || fix;
  if (!list.length || (sale && !list.some(p => p.stock))) {
    showDialog(orderLabels[kind][0], empty(
      !list.length ? "Aucun produit au catalogue" : "Aucun article disponible en stock",
      !list.length ? "Ajoutez une fiche produit pour commencer." : "Enregistrez une entrée de stock avant d’encaisser.",
      button(!list.length ? "Ajouter un produit" : "Enregistrer un achat", !list.length ? "new-product" : "new-purchase", {style: "primary", icon: "plus"})));
    return;
  }

  const request_key = requestKey();
  const contactType = sale ? "client" : "supplier";
  const people = state.data.contacts.filter(p => p.kind === contactType);
  const possible = sale ? list.filter(p => p.stock > 0) : list;
  const paidLater = (ticket?.credit?.payments || []).reduce((sum, p) => sum + p.amount, 0);
  const [title, label, message] = ticket ? ["Modifier la vente " + ticket.number, "Enregistrer les modifications", "Vente modifiée."] :
    fix ? ["Corriger l’achat " + fix.number, "Enregistrer la correction", "Achat corrigé. Le stock et la caisse sont à jour."] : orderLabels[kind];
  // Un achat dont la caisse est clôturée se corrige à la date du jour
  const startDay = ticket?.day || (fix && !fix.dayClosed ? fix.day : state.data.today);
  const form = dialogForm({title, label, message, wide: true,
    fields: (sale ? '<fieldset class="sale-section"><legend>' + icon("cart") + 'Articles du panier</legend>' : '') +
      (fix?.dayClosed ? '<p class="field full form-note">La caisse du ' + esc(pretty(fix.day)) + ' est clôturée. La correction et la différence d’argent seront datées d’aujourd’hui.</p>' : "") +
      '<div class="field full"><div id="order-lines"></div>' +
      (!adjust ? '<div class="actions">' + button("Ajouter une ligne", "add-line", {icon: "plus", small: true}) + '</div>' :
        '<span class="inline-help">Saisissez une quantité positive pour une entrée, négative pour une sortie.</span>') +
      '</div>' +
      (sale ? field("Remise (FCFA)", input("discount", ticket?.discount ?? 0, 'type="number" min="0" step="1" required')) +
        '</fieldset><fieldset class="sale-section"><legend>' + icon("wallet") + 'Paiement</legend>' : "") +
      field("Date", input("day", startDay, 'type="date" required max="' + state.data.today + '"')) +
      (!adjust ? field("Conditions de paiement", pick("payment_mode", paidLater ? [["partial", "Paiement partiel ou crédit"]] :
        [["full", "Payé en totalité"], ["partial", "Paiement partiel ou crédit"]], source?.credit ? "partial" : "full")) +
        field(sale ? "Acompte initial (FCFA)" : "Montant versé aujourd’hui (FCFA)", input("deposit", source?.credit?.deposit ?? 0, 'type="number" min="0" step="1" inputmode="numeric"')) +
        field(sale ? "Échéance (facultative)" : "À régler avant le (facultatif)", input("due", source?.credit?.due || "", 'type="date"')) +
        (sale || fix ? field(sale ? "Paiement reçu par" : "Achat payé depuis", pick("method", state.data.payments.map(p => [p, p]), source.method || state.data.payments[0])) : paymentField("Achat payé depuis")) : "") +
      (sale ? field("Deuxième moyen (facultatif)", pick("method2", [["", "Aucun"], ...state.data.payments.map(p => [p, p])], ticket?.split?.[1].method || "")) +
        field("Montant avec ce moyen (FCFA)", input("amount2", ticket?.split?.[1].amount || "", 'type="number" min="1" step="1" inputmode="numeric"')) : "") +
      (!adjust ? field(sale ? "Client" : "Fournisseur", pick("contact_id", [["", sale ? "Client de passage" : "Sans fournisseur"],
        ...people.map(p => [p.id, p.name])].filter(([id]) => !paidLater || id === ticket.contact_id), source?.contact_id ?? "")) : "") +
      field(adjust ? "Motif de l’ajustement" : "Note", '<textarea name="note" maxlength="300" ' +
        (adjust ? 'required placeholder="Ex. inventaire physique, casse"' : '') + '>' + esc(source?.note) + '</textarea>', true) +
      (paidLater ? '<p class="field full inline-help">Règlements déjà enregistrés et inclus dans le montant reçu : ' + amountHtml(paidLater) + '</p>' : "") +
      (!adjust ? '<dl class="sale-summary" aria-live="polite"><div><dt>Total</dt><dd id="order-total"></dd></div>' +
        '<div data-credit><dt>' + (sale ? "Reçu" : "Versé") + '</dt><dd id="sale-received"></dd></div><div data-credit><dt>Reste à payer</dt><dd id="sale-balance"></dd></div></dl>' + (sale ? '</fieldset>' : '') : ''),
    submit: (data, current) => {
      const entries = [...current.querySelectorAll(".entry")];
      const lines = entries.map(entry => {
        const product_id = Number(entry.querySelector("select").value);
        const quantity = Number(entry.querySelector('[name="quantity"]').value);
        const line = {product_id, quantity};
        if (ticket) line.unit = Number(entry.querySelector('[name="unit"]').value);
        else if (sale) line.unit = possible.find(p => p.id === product_id).price;
        else if (!adjust) {
          line.unit = Number(entry.querySelector('[name="unit"]').value);
          line.expiry = entry.querySelector('[name="expiry"]').value;
        }
        return line;
      });
      const partial = data.get("payment_mode") === "partial", received = partial ? Number(data.get("deposit")) :
        lines.reduce((sum, l) => sum + l.quantity * l.unit, 0) - (Number(data.get("discount")) || 0);
      const amount2 = Number(data.get("amount2")) || 0;
      if (data.get("method2") && (amount2 < 1 || amount2 >= received)) throw new Error("Le montant du deuxième moyen doit être compris entre 1 FCFA et la somme reçue.");
      return api("/api/operations/" + (ticket ? ticket.id + "/edit" : fix ? fix.id + "/correct" : kind), {
        ...(ticket ? {revision:ticket.edits?.length || 0, paymentCount:ticket.credit?.payments.length || 0, tariff: ticket.tariff || "",
          ...(data.get("method2") ? {split: [{method: data.get("method"), amount: received - amount2}, {method: data.get("method2"), amount: amount2}]} : {})} : {}),
        request_key, lines, day: data.get("day"), note: data.get("note"),
        method: data.get("method") || "", contact_id: Number(data.get("contact_id")) || null,
        discount: Number(data.get("discount")) || 0,
        ...(partial ? {payment_mode: "partial", deposit: Number(data.get("deposit")), due: data.get("due")} : {})
      });
    },
    after: sale || fix ? item => receipt(item) : undefined
  });

  const container = form.querySelector("#order-lines");
  const update = () => {
    let sum = 0;
    const entries = [...container.querySelectorAll(".entry")];
    for (const entry of entries) {
      const selected = possible.find(p => p.id === Number(entry.querySelector("select").value));
      const qty = Number(entry.querySelector('[name="quantity"]').value);
      if (sale && !ticket) {
        entry.querySelector(".preview-price").textContent = selected ? fcfa(selected.price) + " / u." : "—";
        sum += (selected?.price || 0) * qty;
      } else if (!adjust) {
        sum += Number(entry.querySelector('[name="unit"]').value) * qty;
      }
      entry.querySelector('[data-remove-line]').disabled = entries.length === 1;
    }
    const target = form.querySelector("#order-total");
    const total = sum - (Number(form.elements.discount?.value) || 0);
    if (target) target.textContent = fcfa(total);
    if (!adjust) {
      const partial = form.elements.payment_mode.value === "partial", {method2, amount2} = form.elements;
      for (const el of [form.elements.deposit, form.elements.due]) {
        el.disabled = !partial;
        el.closest("label").hidden = !partial;
      }
      if (method2) {
        for (const option of method2.options) option.disabled = option.value === form.elements.method.value;
        if (method2.value === form.elements.method.value) method2.value = "";
        amount2.disabled = !method2.value;
        amount2.required = Boolean(method2.value);
        amount2.closest("label").hidden = !method2.value;
      }
      for (const el of form.querySelectorAll("[data-credit]")) el.hidden = !partial;
      form.elements.contact_id.required = partial;
      form.elements.deposit.required = partial;
      form.elements.deposit.max = Math.max(total - Math.max(1, paidLater), 0);
      if (form.elements.discount) form.elements.discount.max = Math.max(0, sum);
      form.elements.due.min = form.elements.day.value;
      const received = partial ? form.elements.deposit.valueAsNumber + paidLater : total;
      const valid = total >= 0 && (!partial || form.elements.deposit.validity.valid && received <= total && form.elements.deposit.valueAsNumber < total);
      if (total < 0) target.textContent = "—";
      form.querySelector("#sale-received").textContent = Number.isFinite(received) && received >= 0 ? fcfa(received) : "—";
      form.querySelector("#sale-balance").textContent = valid ? fcfa(total - received) : "—";
    }
  };
  const addLine = (focus = false, preset = {}) => {
    if (container.children.length >= 100) {
      formError(form, "La limite est de 100 lignes par opération.");
      return;
    }
    const row = document.createElement("div");
    row.className = purchase ? "entry dated" : "entry";
    row.innerHTML =
      field("Produit", pick("product_id", [["", "Sélectionner un produit"], ...possible.map(p => [p.id,
        p.name + (sale ? ", " + p.stock + " en stock" : "")])], preset.id ?? "", 'required')) +
      field("Quantité", input("quantity", preset.quantity ?? 1, 'type="number" step="1" min="' + (adjust ? -100000 : 1) +
        '" max="100000" required' + (adjust ? "" : ' inputmode="numeric"'))) +
      (ticket ? field("Prix unitaire (FCFA)", input("unit", preset.unit ?? "", 'type="number" inputmode="numeric" min="0" max="10000000" required')) :
        sale ? '<div class="field"><span>Prix unitaire</span><span class="preview-price">—</span></div>' : adjust ? '<span></span>' :
        field("Coût unitaire (FCFA)", input("unit", fix ? preset.unit ?? "" : "", 'type="number" inputmode="numeric" min="0" max="10000000" required')) +
          field("Péremption (facultatif)", input("expiry", preset.expiry || "", 'type="date"'))) +
      '<button type="button" class="icon-button" data-remove-line aria-label="Retirer cette ligne">' + icon("close") + '</button>';
    container.append(row);
    if (ticket) row.querySelector("select").addEventListener("change", event => {
      row.querySelector('[name="unit"]').value = possible.find(p => p.id === Number(event.target.value))?.price ?? "";
      update();
    });
    row.querySelector("[data-remove-line]").addEventListener("click", () => {
      row.remove();
      form.dataset.dirty = "true";
      update();
      container.querySelector("select")?.focus();
    });
    if (focus) {
      form.dataset.dirty = "true";
      row.querySelector("select").focus();
      update();
    }
  };
  if (initialLines.length) {
    for (const line of initialLines) addLine(false, line);
  } else {
    addLine();
  }
  update();
  form.addEventListener("input", update);
  form.querySelector('[data-action="add-line"]')?.addEventListener("click", () => addLine(true));
  container.querySelector("select").focus();
}

function receipt(item) {
  const sale = item.kind === "sale";
  const adjust = item.kind === "adjust";
  const title = {sale: "Ticket de vente", purchase: "Détail de l’achat", adjust: "Ajustement de stock"}[item.kind];
  const settings = sale ? {shop: item.shop, phone: item.shop_phone, address: item.shop_address} : state.data.settings;
  const subtitle = [settings.address, settings.phone].filter(Boolean).join(", ");
  const itemTable = table(adjust ? ["Produit", "Variation"] : ["Produit", "Qté", "Prix unitaire", "Montant"],
    item.lines, line =>
      td('<strong>' + esc(line.name) + '</strong>' + (line.parts ? '<small class="pack-text">' + esc(partsText(line.parts)) + '</small>' : '') + '<span class="item-sub">' + esc(line.sku) +
        (adjust ? '' : '<span class="line-detail">' + number.format(line.quantity) + ' × ' + amountHtml(line.unit) + '</span>') + '</span>', "wrap-cell") +
      td(number.format(line.quantity), "numeric") +
      (adjust ? "" : td(amountHtml(line.unit), "numeric") + td(amountHtml(line.unit * line.quantity), "numeric")),
    "Aucun produit.", "", {compact: true, className: "receipt-lines"});
  const cancellation = item.canceled_at ?
    '<p class="form-error">' + esc((sale ? "Annulée le " : "Annulé le ") + pretty(item.canceled_at.slice(0, 10)) + " : " + item.cancel_reason) + '</p>' : "";
  showDialog(title,
    '<div class="receipt"><div class="receipt-title"><h3>' + esc(settings.shop) + '</h3>' +
    (subtitle ? '<p>' + esc(subtitle) + '</p>' : "") +
    '<p class="receipt-number">' + esc(item.number) + '</p></div>' +
    '<div class="receipt-meta"><span>' + esc(pretty(item.day)) + '</span>' +
    (sale ? '<span>' + esc(item.contact_name || "Client de passage") + '</span><span>' + esc(methodLabel(item)) + '</span>' + (item.tariff ? '<span>Prix de gros</span>' : '') :
      item.contact_name ? '<span>' + esc(item.contact_name) + '</span>' : '') +
    '</div>' + cancellation + itemTable +
    (item.note ? '<p class="substat">' + esc(item.note) + '</p>' : "") +
    (item.discount ? '<p class="substat"><span>Remise</span><strong>' + amountHtml(item.discount) + '</strong></p>' : "") +
    (adjust ? "" : '<div class="order-total"><span>' + (sale ? "Total de la vente" : "Total de l’achat") +
      '</span><strong>' + amountHtml(item.total) + '</strong></div>') +
    (item.exchange ? '<p class="substat"><span>Échange, articles rendus</span><strong>− ' + amountHtml(item.exchange.refund) + '</strong></p><p class="substat"><span>' + (item.total < item.exchange.refund ? "Rendu au client" : "Différence payée") + '</span><strong>' +
      amountHtml(Math.abs(item.total - item.exchange.refund)) + '</strong></p>' : "") +
    (item.split ? item.split.map(p => '<p class="substat"><span>' + esc(p.method) + '</span><strong>' + amountHtml(p.amount) + '</strong></p>').join("") : "") +
    (item.returns ? returnDetails(item) : "") + (item.credit ? creditDetails(item) : "") +
    (item.edits?.length ? '<p class="substat edited">Dernière modification le ' + esc(pretty(item.edits.at(-1).day)) +
      '. Total avant correction : ' + amountHtml(item.edits.at(-1).before.total) + '</p>' : "") +
    (sale ? '<p class="receipt-thanks">Merci pour votre achat et à bientôt !</p>' : '') + '</div>' +
    '<div class="actions dialog-actions no-print">' +
    (item.credit && remaining(item) ? button(sale ? "Enregistrer un règlement" : "Régler le fournisseur", "settle-sale", {id: item.id}) : "") +
    (sale && !item.canceled_at && soldLines(item).some(l => l.sold) ? button("Retour ou échange", "return-sale", {id: item.id, icon: "swap"}) : "") +
    (sale && !item.canceled_at && !item.returns && !item.exchange ? button("Modifier la vente", "edit-sale", {id:item.id}) : "") +
    (sale && !item.canceled_at && !item.returns ? button("Annuler la vente", "cancel-sale", {id: item.id, style: "danger"}) : '') +
    (item.kind === "purchase" && !item.canceled_at ? (item.credit?.payments.length ? "" : button("Corriger l’achat", "fix-purchase", {id: item.id, icon: "edit"})) +
      button("Annuler l’achat", "cancel-purchase", {id: item.id, style: "danger"}) : "") +
    (!adjust ? button("Imprimer", "print", {icon: "print"}) : '') +
    (sale && !item.canceled_at ? chatLink("Envoyer sur WhatsApp", whatsappLink(state.data.contacts.find(c => c.id === item.contact_id)?.phone, ticketMessage(item)), "primary") : '') + '</div>', false);
}

function returnDetails(sale) {
  return '<section>' + titlebar("Articles rendus") + rows(sale.returns.map(r => row({title: r.lines.map(l => l.quantity + " × " + sale.lines.find(x => x.product_id === l.product_id).name).join(", "),
    sub: pretty(r.day) + ", " + r.reason + (r.restock ? "" : ", non remis en stock"), value: '− ' + amountHtml(r.amount), note: r.refund ? '<small>' + esc(r.method) + '</small>' : ""}))) +
    '<p class="substat"><span>Total après retour</span><strong>' + amountHtml(netTotal(sale)) + '</strong></p></section>';
}

// Retour d’une partie du ticket, remboursé ou échangé contre d’autres articles
async function returnForm(id) {
  const sale = await api("/api/operations/" + id), request_key = requestKey();
  const lines = soldLines(sale).filter(l => l.sold), debt = remaining(sale);
  const form = dialogForm({title: "Retour ou échange, " + sale.number, label: "Valider le retour", message: result => result ? "Retour enregistré." : "Choisissez les nouveaux articles.",
    fields: '<div class="full return-lines">' + lines.map(l => '<div class="return-line"><div><strong>' + esc(l.name) + '</strong><small>' + esc(number.format(l.sold) + (l.sold > 1 ? " achetés" : " acheté") + ", " + fcfa(l.unit) + " l’unité") + '</small></div>' +
        field("Rendus", input("back-" + l.product_id, 0, 'type="number" min="0" max="' + l.sold + '" step="1" inputmode="numeric" required')) + '</div>').join("") + '</div>' +
      '<fieldset class="choice full"><legend>Que souhaite le client ?</legend><div class="segments wide">' + [["refund", "Remboursement"], ["exchange", "Échange"]].map(([key, label], i) =>
        '<label><input type="radio" name="mode" value="' + key + '"' + (i ? "" : " checked") + '><span>' + label + '</span></label>').join("") + '</div></fieldset>' +
      field("État des articles", pick("restock", [["yes", "Bon état : remettre en stock"], ["no", "Abîmé ou ouvert : ne pas remettre"]], "yes")) +
      field("Remboursé par", pick("method", state.data.payments.map(m => [m, m]), sale.method)) +
      field("Motif", input("reason", "", 'maxlength="300" required placeholder="Ex. ne convient pas"'), true) +
      '<dl class="sale-summary" aria-live="polite"><div><dt>Valeur rendue</dt><dd data-value></dd></div>' + (debt ? '<div><dt>Déduit du reste à payer</dt><dd data-debt></dd></div>' : '') + '<div><dt data-refund-label></dt><dd data-refund></dd></div></dl>',
    submit: async data => {
      const back = lines.map(l => ({product_id: l.product_id, quantity: Number(data.get("back-" + l.product_id))})).filter(l => l.quantity);
      if (!back.length) throw new Error("Indiquez au moins un article rendu.");
      const values = {request_key, lines: back, reason: data.get("reason"), restock: data.get("restock") === "yes"};
      if (data.get("mode") === "refund") return api("/api/operations/" + id + "/return", {...values, method: data.get("method")});
      startExchange({...values, sale_id: id, number: sale.number, contact_id: sale.contact_id, value: amounts().refund});
      return null;
    },
    after: item => { if (item) receipt(item); }});
  // Même calcul que l’enregistrement : remise au prorata, dette du client réduite en premier
  const amounts = () => {
    const sold = new Map(lines.map(l => [l.product_id, l.sold])), kept = l => (sold.get(l.product_id) || 0) - (Number(form.elements["back-" + l.product_id]?.value) || 0);
    const value = shareOfTotal(sale, l => sold.get(l.product_id) || 0) - shareOfTotal(sale, kept);
    return {value, refund: value - Math.min(value, debt)};
  };
  const draw = () => {
    const {value, refund} = amounts(), swap = form.elements.mode.value === "exchange";
    form.querySelector("[data-value]").textContent = fcfa(value);
    if (debt) form.querySelector("[data-debt]").textContent = fcfa(value - refund);
    form.querySelector("[data-refund-label]").textContent = swap ? "À déduire du nouvel achat" : "À rembourser";
    form.querySelector("[data-refund]").textContent = fcfa(refund);
    form.elements.method.closest("label").hidden = swap || !refund;
    form.querySelector('.form-footer [type="submit"]').textContent = swap ? "Choisir les nouveaux articles" : "Valider le retour";
  };
  form.addEventListener("input", () => { if (form.checkValidity() || form.elements.reason.validity.valueMissing) draw(); });
  draw();
}

function cancelPurchase(id) {
  dialogForm({title: "Annuler l’achat",
    fields: '<p class="field full">Les articles sortiront du stock. Les sommes versées reviendront dans la caisse du jour, par moyen de paiement.</p>' +
      field("Motif d’annulation", '<textarea name="reason" maxlength="300" required placeholder="Ex. marchandise rendue au fournisseur"></textarea>', true),
    label: "Confirmer l’annulation", danger: true,
    submit: form => api("/api/operations/" + id + "/cancel", formObject(form)), message: "Achat annulé. Le stock est à jour.", after: receipt});
}

async function fixPurchase(id) {
  const purchase = await api("/api/operations/" + id), {session} = await api("/api/drawer?day=" + purchase.day);
  orderForm("purchase", purchase.lines.map(l => ({id: l.product_id, quantity: l.quantity, unit: l.unit, expiry: l.expiry})), null, {...purchase, dayClosed: Boolean(session?.closed)});
}

async function supplierAccount(id) {
  const supplier = state.data.contacts.find(c => c.id === id);
  const {total, count, last, owed, purchases} = await api("/api/supplier-summary?id=" + id), open = purchases.filter(p => p.balance);
  showDialog("Fiche fournisseur", '<div class="client-identity">' + avatar(supplier.name) + '<div><h3>' + esc(supplier.name) + '</h3><p>' +
    esc([phoneDisplay(supplier.phone), supplier.note].filter(v => v && v !== "—").join(", ") || "Téléphone à renseigner") + '</p></div></div>' +
    figures([stat("Total des achats", fcfa(total), number.format(count) + (count > 1 ? " achats" : " achat")), stat("Dernier achat", last ? mediumDate.format(new Date(last)) : "—"),
      stat("Vous lui devez", fcfa(owed), owed ? "" : "Tout est réglé", {tone: owed ? "bad" : ""})]) +
    '<div class="actions sheet-actions">' + (open.length ? button("Régler", open.length === 1 ? "settle-sale" : "owed-list", {id: open[0].id, style: "primary"}) : "") +
      button("Modifier la fiche", "edit-contact", {id, style: "subtle"}) + '</div>' + titlebar("Derniers achats") +
    (purchases.length ? rows(purchases.map(p => row({title: p.number, sub: pretty(p.day) + (p.balance && p.due ? ", à régler avant le " + pretty(p.due) : ""), value: amountHtml(p.total),
      note: purchaseStatus({...p, canceled_at: p.canceled}), action: "detail", id: p.id}))) : '<p class="quiet">Aucun achat enregistré avec ce fournisseur.</p>'), true);
}

function owedList() {
  const today = state.data.today;
  showDialog("Dettes fournisseurs", state.data.owed.length ? '<ul class="due-list">' + state.data.owed.map(o => '<li>' + avatar(o.name) + '<div><strong>' + esc(o.name) + '</strong><small>' +
    esc(o.number + (o.due ? ", à régler avant le " + pretty(o.due) : ", sans date prévue")) + '</small></div><div class="due-end"><b>' + amountHtml(o.balance) + '</b>' +
    (o.due && o.due < today ? badge("En retard", "bad") : o.due === today ? badge("Aujourd’hui", "warn") : "") + '</div><div class="actions">' +
    button("Régler", "settle-sale", {id: o.id, small: true, style: "primary"}) + button("Voir l’achat", "detail", {id: o.id, small: true}) + '</div></li>').join("") + '</ul>' :
    empty("Aucune dette fournisseur", "Les achats payés en partie ou à crédit apparaissent ici."));
}

function cancelSale(id) {
  dialogForm({title: "Annuler la vente",
    fields: '<p class="field full">Les articles seront remis en stock. Le ticket restera disponible avec le statut « Annulée ». ' +
      'Les sommes déjà reçues seront déduites de la caisse du jour, par moyen de paiement. Remboursez chaque somme par le moyen utilisé.</p>' +
      field("Motif d’annulation", '<textarea name="reason" maxlength="300" required></textarea>', true),
    label: "Confirmer l’annulation", danger: true,
    submit: form => api("/api/operations/" + id + "/cancel", formObject(form)), message: "Vente annulée. Le stock a été recrédité.",
    after: receipt});
}

function countStock(id) {
  const product = activeProducts().find(item => item.id === id);
  if (!product) throw new Error("Ce produit est indisponible. Actualisez le catalogue.");
  const expected = product.stock;
  const request_key = requestKey();
  const form = dialogForm({
    title: "Compter le stock",
    fields: '<div class="field full count-product"><strong>' + esc(product.name) + '</strong><span>' +
      'Stock enregistré : ' + number.format(expected) + '</span></div>' +
      field("Quantité comptée", input("counted", "", 'type="number" inputmode="numeric" min="0" max="100000000" step="1" required')) +
      '<output class="count-gap" aria-live="polite"></output>' +
      field("Note de comptage", '<textarea name="note" maxlength="200" placeholder="Ex. vérification du rayon"></textarea>', true),
    label: "Valider le comptage",
    submit: async data => {
      const counted = Number(data.get("counted"));
      const quantity = counted - expected;
      if (!quantity) {
        const current = await api("/api/products/" + id + "/history");
        if (current.product.stock !== expected) throw new Error("Le stock a changé. Actualisez la page et recommencez.");
        return false;
      }
      await api("/api/operations/adjust", {request_key, lines: [{product_id: id, quantity, expected_stock: expected}],
        note: ("Inventaire physique " + expected + " → " + counted + ". " + data.get("note")).trim()});
      return true;
    },
    message: changed => changed ? "Écart enregistré dans les mouvements de stock." : "Quantité confirmée. Stock conforme."
  });
  form.elements.counted.addEventListener("input", () => {
    const count = form.elements.counted;
    const gap = count.valueAsNumber - expected;
    form.querySelector("output").textContent = count.validity.valid ? "Écart : " + (gap > 0 ? "+" : "") + number.format(gap) : "";
  });
}

function creditDetails(sale) {
  const payments = salePayments(sale);
  return '<section>' + titlebar(sale.canceled_at ? "Crédit annulé" : remaining(sale) ? "Reste à payer : " + fcfa(remaining(sale)) : "Soldé",
    sale.credit.due ? "Échéance du " + pretty(sale.credit.due) : "") +
    rows(payments.filter(p => p.amount).sort((a, b) => a.day.localeCompare(b.day)).map(p =>
      row({title: p.initial ? (sale.kind === "sale" ? "Acompte" : "Premier versement") : "Règlement", sub: pretty(p.day) + ", " + p.method, value: amountHtml(p.amount)}))) + '</section>';
}

async function clientAccount(id) {
  const client = state.data.contacts.find(c => c.id === id);
  const {credits, purchases, offers, due, total} = await api("/api/client-summary?id=" + id);
  const stats = state.data.clients[id];
  const status = due < state.data.today ? "En retard" : due === state.data.today ? "Aujourd’hui" : "";
  const open = credits.filter(s => s.balance > 0);
  showDialog("Fiche client", '<div class="client-identity">' + avatar(client.name) + '<div><h3>' + esc(client.name) +
    '</h3><p>' + esc([phoneDisplay(client.phone), client.note].filter(v => v && v !== "—").join(", ") || "Téléphone à renseigner") + '</p></div>' +
    (stats?.segment === "loyal" ? badge("Fidèle", "good") : stats?.segment === "dormant" ? badge("À relancer") : "") + '</div>' +
    figures([stat("Total des achats", fcfa(stats?.total || 0), stats ? number.format(stats.count) + (stats.count > 1 ? " achats" : " achat") : "Aucun achat"),
      stat("Dernier achat", stats ? mediumDate.format(new Date(stats.last)) : "—"),
      stat("Reste à payer", fcfa(total), total ? (due ? "Échéance : " + pretty(due) + (status ? " (" + status.toLowerCase() + ")" : "") : "Sans date prévue") : "Tout est réglé", {tone: total ? "bad" : ""})]) +
    '<div class="actions sheet-actions">' + (open.length ? button("Encaisser un règlement",
      open.length === 1 ? "settle-sale" : "choose-ticket", {id:open.length === 1 ? open[0].id : id, style:"primary"}) + reminderLink(client.name, client.phone, open) : "") +
    button("Préparer une offre", "whatsapp-offer", {id, icon: "chat", short: "Offre"}) + button("Modifier la fiche", "edit-contact", {id, style: "subtle"}) + '</div>' +
    '<div class="sheet-columns"><section>' + titlebar("Derniers achats") + (purchases.length ? rows(purchases.map(s => row({title: pretty(s.day), sub: s.articles, value: amountHtml(s.total), action: "detail", id: s.id}))) : '<p class="quiet">Aucun achat enregistré.</p>') +
    '</section><section>' + titlebar("Tickets à crédit") +
    (credits.length ? rows(credits.map(c => row({title: c.number, sub: (c.due ? "Échéance : " + pretty(c.due) : "Sans échéance") + ", ticket de " + fcfa(c.total),
      value: c.balance ? amountHtml(c.balance) : "", note: c.canceled ? badge("Annulé", "bad") : c.balance ? badge("À payer", "warn") : badge("Soldé", "good"), action: "detail", id: c.id}))) : '<p class="quiet">Aucune vente à crédit.</p>') +
    titlebar("Offres WhatsApp") +
    (offers.length ? '<ul class="offers">' + offers.map(o => '<li><div><strong>' + esc(o.productName) + '</strong><small>' + esc((o.kind === "promo" ? "Promotion" : "Nouveauté") + " à " + fcfa(o.price) + ", préparée le " + pretty(o.day)) + '</small></div>' +
      (o.sentDay ? badge("Envoyée", "good") : button("Marquer comme envoyée", "offer-sent", {id: o.id, small: true})) + '</li>').join("") + '</ul>' : '<p class="quiet">Aucune offre pour le moment.</p>') + '</section></div>', true);
}

async function settleTicket(id) {
  const item = await api("/api/operations/" + id);
  const balance = remaining(item);
  const request_key = requestKey();
  dialogForm({title: "Enregistrer un règlement", label: "Valider le règlement",
    fields: '<p class="field full">' + esc(item.number + ", " + item.contact_name + ". Reste à payer : " + fcfa(balance)) + '</p>' +
      field(item.kind === "sale" ? "Montant reçu (FCFA)" : "Montant versé (FCFA)", input("amount", balance, 'type="number" min="1" max="' + balance + '" step="1" required')) +
      field("Date du règlement", input("day", state.data.today, 'type="date" min="' + item.day + '" max="' + state.data.today + '" required')) +
      paymentField("Moyen de paiement"), submit: form => api("/api/operations/" + id + "/settle",
        {...formObject(form), request_key, amount: Number(form.get("amount"))}), message: "Règlement enregistré.", after: receipt});
}

Object.assign(commands, {
  "edit-sale": async id => {
    const ticket = await api("/api/operations/" + id);
    await refresh();
    orderForm("sale", ticket.lines.map(l => ({id:l.product_id, quantity:l.quantity, unit:l.unit})), ticket);
  },
  "offer-sent": async id => {
    const result = await api("/api/offers/" + id + "/sent", {});
    await clientAccount(result.clientId);
    toast("Offre marquée comme envoyée.");
  },
  "expected-payments": expectedPayments,
  "choose-ticket": async id => {
    const {credits} = await api("/api/client-summary?id=" + id);
    showDialog("Choisir le ticket à régler", table(["Ticket", "Échéance", "Solde", "Action"], credits.filter(s => s.balance > 0),
      s => td(esc(s.number)) + td(s.due ? esc(pretty(s.due)) : "Sans date") + td(amountHtml(s.balance), "numeric") +
      td(button("Régler ce ticket", "settle-sale", {id:s.id, small:true})), "Tous les tickets sont soldés."), true);
  },
  "return-sale": returnForm, "cancel-purchase": cancelPurchase, "fix-purchase": fixPurchase, "supplier-account": supplierAccount,
  "owed-list": owedList, "expiring-list": expiringList, "discard-lot": discardLot, "edit-lots": editLots,
  "new-client": () => editContact(undefined, "client"),
  "drawer-open-today": async () => {
    drawerDay = "";
    currentDrawer = await api("/api/drawer?" + new URLSearchParams({day: state.data.today}));
    editDrawer("open");
  },
  "open-replenish": () => { location.hash = "replenish"; },
  "set-goal": () => dialogForm({title: "Objectif de ventes du mois", label: "Enregistrer l’objectif", message: "Objectif enregistré.",
    fields: field("Montant à atteindre chaque mois (FCFA)", input("goal", state.data.settings.goal || "", 'type="number" min="1" max="1000000000" step="1" inputmode="numeric" required'), true),
    submit: form => api("/api/settings", {...state.data.settings, goal: Number(form.get("goal"))})}),
  backup, "share-catalog": shareCatalog, install: installApp,
  "print-report": () => window.print(),
  "home-tickets": () => {
    selectedView.cash = "tickets";
    state.ticketQuery = "";
    state.periods.cash = {start: dayOffset(state.data.today, -6), end: state.data.today};
    location.hash = "cash";
  },
  "open-inventory": () => { selectedView.stock = "inventory"; state.inventoryQuery = ""; state.inventoryLevel = ""; location.hash = "stock"; },
  "whatsapp-offer": openOffer,
  "offer-contacts": () => { dialog.close(); state.contactKind = "client"; if (state.page === "contacts") render(); else location.hash = "contacts"; },
  "offer-add-client": () => editContact(undefined, "client"),
  "client-account": clientAccount, "settle-sale": settleTicket,
  "drawer-open": () => editDrawer("open"), "drawer-close": () => editDrawer("close"),
  "drawer-withdraw": () => editDrawer("withdraw"), "drawer-classify": () => editDrawer("classify"),
  "count-stock": countStock,
  "new-product": () => editProduct(),
  "edit-product": editProduct, "toggle-product": toggleProduct,
  "product-history": showProductHistory, "product-movements": openProductMovements,
  "new-contact": () => editContact(), "edit-contact": editContact,
  "new-expense": addExpense, expense: showExpense, "cancel-expense": cancelExpense,
  "new-sale": () => { if (dialog.open) dialog.close(); location.hash = "sell"; },
  "new-purchase": () => orderForm("purchase"),
  "new-adjust": () => orderForm("adjust"),
  "cancel-sale": cancelSale, detail: async id => receipt(await api("/api/operations/" + id)),
  print: () => window.print(), "close-dialog": closeDialog, restore,
  "protect-storage": async () => {
    const saved = await navigator.storage?.persist?.();
    toast(saved ? "Stockage persistant activé sur cet appareil." : "Le navigateur gère la conservation. Gardez une sauvegarde.");
  },
  reload: async () => { await refresh(); await render(); }
});

// Sauvegarde : partage du téléphone (WhatsApp, Drive, e-mail) si possible, sinon téléchargement
async function backup() {
  const file = await window.byaLocal.backupAsFile();
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({files: [file]})) {
    try { await navigator.share({files: [file], title: "Sauvegarde " + state.data.settings.shop}); }
    catch (error) {
      if (error.name === "AbortError") return;
      await window.byaLocal.download("/api/backup");
    }
    await api("/api/backup-done", {});
  } else await window.byaLocal.download("/api/backup");
  await refresh();
  if (state.page === "settings" || state.page === "dashboard") await render(true);
  toast("Copie de la boutique créée. Gardez-la en lieu sûr.");
}

function shareCatalog() {
  const wholesale = activeProducts().some(p => p.wholesale && p.stock);
  const text = tariff => catalogMessage(state.data.products, state.data.settings, tariff);
  showDialog("Partager le catalogue", (wholesale ? field("Prix à envoyer", pick("tariff", [["", "Prix de détail"], ["wholesale", "Prix de gros"]], "")) : "") +
    field("Message à envoyer", '<textarea id="catalog-text" rows="12"></textarea>', true) +
    '<div class="actions dialog-actions">' + button("Copier", "copy-catalog") + chatLink("Ouvrir WhatsApp", "#", "primary") + '</div>');
  const editor = dialog.querySelector("textarea"), chat = dialog.querySelector("a.btn");
  const update = () => { chat.href = whatsappLink("", editor.value); };
  editor.value = text("");
  editor.addEventListener("input", update);
  dialog.querySelector('[name="tariff"]')?.addEventListener("change", event => { editor.value = text(event.target.value); update(); });
  update();
}
commands["copy-catalog"] = async () => {
  await navigator.clipboard.writeText(dialog.querySelector("textarea").value);
  toast("Catalogue copié.");
};

let installPrompt = null;
window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); installPrompt = event; });
async function installApp() {
  if (matchMedia("(display-mode: standalone)").matches) { toast("L’application est déjà installée."); return; }
  if (installPrompt) { await installPrompt.prompt(); installPrompt = null; return; }
  showDialog("Installer l’application", '<dl class="howto"><dt>Sur iPhone, avec Safari</dt><dd>Touchez Partager, puis « Sur l’écran d’accueil ».</dd>' +
    '<dt>Sur Android, avec Chrome</dt><dd>Touchez le menu ⋮, puis « Ajouter à l’écran d’accueil » et « Installer ».</dd>' +
    '<dt>Sur ordinateur, avec Chrome ou Edge</dt><dd>Cliquez sur l’icône d’installation à droite de la barre d’adresse.</dd></dl>');
}

document.addEventListener("click", async event => {
  const exportButton = event.target.closest("[data-download]");
  if (exportButton) {
    exportButton.disabled = true;
    try { await window.byaLocal.download(exportButton.dataset.download); }
    catch (error) { toast(error.message, true); }
    finally { exportButton.disabled = false; }
    return;
  }
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const command = commands[control.dataset.action];
  if (!command) return;
  try {
    await command(Number(control.dataset.id));
  } catch (error) {
    toast(error.message, true);
  }
});

menuButton.addEventListener("click", () => {
  const open = menuButton.getAttribute("aria-expanded") === "false";
  setMenu(open);
  if (open) (document.querySelector("#sidebar a[aria-current=page]") || document.querySelector("#sidebar .brand")).focus();
});

document.getElementById("nav-shade").addEventListener("click", () => setMenu(false, true));
document.getElementById("close-menu").addEventListener("click", () => setMenu(false, true));
main.addEventListener("click", event => {
  const preset = event.target.closest("[data-preset]"), dates = event.target.closest("[data-dates]");
  if (dates) {
    const form = dates.closest(".period").querySelector("form");
    form.hidden = !form.hidden;
    dates.setAttribute("aria-expanded", String(!form.hidden));
    if (!form.hidden) form.elements.start.focus();
    return;
  }
  if (preset) {
    const {key} = preset.dataset;
    state.periods[key] = financeRange(preset.dataset.preset);
    void render(true).then(() => main.querySelector('[data-preset="' + preset.dataset.preset + '"][data-key="' + key + '"]')?.focus());
    return;
  }
  const day = event.target.closest("[data-day]");
  if (day) { drawerDay = day.dataset.day; void render(true); return; }
  const theme = event.target.closest("[data-theme-choice]"), kind = event.target.closest("[data-kind]");
  if (theme) {
    window.byaTheme(theme.dataset.themeChoice);
    for (const other of main.querySelectorAll("[data-theme-choice]")) other.setAttribute("aria-pressed", String(other === theme));
  }
  if (kind) {
    state.contactKind = kind.dataset.kind;
    state.contactQuery = "";
    state.contactFilter = "all";
    render(true).then(() => main.querySelector('[data-kind="' + state.contactKind + '"]').focus());
  }
});
document.getElementById("sidebar").addEventListener("click", event => {
  if (event.target.closest("[data-action]")) setMenu(false);
  if (event.target.closest("a")?.hash === location.hash && !document.getElementById("nav-shade").hidden) {
    setMenu(false, true);
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !dialog.open && !document.getElementById("nav-shade").hidden) {
    setMenu(false, true);
  }
});

main.addEventListener("input", event => {
  const form = event.target.form;
  if (form?.id === "settings-form") {
    document.getElementById("preview-shop").textContent = form.elements.shop.value.trim();
    document.getElementById("preview-details").textContent = [form.elements.address.value.trim(), form.elements.phone.value.trim()].filter(Boolean).join(", ");
  }
  if (event.target.id === "contact-search") {
    state.contactQuery = event.target.value;
    document.getElementById("contact-results").innerHTML = contactRows();
  }
  if (event.target.id === "inventory-query") {
    state.inventoryQuery = event.target.value;
    document.getElementById("inventory-results").innerHTML = inventoryRows();
  }
  if (event.target.id === "ticket-search") {
    state.ticketQuery = event.target.value;
    document.getElementById("ticket-results").innerHTML = matchingTickets();
  }
  if (event.target.id === "product-search") {
    state.productQuery = event.target.value;
    document.getElementById("product-results").innerHTML = productRows();
  }
});

main.addEventListener("change", event => {
  const {id, value} = event.target;
  if (id === "inventory-level") {
    state.inventoryLevel = value;
    document.getElementById("inventory-results").innerHTML = inventoryRows();
  }
  const {periodSelect} = event.target.dataset;
  if (periodSelect) {
    if (value === "custom") { event.target.closest(".period").querySelector("form").hidden = false; return; }
    state.periods[periodSelect] = financeRange(value);
    void render(true).then(() => main.querySelector('[data-period-select="' + periodSelect + '"]')?.focus());
  }
  if (id === "drawer-day" && value && event.target.validity.valid) {
    drawerDay = value;
    void render(true);
  }
  if (event.target.form?.id === "replenishment-form") updateReplenishmentSelection(event.target);
  if (id === "finance-kind" || id === "finance-status") {
    state.finance[id === "finance-kind" ? "kind" : "status"] = value;
    document.getElementById("finance-journal").innerHTML = financeJournal(state.finance.report);
    document.getElementById("finance-export").dataset.download = financeExportUrl();
  }
  if (id === "category-filter" || id === "product-status") {
    if (id === "category-filter") state.category = value;
    else state.productStatus = value;
    document.getElementById("product-results").innerHTML = productRows();
  }
  if (id === "contact-filter") {
    state.contactFilter = value;
    document.getElementById("contact-results").innerHTML = contactRows();
  }
  if (id === "stock-filter") {
    state.stockFilter = value;
    render(true).then(() => document.getElementById("stock-filter")?.focus());
  }
});

main.addEventListener("submit", async event => {
  const form = event.target;
  event.preventDefault();
  const fields = new FormData(form);
  if (form.id === "replenishment-form") {
    const selected = new Set(fields.getAll("stock-choice").map(Number));
    const lines = state.replenishment.filter(p => selected.has(p.id));
    if (!lines.length || lines.length > 100) {
      formError(form, "Sélectionnez entre 1 et 100 produits.");
      return;
    }
    const available = new Set(activeProducts().map(p => p.id));
    if (lines.some(line => !available.has(line.id))) {
      formError(form, "Le catalogue a changé. Rechargez la page avant de préparer l’achat.");
      return;
    }
    orderForm("purchase", lines);
  } else if (form.dataset.period) {
    const {start, end} = formObject(fields);
    const diff = (Date.parse(end) - Date.parse(start)) / 86400000;
    if (diff < 0 || diff > 366 || !Number.isFinite(diff)) {
      toast("Choisissez une période de 367 jours maximum, du début à la fin.", true);
      return;
    }
    state.periods[form.dataset.period] = {start, end};
    await render(true);
  } else if (form.id === "settings-form") {
    if (form.querySelector('[type="submit"]').disabled) return;
    form.querySelector('[type="submit"]').disabled = true;
    formError(form, "");
    try {
      state.data.settings = await api("/api/settings", {...formObject(fields), goal: Number(fields.get("goal")) || 0});
      navigation();
      toast("Paramètres enregistrés.");
    } catch (error) {
      formError(form, error.message);
    } finally {
      form.querySelector('[type="submit"]').disabled = false;
    }
  }
});

Object.assign(hooks, {refresh, render, receipt});

// Nouvelle version téléchargée : proposée sans interrompre la saisie
function offerUpdate() {
  if (window.byaUpdate) toast("Une nouvelle version est prête.", false, {label: "Mettre à jour", run: window.byaUpdate, sticky: true});
}
window.addEventListener("bya-update", offerUpdate);
window.addEventListener("hashchange", navigate);
navigate();
guard().then(refresh).then(() => render()).then(offerUpdate).catch(error => {
  main.innerHTML = empty("Impossible d’ouvrir la boutique", error.message, button("Réessayer", "reload"));
});
