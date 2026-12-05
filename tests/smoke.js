// Test de l'appli en mode « aperçu » (sans Firebase), dans Chromium (Playwright).
// Lancer : node tests/smoke.js   (captures dans tests/captures/)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?apercu';
const OUT = path.join(__dirname, 'captures');
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, ko = 0;
const check = (cond, msg) => { if (cond) { ok++; console.log('  ok  ' + msg); } else { ko++; console.log('  ÉCHEC ' + msg); } };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text()) && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  const S = () => page.evaluate(() => window.__prono.S);
  const wait = (ms = 120) => page.waitForTimeout(ms);

  console.log('Calculs');
  const r = await page.goto(URL).then(() => page.evaluate(() => {
    const { calc, legal, FORM, estL2 } = window.__prono;
    const g = { res: ['1', 'N', '2', '1', 'A', '2', '1', 'N'], r8: 100, r7: 10 };   // ancienne grille (r8 / r7, sans « formule »)
    const a = calc(['1', 'N', '2', '1', '2', '2', '1', 'N'], g, 1);           // tout bon (match 5 annulé)
    const b = calc(['1N', 'N', '2', '1', '1N2', '2', '1', '2'], g, 1);        // 1 double + 1 triple, 1 faux
    // Loto Foot 15 : rangs 15 à 12 ; 1 double faux à moitié + 1 match faux
    const g15 = { formule: 'lf15', res: Array(15).fill('1'), rapports: { 15: 1000, 14: 50, 13: 5, 12: 1 } };
    const c15 = Array(15).fill('1'); c15[0] = '1N'; c15[1] = '2';
    const e = calc(c15, g15, 1);
    const f12 = FORM.lf12, f7 = FORM.lf7;
    return { legal: [legal(2, 2), legal(3, 2), legal(5, 0), legal(6, 0), legal(0, 3), legal(1, 3)], a, b, e,
      lf: [legal(8, 0, f12), legal(9, 0, f12), legal(2, 4, f12), legal(0, 6, f12), legal(4, 0, f7), legal(5, 0, f7)],
      l2: [estL2('AS Saint-Etienne'), estL2('Red Star FC'), estL2('Lyon'), estL2('Cadeau'), estL2('Stade Lavallois')] };
  }));
  check(JSON.stringify(r.legal) === JSON.stringify([true, false, true, false, true, false]), 'grilles autorisées FDJ (2D+2T oui, 3D+2T non, 5D oui, 6D non, 3T oui, 1D+3T non)');
  check(r.a.rg[8] === 1 && r.a.hits === 8 && r.a.gain === 100, 'match annulé compté bon : 1 ligne à 8 bons, 100 €');
  check(r.b.comb === 6 && r.b.mise === 6 && r.b.rg[8] === 0 && r.b.rg[7] === 3 && r.b.gain === 30, '1 double + 1 triple = 6 € ; match 8 faux, double à moitié bon → 3 lignes à 7 bons = 30 €');

  check(r.e.n === 15 && r.e.comb === 2 && r.e.rg[15] === 0 && r.e.rg[14] === 1 && r.e.rg[13] === 1 && r.e.gain === 55, 'Loto Foot 15 : 1 double + 1 faux → 1 ligne à 14 bons, 1 à 13 bons = 55 €');
  check(JSON.stringify(r.lf) === JSON.stringify([true, false, true, false, true, false]), 'grilles autorisées LF12 (8D oui, 9D non, 4T+2D oui, 6T non) et LF7 (4D oui, 5D non)');
  check(JSON.stringify(r.l2) === JSON.stringify([true, true, false, false, true]), 'clubs de Ligue 2 reconnus (alias, sans accents, mot entier)');

  console.log('Bulletin (Tani)');
  await page.evaluate(() => localStorage.clear()); await page.reload(); await wait(200);
  check(await page.locator('text=Aperçu').first().isVisible(), 'bandeau « Aperçu » affiché');
  await page.click('[data-act=exemple]'); await wait();
  const gid = Object.keys((await S()).g)[0];
  check(/^lf8-\d{4}-\d{2}-\d{2}$/.test(gid), 'grille d’exemple créée : ' + gid);
  check(await page.locator('[data-act=valid][disabled]').count() === 1, '« Valider » désactivé tant que la grille n’est pas remplie');
  for (let i = 0; i < 8; i++) await page.click(`[data-pick="${i}"][data-k=TANI][data-s="1"]`);
  await page.click('[data-pick="0"][data-k=TANI][data-s="N"]'); // double sur le match 1
  await wait(500);
  check(await page.locator('.ft').innerText().then(t => /2 comb\./.test(t)), 'Tani : 2 combinaisons affichées');
  await page.screenshot({ path: path.join(OUT, 'tel-1-tani-remplit.png'), fullPage: true });
  await page.click('[data-act=valid]'); await wait(300);
  check(!!(await S()).v[gid + '_TANI'], 'grille de Tani validée');
  check(await page.locator('[data-pick][data-k=TANI]').count() === 0, 'grille de Tani verrouillée (plus de cases à toucher)');

  console.log('Bulletin (Julien) : la grille de Tani doit être cachée');
  await page.click('[data-me=JULIEN]'); await wait(300);
  const sj = await S();
  check(sj.p[gid + '_TANI'] && sj.p[gid + '_TANI'].cachee === true, 'les « règles » refusent à Julien la lecture de la grille de Tani');
  check(await page.locator('.hid').filter({ hasText: 'cachée' }).count() >= 8, 'colonne de Tani affichée « cachée »');
  for (let i = 0; i < 8; i++) await page.click(`[data-pick="${i}"][data-k=JULIEN][data-s="${i === 1 ? 'N' : '2'}"]`);
  await wait(500);
  await page.screenshot({ path: path.join(OUT, 'tel-2-julien-tani-cachee.png'), fullPage: true });
  await page.click('[data-act=valid]'); await wait(400);
  const sr = await S();
  check(Array.isArray(sr.p[gid + '_TANI'] && sr.p[gid + '_TANI'].c), 'les deux ont validé : la grille de Tani se dévoile chez Julien');
  check(await page.locator('[data-act=unvalid]').count() === 0, 'plus d’« Annuler ma validation » après le dévoilement');
  check(await page.locator('text=d’accord sur 0/8').count() === 1, 'compteur « d’accord sur 0/8 » (aucun prono identique)');

  console.log('Grille commune, résultats, rapports');
  await page.click('[data-copy=TANI]'); await wait(500);
  await page.click('[data-pay=PARTAGE]'); await wait();
  const res = ['1', '1', '1', '1', '1', '1', 'A', '2'];
  for (let i = 0; i < 8; i++) await page.click(`[data-res="${i}"][data-s="${res[i]}"]`);
  await page.fill('#rap8', '250'); await page.press('#rap8', 'Tab');
  await page.fill('#rap7', '12,5'); await page.press('#rap7', 'Tab'); await wait(500);
  const gr = (await S()).g[gid];
  check(gr.rapports && gr.rapports[8] === 250 && gr.rapports[7] === 12.5, 'rapports enregistrés par rang');
  const comText = await page.locator('.pk').nth(2).innerText();
  check(/8 bons : 0/.test(comText) && /7 bons : 1/.test(comText) && /\+10,5/.test(comText), 'grille commune : 0 ligne à 8 bons, 1 à 7 bons, bilan +10,50 € (2 € misés, 12,50 € gagnés)');
  check(await page.locator('.b.miss').count() > 0 && await page.locator('.b.hit').count() > 0, 'cases vertes (bon) et rouges (perdu) affichées');

  console.log('Loto Flash');
  await page.click('[data-act=fladd]'); await wait();
  const signes = ['1', 'N', '2', '1', '1', '2', '1', '2'];
  for (let i = 0; i < 8; i++) { await page.click(`[data-flp="${signes[i]}"]`); if (i === 2) await page.click('[data-flp="1"]'); await page.click('[data-act=flnext]'); }
  await wait(500);
  const fl = (await S()).f[gid + '_JULIEN'];
  check(fl && fl.lignes.length === 1 && fl.lignes[0].c[2] === '12', 'ligne flash de Julien enregistrée, avec un double au match 3');
  check(await page.locator('.fl8').first().innerText().then(t => /2 €/.test(t)), 'ligne flash avec un double : 2 €');
  await page.screenshot({ path: path.join(OUT, 'tel-3-commune-resultats-flash.png'), fullPage: true });

  await page.evaluate(() => { location.hash = '#rapports'; }); await wait(300);
  const titre = await page.locator('h2').first().innerText();
  check(/\+8,50 € au total sur 1 grille/.test(titre), 'Rapports : « ' + titre + ' » (commune +10,50 €, flash de Julien −2 €)');
  await page.screenshot({ path: path.join(OUT, 'tel-4-rapports.png'), fullPage: true });

  console.log('Grilles à venir');
  await page.evaluate(() => { location.hash = '#grilles'; }); await wait(300);
  await page.click('[data-act=exemplescat]'); await wait(300);
  check(await page.locator('.cat').count() === 3, '3 grilles d’exemple à venir (LF7, LF12, LF15)');
  check(await page.locator('.gc').filter({ hasText: 'Loto Foot 12' }).count() === 0, 'pas encore dans le Bulletin');
  await page.click('[data-catf=lf15]'); await wait();
  check(await page.locator('.cat').count() === 1, 'filtre LF15');
  check(await page.locator('.cat .cm li').count() === 15, '15 matchs listés');
  await page.screenshot({ path: path.join(OUT, 'tel-5-grilles-a-venir.png'), fullPage: true });
  await page.click('[data-catf=""]'); await wait();
  const g12 = await page.locator('.cat').filter({ hasText: 'Loto Foot 12' }).locator('[data-jouer]').getAttribute('data-jouer');
  await page.click(`[data-jouer="${g12}"]`); await wait(300);
  check(await page.evaluate(() => location.hash) === '#bulletin' && (await S()).g[g12].choisie === true, '« Jouer cette grille » : la grille LF12 passe dans le Bulletin');
  check(await page.locator('.mr').count() === 12, 'bulletin LF12 : 12 matchs');
  for (let i = 0; i < 12; i++) await page.click(`[data-pick="${i}"][data-k=JULIEN][data-s="1"]`);
  await wait(500);
  check(await page.locator('[data-act=valid]:not([disabled])').count() === 1, 'LF12 : « Valider » actif une fois les 12 matchs remplis');
  check(await page.locator('#rap12').count() === 1 && await page.locator('#rap9').count() === 1, 'LF12 : 4 rapports (12 à 9 bons)');
  await page.click('[data-act=fladd]'); await wait();
  for (let i = 0; i < 12; i++) { await page.click('[data-flp="2"]'); await page.click('[data-act=flnext]'); }
  await wait(500);
  const f12 = (await S()).f[g12 + '_JULIEN'];
  check(f12 && f12.lignes[0].c.length === 12 && f12.lignes[0].c[11] === '2', 'flash LF12 : ligne de 12 matchs');
  console.log('Flash automatiques');
  const fx = await page.evaluate(() => {
    const P = window.__prono, m = {};
    // historique fictif : « Fort » gagne tout, « Faible » perd tout, « Moyen » fait des nuls
    for (let i = 0; i < 12; i++) { m['a' + i] = ['2026-11-' + String(10 + i).padStart(2, '0'), 'Fort', 'X' + i, '1']; m['b' + i] = ['2026-11-' + String(10 + i).padStart(2, '0'), 'Y' + i, 'Faible', '1']; m['c' + i] = ['2026-11-' + String(10 + i).padStart(2, '0'), 'Moyen', 'Z' + i, 'N']; }
    P.setStats(null);
    const g = { formule: 'lf8', matchs: Array.from({ length: 8 }, () => ({ d: 'Fort', e: 'Faible' })) };
    const sans = P.probas(g)[0];
    P.setStats({ json: JSON.stringify(m) });
    const avec = P.probas(g)[0], inconnu = P.probas({ formule: 'lf8', matchs: [{ d: 'Inconnu', e: 'Autre' }] })[0];
    const part = mode => { let u = 0, t = 0; for (let k = 0; k < 200; k++) P.genFlash(g, mode).c.forEach(v => { t++; if (v === '1') u++; }); return u / t; };
    const ml = P.genFlash(g, 'malin'), ml15 = P.genFlash({ formule: 'lf15', matchs: Array.from({ length: 15 }, () => ({ d: 'Moyen', e: 'Fort' })) }, 'malin');
    const calc = P.calc(ml.c, { formule: 'lf8', res: Array(8).fill('') }, 1);
    return { sans, avec, inconnu, prudent: part('prudent'), audacieux: part('audacieux'), malin: ml.c.filter(v => v.length === 2).length, legal: calc.legal, mise: calc.mise, m15: ml15.c.filter(v => v.length === 2).length, pr: ml.pr };
  });
  check(Math.abs(fx.sans['1'] - 1 / 3) < 1e-9 && Math.abs(fx.sans.N - 1 / 3) < 1e-9, 'sans statistiques : 1 chance sur 3 pour chaque signe');
  check(fx.avec['1'] > 0.6 && fx.avec['2'] < 0.2, 'équipe en forme contre équipe qui perd tout : « 1 » nettement favori (' + Math.round(fx.avec['1'] * 100) + ' %)');
  check(fx.inconnu.nd === 0 && Math.abs(fx.inconnu['1'] + fx.inconnu.N + fx.inconnu['2'] - 1) < 1e-9, 'équipes inconnues : moyennes générales');
  check(fx.prudent > 0.85, 'Prudent : surtout le favori (' + Math.round(fx.prudent * 100) + ' % de « 1 »)');
  check(fx.audacieux < fx.avec['1'] - 0.25, 'Audacieux : bien plus de surprises que la probabilité (' + Math.round(fx.audacieux * 100) + ' % de « 1 » pour un favori à ' + Math.round(fx.avec['1'] * 100) + ' %)');
  check(fx.malin === 2 && fx.legal && fx.mise === 4 && fx.m15 === 3, 'Malin : 2 doubles en LF8 (4 €, grille autorisée), 3 en LF15');
  check(fx.pr > 0 && fx.pr < 1, 'chance estimée calculée');
  const avant = (await S()).f[g12 + '_JULIEN'].lignes.length;
  await page.click('[data-gen=prudent]'); await wait(500);
  const fl2 = (await S()).f[g12 + '_JULIEN'];
  check(fl2.lignes.length === avant + 1 && fl2.lignes[avant].mode === 'prudent' && fl2.lignes[avant].c.every(v => v.length === 1) && fl2.lignes[avant].c.length === 12, 'bouton « Prudent » : ligne de 12 matchs remplie toute seule');
  check(await page.locator('.fl8 .md').filter({ hasText: 'Flash Prudent' }).count() === 1, 'ligne marquée « Flash Prudent » avec sa chance estimée');
  await page.click('[data-gen=malin]'); await wait(500);
  check((await S()).f[g12 + '_JULIEN'].lignes[avant + 1].c.filter(v => v.length === 2).length === 3, 'bouton « Malin » en LF12 : 3 doubles');
  await page.click(`[data-fldel="${avant}"]`); await wait(500);
  const fl3 = (await S()).f[g12 + '_JULIEN'];
  check(fl3.lignes.length === avant + 1 && fl3.lignes[avant].mode === 'malin', 'supprimer une ligne garde le mode des autres');
  await page.screenshot({ path: path.join(OUT, 'tel-6-bulletin-lf12.png'), fullPage: true });
  await page.click('[data-act=new]'); await wait();
  await page.selectOption('#ff', 'lf15'); await wait();
  check(await page.locator('.mrf').count() === 15, 'grille à la main : la formule LF15 donne 15 matchs');

  console.log('Ordinateur (1280 px)');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { location.hash = '#bulletin'; }); await wait(300);
  await page.screenshot({ path: path.join(OUT, 'pc-1-bulletin.png'), fullPage: true });
  await page.evaluate(() => { location.hash = '#rapports'; }); await wait(300);
  await page.screenshot({ path: path.join(OUT, 'pc-2-rapports.png'), fullPage: true });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check(!overflow, 'pas de débordement horizontal (ordinateur)');
  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(`\n${ok} réussies, ${ko} échouées`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
