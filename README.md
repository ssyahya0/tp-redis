# TP Redis

Yahya SASSI – GLSID 2, groupe B

Démarrer Docker, puis lancer ces commandes avec Node.js 20.19 ou plus récent.

```sh
docker compose up -d
npm install
npm start
```

Ouvrir http://localhost:3000/seed/products pour ajouter les produits manquants.

Ouvrir http://localhost:3000/products?limit=5&skip=0 puis actualiser.

MISS indique une lecture dans MongoDB. HIT indique une lecture dans Redis. Le cache dure 60 secondes. La durée est en millisecondes.

Avec skip=5, on passe aux cinq produits suivants.
