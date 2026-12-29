import {MAX_PRICE, MAX_QUANTITY, MAX_STOCK, PAYMENTS, isDay, isPack, remaining, returnedAmount, shareOfTotal, stockLines, validPhoto} from "./model.js";
import {drawer} from "./drawer.js";

const bounded = (value, lower, upper) => Number.isSafeInteger(value) && value >= lower && value <= upper;
const string = (value, size) => typeof value === "string" && value.length <= size;
const lotList = (lots, limit) => lots === undefined || (Array.isArray(lots) && lots.length > 0 && lots.length <= 400 &&
  lots.every((lot, i) => lot && isDay(lot.expiry) && bounded(lot.quantity, 1, MAX_STOCK) && (!i || lot.expiry > lots[i - 1].expiry)) &&
  lots.reduce((sum, lot) => sum + lot.quantity, 0) <= limit);
const require = condition => { if (!condition) throw new Error("Sauvegarde mobile invalide ou incohérente."); };

export function backupFile(state) {
  return JSON.stringify({format: "bya-service-mobile", exported_at: new Date().toISOString(), data: state});
}

// Rejoue les retours d’un ticket : quantités, montants repris et mouvements de stock attendus
function checkReturns(sale, expected) {
  require(sale.kind === "sale" && !sale.canceled_at && Array.isArray(sale.returns) && sale.returns.length >= 1);
  const left = new Map(sale.lines.map(l => [l.product_id, l.quantity]));
  const value = () => shareOfTotal(sale, l => left.get(l.product_id));
  sale.returns.forEach((r, i) => {
    require(r && isDay(r.day) && r.day >= sale.day && /^[A-Za-z0-9-]{16,64}$/.test(r.request_key) && string(r.signature, 100_000) &&
      string(r.reason, 300) && r.reason && typeof r.restock === "boolean" && Array.isArray(r.lines) && r.lines.length >= 1 &&
      new Set(r.lines.map(l => l?.product_id)).size === r.lines.length);
    const before = value();
    for (const l of r.lines) {
      require(left.has(l.product_id) && bounded(l.quantity, 1, left.get(l.product_id)));
      left.set(l.product_id, left.get(l.product_id) - l.quantity);
    }
    require(r.amount === before - value() && bounded(r.refund, 0, r.amount) && (r.refund ? PAYMENTS.includes(r.method) : r.method === ""));
    if (!r.restock) return;
    const back = sale.lines.map(l => ({...l, quantity: r.lines.find(x => x.product_id === l.product_id)?.quantity || 0})).filter(l => l.quantity);
    for (const [id, {quantity}] of stockLines(back)) expected.set(`${sale.id}/${id}/back/${i + 1}`, {delta: quantity, day: r.day});
  });
  require(new Set(sale.returns.map(r => r.request_key)).size === sale.returns.length && remaining(sale) >= 0 && returnedAmount(sale) <= sale.total);
}

export function backupData(raw) {
  require(raw?.format === "bya-service-mobile" && raw.data?.schema === 1);
  const {schema, settings, products, contacts, operations, movements, expenses} = raw.data;
  require(settings && string(settings.shop, 100) && settings.shop.trim() && string(settings.phone, 50) && string(settings.address, 200));
  require((settings.goal === undefined || bounded(settings.goal, 0, 1_000_000_000)) &&
    (settings.backup_at === undefined || isDay(settings.backup_at)) &&
    (settings.backup_count === undefined || bounded(settings.backup_count, 0, Number.MAX_SAFE_INTEGER)));
  for (const list of [products, contacts, operations, movements, expenses]) {
    require(Array.isArray(list) && list.every(row => row && bounded(row.id, 1, 2_147_483_647)));
    require(new Set(list.map(row => row.id)).size === list.length);
  }
  require(products.every(p => string(p.sku, 40) && p.sku && string(p.name, 120) && p.name && string(p.category, 60) &&
    bounded(p.price, 0, MAX_PRICE) && bounded(p.threshold, 0, MAX_QUANTITY) && bounded(p.average, 0, MAX_PRICE * 100) &&
    bounded(p.stock, 0, MAX_STOCK) && (p.active === 1 || (p.active === 0 && p.stock === 0))));
  require(products.every(p => p.photo == null || validPhoto(p.photo)));
  require(new Set(products.map(p => p.sku.toLowerCase())).size === products.length);
  const simple = new Set(products.filter(p => !isPack(p)).map(p => p.id));
  require(products.every(p => (p.wholesale == null || bounded(p.wholesale, 1, p.price)) && lotList(p.lots, p.stock) &&
    (p.components === undefined || (Array.isArray(p.components) && p.components.length <= 20 &&
      new Set(p.components.map(c => c?.product_id)).size === p.components.length &&
      p.components.every(c => c && simple.has(c.product_id) && bounded(c.quantity, 1, 1000)) && (!p.components.length || p.stock === 0)))));
  require(contacts.every(c => ["client", "supplier"].includes(c.kind) && string(c.name, 120) && c.name &&
    string(c.phone, 40) && string(c.note, 300) && [c.offers, c.wholesale].every(v => v === undefined || typeof v === "boolean")));
  for (const list of [operations, expenses]) {
    require(list.every(o => /^[A-Za-z0-9-]{16,64}$/.test(o.request_key) && string(o.signature, 100_000) && isDay(o.day) &&
      (o.canceled_at === null || (string(o.canceled_at, 40) && isDay(o.canceled_at.slice(0, 10))))));
    require(new Set(list.map(o => o.request_key)).size === list.length);
  }
  require(expenses.every(e => (!e.method || PAYMENTS.includes(e.method)) && string(e.category, 60) && string(e.note, 300) && bounded(e.amount, 1, MAX_PRICE)));
  const knownProducts = new Map(products.map(p => [p.id, p]));
  const knownContacts = new Map(contacts.map(c => [c.id, c]));
  const expected = new Map();
  for (const o of operations) {
    require(["sale", "purchase", "adjust"].includes(o.kind) && string(o.note, 300) && string(o.contact_name, 120) &&
      string(o.shop, 100) && string(o.shop_phone, 50) && string(o.shop_address, 200));
    require(o.kind === "sale" ? PAYMENTS.includes(o.method) : (o.canceled_at === null || o.kind === "purchase") &&
      (o.method === "" || (o.kind === "purchase" && PAYMENTS.includes(o.method))));
    require(o.tariff === undefined || (o.kind === "sale" && o.tariff === "wholesale"));
    require(o.contact_id === null || knownContacts.get(o.contact_id)?.kind === (o.kind === "sale" ? "client" : "supplier"));
    require(o.canceled_at === null ? o.cancel_reason === null : string(o.cancel_reason, 300));
    require(Array.isArray(o.lines) && o.lines.length >= 1 && o.lines.length <= (o.kind === "adjust" ? 1 : 100));
    let subtotal = 0;
    for (const line of o.lines) {
      require(line && knownProducts.has(line.product_id) && string(line.name, 120) && string(line.sku, 40) &&
        bounded(line.quantity, o.kind === "adjust" ? -MAX_STOCK : 1, o.kind === "adjust" ? MAX_STOCK : MAX_QUANTITY) && line.quantity !== 0 &&
        bounded(line.unit, 0, MAX_PRICE) && bounded(line.cost, 0, MAX_PRICE * 100));
      require((line.expiry === undefined || (o.kind === "purchase" && isDay(line.expiry))) &&
        (line.parts === undefined || (o.kind === "sale" && Array.isArray(line.parts) && line.parts.length >= 1 && line.parts.length <= 20 &&
          new Set(line.parts.map(p => p?.product_id)).size === line.parts.length &&
          line.parts.every(p => p && knownProducts.has(p.product_id) && bounded(p.quantity, 1, 1000) && bounded(p.cost, 0, MAX_PRICE * 100)))));
      subtotal += line.quantity * line.unit;
    }
    require(new Set(o.lines.map(l => l.product_id)).size === o.lines.length);
    const stock = new Map([...stockLines(o.lines)].map(([id, row]) => [id, row.quantity]));
    for (const [id, quantity] of stock) {
      if (!o.edits?.length) expected.set(`${o.id}/${id}/${o.kind}`, {delta: o.kind === "sale" ? -quantity : quantity, day: o.day});
      if (o.canceled_at) expected.set(`${o.id}/${id}/${o.kind === "sale" ? "return" : "void"}`,
        {delta: o.kind === "sale" ? quantity : -quantity, day: o.canceled_at.slice(0, 10)});
    }
    require(bounded(o.discount, 0, o.kind === "sale" ? subtotal : 0) && o.total === subtotal - o.discount);
    if (o.edits !== undefined) {
      require(o.kind === "sale" && Array.isArray(o.edits) &&
        new Set(o.edits.map(e => e?.request_key)).size === o.edits.length);
      let next = stock;
      for (let i = o.edits.length - 1; i >= 0; i--) {
        const e = o.edits[i], b = e?.before;
        require(b && isDay(e.day) && isDay(b.day) && bounded(b.total, 0, Number.MAX_SAFE_INTEGER) &&
          /^[A-Za-z0-9-]{16,64}$/.test(e.request_key) && string(e.signature, 100000) &&
          Array.isArray(b.items) && b.items.length >= 1 && b.items.length <= 2000 &&
          b.items.every(l => l && knownProducts.has(l.product_id) && bounded(l.quantity, 1, MAX_STOCK)));
        const prior = new Map(b.items.map(l => [l.product_id, l.quantity]));
        require(prior.size === b.items.length);
        for (const pid of new Set([...prior.keys(), ...next.keys()])) {
          const delta = (prior.get(pid) || 0) - (next.get(pid) || 0);
          if (delta) expected.set(o.id + "/" + pid + "/correction/" + (i + 1), {delta, day:e.day});
        }
        if (i === 0) for (const [pid, qty] of prior) expected.set(o.id + "/" + pid + "/sale", {delta:-qty, day:b.day});
        next = prior;
      }
    }
    if (o.credit !== undefined) {
      const c = o.credit;
      require(c && o.kind !== "adjust" && o.contact_id && bounded(c.deposit, 0, o.total - 1) &&
        (c.due === "" || (isDay(c.due) && c.due >= o.day)) && Array.isArray(c.payments));
      let balance = o.total - c.deposit;
      for (const p of c.payments) {
        require(p && isDay(p.day) && p.day >= o.day && (!o.canceled_at || p.day <= o.canceled_at.slice(0, 10)) &&
          PAYMENTS.includes(p.method) && bounded(p.amount, 1, balance) &&
          /^[A-Za-z0-9-]{16,64}$/.test(p.request_key) && string(p.signature, 5000));
        balance -= p.amount;
      }
      require(new Set(c.payments.map(p => p.request_key)).size === c.payments.length);
    }
    if (o.split !== undefined) {
      require(o.kind === "sale" && Array.isArray(o.split) && o.split.length >= 2 && o.split.every(p => p && PAYMENTS.includes(p.method) && bounded(p.amount, 1, o.total)) &&
        new Set(o.split.map(p => p.method)).size === o.split.length && o.split[0].method === o.method &&
        o.split.reduce((sum, p) => sum + p.amount, 0) === (o.credit?.deposit ?? o.total));
    }
    if (o.returns !== undefined) checkReturns(o, expected);
    if (o.exchange !== undefined) {
      const source = operations.find(row => row.id === o.exchange?.sale_id);
      require(o.kind === "sale" && source?.returns?.some(r => r.refund === o.exchange.refund));
    }
  }
  const balances = new Map();
  for (const m of [...movements].sort((a, b) => a.id - b.id)) {
    const key = `${m.operation_id}/${m.product_id}/${m.kind}` + (["correction", "back"].includes(m.kind) ? "/" + m.revision : "");
    const match = expected.get(key);
    require(match && match.delta === m.delta && match.day === m.day && lotList(m.lots, Math.abs(m.delta)));
    expected.delete(key);
    const balance = (balances.get(m.product_id) ?? 0) + m.delta;
    require(balance === m.balance && bounded(balance, 0, MAX_STOCK));
    balances.set(m.product_id, balance);
  }
  require(!expected.size && products.every(p => (balances.get(p.id) ?? 0) === p.stock));
  const {sessions = [], withdrawals = [], offers = []} = raw.data;
  require(Array.isArray(offers) && offers.every(o => o && bounded(o.id, 1, Number.MAX_SAFE_INTEGER) &&
    knownContacts.get(o.clientId)?.kind === "client" && knownProducts.has(o.productId) &&
    string(o.productName, 120) && o.productName.trim() && ["promo", "new"].includes(o.kind) &&
    bounded(o.price, 0, MAX_PRICE) && isDay(o.day) && (o.sentDay === null || (isDay(o.sentDay) && o.sentDay >= o.day)) &&
    /^[A-Za-z0-9-]{16,64}$/.test(o.request_key) && string(o.signature, 2000)));
  require(new Set(offers.map(o => o.id)).size === offers.length && new Set(offers.map(o => o.request_key)).size === offers.length);
  const state = {schema, settings, products, contacts, operations, movements, expenses, sessions, withdrawals, offers};
  const safeMoney = n => bounded(n, 0, Number.MAX_SAFE_INTEGER);
  require(Array.isArray(sessions) && sessions.every(s => s && isDay(s.day) && safeMoney(s.opening)) &&
    new Set(sessions.map(s => s.day)).size === sessions.length);
  const days = new Set(sessions.map(s => s.day));
  require(Array.isArray(withdrawals) && withdrawals.every(w => w && days.has(w.day) && PAYMENTS.includes(w.method) &&
    safeMoney(w.amount) && w.amount > 0 && bounded(w.id, 1, Number.MAX_SAFE_INTEGER) && string(w.note, 300) && w.note.trim() &&
    /^[A-Za-z0-9-]{16,64}$/.test(w.request_key) && string(w.signature, 5000)));
  require(new Set(withdrawals.map(w => w.id)).size === withdrawals.length &&
    new Set(withdrawals.map(w => w.request_key)).size === withdrawals.length);
  for (const s of sessions) {
    const c = s.closed;
    if (c === null) continue;
    const view = drawer(state, s.day);
    require(c && safeMoney(c.counted) && string(c.reason, 300) && string(c.at, 40) && isDay(c.at.slice(0, 10)) &&
      c.expected === view.expected && c.gap === c.counted - c.expected && (!c.gap || c.reason.trim()) &&
      !view.unknown.length && Array.isArray(c.channels) && c.channels.length === view.channels.length &&
      view.channels.every((row, i) => Object.entries(row).every(([k,v]) => c.channels[i]?.[k] === v)));
  }
  return state;
}
