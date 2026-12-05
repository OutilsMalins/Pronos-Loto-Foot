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

  // Prix d'une combinaison simple (règlement FDJ « Loto Sports », art. 7 : 1 € pour toutes les formules).
  PRIX_DEFAUT: 1,

  // Les formules de Loto Foot.
  // n : nombre de matchs ; rangs : nombres de bons payés (page des résultats FDJ) ;
  // maxDoubles : nombre de triples -> doubles maximum autorisés (règlement FDJ, art. 7.1 à 7.4 ; au-delà le terminal refuse) ;
  // annuleSi : nombre de matchs annulés à partir duquel l'événement entier est annulé (art. 6.1 et 6.3).
  FORMULES: {
    lf7:  { nom: 'Loto Foot 7',  n: 7,  rangs: [7, 6],          maxDoubles: { 0: 4, 1: 3, 2: 1, 3: 0 },                   annuleSi: 3 },
    lf8:  { nom: 'Loto Foot 8',  n: 8,  rangs: [8, 7],          maxDoubles: { 0: 5, 1: 3, 2: 2, 3: 0 },                   annuleSi: 3 },
    lf12: { nom: 'Loto Foot 12', n: 12, rangs: [12, 11, 10, 9], maxDoubles: { 0: 8, 1: 6, 2: 5, 3: 3, 4: 2, 5: 0 },       annuleSi: 5 },
    lf15: { nom: 'Loto Foot 15', n: 15, rangs: [15, 14, 13, 12], maxDoubles: { 0: 9, 1: 8, 2: 6, 3: 4, 4: 3, 5: 1, 6: 0 }, annuleSi: 7 }
  },

  // Robot GitHub (robot/recup.js) : remplir aussi les résultats et les rapports officiels,
  // seulement dans les cases encore vides (jamais une valeur saisie à la main). Mettre false pour qu'il n'y touche pas.
  ROBOT_RESULTATS: true,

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
