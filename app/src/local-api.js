import {activateProduct, addExpense, addOperation, amendSale, cancelExpense, cancelPurchase, cancelSale, correctPurchase, detail, exchangeSale, find,
  remaining, returnSale, saveContact, saveLots, saveProduct, saveSettings, settleSale, today} from "./model.js";
import {bootstrap, clientSummary, movements, productHistory, replenishment, report, supplierSummary} from "./reports.js";
import {backupData, backupFile} from "./backup.js";
import {changeDrawer, drawer} from "./drawer.js";
import {attachPhotos, restoreState, transact} from "./storage.js";
import {home, insights, markBackup, overview} from "./insights.js";
import {confirmOffer, prepareOffer, recordOffer} from "./outreach.js";

function read(state, url) {
  const {pathname, searchParams} = url;
  if (pathname === "/api/drawer") return drawer(state, searchParams.get("day") || today());
  if (pathname === "/api/bootstrap") return {...bootstrap(state), ...overview(state)};
  if (pathname === "/api/home") return home(state);
  if (pathname === "/api/insights") return insights(state, searchParams.get("start"), searchParams.get("end"));
  if (pathname === "/api/client-summary") return clientSummary(state, Number(searchParams.get("id")));
  if (pathname === "/api/supplier-summary") return supplierSummary(state, Number(searchParams.get("id")));
  if (pathname === "/api/client-credit") {
    const id = Number(searchParams.get("id"));
    return state.operations.filter(o => o.credit && o.contact_id === id)
      .map(o => ({...detail(state, o.id), balance: remaining(o)}))
      .sort((a, b) => b.day.localeCompare(a.day) || b.id - a.id);
  }
  if (pathname === "/api/replenishment") return replenishment(state);
  if (pathname === "/api/movements") return movements(state, Number(searchParams.get("product_id")));
  if (pathname === "/api/report") return report(state, searchParams.get("start") ?? undefined, searchParams.get("end") ?? undefined);
  const history = pathname.match(/^\/api\/products\/(\d+)\/history$/);
  if (history) return productHistory(state, Number(history[1]));
  const operation = pathname.match(/^\/api\/operations\/(\d+)$/);
  if (operation) return detail(state, Number(operation[1]));
  throw new Error("Page introuvable.");
}

function write(state, pathname, data) {
  const [segment, key, action] = pathname.slice(5).split("/");
  const id = Number(key);
  switch (segment) {
    case "offers":
      if (!key) return recordOffer(state, data, today());
      if (action === "sent") return confirmOffer(state, id, today());
      break;
    case "drawer": return changeDrawer(state, key, data);
    case "products":
      if (action === "lots") return saveLots(state, data, id);
      return action === "active" ? activateProduct(state, data, id) : saveProduct(state, data, id);
    case "contacts": return saveContact(state, data, id);
    case "backup-done": return markBackup(state);
    case "settings": return saveSettings(state, data);
    case "expenses": return action === "cancel" ? cancelExpense(state, id) : addExpense(state, data);
    case "operations":
      if (action === "edit") return amendSale(state, data, id);
      if (action === "settle") return settleSale(state, data, id);
      if (action === "return") return returnSale(state, data, id);
      if (action === "correct") return correctPurchase(state, data, id);
      if (action === "cancel") {
        return find(state.operations, id, "Opération introuvable.").kind === "purchase" ? cancelPurchase(state, data, id) : cancelSale(state, data, id);
      }
      if (key === "sale" && data.exchange) return exchangeSale(state, data);
      if (["sale", "purchase", "adjust"].includes(key)) return addOperation(state, key, data);
      break;
  }
  throw new Error("Opération introuvable.");
}

export async function request(path, data) {
  const url = new URL(path, location.origin);
  if (url.pathname === "/api/offer-preview") return transact(false, state => prepareOffer(state, data, today()));
  if (url.pathname === "/api/restore") {
    let raw;
    try { raw = JSON.parse(await data.text()); } catch { throw new Error("Choisissez une sauvegarde mobile au format JSON."); }
    return restoreState(backupData(raw));
  }
  if (data !== undefined) return transact(true, state => write(state, url.pathname, data));
  const result = await transact(false, state => read(state, url));
  if (url.pathname === "/api/bootstrap") result.products = await attachPhotos(result.products);
  if (/^\/api\/products\/\d+\/history$/.test(url.pathname)) [result.product] = await attachPhotos([result.product]);
  return result;
}

// Contenu d’une copie : les photos y reprennent leur place dans chaque fiche, comme dans les versions précédentes
async function backupText(key = "data") {
  const state = await transact(false, current => current, key);
  if (!state) throw new Error("Aucune copie avant restauration sur cet appareil.");
  return backupFile({...state, products: await attachPhotos(state.products)});
}

function csvCell(value) {
  let cell = String(value ?? "");
  if (typeof value === "string" && /^[=+@-]/.test(value.trimStart())) cell = "'" + cell;
  return '"' + cell.replaceAll('"', '""') + '"';
}

const csv = rows => "\ufeff" + rows.map(row => row.map(csvCell).join(";")).join("\r\n");

// Copie complète sous forme de fichier, utilisée par le partage du téléphone (WhatsApp, Drive, e-mail…)
export async function backupAsFile() {
  const content = await backupText();
  return new File([content], `bya-sauvegarde-${today()}.json`, {type: "application/json"});
}

export async function download(path) {
  const url = new URL(path, location.origin);
  let content, filename, type = "text/csv;charset=utf-8";
  switch (url.pathname) {
    case "/api/backup":
    case "/api/before-restore": {
      const previous = url.pathname === "/api/before-restore";
      content = await backupText(previous ? "before-restore" : "data");
      filename = `bya-${previous ? "avant-restauration" : "sauvegarde"}-${today()}.json`;
      type = "application/json";
      break;
    }
    case "/api/replenishment/export": {
      const rows = await transact(false, replenishment);
      content = csv([["Référence", "Produit", "Catégorie", "Stock actuel", "Seuil", "Quantité suggérée"],
        ...rows.map(p => [p.sku, p.name, p.category, p.stock, p.threshold, p.quantity])]);
      filename = `bya-reapprovisionnement-${today()}.csv`;
      break;
    }
    case "/api/export": {
      const {searchParams: params} = url;
      const data = await transact(false, state => read(state, new URL("/api/report?" + params, location.origin)));
      const kind = params.get("kind"), status = params.get("status");
      const labels = {sale: "Vente", purchase: "Achat", expense: "Dépense", withdrawal: "Retrait", settlement: "Règlement", payout: "Règlement fournisseur", refund: "Remboursement"};
      const rows = data.journal.filter(row => (!kind || kind === row.kind) && (!status || status === row.status));
      content = csv([["Date", "Type", "Référence", "Contact ou catégorie", "Paiement", "Montant (FCFA)", "État", "Libellé", "Flux (FCFA)"],
        ...rows.map(r => [r.day, labels[r.kind], r.number, r.party, r.method, r.amount,
          r.status === "canceled" ? "Annulé" : "Validé", r.note, r.flow])]);
      filename = `bya-finances-${today()}.csv`;
      break;
    }
    default: throw new Error("Fichier introuvable.");
  }
  const uri = URL.createObjectURL(new Blob([content], {type}));
  const anchor = document.createElement("a");
  anchor.href = uri;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(uri), 30_000);
  if (url.pathname === "/api/backup") await transact(true, state => markBackup(state));
}
