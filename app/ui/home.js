// Accueil : le résultat du jour, ce qui demande une action, puis les tendances.
import {activeProducts, amountHtml, badge, button, commands, esc, fcfa, figures, icon, link, main, number, productVisual, quietUnit,
  shortDate, stat, state, stockAlerts, stockCost, titlebar, weekday} from "./core.js";
import {bucket, columns, lastDays} from "./charts.js";
import {stockTotals} from "../src/reports.js";

let range = 30, series = [];
const today = new Intl.DateTimeFormat("fr-SN", {weekday: "long", day: "numeric", month: "long", timeZone: "UTC"});
const weekdayName = new Intl.DateTimeFormat("fr-SN", {weekday: "long", timeZone: "UTC"});
const plural = (n, one, many) => number.format(n) + " " + (n > 1 ? many : one);

// Les sept derniers jours en colonnes : la journée en cours se lit par rapport à la semaine
function weekBars() {
  const days = lastDays(series, 7), max = Math.max(...days.map(d => d.total));
  if (!max) return '<div class="day-photo" aria-hidden="true"></div>';
  return '<ol class="week" aria-label="Ventes des sept derniers jours">' + days.map((d, i) => '<li' + (i === days.length - 1 ? ' class="now"' : '') + ' title="' + esc(fcfa(d.total)) + '"><span class="sr">' +
    esc(weekdayName.format(new Date(d.day)) + " : " + fcfa(d.total)) + '</span><i data-h="' + (d.total / max * 100).toFixed(1) + '"></i><small aria-hidden="true">' + esc(weekday.format(new Date(d.day)).replace(".", "")) + '</small></li>').join("") + '</ol>';
}

function dayPanel(view) {
  const {revenue, collected, margin, count, previous} = view.today;
  const day = new Date(state.data.today);
  const comparison = previous ? '<p class="day-compare">' + esc(weekdayName.format(day)) + ' dernier, journée entière : ' + esc(fcfa(previous)) + '</p>' : "";
  return '<section class="day" aria-labelledby="day-title"><div class="day-main"><p class="day-date">' + esc(today.format(day)) + '</p>' +
    '<h1 id="day-title">Ventes du jour</h1><p class="day-total">' + esc(number.format(revenue)) + ' <span>FCFA</span></p>' + comparison + '</div>' + weekBars() +
    '<dl class="day-details"><div><dt>Tickets</dt><dd>' + number.format(count) + '</dd></div><div><dt>Encaissé</dt><dd>' + amountHtml(collected) +
    '</dd></div><div><dt>Marge</dt><dd>' + amountHtml(margin) + '</dd></div></dl>' +
    '<a class="btn light large" href="#sell">' + icon("cart") + 'Nouvelle vente</a></section>';
}

function shortcut(label, action, symbol) {
  return '<button type="button" data-action="' + action + '">' + icon(symbol) + '<span>' + esc(label) + '</span></button>';
}

// Liste d’actions : seules les lignes utiles s’affichent
function todo(view) {
  const rows = [], {expected, owed, expiring, today, backup} = state.data, alerts = stockAlerts();
  const row = (tone, symbol, title, hint, action) => rows.push('<li class="' + tone + '"><button type="button" data-action="' + action + '">' + icon(symbol) +
    '<span><strong>' + esc(title) + '</strong><small>' + esc(hint) + '</small></span>' + icon("next") + '</button></li>');
  if (!activeProducts().length) row("info", "box", "Ajouter le premier produit", "Le catalogue est vide", "new-product");
  if (!view.session) row("info", "wallet", "Ouvrir la caisse", "Indiquez les espèces du matin", "drawer-open-today");
  if (expected.length) row("bad", "clock", fcfa(expected.reduce((sum, s) => sum + s.balance, 0)) + " à recevoir",
    plural(expected.length, "paiement arrivé à échéance", "paiements arrivés à échéance"), "expected-payments");
  const late = owed.filter(o => o.due && o.due <= today), expired = expiring.filter(lot => lot.expired).length;
  if (late.length) row("bad", "stack", fcfa(late.reduce((sum, o) => sum + o.balance, 0)) + " à régler", plural(late.length, "dette fournisseur à échéance", "dettes fournisseurs à échéance"), "owed-list");
  if (expiring.length) row(expired ? "bad" : "warn", "calendar", plural(expiring.length, "lot à écouler", "lots à écouler"),
    expired ? plural(expired, "lot est périmé", "lots sont périmés") : "Date de péremption dans moins de 60 jours", "expiring-list");
  if (alerts.length) {
    const out = alerts.filter(p => !p.stock).length;
    row("warn", "alert", plural(alerts.length, "produit à commander", "produits à commander"), out ? plural(out, "rupture", "ruptures") + " de stock" : "Stock sous le seuil d’alerte", "open-replenish");
  }
  if (backup.pending >= 10 && (backup.days === null || backup.days >= 7)) row("warn", "shield", "Sauvegarder la boutique",
    backup.days === null ? "Aucune copie pour le moment" : "Dernière copie il y a " + number.format(backup.days) + " jours", "backup");
  return '<section class="panel todo">' + titlebar("À faire") + (rows.length ? '<ul>' + rows.join("") + '</ul>' :
    '<p class="todo-done">' + icon("check") + 'Tout est à jour.</p>') + '</section>';
}

function monthPanel({month}) {
  const reached = month.goal && !month.left;
  const goal = month.goal ? '<div class="goal"><p><strong>' + Math.round(month.revenue / month.goal * 100) + ' %</strong> de l’objectif de ' + esc(fcfa(month.goal)) + '</p>' +
      '<span class="track"><i data-w="' + Math.min(100, month.revenue / month.goal * 100).toFixed(1) + '"></i></span><small>' + esc(reached ? "Objectif atteint, bravo !" :
        "Il reste " + fcfa(month.left) + (month.days_left > 1 ? ", soit " + fcfa(Math.ceil(month.left / month.days_left)) + " par jour" : " aujourd’hui")) + '</small></div>' :
    '<div class="goal none"><p>Fixez un montant à atteindre pour suivre votre avance.</p>' + button("Fixer un objectif", "set-goal", {icon: "target", small: true}) + '</div>';
  return '<section class="panel month">' + titlebar("Ce mois", "", link("Finances", "#reports", "subtle small", "")) + '<div class="month-body">' +
    figures([stat("Ventes", fcfa(month.revenue)), stat("Marge", fcfa(month.margin)), stat("Dépenses", fcfa(month.expenses)), stat("Résultat estimé", fcfa(month.result), "", {tone: month.result < 0 ? "bad" : ""})]) + goal + '</div></section>';
}

function stockPanel() {
  const {units, cost, retail} = stockTotals(state.data.products);
  const item = (label, value) => '<div><dt>' + label + '</dt><dd>' + quietUnit(esc(value)) + '</dd></div>';
  return '<section class="panel">' + titlebar("Stock en boutique", "", button("Inventaire", "open-inventory", {style: "subtle", small: true})) + '<dl class="ledger wide">' + item("Articles", number.format(units)) +
    item("Valeur d’achat", stockCost(cost)) + item("Valeur de vente", fcfa(retail)) + '</dl></section>';
}

const salesChart = () => columns(bucket(range === 30 ? series : lastDays(series, range)), "Ventes par jour en FCFA");

function trendPanel() {
  const shown = range === 30 ? series : lastDays(series, range);
  return '<section class="panel trend">' + titlebar("Ventes", "",
    '<div class="segments small" role="group" aria-label="Période du graphique">' + [[7, "7 jours"], [30, "30 jours"]].map(([n, label]) =>
      '<button type="button" data-action="home-range" data-id="' + n + '" aria-pressed="' + (n === range) + '">' + label + '</button>').join("") + '</div>') +
    '<p class="big">' + amountHtml(shown.reduce((sum, p) => sum + p.total, 0)) + '</p>' + salesChart() + '</section>';
}

function topPanel({top}) {
  if (!top.length) return "";
  const products = new Map(state.data.products.map(p => [p.id, p]));
  return '<section class="panel">' + titlebar("Ce qui part le mieux", "", '<small class="quiet">30 jours</small>') + '<ol class="top-list">' + top.map(row => {
    const p = products.get(row.product_id);
    return '<li><button type="button" data-action="product-history" data-id="' + p.id + '">' + productVisual(p) + '<span><strong>' + esc(p.name) + '</strong><small>' +
      esc(p.stock ? number.format(p.stock) + " en stock" : "Rupture") + '</small></span><b>' + number.format(row.quantity) + '<small> vendus</small></b></button></li>';
  }).join("") + '</ol></section>';
}

export function saleStatus(sale) {
  return sale.canceled_at ? badge("Annulée", "bad") : sale.balance ? badge("Reste " + fcfa(sale.balance), "warn") :
    sale.returned ? badge(sale.total ? "Retour partiel" : "Rendu") : '<span class="settled">Payé</span>';
}

function salesPanel({sales}) {
  return '<section class="panel">' + titlebar("Dernières ventes", "", button("Tous les tickets", "home-tickets", {style: "subtle", small: true})) +
    (sales.length ? '<ul class="sale-list">' + sales.map(sale => '<li><button type="button" data-action="detail" data-id="' + sale.id + '"><span><strong>' +
      esc(sale.contact_name || "Client de passage") + '</strong><small>' + esc(sale.number + ", " + (sale.day === state.data.today ? "aujourd’hui" : shortDate.format(new Date(sale.day))) + ", " + sale.method) +
      '</small></span><span class="sale-amount"><b>' + amountHtml(sale.total) + '</b>' + saleStatus(sale) + '</span></button></li>').join("") + '</ul>' :
      '<p class="quiet">Vos ventes apparaîtront ici.</p>') + '</section>';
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
  const started = view.sales.length || view.month.count;
  return '<div class="home"><div class="home-top">' + dayPanel(view) + '<div class="home-side"><nav class="shortcuts" aria-label="Actions rapides">' +
    shortcut("Achat", "new-purchase", "stack") + shortcut("Dépense", "new-expense", "wallet") + shortcut("Produit", "new-product", "box") + shortcut("Client", "new-client", "people") + '</nav>' +
    (started ? todo(view) : firstSteps(view)) + '</div></div><div class="home-grid"' + (started ? "" : " hidden") + '>' + monthPanel(view) + trendPanel() + topPanel(view) + salesPanel(view) + stockPanel() + '</div></div>';
}

commands["home-range"] = days => {
  range = days;
  main.querySelector(".trend").outerHTML = trendPanel();
  main.querySelector('.trend [aria-pressed="true"]').focus();
};
