# Système de design, Bya Service 3.3

Référence pour garder une interface cohérente lors des prochaines évolutions.

## 1. Principes

| Principe | Application |
| --- | --- |
| **Le miel ne sert qu’à vendre** | `--honey` est réservé à Vendre, Nouvelle vente et Encaisser. Les autres actions principales sont prune. La couleur indique donc toujours où se trouve la vente. |
| **Une page, une structure** | Barre du haut (titre, recherche, action principale), onglets s’il y a plusieurs vues, période ou filtres, chiffres, liste. Toujours dans cet ordre. |
| **Signaler les exceptions** | Un produit disponible, une vente payée ou une dépense valide n’ont pas de badge. Seul ce qui demande une action est coloré. |
| **Toute la ligne s’ouvre** | On touche une ligne pour voir la fiche ou le ticket. Pas de bouton « Voir » répété. |
| **L’accueil, vitrine de la boutique** | La photo des savons porte le total du jour. Sans vente, les repères parlent d’hier et de la semaine : jamais une page de zéros. |
| **Le chiffre d’abord** | Montant en gras, unité « FCFA » plus discrète, chiffres alignés à droite et de même largeur. |
| **Autonome** | Police, images et code sont dans le dépôt. La politique de sécurité (CSP `self`) interdit tout chargement externe. |

## 2. Organisation des fichiers

| Fichier | Rôle |
| --- | --- |
| `app/ui/core.js` | État partagé, classement du menu, formats, composants HTML, fenêtres, notifications |
| `app/ui/app.js` | Navigation, pages de gestion et formulaires |
| `app/ui/home.js`, `sell.js`, `search.js`, `lock.js` | Accueil, caisse tactile, recherche générale, verrouillage |
| `app/ui/art.js`, `charts.js` | Illustrations des produits, histogramme des ventes |
| `app/ui/styles.css` | Jetons, composants communs, écrans, impression |
| `app/ui/pages.css` | Styles propres à chaque page |
| `app/ui/theme.css` | Thème sombre : seuls les jetons changent |
| `app/src/insights.js` | Objectif, comparaisons, marges par produit, clients, autonomie du stock |
| `app/src/lock.js` | Code d’accès : empreintes, attente après erreurs |
| `app/src/messages.js` | Messages WhatsApp : ticket, rappel de paiement, catalogue |

## 3. Couleurs

| Jeton | Clair | Sombre | Usage |
| --- | --- | --- | --- |
| `--brand` | `#6d1f4c` | `#a93f76` | Action principale, sélection |
| `--deep` | `#3a1530` | `#2e1026` | Menu, barre du haut sur téléphone, panneau du jour, notifications |
| `--honey` | `#eaa92f` | `#eaa92f` | Vente uniquement, plus l’objectif et les compteurs |
| `--canvas`, `--surface`, `--raised`, `--sunken` | gris prune très clairs | prunes très sombres | Fond, surface, en-tête de tableau, creux (choix, barres) |
| `--edge` | `#998a94` | `#7d6674` | Contour des champs, visible à 3:1 |
| `--wall`, `--wall-2`, `--wall-ink` | pêche, texte prune | prune, texte clair | Mur de la photo sur l’accueil et texte posé dessus |
| `--good` / `--warn` / `--bad` | vert, ambre, rouge | variantes claires | États, toujours accompagnés d’un mot |

Tous les textes atteignent un contraste de 4,5:1 (3:1 pour les très grands), en clair et en sombre.

## 4. Typographie

Archivo, police libre (licence OFL dans `app/assets/fonts/OFL.txt`), un seul fichier variable de 47 Ko, réduit au français, avec deux réglages : graisse de 400 à 800 et largeur de 88 à 100 %. La largeur réduite (93 à 95 %) sert dans les listes et les produits sur téléphone, pour couper moins de noms.

| Usage | Taille |
| --- | --- |
| Total du jour | 44 à 60 px (34 à 46 px à partir d’un million) |
| Grand chiffre | 30 px |
| Titre de page | 21 px (19 px sur téléphone) |
| Chiffre d’un bandeau | 22 px |
| Titre de section | 17 px |
| Texte courant | 15 px (16 px dans les champs sur téléphone) |
| Précision | 13 px |

## 5. Formes et espaces

Rayons selon l’importance : 6 px dans un choix, 8 px pour les boutons et les champs, 12 px pour les surfaces, 16 px pour les fenêtres. Une seule ombre, réservée à ce qui flotte (fenêtre, notification, bouton Encaisser). Sur téléphone, les surfaces vont d’un bord à l’autre de l’écran, sauf sur l’accueil, qui garde des cartes détachées pour repérer chaque bloc d’un coup d’œil.

## 6. Écrans

| Largeur | Structure |
| --- | --- |
| 1181 px et plus | Menu complet à gauche, classé en Vente, Stock et Gestion. Contenu centré à partir de 1700 px |
| 901 à 1180 px | Menu réduit à des icônes légendées |
| 641 à 900 px | Barre du bas, menu en feuille, listes à la place des tableaux |
| 640 px et moins | Idem, surfaces d’un bord à l’autre, fenêtres qui montent du bas |
| Paysage bas (480 px de haut) | Barres réduites, sur une ligne |

## 7. Composants

| Composant | Fonction ou classe |
| --- | --- |
| Haut de page | `heading(titre, {note, side, primary})` : `primary` prend place dans la barre du haut |
| Boutons | `.btn` avec `.primary`, `.secondary`, `.subtle`, `.danger`, `.light` (vente), `.text`, et `.small` ou `.large`. `short` donne un libellé court sur téléphone |
| Montant | `amountHtml()`, ou `quietUnit()` pour un texte déjà protégé |
| Bandeau de chiffres | `figures([stat(…)])`, évolution avec `delta()` |
| Choix exclusif | `.segments` (2 à 6 options), `.chips` (catégories), `.view-picker` (onglets) |
| Listes | `row()`, `rows()`, `rowsByDay()`, `paged()` (40 lignes puis la suite) |
| Tableaux | `table(…, {open})` et `opener()` : ligne entière cliquable, premier intitulé accessible au clavier |
| Période | `periodPicker()` : choix rapides sur ordinateur, liste sur téléphone, dates libres |
| Message dans la page | `notice(ton, icône, texte, action)` |
| Réglage | `setting(titre, explication, commandes)` |
| État vide | `empty(titre, explication, action)` |
| Fenêtres | `showDialog()`, `dialogForm()`, confirmation intégrée avec `askInline()`, deux colonnes avec `.sheet-columns` |
| Accueil | `.day` (vitrine et trois repères), `.shortcuts` (une teinte par geste), `.ring` (objectif), `.shelf` (meilleures ventes) |
| Ticket | `.receipt`, `.paper` : papier au bord dentelé |

## 8. Ajouter un ingrédient ou une forme de produit

Dans `app/ui/art.js`, `INGREDIENTS` associe des mots du nom à une couleur et `shapeOf()` choisit la forme. Une photo ajoutée dans la fiche remplace toujours l’illustration.

## 9. Avant publication

1. `node --test`
2. Contrôler en clair et en sombre, de 320 à 1920 px, et en paysage (844 × 390).
3. Incrémenter la version dans `app/sw.js`, `app/src/model.js` et `package.json`.
4. Ajouter tout nouveau fichier à la liste de `app/sw.js` (un test le vérifie pour `src/` et `ui/`).
5. Tester la mise à jour depuis la version en ligne, avec une adresse simple et une adresse à rubrique (`#products`).

Jusqu’à la 3.2, une adresse à rubrique pouvait mélanger la nouvelle page et l’ancien code pendant une mise à jour. Le fichier `sw.js` de la 3.3 corrige la cause. `index.html` garde deux repères cachés (`toggle-menu`, `top-shop`) pour les téléphones encore en 3.0, 3.1 ou 3.2.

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
