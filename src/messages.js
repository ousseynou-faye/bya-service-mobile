// Textes prêts à envoyer sur WhatsApp : ticket, rappel de paiement et catalogue.
import {methodLabel, netTotal, remaining, returnedAmount} from "./model.js";
import {whatsappNumber} from "./outreach.js";

const amount = value => new Intl.NumberFormat("fr-SN").format(value) + " FCFA";
const date = day => new Intl.DateTimeFormat("fr-SN", {day: "numeric", month: "long", year: "numeric", timeZone: "UTC"}).format(new Date(day));

export function whatsappLink(phone, message) {
  return "https://wa.me/" + whatsappNumber(phone) + "?text=" + encodeURIComponent(message);
}

export function ticketMessage(sale) {
  const balance = remaining(sale);
  return ["*" + sale.shop + "*", "Ticket " + sale.number + " du " + date(sale.day), "",
    ...sale.lines.map(l => l.quantity + " × " + l.name + " : " + amount(l.quantity * l.unit)),
    ...(sale.discount ? ["Remise : -" + amount(sale.discount)] : []), "",
    "*Total : " + amount(sale.total) + "*",
    ...(sale.returns ? ["Articles rendus : -" + amount(returnedAmount(sale)), "Total après retour : " + amount(netTotal(sale))] : []),
    ...(sale.exchange ? ["Échange, articles rendus : -" + amount(sale.exchange.refund),
      (sale.total < sale.exchange.refund ? "Rendu au client : " : "Différence payée : ") + amount(Math.abs(sale.total - sale.exchange.refund))] : []),
    ...(balance ? ["Reçu : " + amount(netTotal(sale) - balance), "Reste à payer : " + amount(balance) +
      (sale.credit.due ? " avant le " + date(sale.credit.due) : "")] : ["Payé par " + methodLabel(sale)]),
    "", "Merci pour votre achat et à bientôt !", ...(sale.shop_phone ? [sale.shop_phone] : [])].join("\n");
}

export function reminderMessage({name, tickets, shop}) {
  const total = tickets.reduce((sum, t) => sum + t.balance, 0);
  const one = tickets.length === 1;
  return "Bonjour " + name + ",\n\nJ’espère que vous allez bien et que vos produits vous plaisent. " +
    "Je me permets de vous rappeler le reste à payer de " + amount(total) + (one ? " sur votre ticket " + tickets[0].number : "") +
    (one && tickets[0].due ? ", prévu pour le " + date(tickets[0].due) : "") + "." +
    (one ? "" : "\n\n" + tickets.map(t => t.number + " : " + amount(t.balance) + (t.due ? " (" + date(t.due) + ")" : "")).join("\n")) +
    "\n\nVous pouvez régler par Wave, Orange Money ou en boutique, comme cela vous arrange. Merci beaucoup !\n\n" + shop;
}

export function catalogMessage(products, settings, tariff = "") {
  const groups = new Map();
  for (const p of products) if (p.active && p.stock > 0) groups.set(p.category, [...(groups.get(p.category) || []), p]);
  if (!groups.size) throw new Error("Aucun produit en stock à présenter.");
  return ["*" + settings.shop + "*", tariff ? "Nos prix de gros" : "Nos produits disponibles", "",
    ...[...groups].flatMap(([category, items]) => ["*" + category + "*", ...items.map(p => "• " + p.name + " : " + amount(tariff && p.wholesale || p.price)), ""]),
    "Pour commander, répondez à ce message." + (settings.phone ? "\n" + settings.phone : "")].join("\n");
}
