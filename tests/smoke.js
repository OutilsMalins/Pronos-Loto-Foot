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
    const { calc, legal } = window.__prono;
    const g = { res: ['1', 'N', '2', '1', 'A', '2', '1', 'N'], r8: 100, r7: 10 };
    const a = calc(['1', 'N', '2', '1', '2', '2', '1', 'N'], g, 1);           // tout bon (match 5 annulé)
    const b = calc(['1N', 'N', '2', '1', '1N2', '2', '1', '2'], g, 1);        // 1 double + 1 triple, 1 faux
    return { legal: [legal(2, 2), legal(3, 2), legal(5, 0), legal(6, 0), legal(0, 3), legal(1, 3)], a, b };
  }));
  check(JSON.stringify(r.legal) === JSON.stringify([true, false, true, false, true, false]), 'grilles autorisées FDJ (2D+2T oui, 3D+2T non, 5D oui, 6D non, 3T oui, 1D+3T non)');
  check(r.a.n8 === 1 && r.a.hits === 8 && r.a.gain === 100, 'match annulé compté bon : 1 ligne à 8 bons, 100 €');
  check(r.b.comb === 6 && r.b.mise === 6 && r.b.n8 === 0 && r.b.n7 === 3 && r.b.gain === 30, '1 double + 1 triple = 6 € ; match 8 faux, double à moitié bon → 3 lignes à 7 bons = 30 €');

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
  await page.fill('#r8', '250'); await page.press('#r8', 'Tab');
  await page.fill('#r7', '12,5'); await page.press('#r7', 'Tab'); await wait(500);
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
