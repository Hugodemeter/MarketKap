#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js n'est pas installé. Installez la version LTS depuis https://nodejs.org puis relancez ce fichier."
  open https://nodejs.org
  read -r -p "Appuyez sur Entrée pour fermer."
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "Première utilisation : installation en cours, 1 à 2 minutes..."
  npm install || { read -r -p "Erreur. Appuyez sur Entrée pour fermer."; exit 1; }
fi
echo
echo "L'application s'ouvre dans votre navigateur : http://localhost:3000"
echo "Pour l'arrêter, fermez cette fenêtre."
(sleep 8; open http://localhost:3000) &
npm run dev
