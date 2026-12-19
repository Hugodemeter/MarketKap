# MarketKap

Application **Boussole** : une web app pour aider des investisseurs particuliers à suivre leurs portefeuilles et à analyser les actions.

- **Portefeuilles** : plusieurs portefeuilles par compte, saisie des achats et ventes (quantité, prix, frais, date). Positions, PRU, plus-values latentes et réalisées, dividendes estimés, répartition par secteur et par ligne, évolution de la valeur sur un an.
- **Analyse d'une action** : graphique (ligne ou bougies, MM50, MM200, volume, RSI), 10 ans de fondamentaux en histogrammes, ratios (valorisation, rentabilité, croissance, bilan), calculateur DCF et fiche entreprise.
- **Comptes** : inscription et connexion par e-mail et mot de passe (bcrypt), session par cookie httpOnly.

## Stack

Next.js 16 (App Router, server actions) · TypeScript · Drizzle ORM sur PostgreSQL · lightweight-charts · zod.

## Démarrer en local

**Le plus simple** : installez [Node.js](https://nodejs.org) (version LTS), puis double-cliquez sur `Lancer-Windows.bat` (Windows) ou `Lancer-Mac.command` (Mac). L'application s'ouvre dans le navigateur.

En ligne de commande :

```bash
npm install
npm run dev
```

Ouvrir http://localhost:3000. Sans configuration :
- la base est un PostgreSQL embarqué (PGlite) stocké dans `.data/` ; les migrations s'appliquent toutes seules ;
- les données de marché sont **fictives** (8 entreprises de démonstration).

## Configuration (`.env.local`, voir `.env.example`)

| Variable | Rôle |
| --- | --- |
| `EODHD_API_KEY` | Clé [EODHD](https://eodhd.com), recommandée pour l'Europe (symboles `MC.PA`, `SAP.XETRA`, `ASML.AS`…). Prioritaire sur FMP. |
| `FMP_API_KEY` | Clé [Financial Modeling Prep](https://site.financialmodelingprep.com). Active les vraies cotations, l'historique et les états financiers. |
| `DATABASE_URL` | URL PostgreSQL de production (Neon, Supabase…). Vide = PGlite local. |
| `ADVISOR_EMAILS` | E-mails des conseillers, séparés par des virgules : ils publient et clôturent les calls. |
| `BASE_CURRENCY` | Devise de référence des portefeuilles (défaut `EUR`). |

## Mise en ligne

Voir [DEPLOIEMENT.md](DEPLOIEMENT.md) : Neon (PostgreSQL) et Vercel, environ 15 minutes. Les migrations s'appliquent au build (`scripts/migrate.mjs`).

## Organisation du code

```
src/
  app/                  pages (accueil, connexion, inscription, portefeuilles, actions) et routes API
  components/           graphiques, formulaires, onglets d'analyse
  db/                   schéma Drizzle et connexion (Postgres ou PGlite)
  lib/market/           fournisseurs de données : eodhd.ts et fmp.ts (réels), demo.ts (fictif), même interface
  lib/analysis.ts       séries fondamentales, ratios, indicateurs techniques, DCF
  lib/portfolio.ts      calcul des positions à partir des transactions
  lib/actions.ts        server actions (comptes, portefeuilles, transactions)
drizzle/                migrations SQL (régénérer avec `npm run db:generate` après un changement de schéma)
```

Pour changer de fournisseur de données, il suffit d'écrire un nouvel objet qui respecte `MarketProvider` (`src/lib/market/types.ts`).

## Limites connues

- Conversion des devises au taux du jour, y compris pour l'historique.
- Dividendes estimés à partir du dernier exercice, pas des versements réels.
- Pas de limitation du nombre de tentatives de connexion (à ajouter avant une large ouverture, par exemple avec Upstash Ratelimit).
- Pas encore de réinitialisation de mot de passe par e-mail ni d'import de relevés de courtier.
- Les graphiques affichent le logo TradingView, comme le demande la licence de lightweight-charts.
