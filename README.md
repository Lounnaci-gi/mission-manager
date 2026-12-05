# Mission Manager

Application de gestion des employés, secteurs et missions. Toutes les données de l’application sont stockées dans Cloudflare D1.

## Démarrage

Prérequis: Node.js.

1. Installer les dépendances avec `npm install`.
2. Créer `.env.local` à partir de [.env.example](.env.example) et renseigner les identifiants Cloudflare.
3. Démarrer avec `npm run dev`, puis ouvrir `http://127.0.0.1:3001`.

Les variables `CLOUDFLARE_ACCOUNT_ID` et `CLOUDFLARE_API_TOKEN` sont obligatoires. Le serveur utilise `missionpro` par défaut; `D1_DATABASE_NAME` permet de choisir une autre base, et `D1_DATABASE_ID` permet d’éviter la recherche par nom. Il n’y a pas de repli local: le serveur s’arrête si D1 n’est pas accessible.

## Import ponctuel

`npm run migrate:cloudflare` affiche un aperçu de l’import depuis le fichier local `data.db`. Pour importer, exécuter `npm run migrate:cloudflare -- --apply`. La base locale n’est pas modifiée. Ne pas utiliser `--resume` sans vérifier les données déjà présentes dans D1.

`npm run schema:missionpro` vérifie le schéma D1; l’option `-- --apply` applique la promotion si les anciennes tables incompatibles sont vides et que les sauvegardes attendues sont présentes.

## Sécurité du dépôt

Les secrets locaux sont dans `.env.local`, ignoré par Git. `data.db` est également ignoré et ne doit pas être ajouté au dépôt. S’il a déjà été poussé dans un dépôt public, son retrait du prochain commit ne purge pas son historique: rendre le dépôt privé ou réécrire l’historique, puis renouveler les mots de passe concernés.