/* Tests du robot de récupération (robot/recup.js), avec des pages FDJ FABRIQUÉES ici (équipes fictives) :
   aucune donnée du site FDJ n'est copiée dans le dépôt.
   Usage : cd robot && npm install ; cd ../tests && npm run test:robot   (émulateur Firestore) */
const path = require('path');
const R = require('../robot/recup.js');
const FORM = R.lireConfig(path.join(__dirname, '..', 'config.js')).FORMULES;
let n = 0, ko = 0;
const verif = (nom, cond, detail) => { n++; if (!cond) ko++; console.log((cond ? 'ok    ' : 'ÉCHEC ') + nom + (cond || detail == null ? '' : ' — ' + JSON.stringify(detail))); };

const J = 864e5, now = Date.parse('2026-12-05T12:00:00Z');
const iso = t => new Date(t).toISOString();
// Grille au format de la page FDJ (champs utilisés par le robot seulement)
function grilleFdj(deeplink, num, cloture, o = {}) {
  const nb = +deeplink.replace(/\D/g, '');
  return {
    gridNumber: num, endValidationDate: iso(cloture), drawCancelled: !!o.annulee,
    product: { deeplink, numberEvents: nb, label: 'x' },
    events: Array.from({ length: nb }, (_, i) => ({
      eventId: num * 100 + i, startDate: o.debut === false ? '' : iso(cloture + 3600e3), result: (o.res || [])[i] ?? null,
      opponents: (o.matchs || [])[i] || ['Équipe A' + (i + 1), 'Équipe B' + (i + 1)]
    })),
    winranks: o.winranks || []
  };
}
const page = grids => '<html><body><script id="serverApp-state" type="application/json">' +
  JSON.stringify({ gridsResolver: { grids, pagination: { total: grids.length } } }).replace(/&/g, '&a;').replace(/"/g, '&q;').replace(/'/g, '&s;').replace(/</g, '&l;').replace(/>/g, '&g;') +
  '</script></body></html>';

console.log('— Lecture de la page');
const p = R.lirePage(page([grilleFdj('lotofoot8', 5, now + 2 * J, { matchs: [['L’Équipe « A »', 'B & C']] })]));
verif('page décodée (&q; &s; &a; &l; &g;)', p.grilles.length === 1 && p.grilles[0].events[0].opponents[0] === 'L’Équipe « A »' && p.grilles[0].events[0].opponents[1] === 'B & C');
let err = ''; try { R.lirePage('<html>Accès refusé</html>'); } catch (e) { err = e.message; }
verif('page sans données → erreur claire', /introuvables/.test(err), err);

console.log('— Conversion');
const j = [];
verif('Loto Basket ignoré', R.convertir(grilleFdj('lotobasket7', 9, now), FORM, j) === null);
const hiver = R.convertir(grilleFdj('lotofoot8', 12, Date.parse('2026-12-10T19:55:00Z')), FORM, j);
verif('heure de Paris en hiver (19h55 UTC → 20h55)', hiver.date === '2026-12-10' && hiver.heure === '20h55' && hiver.id === 'lf8-2026-12-10-12', hiver);
const ete = R.convertir(grilleFdj('lotofoot7', 13, Date.parse('2027-07-10T22:30:00Z')), FORM, j);
verif('heure de Paris en été et changement de jour (22h30 UTC → 11/07 00h30)', ete.date === '2027-07-11' && ete.heure === '00h30', ete);
const cr = R.convertir(grilleFdj('lotofoot12', 14, now - J, {
  res: ['firstOpponentWinner', 'draw', 'secondOpponentWinner', 'quelqueChose'],
  winranks: [{ rankNumberMarket: 12, rankAmount: 2424000 }, { rankNumberMarket: 9, rankAmount: 440 }, { rankNumberMarket: 3, rankAmount: 100 }]
}), FORM, j);
verif('résultats 1 / N / 2, valeur inconnue laissée vide et notée', cr.res.slice(0, 5).join(',') === '1,N,2,,' && j.some(t => /quelqueChose/.test(t)), cr.res);
verif('rapports : centimes → euros, rang inconnu ignoré', cr.rapports[12] === 24240 && cr.rapports[9] === 4.4 && !(3 in cr.rapports), cr.rapports);
verif('mauvais nombre de matchs → ignorée', R.convertir({ ...grilleFdj('lotofoot8', 15, now), events: [] }, FORM, j) === null);

const hz = R.historique({ ancien: ['2026-12-01', 'V', 'W', 'N'], vieux: ['2025-01-01', 'V', 'W', '1'] }, [
  grilleFdj('lotofoot8', 20, now - J, { res: ['draw', 'canceled', 'secondOpponentWinner'] }), grilleFdj('lotobasket7', 3, now - J, { res: ['draw'] })], now);
verif('historique : matchs terminés gardés, annulés et autres sports exclus, plus de 400 jours retirés', hz.ancien && !hz.vieux && Object.keys(hz).length === 3 && Object.values(hz).some(x => x[3] === '2' && x[1] === 'Équipe A3'), hz);
const can = R.convertir(grilleFdj('lotofoot7', 30, now - J, { res: ['canceled'] }), FORM, []);
verif('« canceled » → match annulé « A »', can.res[0] === 'A', can.res);

console.log('— Chances des flash');
const hf = {};
for (let i = 0; i < 12; i++) { hf['a' + i] = ['2026-11-' + (10 + i), 'Fort', 'X' + i, '1']; hf['b' + i] = ['2026-11-' + (10 + i), 'Y' + i, 'Faible', '1']; }
const Fo = R.forme(hf), pm = R.probasMatchs(Fo, [{ d: 'FORT', e: 'faible' }, { d: 'Inconnu', e: 'Autre' }]);
verif('équipe qui gagne tout contre équipe qui perd tout : « 1 » nettement favori (10 derniers matchs comptés)', pm[0]['1'] > 0.6 && pm[0]['2'] < 0.2 && pm[0].nd === 10 && pm[0].ne === 10, pm[0]);
verif('équipes inconnues : moyennes générales, total 100 %', pm[1].nd === 0 && Math.abs(pm[1]['1'] + pm[1].N + pm[1]['2'] - 1) < 0.002, pm[1]);
const gA = { date: '2026-12-08', cloture: iso(now + J), matchs: [{ d: 'Fort', e: 'Faible' }] }, gP = { ...gA, cloture: iso(now - J) };
let opsP = []; const nbP = R.ajouterProbas(opsP, { a: gA, p: gP }, hf, now, iso(now));
verif('chances rangées seulement dans les grilles pas encore clôturées', nbP === 1 && opsP.length === 1 && opsP[0].id === 'a' && opsP[0].data.proba.length === 1 && opsP[0].data.probaInfo.n === 24, opsP);
opsP = []; R.ajouterProbas(opsP, { a: { ...gA, proba: R.probasMatchs(Fo, gA.matchs) } }, hf, now, iso(now));
verif('chances inchangées : rien n’est réécrit', opsP.length === 0, opsP);
opsP = []; verif('aucun match lu sur le site : rien', R.ajouterProbas(opsP, { a: gA }, {}, now, iso(now)) === 0 && !opsP.length);

console.log('— Planification');
const base = { FORM, prix: 1, remplirResultats: true, maintenant: now, utilises: new Set() };
const plan = o => R.planifier({ ...base, ...o });
let r = plan({ existants: {}, prochaines: [grilleFdj('lotofoot15', 101, now + 3 * J), grilleFdj('lotofoot8', 170, now - J)] });
verif('grille à venir créée, pas choisie, source FDJ', r.ops.length === 2 && r.ops[0].type === 'set' && r.ops[0].data.choisie === false && r.ops[0].data.source === 'fdj' && r.ops[0].data.matchs.length === 15 && r.ops[0].data.res.length === 15, r.ops);
verif('grille clôturée hier et inconnue : créée aussi (pour un ticket déjà joué)', r.ops.some(o => /170/.test(o.id) && o.type === 'set' && o.data.choisie === false));
r = plan({ existants: {}, resultats: [grilleFdj('lotofoot8', 160, now - 20 * J)] });
verif('grille clôturée il y a plus de 14 jours et inconnue : rien', !r.ops.length, r.ops);

const main = { formule: 'lf8', numero: '', date: '2026-12-12', heure: '', matchs: Array.from({ length: 8 }, (_, i) => ({ d: 'equipe a' + (i + 1), e: 'Équipe B' + (i + 1) })), res: Array(8).fill(''), choisie: true, payeur: 'TANI' };
const g172 = grilleFdj('lotofoot8', 172, Date.parse('2026-12-12T18:55:00Z'));
r = plan({ existants: { 'lf8-2026-12-12': main }, prochaines: [g172] });
verif('grille ajoutée à la main rattachée (pas de doublon)', r.ops.length === 1 && r.ops[0].type === 'update' && r.ops[0].id === 'lf8-2026-12-12' && r.ops[0].data.numero === '172' && r.ops[0].data.fdj === 172, r.ops);
verif('… noms identiques à l’accent / la majuscule près : pas d’alerte', !r.ops[0].data.alerte);
verif('… ne touche ni au payeur ni à « choisie »', !('payeur' in r.ops[0].data) && !('choisie' in r.ops[0].data));

const autre = { ...main, matchs: main.matchs.map((m, i) => i === 2 ? { d: 'Autre', e: 'Club' } : m) };
r = plan({ existants: { 'lf8-2026-12-12': autre }, prochaines: [g172], utilises: new Set(['lf8-2026-12-12']) });
verif('matchs changés alors que des pronos existent → alerte', r.ops[0].data.alerte && /match 3/.test(r.ops[0].data.alerte) && r.ops[0].data.matchs[2].d === 'Équipe A3', r.ops[0].data);

const deja = { ...main, numero: '172', fdj: 172, res: ['2', '', '', '', '', '', '', 'A'], r8: 99 };
const fini = grilleFdj('lotofoot8', 172, Date.parse('2026-12-12T18:55:00Z'), { res: Array(8).fill('firstOpponentWinner'), winranks: [{ rankNumberMarket: 8, rankAmount: 12345 }, { rankNumberMarket: 7, rankAmount: 1050 }] });
r = plan({ existants: { 'lf8-2026-12-12': deja }, resultats: [fini] });
const u = r.ops[0].data;
verif('résultats : seulement les cases vides', u.res.join('') === '2111111A', u.res);
verif('… résultat saisi différent : gardé, noté dans le journal', r.journal.some(t => /match 1 : résultat saisi « 2 »/.test(t)), r.journal);
verif('rapports : rapport déjà saisi (ancien r8) gardé, rapport vide rempli', u.rapports[8] === 99 && u.rapports[7] === 10.5, u.rapports);
r = plan({ existants: { 'lf8-2026-12-12': deja }, resultats: [fini], remplirResultats: false });
verif('ROBOT_RESULTATS = false : ni résultats ni rapports', r.ops.every(o => !o.data || (!o.data.res && !o.data.rapports)), r.ops);

const vieille = { formule: 'lf7', date: '2026-12-01', cloture: iso(now - 15 * J), choisie: false, source: 'fdj', matchs: [], res: [] };
r = plan({ existants: { 'lf7-a': vieille, 'lf7-b': vieille, 'lf7-c': { ...vieille, choisie: true }, 'lf7-d': { ...vieille, source: undefined } }, utilises: new Set(['lf7-b']) });
const r2 = plan({ existants: { 'lf7-e': { ...vieille, cloture: iso(now - 2 * J) } } });
verif('grille clôturée il y a 2 jours, pas choisie : gardée', !r2.ops.some(o => o.type === 'delete'), r2.ops);
verif('grille FDJ clôturée depuis plus de 14 jours, jamais choisie : retirée', r.ops.length === 1 && r.ops[0].type === 'delete' && r.ops[0].id === 'lf7-a', r.ops);

const nouvelle = plan({ existants: {}, prochaines: [g172] }).ops[0];
r = plan({ existants: { [nouvelle.id]: nouvelle.data }, prochaines: [g172] });
verif('deuxième passage : rien à refaire', r.ops.length === 0, r.ops);
const decalee = grilleFdj('lotofoot8', 172, Date.parse('2026-12-13T18:55:00Z'));
r = plan({ existants: { [nouvelle.id]: nouvelle.data }, prochaines: [decalee] });
verif('clôture déplacée d’un jour : même grille mise à jour', r.ops.length === 1 && r.ops[0].type === 'update' && r.ops[0].id === nouvelle.id && r.ops[0].data.date === '2026-12-13', r.ops);
const anAprès = grilleFdj('lotofoot8', 172, Date.parse('2027-12-12T18:55:00Z'));
r = plan({ existants: { [nouvelle.id]: nouvelle.data }, prochaines: [anAprès], maintenant: Date.parse('2027-12-05T12:00:00Z') });
verif('même numéro un an plus tard : nouvelle grille (identifiant avec la date)', r.ops.some(o => o.type === 'set' && o.id === 'lf8-2027-12-12-172'), r.ops);

(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { console.log('(émulateur absent : test d’écriture sauté — lancer avec npm run test:robot)'); }
  else {
    const cp = R.compter({ 'lf7-2026-01-01-1': [1, 1, 1, 1, 1] }, [
  grilleFdj('lotofoot7', 10, now - J, { res: ['firstOpponentWinner', 'firstOpponentWinner', 'draw', 'canceled', 'draw', 'secondOpponentWinner', 'secondOpponentWinner'] }),
  grilleFdj('lotofoot7', 11, now - J, { res: ['draw', 'draw', 'draw', null, 'draw', 'draw', 'draw'] }),
  grilleFdj('lotofoot7', 12, now - J, { res: Array(7).fill('draw'), annulee: true }),
  grilleFdj('lotobasket7', 13, now - J, { res: Array(7).fill('draw') })]);
const k10 = Object.keys(cp.grilles).find(k => /^lf7-.*-10$/.test(k));
verif('compteur : 1 grille ajoutée (pas finie, annulée et Loto Basket ignorées), l’ancienne gardée', cp.nouvelles === 1 && Object.keys(cp.grilles).length === 2 && cp.grilles['lf7-2026-01-01-1'], cp);
verif('compteur : 2 × 1, 2 × N, 2 × 2, 1 annulé, plus longue suite 2 (le match annulé coupe la suite)', k10 && JSON.stringify(cp.grilles[k10]) === '[2,2,2,1,2]', cp.grilles[k10]);
verif('compteur : une grille déjà comptée ne l’est pas deux fois', R.compter(cp.grilles, [grilleFdj('lotofoot7', 10, now - J, { res: Array(7).fill('draw') })]).nouvelles === 0);

console.log('— Écriture dans l’émulateur (site FDJ simulé)');
    process.env.GCLOUD_PROJECT = 'demo-prono';
    const { initializeApp, getApps } = require('../robot/node_modules/firebase-admin/lib/app');
    const { getFirestore } = require('../robot/node_modules/firebase-admin/lib/firestore');
    const t0 = Date.now();
    const pages = {
      prochaines: page([grilleFdj('lotofoot12', 108, t0 + 2 * J), grilleFdj('lotobasket7', 5, t0 + J)]),
      resultats: page([grilleFdj('lotofoot8', 160, t0 - J, { res: Array(8).fill('draw') })])
    };
    const vrai = global.fetch;
    global.fetch = async url => ({ ok: true, status: 200, text: async () => /page=/.test(url) ? page([]) : pages[/resultats/.test(url) ? 'resultats' : 'prochaines'] });
    if (!getApps().length) initializeApp({ projectId: 'demo-prono' });
    const db = getFirestore();
    for (const c of ['grilles', 'meta']) for (const d of (await db.collection(c).get()).docs) await d.ref.delete();
    await db.doc('meta/stats').set({ n: 1, json: '{}' }); // ancien historique : doit être effacé
    await db.doc('grilles/lf8-perso').set({ formule: 'lf8', numero: '160', date: R.jourParis(new Date(t0 - J).toISOString()), choisie: true, matchs: [], res: Array(8).fill('') });
    const log = console.log; const sortie = []; console.log = (...a) => sortie.push(a.join(' '));
    await R.principal(); await R.principal();
    console.log = log;
    const gs = {}; (await db.collection('grilles').get()).forEach(d => { gs[d.id] = d.data(); });
    const meta = (await db.doc('meta/robot').get()).data();
    const id108 = Object.keys(gs).find(k => /^lf12-.*-108$/.test(k));
    verif('grille LF12 à venir écrite (pas choisie)', id108 && gs[id108].choisie === false && gs[id108].matchs.length === 12, Object.keys(gs));
    verif('Loto Basket pas écrit', Object.keys(gs).length === 2, Object.keys(gs));
    verif('résultats écrits dans la grille choisie', gs['lf8-perso'].res.join('') === 'NNNNNNNN' && gs['lf8-perso'].fdj === 160, gs['lf8-perso']);
    verif('compte rendu meta/robot (2e passage : rien de nouveau)', meta && meta.ok === true && meta.nouvelles === 0 && meta.majs === 0, meta);
    verif('chances des flash rangées dans la grille à venir (12 matchs, d’après les 8 matchs terminés lus)', id108 && gs[id108].proba && gs[id108].proba.length === 12 && gs[id108].probaInfo.n === 8, gs[id108] && gs[id108].probaInfo);
    const cpt = (await db.doc('meta/compteur').get()).data();
    verif('compteur : la grille LF8 terminée comptée une seule fois après 2 passages (8 N)', cpt && Object.keys(cpt.grilles).length === 1 && JSON.stringify(Object.values(cpt.grilles)[0]) === '[0,8,0,0,8]', cpt);
    verif('aucun historique gardé (meta/stats absent)', !(await db.doc('meta/stats').get()).exists);
    global.fetch = async () => ({ ok: false, status: 403, text: async () => 'bloqué' });
    let e2 = ''; console.log = () => {}; try { await R.principal(); } catch (e) { e2 = e.message; } console.log = log;
    const m2 = (await db.doc('meta/robot').get()).data();
    verif('site FDJ bloqué : erreur notée dans meta/robot, rien d’effacé', /403/.test(e2) && m2.ok === false && /403/.test(m2.message) && (await db.collection('grilles').get()).size === 2, m2);
    global.fetch = vrai;
  }
  console.log(`\n${n - ko} réussies, ${ko} échouées`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
