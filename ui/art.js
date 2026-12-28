// Illustrations des produits sans photo. La forme dépend de la catégorie et du nom ;
// la couleur vient de l’ingrédient (curcuma, karité, aloe, charbon…). SVG sans style en ligne : conforme à la CSP.

const plain = value => String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const INGREDIENTS = [
  [/charbon|noir|nigelle/, "#4a4547"], [/beldi|cafe|cacao|chocolat/, "#8a5c40"], [/curcuma|miel|safran|gingembre/, "#dfa02f"],
  [/citron|vitamine|orange|carotte|papaye/, "#ec8f3c"], [/aloe|argile|olive|moringa|the vert|neem|menthe|concombre/, "#86ab7c"],
  [/rose|hibiscus|bissap|fraise|eclat/, "#d98195"], [/lavande|violette/, "#a08fc9"], [/nila|bleu|marine/, "#5279b8"],
  [/baobab|argan|musc|ambre|oud/, "#c18a4c"], [/karite|coco|lait|avoine|riz|vanille|amande/, "#dcc49a"],
  [/bois|kessa|loofah/, "#b98b62"]
];
const FALLBACK = ["#c9849a", "#86ab7c", "#dfa02f", "#7f9fc0", "#b58bb8", "#cf8a62"];

function colorOf(name, sku) {
  const text = plain(name);
  const known = INGREDIENTS.find(([pattern]) => pattern.test(text));
  if (known) return known[1];
  return FALLBACK[[...(text + plain(sku))].reduce((sum, c) => sum + c.charCodeAt(0), 0) % FALLBACK.length];
}

function shade(hex, ratio) {
  const target = ratio > 0 ? 255 : 0, part = Math.abs(ratio);
  return "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - part) + target * part).toString(16).padStart(2, "0")).join("");
}

const rect = (x, y, w, h, rx, fill, more = "") => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + rx + '" fill="' + fill + '"' + more + '/>';
const path = (d, fill, more = "") => '<path d="' + d + '" fill="' + fill + '"' + more + '/>';
const LEAF = "M48 57V43M48 50c-6 0-9-4-9-9 6 0 9 4 9 9Zm0-2c0-5 4-9 9-9 0 6-4 9-9 9Z";

const SHAPES = {
  // Pain de savon : épaisseur, dessus, cadre moulé et feuille estampée
  soap: (c, d, l) => rect(16, 34, 64, 40, 11, d) + rect(16, 27, 64, 40, 11, c) +
    rect(22, 32, 52, 30, 7, "none", ' stroke="' + l + '" stroke-width="1.6" stroke-opacity=".75"') +
    path(LEAF, "none", ' stroke="' + d + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"'),
  jar: (c, d, l) => rect(20, 40, 56, 36, 9, c) + rect(20, 62, 56, 14, 7, d, ' fill-opacity=".45"') + rect(17, 25, 62, 17, 5, d) +
    rect(17, 25, 62, 5, 2.5, l, ' fill-opacity=".35"') + rect(33, 49, 30, 15, 3, "#ffffff", ' fill-opacity=".85"') +
    path("M39 55h18M42 59.500h12", "none", ' stroke="' + d + '" stroke-width="1.8" stroke-linecap="round"'),
  dropper: (c, d) => rect(43, 11, 10, 17, 5, d) + rect(38, 25, 20, 9, 2.500, shade(d, -.25)) +
    path("M36 34h24v5c0 3 7 5 7 12v23a8 8 0 0 1-8 8H37a8 8 0 0 1-8-8V51c0-7 7-9 7-12Z", c) + rect(35, 53, 26, 19, 3, "#ffffff", ' fill-opacity=".85"') +
    path("M41 60h14M43 65h10", "none", ' stroke="' + d + '" stroke-width="1.8" stroke-linecap="round"'),
  pump: (c, d) => path("M46 12h16a3 3 0 0 1 3 3v2H50v8h-4Z", d) + rect(40, 24, 16, 9, 2.500, d) + rect(29, 33, 38, 50, 9, c) +
    rect(29, 70, 38, 13, 7, d, ' fill-opacity=".4"') + rect(36, 45, 24, 21, 3, "#ffffff", ' fill-opacity=".85"') +
    path("M41 52h14M43 58h10", "none", ' stroke="' + d + '" stroke-width="1.8" stroke-linecap="round"'),
  tube: (c, d) => path("M30 15h36l-5 53H35Z", c) + rect(28, 12, 40, 6, 2, d) + rect(36, 68, 24, 14, 4, d) +
    path("M41 36h14M43 42h10", "none", ' stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-opacity=".9"'),
  mitt: (c, d) => path("M31 74V36a16 16 0 0 1 32 0v9c3-5 11-4 11 3 0 8-6 14-11 18v8Z", c) + rect(28, 70, 38, 11, 4, d) +
    path("M39 38v24M47 34v28M55 38v24", "none", ' stroke="' + d + '" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 5"'),
  dish: (c, d, l) => rect(30, 32, 36, 17, 7, "#efe3cf") + rect(14, 47, 68, 12, 5, c) + rect(20, 59, 10, 9, 2, d) + rect(66, 59, 10, 9, 2, d) +
    path("M22 53h52", "none", ' stroke="' + l + '" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="9 6"'),
  gift: (c, d, l) => rect(19, 40, 58, 40, 5, c) + rect(15, 29, 66, 14, 4, shade(c, -.14)) + rect(43, 29, 10, 51, 0, l) +
    path("M48 29c-4-13-19-13-17-4 1 5 11 5 17 4Zm0 0c4-13 19-13 17-4-1 5-11 5-17 4Z", "none", ' stroke="' + d + '" stroke-width="3.400" stroke-linejoin="round"'),
  perfume: (c, d, l) => rect(40, 14, 16, 13, 3, d) + rect(43, 27, 10, 6, 1, shade(d, -.25)) + rect(24, 33, 48, 46, 10, c) +
    rect(30, 39, 36, 34, 6, l, ' fill-opacity=".45"') + path(LEAF, "none", ' transform="translate(0 7)" stroke="' + d + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"')
};

function shapeOf(p) {
  const name = plain(p.name), category = plain(p.category);
  if (/pack|coffret|lot\b/.test(name + category)) return "gift";
  if (/parfum|brume|eau de|thiouraye|encens/.test(name + category)) return "perfume";
  if (/porte|support|plateau/.test(name)) return "dish";
  if (/gant|kessa|loofah|eponge|filet/.test(name)) return "mitt";
  if (/savon/.test(name) || category === "savons") return "soap";
  if (/serum|huile|goutte/.test(name)) return "dropper";
  if (/lait|gel|lotion|shampo|tonique/.test(name)) return "pump";
  if (/pied|main|dentifrice|tube/.test(name + category)) return "tube";
  if (/beurre|creme|masque|gommage|pommade|exfoliant/.test(name)) return "jar";
  return category === "accessoires" ? "dish" : "pump";
}

export function productArt(p) {
  const color = colorOf(p.name, p.sku);
  return '<svg class="art" viewBox="0 0 96 96" aria-hidden="true"><rect x="-60" width="216" height="96" fill="' + shade(color, .8) + '"/>' +
    '<ellipse cx="48" cy="80" rx="30" ry="4" fill="' + shade(color, -.6) + '" fill-opacity=".16"/>' +
    SHAPES[shapeOf(p)](color, shade(color, -.34), shade(color, .55)) + '</svg>';
}
