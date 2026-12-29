# Bya Service Mobile

Application de gestion de boutique installable depuis le navigateur. Chaque appareil garde son propre catalogue, son stock, ses contacts et son historique. L’application utilise un stockage local IndexedDB.

**Adresse d’installation** · [Bya Service Mobile](https://ousseynou-faye.github.io/bya-service-mobile/)

## Installer sur un téléphone

1. Ouvre l’adresse avec Internet et attends le message **Application prête hors connexion**.
2. Sur iPhone, utilise Safari → **Partager** → **Sur l’écran d’accueil**. Active **Ouvrir comme app web** si Safari affiche cette option. Sur Samsung, utilise Chrome → **⋮** → **Ajouter à l’écran d’accueil** → **Installer**.
3. Ouvre l’icône Bya Service une première fois avec Internet. Attends à nouveau **Application prête hors connexion**, puis commence à enregistrer tes données depuis cette icône.

## Données et sauvegardes

- Chaque nouvelle installation démarre avec une boutique vide. Les bases du PC et des deux téléphones sont indépendantes et leur stock évolue selon les saisies de chaque appareil.
- Dans **Paramètres**, utilise **Télécharger la sauvegarde** pour conserver une copie `.json` ailleurs. Elle contient les données de la boutique. Le navigateur et le système peuvent supprimer le stockage si tu effaces les données du site ou désinstalles l’application.
- **Restaurer une copie** charge une sauvegarde mobile et remplace les données de l’appareil. La copie précédente reste accessible via **Copie avant restauration**.

## Dossiers

| Emplacement | Contenu |
| --- | --- |
| `app/` | Site installable et fichiers nécessaires à son ouverture hors connexion |
| `app/ui/` | Interface de caisse, catalogue, stock, contacts et finances |
| `app/src/` | Règles métier, stockage local et exports |
| `app/assets/` | Icônes et illustration de l’accueil |
| `docs/` | Publication, vérifications et [système de design](docs/DESIGN.md) |
| `tests/` | Vérifications locales automatisées |

## Fonctions

- **Vendre** : prix de détail ou de gros, paiement avec deux moyens, caisse tactile par catégorie, panier conservé en cas d’interruption, monnaie à rendre, acompte ou crédit, nouveau client sans quitter la vente.
- **Ticket** : impression ou envoi sur WhatsApp, retour d’une partie des articles, échange réglé à la différence.
- **Accueil** : ventes du jour, objectif du mois, actions à faire, meilleures ventes.
- **Packs** : un pack retire ses produits du stock et indique combien il en reste de réalisables.
- **Péremption** : dates par lot, alerte 60 jours avant, sortie de la date la plus proche en premier.
- **Achats et fournisseurs** : achat payé en partie ou à crédit, dettes à régler, correction ou annulation d’un achat.
- **Code d’accès** : code de 4 à 6 chiffres et code de secours. Il masque la boutique, il ne chiffre pas les données de l’appareil.
- **Produits et stock** : fiches illustrées ou avec photo, marge, inventaire, autonomie estimée en jours, liste d’achat.
- **Clients** : cumul des achats, clients fidèles ou à relancer, rappel de paiement et offres sur WhatsApp, catalogue à partager.
- **Finances** : bilan comparé à la période précédente, rentabilité par produit, jours les plus forts, export CSV et bilan imprimable.
- **Sauvegarde** : rappel après 7 jours, partage direct vers WhatsApp, Drive ou l’e-mail sur téléphone.
- **Mises à jour** : à partir de la 3.0, un bouton propose d’activer la nouvelle version.

![Caisse](docs/captures/vendre-ordinateur.png)

Le design est décrit dans [docs/DESIGN.md](docs/DESIGN.md).

## Développement

Depuis le dossier du dépôt, lance `node --test` avec Node.js récent. Pour tester la version web en local, lance `python -m http.server 8780 --directory app` puis ouvre [l’adresse locale](http://127.0.0.1:8780/).

Le dépôt distribue les fichiers statiques de l’application. Les données saisies et les sauvegardes sont gérées par l’appareil.
