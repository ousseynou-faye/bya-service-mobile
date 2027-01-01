// Accueil : la vitrine du jour, ce qui demande une action, puis les ventes, le mois et les produits.
import {activeProducts, amountHtml, avatar, badge, button, commands, esc, fcfa, icon, leadIcon, link, main, number, phone, productVisual, quietUnit,
  row, rows, shortDate, state, stockAlerts, stockCost, titlebar, weekday} from "./core.js";
import {bucket, columns, lastDays} from "./charts.js";
import {stockTotals} from "../src/reports.js";

let range = 7, series = [];
const today = new Intl.DateTimeFormat("fr-SN", {weekday: "long", day: "numeric", month: "long", timeZone: "UTC"});
const weekdayName = new Intl.DateTimeFormat("fr-SN", {weekday: "long", timeZone: "UTC"});
const monthName = new Intl.DateTimeFormat("fr-SN", {month: "long", timeZone: "UTC"});
const plural = (n, one, many) => number.format(n) + " " + (n > 1 ? many : one);
const capital = text => text[0].toUpperCase() + text.slice(1);
const dateText = date => capital(today.format(date)).replace(" 1 ", " 1er ");
const sumOf = days => days.reduce((sum, d) => sum + d.total, 0);

// Vitrine : la photo de la boutique porte le total du jour, trois repères suivent en dessous.
// Tant que rien n’est vendu, les repères parlent d’hier et de la semaine plutôt que d’afficher des zéros.
function dayPanel(view, started) {
  const {revenue, collected, margin, count, previous} = view.today, day = new Date(state.data.today);
  const wall = inside => '<div class="day-wall"><p class="day-date">' + esc(dateText(day)) + '</p>' + inside + '</div>';
  if (!started) return '<section class="day welcome" aria-labelledby="day-title">' + wall('<h1 id="day-title">Bienvenue dans votre boutique</h1><p class="day-note">Ajoutez vos produits, puis encaissez votre première vente.</p>') + '</section>';
  const last = weekdayName.format(day) + " dernier", gap = revenue - previous;
  const note = !count ? "Pas encore de vente aujourd’hui" : !previous ? "" : gap > 0 ? fcfa(gap) + " de plus que " + last :
    gap < 0 ? "Encore " + fcfa(-gap) + " pour égaler " + last : "Autant que " + last;
  const facts = count ? [["Tickets", number.format(count)], ["Encaissé", fcfa(collected)], ["Marge", fcfa(margin)]] :
    [["Hier", fcfa(series.at(-2)?.total || 0)], [capital(weekday.format(day)) + " dernier", fcfa(previous)], ["Sur 7 jours", fcfa(sumOf(lastDays(series, 7)))]];
  return '<section class="day" aria-labelledby="day-title">' + wall('<h1 id="day-title">Ventes du jour</h1><p class="day-total' + (revenue >= 1e6 ? " long" : "") + '">' + esc(number.format(revenue)) + ' <span>FCFA</span></p>' +
      (note ? '<p class="day-note">' + esc(note) + '</p>' : "")) +
    '<dl class="day-facts' + (facts.some(([, value]) => value.length > 12) ? " long" : "") + '">' + facts.map(([label, value]) => '<div><dt>' + esc(label) + '</dt><dd>' + quietUnit(esc(value)) + '</dd></div>').join("") + '</dl></section>';
}

// Chaque raccourci garde sa teinte, comme les savons
function shortcut(label, action, symbol, tone) {
  return '<button type="button" data-action="' + action + '"><span class="tone-' + tone + '">' + icon(symbol) + '</span>' + esc(label) + '</button>';
}

// Liste d’actions : seules les lignes utiles s’affichent
function todo(view) {
  const items = [], {expected, owed, expiring, today, backup} = state.data, alerts = stockAlerts();
  const task = (tone, symbol, title, hint, action) => items.push('<li class="' + tone + '"><button type="button" data-action="' + action + '">' + icon(symbol) +
    '<span><strong>' + esc(title) + '</strong><small>' + esc(hint) + '</small></span>' + icon("next") + '</button></li>');
  if (!activeProducts().length) task("info", "box", "Ajouter le premier produit", "Le catalogue est vide", "new-product");
  if (!view.session) task("info", "wallet", "Ouvrir la caisse", "Indiquez les espèces du matin", "drawer-open-today");
  if (expected.length) task("bad", "clock", fcfa(expected.reduce((sum, s) => sum + s.balance, 0)) + " à recevoir",
    plural(expected.length, "paiement arrivé à échéance", "paiements arrivés à échéance"), "expected-payments");
  const late = owed.filter(o => o.due && o.due <= today), expired = expiring.filter(lot => lot.expired).length;
  if (late.length) task("bad", "stack", fcfa(late.reduce((sum, o) => sum + o.balance, 0)) + " à régler", plural(late.length, "dette fournisseur à échéance", "dettes fournisseurs à échéance"), "owed-list");
  if (expiring.length) task(expired ? "bad" : "warn", "calendar", plural(expiring.length, "lot à écouler", "lots à écouler"),
    expired ? plural(expired, "lot est périmé", "lots sont périmés") : "Date de péremption dans moins de 60 jours", "expiring-list");
  if (alerts.length) {
    const out = alerts.filter(p => !p.stock).length;
    task("warn", "alert", plural(alerts.length, "produit à commander", "produits à commander"), out ? plural(out, "rupture", "ruptures") + " de stock" : "Stock sous le seuil d’alerte", "open-replenish");
  }
  if (backup.pending >= 10 && (backup.days === null || backup.days >= 7)) task("warn", "shield", "Sauvegarder la boutique",
    backup.days === null ? "Aucune copie pour le moment" : "Dernière copie il y a " + number.format(backup.days) + " jours", "backup");
  return '<section class="panel todo">' + titlebar("À faire", "", items.length ? '<span class="count">' + items.length + '</span>' : "") + (items.length ? '<ul>' + items.join("") + '</ul>' :
    '<p class="todo-done">' + icon("check") + 'Tout est à jour.</p>') + '</section>';
}

// Le mois : l’objectif en anneau, puis le compte qui mène au résultat
function monthPanel({month}) {
  const date = new Date(state.data.today), before = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1));
  const share = month.goal ? month.revenue / month.goal * 100 : 0;
  const goal = month.goal ? '<div class="goal"><div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/>' +
      (share ? '<circle class="done" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="' + Math.min(100, share).toFixed(1) + ' 100"/>' : "") + '</svg><strong>' + Math.round(share) + ' %</strong></div>' +
      '<div><strong>' + (month.left ? "Il reste " + amountHtml(month.left) : "Objectif atteint, bravo !") + '</strong><p>' + (month.left ? month.days_left > 1 ? "Soit " + amountHtml(Math.ceil(month.left / month.days_left)) + " par jour" : "C’est le dernier jour du mois" : "") +
      '</p><p>Objectif : ' + amountHtml(month.goal) + '</p></div></div>' :
    '<div class="goal none"><p>Fixez un montant à atteindre pour suivre votre avance.</p>' + button("Fixer un objectif", "set-goal", {icon: "target", small: true}) + '</div>';
  const line = (label, value, cls = "") => '<div' + (cls ? ' class="' + cls + '"' : "") + '><dt>' + label + '</dt><dd>' + amountHtml(value) + '</dd></div>';
  return '<section class="panel month">' + titlebar(capital(monthName.format(date)), "", link("Finances", "#reports", "subtle small", "")) + goal +
    '<dl class="ledger wide">' + line("Ventes", month.revenue) + line("Marge", month.margin) + line("Dépenses", month.expenses) + line("Résultat estimé", month.result, "sum") + '</dl>' +
    (month.before ? '<p class="month-before">En ' + esc(monthName.format(before)) + ' : ' + amountHtml(month.before) + ' de ventes</p>' : "") + '</section>';
}

// Le stock par catégorie, de la plus fournie à la moins fournie
function stockPanel() {
  const {units, cost, retail} = stockTotals(state.data.products), groups = new Map();
  for (const p of state.data.products) if (p.active && !p.pack && p.stock) groups.set(p.category, (groups.get(p.category) || 0) + p.stock);
  const shares = [...groups].sort((a, b) => b[1] - a[1]), top = shares.slice(0, 4), others = shares.slice(4).reduce((sum, [, n]) => sum + n, 0);
  if (others) top.push(["Autres", others]);
  return '<section class="panel">' + titlebar("Stock en boutique", "", button("Inventaire", "open-inventory", {style: "subtle", small: true})) +
    '<p class="big">' + number.format(units) + ' <span class="unit">' + (units > 1 ? "articles" : "article") + '</span></p>' +
    '<ul class="shares">' + top.map(([name, n]) => '<li><span>' + esc(name) + '</span><b>' + number.format(n) + '</b><span class="track"><i data-w="' + (n / Number(units) * 100).toFixed(1) + '"></i></span></li>').join("") + '</ul>' +
    '<dl class="ledger wide"><div><dt>Valeur d’achat</dt><dd>' + quietUnit(esc(stockCost(cost))) + '</dd></div><div><dt>Valeur de vente</dt><dd>' + amountHtml(retail) + '</dd></div></dl></section>';
}

// Sept jours : le nom des jours. Trente jours : les dates.
const salesChart = () => columns(range === 30 ? bucket(series) : bucket(lastDays(series, range)).map((p, i, all) =>
  ({...p, tick: weekday.format(new Date(series.at(i - all.length).day)).replace(".", "")})), "Ventes par jour en FCFA");

function trendPanel() {
  return '<section class="panel trend">' + titlebar("Ventes", "",
    '<div class="segments small" role="group" aria-label="Période du graphique">' + [[7, "7 jours"], [30, "30 jours"]].map(([n, label]) =>
      '<button type="button" data-action="home-range" data-id="' + n + '" aria-pressed="' + (n === range) + '">' + label + '</button>').join("") + '</div>') +
    '<p class="big">' + amountHtml(sumOf(lastDays(series, range))) + '</p>' + salesChart() + '</section>';
}

// Étagère : les produits les plus vendus, en images
function topPanel({top}) {
  if (!top.length) return "";
  const products = new Map(state.data.products.map(p => [p.id, p]));
  return '<section class="shelf">' + titlebar("Ce qui part le mieux", "", '<small class="quiet">Sur 30 jours</small>') + '<ol>' + top.map(item => {
    const p = products.get(item.product_id), low = p.active && p.stock <= p.threshold;
    return '<li><button type="button" data-action="product-history" data-id="' + p.id + '">' + productVisual(p) + '<strong>' + esc(p.name) + '</strong><span><b>' + plural(item.quantity, "vendu", "vendus") + '</b>' +
      '<small' + (low ? ' class="low"' : "") + '>' + esc(p.stock ? number.format(p.stock) + " en stock" : "Rupture") + '</small></span></button></li>';
  }).join("") + '</ol></section>';
}

export function saleStatus(sale) {
  return sale.canceled_at ? badge("Annulée", "bad") : sale.balance ? badge("Reste " + fcfa(sale.balance), "warn") :
    sale.returned ? badge(sale.total ? "Retour partiel" : "Rendu") : '<span class="settled">Payé</span>';
}

function salesPanel({sales}) {
  const when = sale => sale.day === state.data.today ? "aujourd’hui" : shortDate.format(new Date(sale.day));
  return '<section class="panel">' + titlebar("Dernières ventes", "", button("Tous les tickets", "home-tickets", {style: "subtle", small: true})) +
    (sales.length ? '<div class="sale-list">' + rows(sales.map(sale => row({lead: sale.contact_name ? avatar(sale.contact_name) : leadIcon("receipt"), title: sale.contact_name || "Client de passage",
      sub: capital(when(sale)) + ", " + sale.method, value: amountHtml(sale.total), note: saleStatus(sale), action: "detail", id: sale.id}))) + '</div>' : '<p class="quiet">Vos ventes apparaîtront ici.</p>') + '</section>';
}

// Premier lancement : trois étapes à la place de graphiques vides
function firstSteps(view) {
  const products = activeProducts(), stocked = products.some(p => p.stock);
  const steps = [[products.length, "Ajoutez vos produits", "Nom, prix de vente et photo si vous en avez une.", "Ajouter un produit", "new-product"],
    [stocked, "Enregistrez votre stock", "Un achat indique les quantités et le coût de chaque produit.", "Enregistrer un achat", "new-purchase"],
    [view.top.length, "Faites votre première vente", "Touchez les produits, encaissez, envoyez le ticket.", "Vendre", "new-sale"]];
  const next = steps.findIndex(([done]) => !done);
  return '<section class="panel first-steps">' + titlebar("Bien démarrer", "Trois étapes pour ouvrir votre boutique") + '<ol>' + steps.map(([done, title, hint, label, action], i) =>
    '<li class="' + (done ? "done" : i === next ? "next" : "") + '"><span class="step">' + (done ? icon("check") : i + 1) + '</span><div><strong>' + title + '</strong><p>' + hint + '</p>' +
    (i === next ? button(label, action, {style: "primary"}) : "") + '</div></li>').join("") + '</ol></section>';
}

export function renderHome(view) {
  series = view.series;
  const started = Boolean(view.sales.length || view.month.count);
  // Sur ordinateur, vendre reste à portée en haut de page. Sur téléphone, le bouton Vendre est déjà dans la barre du bas.
  return (phone.matches ? "" : '<div data-top hidden><a class="btn light" href="#sell">' + icon("cart") + 'Nouvelle vente</a></div>') +
    '<div class="home"><div class="home-row"><div class="home-front">' + dayPanel(view, started) + '<nav class="shortcuts" aria-label="Actions rapides">' +
    shortcut("Achat", "new-purchase", "stack", 1) + shortcut("Dépense", "new-expense", "wallet", 4) + shortcut("Produit", "new-product", "box", 2) + shortcut("Client", "new-client", "people", 3) + '</nav></div>' +
    (started ? todo(view) : firstSteps(view)) + '</div>' + (started ? '<div class="home-row">' + trendPanel() + monthPanel(view) + '</div>' + topPanel(view) + '<div class="home-row">' + salesPanel(view) + stockPanel() + '</div>' : "") + '</div>';
}

commands["home-range"] = days => {
  range = days;
  main.querySelector(".trend").outerHTML = trendPanel();
  main.querySelector('.trend [aria-pressed="true"]').focus();
};
