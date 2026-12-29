import {CATEGORIES, DAY, EXPIRY_ALERT_DAYS, MAX_QUANTITY, PAYMENTS, VERSION, find, isDay, isPack, methodLabel, netTotal, number, offset, packStatus, remaining,
  returnedAmount, salePayments, soldLines, stockLines, today} from "./model.js";

const alphabetical = (a, b) => a.name.localeCompare(b.name, "fr", {sensitivity: "base"}) || a.id - b.id;
const recent = (a, b) => b.day.localeCompare(a.day) || b.id - a.id;

export function stockLevel(p) {
  if (!p.stock) return "empty";
  return p.stock <= p.threshold ? "low" : "available";
}

export function stockTotals(products) {
  let units = 0n, cost = 0n, retail = 0n, zeroCost = 0;
  for (const p of products) {
    if (!p.active || isPack(p)) continue;
    const qty = BigInt(p.stock);
    units += qty;
    cost += qty * BigInt(p.average);
    retail += qty * BigInt(p.price);
    if (p.stock > 0 && !p.average) zeroCost++;
  }
  return {units, cost, retail, zeroCost};
}

export function bootstrap(state) {
  const balances = {};
  const day = today(), expected = [], owed = [];
  const names = new Map(state.contacts.map(c => [c.id, c.name]));
  for (const o of state.operations) {
    if (!o.credit) continue;
    const balance = remaining(o);
    balances[o.contact_id] = (balances[o.contact_id] || 0) + balance;
    const item = {id: o.id, contact_id: o.contact_id, name: names.get(o.contact_id) || o.contact_name,
      number: number(o.kind, o.id), due: o.credit.due, balance};
    if (o.kind === "purchase" && balance > 0) owed.push(item);
    if (o.kind === "sale" && balance > 0 && o.credit.due && o.credit.due <= day) expected.push(item);
  }
  expected.sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id);
  // Dettes fournisseurs : les échéances les plus proches d’abord, puis celles sans date
  owed.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || a.id - b.id);
  return {today: day, version: VERSION, demo: false, balances, expected, owed, expiring: expiring(state, day), settings: state.settings, payments: PAYMENTS,
    categories: CATEGORIES, products: state.products.map(p => isPack(p) ? {...p, ...packStatus(state, p), pack: true} : p).sort(alphabetical), contacts: [...state.contacts].sort(alphabetical)};
}

// Lots périmés ou à vendre avant la fin du délai d’alerte
export function expiring(state, day = today()) {
  const limit = offset(day, EXPIRY_ALERT_DAYS);
  return state.products.filter(p => p.active).flatMap(p => (p.lots || []).filter(lot => lot.expiry <= limit)
    .map(lot => ({...lot, id: p.id, name: p.name, sku: p.sku, expired: lot.expiry < day})))
    .sort((a, b) => a.expiry.localeCompare(b.expiry) || alphabetical(a, b));
}

// Compte d’un fournisseur : ce qui lui est dû et les derniers achats
export function supplierSummary(state, id) {
  const all = state.operations.filter(o => o.kind === "purchase" && o.contact_id === id).sort(recent);
  const valid = all.filter(o => !o.canceled_at);
  return {total: valid.reduce((sum, o) => sum + o.total, 0), count: valid.length, last: valid[0]?.day || "",
    owed: valid.reduce((sum, o) => sum + remaining(o), 0),
    purchases: all.slice(0, 20).map(o => ({id: o.id, number: number("purchase", o.id), day: o.day, total: o.total,
      due: o.credit?.due || "", balance: remaining(o), canceled: Boolean(o.canceled_at)}))};
}

export function clientSummary(state, id) {
  const sales = state.operations.filter(o => o.kind === "sale" && o.contact_id === id).sort(recent);
  const credits = sales.filter(o => o.credit).map(o => ({id: o.id, number: number("sale", o.id),
    due: o.credit.due, total: netTotal(o), canceled: Boolean(o.canceled_at), balance: remaining(o)}));
  const open = credits.filter(s => s.balance > 0);
  const due = open.map(s => s.due).filter(Boolean).sort()[0];
  const purchases = sales.filter(o => !o.canceled_at).slice(0, 5).map(o => ({
    id: o.id, day: o.day, total: netTotal(o), articles: o.lines.map(l => l.quantity + " × " + l.name).join(", ")
  }));
  const offers = (state.offers || []).filter(o => o.clientId === id).sort(recent);
  return {credits, purchases, offers, due, total: open.reduce((sum, s) => sum + s.balance, 0)};
}

export function replenishment(state) {
  return state.products.filter(p => p.active && !isPack(p) && p.stock <= p.threshold)
    .sort((a, b) => a.stock - b.stock || alphabetical(a, b))
    .map(p => ({...p, quantity: Math.min(MAX_QUANTITY, Math.max(1, 2 * p.threshold) - p.stock)}));
}

export function movements(state, productId, limit = 300) {
  const products = new Map(state.products.map(p => [p.id, p]));
  return state.movements.filter(m => !productId || m.product_id === productId)
    .sort((a, b) => b.id - a.id).slice(0, limit)
    .map(m => ({...m, name: products.get(m.product_id).name, sku: products.get(m.product_id).sku}));
}

export function productHistory(state, id) {
  const found = find(state.products, id, "Produit introuvable.");
  const product = isPack(found) ? {...found, ...packStatus(state, found), pack: true} : found;
  const end = today(), start = offset(end, -29);
  let units = 0, last_day = null;
  for (const sale of state.operations) {
    if (sale.kind !== "sale" || sale.canceled_at || sale.day < start || sale.day > end) continue;
    // Les ventes en pack comptent aussi pour chacun de ses produits
    const lines = soldLines(sale).map(l => ({...l, quantity: l.sold}));
    const count = (lines.find(l => l.product_id === id)?.quantity || 0) + (isPack(found) ? 0 :
      (stockLines(lines.filter(l => l.parts)).get(id)?.quantity || 0));
    if (count) {
      units += count;
      if (!last_day || sale.day > last_day) last_day = sale.day;
    }
  }
  return {product, sales: {units, last_day}, movements: movements(state, id, 12)};
}

export function report(state, start = offset(today(), -29), end = today()) {
  if (!isDay(start) || !isDay(end)) throw new Error("Saisissez des dates valides.");
  const days = (Date.parse(end) - Date.parse(start)) / DAY;
  if (days < 0 || days > 366) throw new Error("Choisissez une période de 367 jours maximum.");
  const inRange = item => item.day >= start && item.day <= end;
  const inPeriod = state.operations.filter(inRange).sort(recent);
  const expenses = state.expenses.filter(inRange).sort(recent);
  const sales = [], purchases = [], journal = [];
  const series = Array.from({length: days + 1}, (_, day) => ({day: offset(start, day), total: 0}));
  const channels = Object.fromEntries(PAYMENTS.map(method => [method, 0]));
  const best = new Map(), categories = new Map();
  const products = new Map(state.products.map(p => [p.id, p]));
  let revenue = 0, cost = 0n, sale_count = 0, purchases_total = 0, purchases_paid = 0, expenses_total = 0;
  let discounts = 0, units_sold = 0;
  for (const operation of inPeriod) {
    const {id, kind, day, contact_name, total, note, canceled_at} = operation;
    if (kind === "adjust") continue;
    const method = methodLabel(operation);
    const item = {id, day, contact_name, method, note, total: kind === "sale" ? netTotal(operation) : total, canceled_at,
      number: number(kind, id), balance: remaining(operation)};
    const paid = operation.credit?.deposit ?? total;
    journal.push({kind, id, day, number: item.number, party: contact_name, method, note, amount: total,
      status: canceled_at ? "canceled" : "valid", flow: kind === "sale" ? paid : -paid});
    if (kind === "purchase") {
      if (!canceled_at) purchases_total += total;
      purchases.push(item);
      continue;
    }
    const lines = soldLines(operation), units = lines.reduce((sum, l) => sum + l.sold, 0);
    const lineCost = lines.reduce((sum, line) => sum + BigInt(line.cost) * BigInt(line.costed), 0n);
    sales.push({...item, cost: Number(lineCost), returned: returnedAmount(operation)});
    if (canceled_at) continue;
    const net = netTotal(operation);
    revenue += net;
    discounts += lines.reduce((sum, l) => sum + l.unit * l.sold, 0) - net;
    cost += lineCost;
    if (units) sale_count++;
    units_sold += units;
    series[(Date.parse(day) - Date.parse(start)) / DAY].total += net;
    for (const line of lines) {
      if (!line.sold) continue;
      const row = best.get(line.product_id) ?? {product_id: line.product_id, name: products.get(line.product_id).name, quantity: 0, gross: 0};
      row.quantity += line.sold;
      row.gross += line.sold * line.unit;
      best.set(line.product_id, row);
    }
  }
  // Mouvements d’argent : règlements, remboursements et versements aux fournisseurs, à leur propre date
  for (const operation of state.operations) {
    if (operation.kind === "adjust") continue;
    const sale = operation.kind === "sale", sign = sale ? 1 : -1;
    const count = (method, amount) => { if (sale) channels[method] += amount; else purchases_paid -= amount; };
    const base = {id: operation.id, number: number(operation.kind, operation.id), party: operation.contact_name, note: "", status: "valid"};
    const canceledDay = operation.canceled_at?.slice(0, 10);
    for (const p of salePayments(operation)) {
      const entry = {...base, method: p.method, amount: p.amount};
      if (inRange(p)) {
        count(p.method, sign * p.amount);
        if (!p.initial) journal.push({...entry, kind: sale ? "settlement" : "payout", day: p.day, flow: sign * p.amount});
      }
      if (p.amount && canceledDay >= start && canceledDay <= end) {
        count(p.method, -sign * p.amount);
        journal.push({...entry, kind: "refund", day: canceledDay, flow: -sign * p.amount});
      }
    }
    for (const r of operation.returns || []) {
      if (!r.refund || !inRange(r)) continue;
      count(r.method, -r.refund);
      journal.push({...base, kind: "refund", method: r.method, amount: r.refund, note: r.reason, day: r.day, flow: -r.refund});
    }
  }
  const collected = Object.values(channels).reduce((sum, n) => sum + n, 0);
  for (const {id, day, category, note, amount, canceled_at, method} of expenses) {
    journal.push({kind: "expense", id, day, number: number("expense", id), party: category, method: method || "", note,
      amount, status: canceled_at ? "canceled" : "valid", flow: canceled_at ? 0 : -amount});
    if (!canceled_at) {
      expenses_total += amount;
      categories.set(category, (categories.get(category) ?? 0) + amount);
    }
  }
  let withdrawals_total = 0;
  for (const w of (state.withdrawals || []).filter(inRange)) {
    withdrawals_total += w.amount;
    journal.push({kind: "withdrawal", id: w.id, day: w.day, number: "R-" + w.id, party: "", method: w.method,
      note: w.note, amount: w.amount, status: "valid", flow: -w.amount});
  }
  const gross = BigInt(revenue) * 100n - cost;
  const top = [...best.values()].sort((a, b) => b.quantity - a.quantity || alphabetical(a, b)).slice(0, 5);
  const expense_categories = [...categories].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
  return {revenue, collected, discounts, units_sold, gross_sales: revenue + discounts,
    gross_margin: Number(gross) / 100, cost_of_sales: Number(cost) / 100,
    expenses_total, purchases_total, purchases_paid, withdrawals_total, net_flow: collected - expenses_total - purchases_paid - withdrawals_total,
    result: Number(gross - BigInt(expenses_total) * 100n) / 100,
    journal: journal.sort(recent), expense_categories, sale_count, sales, purchases, expenses, series, channels, top};
}
