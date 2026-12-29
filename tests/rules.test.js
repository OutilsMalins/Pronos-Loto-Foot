/* Règles Firestore (../firestore.rules) dans l'émulateur.
   Usage : cd tests && npm install && npm run test:rules
   Point essentiel : la grille perso de l'un reste illisible pour l'autre tant que les deux n'ont pas validé. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');

const TANI = 'tani@exemple.invalid', JULIEN = 'julien@exemple.invalid';
let n = 0, ko = 0;
async function cas(nom, promesse, doitReussir) {
  n++;
  try { await (doitReussir ? assertSucceeds(promesse) : assertFails(promesse)); console.log('ok    ' + nom); }
  catch (e) { ko++; console.log('ÉCHEC ' + nom + ' — ' + (e && e.message || e)); }
}
const oui = (nom, p) => cas(nom, p, true), non = (nom, p) => cas(nom, p, false);

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-prono',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 }
  });
  await env.clearFirestore();
  const t = env.authenticatedContext('uidT', { email: TANI, email_verified: true }).firestore();
  const j = env.authenticatedContext('uidJ', { email: JULIEN, email_verified: true }).firestore();
  const intrus = env.authenticatedContext('uidX', { email: 'quelquun@exemple.invalid', email_verified: true }).firestore();
  const nonVerifie = env.authenticatedContext('uidT2', { email: TANI, email_verified: false }).firestore();
  const anonyme = env.unauthenticatedContext().firestore();
  const G = 'lf8-2026-12-08';
  const c8 = v => Array(8).fill(v);

  console.log('— Accès réservé aux deux comptes');
  await non('anonyme : lire les grilles', anonyme.collection('grilles').get());
  await non('autre compte Google : lire les grilles', intrus.collection('grilles').get());
  await non('adresse non vérifiée : lire les grilles', nonVerifie.collection('grilles').get());
  await oui('Tani : lire les grilles', t.collection('grilles').get());

  console.log('— Qui es-tu ? (le nom est lié à l’adresse)');
  await oui('l’adresse de Tani lit qui/TANI', t.doc('qui/TANI').get());
  await non('… mais pas qui/JULIEN', t.doc('qui/JULIEN').get());
  await oui('l’adresse de Julien lit qui/JULIEN', j.doc('qui/JULIEN').get());
  await non('… mais pas qui/TANI', j.doc('qui/TANI').get());
  await non('autre compte : ni qui/TANI', intrus.doc('qui/TANI').get());
  await non('… ni qui/JULIEN', intrus.doc('qui/JULIEN').get());
  await non('Julien ne peut pas prendre « TANI » (même libre)', j.doc('joueurs/TANI').set({ uid: 'uidJ' }));
  await non('Julien ne peut pas enregistrer « TANI » comme son nom', j.doc('users/uidJ').set({ nom: 'TANI' }));
  await oui('Tani prend « TANI »', t.doc('joueurs/TANI').set({ uid: 'uidT' }));
  await oui('Tani enregistre son nom', t.doc('users/uidT').set({ nom: 'TANI' }));
  await non('Tani ne peut pas prendre « JULIEN » (même libre)', t.doc('joueurs/JULIEN').set({ uid: 'uidT' }));
  await non('Tani ne peut pas changer son nom en « JULIEN »', t.doc('users/uidT').set({ nom: 'JULIEN' }));
  await non('Julien ne peut pas prendre « JULIEN » au nom de Tani', j.doc('joueurs/JULIEN').set({ uid: 'uidT' }));
  await oui('Julien prend « JULIEN »', j.doc('joueurs/JULIEN').set({ uid: 'uidJ' }));
  await oui('Julien enregistre son nom', j.doc('users/uidJ').set({ nom: 'JULIEN' }));
  await non('Julien ne lit pas users/ de Tani', j.doc('users/uidT').get());
  await non('Julien ne peut pas libérer « TANI »', j.doc('joueurs/TANI').delete());
  await non('Tani ne peut pas libérer « TANI » (plus de « Changer de joueur »)', t.doc('joueurs/TANI').delete());
  await non('Tani ne peut pas effacer son nom', t.doc('users/uidT').delete());

  console.log('— Grilles');
  await oui('Tani crée une grille', t.doc('grilles/' + G).set({ numero: '', date: '2026-12-08', matchs: [], res: c8('') }));
  await non('Tani ne peut pas écrire les pronos de Julien', t.doc('pronos/' + G + '_JULIEN').set({ g: G, j: 'JULIEN', c: c8('1') }));
  await non('identifiant de grille invalide refusé', t.doc('grilles/autre-chose').set({ numero: '' }));
  await oui('Tani crée une grille Loto Foot 15 à la main', t.doc('grilles/lf15-2026-12-09').set({ formule: 'lf15', numero: '', date: '2026-12-09', matchs: [], res: Array(15).fill('') }));
  await non('formule inconnue (lf9) refusée', t.doc('grilles/lf9-2026-12-09').set({ numero: '' }));
  await non('identifiant de grille FDJ réservé au robot', t.doc('grilles/lf8-2026-12-12-172').set({ numero: '172' }));
  await oui('Julien choisit une grille (choisie: true)', j.doc('grilles/lf15-2026-12-09').set({ choisie: true }, { merge: true }));
  await oui('Tani lit le compte rendu du robot', t.doc('meta/robot').get());
  await non('Tani ne peut pas écrire le compte rendu du robot', t.doc('meta/robot').set({ ok: true }));
  await non('autre compte : compte rendu illisible', intrus.doc('meta/robot').get());
  await oui('Tani enregistre la limite de la saison', t.doc('reglages/commun').set({ limite: 300 }));
  await oui('Julien la lit et la modifie', j.doc('reglages/commun').set({ limite: 0 }, { merge: true }));
  await non('limite négative refusée', t.doc('reglages/commun').set({ limite: -5 }));
  await non('limite en texte refusée', t.doc('reglages/commun').set({ limite: '300' }));
  await non('autre champ refusé', t.doc('reglages/commun').set({ limite: 10, x: 1 }));
  await non('autre document de réglages refusé', t.doc('reglages/autre').set({ limite: 10 }));
  await non('autre compte : réglages illisibles', intrus.doc('reglages/commun').get());
  await non('autre compte : réglages non modifiables', intrus.doc('reglages/commun').set({ limite: 1 }));
  await oui('grille perso de 15 matchs (Loto Foot 15)', t.doc('pronos/lf15-2026-12-09_TANI').set({ g: 'lf15-2026-12-09', j: 'TANI', c: Array(15).fill('1') }));
  await oui('grilles jouées ensemble (29/12/2026) : Tani ajoute des grilles et le payeur', t.doc('grilles/' + G).set({ ensemble: [{ c: c8('1'), mode: 'commun', pr: 0.01 }], payeur: 'PARTAGE' }, { merge: true }));
  await oui('Julien les lit', j.doc('grilles/' + G).get());
  await oui('Julien saisit un résultat', j.doc('grilles/' + G).set({ res: ['1', '', '', '', '', '', '', ''] }, { merge: true }));

  console.log('— Grilles perso cachées');
  await oui('Tani écrit sa grille', t.doc('pronos/' + G + '_TANI').set({ g: G, j: 'TANI', c: c8('1') }));
  await non('Julien ne peut pas écrire la grille de Tani', j.doc('pronos/' + G + '_TANI').set({ g: G, j: 'TANI', c: c8('2') }));
  await non('grille mal formée (9 matchs) refusée', t.doc('pronos/' + G + '_TANI').set({ g: G, j: 'TANI', c: Array(9).fill('1') }));
  await oui('Tani relit sa grille', t.doc('pronos/' + G + '_TANI').get());
  await non('Julien NE LIT PAS la grille de Tani', j.doc('pronos/' + G + '_TANI').get());
  await oui('Julien lit sa propre grille (pas encore créée)', j.doc('pronos/' + G + '_JULIEN').get());
  await non('grille commune avant validation : refusée', t.doc('pronos/' + G + '_COMMUNE').set({ g: G, j: 'COMMUNE', c: c8('1') }));
  await non('Julien ne peut pas valider à la place de Tani', j.doc('valid/' + G + '_TANI').set({ at: 1 }));
  await oui('Tani valide', t.doc('valid/' + G + '_TANI').set({ at: 1 }));
  await non('Tani ne peut plus modifier sa grille validée', t.doc('pronos/' + G + '_TANI').set({ g: G, j: 'TANI', c: c8('N') }));
  await non('Julien ne lit toujours pas la grille de Tani', j.doc('pronos/' + G + '_TANI').get());
  await oui('Tani annule sa validation (Julien n’a pas validé)', t.doc('valid/' + G + '_TANI').delete());
  await oui('Tani modifie de nouveau sa grille', t.doc('pronos/' + G + '_TANI').set({ g: G, j: 'TANI', c: c8('1') }));
  await oui('Tani revalide', t.doc('valid/' + G + '_TANI').set({ at: 2 }));
  await non('Julien ne peut pas valider sans grille', j.doc('valid/' + G + '_JULIEN').set({ at: 3 }));
  await oui('Julien écrit sa grille', j.doc('pronos/' + G + '_JULIEN').set({ g: G, j: 'JULIEN', c: c8('2') }));
  await non('Tani NE LIT PAS la grille de Julien', t.doc('pronos/' + G + '_JULIEN').get());
  await oui('Julien valide', j.doc('valid/' + G + '_JULIEN').set({ at: 3 }));
  await oui('dévoilement : Julien lit la grille de Tani', j.doc('pronos/' + G + '_TANI').get());
  await oui('dévoilement : Tani lit la grille de Julien', t.doc('pronos/' + G + '_JULIEN').get());
  await oui('Tani annule sa validation même après le dévoilement (31/12/2026)', t.doc('valid/' + G + '_TANI').delete());
  await non('… alors Julien ne lit plus la grille de Tani', j.doc('pronos/' + G + '_TANI').get());
  await oui('… et Tani peut la modifier', t.doc('pronos/' + G + '_TANI').set({ g: G, j: 'TANI', c: c8('1') }));
  await non('… mais pas annuler la validation de Julien', t.doc('valid/' + G + '_JULIEN').delete());
  await oui('Tani revalide : de nouveau dévoilé', t.doc('valid/' + G + '_TANI').set({ at: 4 }));
  await oui('Julien relit la grille de Tani', j.doc('pronos/' + G + '_TANI').get());
  await oui('grille commune : Julien l’écrit', j.doc('pronos/' + G + '_COMMUNE').set({ g: G, j: 'COMMUNE', c: c8('1') }));
  await oui('grille commune : Tani la lit', t.doc('pronos/' + G + '_COMMUNE').get());

  console.log('— Loto Flash');
  await oui('Tani écrit ses flash', t.doc('flash/' + G + '_TANI').set({ g: G, j: 'TANI', prix: 1, lignes: [{ c: c8('1') }] }));
  await non('Julien ne modifie pas les flash de Tani', j.doc('flash/' + G + '_TANI').set({ g: G, j: 'TANI', prix: 1, lignes: [] }));
  await oui('Julien voit les flash de Tani', j.doc('flash/' + G + '_TANI').get());

  console.log('— Suppression d’une grille');
  await non('pas de ménage tant que la grille existe (pronos de l’autre)', t.doc('pronos/' + G + '_JULIEN').delete());
  await oui('Tani supprime la grille', t.doc('grilles/' + G).delete());
  await oui('puis les pronos de Julien', t.doc('pronos/' + G + '_JULIEN').delete());
  await oui('puis la validation de Julien', t.doc('valid/' + G + '_JULIEN').delete());
  await oui('puis les flash', t.doc('flash/' + G + '_TANI').delete());

  console.log('— Changer de joueur : impossible');
  await non('Julien ne peut pas libérer « JULIEN »', j.doc('joueurs/JULIEN').delete());

  await env.cleanup();
  console.log(`\n${n - ko} réussies, ${ko} échouées`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
