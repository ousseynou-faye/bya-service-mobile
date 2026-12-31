// Recherche générale : produits, contacts, tickets et rubriques depuis un seul champ (Ctrl + K).
import {activeProducts, api, commands, dialog, esc, fcfa, icon, number, pretty, productVisual, queryPeriod, searchText, sections, showDialog, state, dayOffset} from "./core.js";

const actions = [["Nouvelle vente", "new-sale", "cart"], ["Enregistrer un achat", "new-purchase", "stack"], ["Ajouter une dépense", "new-expense", "wallet"],
  ["Ajouter un produit", "new-product", "box"], ["Ajouter un client", "new-client", "people"], ["Sauvegarder la boutique", "backup", "shield"]];

const row = (symbol, title, hint, action, id = "") => '<li><button type="button" data-found="' + action + '" data-target="' + esc(id) + '">' + (typeof symbol === "string" ? icon(symbol) : productVisual(symbol)) +
  '<span><strong>' + esc(title) + '</strong>' + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</span></button></li>';
const group = (title, rows) => rows.length ? '<h3>' + title + '</h3><ul>' + rows.join("") + '</ul>' : "";

commands.search = async () => {
  showDialog("Rechercher", '<div class="finder"><label class="search-field">' + icon("search") +
    '<input type="search" id="finder" placeholder="Produit, client, ticket ou rubrique" aria-label="Rechercher" autocomplete="off"></label><div class="finder-results"></div></div>');
  const field = dialog.querySelector("#finder"), results = dialog.querySelector(".finder-results");
  let sales = [];
  const draw = () => {
    const text = searchText(field.value.trim()), match = (...values) => values.some(v => searchText(String(v || "")).includes(text));
    if (!text) { results.innerHTML = group("Actions rapides", actions.map(([label, action, symbol]) => row(symbol, label, "", action))); return; }
    const digits = text.replace(/\D/g, "");
    const html = group("Produits", activeProducts().filter(p => match(p.name, p.sku, p.category)).slice(0, 6).map(p =>
        row(p, p.name, fcfa(p.price) + ", " + (p.stock ? number.format(p.stock) + " en stock" : "rupture"), "product-history", p.id))) +
      group("Contacts", state.data.contacts.filter(c => match(c.name) || (digits.length > 2 && c.phone.replace(/\D/g, "").includes(digits))).slice(0, 6).map(c =>
        row("people", c.name, (c.kind === "client" ? "Client" : "Fournisseur") + (c.phone ? ", " + c.phone : ""), c.kind === "client" ? "client-account" : "supplier-account", c.id))) +
      group("Tickets", sales.filter(s => match(s.number, s.contact_name)).slice(0, 6).map(s =>
        row("receipt", s.number + (s.contact_name ? ", " + s.contact_name : ""), pretty(s.day) + ", " + fcfa(s.total), "detail", s.id))) +
      group("Rubriques et actions", [...Object.entries(sections).filter(([, [title]]) => match(title)).map(([key, [title, symbol]]) => row(symbol, title, "", "open", key)),
        ...actions.filter(([label]) => match(label)).map(([label, action, symbol]) => row(symbol, label, "", action))]);
    results.innerHTML = html || '<p class="quiet">Aucun résultat pour « ' + esc(field.value.trim()) + ' ».</p>';
  };
  field.addEventListener("input", draw);
  field.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); results.querySelector("button")?.click(); } });
  results.addEventListener("click", event => {
    const found = event.target.closest("[data-found]");
    if (!found) return;
    dialog.close();
    if (found.dataset.found === "open") { location.hash = found.dataset.target; return; }
    const control = document.createElement("button");
    control.dataset.action = found.dataset.found;
    if (found.dataset.target) control.dataset.id = found.dataset.target;
    control.hidden = true;
    document.body.append(control);
    control.click();
    control.remove();
  });
  draw();
  field.focus();
  const {sales: found} = await api("/api/report?" + queryPeriod({start: dayOffset(state.data.today, -365), end: state.data.today}));
  sales = found;
  if (field.isConnected) draw();
};

document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && state.data && !dialog.open) { event.preventDefault(); void commands.search(); }
});
