# Mettre l'application en ligne

Durée : environ 15 minutes. Deux services gratuits pour commencer : **Neon** (la base de données) et **Vercel** (l'hébergement).
L'application sera hébergée à Francfort (région `fra1`, voir `vercel.json`), proche de vos utilisateurs et de la base.

## 1. Créer la base de données sur Neon

1. Allez sur https://neon.tech et créez un compte (le bouton « Sign up with GitHub » est le plus simple).
2. Créez un projet :
   - **Name** : `marketkap`
   - **Postgres version** : la version proposée par défaut
   - **Region** : **AWS Europe Central 1 (Frankfurt)**, important pour la rapidité
3. Sur le tableau de bord du projet, cliquez sur **Connect**.
4. Cochez **Connection pooling** (l'adresse contient alors `-pooler`), puis copiez l'adresse qui commence par `postgresql://`.
   Gardez-la de côté : c'est votre `DATABASE_URL`. Ne la publiez nulle part, elle contient le mot de passe de la base.

## 2. Déployer sur Vercel

1. Allez sur https://vercel.com et connectez-vous avec **Continue with GitHub**.
2. Cliquez sur **Add New… → Project**, puis sur **Import** à côté du dépôt `MarketKap`.
   S'il n'apparaît pas, cliquez sur **Adjust GitHub App Permissions** et autorisez l'accès au dépôt.
3. Laissez les réglages détectés (Framework : Next.js). Ouvrez **Environment Variables** et ajoutez :

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | l'adresse copiée sur Neon |
   | `BASE_CURRENCY` | `EUR` |
   | `EODHD_API_KEY` | votre clé EODHD, recommandée pour les actions européennes (à ajouter plus tard si vous n'en avez pas encore) |
| `FMP_API_KEY` | facultatif : clé Financial Modeling Prep, utilisée seulement si `EODHD_API_KEY` est vide |

4. Cliquez sur **Deploy**. Au bout de 1 à 2 minutes, Vercel affiche l'adresse du site (`…vercel.app`).
   Les tables sont créées automatiquement pendant le déploiement (ligne « Migrations appliquées. » dans les logs).

## 3. Vérifier

1. Ouvrez l'adresse du site, créez un compte, ajoutez une transaction.
2. Tant qu'aucune clé (`EODHD_API_KEY` ou `FMP_API_KEY`) n'est renseignée, un bandeau rose indique le mode démonstration (données fictives).

## Ajouter la clé de données réelles plus tard

1. Abonnez-vous sur https://site.financialmodelingprep.com et copiez votre clé API.
2. Dans Vercel : **Settings → Environment Variables**, ajoutez `EODHD_API_KEY` (ou `FMP_API_KEY`).
3. Onglet **Deployments** : sur le dernier déploiement, menu **⋯ → Redeploy**. Le bandeau disparaît.

Les portefeuilles créés en mode démonstration contiennent des actions fictives (NOVA, QBT…) : supprimez-les après le passage aux données réelles.

## Nom de domaine (facultatif)

Dans Vercel : **Settings → Domains**, ajoutez votre domaine (ex. `marketkap.fr`) et suivez les instructions DNS affichées.

## Mises à jour

Chaque envoi (`git push`) sur la branche `main` redéploie automatiquement le site. Les nouvelles migrations de base de données s'appliquent pendant le déploiement.

## En cas de problème

| Message dans les logs Vercel | Solution |
| --- | --- |
| `DATABASE_URL manquante` | La variable n'est pas définie : étape 2.3, puis **Redeploy**. |
| `Échec des migrations` | Adresse Neon incorrecte : recopiez-la (étape 1.4) dans les variables Vercel, puis **Redeploy**. |
| `EODHD … HTTP 401` / `403` ou `FMP … HTTP 401` / `403` | Clé invalide ou abonnement insuffisant pour cette donnée (les fondamentaux EODHD demandent le plan Fundamentals ou All-in-One). |
