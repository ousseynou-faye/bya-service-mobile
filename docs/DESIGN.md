# Système de design, Bya Service 3.2

Référence pour garder une interface cohérente lors des prochaines évolutions.

## 1. Principes

| Principe | Application |
| --- | --- |
| **Vendre en quelques gestes** | La caisse montre les produits en images. On touche, on encaisse, le ticket part sur WhatsApp. |
| **Le chiffre d’abord** | L’accueil commence par les ventes du jour, puis par ce qui demande une action. |
| **Les produits font la couleur** | Chaque produit sans photo reçoit une illustration dont la forme suit la catégorie et la couleur suit l’ingrédient. Le reste de l’interface reste calme. |
| **Pensé pour le téléphone** | Cibles de 44 px, champs en 16 px, fenêtres qui montent du bas, bouton Vendre au centre de la barre. |
| **Autonome** | Police, images et code sont dans le dépôt. La politique de sécurité (CSP `self`) interdit tout chargement externe. |

## 2. Organisation des fichiers

| Fichier | Rôle |
| --- | --- |
| `app/ui/core.js` | État partagé, formats, composants HTML, fenêtres, notifications |
| `app/ui/app.js` | Navigation, pages de gestion et formulaires |
| `app/ui/home.js`, `sell.js`, `search.js` | Accueil, caisse tactile, recherche générale |
| `app/ui/art.js`, `charts.js` | Illustrations des produits, histogramme des ventes |
| `app/ui/styles.css` | Jetons, composants communs, téléphone, impression |
| `app/ui/pages.css` | Styles propres à chaque page |
| `app/ui/theme.css` | Thème sombre : seuls les jetons changent |
| `app/src/insights.js` | Objectif, comparaisons, marges par produit, clients, autonomie du stock |
| `app/src/lock.js`, `app/ui/lock.js` | Code d’accès : empreintes, attente après erreurs, écran de verrouillage |
| `app/src/messages.js` | Messages WhatsApp : ticket, rappel de paiement, catalogue |

## 3. Couleurs

| Jeton | Clair | Sombre | Usage |
| --- | --- | --- | --- |
| `--brand` | `#6d1f4c` | `#a93f76` | Action principale, sélection |
| `--deep` | `#3a1530` | `#2e1026` | Menu, panneau du jour, notifications |
| `--honey` | `#eaa92f` | `#eaa92f` | Accent unique : nouvelle vente, encaisser, objectif, compteur |
| `--tint` | `#f6eaf1` | `#35202d` | Chiffre mis en avant dans un bandeau |
| `--good` / `--warn` / `--bad` | vert, ambre, rouge | variantes claires | États, toujours accompagnés d’un mot |

## 4. Typographie

Figtree, police libre (licence OFL dans `app/assets/fonts/OFL.txt`), un seul fichier variable de 20 Ko. Texte courant en 15 px, aides en 13 px minimum, titres de page de 24 à 30 px, chiffre du jour de 44 à 72 px. Les colonnes de montants utilisent des chiffres de même largeur.

## 5. Composants

| Composant | Classes |
| --- | --- |
| Boutons | `.btn` avec `.primary`, `.secondary`, `.subtle`, `.danger`, `.light`, `.text`, et `.small` ou `.large` |
| Bandeau de chiffres | `.figures` > `.figure` (`.lead`, `.bad`), évolution avec `.delta` |
| Choix exclusif | `.segments` (2 ou 3 options), `.chips` (liste), `.view-picker` (vues d’une page) |
| Listes de montants | `.ledger`, `.shares` |
| Listes | `row()`, `rows()`, `rowsByDay()` : lignes groupées par jour, utilisées à la place des tableaux jusqu’à 900 px |
| Longues listes | `paged()` : 40 lignes, puis « Afficher la suite » |
| Période | `periodPicker()` : choix rapides et calendrier, commun à la caisse, aux achats, aux dépenses et aux finances |
| État vide | `empty()` : illustration, explication et action |
| Tableaux | `table()` : ordinateur, et tableaux courts avec l’option `compact` |
| Fenêtres | `showDialog()`, `dialogForm()`, confirmation intégrée avec `askInline()` |

## 6. Ajouter un ingrédient ou une forme de produit

Dans `app/ui/art.js`, `INGREDIENTS` associe des mots du nom à une couleur et `shapeOf()` choisit la forme. Une photo ajoutée dans la fiche remplace toujours l’illustration.

## 7. Avant publication

1. `node --test`
2. Contrôler en clair et en sombre, à 360, 390, 768 et 1440 px, et en paysage (844 × 390).
3. Incrémenter la version dans `app/sw.js`, `app/src/model.js` et `package.json`.
4. Ajouter tout nouveau fichier à la liste de `app/sw.js` (un test le vérifie pour `src/` et `ui/`).

## Données ajoutées par la version 3.2

Tous ces champs sont facultatifs : une boutique ou une copie créée avant la 3.2 reste valable telle quelle.

| Champ | Rôle |
| --- | --- |
| `product.wholesale`, `contact.wholesale`, `operation.tariff` | Prix de gros, client à ce tarif, ticket à ce tarif |
| `product.components`, `line.parts` | Contenu d’un pack, puis sa composition au jour de la vente |
| `product.lots`, `line.expiry`, `movement.lots` | Dates de péremption en stock, à l’achat et par mouvement |
| `operation.split` | Paiement du jour réparti entre plusieurs moyens |
| `operation.returns`, `operation.exchange` | Retours partiels, et lien vers le ticket échangé |
| `operation.credit` sur un achat | Versement, échéance et règlements au fournisseur |
| `product.picture` | Clé de la photo, rangée à part dans IndexedDB (`photo:…`). Une sauvegarde contient les photos elles-mêmes. |

Un retour réduit les ventes du jour du ticket, comme une annulation. L’argent rendu est compté le jour du retour.
