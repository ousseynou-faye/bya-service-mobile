// Histogramme des ventes : colonnes au doigt, à la souris ou au clavier, avec lecture de la valeur au-dessus.
import {compactNumber, esc, fcfa, pretty} from "./core.js";
import {offset} from "../src/model.js";

const shortDate = new Intl.DateTimeFormat("fr-SN", {day: "numeric", month: "short", timeZone: "UTC"});
const monthName = new Intl.DateTimeFormat("fr-SN", {month: "short", timeZone: "UTC"});
const longWeekday = new Intl.DateTimeFormat("fr-SN", {weekday: "long", day: "numeric", month: "long", timeZone: "UTC"});

// Regroupe les jours : par semaine au-delà de deux mois, par mois au-delà de six
export function bucket(series) {
  if (series.length <= 62) return series.map(p => ({total: p.total, tick: shortDate.format(new Date(p.day)).replace(".", ""), label: longWeekday.format(new Date(p.day)).replace(" 1 ", " 1er ")}));
  const monthly = series.length > 190, groups = new Map();
  series.forEach((p, i) => {
    const key = monthly ? p.day.slice(0, 7) : Math.floor(i / 7);
    const row = groups.get(key) ?? {start: p.day, total: 0};
    row.total += p.total;
    row.end = p.day;
    groups.set(key, row);
  });
  return [...groups.values()].map(g => ({total: g.total, tick: monthly ? monthName.format(new Date(g.start)).replace(".", "") : shortDate.format(new Date(g.start)).replace(".", ""),
    label: "Du " + pretty(g.start) + " au " + pretty(g.end)}));
}

function niceMax(value) {
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(n => n * unit).find(n => n >= value);
}

export function columns(points, caption) {
  const max = Math.max(0, ...points.map(p => p.total));
  if (!max) return '<p class="chart-none">Aucune vente sur cette période.</p>';
  const top = niceMax(max), best = points.findIndex(p => p.total === max);
  const every = points.length <= 7 ? 1 : Math.ceil(points.length / 5);
  const reading = p => '<strong>' + esc(fcfa(p.total)) + '</strong> ' + esc(p.label);
  return '<div class="chart" data-chart><p class="chart-reading" aria-live="polite">' + reading(points[best]) + ' <span>(meilleur résultat)</span></p>' +
    '<div class="chart-plot"><div class="chart-scale" aria-hidden="true">' + [top, top / 2, 0].map(n => '<span>' + esc(compactNumber.format(n)) + '</span>').join("") + '</div>' +
    '<ol class="chart-columns" aria-label="' + esc(caption) + '">' + points.map((p, i) =>
      '<li><button type="button" class="' + (i === best ? "best" : "") + '" data-column data-value="' + esc(fcfa(p.total)) + '" data-label="' + esc(p.label) +
      '" aria-label="' + esc(p.label + " : " + fcfa(p.total)) + '"><i data-h="' + (p.total / top * 100).toFixed(2) + '"></i></button>' +
      (i % every === 0 ? '<span aria-hidden="true">' + esc(p.tick) + '</span>' : '') + '</li>').join("") + '</ol></div></div>';
}

export const lastDays = (series, count) => series.filter(p => p.day > offset(series.at(-1).day, -count));

function read(event) {
  const bar = event.target.closest?.("[data-column]");
  if (!bar) return;
  const line = bar.closest("[data-chart]").querySelector(".chart-reading"), value = document.createElement("strong");
  value.textContent = bar.dataset.value;
  line.replaceChildren(value, " " + bar.dataset.label);
  for (const other of bar.closest("ol").querySelectorAll(".active")) other.classList.remove("active");
  bar.classList.add("active");
}
for (const type of ["pointerover", "focusin", "click"]) document.addEventListener(type, read);
