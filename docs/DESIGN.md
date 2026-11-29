# Système de design — Bya Service Mobile

Ce document décrit l’identité visuelle et les composants de l’interface (version 2.14.0). Il sert de référence pour garder une interface cohérente lors des prochaines évolutions.

## 1. Principes

| Principe | Application concrète |
| --- | --- |
| **Lisibilité d’abord** | Une seule famille de police sans empattement, chiffres tabulaires pour tous les montants, contrastes conformes WCAG AA. |
| **Hiérarchie claire** | Chaque page suit le même ordre : en-tête de page → indicateurs → sélecteur de vue → panneaux. |
| **Pensé pour le téléphone** | Cibles tactiles de 44 px minimum, champs en 16 px (pas de zoom iOS), dialogues en feuille glissée depuis le bas, barre de navigation flottante. |
| **Cohérence par les jetons** | Toutes les couleurs, rayons et ombres passent par des variables CSS : le thème sombre ne redéfinit que ces jetons. |
| **Sobriété hors connexion** | Aucune police ni image externe : la politique de sécurité (CSP `self`) et le cache hors connexion restent inchangés. |

## 2. Organisation des fichiers

| Fichier | Rôle |
| --- | --- |
| `app/ui/styles.css` | Jetons de design et composants communs, organisés en 19 sections numérotées (sommaire en tête de fichier). |
| `app/ui/home.css` | Tableau de bord : bandeau d’accueil, accès rapides, ventes du jour, graphique, listes. |
| `app/ui/theme.css` | Thème sombre : redéfinition des jetons uniquement, plus quelques ajustements d’icônes. |
| `app/ui/app.js` | Gabarits HTML générés (en-têtes de page, accueil, barre mobile). |

## 3. Couleurs

### Marque

| Jeton | Clair | Sombre | Usage |
| --- | --- | --- | --- |
| `--accent` | `#7a2d5e` | `#c4669a` | Couleur principale (prune). |
| `--gradient-brand` | `#8a3468 → #b44f80` | `#a54680 → #cf6c9f` | Boutons principaux, icône active, totaux. |
| `--accent-soft` | `#f7ecf4` | `#33213a` | Fonds d’accentuation légers. |
| `--sidebar` | `#1f1527` | `#1a1220` | Menu latéral. |

### Couleurs sémantiques

| Rôle | Texte | Fond | Exemples |
| --- | --- | --- | --- |
| Succès | `--good-ink` | `--good-soft` | « Soldé », « Disponible », encaissements. |
| Attention | `--warn-ink` | `--warn-soft` | « Stock bas », « À payer ». |
| Danger | `--bad-ink` | `--bad-soft` | « Rupture », « Annulée », flux négatif. |
| Information | `--violet-ink` | `--violet-soft` | Mouvements, contacts. |

### Couleur par rubrique

L’icône de l’en-tête de page prend la couleur de sa rubrique : prune (accueil, produits), vert (caisse, finances, dépenses), ambre (stock, réapprovisionnement), violet (contacts), ardoise (paramètres).

## 4. Typographie

- **Police** : `Inter`, `Segoe UI Variable`, `system-ui`… (police système, sans téléchargement).
- **Échelle** : 11 px (étiquettes) · 12,5 px (aides) · 14 px (texte courant) · 17–18 px (titres de panneau) · 24–32 px (titres de page) · 30–50 px (nom de la boutique).
- **Montants** : graisse 760, interlettrage négatif, `font-variant-numeric: tabular-nums`.
- **Sur-titres** : majuscules, 11 px, interlettrage 0,1 em (« CATALOGUE », « GESTION »…).

## 5. Espacements, rayons et ombres

| Jeton | Valeur | Usage |
| --- | --- | --- |
| `--radius-sm` / `--radius-md` | 8 / 12 px | Champs, tuiles internes. |
| `--radius` / `--radius-xl` | 16 / 22 px | Panneaux, cartes, en-têtes, dialogues. |
| `--shadow-xs` → `--shadow-lg` | 4 niveaux | Du champ de saisie au dialogue. |
| `--gutter` | 16–40 px (fluide) | Marges latérales de page. |
| `--section-gap` | 20 px (16 px sur mobile) | Espace entre blocs. |

## 6. Composants

| Composant | Classes | Notes |
| --- | --- | --- |
| Boutons | `.btn.primary`, `.secondary`, `.subtle`, `.danger`, `.small` | Dégradé de marque pour l’action principale ; retour visuel à l’appui. |
| En-tête de page | `.page-heading`, `.page-eyebrow`, `.section-symbol` | Sur-titre de rubrique, titre, description, actions. |
| Indicateurs | `.stats`, `.stat`, `.stat-icon.{gold,green,violet,negative}` | Légère élévation au survol. |
| Badges | `.badge.{good,warn,bad,info}` | Pastille de couleur devant le libellé. |
| Sélecteur de vue | `.view-picker` | Contrôle segmenté (Journée / Tickets, Synthèse / Journal / Analyses…). |
| Tableaux | `.table-wrap`, `.table-wrap.compact` | En-têtes fixes, colonnes chiffrées alignées à droite. Sous 620 px, les tableaux longs deviennent des cartes ; les tableaux courts (3 colonnes au plus, sans actions) restent compacts. |
| Formulaires | `.field`, `.form-grid`, `.form-footer` | Anneau de focus, flèche de liste personnalisée, pied de formulaire fixe dans les dialogues. |
| Dialogues | `dialog`, `.dialog-head`, `.dialog-body` | Centrés sur ordinateur, en feuille glissée avec poignée sur mobile. Sur mobile, l’action principale occupe toute la largeur et l’annulation est placée en bas. |
| Notifications | `.toast`, `.toast.error` | Icône de validation ou d’alerte, apparition animée. |
| Catalogue | `.catalog-grid`, `.catalog-card` | Étiquette de catégorie, bloc prix/stock, actions. |
| Jauge de stock | `.stock-gauge.{available,low,empty}` | Pleine à deux fois le seuil d’alerte ; verte, ambre ou rouge selon l’état. |
| Répartition | `.share`, `.share.{gold,violet}` | Barre et pourcentage d’un montant dans un total (encaissements, dépenses, meilleures ventes). |
| Pastille clientes | `.avatar.tone-{0…4}` | Initiales sur une couleur stable selon le nom (accueil, contacts, fiche cliente). |
| Ticket | `.receipt`, `.receipt-lines` | Présentation façon reçu ; sur mobile, « quantité × prix » passe sous le produit. |

## 7. Navigation

- **Ordinateur** : menu latéral fixe avec bouton « Nouvelle vente », groupes Boutique / Gestion, compteur d’alertes de stock et carte d’état « Mode hors connexion ».
- **Mobile** : barre flottante à six entrées (Accueil, Caisse, **Vendre**, Produits, Clientes, Menu). Le bouton central ouvre directement une nouvelle vente. Le menu s’ouvre en tiroir latéral avec bouton de fermeture.
- **Thème** : sur petit écran, le sélecteur devient une icône ; la liste native reste utilisable au toucher et au clavier.

## 8. Accessibilité et mouvement

- Lien d’évitement « Aller au contenu », contour de focus visible partout.
- Animations courtes (≤ 0,3 s) désactivées si `prefers-reduced-motion: reduce`.
- Impression : le ticket s’imprime sur fond blanc, sans menu ni boutons.

## 9. Hiérarchie des boutons

| Niveau | Style | Exemple |
| --- | --- | --- |
| Action principale (une seule par zone) | `.btn.primary` | Imprimer, Valider la vente, Nouvelle vente. |
| Actions secondaires | `.btn.secondary` | Modifier la vente, Offre WhatsApp. |
| Actions discrètes | `.btn.subtle` | Fiche, Modifier dans une liste. |
| Action destructrice (isolée) | `.btn.danger` | Annuler la vente, placée à l’écart des actions positives. |

## 10. Faire évoluer l’interface

1. Utiliser les jetons existants plutôt que des couleurs en dur.
2. Ajouter les nouveaux styles dans la section correspondante de `styles.css` (ou `home.css` pour l’accueil).
3. Vérifier le rendu en clair et en sombre, sur téléphone (390 px) et sur ordinateur (1440 px).
4. Incrémenter la version du cache dans `app/sw.js` (et `VERSION` dans `app/src/model.js`) avant publication.
