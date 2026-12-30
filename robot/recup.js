/* Robot « Grilles à venir » : lit les grilles Loto Foot sur le site FDJ des points de vente
   (pages « prochaines grilles » et « résultats »), puis les écrit dans Firestore.
   Lancé par GitHub Actions (.github/workflows/grilles.yml), avec le compte de service Firebase
   dans le secret FIREBASE_SERVICE_ACCOUNT (jamais dans le dépôt).

   node recup.js           récupère et écrit dans Firestore
   node recup.js --essai   lit seulement le site FDJ et affiche ce qu'il a trouvé (rien n'est écrit, pas de secret)

   Ce qu'il fait :
   - grille FDJ nouvelle et pas encore clôturée → crée grilles/lf{N}-{jour de clôture}-{numéro} avec « choisie: false »
     (le jour est dans l'identifiant au cas où la FDJ réutiliserait un numéro une autre saison : pas vérifié)
     (elle apparaît dans « Grilles à venir » ; Tani et Julien choisissent) ;
   - grille déjà là (même identifiant, ou grille ajoutée à la main : même formule, même jour, sans numéro ou même numéro)
     → met à jour numéro, date, heure de clôture et matchs ; si les matchs ont changé alors que des pronos existent,
     il met un message dans « alerte » ;
   - résultats et rapports : seulement les cases VIDES (jamais une valeur saisie à la main), et seulement si
     ROBOT_RESULTATS n'est pas false dans config.js ;
   - grille clôturée depuis moins de 14 jours et jamais vue → créée aussi (« choisie: false »), pour ajouter un ticket déjà joué ;
   - grille jamais choisie clôturée depuis plus de 14 jours → supprimée (sauf si des pronos ou des flash existent) ;
   - ne touche jamais : pronos, validations, flash, prix, payeur, « choisie » d'une grille existante ;
   - écrit un compte rendu dans meta/robot (affiché dans l'appli) ;
   - pour les flash automatiques de l'appli : relit à chaque passage toutes les pages de résultats du site FDJ,
     calcule les chances de chaque match des grilles pas encore clôturées et range seulement ces chances dans la grille
     (« proba », « probaInfo »). Aucun historique n'est gardé (demande de l'utilisateur, 05/12/2026).
   Une valeur inconnue (résultat jamais vu, page changée…) n'est jamais devinée : elle est laissée vide et notée dans le journal. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const SITE = 'https://www.pointdevente.parionssport.fdj.fr/grilles/';
const PAGES = { prochaines: SITE + 'prochaines', resultats: SITE + 'resultats' };
// Résultats tels que la FDJ les écrit → signes de l'appli. Toute autre valeur est notée dans le journal.
// « canceled » vu le 05/12/2026 sur la page des résultats → match annulé, réputé gagnant pour tous (art. 6.1) : « A ».
const RESULTATS = { firstOpponentWinner: '1', draw: 'N', secondOpponentWinner: '2', canceled: 'A' };
const PAGES_RESULTATS = 8;
// Grilles clôturées gardées (et créées depuis les pages de résultats) pendant ce nombre de jours, pour pouvoir y ajouter
// un ticket déjà joué (demande de l'utilisateur, 06/12/2026). Même valeur que GARDE_JOURS dans app.js.
const GARDE_JOURS = 14;

function lireConfig(fichier) {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(fichier || path.join(__dirname, '..', 'config.js'), 'utf8'), ctx);
  return ctx.window.PRONO_CONFIG || {};
}

/* Les pages FDJ contiennent leurs données dans <script id="serverApp-state" type="application/json">,
   avec des caractères codés (&q; = ", etc.). */
function lirePage(html) {
  const m = /<script id="serverApp-state" type="application\/json">([\s\S]*?)<\/script>/.exec(html || '');
  if (!m) throw new Error('données introuvables dans la page FDJ (page changée, ou accès bloqué par la protection anti-robots du site)');
  const txt = m[1].replace(/&q;/g, '"').replace(/&s;/g, "'").replace(/&l;/g, '<').replace(/&g;/g, '>').replace(/&a;/g, '&');
  const etat = JSON.parse(txt), gr = etat && etat.gridsResolver;
  if (!gr || !Array.isArray(gr.grids)) throw new Error('liste des grilles absente de la page FDJ (format changé ?)');
  const total = gr.pagination && +gr.pagination.total;
  return { grilles: gr.grids, incomplet: total > gr.grids.length ? total : 0 };
}

// Jour (AAAA-MM-JJ) et heure (19h55) à Paris
const PARIS = 'Europe/Paris';
function jourParis(iso) {
  const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: PARIS, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(iso)).forEach(x => { p[x.type] = x.value; });
  return p.year + '-' + p.month + '-' + p.day;
}
function heureParis(iso) {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: PARIS, hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h');
}
const nrm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* Une grille FDJ → notre format. null si ce n'est pas du Loto Foot (Loto Basket, Rugby…) ou si elle est incohérente. */
function convertir(x, FORM, journal) {
  const p = x && x.product || {}, m = /^lotofoot(\d+)$/.exec(p.deeplink || '');
  if (!m) return null;
  const formule = 'lf' + m[1], f = FORM[formule], num = x.gridNumber;
  if (!f) { journal.push(`Formule inconnue « ${p.deeplink} » (grille ${num}) : ignorée.`); return null; }
  const ev = Array.isArray(x.events) ? x.events : [];
  if (ev.length !== f.n || !(num > 0) || !x.endValidationDate || isNaN(Date.parse(x.endValidationDate))) {
    journal.push(`${f.nom} n°${num} : ${ev.length} matchs au lieu de ${f.n}, ou numéro / clôture manquants : ignorée.`); return null;
  }
  const res = ev.map((e, i) => {
    if (e.result == null || e.result === '') return '';
    if (RESULTATS[e.result]) return RESULTATS[e.result];
    journal.push(`${f.nom} n°${num}, match ${i + 1} : résultat FDJ inconnu « ${e.result} », laissé vide.`); return '';
  });
  const rapports = {};
  (Array.isArray(x.winranks) ? x.winranks : []).forEach(w => {
    const k = +w.rankNumberMarket, v = +w.rankAmount;
    // montant FDJ en centimes (vérifié le 05/12/2026 : 2424000 affiché « 24 240,00 € » sur la page des résultats)
    if (f.rangs.includes(k) && isFinite(v) && v >= 0) rapports[k] = Math.round(v) / 100;
  });
  return {
    id: formule + '-' + jourParis(x.endValidationDate) + '-' + num, formule, n: f.n, numero: String(num), fdj: num,
    cloture: new Date(x.endValidationDate).toISOString(), date: jourParis(x.endValidationDate), heure: heureParis(x.endValidationDate),
    matchs: ev.map(e => {
      const o = Array.isArray(e.opponents) ? e.opponents : [], d = { d: String(o[0] || ''), e: String(o[1] || '') };
      if (e.startDate && !isNaN(Date.parse(e.startDate))) d.debut = new Date(e.startDate).toISOString();
      return d;
    }),
    res, rapports, annulee: x.drawCancelled === true
  };
}

const fkDe = (id, d) => (d && d.formule) || ((/^(lf\d+)-/.exec(id) || [])[1]) || 'lf8';
const ecartJours = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const rapOf = (g, k) => { const r = g.rapports, v = r && r[k] != null && r[k] !== '' ? r[k] : g['r' + k]; return v == null ? '' : v; };

/* Le cœur, sans accès réseau ni base (testable) :
   existants = {id: données de la grille} ; utilises = Set des identifiants de grilles qui ont des pronos ou des flash ;
   renvoie les opérations à faire et le journal. */
function planifier({ existants, prochaines, resultats, utilises, FORM, prix, remplirResultats, maintenant }) {
  const journal = [], ops = [], now = maintenant || Date.now(), garde = now - GARDE_JOURS * 864e5;
  const nouv = {}, patchs = {};
  const liste = [...(prochaines || []).map(x => [x, 'prochaines']), ...(resultats || []).map(x => [x, 'resultats'])];
  for (const [brut] of liste) {
    const g = convertir(brut, FORM, journal);
    if (!g) continue;
    // Grille déjà enregistrée ? même identifiant ; sinon même formule et même numéro FDJ à 3 jours près (clôture déplacée) ;
    // sinon grille ajoutée à la main : même numéro à 3 jours près, ou sans numéro et même jour.
    // (Même grille sur les deux pages : traitée deux fois, sans risque, seules les cases vides sont remplies.)
    const proche = d => !!d.date && ecartJours(d.date, g.date) <= 3;
    let id = existants[g.id] ? g.id : Object.keys(existants).find(k => { const d = existants[k];
      if (fkDe(k, d) !== g.formule) return false;
      if (d.fdj != null && d.fdj !== '') return +d.fdj === g.fdj && proche(d);
      if (String(d.numero || '') === g.numero) return proche(d);
      return !d.numero && d.date === g.date; }) || null;
    const ex = id && existants[id];
    if (ex && !nouv[id] && ex.choisie === false && Date.parse(ex.cloture || ex.date + 'T23:59:59Z') <= garde) continue; // retirée plus bas
    if (!id) {
      if (Date.parse(g.cloture) <= garde) continue; // clôturée depuis plus de 14 jours et jamais vue : inutile
      const doc = { formule: g.formule, numero: g.numero, fdj: g.fdj, date: g.date, heure: g.heure, cloture: g.cloture, matchs: g.matchs,
        res: Array(g.n).fill(''), prix, rapports: {}, payeur: '', choisie: false, source: 'fdj' };
      if (g.annulee) doc.alerte = 'La FDJ indique que cette grille est annulée.';
      nouv[g.id] = doc; existants = { ...existants, [g.id]: doc };
      journal.push(`Nouvelle${Date.parse(g.cloture) <= now ? ' (déjà clôturée)' : ''} : ${FORM[g.formule].nom} n°${g.numero} (clôture ${g.date} ${g.heure}).`);
      id = g.id;
      if (!remplirResultats) continue;
    }
    const d = nouv[id] || { ...existants[id], ...(patchs[id] || {}) }, p = patchs[id] || {}, nom = `${FORM[g.formule].nom} n°${g.numero}`;
    if (!nouv[id]) {
      if (String(d.numero || '') !== g.numero) p.numero = g.numero;
      if (d.fdj !== g.fdj) p.fdj = g.fdj;
      if (d.date !== g.date) p.date = g.date;
      if (d.heure !== g.heure) p.heure = g.heure;
      if (d.cloture !== g.cloture) p.cloture = g.cloture;
      const M = Array.isArray(d.matchs) ? d.matchs : [];
      const noms = ms => ms.map(m => nrm(m && m.d) + '|' + nrm(m && m.e)).join('/');
      const debuts = ms => ms.map(m => m && m.debut || '').join('/');
      const fdjAvecDebut = g.matchs.map((m, i) => (!m.debut && M[i] && M[i].debut && nrm(M[i].d) === nrm(m.d) && nrm(M[i].e) === nrm(m.e)) ? { ...m, debut: M[i].debut } : m);
      if (noms(M) !== noms(fdjAvecDebut)) {
        if (utilises.has(id)) {
          const ch = fdjAvecDebut.map((m, i) => { const a = M[i] || {}; return nrm(a.d) === nrm(m.d) && nrm(a.e) === nrm(m.e) ? null : `match ${i + 1} : ${a.d || '?'} – ${a.e || '?'} → ${m.d} – ${m.e}`; }).filter(Boolean);
          p.alerte = `Les matchs officiels de la FDJ ne sont pas ceux enregistrés (${ch.join(' ; ')}). Les matchs ont été remplacés : vérifiez vos pronos.`;
          journal.push(`${nom} : matchs différents alors que des pronos existent → alerte.`);
        } else journal.push(`${nom} : matchs mis à jour.`);
        p.matchs = fdjAvecDebut;
      } else if (debuts(M) !== debuts(fdjAvecDebut) || M.some((m, i) => m.d !== fdjAvecDebut[i].d || m.e !== fdjAvecDebut[i].e)) p.matchs = fdjAvecDebut;
      if (g.annulee && !d.alerte && !p.alerte) p.alerte = 'La FDJ indique que cette grille est annulée.';
    }
    if (remplirResultats) {
      const res = Array.from({ length: g.n }, (_, i) => String((d.res || [])[i] || '')), avant = res.join(',');
      g.res.forEach((v, i) => { if (v && !res[i]) res[i] = v; else if (v && res[i] && res[i] !== v && res[i] !== 'A') journal.push(`${nom}, match ${i + 1} : résultat saisi « ${res[i]} », la FDJ donne « ${v} » (laissé tel quel).`); });
      if (res.join(',') !== avant) { p.res = res; journal.push(`${nom} : résultats ajoutés (${res.filter(Boolean).length}/${g.n}).`); }
      const rap = {}; let plus = 0;
      FORM[g.formule].rangs.forEach(k => { const v = rapOf(d, k); rap[k] = v; if (v === '' && g.rapports[k] != null) { rap[k] = g.rapports[k]; plus++; } });
      if (plus) { p.rapports = rap; journal.push(`${nom} : rapports ajoutés.`); }
    }
    if (nouv[id]) { Object.assign(nouv[id], p); continue; }
    if (Object.keys(p).length) patchs[id] = p;
  }
  Object.keys(nouv).forEach(id => ops.push({ type: 'set', id, data: nouv[id] }));
  Object.keys(patchs).forEach(id => ops.push({ type: 'update', id, data: patchs[id] }));
  // Ménage : grilles FDJ jamais choisies, clôturées depuis plus de 14 jours, sans pronos ni flash
  Object.keys(existants).forEach(id => { const d = existants[id];
    if (nouv[id] || d.choisie !== false || d.source !== 'fdj' || utilises.has(id)) return;
    const fin = d.cloture ? Date.parse(d.cloture) : Date.parse(d.date + 'T23:59:59Z');
    if (fin <= garde) { ops.push({ type: 'delete', id }); journal.push(`Retirée (clôturée depuis plus de ${GARDE_JOURS} jours, pas choisie) : ${id}.`); } });
  return { ops, journal };
}

/* Matchs terminés lus sur le site (en mémoire seulement) : {idMatch FDJ: [jour, domicile, extérieur, '1'|'N'|'2']}
   (matchs annulés exclus : on ne sait pas qui aurait gagné). */
function historique(ancien, grilles, maintenant) {
  const m = { ...(ancien || {}) };
  (grilles || []).forEach(x => {
    if (!/^lotofoot\d+$/.test(x && x.product && x.product.deeplink || '') || !x.endValidationDate) return;
    const jour = jourParis(x.endValidationDate);
    (x.events || []).forEach(e => { const r = RESULTATS[e.result], o = e.opponents || [];
      if (!r || r === 'A' || e.eventId == null || !o[0] || !o[1]) return;
      m[String(e.eventId)] = [jour, String(o[0]), String(o[1]), r]; });
  });
  const limite = jourParis(new Date((maintenant || Date.now()) - 400 * 864e5).toISOString());
  Object.keys(m).forEach(k => { if (!Array.isArray(m[k]) || m[k][0] < limite) delete m[k]; });
  return m;
}
/* Chances estimées de chaque match (flash automatiques) : taux de victoires / nuls / défaites des 10 derniers matchs
   connus de chaque équipe, lissés vers la moyenne générale (une équipe avec peu de matchs reste proche de la moyenne),
   moyenne des deux équipes, puis avantage du terrain observé (part des « 1 » et des « 2 »). Sans aucun match : 1/3 chacun.
   Ce n'est pas une prédiction. */
const LISSAGE = 4, DERNIERS = 10;
function forme(histo) {
  const E = {}, c = { '1': 0, N: 0, '2': 0 }; let n = 0, deb = '';
  Object.values(histo || {}).forEach(x => { if (!Array.isArray(x) || !(x[3] in c)) return; const [dt, d, e, r] = x; n++; c[r]++; if (!deb || dt < deb) deb = dt;
    const ad = (k, v) => { const t = nrm(k); if (t) (E[t] = E[t] || []).push({ dt, r: v }); };
    ad(d, r === '1' ? 'V' : r === 'N' ? 'N' : 'D'); ad(e, r === '2' ? 'V' : r === 'N' ? 'N' : 'D'); });
  Object.values(E).forEach(a => a.sort((x, y) => y.dt.localeCompare(x.dt)));
  return { E, n, deb, b: { '1': (c['1'] + 1) / (n + 3), N: (c.N + 1) / (n + 3), '2': (c['2'] + 1) / (n + 3) } };
}
function probasMatchs(F, matchs) {
  const b = F.b, moy = (b['1'] + b['2']) / 2, pri = { V: moy, N: b.N, D: moy }, r3 = v => Math.round(v * 1000) / 1000;
  const taux = nom => { const a = (F.E[nrm(nom)] || []).slice(0, DERNIERS), t = { n: a.length };
    ['V', 'N', 'D'].forEach(k => { t[k] = (a.filter(x => x.r === k).length + LISSAGE * pri[k]) / (a.length + LISSAGE); }); return t; };
  return (matchs || []).map(m => { const d = taux(m && m.d), e = taux(m && m.e);
    const p1 = (d.V + e.D) / 2 * b['1'] / moy, pN = (d.N + e.N) / 2, p2 = (d.D + e.V) / 2 * b['2'] / moy, t = p1 + pN + p2;
    return { '1': r3(p1 / t), N: r3(pN / t), '2': r3(p2 / t), nd: d.n, ne: e.n }; });
}
/* Ajoute aux opérations les chances des grilles pas encore clôturées (seulement si elles ont changé). */
function ajouterProbas(ops, existants, histo, maintenant, at) {
  const F = forme(histo); if (!F.n) return 0;
  const parId = {}; ops.forEach(o => { parId[o.id] = o; });
  let nb = 0;
  Object.keys(existants).forEach(id => {
    const o = parId[id]; if (o && o.type === 'delete') return;
    const d = { ...existants[id], ...(o && o.data || {}) };
    const fin = d.cloture ? Date.parse(d.cloture) : Date.parse((d.date || '1970-01-01') + 'T23:59:59Z');
    if (!(fin > maintenant) || !Array.isArray(d.matchs) || !d.matchs.length) return;
    const proba = probasMatchs(F, d.matchs);
    if (JSON.stringify(proba) === JSON.stringify(existants[id].proba) && !(o && o.data && o.data.matchs)) return;
    const patch = { proba, probaInfo: { n: F.n, deb: F.deb, maj: at } };
    if (o) Object.assign(o.data, patch); else ops.push({ type: 'update', id, data: patch });
    nb++;
  });
  return nb;
}
const pause = ms => new Promise(r => setTimeout(r, ms));

/* Compteur des grilles terminées (31/12/2026, demande de l'utilisateur : « oui le compteur ») : la FDJ ne garde que ~2 mois de
   résultats ; à chaque passage, le robot ajoute dans meta/compteur les grilles Loto Foot terminées qu'il n'a pas encore comptées.
   Pour chacune : [nombre de 1, de N, de 2, de matchs annulés, plus longue suite du même signe] (un match annulé coupe la suite).
   Seulement des chiffres : ni équipes, ni rapports. Jamais effacé. Clé = identifiant de grille du robot (lf8-AAAA-MM-JJ-numéro).
   Grille pas finie (un résultat manquant), résultat inconnu ou grille annulée : pas comptée. */
function compter(ancien, grilles) {
  const out = { ...(ancien || {}) }; let nouvelles = 0;
  (grilles || []).forEach(x => {
    const m = /^lotofoot(7|8|12|15)$/.exec(x && x.product && x.product.deeplink || '');
    if (!m || x.drawCancelled || !x.endValidationDate) return;
    const r = (x.events || []).map(e => RESULTATS[e && e.result]);
    if (r.length !== +m[1] || r.some(v => !v)) return;
    const k = `lf${m[1]}-${jourParis(x.endValidationDate)}-${x.gridNumber}`;
    if (out[k]) return;
    const c = s => r.filter(v => v === s).length; let su = 0, cur = 0, p = null;
    r.forEach(v => { cur = v === p && v !== 'A' ? cur + 1 : (v === 'A' ? 0 : 1); p = v; if (cur > su) su = cur; });
    out[k] = [c('1'), c('N'), c('2'), c('A'), su]; nouvelles++;
  });
  return { grilles: out, nouvelles };
}

async function telecharger(url) {
  const r = await fetch(url, { headers: { 'accept': 'text/html', 'accept-language': 'fr-FR,fr;q=0.9' }, redirect: 'follow' });
  const html = await r.text();
  if (!r.ok) throw new Error(`le site FDJ a répondu ${r.status} pour ${url}` + (r.status === 403 ? ' (accès refusé : sans doute la protection anti-robots)' : ''));
  return html;
}

async function principal() {
  const essai = process.argv.includes('--essai'), CFG = lireConfig(), FORM = CFG.FORMULES;
  if (!FORM) throw new Error('FORMULES absent de config.js');
  const lu = {}, erreurs = [];
  for (const [k, url] of Object.entries(PAGES)) {
    try { const p = lirePage(await telecharger(url)); lu[k] = p.grilles;
      if (p.incomplet && k === 'prochaines') erreurs.push(`page ${k} : ${p.incomplet} grilles annoncées, seule la première page (${p.grilles.length}) est lue`);
    } catch (e) { erreurs.push(`page ${k} : ${e.message}`); }
  }
  // Pages suivantes des résultats (chances des flash) : jusqu'à une page vide (8 au plus), relues à chaque passage.
  const plusTard = []; let pages = lu.resultats ? 1 : 0;
  if (lu.resultats) for (let k = 2; k <= PAGES_RESULTATS; k++) {
    let gr; try { await pause(1500); gr = lirePage(await telecharger(PAGES.resultats + '?page=' + k)).grilles; } catch (e) { break; }
    if (!gr.length) break;
    pages++; plusTard.push(...gr);
  }
  const histo = historique({}, [...(lu.resultats || []), ...plusTard], Date.now());
  if (essai) {
    console.log(`\n== matchs terminés lus pour les chances des flash : ${Object.keys(histo).length} (${pages} page(s) de résultats)`);
    const j = [];
    for (const k of Object.keys(PAGES)) {
      console.log(`\n== ${k} : ${lu[k] ? lu[k].length + ' grilles (tous jeux)' : 'ILLISIBLE'}`);
      (lu[k] || []).map(x => convertir(x, FORM, j)).filter(Boolean)
        .forEach(g => console.log(`${g.id}  clôture ${g.date} ${g.heure}  ${g.matchs.map(m => m.d + ' – ' + m.e).slice(0, 3).join(' | ')}…  résultats ${g.res.filter(Boolean).length}/${g.n}  rapports ${JSON.stringify(g.rapports)}`));
    }
    [...j, ...erreurs].forEach(t => console.log('! ' + t));
    const cpt = compter({}, [...(lu.resultats || []), ...plusTard]);
    console.log(`\n== compteur : ${cpt.nouvelles} grille(s) Loto Foot terminée(s) comptable(s) sur les pages lues`);
    console.log('\nEssai : rien n’a été écrit.');
    if (!lu.prochaines) process.exitCode = 1;
    return;
  }

  const db = await base(), meta = db.doc('meta/robot'), at = new Date().toISOString();
  if (!lu.prochaines && !lu.resultats) {
    await meta.set({ at, ok: false, message: erreurs.join(' ; ') });
    throw new Error(erreurs.join(' ; '));
  }
  const existants = {}; (await db.collection('grilles').get()).forEach(d => { existants[d.id] = d.data(); });
  const utilises = new Set();
  for (const col of ['pronos', 'flash']) (await db.collection(col).select().get()).forEach(d => { const m = /^(.*)_[A-Z]+$/.exec(d.id); if (m) utilises.add(m[1]); });
  const { ops, journal } = planifier({ existants, prochaines: lu.prochaines, resultats: [...(lu.resultats || []), ...plusTard], utilises, FORM,
    prix: CFG.PRIX_DEFAUT || 1, remplirResultats: CFG.ROBOT_RESULTATS !== false });
  const tous = { ...existants }; ops.forEach(o => { if (o.type === 'set') tous[o.id] = {}; });
  const nbProbas = ajouterProbas(ops, tous, histo, Date.now(), at);
  const b = db.batch();
  ops.forEach(o => { const r = db.doc('grilles/' + o.id); if (o.type === 'set') b.set(r, o.data); else if (o.type === 'update') b.update(r, o.data); else b.delete(r); });
  const compte = t => ops.filter(o => o.type === t).length, nh = Object.keys(histo).length;
  if ((await db.doc('meta/stats').get()).exists) b.delete(db.doc('meta/stats')); // ancien historique (05/12/2026) : plus gardé
  const cptDoc = db.doc('meta/compteur'), cptAvant = (await cptDoc.get()).data() || {};
  const cpt = compter(cptAvant.grilles, [...(lu.resultats || []), ...plusTard]);
  if (cpt.nouvelles) b.set(cptDoc, { grilles: cpt.grilles, maj: at, depuis: cptAvant.depuis || at });
  b.set(meta, { at, ok: erreurs.length === 0, message: erreurs.join(' ; '), nouvelles: compte('set'), majs: compte('update'), retirees: compte('delete'), matchs: nh });
  await b.commit();
  [...journal, ...erreurs.map(e => 'ERREUR ' + e)].forEach(t => console.log(t));
  console.log(`Compteur : ${cpt.nouvelles} grille(s) terminée(s) ajoutée(s), ${Object.keys(cpt.grilles).length} en tout.`);
  console.log(`Chances des flash : ${nbProbas} grille(s) recalculée(s), à partir de ${nh} matchs terminés lus sur le site.`);
  console.log(`Fini : ${compte('set')} nouvelle(s), ${compte('update')} mise(s) à jour, ${compte('delete')} retirée(s).`);
  // Ce que l'appli doit montrer dans « Grilles à venir » (grilles pas encore choisies, clôture pas passée)
  ops.forEach(o => { if (o.type === 'delete') delete tous[o.id]; else tous[o.id] = { ...(tous[o.id] || {}), ...o.data }; });
  const pasFinie = g => (g.cloture ? Date.parse(g.cloture) > Date.now() : String(g.date || '') >= new Date().toISOString().slice(0, 10));
  const avenir = Object.entries(tous).filter(([, g]) => g.choisie === false && pasFinie(g)).map(([id]) => id).sort();
  const choisies = Object.values(tous).filter(g => g.choisie !== false && pasFinie(g)).length; // nombre seulement : les choix du couple ne vont pas dans le compte rendu public
  console.log(`En base, à venir pas encore choisies (${avenir.length}) : ${avenir.join(', ') || 'aucune'} ; déjà choisies (dans le Bulletin) : ${choisies}.`);
  if (erreurs.length) process.exitCode = 1;
}

async function base() {
  const { initializeApp, getApps, cert } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
  if (!getApps().length) {
    if (process.env.FIRESTORE_EMULATOR_HOST) initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-prono' });
    else {
      const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
      if (!sa) throw new Error('secret FIREBASE_SERVICE_ACCOUNT absent (GitHub → Settings → Secrets and variables → Actions)');
      let cle; try { cle = JSON.parse(sa); } catch (e) { throw new Error('le secret FIREBASE_SERVICE_ACCOUNT n’est pas le contenu complet du fichier .json de la clé'); }
      initializeApp({ credential: cert(cle) });
    }
  }
  return getFirestore();
}

module.exports = { GARDE_JOURS, compter, lirePage, convertir, planifier, historique, forme, probasMatchs, ajouterProbas, lireConfig, jourParis, heureParis, principal };
if (require.main === module) principal().catch(e => { console.error('ERREUR ' + e.message); process.exit(1); });
