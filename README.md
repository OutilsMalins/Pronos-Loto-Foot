# Loto Foot (anciennement « Prono à deux »)

Appli web de Tani et Julien pour leurs grilles **Loto Foot** (7, 8, 12 et 15) : grilles à venir récupérées sur le site FDJ, pronos perso cachés jusqu'à la validation des deux, grille commune, Loto Flash, résultats, dépenses et gains.

- Page : `index.html` (HTML, CSS et JavaScript simples, sans compilation), hébergée sur GitHub Pages.
- Données : Firebase (connexion Google, Firestore), réservées à deux comptes.
- Réglages (clubs de Ligue 2, prix, formules) : `config.js`.
- Robot `robot/recup.js`, lancé par GitHub Actions (`.github/workflows/grilles.yml`) : grilles, résultats et rapports.

Ce dépôt est public : il ne contient ni adresse e-mail ni clé secrète. La configuration web de Firebase n'est pas secrète ; ce sont les règles Firestore qui protègent les données. La clé du robot est dans un secret GitHub.

Tests : `node tests/smoke.js` (Playwright) ; `cd tests && npm install && npm run test:rules && npm run test:web && npm run test:robot` (émulateur Firebase, après `cd robot && npm install`) ; `npm run test:scan` (lecture d'un faux ticket).
