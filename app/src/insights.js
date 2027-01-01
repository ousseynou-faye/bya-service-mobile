// Indicateurs calculés à partir des opérations : accueil, clients, prévisions et comparaisons.
import {DAY, isDay, isPack, netTotal, offset, packStatus, remaining, soldLines, stockLines, today} from "./model.js";
import {report} from "./reports.js";

const FORECAST_DAYS = 30;
export const LOYAL_PURCHASES = 5;
export const DORMANT_DAYS = 45;

const span = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / DAY);
const validSales = state => state.operations.filter(o => o.kind === "sale" && !o.canceled_at);
const activityCount = state => state.operations.length + state.expenses.length;

// Cumul des achats par cliente : { id: {count, total, last, segment} }
export function clientStats(state, day = today()) {
  const stats = {};
  for (const sale of validSales(state)) {
    if (!sale.contact_id) continue;
    const row = stats[sale.contact_id] ??= {count: 0, total: 0, last: ""};
    row.count++;
    row.total += netTotal(sale);
    if (sale.day > row.last) row.last = sale.day;
  }
  for (const row of Object.values(stats)) {
    row.segment = span(row.last, day) > DORMANT_DAYS ? "dormant" : row.count >= LOYAL_PURCHASES ? "loyal" : "";
  }
  return stats;
}

// Autonomie du stock : jours restants au rythme des ventes des 30 derniers jours (null si aucune vente)
export function forecast(state, day = today()) {
  const start = offset(day, 1 - FORECAST_DAYS), sold = new Map();
  for (const sale of validSales(state)) {
    if (sale.day < start || sale.day > day) continue;
    // Un pack compte pour lui-même et pour chacun de ses produits
    const lines = soldLines(sale).map(l => ({...l, quantity: l.sold})), add = (id, n) => sold.set(id, (sold.get(id) || 0) + n);
    for (const line of lines) if (line.parts) add(line.product_id, line.quantity);
    for (const [id, {quantity}] of stockLines(lines)) add(id, quantity);
  }
  return Object.fromEntries(state.products.map(p => {
    const units = sold.get(p.id) || 0, stock = isPack(p) ? packStatus(state, p).stock : p.stock;
    return [p.id, {units, days: units ? Math.floor(stock * FORECAST_DAYS / units) : null}];
  }));
}

export function backupStatus(state, day = today()) {
  const {backup_at = "", backup_count = 0} = state.settings;
  return {last: backup_at, days: backup_at ? Math.max(0, span(backup_at, day)) : null,
    pending: Math.max(0, activityCount(state) - backup_count)};
}

export function markBackup(state, day = today()) {
  state.settings.backup_at = day;
  state.settings.backup_count = activityCount(state);
  return backupStatus(state, day);
}

// Complète les données d’ouverture de l’interface
export function overview(state) {
  return {clients: clientStats(state), forecast: forecast(state), backup: backupStatus(state)};
}

const margin = r => r.gross_margin;

// Tableau de bord : jour, comparaison avec la semaine précédente, mois en cours et objectif
export function home(state, day = today()) {
  const current = report(state, day, day), previous = report(state, offset(day, -7), offset(day, -7));
  const month = report(state, day.slice(0, 8) + "01", day), lastMonth = offset(day.slice(0, 8) + "01", -1);
  const recent = report(state, offset(day, -29), day);
  const goal = state.settings.goal || 0;
  const [year, index] = day.split("-").map(Number);
  const length = new Date(Date.UTC(year, index, 0)).getUTCDate(), elapsed = Number(day.slice(8));
  return {
    today: {revenue: current.revenue, collected: current.collected, margin: margin(current), count: current.sale_count, previous: previous.revenue},
    month: {revenue: month.revenue, margin: margin(month), result: month.result, expenses: month.expenses_total, count: month.sale_count,
      before: report(state, lastMonth.slice(0, 8) + "01", lastMonth).revenue, goal, left: Math.max(0, goal - month.revenue), days_left: length - elapsed + 1},
    series: recent.series, top: recent.top, sales: recent.sales.slice(0, 6), session: state.sessions?.find(s => s.day === day) ?? null
  };
}

// Analyse d’une période, comparée à la période précédente de même durée
export function insights(state, start, end) {
  if (!isDay(start) || !isDay(end) || end < start) throw new Error("Choisissez une période valide.");
  const days = span(start, end) + 1;
  const previous = report(state, offset(start, -days), offset(start, -1));
  const names = new Map(state.products.map(p => [p.id, p]));
  const products = new Map(), clients = new Map(), weekdays = Array(7).fill(0);
  let walkin = 0;
  for (const sale of validSales(state)) {
    if (sale.day < start || sale.day > end) continue;
    const net = netTotal(sale);
    weekdays[(new Date(sale.day).getUTCDay() + 6) % 7] += net;
    if (sale.contact_id) {
      const row = clients.get(sale.contact_id) ?? {id: sale.contact_id, name: sale.contact_name, count: 0, total: 0};
      row.count++;
      row.total += net;
      clients.set(row.id, row);
    } else walkin += net;
    // Recette après remise (au prorata) et après retours
    for (const line of soldLines(sale)) {
      const product = names.get(line.product_id);
      const row = products.get(product.id) ?? {id: product.id, name: product.name, sku: product.sku, units: 0, revenue: 0, cost: 0};
      row.units += line.sold;
      row.revenue += line.revenue;
      row.cost += line.cost * line.costed / 100;
      products.set(product.id, row);
    }
  }
  const rows = [...products.values()].map(p => ({...p, revenue: Math.round(p.revenue), margin: Math.round(p.revenue - p.cost),
    rate: p.revenue > 0 ? Math.round((p.revenue - p.cost) / p.revenue * 100) : null})).sort((a, b) => b.margin - a.margin || a.id - b.id);
  return {
    previous: {start: offset(start, -days), end: offset(start, -1), revenue: previous.revenue, collected: previous.collected,
      margin: margin(previous), expenses: previous.expenses_total, purchases: previous.purchases_paid, result: previous.result, count: previous.sale_count},
    products: rows, weekdays, walkin,
    clients: [...clients.values()].sort((a, b) => b.total - a.total || a.id - b.id).slice(0, 8)
  };
}

export const openBalance = (state, id) => state.operations.filter(o => o.credit && o.contact_id === id)
  .reduce((sum, o) => sum + remaining(o), 0);
