<div align="center">

# Présence

**La présence aux cours par QR Code, pour les universités.**

Le prof ou le chef de promotion scanne la carte de chaque étudiant avec son téléphone.<br>
À la clôture, la liste des présents et des absents est prête, avec l'historique et les fichiers Excel.

![Next.js 16](https://img.shields.io/badge/Next.js-16-111614)
![React 19](https://img.shields.io/badge/React-19-111614)
![TypeScript](https://img.shields.io/badge/TypeScript-5-111614)
![SQLite](https://img.shields.io/badge/SQLite-Drizzle-0b8457)

<img src="docs/captures/connexion.png" alt="Page de connexion sur ordinateur" width="820">

</div>

## Sommaire

- [Aperçu](#aperçu)
- [Ce que fait l'application](#ce-que-fait-lapplication)
- [Installation](#installation)
- [Essayer avec un téléphone](#essayer-avec-un-téléphone)
- [Règles de présence](#règles-de-présence)
- [Sans Internet](#sans-internet)
- [Commandes](#commandes)
- [Données et mise en ligne](#données-et-mise-en-ligne)
- [Organisation du code](#organisation-du-code)

## Aperçu

Tous les noms visibles sur les captures sont des données d'exemple.

### Le prof et le CP, sur téléphone

| Accueil | Scan | Vérification |
| :---: | :---: | :---: |
| <img src="docs/captures/accueil.png" alt="Accueil du prof avec la séance en cours" width="240"> | <img src="docs/captures/scanner.png" alt="Scanner de QR Code" width="240"> | <img src="docs/captures/confirmation.png" alt="Confirmation de la présence d'un étudiant" width="240"> |

| Séance clôturée | Historique |
| :---: | :---: |
| <img src="docs/captures/seance.png" alt="Présents et absents d'une séance clôturée" width="240"> | <img src="docs/captures/seances.png" alt="Historique des séances" width="240"> |

### L'administration, sur ordinateur

**Tableau de bord**

<img src="docs/captures/tableau-de-bord.png" alt="Tableau de bord de l'administration" width="820">

**Rapports, avec un fichier Excel par cours**

<img src="docs/captures/rapports.png" alt="Rapports par cours" width="820">

**Fiche d'un étudiant et son QR Code**

<img src="docs/captures/etudiant.png" alt="Fiche d'un étudiant avec son QR Code" width="820">

## Ce que fait l'application

| Qui | Ce qu'il peut faire |
| --- | --- |
| **Admin** | Crée les comptes des profs et des CP, gère les promotions, les cours et les étudiants, importe une liste Excel, ajoute les photos, imprime les QR Codes, consulte les séances et les rapports |
| **Prof** | Ouvre une séance, scanne, clôture, corrige une séance clôturée, consulte l'historique et télécharge les fichiers Excel de ses cours |
| **CP** (chef de promotion) | Prend la présence quand le prof ne le fait pas, consulte l'historique et télécharge les fichiers Excel de sa promotion |

Les étudiants n'ont pas de compte : ils montrent seulement leur QR Code.

## Installation

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

```bash
git clone https://github.com/Credok12/presence.git
cd presence
npm install
npm run dev
```

Ouvrez http://localhost:3000. Au premier lancement, l'application demande de créer le compte de l'administrateur.

### Essayer avec des données d'exemple

Sur une base vide :

```bash
npm run demo
```

| Compte | Identifiant | Mot de passe |
| --- | --- | --- |
| Admin | `0810000001` | `presence-demo` |
| Prof | `0810000002` | `presence-demo` |
| CP | `0810000006` | `presence-demo` |

Le compte admin d'exemple est créé seulement si aucun compte n'existe. Ces mots de passe sont publics : n'utilisez pas ces données pour une vraie université.

## Essayer avec un téléphone

```bash
npm run telephone
```

Le téléphone et l'ordinateur doivent être sur le même Wi-Fi. Scannez le code affiché, puis acceptez l'avertissement du navigateur : le certificat est créé sur votre ordinateur.

La caméra marche, et les présences sont gardées si Internet se coupe pendant la séance. Rouvrir l'application fermée sans Internet demande en plus un vrai certificat, donc un hébergement avec un nom de domaine.

## Règles de présence

- Une promotion a un seul CP. Un cours a un seul prof.
- Le prof voit ses cours, le CP voit ceux de sa promotion.
- Le QR Code contient un code au hasard, sans nom ni matricule.
- Une séance par cours et par jour. Le prof ou le CP l'ouvre, scanne et la clôture.
- À la clôture, ceux qui ne sont pas enregistrés sont absents. Il n'y a pas de retard.
- Après la clôture, plus de scan. Seul le prof corrige, même une ancienne séance.
- Une séance oubliée se ferme à minuit. Si personne n'est enregistré, elle est retirée.

### Fichiers Excel et taux

- Un fichier par cours, jamais mélangé : une ligne par étudiant, une colonne par séance clôturée (P ou A), puis les présences, les absences et le taux. Les totaux sont des formules. On peut aussi exporter une seule séance.
- Les taux ne comptent que les séances clôturées. Un étudiant arrivé en cours d'année n'est pas compté absent avant son arrivée.

## Sans Internet

Chaque scan est d'abord écrit sur le téléphone, puis envoyé dès que la connexion revient. Le serveur revérifie tout : droits, promotion, heure, clôture. Un envoi répété ne crée pas de doublon, et un scan refusé est expliqué à l'écran.

Le téléphone garde les noms des 7 derniers jours et le résumé de toutes les séances. Une séance plus ancienne et les fichiers Excel demandent Internet. L'ouverture sans Internet marche seulement avec la version finale, pas avec `npm run dev`.

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Lance l'application pour le développement |
| `npm run telephone` | Lance l'application en HTTPS sur le Wi-Fi |
| `npm run demo` | Ajoute des données d'exemple dans une base vide |
| `npm run build` puis `npm start` | Version finale |
| `npm test` | Tests |
| `npm run lint`, `npm run typecheck` | Vérification du code |
| `npm run db:generate` | Crée une migration après un changement de `src/db/schema.ts` |

## Données et mise en ligne

- Tout est dans un seul fichier, `data/presence.db`. Pour le mettre ailleurs, utilisez la variable `PRESENCE_DB`.
- Ce fichier n'est pas dans Git : **sauvegardez-le**.
- Les migrations s'appliquent toutes seules au démarrage.
- La version finale (`npm start`) demande HTTPS, sauf sur `localhost`.
- L'hébergement doit garder les fichiers sur le disque d'un démarrage à l'autre, à cause de SQLite.
- L'heure de l'université est réglée sur UTC+2. Elle se change dans `src/lib/time.ts`.

## Organisation du code

```text
src/
├── app/            Pages : connexion, admin, espace prof et CP, envoi des présences, export
├── actions/        Actions du serveur (comptes, étudiants, promotions…)
├── components/     Éléments d'interface
│   └── attendance/ Scanner, séance et historique sur téléphone
├── db/             Schéma et connexion à la base
└── lib/            Règles, sessions, import et export Excel, heure
    └── attendance/ Enregistrement sur le téléphone et envoi au serveur
drizzle/            Migrations de la base
scripts/            Données d'exemple, essai sur téléphone
tests/              Tests
```

Construit avec [Next.js](https://nextjs.org), [Drizzle ORM](https://orm.drizzle.team), [better-sqlite3](https://github.com/WiseLibs/better-sqlite3), [ExcelJS](https://github.com/exceljs/exceljs), [qrcode](https://github.com/soldair/node-qrcode) et [jsQR](https://github.com/cozmo/jsQR).
