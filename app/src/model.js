export const VERSION = "3.3.1";
export const PAYMENTS = ["Espèces", "Wave", "Orange Money", "Carte", "Virement"];
export const CATEGORIES = ["Savons", "Soins du visage", "Soins du corps", "Soins des pieds", "Accessoires", "Packs", "Autres"];
export const MAX_PRICE = 10_000_000;
export const MAX_QUANTITY = 100_000;
export const MAX_STOCK = 100_000_000;
export const DAY = 86_400_000;
export const EXPIRY_ALERT_DAYS = 60;
export const today = () => new Date().toISOString().slice(0, 10);
export const offset = (day, days) => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

export function blank() {
  return {schema: 1, settings: {shop: "Bya Service", phone: "", address: ""},
    products: [], contacts: [], operations: [], movements: [], expenses: [], sessions: [], withdrawals: [], offers: []};
}

export function writableDay(state, day) {
  if (state.sessions?.some(s => s.day === day && s.closed)) throw new Error("La caisse de cette date est déjà clôturée.");
}

export function payment(value) {
  if (!PAYMENTS.includes(value)) throw new Error("Sélectionnez le moyen de paiement.");
  return value;
}

export function number(kind, id) {
  return {sale: "V", purchase: "A", adjust: "S", expense: "D"}[kind] + "-" + String(id).padStart(5, "0");
}

function text(data, key, label, size, required = false) {
  const raw = data[key] ?? "";
  if (typeof raw !== "string" || raw.includes("\0") || raw.trim().length > size) {
    throw new Error(`${label} doit contenir au plus ${size} caractères.`);
  }
  const value = raw.trim();
  if (required && !value) throw new Error(`Renseignez le champ « ${label} ».`);
  return value;
}

export function integer(value, label, min = 0, max = MAX_PRICE) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${label} doit être un entier entre ${min} et ${max}.`);
  }
  return value;
}

export function isDay(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && offset(value, 0) === value;
}

function operationDay(data) {
  const day = data.day || today();
  if (!isDay(day) || day > today()) throw new Error("Saisissez une date valide, au plus tard aujourd’hui.");
  return day;
}

function nextId(items) {
  return items.reduce((id, item) => Math.max(id, item.id), 0) + 1;
}

export function find(items, id, message) {
  const item = items.find(row => row.id === id);
  if (!item) throw new Error(message);
  return item;
}

export function validPhoto(value) {
  return typeof value === "string" && value.length <= 400000 &&
    /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value);
}

export function saveProduct(state, data, id) {
  const values = {sku: text(data, "sku", "Référence", 40, true), name: text(data, "name", "Nom", 120, true),
    category: text(data, "category", "Catégorie", 60, true), price: integer(data.price, "Prix"),
    threshold: integer(data.threshold ?? 5, "Seuil d’alerte", 0, MAX_QUANTITY)};
  if (data.photo !== undefined) {
    if (data.photo !== null && !validPhoto(data.photo)) throw new Error("Choisissez une photo valide et réessayez.");
    values.photo = data.photo;
  }
  if (state.products.some(p => p.id !== id && p.sku.toLowerCase() === values.sku.toLowerCase())) {
    throw new Error("Cette référence existe déjà.");
  }
  const current = id ? find(state.products, id, "Produit introuvable.") : {};
  if (data.wholesale !== undefined) values.wholesale = data.wholesale === null ? null : integer(data.wholesale, "Prix de gros", 1);
  if ((values.wholesale ?? current.wholesale ?? 0) > values.price && values.wholesale !== null) {
    throw new Error("Le prix de gros ne peut pas dépasser le prix de vente.");
  }
  if (data.components !== undefined) values.components = packComponents(state, data.components, current);
  if (id) return Object.assign(current, values);
  const product = {id: nextId(state.products), ...values, stock: 0, average: 0, active: 1};
  state.products.push(product);
  return product;
}

export const isPack = product => Boolean(product.components?.length);

// Un pack n’a pas de stock propre : il se compose de produits du catalogue.
function packComponents(state, items, current) {
  if (!Array.isArray(items) || items.length > 20) throw new Error("Un pack contient au plus 20 produits différents.");
  const used = state.operations.some(o => o.lines.some(l => l.product_id === current.id));
  if (current.id && used && Boolean(items.length) !== isPack(current)) {
    throw new Error("Ce produit a déjà un historique. Créez une nouvelle fiche pour changer son type.");
  }
  if (items.length && state.products.some(p => p.components?.some(c => c.product_id === current.id))) {
    throw new Error("Ce produit fait déjà partie d’un pack.");
  }
  const seen = new Set();
  return items.map(({product_id, quantity}) => {
    const part = find(state.products, product_id, "Choisissez les produits du pack dans le catalogue.");
    if (part.id === current.id || isPack(part)) throw new Error("Un pack ne peut pas contenir un autre pack.");
    if (seen.has(part.id)) throw new Error("Regroupez les quantités d’un même produit du pack.");
    seen.add(part.id);
    return {product_id: part.id, quantity: integer(quantity, "Quantité dans le pack", 1, 1000)};
  });
}

// Nombre de packs réalisables avec le stock actuel, et leur coût moyen
export function packStatus(state, pack) {
  let stock = MAX_STOCK, average = 0;
  for (const {product_id, quantity} of pack.components) {
    const part = state.products.find(p => p.id === product_id);
    stock = Math.min(stock, part.active ? Math.floor(part.stock / quantity) : 0);
    average += part.average * quantity;
  }
  return {stock, average};
}

export function activateProduct(state, data, id) {
  const product = find(state.products, id, "Produit introuvable.");
  const active = integer(data.active, "Statut", 0, 1);
  if (!active && product.stock) throw new Error("Ramenez le stock à zéro avant d’archiver ce produit.");
  product.active = active;
  return {ok: true};
}

export function saveContact(state, data, id) {
  const kind = data.kind;
  if (kind !== "client" && kind !== "supplier") throw new Error("Type de contact invalide.");
  const values = {kind, name: text(data, "name", "Nom", 120, true),
    phone: text(data, "phone", "Téléphone", 40), note: text(data, "note", "Note", 300)};
  if (kind === "client" && data.offers !== undefined) values.offers = data.offers === true;
  if (kind === "client" && data.wholesale !== undefined) values.wholesale = data.wholesale === true;
  if (id) return Object.assign(find(state.contacts.filter(c => c.kind === kind), id, "Contact introuvable."), values);
  const contact = {id: nextId(state.contacts), ...values};
  state.contacts.push(contact);
  return contact;
}

export function saveSettings(state, data) {
  const values = {shop: text(data, "shop", "Nom de la boutique", 100, true),
    phone: text(data, "phone", "Téléphone", 50), address: text(data, "address", "Adresse", 200)};
  if (data.goal !== undefined) values.goal = integer(data.goal, "Objectif mensuel", 0, 1_000_000_000);
  state.settings = {...state.settings, ...values};
  return state.settings;
}

export function attempt(items, kind, data) {
  const request_key = text(data, "request_key", "Identifiant", 64, true);
  if (!/^[A-Za-z0-9-]{16,64}$/.test(request_key)) throw new Error("Identifiant d’opération invalide.");
  const signature = JSON.stringify([kind, data], (_, value) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
  const previous = items.find(item => item.request_key === request_key);
  if (previous && previous.signature !== signature) throw new Error("Cette tentative a déjà servi. Vérifiez l’historique.");
  return {request_key, signature, previous};
}

function costAverage(stock, average, quantity, incoming) {
  const total = BigInt(stock + quantity);
  return Number((BigInt(stock) * BigInt(average) + BigInt(quantity) * BigInt(incoming) + total / 2n) / total);
}

// Dates de péremption : product.lots = [{expiry, quantity}], de la plus proche à la plus lointaine.
// Les unités sans date ne figurent pas dans les lots. Une sortie retire d’abord la date la plus proche.
function takeLots(product, quantity, preferred) {
  const taken = [], order = lot => lot.expiry === preferred ? "" : lot.expiry;
  for (const lot of [...(product.lots || [])].sort((a, b) => order(a).localeCompare(order(b)))) {
    const count = Math.min(lot.quantity, quantity);
    if (!count) break;
    taken.push({expiry: lot.expiry, quantity: count});
    lot.quantity -= count;
    quantity -= count;
  }
  cleanLots(product);
  return taken.sort((a, b) => a.expiry.localeCompare(b.expiry));
}

function addLots(product, lots) {
  for (const {expiry, quantity} of lots) {
    const same = (product.lots ??= []).find(lot => lot.expiry === expiry);
    if (same) same.quantity += quantity;
    else product.lots.push({expiry, quantity});
  }
  cleanLots(product);
}

function cleanLots(product) {
  const lots = (product.lots || []).filter(lot => lot.quantity > 0).sort((a, b) => a.expiry.localeCompare(b.expiry));
  if (lots.length) product.lots = lots;
  else delete product.lots;
}

// Au retour d’articles vendus, retrouve les dates de péremption sorties par cette vente
function soldLots(state, operation, product, quantity) {
  const left = new Map();
  for (const m of state.movements) {
    if (m.operation_id !== operation.id || m.product_id !== product.id) continue;
    for (const lot of m.lots || []) left.set(lot.expiry, (left.get(lot.expiry) || 0) + (m.delta < 0 ? lot.quantity : -lot.quantity));
  }
  const back = [];
  for (const [expiry, available] of [...left].sort(([a], [b]) => a.localeCompare(b))) {
    const count = Math.min(available, quantity);
    if (count > 0) back.push({expiry, quantity: count});
    quantity -= Math.max(0, count);
  }
  return back;
}

export function saveLots(state, data, id) {
  const product = find(state.products, id, "Produit introuvable.");
  if (!Array.isArray(data.lots) || data.lots.length > 50) throw new Error("Saisissez au plus 50 dates.");
  const lots = data.lots.map(({expiry, quantity}) => {
    if (!isDay(expiry)) throw new Error("Saisissez une date de péremption valide.");
    return {expiry, quantity: integer(quantity, "Quantité", 1, MAX_STOCK)};
  });
  if (lots.reduce((sum, lot) => sum + lot.quantity, 0) > product.stock) {
    throw new Error("Les quantités datées dépassent le stock de ce produit.");
  }
  delete product.lots;
  addLots(product, lots);
  return {ok: true};
}

function move(state, product, operation, delta, average, kind, {day = operation.day, revision, expiry} = {}) {
  let lots;
  if (delta < 0) lots = takeLots(product, -delta, expiry);
  else {
    lots = expiry ? [{expiry, quantity: delta}] : operation.kind === "sale" ? soldLots(state, operation, product, delta) : [];
    addLots(product, lots);
  }
  product.stock += delta;
  product.average = average;
  state.movements.push({id: nextId(state.movements), operation_id: operation.id, product_id: product.id, delta, balance: product.stock, kind, day,
    ...(revision ? {revision} : {}), ...(lots.length ? {lots} : {})});
}

// Sorties de stock réelles d’un panier : un pack est remplacé par ses produits.
// Résultat : Map(product_id → {quantity, cost}), avec le coût moyen pondéré en centimes.
export function stockLines(lines) {
  const result = new Map();
  for (const line of lines) {
    for (const part of line.parts || [{product_id: line.product_id, quantity: 1, cost: line.cost}]) {
      const row = result.get(part.product_id) ?? {quantity: 0, value: 0n};
      const quantity = part.quantity * line.quantity;
      row.quantity += quantity;
      row.value += BigInt(quantity) * BigInt(part.cost);
      result.set(part.product_id, row);
    }
  }
  for (const row of result.values()) {
    const quantity = BigInt(row.quantity);
    row.cost = quantity > 0n ? Number((row.value + quantity / 2n) / quantity) : 0;
    delete row.value;
  }
  return result;
}

export function detail(state, id) {
  const {request_key, signature, ...display} = find(state.operations, id, "Opération introuvable.");
  return {...display, number: number(display.kind, id)};
}

// Encaissements d’une vente ou versements d’un achat : paiement du jour, puis règlements
export function salePayments(operation) {
  const {day, method, credit, total, split} = operation;
  const first = split ? split.map(part => ({day, ...part, initial: true})) :
    [{day, method, amount: credit?.deposit ?? total, initial: true}];
  return [...first, ...(credit?.payments || [])];
}

export const methodLabel = operation => operation.split ? operation.split.map(part => part.method).join(" + ") : operation.method;

// Montant repris sur un ticket après des retours partiels
export const returnedAmount = sale => (sale.returns || []).reduce((sum, r) => sum + r.amount, 0);
export const netTotal = sale => sale.total - returnedAmount(sale);

export function remaining(operation) {
  if (operation.canceled_at) return 0;
  const offset = (operation.returns || []).reduce((sum, r) => sum + r.amount - r.refund, 0);
  return operation.total - offset - salePayments(operation).reduce((sum, p) => sum + p.amount, 0);
}

// Total du ticket pour une partie de ses quantités, remise répartie au prorata
export function shareOfTotal(sale, quantityOf) {
  const subtotal = BigInt(sale.total + sale.discount);
  if (!subtotal) return 0;
  const gross = sale.lines.reduce((sum, l) => sum + BigInt(l.unit) * BigInt(quantityOf(l)), 0n);
  return Number((BigInt(sale.total) * gross + subtotal / 2n) / subtotal);
}

// Lignes réellement vendues : quantités et recette après retours.
// costed garde le coût des articles rendus mais perdus (non remis en stock).
export function soldLines(sale) {
  const subtotal = sale.total + sale.discount;
  return sale.lines.map(line => {
    let back = 0, restocked = 0;
    for (const r of sale.returns || []) {
      const quantity = r.lines.find(l => l.product_id === line.product_id)?.quantity || 0;
      back += quantity;
      if (r.restock) restocked += quantity;
    }
    const sold = line.quantity - back, gross = line.unit * sold;
    return {...line, sold, costed: line.quantity - restocked, revenue: subtotal ? gross - sale.discount * gross / subtotal : 0};
  });
}

export function settleSale(state, data, id) {
  const sale = find(state.operations, id, "Opération introuvable.");
  if (!sale.credit) throw new Error("Cette opération est déjà payée en totalité.");
  const {request_key, signature, previous} = attempt(sale.credit.payments, "settle", data);
  if (previous) return detail(state, id);
  if (sale.canceled_at) throw new Error("Cette opération est annulée.");
  const day = operationDay(data);
  if (day < sale.day) throw new Error("Le règlement doit être daté du jour de l’opération ou après.");
  writableDay(state, day);
  const amount = integer(data.amount, "Montant du règlement", 1, remaining(sale));
  sale.credit.payments.push({day, amount, method: payment(data.method), request_key, signature});
  return detail(state, id);
}

// Retour d’une partie des articles. Le reste à payer du ticket est réduit en premier, puis le surplus est remboursé.
export function returnSale(state, data, id) {
  const sale = find(state.operations, id, "Vente introuvable.");
  const list = sale.returns || [];
  const {request_key, signature, previous} = attempt(list, "return", data);
  if (previous) return detail(state, id);
  if (sale.kind !== "sale" || sale.canceled_at) throw new Error("Seule une vente validée peut faire l’objet d’un retour.");
  const day = today();
  writableDay(state, day);
  const reason = text(data, "reason", "Motif du retour", 300, true);
  if (!Array.isArray(data.lines) || !data.lines.length) throw new Error("Indiquez au moins un article rendu.");
  const back = new Map();
  for (const {product_id, quantity} of data.lines) {
    const line = soldLines(sale).find(l => l.product_id === product_id);
    if (!line || back.has(product_id)) throw new Error("Cet article ne figure pas sur le ticket.");
    back.set(product_id, integer(quantity, "Quantité rendue", 1, line.sold));
  }
  const sold = new Map(soldLines(sale).map(l => [l.product_id, l.sold]));
  const amount = shareOfTotal(sale, l => sold.get(l.product_id)) -
    shareOfTotal(sale, l => sold.get(l.product_id) - (back.get(l.product_id) || 0));
  const refund = amount - Math.min(amount, remaining(sale));
  const restock = data.restock !== false;
  const entry = {request_key, signature, day, reason, restock, amount, refund, method: refund ? payment(data.method) : "",
    lines: [...back].map(([product_id, quantity]) => ({product_id, quantity}))};
  if (restock) {
    const lines = sale.lines.filter(l => back.has(l.product_id)).map(l => ({...l, quantity: back.get(l.product_id)}));
    const items = [...stockLines(lines)].map(([product_id, row]) => ({product: find(state.products, product_id, "Produit introuvable."), ...row}));
    if (items.some(({product, quantity}) => product.stock + quantity > MAX_STOCK)) throw new Error("Stock maximal dépassé.");
    for (const {product, quantity, cost} of items) {
      move(state, product, sale, quantity, costAverage(product.stock, product.average, quantity, cost), "back", {day, revision: list.length + 1});
      product.active = 1;
    }
  }
  sale.returns = [...list, entry];
  return detail(state, id);
}

// Échange : le retour et la nouvelle vente sont enregistrés ensemble, avec le même moyen de paiement.
export function exchangeSale(state, data) {
  const {exchange} = data;
  const done = state.operations.find(o => o.request_key === data.request_key);
  if (done) return addOperation(state, "sale", data);
  if (data.payment_mode === "partial" || data.split) throw new Error("Un échange se règle en une fois, avec un seul moyen de paiement.");
  if ((data.day || today()) !== today()) throw new Error("Un échange est daté du jour.");
  const source = returnSale(state, {...exchange, method: data.method}, exchange.sale_id);
  const sale = addOperation(state, "sale", data);
  const record = state.operations.find(o => o.id === sale.id);
  record.exchange = {sale_id: source.id, refund: source.returns.at(-1).refund};
  return detail(state, sale.id);
}

export function amendSale(state, data, id) {
  const sale = find(state.operations, id, "Vente introuvable.");
  const edits = sale.edits || [];
  const {request_key, signature, previous} = attempt(edits, "edit", data);
  if (previous) return detail(state, id);
  if (sale.kind !== "sale" || sale.canceled_at) throw new Error("Seule une vente validée peut être modifiée.");
  if (sale.returns?.length || sale.exchange) throw new Error("Ce ticket comporte un retour ou un échange. Enregistrez plutôt un nouveau retour.");
  const payments = sale.credit?.payments || [];
  if (edits.length !== data.revision || payments.length !== data.paymentCount)
    throw new Error("Le ticket a changé. Rouvrez-le pour voir les dernières opérations.");
  writableDay(state, sale.day);
  const old = new Map(sale.lines.map(l => [l.product_id, l]));
  const requested = new Map(data.lines.map(l => [l.product_id, l]));
  const released = stockLines(sale.lines);
  // Valider la vente complète avec les règles de caisse, en restituant virtuellement son ancien panier.
  // Un pack déjà vendu garde la composition du jour de la vente.
  const products = state.products.map(p => {
    const original = old.get(p.id), line = requested.get(p.id), back = released.get(p.id)?.quantity || 0;
    return {...p, stock: p.stock + back, active: p.active || Boolean(original || back), wholesale: null,
      components: original ? original.parts : p.components, price: line ? integer(line.unit, "Prix unitaire") : p.price};
  });
  const draft = addOperation({...state, products, operations:[], movements:[]}, "sale", data);
  if (payments.length) {
    if (!draft.credit || payments.some(p => p.day < draft.day) || draft.contact_id !== sale.contact_id)
      throw new Error("Conservez le client et le paiement partiel. La date doit précéder ou égaler celle du premier règlement.");
    draft.credit.payments = payments;
    if (remaining(draft) < 0) throw new Error("Le total corrigé est inférieur aux sommes déjà reçues.");
  }
  for (const after of draft.lines) {
    const before = old.get(after.product_id);
    if (!before) continue;
    const extra = after.quantity - before.quantity;
    const blend = (was, now) => extra > 0 ? costAverage(before.quantity, was, extra, now) : was;
    after.cost = blend(before.cost, after.cost);
    after.parts?.forEach((part, i) => { part.cost = blend(before.parts[i].cost, part.cost); });
    after.name = before.name;
    after.sku = before.sku;
  }
  const needed = stockLines(draft.lines), changes = [];
  for (const productId of new Set([...released.keys(), ...needed.keys()])) {
    const p = find(state.products, productId, "Produit introuvable.");
    const delta = (released.get(productId)?.quantity || 0) - (needed.get(productId)?.quantity || 0);
    if (p.stock + delta > MAX_STOCK) throw new Error("La correction dépasserait le stock maximal.");
    if (delta) changes.push({p, delta, average: delta > 0 ? costAverage(p.stock, p.average, delta, released.get(productId).cost) : p.average});
  }
  const day = today();
  const before = {day:sale.day, total:sale.total, items:[...released].map(([product_id, {quantity}]) => ({product_id, quantity}))};
  for (const {p, delta, average} of changes) {
    move(state, p, sale, delta, average, "correction", {day, revision: edits.length + 1});
    if (p.stock > 0) p.active = 1;
  }
  for (const key of ["lines","total","discount","day","method","note","contact_id","contact_name"]) sale[key] = draft[key];
  if (draft.credit) sale.credit = draft.credit;
  else delete sale.credit;
  for (const key of ["split", "tariff"]) {
    if (draft[key]) sale[key] = draft[key];
    else delete sale[key];
  }
  sale.edits = [...edits, {request_key, signature, day, before}];
  return detail(state, id);
}

export function addOperation(state, kind, data) {
  const {request_key, signature, previous} = attempt(state.operations, kind, data);
  if (previous) return detail(state, previous.id);
  const day = operationDay(data);
  const note = text(data, "note", "Note ou motif", 300, kind === "adjust");
  if (kind !== "adjust") writableDay(state, day);
  const method = kind === "adjust" ? "" : payment(data.method);
  const contactKind = kind === "sale" ? "client" : "supplier";
  const contact = data.contact_id && kind !== "adjust"
    ? find(state.contacts.filter(c => c.kind === contactKind), data.contact_id, "Contact introuvable.") : null;
  if (!Array.isArray(data.lines) || !data.lines.length || data.lines.length > 100 || (kind === "adjust" && data.lines.length !== 1)) {
    throw new Error(kind === "adjust" ? "Ajustez un produit à la fois." : "Saisissez entre 1 et 100 produits.");
  }
  const wholesale = kind === "sale" && data.tariff === "wholesale";
  const seen = new Set();
  const entries = data.lines.map(input => {
    const product = find(state.products.filter(p => p.active), input.product_id, "Produit introuvable ou archivé.");
    if (seen.has(product.id)) throw new Error("Regroupez les quantités d’un même produit sur une ligne.");
    seen.add(product.id);
    if (kind === "adjust" && input.expected_stock !== undefined && input.expected_stock !== product.stock) {
      throw new Error("Le stock a changé depuis le comptage. Fermez la fiche, actualisez le stock et recomptez le produit.");
    }
    if (isPack(product) && kind !== "sale") throw new Error("Le stock d’un pack se calcule à partir de ses produits. Choisissez les produits eux-mêmes.");
    const limit = kind === "adjust" && input.expected_stock !== undefined ? MAX_STOCK : MAX_QUANTITY;
    const quantity = integer(input.quantity, "Quantité", kind === "adjust" ? -limit : 1, limit);
    if (!quantity) throw new Error("La variation doit être différente de zéro.");
    const delta = kind === "sale" ? -quantity : quantity;
    if (kind === "adjust" && product.stock + delta < 0) throw new Error(`Stock insuffisant pour « ${product.name} ».`);
    if (product.stock + delta > MAX_STOCK) throw new Error(`Stock maximal dépassé pour « ${product.name} ».`);
    const unit = kind === "purchase" ? integer(input.unit, "Coût unitaire") : kind === "sale" ? (wholesale && product.wholesale || product.price) : 0;
    if (kind === "sale" && input.unit !== undefined && input.unit !== unit) {
      throw new Error(`Le prix de « ${product.name} » a changé. Rouvrez la caisse.`);
    }
    const parts = isPack(product) && kind === "sale" ? product.components.map(c => ({...c,
      cost: find(state.products, c.product_id, "Produit introuvable.").average})) : null;
    const cost = kind === "purchase" ? unit * 100 : parts ? parts.reduce((sum, c) => sum + c.cost * c.quantity, 0) : product.average;
    const expiry = kind === "purchase" ? input.expiry || "" : "";
    if (expiry && !isDay(expiry)) throw new Error("Saisissez une date de péremption valide.");
    return {product, delta, line: {product_id: product.id, name: product.name, sku: product.sku, quantity, unit, cost,
      ...(parts ? {parts} : {}), ...(expiry ? {expiry} : {})}};
  });
  const outgoing = kind === "sale" ? [...stockLines(entries.map(e => e.line))].map(([product_id, {quantity}]) =>
    ({product: find(state.products, product_id, "Produit introuvable."), quantity})) : [];
  for (const {product, quantity} of outgoing) {
    if (product.stock < quantity) throw new Error(`Stock insuffisant pour « ${product.name} ».`);
  }
  const subtotal = entries.reduce((sum, {line}) => sum + line.unit * line.quantity, 0);
  const discount = kind === "sale" ? integer(data.discount ?? 0, "Remise", 0, subtotal) : 0;
  const {shop, phone, address} = state.settings;
  const operation = {id: nextId(state.operations), kind, request_key, signature, day, note, method,
    contact_id: contact?.id ?? null, contact_name: contact?.name ?? "", shop, shop_phone: phone, shop_address: address,
    lines: entries.map(entry => entry.line), discount, total: subtotal - discount, canceled_at: null, cancel_reason: null};
  if (wholesale) operation.tariff = "wholesale";
  if (kind !== "adjust" && data.payment_mode === "partial") {
    if (!contact) throw new Error(kind === "sale" ? "Choisissez un client pour cette vente à crédit." : "Choisissez le fournisseur pour suivre cette dette.");
    if (operation.total <= 0) throw new Error("Le total doit être positif.");
    const deposit = integer(data.deposit, kind === "sale" ? "Acompte" : "Montant versé", 0, operation.total - 1);
    const due = data.due || "";
    if (due && (!isDay(due) || due < day)) throw new Error("L’échéance doit être à partir du jour de l’opération.");
    operation.credit = {deposit, due, payments: []};
  }
  if (kind === "sale" && data.split) {
    operation.split = splitPayment(data.split, operation.credit?.deposit ?? operation.total);
    operation.method = operation.split[0].method;
  }
  if (kind === "sale") for (const {product, quantity} of outgoing) move(state, product, operation, -quantity, product.average, kind);
  else for (const {product, delta, line} of entries) {
    const average = kind === "purchase" ? costAverage(product.stock, product.average, delta, line.cost) : product.average;
    move(state, product, operation, delta, average, kind, {expiry: line.expiry});
  }
  state.operations.push(operation);
  return detail(state, operation.id);
}

// Paiement réparti entre plusieurs moyens : la somme doit être exacte
function splitPayment(parts, expected) {
  if (!Array.isArray(parts) || parts.length < 2 || parts.length > PAYMENTS.length) throw new Error("Choisissez au moins deux moyens de paiement.");
  const split = parts.map(({method, amount}) => ({method: payment(method), amount: integer(amount, "Montant par moyen de paiement", 1)}));
  if (new Set(split.map(p => p.method)).size !== split.length) throw new Error("Choisissez deux moyens de paiement différents.");
  if (split.reduce((sum, p) => sum + p.amount, 0) !== expected) throw new Error("La somme des paiements doit être égale au montant reçu.");
  return split;
}

// Annulation d’un achat : les articles sortent du stock et les sommes versées reviennent en caisse.
// canceled permet de dater la correction d’un achat du jour de cet achat.
export function cancelPurchase(state, data, id, canceled = new Date().toISOString()) {
  const reason = text(data, "reason", "Motif d’annulation", 300, true);
  const purchase = find(state.operations, id, "Achat introuvable.");
  if (purchase.kind !== "purchase") throw new Error("Cette opération n’est pas un achat.");
  if (purchase.canceled_at) return detail(state, id);
  const day = canceled.slice(0, 10);
  writableDay(state, day);
  const items = purchase.lines.map(line => {
    const product = find(state.products, line.product_id, "Produit introuvable.");
    if (product.stock < line.quantity) {
      throw new Error(`Annulation impossible : il ne reste que ${product.stock} « ${product.name} » sur les ${line.quantity} de cet achat. Corrigez l’achat à la place.`);
    }
    return {product, line};
  });
  for (const {product, line} of items) {
    const left = product.stock - line.quantity;
    const value = BigInt(product.stock) * BigInt(product.average) - BigInt(line.quantity) * BigInt(line.cost);
    // Le coût moyen retrouve sa valeur d’avant l’achat, sans jamais devenir négatif
    const average = left && value > 0n ? Math.min(MAX_PRICE * 100, Number((value + BigInt(left) / 2n) / BigInt(left))) : left ? product.average : 0;
    move(state, product, purchase, -line.quantity, average, "void", {day, expiry: line.expiry});
  }
  purchase.canceled_at = canceled;
  purchase.cancel_reason = reason;
  return detail(state, id);
}

// Correction d’un achat : la nouvelle version entre en stock, puis l’ancienne en sort.
export function correctPurchase(state, data, id) {
  const old = find(state.operations, id, "Achat introuvable.");
  const done = state.operations.find(o => o.request_key === data.request_key);
  if (done) return addOperation(state, "purchase", data);
  if (old.kind !== "purchase" || old.canceled_at) throw new Error("Seul un achat validé peut être corrigé.");
  if (old.credit?.payments.length) throw new Error("Cet achat a déjà des règlements. Annulez-le, puis saisissez-le à nouveau.");
  const closed = state.sessions?.some(s => s.day === old.day && s.closed);
  const purchase = addOperation(state, "purchase", data);
  cancelPurchase(state, {reason: "Remplacé par l’achat " + purchase.number}, id, closed ? undefined : old.day + "T12:00:00.000Z");
  return detail(state, purchase.id);
}

export function cancelSale(state, data, id) {
  const reason = text(data, "reason", "Motif d’annulation", 300, true);
  const operation = find(state.operations, id, "Vente introuvable.");
  if (operation.kind !== "sale") throw new Error("Seuls les tickets de vente peuvent être annulés.");
  if (operation.canceled_at) return detail(state, id);
  if (operation.returns?.length) throw new Error("Ce ticket comporte déjà un retour. Enregistrez un retour pour les articles restants.");
  writableDay(state, today());
  const items = [...stockLines(operation.lines)].map(([product_id, line]) => {
    const product = find(state.products, product_id, "Produit introuvable.");
    if (product.stock + line.quantity > MAX_STOCK) throw new Error("Stock maximal dépassé.");
    return {product, line};
  });
  const canceled = new Date().toISOString();
  for (const {product, line} of items) {
    const average = costAverage(product.stock, product.average, line.quantity, line.cost);
    move(state, product, operation, line.quantity, average, "return", {day: canceled.slice(0, 10)});
    product.active = 1;
  }
  operation.canceled_at = canceled;
  operation.cancel_reason = reason;
  return detail(state, id);
}

export function addExpense(state, data) {
  const {request_key, signature, previous} = attempt(state.expenses, "expense", data);
  if (previous) return {id: previous.id};
  const id = nextId(state.expenses);
  const day = operationDay(data);
  writableDay(state, day);
  state.expenses.push({id, request_key, signature, day, method: payment(data.method),
    category: text(data, "category", "Catégorie", 60, true), note: text(data, "note", "Libellé", 300, true),
    amount: integer(data.amount, "Montant", 1), canceled_at: null});
  return {id};
}

export function cancelExpense(state, id) {
  const expense = find(state.expenses, id, "Dépense introuvable.");
  if (!expense.canceled_at) writableDay(state, today());
  expense.canceled_at ??= new Date().toISOString();
  return {ok: true};
}
