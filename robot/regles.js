/* Installe les règles Firestore (../firestore.rules) dans le vrai projet Firebase, depuis GitHub Actions (15/12/2026).
   Le dépôt est public : firestore.rules garde des adresses FACTICES. Les vraies adresses ne sont écrites nulle part :
   le script les retrouve dans Firebase (compte relié à joueurs/TANI et à joueurs/JULIEN), vérifie qu'elles sont déjà
   dans les règles actuelles, les met à la place des adresses factices, puis publie.
   ⚠ Le journal de GitHub Actions est public : n'afficher AUCUNE adresse (les messages d'erreur sont nettoyés).
   Usage : node regles.js           → vérifie puis installe
           node regles.js --essai   → vérifie seulement, n'installe rien
   Clé : secret FIREBASE_SERVICE_ACCOUNT (comme recup.js). */
const fs = require('fs'), path = require('path');

const FACTICES = { TANI: 'tani@exemple.invalid', JULIEN: 'julien@exemple.invalid' };

// Partie sans réseau (testée par tests/regles.test.js). Lance une Error (sans adresse dedans) si quelque chose cloche.
function preparer({ modele, actuelle, emails }) {
  const t = String(emails.TANI || '').trim().toLowerCase(), j = String(emails.JULIEN || '').trim().toLowerCase();
  const ok = e => /^[^\s@'"\\]+@[^\s@'"\\]+\.[a-z]{2,}$/.test(e);
  if (!ok(t)) throw new Error('adresse du compte relié à « Tani » introuvable ou invalide');
  if (!ok(j)) throw new Error('adresse du compte relié à « Julien » introuvable ou invalide');
  if (t === j) throw new Error('« Tani » et « Julien » sont reliés au même compte : rien n’est installé');
  for (const [k, f] of Object.entries(FACTICES)) if (!modele.includes("'" + f + "'")) throw new Error('firestore.rules : adresse factice de ' + k + ' absente');
  if (!actuelle) throw new Error('règles actuelles illisibles : rien n’est installé');
  // Sécurité : les deux adresses retrouvées doivent déjà être dans les règles en place (collées à la main avant).
  if (!actuelle.includes("'" + t + "'") || !actuelle.includes("'" + j + "'"))
    throw new Error('les adresses des comptes reliés à Tani et Julien ne sont pas celles des règles actuelles : rien n’est installé (à vérifier à la main)');
  const source = modele.split("'" + FACTICES.TANI + "'").join("'" + t + "'").split("'" + FACTICES.JULIEN + "'").join("'" + j + "'");
  if (source.includes('exemple.invalid')) throw new Error('il reste une adresse factice : rien n’est installé');
  return { source, inchange: source === actuelle, cacher: [t, j] };
}

const nettoyer = (msg, cacher) => (cacher || []).reduce((m, e) => e ? m.split(e).join('***') : m, String(msg || ''))
  .replace(/[^\s@'"]+@[^\s@'"]+\.[a-z]{2,}/gi, '***');

async function main() {
  const essai = process.argv.includes('--essai');
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!sa) throw new Error('secret FIREBASE_SERVICE_ACCOUNT absent (GitHub → Settings → Secrets and variables → Actions)');
  let cle; try { cle = JSON.parse(sa); } catch (e) { throw new Error('le secret FIREBASE_SERVICE_ACCOUNT n’est pas le contenu complet du fichier .json de la clé'); }
  const { initializeApp, cert } = require('firebase-admin/app');
  initializeApp({ credential: cert(cle) });
  const db = require('firebase-admin/firestore').getFirestore(), auth = require('firebase-admin/auth').getAuth();
  const rules = require('firebase-admin/security-rules').getSecurityRules();

  console.log('1. Comptes reliés à Tani et à Julien (dans la base)');
  const emails = {};
  for (const k of ['TANI', 'JULIEN']) {
    const d = await db.doc('joueurs/' + k).get();
    if (!d.exists || !d.data().uid) throw new Error('« ' + k + ' » n’est relié à aucun compte (ouvrir l’appli une fois avec ce compte)');
    const u = await auth.getUser(d.data().uid);
    if (!u.emailVerified) throw new Error('adresse du compte relié à « ' + k + ' » non vérifiée');
    emails[k] = u.email;
    console.log('   ' + k + ' : compte trouvé (adresse non affichée)');
  }

  console.log('2. Règles actuelles');
  let actuelle = '';
  try { const r = await rules.getFirestoreRuleset(); actuelle = (r.source || []).map(f => f.content).join('\n'); }
  catch (e) { throw new Error('lecture des règles refusée (' + (e.code || '') + ') : la clé du robot n’a sans doute pas ce droit. Rien n’est changé.'); }
  console.log('   lues (' + actuelle.length + ' caractères)');

  const modele = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  const p = preparer({ modele, actuelle, emails });
  main.cacher = p.cacher;
  console.log('3. Vérifications : les deux adresses sont bien celles des règles actuelles');
  if (p.inchange) { console.log('Les règles en place sont déjà les bonnes : rien à faire.'); return; }
  if (essai) { console.log('Essai : tout est prêt, rien n’est installé.'); return; }

  console.log('4. Installation');
  try { await rules.releaseFirestoreRulesetFromSource(p.source); }
  catch (e) { throw new Error('installation refusée (' + (e.code || '') + ') : ' + nettoyer(e.message, p.cacher) + '. Rien n’est changé.'); }
  const apres = await rules.getFirestoreRuleset();
  if ((apres.source || []).map(f => f.content).join('\n') !== p.source) throw new Error('après installation, les règles lues ne sont pas celles envoyées');
  console.log('Règles installées et relues : OK.');
}

if (require.main === module) {
  main().catch(e => { console.error('ÉCHEC : ' + nettoyer(e && e.message, main.cacher)); process.exit(1); });
}
module.exports = { preparer, nettoyer, FACTICES };
