# Prono à deux

Appli web de Tani et Julien pour suivre leurs grilles **Loto Foot 8** (dominante Ligue 2) : pronos perso cachés jusqu'à la validation des deux, grille commune, Loto Flash, résultats, dépenses et gains.

- Page : `index.html` (HTML, CSS et JavaScript simples, sans compilation), hébergée sur GitHub Pages.
- Données : Firebase (connexion Google, Firestore), réservées à deux comptes.
- Réglages de la saison (clubs de Ligue 2, prix) : `config.js`.

Ce dépôt est public : il ne contient ni adresse e-mail ni clé secrète. La configuration web de Firebase n'est pas secrète ; ce sont les règles Firestore qui protègent les données.

Test : `node tests/smoke.js` (Playwright).
