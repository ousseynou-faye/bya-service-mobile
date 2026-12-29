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
import {activeProducts, api, askInline, avatar, badge, button, channels, chatLink, closeDialog, commands, currentPeriod, dayOffset, delta, dialog, dialogForm, empty, esc, fcfa, field, figures, financePresets, formError, formHtml, formObject, hasExpired, heading, hooks, icon, initialPeriod, input, journalTypes, leadIcon, link, main, number, paged, paymentField, phone, phoneDisplay, pick, pretty, productName, productStatus, productVisual, queryPeriod, requestKey, row, rows, rowsByDay, searchText, sections, share, shortDate, showDialog, stat, state, stockAlerts, stockCost, stockedProducts, table, td, titlebar, toast} from "./core.js";

const menuControls = [document.getElementById("toggle-menu"), document.getElementById("mobile-menu")];

let menuTrigger = menuControls[0];

function navLink(key, count) {
  return '<a class="nav-link" href="#' + key + '"' + (key === state.page ? ' aria-current="page"' : '') +
    '>' + icon(sections[key][1]) + '<span>' + sections[key][0] + '</span>' +
    (count ? '<span class="nav-count" title="' + count + ' produit(s) à surveiller">' + count + '</span>' : '') + '</a>';
}

function navigation() {
  const count = stockAlerts().length;
  document.getElementById("navigation").innerHTML = ["dashboard", "sell", "cash", "products", "stock", "replenish"]
    .map(key => navLink(key, key === "replenish" ? count : 0)).join("") + '<hr>' + ["reports", "expenses", "contacts"].map(key => navLink(key)).join("");
  document.getElementById("settings-link").innerHTML = navLink("settings");
  const mobileLink = ([page, label, cls = ""]) => '<a href="#' + page + '"' + (cls ? ' class="' + cls + '"' : '') + (page === state.page ? ' aria-current="page"' : '') + '>' +
    icon(sections[page][1]) + '<span>' + label + '</span></a>';
  // Barre du bas : quatre accès, le bouton Menu suit dans index.html
  document.getElementById("mobile-pages").innerHTML = [["dashboard", "Accueil"], ["products", "Produits"], ["sell", "Vendre", "main-link"], ["cash", "Caisse"]].map(mobileLink).join("");
  document.getElementById("brand-name").textContent = state.data.settings.shop;
  document.getElementById("top-shop").textContent = state.data.settings.shop;
  document.getElementById("section-title").textContent = sections[state.page][0];
  document.getElementById("version").textContent = "Version " + state.data.version;
  document.title = sections[state.page][0] + ", " + state.data.settings.shop;
}

// Tickets : tableau sur ordinateur, cartes sur téléphone
function recentSales(items) {
  const totals = day => fcfa(items.filter(s => s.day === day && !s.canceled_at).reduce((sum, s) => sum + s.total, 0));
  return paged("tickets", items, shown => phone.matches && shown.length ? rowsByDay(shown, sale => row({
    lead: sale.contact_name ? avatar(sale.contact_name) : leadIcon("receipt"), title: sale.contact_name || "Client de passage", sub: sale.number + ", " + sale.method,
    value: esc(fcfa(sale.total)), note: saleStatus(sale), action: "detail", id: sale.id}), totals) :
  table(["Ticket", "Date", "Client", "Paiement", "Montant", "Statut", "Actions"], shown, sale =>
    td("<strong>" + esc(sale.number) + "</strong>") + td(esc(pretty(sale.day))) +
    td(esc(sale.contact_name || "Client de passage"), "wrap-cell") + td(esc(sale.method)) +
    td("<strong>" + esc(fcfa(sale.total)) + "</strong>", "numeric") + td(saleStatus(sale)) +
    td(button("Voir", "detail", {id: sale.id, small: true}) +
      (sale.canceled_at ? "" : button("Modifier", "edit-sale", {id: sale.id, small: true, style: "subtle"}))),
    "Aucune vente sur cette période.", "Choisissez une autre période ou enregistrez une vente."));
}

function reminderLink(name, phone, tickets, style, small) {
  return chatLink("Relancer", whatsappLink(phone, reminderMessage({name, tickets, shop: state.data.settings.shop})), style, small);
}

function expectedPayments() {
  const phones = new Map(state.data.contacts.map(c => [c.id, c.phone]));
  showDialog("Paiements attendus", state.data.expected.length ? '<ul class="due-list">' + state.data.expected.map(s => '<li>' + avatar(s.name) +
    '<div><strong>' + esc(s.name) + '</strong><small>' + esc(s.number + ", prévu le " + pretty(s.due)) + '</small></div><div class="due-end"><b>' + esc(fcfa(s.balance)) + '</b>' +
    (s.due < state.data.today ? badge("En retard", "bad") : badge("Aujourd’hui", "warn")) + '</div><div class="actions">' +
    button("Encaisser", "settle-sale", {id: s.id, small: true, style: "primary"}) + reminderLink(s.name, phones.get(s.contact_id), [s], "secondary", true) + '</div></li>').join("") + '</ul>' :
    empty("Aucune échéance à traiter.", "Les tickets avec un reste à payer arrivé à échéance apparaissent ici."));
}

// Période d’une page : choix rapides, puis dates libres
function periodPicker(key) {
  const period = currentPeriod(key);
  const active = Object.keys(financePresets).find(preset => {
    const range = financeRange(preset);
    return range.start === period.start && range.end === period.end;
  });
  return '<div class="period"><div class="chips" role="group" aria-label="Période"><button type="button" class="date-toggle" data-dates aria-expanded="' + !active + '" aria-label="Choisir les dates">' + icon("calendar") + '</button>' +
    Object.entries(financePresets).map(([preset, label]) =>
      '<button type="button" data-preset="' + preset + '" data-key="' + key + '" aria-pressed="' + (preset === active) + '">' + label + '</button>').join("") + '</div>' +
    '<form class="toolbar" data-period="' + key + '"' + (active ? ' hidden' : '') + '>' +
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
  revealChoice();
});

function drawerPanel(view) {
  const {day, session, expected, unknown, history, withdrawals} = view;
  const closed = session?.closed;
  const channels = closed?.channels || view.channels;
  const actions = closed ? "" : session ? button("Enregistrer un retrait", "drawer-withdraw") +
    button("Clôturer la caisse", "drawer-close", {style: "primary"}) : button("Ouvrir la caisse", "drawer-open", {style: "primary"});
  const amounts = session ? figures([stat("Fonds du matin", fcfa(session.opening), "Espèces au début de la journée"),
    stat("Espèces attendues", unknown.length ? "À vérifier" : fcfa(closed?.expected ?? expected), "Dans le tiroir", {tone: "lead"}),
    ...(closed ? [stat("Espèces comptées", fcfa(closed.counted), "À la clôture"),
      stat("Écart de caisse", fcfa(closed.gap), closed.reason || "Comptage conforme", {tone: closed.gap ? "bad" : ""})] : [])]) : "";
  return '<section class="panel drawer-day" data-panel="day">' + titlebar("Journée de caisse", pretty(day),
    badge(closed ? "Clôturée" : session ? "Ouverte" : "À ouvrir", closed ? "" : session ? "good" : "warn")) +
    (session ? amounts : '<div class="drawer-start"><div><h3>Combien d’espèces ce matin ?</h3><p>Indiquez les espèces présentes dans le tiroir au début de cette journée.</p></div>' +
      actions + '</div>') +
    '<div class="toolbar">' + field("Consulter une date", input("drawer-day", day, 'type="date" id="drawer-day" max="' + state.data.today + '"')) +
    (history.length ? field("Historique des clôtures", pick("drawer-history", [["", "Choisir une clôture"],
      ...history.map(d => [d, pretty(d)])], closed ? day : "", 'id="drawer-history"')) : "") +
    (session && actions ? '<div class="actions">' + actions + '</div>' : '') + '</div>' +
    (unknown.length ? '<p class="form-note">' + unknown.length + ' opération(s) sans moyen de paiement. ' +
      button("Préciser le paiement", "drawer-classify", {small:true}) + '</p>' : "") +
    (session ? '<details open><summary>Récapitulatif par moyen de paiement</summary>' +
      table(["Moyen", "Ventes", "Achats", "Dépenses", "Retraits", "Annulations (+/−)"], channels,
        r => td(esc(r.method)) + [r.sales, r.purchases, r.expenses, r.withdrawals, r.reversals].map(n => td(esc(fcfa(n)), "numeric")).join(""), "") + '</details>' : "") +
    (withdrawals.length ? '<details><summary>Retraits de la journée</summary>' + table(["Motif", "Moyen", "Montant"], withdrawals,
      w => td(esc(w.note)) + td(esc(w.method)) + td(esc(fcfa(w.amount))), "") + '</details>' : "") + '</section>';
}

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
    fields = field("Opération", pick("entry", unknown.map((e,i) => [i, journalTypes[e.kind] + " #" + e.id + " · " +
      (e.label || "") + " · " + fcfa(e.amount)]), 0)) + paymentField("Moyen utilisé");
  } else {
    if (unknown.length) return editDrawer("classify");
    title = "Clôturer la caisse";
    fields = '<p class="field full">Espèces attendues dans le tiroir : <strong>' + esc(fcfa(expected)) + '</strong></p>' +
      amount("Espèces réellement comptées", "counted") + '<output class="count-gap" aria-live="polite"></output>' +
      note("Explication en cas d’écart", "reason", false);
  }
  const form = dialogForm({title: title + " · " + pretty(day), fields, label: title, message: "Journée de caisse actualisée.",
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
  return heading("Caisse et tickets", "",
    button("Nouvelle vente", "new-sale", {style: "primary", icon: "cart", wide: true})) +
    viewPicker("cash") + drawerPanel(currentDrawer) +
    '<div data-panel="tickets">' + periodPicker("cash") + figures([stat("Encaissé", fcfa(report.collected), "Remboursements déduits", {tone: "lead"}),
      stat("Tickets", number.format(report.sale_count), "Hors annulations"), stat("Articles vendus", number.format(report.units_sold)),
      stat("Panier moyen", report.sale_count ? fcfa(report.revenue / report.sale_count) : "—")]) +
    '<div class="filters single">' + searchBox("ticket-search", state.ticketQuery, "Ticket, client ou paiement") +
    '</div><div id="ticket-results" class="list-panel">' + matchingTickets() + '</div></div>';
}

function productRows() {
  const query = searchText(state.productQuery.trim());
  const items = state.data.products.filter(p =>
    (state.productStatus === "all" || Boolean(p.active) === (state.productStatus === "active")) &&
    (!state.category || p.category === state.category) &&
    searchText(p.name + " " + p.sku).includes(query));
  if (!items.length) return state.data.products.length
    ? empty("Aucun produit ne correspond.", "Modifiez la recherche ou les filtres.")
    : empty("Votre catalogue est vide", "Ajoutez votre premier savon ou produit cosmétique.", button("Ajouter un produit", "new-product", {style: "primary", icon: "plus"}));
  return '<ul class="catalog">' + items.map(p => '<li><button type="button" class="catalog-card" data-action="product-history" data-id="' + p.id + '">' +
    productVisual(p) + '<span class="catalog-text"><strong>' + esc(p.name) + '</strong><small>' + esc(p.sku) + '</small></span>' +
    '<span class="catalog-price">' + esc(fcfa(p.price)) + (p.wholesale ? '<small>Gros : ' + esc(fcfa(p.wholesale)) + '</small>' : '') + '</span><span class="catalog-stock"><span>' + (p.active ? number.format(p.stock) + (p.pack ? ' possibles' : ' en stock') : '') + '</span>' +
    (p.active && p.stock > p.threshold && !p.pack && !hasExpired(p) ? '' : productStatus(p)) + '</span></button></li>').join("") + '</ul>';
}

function renderProducts() {
  const categories = [...new Set([...state.data.categories, ...state.data.products.map(p => p.category)])]
    .filter(c => c === state.category || state.data.products.some(p => p.category === c));
  const active = activeProducts();
  return heading("Produits", active.length + (active.length > 1 ? " produits au catalogue" : " produit au catalogue"),
    (active.some(p => p.stock) ? button("Partager", "share-catalog", {icon: "share"}) : "") + button("Ajouter un produit", "new-product", {style: "primary", icon: "plus"})) +
    '<div class="filters"><label class="search-field">' + icon("search") + '<input id="product-search" type="search" placeholder="Nom ou référence" aria-label="Rechercher un produit" value="' + esc(state.productQuery) + '"></label>' +
    pick("category-filter", [["", "Toutes les catégories"], ...categories.map(c => [c, c])], state.category, 'id="category-filter" aria-label="Catégorie"') +
    pick("product-status", [["active", "Produits actifs"], ["archived", "Archivés"], ["all", "Tous"]], state.productStatus, 'id="product-status" aria-label="Statut"') +
    '</div><div id="product-results">' + productRows() + '</div>';
}

function renderReplenishment(items) {
  const shortages = items.filter(p => p.stock === 0).length;
  const total = items.reduce((units, p) => units + p.quantity, 0);
  const actions = items.length ? link("Exporter la liste", "/api/replenishment/export", "secondary", "download") : "";
  const intro = heading("À commander", "Cochez les produits à commander pour préparer l’achat.", actions);
  if (!items.length) {
    return intro + '<section class="panel">' + empty("Aucun produit à commander",
      activeProducts().length ? "Tous les produits actifs sont au-dessus de leur seuil." : "Ajoutez vos premiers produits au catalogue.") +
      '<div class="actions centered-actions">' + link("Ouvrir le catalogue", "#products", "secondary") + '</div></section>';
  }
  return intro + figures([stat("Produits à suivre", number.format(items.length), "Au seuil ou en rupture"),
    stat("Ruptures", number.format(shortages), "Plus aucun stock", {tone: shortages ? "bad" : ""}), stat("Unités suggérées", number.format(total), "Modifiables dans l’achat")]) +
    '<form class="panel replenishment-form" id="replenishment-form">' +
    titlebar("Liste d’achat", "Cible indicative par produit égale à deux fois le seuil, avec un minimum d’une unité.") +
    '<div class="replenishment-toolbar"><label class="stock-choice"><input type="checkbox" id="select-stock-all">Tout sélectionner</label>' +
    '<span id="stock-choice-count" role="status">0 produit sélectionné</span></div>' +
    (phone.matches ? '<ul class="rows">' + items.map(p => '<li><label class="row pick-row"><input class="stock-check" type="checkbox" name="stock-choice" value="' + p.id + '" aria-label="' + esc("Sélectionner " + p.name) + '">' + productVisual(p) +
      '<span class="row-main"><strong>' + esc(p.name) + '</strong><small>' + (p.stock ? number.format(p.stock) + " en stock, " + autonomy(p) : "Rupture de stock") + '</small></span><span class="row-end"><b>' + number.format(p.quantity) + '</b><small>à commander</small></span></label></li>').join("") + '</ul>' :
    table(["Produit", "État", "Stock", "Autonomie", "Seuil", "À commander"], items, p =>
      td('<label class="pick-product"><input class="stock-check" type="checkbox" name="stock-choice" value="' + p.id +
        '" aria-label="Sélectionner ' + esc(p.name + ', ' + p.sku) + '">' + productName(p) + '</label>') +
      td(p.stock ? badge("Stock bas", "warn") : badge("Rupture", "bad")) +
      td(number.format(p.stock), "numeric") + td(autonomy(p), "numeric") + td(number.format(p.threshold), "numeric") +
      td('<strong class="suggested-quantity">' + number.format(p.quantity) + '</strong>', "numeric"), "Aucun produit.")) +
    '<div class="form-error" role="alert" hidden></div><div class="replenishment-footer">' +
    '<p class="inline-help">Vérifiez le fournisseur, les quantités et les coûts avant d’enregistrer.</p>' +
    '<button type="submit" class="btn primary" disabled>' + icon("box") + 'Préparer l’achat</button></div></form>';
}

// Jours de stock restants au rythme des ventes des 30 derniers jours
function autonomy(p) {
  const {days} = state.data.forecast[p.id];
  return days === null ? '<span class="muted">Pas de vente récente</span>' : !p.stock ? '<span class="muted">0 jour</span>' : "≈ " + number.format(days) + (days > 1 ? " jours" : " jour");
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
    if (current()) showDialog("Fiche produit", empty("La fiche n’a pas pu être chargée.", error.message) +
      '<div class="actions centered-actions">' + button("Réessayer", "product-history", {id}) + '</div>', true);
  }
}

const partsText = parts => parts.map(c => c.quantity + " × " + (state.data.products.find(p => p.id === c.product_id)?.name || "Produit")).join(", ");

function renderProductHistory({product, sales, movements}) {
  const cost = product.average / 100, gain = product.price - cost, {days} = state.data.forecast[product.id] || {}, lots = product.lots || [];
  const dated = lots.reduce((sum, lot) => sum + lot.quantity, 0), today = state.data.today;
  showDialog("Fiche produit", '<div class="product-hero">' + productVisual(product) + '<div><h3>' + esc(product.name) + '</h3><p>' + esc(product.category + ", réf. " + product.sku) + '</p>' +
    productStatus(product) + '</div></div>' +
    figures([stat("Prix de vente", fcfa(product.price), cost ? "Marge " + fcfa(gain) + (product.price ? " (" + Math.round(gain / product.price * 100) + " %)" : "") : "Coût d’achat à renseigner", {tone: "lead"}),
      ...(product.wholesale ? [stat("Prix de gros", fcfa(product.wholesale), cost ? "Marge " + fcfa(product.wholesale - cost) : "")] : []),
      stat(product.pack ? "Packs possibles" : "En stock", number.format(product.stock), product.pack ? "Selon le stock des produits" : days == null || !product.stock ? "Seuil d’alerte : " + number.format(product.threshold) : "Environ " + number.format(days) + " jours de vente"),
      stat("Vendus en 30 jours", number.format(sales.units), sales.last_day ? "Dernière vente le " + pretty(sales.last_day) : "Aucune vente récente")]) +
    '<div class="actions product-actions">' + (product.active && product.stock ? button("Vendre", "sell-product", {id: product.id, style: "primary", icon: "cart"}) : "") +
    button("Modifier", "edit-product", {id: product.id, icon: "edit"}) + (product.active && !product.pack ? button("Compter le stock", "count-stock", {id: product.id, icon: "stack"}) : "") +
    button(product.active ? "Archiver" : "Réactiver", "toggle-product", {id: product.id, style: "subtle"}) + '</div>' +
    (product.pack ? titlebar("Contenu du pack") + rows(product.components.map(c => {
      const part = state.data.products.find(p => p.id === c.product_id);
      return row({lead: productVisual(part), title: c.quantity + " × " + part.name, sub: number.format(part.stock) + " en stock", value: esc(fcfa(part.price * c.quantity)), action: "product-history", id: part.id});
    })) : titlebar("Dates de péremption", product.stock > dated ? number.format(product.stock - dated) + (product.stock - dated > 1 ? " unités sans date" : " unité sans date") : "",
        product.stock ? button(lots.length ? "Modifier" : "Ajouter", "edit-lots", {id: product.id, style: "subtle", small: true}) : "") +
      (lots.length ? rows(lots.map(lot => row({title: pretty(lot.expiry), sub: number.format(lot.quantity) + (lot.quantity > 1 ? " unités" : " unité"), note: expiryBadge(lot, today)}))) : '<p class="quiet">Aucune date enregistrée. Vous pouvez l’indiquer lors d’un achat.</p>') +
      titlebar("Derniers mouvements", "", button("Tout voir", "product-movements", {id: product.id, style: "subtle", small: true})) +
      table(["Date", "Mouvement", "Quantité", "Stock"], movements, movement =>
        td(button(shortDate.format(new Date(movement.day)), "detail", {id: movement.operation_id, style: "text"})) + td(esc(channels[movement.kind]), "wrap-cell") + td(change(movement.delta), "numeric") + td(number.format(movement.balance), "numeric"),
        "Aucun mouvement pour ce produit.", "", {compact: true})), true);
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
  const {units, cost, retail, zeroCost} = stockTotals(state.data.products);
  return figures([stat("Articles en stock", number.format(units), "", {tone: "lead"}), stat("Valeur d’achat", stockCost(cost), "Au coût moyen"),
    stat("Valeur de vente", fcfa(retail), "Au tarif actuel")]) +
    (zeroCost ? '<p class="notice">' + number.format(zeroCost) + (zeroCost === 1 ? ' produit en stock n’a pas de coût d’achat.' : ' produits en stock n’ont pas de coût d’achat.') + ' La marge affichée est donc trop élevée.</p>' : '') +
    (state.data.expiring.length ? '<p class="notice">' + button(number.format(state.data.expiring.length) + (state.data.expiring.length > 1 ? " lots périmés ou bientôt périmés" : " lot périmé ou bientôt périmé"), "expiring-list", {style: "text"}) + '</p>' : '');
}

function inventoryRows() {
  const query = searchText(state.inventoryQuery.trim());
  const order = {empty: 0, low: 1, available: 2};
  const items = stockedProducts().filter(p => (!state.inventoryLevel || stockLevel(p) === state.inventoryLevel) &&
    searchText(p.name + " " + p.sku).includes(query)).sort((a, b) => order[stockLevel(a)] - order[stockLevel(b)]);
  const filtered = Boolean(query || state.inventoryLevel);
  const totals = filtered && items.length ? stockTotals(items) : null;
  return (totals ? '<p class="inventory-subtotal">Sélection · ' + number.format(items.length) + ' réf. · ' +
    number.format(totals.units) + ' unité(s) · ' + stockCost(totals.cost) + ' au coût d’achat</p>' : '') +
    (phone.matches && items.length ? rows(items.map(p => row({lead: productVisual(p), title: p.name, sub: stockCost(BigInt(p.average) * BigInt(p.stock)) + ", seuil " + number.format(p.threshold),
      value: number.format(p.stock), note: stockLevel(p) === "available" ? stockGauge(p) : productStatus(p), action: "product-history", id: p.id}))) : table(["Produit", "Stock restant", "Seuil", "Valeur au coût", "État", "Actions"], items, p =>
      td(productName(p)) + td('<strong class="inventory-qty">' + number.format(p.stock) + '</strong>' + stockGauge(p), "numeric") +
      td(number.format(p.threshold), "numeric") + td(stockCost(BigInt(p.average) * BigInt(p.stock)), "numeric") +
      td(productStatus(p)) + td('<div class="actions">' + button("Compter", "count-stock", {id: p.id, small: true}) +
        button("Fiche", "product-history", {id: p.id, small: true, style: "subtle"}) + '</div>'),
      filtered ? "Aucun produit ne correspond à cette sélection." : "Aucun produit actif.",
      filtered ? "Modifiez la recherche ou choisissez « Tous les états »." : "Ajoutez un produit pour commencer."));
}

// Jauge du stock : pleine à deux fois le seuil d’alerte, colorée selon l’état
function stockGauge(p) {
  const max = Math.max(1, p.threshold * 2);
  return '<progress class="stock-gauge ' + stockLevel(p) + '" max="' + max + '" value="' + Math.min(p.stock, max) +
    '" aria-label="Niveau de stock"></progress>';
}

const purchaseStatus = item => item.canceled_at ? badge("Annulé", "bad") : item.balance ? badge("À payer " + fcfa(item.balance), "warn") : badge("Payé", "good");

function renderStock(movements, report) {
  const products = new Map(state.data.products.map(p => [p.id, p]));
  return heading("Achats et stock", "", button("Enregistrer un achat", "new-purchase", {style: "primary", icon: "plus", short: "Achat"}) +
      button("Ajuster le stock", "new-adjust", {icon: "stack", short: "Ajuster"})) + viewPicker("stock") +
    '<div data-panel="inventory">' + stockOverview() + '<div class="filters pair">' + searchBox("inventory-query", state.inventoryQuery, "Rechercher") +
      pick("inventory-level", [["", "Tous les états"], ["empty", "Rupture"], ["low", "Stock bas"], ["available", "Disponible"]], state.inventoryLevel, 'id="inventory-level" aria-label="État du stock"') +
      '</div><div id="inventory-results" class="list-panel">' + inventoryRows() + '</div></div>' +
    '<div data-panel="purchases">' + periodPicker("stock") + '<div class="list-panel">' + paged("purchases", report.purchases, shown => phone.matches && shown.length ? rowsByDay(shown, item => row({lead: leadIcon("stack"),
        title: item.contact_name || "Sans fournisseur", sub: item.number + (item.method ? ", " + item.method : ""), value: esc(fcfa(item.total)), note: purchaseStatus(item), action: "detail", id: item.id})) :
      table(["Référence", "Date", "Fournisseur", "Montant", "Statut", "Actions"], shown, item => td("<strong>" + esc(item.number) + "</strong>") + td(esc(pretty(item.day))) +
        td(esc(item.contact_name || "—"), "wrap-cell") + td(esc(fcfa(item.total)), "numeric") + td(purchaseStatus(item)) + td(button("Voir", "detail", {id: item.id, small: true})),
        "Aucun achat sur cette période.", "Choisissez une autre période ou enregistrez un achat.")) + '</div></div>' +
    '<div data-panel="movements"><div class="filters single">' + pick("stock-filter", [["", "Tous les produits"], ...state.data.products.filter(p => !p.pack).map(p => [p.id, p.name])], state.stockFilter, 'id="stock-filter" aria-label="Produit"') +
      '</div><div class="list-panel">' + paged("movements", movements, shown => phone.matches && shown.length ? rowsByDay(shown, m => row({lead: productVisual(products.get(m.product_id)), title: m.name,
        sub: channels[m.kind], value: change(m.delta), note: '<small>reste ' + number.format(m.balance) + '</small>', action: "detail", id: m.operation_id})) :
      table(["Date", "Produit", "Mouvement", "Quantité", "Stock après", "Actions"], shown, m => td(esc(pretty(m.day))) + td(esc(m.name), "wrap-cell") + td(esc(channels[m.kind])) +
        td(change(m.delta), "numeric") + td(number.format(m.balance), "numeric") + td(button("Détail", "detail", {id: m.operation_id, small: true, style: "subtle"})), "Aucun mouvement de stock.")) + '</div></div>';
}

function renderContacts() {
  const kind = state.contactKind, client = kind === "client";
  return heading(client ? "Clients" : "Fournisseurs", "",
    (client ? button("Offre WhatsApp", "whatsapp-offer", {icon: "chat"}) : "") + button(client ? "Ajouter un client" : "Ajouter un fournisseur", "new-contact", {style: "primary", icon: "plus"})) +
    '<div class="segments" role="group" aria-label="Type de contact">' + [["client", "Clients"], ["supplier", "Fournisseurs"]].map(([key, label]) =>
      '<button type="button" data-kind="' + key + '" aria-pressed="' + (key === kind) + '">' + label + '</button>').join("") + '</div>' +
    '<div class="filters"><label class="search-field">' + icon("search") + '<input id="contact-search" type="search" placeholder="Nom ou téléphone" aria-label="Rechercher un contact" value="' + esc(state.contactQuery) + '"></label>' +
    (client ? pick("contact-filter", [["all", "Tous les clients"], ["open", "Avec un reste à payer"], ["loyal", "Fidèles (5 achats et plus)"], ["dormant", "À relancer (45 jours sans achat)"]],
      state.contactFilter, 'id="contact-filter" aria-label="Afficher"') : "") + '</div><div id="contact-results">' + contactRows() + '</div>';
}

function contactRows() {
  const kind = state.contactKind, filter = state.contactFilter, stats = state.data.clients;
  const query = searchText(state.contactQuery).trim();
  const digits = /^[+\d\s().-]+$/.test(query) ? query.replace(/\D/g, "") : "";
  const items = state.data.contacts.filter(c => c.kind === kind &&
    (kind !== "client" || filter === "all" || (filter === "open" ? state.data.balances[c.id] > 0 : stats[c.id]?.segment === filter)) &&
    (!query || searchText(c.name).includes(query) || (digits && (c.phone || "").replace(/\D/g, "").includes(digits))));
  if (!items.length) return empty(kind === "client" ? "Aucun client trouvé." : "Aucun fournisseur trouvé.",
    query || filter !== "all" ? "Modifiez la recherche ou le filtre." : "Ajoutez un premier contact pour suivre ses achats.", button(kind === "client" ? "Ajouter un client" : "Ajouter un fournisseur", "new-contact", {style: "primary", icon: "plus"}));
  return '<ul class="people">' + items.map(c => {
    const row = stats[c.id], due = state.data.balances[c.id] || 0;
    const summary = kind === "client" ? (row ? '<span class="person-total"><b>' + esc(fcfa(row.total)) + '</b><small>' + number.format(row.count) + (row.count > 1 ? " achats" : " achat") +
      '<span>, dernier le ' + esc(shortDate.format(new Date(row.last))) + '</span></small></span>' : '<span class="person-total"><small>Aucun achat</small></span>') : '';
    return '<li><button type="button" data-action="' + (kind === "client" ? "client-account" : "supplier-account") + '" data-id="' + c.id + '">' + avatar(c.name) +
      '<span class="person-name"><strong>' + esc(c.name) + '</strong><small>' + esc([phoneDisplay(c.phone), c.note].filter(v => v && v !== "—").join(", ") || "Téléphone à renseigner") + '</small></span>' +
      '<span class="person-tags">' + (due ? badge((kind === "client" ? "Doit " : "À payer ") + fcfa(due), "warn") : "") + (c.wholesale ? badge("Gros") : "") + (row?.segment === "loyal" ? badge("Fidèle", "good") : row?.segment === "dormant" ? badge("À relancer") : "") + '</span>' + summary + '</button></li>';
  }).join("") + '</ul>';
}

function renderExpenses(report) {
  indexExpenses(report);
  const totals = day => fcfa(report.expenses.filter(e => e.day === day && !e.canceled_at).reduce((sum, e) => sum + e.amount, 0));
  return heading("Dépenses", "", button("Ajouter une dépense", "new-expense", {style: "primary", icon: "plus"})) + periodPicker("expenses") +
    figures([stat("Total de la période", fcfa(report.expenses_total), "Hors achats de produits", {tone: "lead"}),
      ...report.expense_categories.slice(0, 3).map(([category, amount]) => stat(category, fcfa(amount), Math.round(amount / report.expenses_total * 100) + " % des dépenses"))]) +
    '<div class="list-panel">' + paged("expenses", report.expenses, shown => phone.matches && shown.length ? rowsByDay(shown, expenseRow, totals) :
      table(["Date", "Catégorie", "Libellé", "Paiement", "Montant", "Statut", "Actions"], shown, item => td(esc(pretty(item.day))) + td("<strong>" + esc(item.category) + "</strong>") + td(esc(item.note), "wrap-cell") +
        td(esc(item.method || "—")) + td(esc(fcfa(item.amount)), "numeric") + td(item.canceled_at ? badge("Annulée", "bad") : badge("Validée", "good")) + td(button("Voir", "expense", {id: item.id, small: true})),
        "Aucune dépense sur cette période.", "Transport, emballage, loyer : notez-les pour connaître votre vrai résultat.")) + '</div>';
}

const expenseRow = item => row({lead: leadIcon("wallet"), title: item.category, sub: item.note, value: esc(fcfa(item.amount)), note: item.canceled_at ? badge("Annulée", "bad") : "", action: "expense", id: item.id});

let expenseIndex = new Map();
function indexExpenses(report) { expenseIndex = new Map(report.expenses.map(e => [e.id, e])); }

function showExpense(id) {
  const item = expenseIndex.get(id);
  const line = (label, value) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>';
  showDialog("Dépense", '<p class="big">' + esc(fcfa(item.amount)) + '</p><dl class="ledger wide">' + line("Catégorie", item.category) + line("Date", pretty(item.day)) + line("Payé depuis", item.method || "Non précisé") +
    line("Statut", item.canceled_at ? "Annulée" : "Validée") + '</dl><p class="expense-note">' + esc(item.note) + '</p>' +
    (item.canceled_at ? "" : '<div class="actions dialog-actions">' + button("Annuler la dépense", "cancel-expense", {id, style: "danger"}) + '</div>'));
}

function financeJournal(report) {
  const {kind, status} = state.finance;
  const entries = report.journal.filter(entry => (!kind || entry.kind === kind) && (!status || entry.status === status));
  const symbols = {sale: "cart", purchase: "stack", expense: "wallet", withdrawal: "arrow", settlement: "check", payout: "stack", refund: "clock"};
  return paged("journal", entries, shown => phone.matches && shown.length ? rowsByDay(shown, entry => row({lead: leadIcon(symbols[entry.kind]), title: journalTypes[entry.kind] + (entry.party ? ", " + entry.party : ""),
    sub: entry.number + (entry.method ? ", " + entry.method : ""), value: '<span class="change ' + (entry.flow > 0 ? "in" : "out") + '">' + esc((entry.flow > 0 ? "+" : "") + fcfa(entry.flow)) + '</span>',
    note: entry.status === "canceled" ? badge("Annulée", "bad") : entry.flow !== entry.amount && entry.kind === "sale" ? '<small>sur ' + esc(fcfa(entry.amount)) + '</small>' : "",
    action: entry.kind === "withdrawal" ? "" : entry.kind === "expense" ? "expense" : "detail", id: entry.id})) : table(["Date", "Opération", "Contact ou catégorie", "Montant", "Impact sur le flux", "Statut", "Actions"], shown, entry => {
    const canceled = entry.status === "canceled";
    const action = entry.kind === "withdrawal" ? "" : entry.kind === "expense" ? button("Détail", "expense", {id: entry.id, small: true, style: "subtle"}) : button("Détail", "detail", {id: entry.id, small: true, style: "subtle"});
    return td(esc(pretty(entry.day))) + td('<strong>' + esc(journalTypes[entry.kind] + ' · ' + entry.number) + '</strong>' +
      (entry.note ? '<span class="item-sub">' + esc(entry.note) + '</span>' : ''), "wrap-cell") +
      td(esc(entry.party || "—") + (entry.method ? '<span class="item-sub">' + esc(entry.method) + '</span>' : ''), "wrap-cell") +
      td(esc(fcfa(entry.amount)), "numeric") + td(esc((entry.flow > 0 ? "+" : "") + fcfa(entry.flow)), "numeric") +
      td(canceled ? badge("Annulée", "bad") : badge(entry.kind === "purchase" ? "Validé" : "Validée", "good")) + td(action);
  }, "Aucune opération pour ces filtres.", "Modifiez la période, le type ou le statut pour élargir la recherche."));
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
  const line = (label, value, cls = "") => '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>';
  const best = Math.max(...detail.weekdays), products = new Map(state.data.products.map(p => [p.id, p]));
  return heading("Finances", pretty(period.start) + " au " + pretty(period.end), button("Imprimer le bilan", "print-report", {icon: "print", short: "Imprimer"}) +
      button("Ajouter une dépense", "new-expense", {style: "primary", icon: "plus", short: "Dépense"})) +
    periodPicker("reports") + viewPicker("reports") +
    '<div data-panel="summary">' + figures([stat("Ventes", fcfa(report.revenue), "", {tone: "lead", delta: delta(report.revenue, before.revenue)}),
      stat("Marge brute", fcfa(report.gross_margin), "", {delta: delta(report.gross_margin, before.margin)}),
      stat("Dépenses", fcfa(report.expenses_total), "", {delta: delta(report.expenses_total, before.expenses, false)}),
      stat("Résultat estimé", fcfa(report.result), "", {tone: report.result < 0 ? "bad" : "", delta: delta(report.result, before.result)})]) +
    (before.revenue || before.expenses ? '<p class="figures-note">Évolution par rapport à la période du ' + esc(pretty(before.start) + " au " + pretty(before.end)) + '</p>' : '') +
    '<section class="panel">' + titlebar("Ventes sur la période", report.sale_count + (report.sale_count > 1 ? " tickets" : " ticket") + (report.sale_count ? ", panier moyen de " + fcfa(report.revenue / report.sale_count) : "")) +
      columns(bucket(report.series), "Ventes en FCFA") + '</section>' +
    '<div class="split"><section class="panel">' + titlebar("Du chiffre d’affaires au résultat") + '<dl class="ledger wide">' +
      line("Ventes avant remise", fcfa(report.gross_sales)) + line("Remises accordées", minus(report.discounts)) + line("Coût des produits vendus", minus(report.cost_of_sales)) +
      line("Marge brute", fcfa(report.gross_margin), "sum") + line("Dépenses", minus(report.expenses_total)) + line("Résultat estimé", fcfa(report.result), "sum total") + '</dl></section>' +
    '<section class="panel">' + titlebar("Argent encaissé et dépensé") + '<ul class="shares">' + (income.map(([method, amount]) => '<li><span>' + esc(method) + '</span><b>' + esc(fcfa(amount)) + '</b>' + share(amount, incomeTotal) + '</li>').join("") ||
      '<li class="quiet">Aucun encaissement sur cette période.</li>') + '</ul><dl class="ledger wide">' + line("Total encaissé", fcfa(report.collected), "sum") + line("Achats payés", minus(report.purchases_paid)) +
      line("Dépenses", minus(report.expenses_total)) + line("Retraits", minus(report.withdrawals_total)) + line("Mouvement net", fcfa(report.net_flow), "sum total") + '</dl>' +
      (state.data.owed.length ? '<p class="quiet">' + button("Dettes fournisseurs : " + fcfa(state.data.owed.reduce((sum, o) => sum + o.balance, 0)), "owed-list", {style: "text"}) + '</p>' : '') + '</section></div></div>' +
    '<div data-panel="analysis"><section class="panel">' + titlebar("Rentabilité par produit", "Marge après remises, du produit le plus rentable au moins rentable") +
      paged("profit", detail.products, shown => phone.matches && shown.length ? rows(shown.map(p => row({lead: productVisual(products.get(p.id)), title: p.name, sub: number.format(p.units) + (p.units > 1 ? " vendus" : " vendu") + ", " + fcfa(p.revenue),
          value: esc(fcfa(p.margin)), note: p.rate === null ? "" : '<small>marge ' + p.rate + ' %</small>', action: "product-history", id: p.id}))) :
        table(["Produit", "Vendus", "Ventes", "Marge", "Taux"], shown, p => td(productName(products.get(p.id)), "wrap-cell") + td(number.format(p.units), "numeric") +
          td(esc(fcfa(p.revenue)), "numeric") + td('<strong>' + esc(fcfa(p.margin)) + '</strong>', "numeric") + td(p.rate === null ? "—" : p.rate + " %", "numeric"), "Aucune vente sur la période.")) + '</section>' +
    '<div class="split"><section class="panel">' + titlebar("Ventes par jour de la semaine") + '<ul class="shares">' + ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"].map((name, i) =>
      '<li><span>' + name + '</span><b>' + esc(fcfa(detail.weekdays[i])) + '</b><span class="track' + (best && detail.weekdays[i] === best ? " best" : "") + '"><i data-w="' + (best ? detail.weekdays[i] / best * 100 : 0).toFixed(1) + '"></i></span></li>').join("") + '</ul></section>' +
    '<section class="panel">' + titlebar("Meilleurs clients") + (detail.clients.length ? '<ol class="ranking">' + detail.clients.map(c => '<li><button type="button" data-action="client-account" data-id="' + c.id + '">' + avatar(c.name) +
      '<span><strong>' + esc(c.name) + '</strong><small>' + number.format(c.count) + (c.count > 1 ? " achats" : " achat") + '</small></span><b>' + esc(fcfa(c.total)) + '</b></button></li>').join("") + '</ol>' :
      '<p class="quiet">Aucune vente liée à un client.</p>') + (detail.walkin ? '<p class="quiet">Clients de passage : ' + esc(fcfa(detail.walkin)) + '</p>' : '') + '</section></div>' +
    '<section class="panel">' + titlebar("Dépenses par catégorie") + '<ul class="shares">' + (report.expense_categories.map(([category, amount]) => '<li><span>' + esc(category) + '</span><b>' + esc(fcfa(amount)) + '</b>' + share(amount, report.expenses_total) + '</li>').join("") ||
      '<li class="quiet">Aucune dépense sur cette période.</li>') + '</ul></section></div>' +
    '<section class="panel table-panel" data-panel="journal">' + titlebar("Journal financier", "", link("Exporter", financeExportUrl(), "secondary small", "download").replace('<button', '<button id="finance-export"')) +
    '<div class="filters two">' + pick("finance-kind", [["", "Tous les types"], ...Object.entries(journalTypes)], kind, 'id="finance-kind" aria-label="Type d’opération"') +
    pick("finance-status", [["", "Tous les statuts"], ["valid", "Validées"], ["canceled", "Annulées"]], status, 'id="finance-status" aria-label="Statut"') + '</div>' +
    '<div id="finance-journal" aria-live="polite">' + financeJournal(report) + '</div></section>';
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
  return heading("Paramètres", "") +
    '<section class="panel">' + titlebar("Votre boutique", "Ces informations figurent sur vos tickets.") +
    '<div class="identity"><form class="form-grid" id="settings-form">' + field("Nom de la boutique", input("shop", values.shop, 'required maxlength="100"'), true) +
    field("Téléphone", input("phone", values.phone, 'type="tel" maxlength="50"')) + field("Adresse", input("address", values.address, 'maxlength="200"')) +
    field("Objectif de ventes par mois (FCFA)", input("goal", values.goal || "", 'type="number" min="0" max="1000000000" step="1" inputmode="numeric" placeholder="Ex. 500000"'), true) +
    '<div class="form-error" role="alert" hidden></div><div class="form-footer"><button type="submit" class="btn primary">Enregistrer</button></div></form>' +
    '<figure class="ticket-preview"><figcaption>Aperçu du ticket</figcaption>' +
    '<div class="paper"><strong id="preview-shop">' + esc(values.shop) + '</strong><span id="preview-details">' +
    esc([values.address, values.phone].filter(Boolean).join(", ")) + '</span><hr><span>2 × Savon karité pur</span><span>3 000 FCFA</span></div></figure></div></section>' +
    '<div class="split"><section class="panel" id="backup-panel">' + titlebar("Sauvegarde", "Vos données sont uniquement sur cet appareil. Gardez une copie ailleurs chaque semaine.") +
    '<p class="backup-state ' + (backup.last && (backup.days < 7 || !backup.pending) ? "good" : "warn") + '">' + icon(backup.last ? "shield" : "alert") + '<span><strong>' + (backup.last ? "Dernière copie le " + esc(pretty(backup.last)) : "Aucune copie enregistrée") + '</strong><small>' +
    (backup.pending ? number.format(backup.pending) + (backup.pending > 1 ? " opérations" : " opération") + (backup.last ? " depuis" : " à protéger") : "Tout est sauvegardé") + '</small></span></p>' +
    '<div class="actions">' + button("Sauvegarder", "backup", {style: "primary", icon: "shield"}) + button("Protéger le stockage", "protect-storage", {style: "subtle"}) + '</div></section>' +
    '<section class="panel">' + titlebar("Restaurer une copie", "Remplace les données de cet appareil. La version actuelle est conservée par sécurité.") +
    '<div class="actions">' + button("Restaurer une copie", "restore") + link("Copie avant restauration", "/api/before-restore", "subtle", "download") + '</div></section>' +
    lockPanel() + '<section class="panel">' + titlebar("Apparence") + '<div class="segments" role="group" aria-label="Thème">' + [["system", "Automatique"], ["light", "Clair"], ["dark", "Sombre"]].map(([key, label]) =>
      '<button type="button" data-theme-choice="' + key + '" aria-pressed="' + (key === theme) + '">' + label + '</button>').join("") + '</div></section>' +
    '<section class="panel">' + titlebar("Application", "Version " + state.data.version + ". Installez-la pour l’ouvrir depuis l’écran d’accueil, même sans Internet.") +
    '<div class="actions">' + button("Installer l’application", "install", {icon: "download"}) + '</div></section></div>';
}

async function refresh() {
  state.data = await api("/api/bootstrap");
  navigation();
}

// Fait défiler les pastilles pour montrer le choix actif en entier
function revealChoice() {
  for (const active of main.querySelectorAll(".chips [aria-pressed=true]")) {
    const bar = active.parentElement;
    bar.scrollLeft = active.offsetLeft - bar.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2;
  }
}

// Dessine la rubrique courante. quiet conserve l’affichage pendant le rechargement.
async function render(quiet = false) {
  const view = ++state.view, page = state.page;
  if (!quiet || main.dataset.page !== page) main.innerHTML = '<div class="initial" role="status">Chargement…</div>';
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
    if (workspaceViews[page]) displayView(page);
    revealChoice();
  } catch (error) {
    if (view !== state.view) return;
    main.innerHTML = '<section class="panel">' + empty("La page n’a pas pu être chargée.", error.message) +
      '<div class="actions centered-actions">' + button("Réessayer", "reload") + '</div></section>';
  }
}

function setMenu(open, restoreFocus = false) {
  document.getElementById("sidebar").classList.toggle("open", open);
  document.getElementById("nav-shade").hidden = !open;
  for (const button of menuControls) {
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
  }
  if (restoreFocus) menuTrigger.focus();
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
      "Dans la fiche client, renseignez son numéro et indiquez s’il a accepté de recevoir des offres sur WhatsApp.") +
      '<div class="actions">' + (client ? button("Modifier sa fiche", "edit-contact", {id}) :
        contacts.length ? button("Voir les contacts", "offer-contacts") : button("Ajouter un client", "offer-add-client")) + '</div>');
    return;
  }
  if (!products.length) {
    showDialog("Offres WhatsApp", empty("Aucun produit disponible", "Pour proposer une offre, le produit doit être actif et avoir du stock.") +
      button("Fermer", "close-dialog"));
    return;
  }
  const fields = field("Client", pick("clientId", [["", "Choisir un client"], ...eligible.map(c => [c.id, c.name + " · " + c.phone])], id || "", "required"), true) +
    field("Type de message", pick("kind", [["promo", "Promotion"], ["new", "Nouveau produit"]], "promo")) +
    field("Produit disponible", pick("productId", [["", "Choisir un produit"], ...products.map(p => [p.id, p.name + " · " + fcfa(p.price)])], "", "required")) +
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
      preview.querySelector(".offer-recipient").textContent = draft.name + " · +" + draft.phone;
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
      !list.length ? "Aucun produit actif dans le catalogue." : "Aucun article disponible en stock.",
      !list.length ? "Ajoutez une fiche produit pour commencer." : "Enregistrez une entrée de stock avant d’encaisser.") +
      '<div class="actions dialog-actions">' + button(!list.length ? "Ajouter un produit" : "Enregistrer un achat",
        !list.length ? "new-product" : "new-purchase", {style: "primary", icon: "plus"}) + '</div>');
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
      (paidLater ? '<p class="field full inline-help">Règlements déjà enregistrés et inclus dans le montant reçu : ' + esc(fcfa(paidLater)) + '</p>' : "") +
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
        p.name + " · " + p.sku + (sale ? " (" + p.stock + " en stock)" : "")])], preset.id ?? "", 'required')) +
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
        (adjust ? '' : '<span class="line-detail">' + number.format(line.quantity) + ' × ' + esc(fcfa(line.unit)) + '</span>') + '</span>', "wrap-cell") +
      td(number.format(line.quantity), "numeric") +
      (adjust ? "" : td(esc(fcfa(line.unit)), "numeric") + td(esc(fcfa(line.unit * line.quantity)), "numeric")),
    "Aucun produit.", "", {compact: true, className: "receipt-lines"});
  const cancellation = item.canceled_at ?
    '<p class="form-error">' + esc((sale ? "Annulée le " : "Annulé le ") + pretty(item.canceled_at.slice(0, 10)) + " · " + item.cancel_reason) + '</p>' : "";
  showDialog(title + " " + item.number,
    '<div class="receipt"><div class="receipt-title"><h3>' + esc(settings.shop) + '</h3>' +
    (subtitle ? '<p>' + esc(subtitle) + '</p>' : "") +
    '<p class="muted">' + esc(title + " " + item.number) + '</p></div>' +
    '<div class="receipt-meta"><span>' + esc(pretty(item.day)) + '</span>' +
    (sale ? '<span>' + esc(item.contact_name || "Client de passage") + '</span><span>' + esc(methodLabel(item)) + '</span>' + (item.tariff ? '<span>Prix de gros</span>' : '') :
      item.contact_name ? '<span>' + esc(item.contact_name) + '</span>' : '') +
    '</div>' + cancellation + itemTable +
    (item.note ? '<p class="substat">' + esc(item.note) + '</p>' : "") +
    (item.discount ? '<p class="substat"><span>Remise</span><strong>' + esc(fcfa(item.discount)) + '</strong></p>' : "") +
    (adjust ? "" : '<div class="order-total"><span>' + (sale ? "Total de la vente" : "Total de l’achat") +
      '</span><strong>' + esc(fcfa(item.total)) + '</strong></div>') +
    (item.exchange ? '<p class="substat"><span>Échange, articles rendus</span><strong>− ' + esc(fcfa(item.exchange.refund)) + '</strong></p><p class="substat"><span>' + (item.total < item.exchange.refund ? "Rendu au client" : "Différence payée") + '</span><strong>' +
      esc(fcfa(Math.abs(item.total - item.exchange.refund))) + '</strong></p>' : "") +
    (item.split ? item.split.map(p => '<p class="substat"><span>' + esc(p.method) + '</span><strong>' + esc(fcfa(p.amount)) + '</strong></p>').join("") : "") +
    (item.returns ? returnDetails(item) : "") + (item.credit ? creditDetails(item) : "") +
    (item.edits?.length ? '<p class="substat edited">Dernière modification le ' + esc(pretty(item.edits.at(-1).day)) +
      ' · Total avant correction : ' + esc(fcfa(item.edits.at(-1).before.total)) + '</p>' : "") +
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
    sub: pretty(r.day) + ", " + r.reason + (r.restock ? "" : ", non remis en stock"), value: '− ' + esc(fcfa(r.amount)), note: r.refund ? '<small>' + esc(r.method) + '</small>' : ""}))) +
    '<p class="substat"><span>Total après retour</span><strong>' + esc(fcfa(netTotal(sale))) + '</strong></p></section>';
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
    figures([stat("Total des achats", fcfa(total), number.format(count) + (count > 1 ? " achats" : " achat")), stat("Dernier achat", last ? pretty(last) : "—"),
      stat("Vous lui devez", fcfa(owed), owed ? "" : "Tout est réglé", {tone: owed ? "bad" : ""})]) +
    '<div class="actions client-actions">' + (open.length ? button("Régler", open.length === 1 ? "settle-sale" : "owed-list", {id: open[0].id, style: "primary"}) : "") +
      button("Modifier la fiche", "edit-contact", {id, style: "subtle"}) + '</div>' + titlebar("Derniers achats") +
    (purchases.length ? rows(purchases.map(p => row({title: p.number, sub: pretty(p.day) + (p.balance && p.due ? ", à régler avant le " + pretty(p.due) : ""), value: esc(fcfa(p.total)),
      note: purchaseStatus({...p, canceled_at: p.canceled}), action: "detail", id: p.id}))) : '<p class="quiet">Aucun achat enregistré avec ce fournisseur.</p>'), true);
}

function owedList() {
  const today = state.data.today;
  showDialog("Dettes fournisseurs", state.data.owed.length ? '<ul class="due-list">' + state.data.owed.map(o => '<li>' + avatar(o.name) + '<div><strong>' + esc(o.name) + '</strong><small>' +
    esc(o.number + (o.due ? ", à régler avant le " + pretty(o.due) : ", sans date prévue")) + '</small></div><div class="due-end"><b>' + esc(fcfa(o.balance)) + '</b>' +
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
      esc(product.sku) + ' · Stock enregistré : ' + number.format(expected) + '</span></div>' +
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
  return '<section>' + titlebar(sale.canceled_at ? "Crédit annulé" : remaining(sale) ? "Reste à payer · " + fcfa(remaining(sale)) : "Soldé",
    sale.credit.due ? "Échéance du " + pretty(sale.credit.due) : "") +
    rows(payments.filter(p => p.amount).sort((a, b) => a.day.localeCompare(b.day)).map(p =>
      row({title: p.initial ? (sale.kind === "sale" ? "Acompte" : "Premier versement") : "Règlement", sub: pretty(p.day) + ", " + p.method, value: esc(fcfa(p.amount))}))) + '</section>';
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
      stat("Dernier achat", stats ? pretty(stats.last) : "—"),
      stat("Reste à payer", fcfa(total), total ? (due ? "Échéance : " + pretty(due) + (status ? " (" + status.toLowerCase() + ")" : "") : "Sans date prévue") : "Tout est réglé", {tone: total ? "bad" : ""})]) +
    '<div class="actions client-actions">' + (open.length ? button("Encaisser un règlement",
      open.length === 1 ? "settle-sale" : "choose-ticket", {id:open.length === 1 ? open[0].id : id, style:"primary"}) + reminderLink(client.name, client.phone, open) : "") +
    button("Préparer une offre", "whatsapp-offer", {id, icon:"chat"}) + button("Modifier la fiche", "edit-contact", {id, style: "subtle"}) + '</div>' +
    titlebar("Derniers achats") + table(["Date", "Articles", "Total"], purchases, s =>
      td(button(shortDate.format(new Date(s.day)), "detail", {id: s.id, style: "text"})) + td(esc(s.articles), "wrap-cell") + td(esc(fcfa(s.total)), "numeric"), "Aucun achat enregistré.") +
    titlebar("Tickets à crédit") +
    (credits.length ? rows(credits.map(c => row({title: c.number, sub: (c.due ? "Échéance : " + pretty(c.due) : "Sans échéance") + ", ticket de " + fcfa(c.total),
      value: c.balance ? esc(fcfa(c.balance)) : "", note: c.canceled ? badge("Annulé", "bad") : c.balance ? badge("À payer", "warn") : badge("Soldé", "good"), action: "detail", id: c.id}))) : '<p class="quiet">Aucune vente à crédit.</p>') +
    titlebar("Offres WhatsApp") +
    (offers.length ? '<ul class="offers">' + offers.map(o => '<li><div><strong>' + esc(o.productName) + '</strong><small>' + esc((o.kind === "promo" ? "Promotion" : "Nouveauté") + " à " + fcfa(o.price) + ", préparée le " + pretty(o.day)) + '</small></div>' +
      (o.sentDay ? badge("Envoyée", "good") : button("Marquer comme envoyée", "offer-sent", {id: o.id, small: true})) + '</li>').join("") + '</ul>' : '<p class="quiet">Aucune offre pour le moment.</p>'), true);
}

async function settleTicket(id) {
  const item = await api("/api/operations/" + id);
  const balance = remaining(item);
  const request_key = requestKey();
  dialogForm({title: "Enregistrer un règlement · " + item.number, label: "Valider le règlement",
    fields: '<p class="field full">' + esc(item.contact_name + " · Reste à payer " + fcfa(balance)) + '</p>' +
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
      s => td(esc(s.number)) + td(s.due ? esc(pretty(s.due)) : "Sans date") + td(esc(fcfa(s.balance)), "numeric") +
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

for (const control of menuControls) {
  control.addEventListener("click", event => {
    menuTrigger = event.currentTarget;
    const open = menuTrigger.getAttribute("aria-expanded") === "false";
    setMenu(open);
    if (open) (document.querySelector("#sidebar a[aria-current=page]") || document.querySelector("#sidebar .brand")).focus();
  });
}

document.getElementById("nav-shade").addEventListener("click", () => setMenu(false, true));
document.getElementById("close-menu").addEventListener("click", () => setMenu(false, true));
main.addEventListener("click", event => {
  const preset = event.target.closest("[data-preset]"), dates = event.target.closest("[data-dates]");
  if (dates) {
    const form = dates.closest(".period").querySelector("form");
    form.hidden = !form.hidden;
    dates.setAttribute("aria-expanded", String(!form.hidden));
    return;
  }
  if (preset) {
    const {key} = preset.dataset;
    state.periods[key] = financeRange(preset.dataset.preset);
    void render(true).then(() => main.querySelector('[data-preset="' + preset.dataset.preset + '"][data-key="' + key + '"]')?.focus());
    return;
  }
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
  if ((id === "drawer-day" || id === "drawer-history") && value && event.target.validity.valid) {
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
  main.innerHTML = empty("Impossible d’ouvrir la boutique.", error.message) +
    '<div class="actions">' + button("Réessayer", "reload") + '</div>';
});
