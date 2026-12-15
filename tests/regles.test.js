/* robot/regles.js sans réseau : préparation des règles à installer (adresses FICTIVES).
   Usage : node tests/regles.test.js */
const fs = require('fs'), path = require('path');
const { preparer, nettoyer } = require('../robot/regles.js');
let n = 0, ko = 0;
const verif = (nom, ok) => { n++; if (ok) console.log('ok    ' + nom); else { ko++; console.log('ÉCHEC ' + nom); } };
const erreur = f => { try { f(); return ''; } catch (e) { return e.message; } };

const modele = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
const T = 'tani.essai@exemple.test', J = 'julien.essai@exemple.test';
const ancienne = "rules_version = '2';\n... request.auth.token.email in ['" + T + "', '" + J + "'];\n";

const p = preparer({ modele, actuelle: ancienne, emails: { TANI: T, JULIEN: J } });
verif('adresses factices remplacées partout', !p.source.includes('exemple.invalid'));
verif('Tani = TANI, Julien = JULIEN dans nomDuCompte()', p.source.includes("email == '" + T + "' ? 'TANI'") && p.source.includes("email == '" + J + "' ? 'JULIEN'"));
verif('le reste des règles est inchangé', p.source.split(T).join('tani@exemple.invalid').split(J).join('julien@exemple.invalid') === modele);
verif('différent des règles en place → à installer', p.inchange === false);
verif('déjà installées → rien à faire', preparer({ modele, actuelle: p.source, emails: { TANI: T, JULIEN: J } }).inchange === true);
verif('majuscules et espaces ignorés', preparer({ modele, actuelle: ancienne, emails: { TANI: ' Tani.Essai@Exemple.test', JULIEN: J } }).source === p.source);

const e1 = erreur(() => preparer({ modele, actuelle: ancienne, emails: { TANI: T, JULIEN: 'autre@exemple.test' } }));
verif('adresse absente des règles actuelles → refus', /pas celles des règles actuelles/.test(e1));
verif('… et le message ne montre aucune adresse', !/@/.test(e1));
verif('Tani et Julien sur le même compte → refus', /même compte/.test(erreur(() => preparer({ modele, actuelle: ancienne, emails: { TANI: T, JULIEN: T } }))));
verif('compte non relié → refus', /Julien/.test(erreur(() => preparer({ modele, actuelle: ancienne, emails: { TANI: T } }))));
verif('règles actuelles illisibles → refus', /illisibles/.test(erreur(() => preparer({ modele, actuelle: '', emails: { TANI: T, JULIEN: J } }))));
verif('adresse avec apostrophe refusée (pas d’injection dans les règles)', /invalide/.test(erreur(() => preparer({ modele, actuelle: ancienne, emails: { TANI: "x'@a.fr", JULIEN: J } }))));
verif('nettoyage des messages : adresses masquées', nettoyer('erreur pour ' + T + ' et quelqu.un@gmail.com', [T]) === 'erreur pour *** et ***');

console.log(`\n${n - ko} réussies, ${ko} échouées`);
process.exit(ko ? 1 : 0);
