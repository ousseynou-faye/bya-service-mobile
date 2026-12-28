import assert from "node:assert/strict";
import {readdir, readFile} from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import {activateProduct, addExpense, addOperation, blank, cancelExpense, cancelSale, saveProduct, today} from "../app/src/model.js";
import {bootstrap, clientSummary, productHistory, replenishment, report, stockLevel, stockTotals} from "../app/src/reports.js";
import {backupData, backupFile} from "../app/src/backup.js";
import {changeDrawer, drawer} from "../app/src/drawer.js";
import {amendSale, remaining, saveContact, settleSale} from "../app/src/model.js";

test("Pack à 7 000 FCFA, acompte Wave puis solde en espèces deux jours après", () => {
  const {state, item} = fixture();
  const day = "2025-04-10", later = "2025-04-12";
  const client = saveContact(state, {kind:"client", name:"Cliente exemple"});
  saveProduct(state, {...product, price:7000}, item.id);
  const data = {day, contact_id:client.id, request_key:"vente-credit-00001", payment_mode:"partial", method:"Wave",
    deposit:3000, due:later, lines:[{product_id:item.id, quantity:1}]};
  assert.throws(() => addOperation(state, "sale", {...data, contact_id:null}), /cliente/);
  assert.throws(() => addOperation(state, "sale", {...data, deposit:7001}), /Acompte/);
  const ticket = addOperation(state, "sale", data);
  assert.equal(remaining(ticket), 4000);
  assert.equal(bootstrap(state).balances[client.id], 4000);
  changeDrawer(state, "open", {day, opening:0});
  changeDrawer(state, "close", {day, expected:0, counted:0});
  const pay = {day:later, amount:4000, method:"Espèces", request_key:"reglement-test-0001"};
  assert.throws(() => settleSale(state, {...pay, day}, ticket.id), /clôturée/);
  assert.throws(() => settleSale(state, {...pay, amount:4001}, ticket.id), /Montant/);
  assert.equal(remaining(settleSale(state, pay, ticket.id)), 0);
  settleSale(state, pay, ticket.id);
  const first = report(state, day, day), second = report(state, later, later);
  assert.deepEqual([first.revenue, first.collected, first.channels.Wave, second.revenue, second.net_flow], [7000,3000,3000,0,4000]);
  assert.deepEqual([drawer(state,day).expected, drawer(state,later).expected, item.stock], [0,4000,4]);
  assert.deepEqual(backupData(JSON.parse(backupFile(state))), state);
  cancelSale(state, {reason:"Retour"}, ticket.id);
  assert.equal(drawer(state).channels.find(c=>c.method==="Wave").reversals,-3000);
  assert.equal(drawer(state).channels[0].reversals,-4000);
  assert.equal(item.stock,5);
  assert.deepEqual(backupData(JSON.parse(backupFile(state))), state);
});

test("La fiche regroupe les achats et la liste des échéances retient uniquement les soldes exigibles", () => {
  const {state, item} = fixture();
  const client = saveContact(state, {kind:"client", name:"Cliente exemple"});
  const base = {day:"2025-04-10", method:"Wave", contact_id:client.id, lines:[{product_id:item.id, quantity:1}]};
  const credit = {...base, payment_mode:"partial", deposit:500};
  addOperation(state, "sale", {...base, request_key:"achat-comptant-0001"});
  const late = addOperation(state, "sale", {...credit, due:"2025-04-12", request_key:"credit-retard-0001"});
  const current = addOperation(state, "sale", {...credit, due:today(), request_key:"credit-du-jour-001"});
  addOperation(state, "sale", {...credit, due:"2099-04-12", request_key:"credit-futur-00001"});
  addOperation(state, "sale", {...credit, request_key:"credit-sans-date-01"});
  const expected = () => bootstrap(state).expected.map(s => s.id);
  assert.deepEqual(expected(), [late.id, current.id]);
  const account = () => clientSummary(state, client.id);
  assert.deepEqual([account().total, account().due, account().purchases.length], [6000,"2025-04-12",5]);
  assert.equal(account().purchases[0].articles, "1 × Savon");
  settleSale(state, {day:today(), amount:1500, method:"Wave", request_key:"solde-credit-00001"}, late.id);
  cancelSale(state, {reason:"Retour"}, current.id);
  assert.deepEqual(expected(), []);
  assert.deepEqual([account().total, account().due, account().purchases.length], [3000,"2099-04-12",4]);
});

test("Vente à crédit sans acompte, échéance et anciens tickets payés", () => {
  const {state, item} = fixture();
  const client = saveContact(state, {kind:"client", name:"Cliente"});
  const data = {day:"2025-03-03", method:"Wave", contact_id:client.id,
    request_key:"ancienne-vente-0001", lines:[{product_id:item.id, quantity:1}]};
  const old = addOperation(state, "sale", data);
  assert.equal(remaining(old), 0);
  const credit = {...data, payment_mode:"partial", request_key:"nouvelle-vente-00001", deposit:0};
  assert.throws(() => addOperation(state, "sale", {...credit, due:"2025-03-02"}), /échéance/);
  const sale = addOperation(state, "sale", credit);
  assert.equal(remaining(sale), 2000);
  assert.equal(report(state, data.day, data.day).collected, 2000);
  settleSale(state, {day:data.day, amount:500, method:"Espèces", request_key:"fraction-0000000001"}, sale.id);
  assert.equal(bootstrap(state).balances[client.id], 1500);
  const backup = JSON.parse(backupFile(state));
  assert.deepEqual(backupData(backup), state);
  backup.data.operations.at(-1).credit.payments[0].amount = 2001;
  assert.throws(() => backupData(backup), /incohérente/);
});

test("Clôture avec écart, paiement Wave et conservation de la journée", () => {
  const {state, item} = fixture();
  const day = today();
  changeDrawer(state, "open", {day, opening: 10000});
  for (const [method, price] of [["Espèces", 25000], ["Wave", 8000]]) {
    saveProduct(state, {...product, price}, item.id);
    addOperation(state, "sale", {request_key: "vente-test-" + price + "-01", method,
      lines: [{product_id: item.id, quantity: 1}]});
  }
  addExpense(state, {request_key: "transport-test-001", method: "Espèces", amount: 3000, category: "Transport", note: "Livraison"});
  const view = drawer(state, day);
  assert.equal(view.expected, 32000);
  assert.equal(view.channels.find(c => c.method === "Wave").sales, 8000);
  const close = {day, expected: 32000, counted: 31500};
  assert.throws(() => changeDrawer(state, "close", {...close, expected: 31000}), /changé/);
  assert.throws(() => changeDrawer(state, "close", close), /écart/);
  const result = changeDrawer(state, "close", {...close, reason: "Erreur de monnaie"});
  assert.equal(result.closed.gap, -500);
  assert.throws(() => cancelExpense(state, state.expenses[0].id), /clôturée/);
  assert.deepEqual(backupData(JSON.parse(backupFile(state))), state);
  const corrupt = JSON.parse(backupFile(state));
  corrupt.data.sessions[0].closed.expected++;
  assert.throws(() => backupData(corrupt), /incohérente/);
});

test("Une annulation ultérieure est datée du remboursement et conserve la clôture précédente", () => {
  const {state, item} = fixture();
  const day = "2025-01-10";
  const sale = addOperation(state, "sale", {day, request_key: "vente-passee-00001", method: "Espèces",
    lines: [{product_id: item.id, quantity: 1}]});
  changeDrawer(state, "open", {day, opening: 5000});
  changeDrawer(state, "close", {day, expected: 7000, counted: 7000});
  cancelSale(state, {reason: "Remboursement en espèces"}, sale.id);
  assert.equal(drawer(state, day).expected, 7000);
  assert.equal(drawer(state).channels[0].reversals, -2000);
  assert.deepEqual(backupData(JSON.parse(backupFile(state))), state);
});

test("Classement des anciennes sorties et retrait unique après un réessai", () => {
  const {state} = fixture();
  const day = today();
  delete state.sessions;
  delete state.withdrawals;
  state.operations[0].method = "";
  const restored = backupData(JSON.parse(backupFile(state)));
  changeDrawer(restored, "open", {day, opening: 10000});
  assert.throws(() => changeDrawer(restored, "close", {day, counted: 10000, expected: 10000}), /anciennes/);
  changeDrawer(restored, "classify", {day, kind:"purchase", id:1, method:"Espèces"});
  const withdrawal = {day, request_key:"retrait-boutique-001", method:"Espèces", amount:1500, note:"Retrait personnel"};
  changeDrawer(restored, "withdraw", withdrawal);
  changeDrawer(restored, "withdraw", withdrawal);
  assert.equal(drawer(restored, day).expected, 4500);
  assert.equal(report(restored).result, 0);
  assert.equal(report(restored).net_flow, -5500);
  assert.deepEqual(backupData(JSON.parse(backupFile(restored))), restored);
});

const product = {sku: "S001", name: "Savon", category: "Savons", price: 2000, threshold: 3};
test("Le comptage rejette un stock périmé et conserve sa trace après restauration", () => {
  const {state, item} = fixture();
  const data = {request_key: "comptage-0000000001", note: "Inventaire physique", lines: [
    {product_id: item.id, expected_stock: 5, quantity: -2}]};
  addOperation(state, "adjust", data);
  addOperation(state, "adjust", data);
  assert.equal(item.stock, 3);
  assert.throws(() => addOperation(state, "adjust", {...data, request_key: "comptage-0000000002"}), /stock a changé/);
  assert.deepEqual(backupData(JSON.parse(backupFile(state))), state);
});

test("Le bilan rapproche remises, coût vendu, dépenses et variation de trésorerie", () => {
  const {state, item} = fixture();
  const sale = addOperation(state, "sale", {request_key: "vente-bilan-000001", method: "Wave", discount: 500,
    lines: [{product_id: item.id, quantity: 2}]});
  addExpense(state, {request_key: "frais-bilan-000001", method: "Espèces", category: "Transport", amount: 300, note: "Livraison"});
  const r = report(state);
  assert.deepEqual([r.gross_sales, r.discounts, r.revenue, r.units_sold, r.cost_of_sales, r.result, r.net_flow],
    [4000, 500, 3500, 2, 1600, 1600, -800]);
  cancelSale(state, {reason: "Retour"}, sale.id);
  const after = report(state);
  assert.deepEqual([after.gross_sales, after.discounts, after.units_sold, after.result, after.net_flow], [0, 0, 0, -300, -4300]);
});
function fixture() {
  const state = blank();
  const item = saveProduct(state, product);
  addOperation(state, "purchase", {request_key: "achat-0000000000000", method: "Wave", lines: [{product_id: item.id, quantity: 5, unit: 800}]});
  return {state, item};
}

test("Correction du panier sur le même ticket, prix historique, stock, caisse et restauration", () => {
  const {state, item} = fixture();
  const other = saveProduct(state, {...product, sku:"P02", name:"Pack"});
  addOperation(state, "purchase", {request_key:"achat-pack-000000001", method:"Wave", lines:[{product_id:other.id, quantity:3, unit:1000}]});
  const sale = addOperation(state,"sale",{request_key:"vente-a-editer-0001",method:"Wave",lines:[{product_id:item.id,quantity:5}]});
  saveProduct(state, {...product,price:2500},item.id);
  const edit = {request_key:"modification-0000001",revision:0,paymentCount:0,day:sale.day,note:"Correction du panier",
    method:"Espèces",discount:500,lines:[{product_id:item.id,quantity:2,unit:2000},{product_id:other.id,quantity:1,unit:3500}]};
  const result = amendSale(state,edit,sale.id);
  assert.deepEqual([result.number,result.total,item.stock,other.stock,report(state).channels["Espèces"],report(state).channels.Wave],
    [sale.number,7000,3,2,7000,0]);
  amendSale(state,edit,sale.id);
  assert.equal(state.operations.filter(o=>o.kind === "sale").length,1);
  assert.deepEqual(backupData(JSON.parse(backupFile(state))),state);
  const again = {...edit,request_key:"modification-0000002",revision:1,lines:[{product_id:other.id,quantity:2,unit:3500}]};
  const snapshot = structuredClone(state);
  assert.throws(()=>amendSale(state,{...again,revision:0},sale.id),/changé/);
  assert.throws(()=>amendSale(state,{...again,lines:[{product_id:other.id,quantity:4,unit:3500}]},sale.id),/insuffisant/);
  assert.deepEqual(state,snapshot);
  amendSale(state,again,sale.id);
  assert.deepEqual([item.stock,other.stock],[5,1]);
  cancelSale(state,{reason:"Retour"},sale.id);
  assert.throws(()=>amendSale(state,{...again,request_key:"modification-0000003"},sale.id),/validée/);
  assert.deepEqual([item.stock,other.stock],[5,3]);
  assert.deepEqual(backupData(JSON.parse(backupFile(state))),state);
});

test("La correction conserve les règlements existants et protège les journées clôturées", () => {
  const {state,item} = fixture();
  const client = saveContact(state,{kind:"client",name:"Cliente test"});
  const sale = addOperation(state,"sale",{request_key:"vente-credit-edit001",method:"Wave",payment_mode:"partial",
    deposit:500,contact_id:client.id,lines:[{product_id:item.id,quantity:2}]});
  settleSale(state,{request_key:"paiement-credit-0001",amount:1500,method:"Espèces"},sale.id);
  const edit = {request_key:"modifier-credit-0001",revision:0,paymentCount:1,day:sale.day,method:"Wave",
    contact_id:client.id,payment_mode:"partial",deposit:1000,lines:[{product_id:item.id,quantity:1,unit:3000}]};
  assert.throws(()=>amendSale(state,{...edit,paymentCount:0},sale.id),/changé/);
  assert.throws(()=>amendSale(state,{...edit,discount:1000},sale.id),/inférieur/);
  assert.equal(remaining(amendSale(state,edit,sale.id)),500);
  assert.equal(report(state).collected,2500);
  changeDrawer(state,"open",{day:sale.day,opening:0});
  changeDrawer(state,"close",{day:sale.day,expected:1500,counted:1500});
  assert.throws(()=>amendSale(state,{...edit,revision:1,request_key:"modifier-credit-0002"},sale.id),/clôturée/);
  assert.deepEqual(backupData(JSON.parse(backupFile(state))),state);
});

test("Stock restant après vente, annulation et comptage physique", () => {
  const {state, item} = fixture();
  const totals = () => stockTotals(state.products);
  assert.equal(totals().units, 5n);
  const sale = addOperation(state, "sale", {request_key:"stock-vente-00000001", method:"Wave", lines:[{product_id:item.id, quantity:2}]});
  assert.deepEqual(totals(), {units:3n, cost:240000n, retail:3n * BigInt(item.price), zeroCost:0});
  cancelSale(state, {reason:"Retour"}, sale.id);
  assert.equal(totals().cost, 400000n);
  addOperation(state, "adjust", {request_key:"stock-comptage-00001", note:"Comptage", lines:[{product_id:item.id, quantity:-5}]});
  assert.equal(stockLevel(item), "empty");
  assert.deepEqual(totals(), {units:0n, cost:0n, retail:0n, zeroCost:0});
});

test("Sommes exactes même au-delà de la précision des nombres flottants", () => {
  const p = {active:1, stock:100000000, average:999999999, price:10000000, threshold:5};
  const free = {...p, stock:5, average:0, price:100};
  assert.deepEqual(stockTotals([p, free, {...p, active:0}]),
    {units:100000005n, cost:99999999900000000n, retail:1000000000000500n, zeroCost:1});
  assert.equal(stockLevel(free), "low");
  assert.equal(stockLevel(p), "available");
});

test("Les catalogues de deux installations évoluent indépendamment", () => {
  const {state, item} = fixture();
  assert.equal(bootstrap(blank()).products.length, 0);
  assert.equal(item.stock, 5);
  assert.equal(item.average, 80_000);
  assert.throws(() => saveProduct(state, {...product, sku: "s001"}), /existe/);
  assert.throws(() => activateProduct(state, {active: 0}, item.id), /stock/);
});

test("Vente, réessai et annulation préservent le stock et les totaux", () => {
  const {state, item} = fixture();
  const sale = {request_key: "vente-0000000000000", method: "Wave", discount: 100,
    lines: [{product_id: item.id, quantity: 3, unit: 2000}]};
  const ticket = addOperation(state, "sale", sale);
  assert.equal(ticket.total, 5900);
  assert.equal(addOperation(state, "sale", sale).id, ticket.id);
  assert.throws(() => addOperation(state, "sale", {...sale, discount: 0}), /déjà servi/);
  assert.equal(item.stock, 2);
  assert.equal(replenishment(state)[0].quantity, 4);
  assert.equal(report(state).gross_margin, 3500);
  assert.equal(productHistory(state, item.id).sales.units, 3);
  cancelSale(state, {reason: "Retour"}, ticket.id);
  cancelSale(state, {reason: "Retour"}, ticket.id);
  assert.equal(item.stock, 5);
  assert.equal(productHistory(state, item.id).sales.units, 0);
  assert.equal(report(state).revenue, 0);
  assert.equal(state.movements.length, 3);
});

test("Une vente invalide ne crée ni ticket ni mouvement partiel", () => {
  const {state, item} = fixture();
  assert.throws(() => addOperation(state, "sale", {request_key: "vente-0000000000001", method: "Wave",
    lines: [{product_id: item.id, quantity: 1}, {product_id: 9, quantity: 1}]}), /introuvable/);
  assert.equal(item.stock, 5);
  assert.equal(state.operations.length, 1);
  assert.equal(state.movements.length, 1);
});

test("Une sauvegarde relit le journal et rejette un stock falsifié", () => {
  const {state, item} = fixture();
  const expense = addExpense(state, {request_key: "depense-000000000000", method: "Espèces", category: "Transport", note: "Livraison", amount: 500});
  assert.equal(report(state, today(), today()).expenses_total, 500);
  cancelExpense(state, expense.id);
  assert.equal(report(state).expenses_total, 0);
  const backup = JSON.parse(backupFile(state));
  assert.deepEqual(backupData(backup), state);
  item.stock = 42;
  assert.throws(() => backupData(JSON.parse(backupFile(state))), /incohérente/);
});

test("Le cache hors connexion couvre les fichiers et résout une publication en sous-dossier", async () => {
  const script = await readFile(new URL("../app/sw.js", import.meta.url), "utf8");
  const handlers = new Map(), cached = new Map();
  const scope = "https://example.test/bya-service-mobile/";
  const cache = {addAll: async requests => {
    for (const request of requests) {
      const path = new URL(request.url).pathname.slice(new URL(scope).pathname.length);
      cached.set(request.url, await readFile(new URL("../app/" + path, import.meta.url)));
    }
  }, match: key => cached.get(key)};
  vm.runInNewContext(script, {URL, Request, caches: {open: async () => cache},
    self: {registration: {scope}, addEventListener: (name, action) => handlers.set(name, action)}});
  let installing;
  handlers.get("install")({waitUntil: promise => { installing = promise; }});
  await installing;
  // Tout fichier de l’interface ou des règles métier doit être disponible hors connexion
  for (const folder of ["src", "ui"]) {
    for (const file of await readdir(new URL("../app/" + folder, import.meta.url))) assert.ok(cached.has(scope + folder + "/" + file), folder + "/" + file);
  }
  assert.ok(cached.has(scope + "src/outreach.js"));
  let response;
  handlers.get("fetch")({request: {url: scope, method: "GET", mode: "navigate"}, respondWith: p => { response = p; }});
  assert.match((await response).toString("utf8"), /Bya Service/);
});
