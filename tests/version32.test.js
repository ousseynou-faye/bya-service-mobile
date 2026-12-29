import assert from "node:assert/strict";
import test from "node:test";
import {addOperation, amendSale, blank, cancelPurchase, cancelSale, correctPurchase, exchangeSale, methodLabel, netTotal, offset, packStatus,
  remaining, returnSale, saveContact, saveLots, saveProduct, settleSale, today} from "../app/src/model.js";
import {bootstrap, clientSummary, expiring, productHistory, replenishment, report, stockTotals, supplierSummary} from "../app/src/reports.js";
import {clientStats, forecast, insights} from "../app/src/insights.js";
import {changeDrawer, drawer} from "../app/src/drawer.js";
import {backupData, backupFile} from "../app/src/backup.js";
import {ticketMessage} from "../app/src/messages.js";
import {waitAfter} from "../app/src/lock.js";

let serial = 0;
const key = () => "test-version32-" + String(++serial).padStart(6, "0");
const day = today();
const roundTrip = state => assert.deepEqual(backupData(JSON.parse(backupFile(state))), state);
const cash = (state, method, date = day) => drawer(state, date).channels.find(c => c.method === method);

// Savon : 20 unités à 800. Crème : 10 unités à 3 000. Achats datés d’hier, réglés par Wave.
function shop() {
  const state = blank();
  const soap = saveProduct(state, {sku: "S1", name: "Savon", category: "Savons", price: 1500, wholesale: 1200, threshold: 2});
  const cream = saveProduct(state, {sku: "C1", name: "Crème", category: "Soins du corps", price: 5000, threshold: 2});
  const client = saveContact(state, {kind: "client", name: "Awa"}), supplier = saveContact(state, {kind: "supplier", name: "Grossiste"});
  addOperation(state, "purchase", {request_key: key(), day: offset(day, -1), method: "Wave",
    lines: [{product_id: soap.id, quantity: 20, unit: 800}, {product_id: cream.id, quantity: 10, unit: 3000}]});
  const sell = (lines, extra = {}) => addOperation(state, "sale", {request_key: key(), method: "Espèces", lines: lines.map(([p, quantity]) => ({product_id: p.id, quantity})), ...extra});
  return {state, soap, cream, client, supplier, sell};
}

test("Paiement mixte : chaque moyen reçoit sa part, en caisse et au bilan", () => {
  const {state, soap, client, sell} = shop();
  const split = [{method: "Espèces", amount: 1000}, {method: "Wave", amount: 2000}];
  const sale = sell([[soap, 2]], {split});
  assert.equal(methodLabel(sale), "Espèces + Wave");
  assert.deepEqual([cash(state, "Espèces").sales, cash(state, "Wave").sales, report(state, day, day).collected], [1000, 2000, 3000]);
  assert.throws(() => sell([[soap, 2]], {split: [split[0], {method: "Wave", amount: 1000}]}), /somme/);
  assert.throws(() => sell([[soap, 2]], {split: [split[0], {method: "Espèces", amount: 2000}]}), /différents/);
  const credit = sell([[soap, 4]], {split, payment_mode: "partial", deposit: 3000, contact_id: client.id});
  assert.equal(remaining(credit), 3000);
  assert.match(ticketMessage(sale), /Payé par Espèces \+ Wave/);
  roundTrip(state);
  cancelSale(state, {reason: "Erreur"}, sale.id);
  assert.deepEqual([cash(state, "Espèces").reversals, cash(state, "Wave").reversals], [-1000, -2000]);
  amendSale(state, {request_key: key(), revision: 0, paymentCount: 0, day, method: "Wave", contact_id: client.id, payment_mode: "partial", deposit: 500,
    lines: [{product_id: soap.id, quantity: 4, unit: 1500}]}, credit.id);
  assert.equal(state.operations.at(-1).split, undefined);
  roundTrip(state);
});

test("Retour partiel : remise au prorata, dette réduite en premier, stock et bilan justes", () => {
  const {state, soap, cream, client, sell} = shop();
  const sale = sell([[soap, 3], [cream, 1]], {discount: 950, contact_id: client.id});
  const back = {request_key: key(), reason: "Ne convient pas", method: "Wave", lines: [{product_id: soap.id, quantity: 1}]};
  const first = returnSale(state, back, sale.id);
  returnSale(state, back, sale.id);
  assert.equal(first.returns.length, 1);
  assert.deepEqual([first.returns[0].amount, soap.stock, netTotal(first)], [1350, 18, 7200]);
  assert.deepEqual([cash(state, "Wave").reversals, report(state, day, day).revenue, report(state, day, day).collected], [-1350, 7200, 7200]);
  assert.throws(() => returnSale(state, {...back, request_key: key(), lines: [{product_id: soap.id, quantity: 3}]}, sale.id), /Quantité rendue/);
  assert.throws(() => cancelSale(state, {reason: "Erreur"}, sale.id), /retour/);
  // Rendre tout le reste ramène exactement le ticket à zéro. Un article abîmé ne revient pas en stock et son coût reste compté.
  returnSale(state, {...back, request_key: key(), restock: false, lines: [{product_id: soap.id, quantity: 2}, {product_id: cream.id, quantity: 1}]}, sale.id);
  const r = report(state, day, day);
  assert.deepEqual([r.revenue, r.collected, r.units_sold, r.sale_count, r.discounts, r.cost_of_sales, soap.stock, cream.stock], [0, 0, 0, 0, 0, 4600, 18, 9]);
  roundTrip(state);
  const credit = sell([[soap, 2]], {payment_mode: "partial", deposit: 1000, contact_id: client.id});
  const settled = returnSale(state, {...back, request_key: key()}, credit.id);
  assert.deepEqual([settled.returns[0].refund, remaining(settled), bootstrap(state).balances[client.id]], [0, 500, 500]);
  const over = returnSale(state, {...back, request_key: key()}, credit.id);
  assert.deepEqual([over.returns[1].refund, remaining(over)], [1000, 0]);
  assert.equal(clientStats(state)[client.id].total, 0);
  roundTrip(state);
  const corrupt = JSON.parse(backupFile(state));
  corrupt.data.operations[1].returns[0].amount++;
  assert.throws(() => backupData(corrupt), /incohérente/);
});

test("Échange : seule la différence passe en caisse, avec un seul moyen de paiement", () => {
  const {state, soap, cream, sell} = shop();
  const sale = sell([[soap, 1]]);
  const data = {request_key: key(), method: "Wave", lines: [{product_id: cream.id, quantity: 1}],
    exchange: {request_key: key(), sale_id: sale.id, reason: "Échange", lines: [{product_id: soap.id, quantity: 1}]}};
  assert.throws(() => exchangeSale(structuredClone(state), {...data, payment_mode: "partial"}), /une fois/);
  const ticket = exchangeSale(state, data);
  assert.equal(exchangeSale(state, data).id, ticket.id);
  assert.deepEqual([ticket.exchange.refund, soap.stock, cream.stock, state.operations.length], [1500, 20, 9, 3]);
  assert.equal(cash(state, "Wave").sales + cash(state, "Wave").reversals, 3500);
  assert.throws(() => amendSale(state, {}, sale.id), /Identifiant|échange/);
  roundTrip(state);
});

test("Dates de péremption : la plus proche sort d’abord et revient avec un retour", () => {
  const {state, soap, sell} = shop();
  const soon = offset(day, 20), late = offset(day, 400);
  for (const [expiry, quantity] of [[late, 5], [soon, 4]]) addOperation(state, "purchase", {request_key: key(), method: "Wave", lines: [{product_id: soap.id, quantity, unit: 800, expiry}]});
  assert.deepEqual(expiring(state).map(l => [l.expiry, l.quantity, l.expired]), [[soon, 4, false]]);
  const sale = sell([[soap, 6]]);
  assert.deepEqual(soap.lots, [{expiry: late, quantity: 3}]);
  returnSale(state, {request_key: key(), reason: "Retour", method: "Wave", lines: [{product_id: soap.id, quantity: 5}]}, sale.id);
  assert.deepEqual(soap.lots, [{expiry: soon, quantity: 4}, {expiry: late, quantity: 4}]);
  roundTrip(state);
  assert.throws(() => saveLots(state, {lots: [{expiry: soon, quantity: 99}]}, soap.id), /dépassent/);
  saveLots(state, {lots: [{expiry: offset(day, -1), quantity: 2}, {expiry: offset(day, -1), quantity: 1}]}, soap.id);
  assert.deepEqual(expiring(state).map(l => [l.quantity, l.expired]), [[3, true]]);
  addOperation(state, "adjust", {request_key: key(), note: "Périmé", lines: [{product_id: soap.id, quantity: -3}]});
  assert.equal(soap.lots, undefined);
  roundTrip(state);
});

test("Prix de gros : appliqué sur demande, prix normal pour les produits sans tarif", () => {
  const {state, soap, cream, sell} = shop();
  const sale = sell([[soap, 2], [cream, 1]], {tariff: "wholesale"});
  assert.deepEqual([sale.total, sale.tariff], [7400, "wholesale"]);
  assert.throws(() => saveProduct(state, {sku: "S1", name: "Savon", category: "Savons", price: 1000}, soap.id), /gros/);
  assert.throws(() => sell([[soap, 1]], {tariff: "wholesale", lines: [{product_id: soap.id, quantity: 1, unit: 1500}]}), /prix/);
  // Modifier la vente garde les prix du ticket
  const edited = amendSale(state, {request_key: key(), revision: 0, paymentCount: 0, day, method: "Wave", tariff: "wholesale", lines: [{product_id: soap.id, quantity: 3, unit: 1200}]}, sale.id);
  assert.deepEqual([edited.total, edited.tariff], [3600, "wholesale"]);
  roundTrip(state);
});

test("Pack : disponibilité calculée, produits retirés du stock, retour et modification", () => {
  const {state, soap, cream, sell} = shop();
  const base = {sku: "P1", name: "Pack duo", category: "Packs", price: 7000, components: [{product_id: soap.id, quantity: 3}, {product_id: cream.id, quantity: 1}]};
  const pack = saveProduct(state, base);
  assert.deepEqual(packStatus(state, pack), {stock: 6, average: 540000});
  assert.equal(bootstrap(state).products.find(p => p.id === pack.id).stock, 6);
  assert.equal(replenishment(state).length, 0);
  const sale = sell([[pack, 2], [soap, 1]]);
  assert.deepEqual([soap.stock, cream.stock, pack.stock, state.movements.filter(m => m.operation_id === sale.id).length], [13, 8, 0, 2]);
  assert.equal(report(state, day, day).cost_of_sales, 2 * 5400 + 800);
  assert.deepEqual([forecast(state)[soap.id].units, forecast(state)[pack.id].units, productHistory(state, soap.id).sales.units], [7, 2, 7]);
  assert.equal(stockTotals(bootstrap(state).products).units, 21n);
  roundTrip(state);
  returnSale(state, {request_key: key(), reason: "Retour", method: "Wave", lines: [{product_id: pack.id, quantity: 1}]}, sale.id);
  assert.deepEqual([soap.stock, cream.stock], [16, 9]);
  const other = sell([[pack, 1]]);
  // La composition change ensuite : l’ancien ticket garde la sienne
  saveProduct(state, {...base, components: [{product_id: soap.id, quantity: 1}]}, pack.id);
  amendSale(state, {request_key: key(), revision: 0, paymentCount: 0, day, method: "Wave", lines: [{product_id: pack.id, quantity: 2, unit: 7000}]}, other.id);
  assert.deepEqual([soap.stock, cream.stock], [10, 7]);
  roundTrip(state);
  cancelSale(state, {reason: "Erreur"}, other.id);
  assert.deepEqual([soap.stock, cream.stock], [16, 9]);
  roundTrip(state);
  assert.throws(() => sell([[pack, 10], [soap, 7]]), /insuffisant/);
  assert.throws(() => addOperation(state, "purchase", {request_key: key(), method: "Wave", lines: [{product_id: pack.id, quantity: 1, unit: 1}]}), /pack/);
  assert.throws(() => saveProduct(state, {...base, sku: "P2", components: [{product_id: pack.id, quantity: 1}]}), /autre pack/);
  assert.throws(() => saveProduct(state, {...base, sku: "S1", components: [{product_id: cream.id, quantity: 1}]}, soap.id), /historique/);
});

test("Dette fournisseur : versement, règlement, échéance et trésorerie", () => {
  const {state, soap, supplier} = shop();
  const buy = {request_key: key(), method: "Espèces", contact_id: supplier.id, payment_mode: "partial", deposit: 3000, due: day, lines: [{product_id: soap.id, quantity: 10, unit: 900}]};
  assert.throws(() => addOperation(state, "purchase", {...buy, contact_id: null}), /fournisseur/);
  const purchase = addOperation(state, "purchase", buy);
  assert.deepEqual([bootstrap(state).owed.map(o => o.balance), bootstrap(state).expected], [[6000], []]);
  assert.deepEqual([report(state, day, day).purchases_total, report(state, day, day).purchases_paid, report(state, day, day).net_flow], [9000, 3000, -3000]);
  settleSale(state, {request_key: key(), amount: 2000, method: "Wave"}, purchase.id);
  assert.deepEqual([cash(state, "Espèces").purchases, cash(state, "Wave").purchases, supplierSummary(state, supplier.id).owed], [3000, 2000, 4000]);
  assert.equal(report(state, day, day).journal.find(j => j.kind === "payout").flow, -2000);
  assert.deepEqual(clientSummary(state, supplier.id).credits, []);
  roundTrip(state);
  cancelPurchase(state, {reason: "Marchandise rendue"}, purchase.id);
  assert.deepEqual([cash(state, "Espèces").reversals, cash(state, "Wave").reversals, bootstrap(state).owed.length, report(state, day, day).net_flow], [3000, 2000, 0, 0]);
  assert.deepEqual([soap.stock, soap.average], [20, 80000]);
  roundTrip(state);
});

test("Achat erroné : annulation bloquée si le stock est vendu, correction possible", () => {
  const {state, soap, sell} = shop();
  const lines = quantity => [{product_id: soap.id, quantity, unit: 900}];
  const wrong = addOperation(state, "purchase", {request_key: key(), day: offset(day, -1), method: "Espèces", lines: lines(100)});
  sell([[soap, 30]]);
  assert.throws(() => cancelPurchase(state, {reason: "Erreur"}, wrong.id), /Corrigez/);
  const fix = {request_key: key(), day: offset(day, -1), method: "Espèces", lines: lines(12)};
  const right = correctPurchase(state, fix, wrong.id);
  assert.equal(correctPurchase(state, fix, wrong.id).id, right.id);
  assert.deepEqual([soap.stock, cash(state, "Espèces", offset(day, -1)).purchases + -cash(state, "Espèces", offset(day, -1)).reversals], [2, 10800]);
  assert.equal(report(state, offset(day, -1), day).purchases_total, 46000 + 10800);
  roundTrip(state);
});

test("Correction d’un achat dont la caisse est clôturée : la différence passe aujourd’hui", () => {
  const {state, soap} = shop();
  const before = offset(day, -1);
  const wrong = addOperation(state, "purchase", {request_key: key(), day: before, method: "Espèces", lines: [{product_id: soap.id, quantity: 10, unit: 900}]});
  changeDrawer(state, "open", {day: before, opening: 20000});
  changeDrawer(state, "close", {day: before, expected: 11000, counted: 11000});
  const fix = {request_key: key(), method: "Espèces", lines: [{product_id: soap.id, quantity: 12, unit: 900}]};
  assert.throws(() => correctPurchase(structuredClone(state), {...fix, day: before}, wrong.id), /clôturée/);
  correctPurchase(state, {...fix, day}, wrong.id);
  assert.deepEqual([drawer(state, before).expected, cash(state, "Espèces").reversals - cash(state, "Espèces").purchases], [11000, -1800]);
  roundTrip(state);
});

test("Attente après des codes incorrects", () => {
  assert.deepEqual([1, 4, 5, 6, 7, 20].map(waitAfter), [0, 0, 30, 60, 120, 900]);
});

test("3 000 opérations au hasard gardent stock, caisse, bilan et sauvegarde cohérents", () => {
  let seed = 7;
  const rand = n => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) % n;
  };
  const kinds = Array(10).fill(0);
  const pickOne = list => list[rand(list.length)], methods = ["Espèces", "Wave", "Orange Money"];
  for (let round = 0; round < 20; round++) {
    let {state, soap, cream, client, supplier} = shop();
    const pack = saveProduct(state, {sku: "P1", name: "Pack", category: "Packs", price: 6000, wholesale: 5500, components: [{product_id: soap.id, quantity: 2}, {product_id: cream.id, quantity: 1}]});
    const all = [soap.id, cream.id, pack.id], simple = [soap.id, cream.id];
    for (let i = 0; i < 150; i++) {
      const copy = structuredClone(state), request_key = key(), date = offset(day, -rand(4)), method = pickOne(methods);
      const op = pickOne(copy.operations), lines = (ids, unit) => ids.filter(() => rand(2)).map(product_id => ({product_id, quantity: 1 + rand(5), ...(unit ? {unit: 500 + rand(3000), ...(rand(2) ? {expiry: offset(day, rand(300) - 20)} : {})} : {})}));
      const choice = rand(10), credit = rand(3) ? {} : {payment_mode: "partial", deposit: rand(3000)};
      try {
        [() => addOperation(copy, "sale", {request_key, day: date, method, contact_id: client.id, discount: rand(2) * rand(900), tariff: rand(3) ? "" : "wholesale", lines: lines(all), ...credit}),
          () => addOperation(copy, "purchase", {request_key, day: date, method, contact_id: supplier.id, lines: lines(simple, true), ...credit}),
          () => returnSale(copy, {request_key, reason: "Retour", method, restock: Boolean(rand(4)), lines: op.lines.map(l => ({product_id: l.product_id, quantity: 1 + rand(2)}))}, op.id),
          () => cancelSale(copy, {reason: "Erreur"}, op.id),
          () => cancelPurchase(copy, {reason: "Erreur"}, op.id),
          () => correctPurchase(copy, {request_key, day: date, method, lines: lines(simple, true)}, op.id),
          () => settleSale(copy, {request_key, amount: 1 + rand(2000), method}, op.id),
          () => exchangeSale(copy, {request_key, method, lines: lines(all), exchange: {request_key: key(), sale_id: op.id, reason: "Échange", lines: [{product_id: op.lines[0].product_id, quantity: 1}]}}),
          () => amendSale(copy, {request_key, revision: op.edits?.length || 0, paymentCount: op.credit?.payments.length || 0, day: op.day, method, contact_id: client.id,
            lines: lines(all).map(l => ({...l, unit: 1000 + rand(4000)}))}, op.id),
          () => addOperation(copy, "adjust", {request_key, note: "Comptage", lines: [{product_id: pickOne(simple), quantity: rand(7) - 3}]})][choice]();
      } catch (error) {
        assert.ok(error.message && error.constructor === Error, error.stack);
        continue;
      }
      state = copy;
      kinds[choice]++;
    }
    roundTrip(state);
    const start = offset(day, -4), r = report(state, start, day), days = [4, 3, 2, 1, 0].map(n => drawer(state, offset(day, -n)));
    const sum = pick => days.reduce((total, d) => total + d.channels.reduce((t, c) => t + pick(c), 0), 0);
    // Le mouvement net du bilan est la somme des caisses des mêmes jours
    assert.equal(r.net_flow, sum(c => c.sales - c.purchases + c.reversals));
    assert.equal(r.journal.reduce((total, j) => total + j.flow, 0), r.net_flow);
    assert.equal(r.series.reduce((total, d) => total + d.total, 0), r.revenue);
    const detail = insights(state, start, day);
    assert.ok(Math.abs(detail.products.reduce((total, p) => total + p.margin, 0) - r.gross_margin) <= 3);
    // Ce que doivent les clients = ventes nettes − encaissements
    const debts = state.operations.filter(o => o.kind === "sale").reduce((total, o) => total + remaining(o), 0);
    assert.equal(debts, r.revenue - r.collected);
    for (const p of state.products) assert.ok((p.lots || []).reduce((total, l) => total + l.quantity, 0) <= p.stock && p.average >= 0);
  }
  // Chaque type d’opération a bien été exercé
  assert.ok(kinds.every(n => n > 15), kinds.join(" "));
});
