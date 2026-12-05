/* Réglages faciles à modifier d'une saison à l'autre.
   Ce fichier est public (dépôt GitHub public) : n'y mettre ni adresse e-mail, ni clé secrète. */
window.PRONO_CONFIG = {
  // Saison en cours
  SAISON: '2026-2027',

  // Clubs de Ligue 2 (classement footmercato au 05/12/2026).
  // Sert à repérer les grilles « à dominante Ligue 2 » et à proposer les noms dans le formulaire.
  // Chaque club : nom affiché + autres façons de l'écrire (pour reconnaître les noms des sites de grilles).
  CLUBS_LIGUE2: [
    { nom: 'Saint-Étienne', alias: ['ASSE', 'St Etienne', 'Saint-Etienne', 'AS Saint-Étienne'] },
    { nom: 'Nancy', alias: ['AS Nancy', 'ASNL', 'Nancy-Lorraine'] },
    { nom: 'Montpellier', alias: ['MHSC', 'Montpellier HSC'] },
    { nom: 'Metz', alias: ['FC Metz'] },
    { nom: 'Reims', alias: ['Stade de Reims'] },
    { nom: 'Pau', alias: ['Pau FC'] },
    { nom: 'Annecy', alias: ['FC Annecy'] },
    { nom: 'Red Star', alias: ['Red Star FC'] },
    { nom: 'Dijon', alias: ['DFCO', 'Dijon FCO'] },
    { nom: 'Dunkerque', alias: ['USL Dunkerque'] },
    { nom: 'Guingamp', alias: ['EAG', 'En Avant Guingamp'] },
    { nom: 'Boulogne', alias: ['US Boulogne', 'USBCO'] },
    { nom: 'Nantes', alias: ['FC Nantes', 'FCN'] },
    { nom: 'Rodez', alias: ['Rodez AF', 'RAF'] },
    { nom: 'Laval', alias: ['Stade Lavallois'] },
    { nom: 'Sochaux', alias: ['FC Sochaux', 'FCSM'] },
    { nom: 'Clermont', alias: ['Clermont Foot'] },
    { nom: 'Grenoble', alias: ['GF38', 'Grenoble Foot'] }
  ],

  // Prix d'une combinaison simple au Loto Foot 8 (règlement FDJ « Loto Sports », art. 7.2 : 1 €).
  PRIX_DEFAUT: 1,

  // Grilles multiples autorisées au Loto Foot 8 (règlement FDJ, art. 5.2.7 et 7.2) :
  // nombre de triples -> nombre maximum de doubles. Au-delà, le terminal refuse la grille.
  // 2 doubles + 2 triples = 36 € (le maximum pour une grille).
  LF8_MAX_DOUBLES: { 0: 5, 1: 3, 2: 2, 3: 0 },

  // Connexion Firebase (projet « Loto Foot »). Ce n'est pas un secret : ce sont les règles Firestore
  // qui protègent les données. Mettre null pour revenir à l'« aperçu » (données en mémoire seulement).
  // Ajouter « ?apercu » à l'adresse de la page donne aussi l'aperçu, sans toucher aux vraies données.
  FIREBASE: {
    apiKey: 'AIzaSyCETu69iehy1EUyOg0p-yp8WgBrZt5n074',
    authDomain: 'loto-foot-171b8.firebaseapp.com',
    projectId: 'loto-foot-171b8',
    storageBucket: 'loto-foot-171b8.firebasestorage.app',
    messagingSenderId: '922070922171',
    appId: '1:922070922171:web:144a8d8ed0d4766fc04a9e'
  }
};
