import assert from "node:assert/strict";
import test from "node:test";
import {addExpense, addOperation, blank, cancelSale, offset, saveContact, saveProduct, saveSettings, settleSale, today} from "../app/src/model.js";
import {backupStatus, clientStats, forecast, home, insights, markBackup} from "../app/src/insights.js";
import {catalogMessage, reminderMessage, ticketMessage, whatsappLink} from "../app/src/messages.js";
import {backupData, backupFile} from "../app/src/backup.js";

const plain = text => text.replace(/[\u202f\u00a0]/g, " ");
let serial = 0;
const key = () => "operation-test-" + String(++serial).padStart(6, "0");

function shop() {
  const state = blank();
  const soap = saveProduct(state, {sku: "S1", name: "Savon karité", category: "Savons", price: 1500, threshold: 2});
  const cream = saveProduct(state, {sku: "C1", name: "Crème", category: "Soins du corps", price: 4500, threshold: 2});
  addOperation(state, "purchase", {request_key: key(), day: offset(today(), -200), method: "Wave",
    lines: [{product_id: soap.id, quantity: 100, unit: 500}, {product_id: cream.id, quantity: 50, unit: 3000}]});
  const client = saveContact(state, {kind: "client", name: "Awa Test", phone: "770000001"});
  const sell = (day, lines, extra = {}) => addOperation(state, "sale", {request_key: key(), day, method: "Wave",
    lines: lines.map(([p, quantity]) => ({product_id: p.id, quantity})), ...extra});
  return {state, soap, cream, client, sell};
}

test("La remise est répartie et la somme des marges par produit égale la marge de la période", () => {
  const {state, soap, cream, client, sell} = shop();
  const day = today();
  sell(day, [[soap, 3], [cream, 1]], {discount: 900, contact_id: client.id});
  cancelSale(state, {reason: "Erreur"}, sell(day, [[cream, 5]]).id);
  sell(offset(day, -1), [[soap, 2]]);
  const result = insights(state, day, day);
  assert.deepEqual(result.products.map(p => [p.name, p.units, p.revenue, p.margin]), [["Savon karité", 3, 4050, 2550], ["Crème", 1, 4050, 1050]]);
  assert.equal(result.products.reduce((sum, p) => sum + p.margin, 0), home(state).today.margin);
  assert.deepEqual([result.previous.revenue, result.previous.count], [3000, 1]);
  assert.equal(result.weekdays.reduce((a, b) => a + b, 0), 8100);
  assert.deepEqual(result.clients, [{id: client.id, name: "Awa Test", count: 1, total: 8100}]);
  assert.throws(() => insights(state, day, offset(day, -1)), /période/);
});

test("Accueil : comparaison à une semaine, objectif du mois et jours restants", () => {
  const {state, soap, sell} = shop();
  saveSettings(state, {shop: "Bya", phone: "", address: "", goal: 10000});
  sell("2026-02-20", [[soap, 2]]);
  sell("2026-02-13", [[soap, 1]]);
  sell("2026-01-31", [[soap, 4]]);
  addExpense(state, {request_key: key(), day: "2026-02-10", method: "Wave", category: "Transport", note: "Livraison", amount: 700});
  const view = home(state, "2026-02-20");
  assert.deepEqual([view.today.revenue, view.today.previous], [3000, 1500]);
  assert.deepEqual([view.month.revenue, view.month.goal, view.month.left, view.month.days_left], [4500, 10000, 5500, 9]);
  assert.equal(view.month.result, 4500 - 1500 - 700);
  assert.throws(() => saveSettings(state, {shop: "Bya", goal: -1}), /Objectif/);
});

test("Clientes fidèles, clientes à relancer et ventes annulées exclues", () => {
  const {state, soap, sell} = shop();
  const loyal = saveContact(state, {kind: "client", name: "Fidèle"}), old = saveContact(state, {kind: "client", name: "Ancienne"});
  for (let i = 0; i < 5; i++) sell(offset(today(), -i), [[soap, 1]], {contact_id: loyal.id});
  sell(offset(today(), -46), [[soap, 2]], {contact_id: old.id});
  cancelSale(state, {reason: "Retour"}, sell(today(), [[soap, 1]], {contact_id: old.id}).id);
  const stats = clientStats(state);
  assert.deepEqual(stats[loyal.id], {count: 5, total: 7500, last: today(), segment: "loyal"});
  assert.deepEqual([stats[old.id].count, stats[old.id].segment], [1, "dormant"]);
});

test("Autonomie du stock au rythme des 30 derniers jours", () => {
  const {state, soap, cream, sell} = shop();
  sell(today(), [[soap, 10]]);
  sell(offset(today(), -30), [[cream, 10]]);
  assert.deepEqual(forecast(state)[soap.id], {units: 10, days: 270});
  assert.deepEqual(forecast(state)[cream.id], {units: 0, days: null});
});

test("Rappel de sauvegarde, réglages conservés et anciennes copies acceptées", () => {
  const {state, soap, sell} = shop();
  assert.deepEqual(backupStatus(state), {last: "", days: null, pending: 1});
  markBackup(state, offset(today(), -9));
  sell(today(), [[soap, 1]]);
  assert.deepEqual([backupStatus(state).days, backupStatus(state).pending], [9, 1]);
  saveSettings(state, {shop: "Nouveau nom", phone: "", address: "", goal: 50000});
  assert.equal(backupStatus(state).days, 9);
  assert.deepEqual(backupData(JSON.parse(backupFile(state))), state);
  const invalid = JSON.parse(backupFile(state));
  invalid.data.settings.goal = "50000";
  assert.throws(() => backupData(invalid), /incohérente/);
});

test("Messages WhatsApp : ticket, rappel et catalogue", () => {
  const {state, soap, cream, client, sell} = shop();
  const sale = sell("2026-02-10", [[soap, 2]], {contact_id: client.id, payment_mode: "partial", deposit: 1000, due: "2026-02-20", discount: 500});
  const message = plain(ticketMessage(sale));
  for (const part of ["2 × Savon karité : 3 000 FCFA", "Remise : -500 FCFA", "Total : 2 500 FCFA", "Reste à payer : 1 500 FCFA avant le 20 février 2026"]) assert.ok(message.includes(part), part);
  assert.match(plain(ticketMessage(settleSale(state, {day: "2026-02-11", amount: 1500, method: "Wave", request_key: key()}, sale.id))), /Payé par Wave/);
  assert.match(plain(reminderMessage({name: "Awa", shop: "Bya", tickets: [{number: "V-00002", balance: 1500, due: "2026-02-20"}]})), /1 500 FCFA sur votre ticket V-00002, prévu pour le 20 février 2026/);
  assert.match(plain(reminderMessage({name: "Awa", shop: "Bya", tickets: [{number: "V-1", balance: 1500, due: ""}, {number: "V-2", balance: 500, due: ""}]})), /2 000 FCFA\.\n\nV-1 : 1 500 FCFA/);
  assert.ok(whatsappLink("77 000 00 01", "Bonjour & merci").startsWith("https://wa.me/221770000001?text=Bonjour%20%26"));
  assert.equal(whatsappLink("", "A"), "https://wa.me/?text=A");
  cream.active = 0;
  const catalog = plain(catalogMessage(state.products, state.settings));
  assert.ok(catalog.includes("• Savon karité : 1 500 FCFA") && !catalog.includes("Crème"));
  assert.throws(() => catalogMessage([], state.settings), /Aucun produit/);
});
