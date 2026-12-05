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

  // Connexion Firebase (étape 2). Tant que c'est null, l'appli tourne en « aperçu » :
  // données en mémoire seulement, rien n'est enregistré ni partagé.
  FIREBASE: null
};
