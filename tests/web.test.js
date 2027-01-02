/* Test de bout en bout : la vraie page + l'émulateur Firebase (comptes + base) + deux navigateurs (Tani et Julien).
   Usage : cd tests && npm install && npm run test:web
   Le SDK Firebase est servi depuis node_modules (pas d'accès à gstatic ici) ; le projet est remplacé par « demo-prono ». */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');

const ROOT = path.join(__dirname, '..'), PROJET = 'demo-prono';
const TANI = 'tani@exemple.invalid', JULIEN = 'julien@exemple.invalid';
let n = 0, ko = 0;
const verif = (nom, cond, detail) => { n++; if (!cond) ko++; console.log((cond ? 'ok    ' : 'ÉCHEC ') + nom + (cond || detail == null ? '' : ' — ' + detail)); };
const attendre = ms => new Promise(r => setTimeout(r, ms));
async function jusqua(fn, ms) { const t = Date.now(); while (Date.now() - t < (ms || 10000)) { try { if (await fn()) return true; } catch (e) {} await attendre(150); } return false; }

(async () => {
  const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  const env = await initializeTestEnvironment({ projectId: PROJET, firestore: { rules, host: '127.0.0.1', port: 8080 } });
  await env.clearFirestore();
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/' + PROJET + '/accounts', { method: 'DELETE' });

  const NM = path.join(__dirname, 'node_modules', 'firebase');
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    let f = u.startsWith('/sdk/') ? path.join(NM, u.slice(5)) : path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    let body = fs.readFileSync(f);
    if (u === '/config.js') body = body.toString().replace(/loto-foot-171b8/g, PROJET);
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(body);
  }).listen(5088);

  const browser = await chromium.launch();
  const erreurs = [];
  async function telephone(nom) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => { window.__PRONO_EMU = true; window.__PRONO_NOINTRO = true; window.__PRONO_SDK = '/sdk/'; });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(nom + ' : ' + e));
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|PERMISSION_DENIED|permission/i.test(m.text())) erreurs.push(nom + ' : ' + m.text()); });
    await p.goto('http://127.0.0.1:5088/');
    return p;
  }
  const S = p => p.evaluate(() => window.__prono.S);
  const phase = p => p.evaluate(() => window.__prono.phase);

  console.log('— Connexion');
  const t = await telephone('Tani'), j = await telephone('Julien');
  verif('écran « Se connecter avec Google »', await jusqua(async () => await t.locator('[data-act=login]').count() === 1));
  await t.evaluate(e => window.__prono.connexionTest(e), TANI);
  verif('Tani : connecté comme Tani tout seul (adresse de Tani), sans choix', await jusqua(async () => await t.evaluate(() => window.__prono.moi) === 'TANI' && await phase(t) === 'ok'));
  verif('… rien en haut de l’appli (ni nom ni « Changer »), pas d’écran « Qui es-tu ? »', (await t.locator('#me').innerText()).trim() === '' && await t.locator('#me button, [data-claim], [data-act=quit]').count() === 0);
  await j.evaluate(e => window.__prono.connexionTest(e), JULIEN);
  verif('Julien : connecté comme Julien tout seul (adresse de Julien)', await jusqua(async () => await j.evaluate(() => window.__prono.moi) === 'JULIEN' && await phase(j) === 'ok'));
  await attendre(1500);
  { let ok = false; await env.withSecurityRulesDisabled(async c => { const f = c.firestore(), a = await f.doc('joueurs/TANI').get(), b = await f.doc('joueurs/JULIEN').get(); ok = a.exists && b.exists && a.data().uid !== b.data().uid; });
    verif('… lien enregistré : joueurs/TANI et joueurs/JULIEN', ok); }

  const intrus = await telephone('Intrus');
  await intrus.evaluate(() => window.__prono.connexionTest('quelquun@exemple.invalid'));
  verif('autre compte Google : « Compte non autorisé »', await jusqua(async () => await phase(intrus) === 'refus'));
  await intrus.context().close();

  console.log('— Grille ajoutée par Tani, vue par Julien');
  await t.click('[data-act=new]');
  const demain = new Date(Date.now() + 864e5), DJ = demain.getFullYear() + '-' + String(demain.getMonth() + 1).padStart(2, '0') + '-' + String(demain.getDate()).padStart(2, '0');
  await t.fill('#fn', '172'); await t.fill('#fd', DJ); await t.fill('#fh', '19h55');
  const clubs = ['Nancy', 'Metz', 'Reims', 'Pau', 'Annecy', 'Red Star', 'Dijon', 'Dunkerque', 'Guingamp', 'Boulogne', 'Nantes', 'Rodez', 'Laval', 'Sochaux', 'Clermont', 'Grenoble'];
  for (let i = 0; i < 8; i++) { await t.fill('#fa' + i, clubs[2 * i]); await t.fill('#fb' + i, clubs[2 * i + 1]); }
  await t.click('[data-act=create]');
  const G = 'lf8-' + DJ;
  verif('Julien voit la grille n°172 apparaître', await jusqua(async () => await j.locator('.cat.choisie').filter({ hasText: 'n°172' }).count() === 1));
  await j.click('[data-sel="' + G + '"]');

  console.log('— Grilles perso cachées');
  for (let i = 0; i < 8; i++) await t.click(`[data-pick="${i}"][data-k=TANI][data-s="1"]`);
  await t.click('[data-act=valid]');
  verif('Tani a validé', await jusqua(async () => !!(await S(j)).v[G + '_TANI']));
  verif('chez Julien, la grille de Tani est REFUSÉE par Firestore (cachée)', await jusqua(async () => { const x = (await S(j)).p[G + '_TANI']; return x && x.cachee === true; }));
  verif('chez Julien, colonne de Tani « cachée »', await j.locator('.hid').filter({ hasText: 'cachée' }).count() >= 8);
  for (let i = 0; i < 8; i++) await j.click(`[data-pick="${i}"][data-k=JULIEN][data-s="${i < 4 ? '1' : '2'}"]`);
  verif('chez Tani, la grille de Julien est cachée', await jusqua(async () => { const x = (await S(t)).p[G + '_JULIEN']; return x && x.cachee === true; }));
  await j.click('[data-act=valid]');
  verif('dévoilement chez Julien : il lit la grille de Tani', await jusqua(async () => { const x = (await S(j)).p[G + '_TANI']; return x && Array.isArray(x.c) && x.c[0] === '1'; }));
  verif('dévoilement chez Tani : elle lit la grille de Julien', await jusqua(async () => { const x = (await S(t)).p[G + '_JULIEN']; return x && Array.isArray(x.c) && x.c[7] === '2'; }));
  verif('compteur « d’accord sur 4/8 »', await jusqua(async () => await t.locator('text=d’accord sur 4/8').count() === 1));
  // 31/12/2026 : « pouvoir modifier même après » la double validation
  await t.click('[data-act=unvalid]');
  verif('Tani modifie après le dévoilement : la grille de Tani redevient cachée à l’écran de Julien', await jusqua(async () => await j.locator('.seg .hid').count() >= 8 && !(await j.locator('text=d’accord sur').count())));
  verif('… et celle de Julien à l’écran de Tani, qui peut de nouveau cocher', await jusqua(async () => await t.locator('.seg .hid').count() >= 8 && await t.locator('[data-act=valid]').count() === 1));
  await t.click('[data-act=valid]');
  verif('Tani revalide : Julien relit sa grille', await jusqua(async () => { const x = (await S(j)).p[G + '_TANI']; return x && Array.isArray(x.c) && x.c[0] === '1'; }));
  verif('… et Tani relit celle de Julien', await jusqua(async () => { const x = (await S(t)).p[G + '_JULIEN']; return x && Array.isArray(x.c) && x.c[7] === '2'; }));

  console.log('— Grille commune, résultats, flash');
  await t.click('[data-copy=JULIEN]');
  verif('Julien voit la grille commune de Tani', await jusqua(async () => { const x = (await S(j)).p[G + '_COMMUNE']; return x && x.c && x.c[7] === '2'; }));
  await j.evaluate(() => { location.hash = '#ajouer'; });
  await j.click(`[data-aj=cpay][data-g="${G}"][data-v=JULIEN]`);
  await j.evaluate(() => { location.hash = '#grille'; });
  await j.click('[data-vue=pronos]');
  await j.click('[data-res="0"][data-s="1"]');
  verif('Tani voit le payeur et le 1er résultat', await jusqua(async () => { const g = (await S(t)).g[G]; return g && g.payeur === 'JULIEN' && g.res[0] === '1'; }));
  await t.click('[data-vue=flash]');
  await t.click('[data-act=fladd]');
  for (let i = 0; i < 8; i++) { await t.click('[data-flp="N"]'); await t.click('[data-act=flnext]'); }
  verif('Loto Flash à deux : Julien voit la ligne ajoutée par Tani (dans la grille)', await jusqua(async () => { const f = ((await S(j)).g[G] || {}).flashC; return f && f.lignes.length === 1 && f.lignes[0].c[7] === 'N'; }));
  await t.evaluate(() => { location.hash = '#ajouer'; });
  await t.locator(`[data-aj=fjoue][data-g="${G}"][data-v=PARTAGE]`).click();
  verif('Tani marque les Loto Flash joués, moitié chacun (onglet À jouer) : accepté par la base, Julien le voit', await jusqua(async () => { const f = ((await S(j)).g[G] || {}).flashC; return f && f.etat === 'joue' && f.payeur === 'PARTAGE' && f.joueLe > 0; }));
  await t.screenshot({ path: path.join(__dirname, 'captures', 'web-tani.png'), fullPage: true }).catch(() => {});

  console.log('— Rechargement : les données restent');
  await j.reload();
  verif('après rechargement, Julien est toujours connecté comme Julien', await jusqua(async () => await j.evaluate(() => window.__prono.moi) === 'JULIEN' && await phase(j) === 'ok', 15000));
  verif('… et retrouve la grille et la commune', await jusqua(async () => { const s = await S(j); return s.g[G] && s.p[G + '_COMMUNE'] && s.p[G + '_COMMUNE'].c; }, 15000));

  console.log('— Grilles à venir (écrites par le robot)');
  const GF = 'lf12-2030-01-05-108';
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    await f.doc('grilles/' + GF).set({ formule: 'lf12', numero: '108', fdj: 108, date: '2030-01-05', heure: '14h55', cloture: '2030-01-05T13:55:00.000Z',
      matchs: Array.from({ length: 12 }, (_, i) => ({ d: i < 7 ? 'Metz' : 'Équipe ' + i, e: i < 7 ? 'Reims' : 'Autre ' + i })), res: Array(12).fill(''), prix: 1, rapports: {}, payeur: '', choisie: false, source: 'fdj' });
    await f.doc('meta/robot').set({ at: new Date().toISOString(), ok: true, message: '' });
  });
  await t.evaluate(() => { location.hash = '#grilles'; });
  verif('Tani voit la grille LF12 dans « Grilles à venir »', await jusqua(async () => await t.locator('.cat').filter({ hasText: 'Loto Foot 12 n°108' }).count() === 1));
  verif('… avec la date de la dernière récupération', await jusqua(async () => (await t.locator('#app').innerText()).includes('Dernière récupération sur le site FDJ')));
  await j.evaluate(() => { location.hash = '#preparer'; });
  await j.locator('.cat').filter({ hasText: 'Loto Foot 12 n°108' }).waitFor();
  verif('… pas encore dans les grilles de Julien', await j.locator('.cat.choisie').filter({ hasText: 'Loto Foot 12 n°108' }).count() === 0);
  await t.evaluate(() => { location.hash = '#parametres'; });
  verif('Paramètres : compte de Tani, dernière récupération, « Relire les grilles »', await jusqua(async () => { const x = await t.locator('#app').innerText(); return x.includes('Connecté : Tani') && x.includes('Dernière récupération sur le site FDJ') && await t.locator('[data-act=relire]:not([disabled])').count() === 1; }));
  verif('… et ce que le téléphone a reçu : la grille la plus lointaine, venue de la base', await jusqua(async () => /la plus lointaine : Loto Foot 12 n°108/.test(await t.locator('#app').innerText()) && /depuis la base/.test(await t.locator('#app').innerText())));
  await t.click('[data-act=relire]');
  verif('… « Relire » : la grille LF12 est toujours là', await jusqua(async () => { const s = await S(t); return !!(s.g[GF]); }));
  await t.evaluate(() => { location.hash = '#grilles'; });
  await t.locator(`[data-jouer="${GF}"]`).waitFor();
  await t.click(`[data-jouer="${GF}"]`);
  verif('Tani la choisit : elle passe dans les grilles de Julien', await jusqua(async () => await j.locator('.cat.choisie').filter({ hasText: 'Loto Foot 12 n°108' }).count() === 1));
  await j.click(`[data-sel="${GF}"]`);
  verif('bulletin LF12 chez Julien : 12 matchs, 7/12 de Ligue 2', await jusqua(async () => await j.locator('.mr').count() === 12 && (await j.locator('.gh .sub').first().innerText()).includes('7/12 matchs de Ligue 2')));
  for (let i = 0; i < 12; i++) await j.click(`[data-pick="${i}"][data-k=JULIEN][data-s="N"]`);
  verif('grille perso de 12 matchs enregistrée (acceptée par les règles)', await jusqua(async () => { let ok = false; await env.withSecurityRulesDisabled(async c => { const d = await c.firestore().doc('pronos/' + GF + '_JULIEN').get(); ok = d.exists && d.data().c.length === 12 && d.data().c[11] === 'N'; }); return ok; }));

  console.log('— Suppression de la grille par Julien');
  await j.evaluate(() => { location.hash = '#preparer'; });
  await j.click('[data-sel="' + G + '"]');
  await j.click('[data-act=del]'); await j.click('[data-act=delok]');
  verif('la grille disparaît chez Tani', await jusqua(async () => !(await S(t)).g[G]));
  let restes = -1;
  await jusqua(async () => {
    await env.withSecurityRulesDisabled(async c => {
      const f = c.firestore(); restes = 0;
      for (const col of ['pronos', 'valid', 'flash']) (await f.collection(col).get()).forEach(d => { if (d.id.startsWith(G + '_')) restes++; });
    });
    return restes === 0;
  });
  verif('pronos, validations et flash effacés aussi', restes === 0, restes + ' document(s) restant(s)');

  console.log('— Changer de joueur : impossible');
  await j.evaluate(() => { location.hash = '#parametres'; });
  verif('Paramètres : « Connecté : Julien », « Se déconnecter », pas de « Changer de joueur »', await jusqua(async () => { const x = await j.locator('#app').innerText(); return /Connecté : Julien/.test(x) && /impossible de passer de Tani à Julien/.test(x) && await j.locator('#app [data-act=logout]').count() === 1 && await j.locator('[data-act=quit]').count() === 0; }));

  await j.click('#app [data-act=logout]');
  verif('« Se déconnecter » : retour à « Se connecter avec Google »', await jusqua(async () => await j.locator('[data-act=login]').count() === 1 && (await j.locator('#me').innerText()).trim() === ''));

  verif('aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '));
  await browser.close(); srv.close(); await env.cleanup();
  console.log(`\n${n - ko} réussies, ${ko} échouées`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
