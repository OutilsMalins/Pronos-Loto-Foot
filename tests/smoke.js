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
  await ctx.addInitScript(() => { window.__PRONO_NOINTRO = true; }); // l'animation de lancement cacherait l'appli 5 s
  const page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text()) && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  const S = () => page.evaluate(() => window.__prono.S);
  const FC = async gid => ((await S()).g[gid] || {}).flashC; // Loto Flash à deux (01/01/2027)
  const wait = (ms = 120) => page.waitForTimeout(ms);
  const vueTab = async k => { await page.click(`[data-vue=${k}]`); await wait(); };   // onglets d'une grille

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
  check(await page.locator('.apercu').first().isVisible() && /fictives/.test(await page.locator('.apercu').first().innerText()), 'bandeau rouge « Mode APERÇU », grilles fictives');
  check(!/apercu/.test(await page.locator('.apercu a').getAttribute('href')), 'lien « Ouvrir la vraie appli » sans « ?apercu »');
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
  check(await page.locator('[data-act=unvalid]').count() === 1, '« Modifier mes pronos » toujours là après le dévoilement (31/12/2026)');
  check(await page.locator('text=d’accord sur 0/8').count() === 1, 'compteur « d’accord sur 0/8 » (aucun prono identique)');

  check(await page.locator('#app button.lien[data-vue=pct]').count() >= 1, 'après le dévoilement : lien vers l’onglet Pourcentages pour la grille commune');
  { const u = (await page.locator('.card', { hasText: 'Vos pronos en commun' }).innerText()).replace(/\s+/g, ' ');
    check(await page.locator('[data-act=comunion][disabled]').count() === 1 && /0 match sur 8/.test(u) && /la FDJ refuse/.test(u), '« Réunir nos pronos dans la grille commune » : 0 match d’accord sur 8 → trop de doubles et triples, refusé par la FDJ : bouton désactivé, explication'); }
  check(await page.locator('.ong [data-vue]').count() === 3 && await page.locator('.ong [data-vue=pct]').count() === 1, 'Préparer : 3 onglets dans la grille (Pronos, Pourcent., Loto Flash)');
  const cm = await page.evaluate(() => {
    const P = window.__prono, S = P.S, g = { id: 'lf7-test', formule: 'lf7' };
    S.f['lf7-test_TANI'] = { pp: [{ '1': 80, N: 20, '2': '' }, { '1': 50, N: 50, '2': 0 }, {}, {}, {}, {}, {}] };
    S.f['lf7-test_JULIEN'] = { pp: [{ '1': 60, N: 0, '2': 40 }, { '1': '', N: '', '2': '' }, { '1': 1, N: 1, '2': 2 }, {}, {}, {}, {}] };
    const C = P.ppCommun(g), l = P.grillesPerso(C, 1, 0, 0).lignes[0];
    delete S.f['lf7-test_TANI']; delete S.f['lf7-test_JULIEN'];
    const r = x => [x['1'], x.N, x['2']].map(v => Math.round(v * 100)).join('/');
    return { m0: r(C[0]), m1: r(C[1]), m2: r(C[2]), m3: r(C[3]), l: l.c.slice(0, 3).join('') };
  });
  check(cm.m0 === '70/10/20', 'pourcentages en commun : moyenne des deux (Tani 80/20/0 + Julien 60/0/40 → 70/10/20)');
  check(cm.m1 === '50/50/0' && cm.m2 === '25/25/50' && cm.m3 === '33/33/33', '… un seul a rempli : ses chiffres ; personne : 1 chance sur 3');
  check(cm.l === '112' || cm.l === 'N12', 'grille commune calculée sur les pourcentages en commun (' + cm.l + ')');

  console.log('Grille commune, résultats, rapports');
  await page.click('[data-copy=TANI]'); await wait(500);
  await page.evaluate(() => { location.hash = '#ajouer'; }); await wait(300);
  check(await page.locator('#taj[aria-current=page]').count() === 1 && await page.locator(`[data-aj=cpay][data-g="${gid}"]`).count() === 3, 'À jouer : grille commune prête, « Je l’ai jouée, payée par » Tani / Julien / Moitié chacun');
  check(await page.locator('#ajNb').innerText() === '1', 'pastille « À jouer » : 1 chose à jouer');
  await page.screenshot({ path: path.join(OUT, 'tel-3a-a-jouer.png'), fullPage: true });
  await page.click(`[data-aj=cpay][data-g="${gid}"][data-v=PARTAGE]`); await wait(400);
  check((await S()).g[gid].payeur === 'PARTAGE' && await page.locator(`.aj-c [data-g="${gid}"]`).count() === 0 && await page.locator('#ajNb').isHidden(), 'commune marquée jouée (moitié chacun) : partie de « À jouer », plus rien à jouer');
  await page.evaluate(() => { location.hash = '#jeux'; }); await wait(300);
  check(/Grilles jouées ensemble/.test(await page.locator('#app').innerText()) && await page.locator(`[data-aj=cann][data-g="${gid}"]`).count() === 1, 'marquée jouée : dans « Mes jeux », avec « Annuler « joué » »');
  await page.click(`[data-aj=cann][data-g="${gid}"]`); await wait(300);
  await page.evaluate(() => { location.hash = '#ajouer'; }); await wait(300);
  check(!(await S()).g[gid].payeur && await page.locator(`[data-aj=cpay][data-g="${gid}"]`).count() === 3, '« Annuler » : de nouveau à jouer');
  await page.click(`[data-aj=cpay][data-g="${gid}"][data-v=PARTAGE]`); await wait(400);
  await page.evaluate(() => { location.hash = '#grille'; }); await wait(300);
  await vueTab('pronos');
  const res = ['1', '1', '1', '1', '1', '1', 'A', '2'];
  for (let i = 0; i < 8; i++) await page.click(`[data-res="${i}"][data-s="${res[i]}"]`);
  check(await page.locator('[data-vue=mise]').count() === 0 && await page.locator('[data-act=del]').count() === 1, 'plus d’onglet « Infos » (02/01/2027) ; « Supprimer la grille » en bas de l’écran');
  await page.evaluate(() => { location.hash = '#jeux'; }); await wait(300);
  await page.locator('details.ppd', { hasText: 'Rapports FDJ' }).locator('summary').click();
  await page.fill('#rap8', '250'); await page.press('#rap8', 'Tab');
  await page.fill('#rap7', '12,5'); await page.press('#rap7', 'Tab'); await wait(500);
  const gr = (await S()).g[gid];
  check(gr.rapports && gr.rapports[8] === 250 && gr.rapports[7] === 12.5, 'rapports enregistrés par rang (Mes jeux)');
  const comText = (await page.locator('.card', { hasText: 'Bilan de ce Loto' }).innerText()).replace(/\s+/g, ' ');
  check(/Misé 2 €/.test(comText) && /Gagné 12,50 €/.test(comText) && /\+10,50 €/.test(comText), 'Mes jeux : bilan +10,50 € (2 € misés, 12,50 € gagnés : 1 ligne à 7 bons)');
  await page.evaluate(() => { location.hash = '#grille'; }); await wait(300);
  await vueTab('pronos');
  check(await page.locator('.b.miss').count() > 0 && await page.locator('.b.hit').count() > 0, 'cases vertes (bon) et rouges (perdu) affichées');

  console.log('Loto Flash');
  await vueTab('flash');
  await page.click('[data-act=fladd]'); await wait();
  const signes = ['1', 'N', '2', '1', '1', '2', '1', '2'];
  for (let i = 0; i < 8; i++) { await page.click(`[data-flp="${signes[i]}"]`); if (i === 2) await page.click('[data-flp="1"]'); await page.click('[data-act=flnext]'); }
  await wait(500);
  const fl = await FC(gid);
  check(fl && fl.lignes.length === 1 && fl.lignes[0].c[2] === '12', 'ligne flash enregistrée (Loto Flash à deux, dans la grille), avec un double au match 3');
  check(await page.locator('.fl8').first().innerText().then(t => /2 €/.test(t)), 'ligne flash avec un double : 2 €');
  await page.screenshot({ path: path.join(OUT, 'tel-3-commune-resultats-flash.png'), fullPage: true });

  check(/Pas encore joués/.test(await page.locator('.fval').innerText()) && fl.etat === 'brouillon', 'flash pas encore joués : message, et lien vers « À jouer »');
  await page.evaluate(() => { location.hash = '#rapports'; }); await wait(300);
  check(/\+10,50 € au total sur 1 grille/.test(await page.locator('h2').first().innerText()), 'flash pas joués : pas comptés dans les Bilans (+10,50 €)');
  await page.click('#taj'); await wait(300);
  check(await page.locator(`[data-aj=fjoue][data-g="${gid}"]`).count() === 3 && /Joués \(2 €\), payés par/.test(await page.locator('#app').innerText()) && !/Flash de (Tani|Julien)|Mes Loto Flash/.test(await page.locator('#app').innerText()), 'À jouer : Loto Flash à deux, « Joués (2 €), payés par » Tani / Julien / Moitié chacun (plus de « flash de Tani / Julien »)');
  await page.click(`[data-aj=fnon][data-g="${gid}"]`); await wait(300);
  check((await FC(gid)).etat === 'nonjoue' && await page.locator(`.aj-c [data-g="${gid}"]`).count() === 0, '« On ne les joue pas » : flash pas joués, le Loto quitte « À jouer » (commune déjà jouée)');
  await page.evaluate(() => { location.hash = '#grille'; }); await wait(300); await vueTab('flash');
  await page.click('[data-act=flmod]'); await wait(300);
  await page.evaluate(() => { location.hash = '#ajouer'; }); await wait(300);
  await page.click(`[data-aj=fjoue][data-g="${gid}"][data-v=JULIEN]`); await wait(500);
  check((await FC(gid)).etat === 'joue' && (await FC(gid)).payeur === 'JULIEN' && await page.locator(`.aj-c [data-g="${gid}"]`).count() === 0, '« Joués, payés par Julien » : flash joués, le Loto part de « À jouer »');
  await page.evaluate(() => { location.hash = '#jeux'; }); await wait(300);
  check(/Loto Flash/.test(await page.locator('#app').innerText()) && /payé par Julien/.test(await page.locator('#app').innerText()) && await page.locator(`[data-aj=fann][data-g="${gid}"]`).count() === 1, '… et il est dans « Mes jeux » (Loto Flash payés par Julien, « Annuler « joué » »)');
  await page.screenshot({ path: path.join(OUT, 'tel-3b-a-jouer-fait.png'), fullPage: true });
  await page.evaluate(() => { location.hash = '#grille'; }); await wait(300);
  check(/Vos flash sont joués/.test(await page.locator('.fval').innerText()) && await page.locator('[data-fl]').count() === 0 && await page.locator('#ppN').count() === 0, 'Préparer → Loto Flash : joués, plus modifiables (ni génération)');
  await page.evaluate(() => { location.hash = '#rapports'; }); await wait(300);
  const titre = await page.locator('h2').first().innerText();
  check(/\+8,50 € au total sur 1 grille/.test(titre), 'Rapports : « ' + titre + ' » (commune +10,50 €, flash −2 €)');
  { const t = await page.locator('#app').innerText(); check(!/Flash de (Tani|Julien)|Meilleure ligne flash|Flash T \/ J/.test(t) && /Qui a payé/.test(t) && /Loto Flash/.test(t), 'Bilans à deux : postes « Grilles jouées ensemble » et « Loto Flash », « Qui a payé », plus de flash de Tani / Julien'); }
  await page.screenshot({ path: path.join(OUT, 'tel-4-rapports.png'), fullPage: true });

  await page.evaluate(() => { location.hash = '#grille'; }); await wait(300); await vueTab('flash');
  check(await page.locator('#scanFile').count() === 1, 'Loto Flash joués : le scan d’un ticket reste possible');
  await page.evaluate(() => { location.hash = '#preparer'; }); await wait(300);
  check(await page.locator('.scanIn').count() === 1 && /Un ticket joué sans l’appli/.test(await page.locator('#app').innerText()), 'Préparer : « Un ticket joué sans l’appli ? » avec « Scanner un ticket du PMU »');
  await page.evaluate(() => { location.hash = '#jeux'; }); await wait(300);
  check(await page.locator('.scanIn').count() === 1, 'Mes jeux : « Ajouter un ticket joué sans l’appli (scanner) »');
  console.log('Onglets');
  check(await page.locator('.tabs a').count() === 5 && await page.locator('.tabs a svg').count() === 5 && (await page.locator('.tabs').innerText()).replace(/\s+/g, ' ').trim() === 'Préparer À jouer Mes jeux Bilans Paramètres', 'barre de 5 onglets : Préparer, À jouer, Mes jeux, Bilans, Paramètres');
  await page.click('#tje'); await wait(300);
  const mj = await page.locator('#app').innerText();
  check(await page.locator(`.rail [data-sel="${gid}"]`).count() === 1 && await page.locator('#app .ong').count() === 0 && /Grilles jouées ensemble/.test(mj) && /Bilan de ce Loto/.test(mj) && /Résultats/.test(mj) && !/Grille de Tani|Grille de Julien/.test(mj), 'Mes jeux : la grille jouée, seulement ce qui est joué (grilles jouées ensemble, flash joués), bilan et résultats ; plus les pronos perso');
  await page.screenshot({ path: path.join(OUT, 'tel-4b-mes-jeux.png'), fullPage: true });
  await page.click('#tpr'); await wait(300);
  const barre = await page.locator('.tabs').boundingBox();
  check(barre && barre.y + barre.height >= 844 - 2, 'téléphone : barre d’onglets en bas de l’écran');
  check(await page.locator('.brand .ballon').innerText() === '⚽', 'logo : l’émoji ballon dans l’en-tête');

  console.log('Grilles à venir');
  await page.evaluate(() => { location.hash = '#grilles'; }); await wait(300);
  await page.click('[data-act=exemplescat]'); await wait(300);
  check(await page.locator('.cat:not(.choisie)').count() === 3 && await page.locator('.cat.choisie').count() === 1, '3 grilles d’exemple à venir (LF7, LF12, LF15) + la grille déjà dans le Bulletin');
  check(await page.locator('.cat .fictif').count() === 4, 'chaque grille d’exemple marquée « Exemple fictif »');
  check(await page.locator('.cat.choisie').filter({ hasText: 'Loto Foot 12' }).count() === 0, 'pas encore choisie');
  const c12a = page.locator('.cat').filter({ hasText: 'Loto Foot 12' });
  check(await c12a.locator('.pm li').count() === 12 && /Validation avant/.test(await c12a.innerText()) && (await c12a.locator('[data-jouer]').innerText()).trim() === 'Préparer LF 12', 'Préparer : la grille LF12 avec ses 12 matchs, « Validation avant … » et le bouton « Préparer LF 12 »');
  check(await page.locator('.card').filter({ hasText: 'Grille pas dans la liste ?' }).locator('[data-act=new]').count() === 1, 'Préparer : « + Ajouter une grille à la main » (mode manuel)');
  await page.click('[data-catf=lf15]'); await wait();
  check(await page.locator('.cat').count() === 1, 'filtre LF15');
  check(await page.locator('.cat .pm li').count() === 15, '15 matchs listés');
  await page.screenshot({ path: path.join(OUT, 'tel-5-grilles-a-venir.png'), fullPage: true });
  await page.click('[data-catf=""]'); await wait();
  const g12 = await page.locator('.cat').filter({ hasText: 'Loto Foot 12' }).locator('[data-jouer]').getAttribute('data-jouer');
  await page.click(`[data-jouer="${g12}"]`); await wait(300);
  check(await page.evaluate(() => location.hash) === '#grille' && (await S()).g[g12].choisie === true && await page.locator('.mr').count() === 12, '« Préparer LF 12 » : la grille est choisie et s’ouvre (12 matchs à pronostiquer)');
  await page.evaluate(() => { location.hash = '#grilles'; }); await wait(300);
  const c12 = page.locator('.cat').filter({ hasText: 'Loto Foot 12' });
  check(await c12.count() === 1 && /Continuer LF 12/.test(await c12.innerText()) && await c12.locator(`[data-sel="${g12}"]`).count() === 1 && await c12.locator('[data-jouer]').count() === 0, 'Préparer : la grille choisie reste dans la liste, bouton « Continuer LF 12 »');
  await page.click(`[data-sel="${g12}"]`); await wait(300);
  check(await page.evaluate(() => location.hash) === '#grille' && await page.locator('a[href="#preparer"]').filter({ hasText: 'Toutes les grilles' }).count() === 1, '« Continuer » ouvre la grille, avec « ← Toutes les grilles »');
  await vueTab('pronos');
  check(await page.locator('.mr').count() === 12, 'bulletin LF12 : 12 matchs');
  for (let i = 0; i < 12; i++) await page.click(`[data-pick="${i}"][data-k=JULIEN][data-s="1"]`);
  await wait(500);
  check(await page.locator('[data-act=valid]:not([disabled])').count() === 1, 'LF12 : « Valider » actif une fois les 12 matchs remplis');
  check(await page.evaluate(() => window.__prono.FORM.lf12.rangs.join(',')) === '12,11,10,9', 'LF12 : 4 rangs payés (12 à 9 bons)');
  await vueTab('flash');
  await page.click('[data-act=fladd]'); await wait();
  for (let i = 0; i < 12; i++) { await page.click('[data-flp="2"]'); await page.click('[data-act=flnext]'); }
  await wait(500);
  const f12 = await FC(g12);
  check(f12 && f12.lignes[0].c.length === 12 && f12.lignes[0].c[11] === '2', 'flash LF12 : ligne de 12 matchs');
  console.log('Loto Flash : nombre de grilles, doubles, triples, mise');
  const fx = await page.evaluate(() => {
    const P = window.__prono;
    const sansP = { formule: 'lf8', matchs: Array.from({ length: 8 }, () => ({ d: 'A', e: 'B' })) };
    const g = { ...sansP, proba: Array.from({ length: 8 }, () => ({ '1': 0.7, N: 0.2, '2': 0.1, nd: 8, ne: 8 })) };
    return { sans: P.probas(sansP)[0], avec: P.probas(g)[0] };
  });
  check(Math.abs(fx.sans['1'] - 1 / 3) < 1e-9 && Math.abs(fx.sans.N - 1 / 3) < 1e-9, 'grille sans chances calculées : 1 chance sur 3 pour chaque signe');
  check(Math.abs(fx.avec['1'] - 0.7) < 1e-9, 'chances rangées par le robot lues dans la grille');
  check(await page.locator('[data-gen]').count() === 0 && !/Prudent|Audacieux/.test(await page.locator('#app').innerText()), 'plus de boutons Prudent / Malin / Audacieux');
  check(await page.locator('#ppN').count() === 1 && await page.locator('.ppl').count() === 0 && await page.locator('[data-ppsrc]').count() === 0 && /Tirer des grilles au hasard/.test(await page.locator('#app').innerText()), 'Loto Flash : le tirage au hasard est ici (02/01/2027), pas les pourcentages');
  const avant = (await FC(g12)).lignes.length;
  await vueTab('pct');
  check(await page.locator('[data-ppsrc=moi][aria-pressed=true]').count() === 1, 'Pourcentages : pas de pourcentage mais des cases cochées → « Mes pourcentages » choisi (les cases comptent, 30/12/2026)');
  check(await page.locator('[data-ppsrc=hasard]').count() === 0 && await page.locator('[data-ppsrc]').count() === 2, 'Pourcent. : générer seulement « Mes pourcentages » ou « En commun » (le hasard est dans Loto Flash)');
  await vueTab('flash');
  await page.fill('#ppN', '3'); await page.locator('#ppN').blur(); await wait();
  await page.selectOption('#ppTr', '1'); await wait();
  check(await page.locator('#ppDb option').count() === 7, 'LF12 avec 1 triple : 0 à 6 doubles proposés (limite FDJ)');
  await page.selectOption('#ppDb', '2'); await wait();
  check(await page.inputValue('#ppB') === '36' && /3 grilles × 12 € = 36 €/.test(await page.locator('#app').innerText()), '3 grilles avec 1 triple et 2 doubles : 3 × 12 € = 36 €');
  await page.fill('#ppB', '50'); await page.locator('#ppB').blur(); await wait();
  check(await page.inputValue('#ppN') === '4' && await page.inputValue('#ppB') === '48', 'mise de 50 € → 4 grilles (48 €)');
  await page.click('[data-act=ppcalc]'); await wait();
  check(+(await page.locator('.ppres .tj-l').getAttribute('data-n')) === 4 && /complètement au hasard/.test(await page.locator('.ppres').innerText()), 'sans pourcentage : 4 grilles tirées au hasard');
  const tirage1 = await page.locator('.ppres .tj-l').innerHTML();
  await page.click('[data-act=ppcalc]'); await wait();
  check(await page.locator('.ppres .tj-l').innerHTML() !== tirage1, '« Générer » à nouveau : un autre tirage');
  await page.screenshot({ path: path.join(OUT, 'tel-8-flash-choix.png'), fullPage: true });
  await page.click('[data-act=ppadd]'); await wait(600);
  const fl2 = await FC(g12);
  await vueTab('flash');
  check(fl2.lignes.length === avant + 4 && fl2.lignes.slice(-4).every(l => l.mode === 'hasard' && l.c.length === 12 && l.c.filter(v => v.length === 3).length === 1 && l.c.filter(v => v.length === 2).length === 2), '4 grilles ajoutées aux flash (1 triple + 2 doubles chacune)');
  check(new Set(fl2.lignes.slice(-4).map(l => l.c.join('|'))).size === 4, 'les 4 grilles sont différentes');
  await page.click(`[data-fldel="${avant}"]`); await wait(500);
  const fl3 = await FC(g12);
  check(fl3.lignes.length === avant + 3 && fl3.lignes[avant].mode === 'hasard', 'supprimer une ligne garde les autres');
  await page.screenshot({ path: path.join(OUT, 'tel-6-bulletin-lf12.png'), fullPage: true });
  await page.evaluate(() => { location.hash = '#preparer'; }); await wait(300);
  await page.click('[data-act=new]'); await wait();
  await page.selectOption('#ff', 'lf15'); await wait();
  check(await page.locator('.mrf').count() === 15, 'grille à la main : la formule LF15 donne 15 matchs');

  console.log('Grilles selon mes pourcentages');
  const gp = await page.evaluate(() => {
    const P = window.__prono;
    // LF7, pourcentages fictifs ; vérification par force brute sur les 3^7 = 2187 combinaisons
    const pc = [[70, 20, 10], [40, 35, 25], [50, 30, 20], [33, 34, 33], [60, 25, 15], [45, 45, 10], [20, 30, 50]].map(([a, b, c]) => ({ '1': a, N: b, '2': c }));
    const Pn = P.ppNorm(pc, 7), SG = ['1', 'N', '2'];
    let all = ['']; for (let i = 0; i < 7; i++) all = all.flatMap(x => SG.map(s => x + s));
    const pr = k => [...k].reduce((a, s, i) => a * Pn[i][s], 1), tri = all.map(pr).sort((a, b) => b - a);
    const sim = P.grillesPerso(Pn, 10, 0, 0), top10 = tri.slice(0, 10).reduce((a, b) => a + b, 0);
    const dbl = P.grillesPerso(Pn, 5, 2, 0), tpl = P.grillesPerso(Pn, 3, 1, 1);
    const union = r => { const c = new Set(); r.lignes.forEach(l => { let x = ['']; l.c.forEach(v => { x = x.flatMap(y => [...v].map(s => y + s)); }); x.forEach(k => c.add(k)); }); return [...c].reduce((a, k) => a + pr(k), 0); };
    const forme = (r, d, t) => r.lignes.every(l => l.c.filter(v => v.length === 2).length === d && l.c.filter(v => v.length === 3).length === t);
    const T = P.typesGrille(P.FORM.lf8, 1);
    return { simDist: new Set(sim.lignes.map(l => l.c.join(''))).size, simOk: Math.abs(sim.total - top10) < 1e-12, simU: Math.abs(union(sim) - sim.total) < 1e-12,
      dblOk: dbl.lignes.length === 5 && forme(dbl, 2, 0) && Math.abs(union(dbl) - dbl.total) < 1e-12, dblMieux: dbl.total > sim.total,
      tplOk: tpl.lignes.length === 3 && forme(tpl, 1, 1) && Math.abs(union(tpl) - tpl.total) < 1e-12,
      types: T.length, t36: T[T.length - 1].cout, legal: T.every(x => P.legal(x.d, x.t, P.FORM.lf8)),
      saisons: [P.saisonDe('2026-12-04'), P.saisonDe('2027-03-01'), P.saisonDe('2026-06-30')].join(' ') };
  });
  check(gp.simDist === 10 && gp.simOk && gp.simU, 'grilles simples : les 10 combinaisons les plus probables (vérifié sur les 2187), chance exacte');
  check(gp.dblOk && gp.dblMieux, 'avec 2 doubles : 5 grilles de 2 doubles, chance exacte (union), meilleure qu’avec 10 simples');
  check(gp.tplOk, '1 triple + 1 double : bonne forme et chance exacte');
  check(gp.types === 14 && gp.t36 === 36 && gp.legal, 'types de grille proposés en LF8 : 14, tous autorisés par la FDJ (jusqu’à 36 €)');
  const hz = await page.evaluate(() => {
    const P = window.__prono, deja = [['1', '1', '1', '1', '1', '1', '1', '1']];
    const r = P.grillesHasard(8, 500, 1, 1, deja), cles = r.lignes.map(l => l.c.join('|'));
    const compte = { '1': 0, N: 0, '2': 0 }; r.lignes.forEach(l => l.c.forEach(v => { if (v.length === 1) compte[v]++; }));
    const tot = compte['1'] + compte.N + compte['2'];
    const petit = P.grillesHasard(7, 3000, 0, 0, []);   // 2187 grilles simples possibles en LF7
    return { n: r.lignes.length, diff: new Set(cles).size === cles.length && !cles.includes(deja[0].join('|')),
      forme: r.lignes.every(l => l.c.filter(v => v.length === 3).length === 1 && l.c.filter(v => v.length === 2).length === 1),
      parts: ['1', 'N', '2'].map(k => compte[k] / tot), petit: petit.lignes.length };
  });
  check(hz.n === 500 && hz.diff && hz.forme, 'hasard : 500 grilles (1 triple + 1 double) toutes différentes, aucune déjà jouée');
  check(hz.parts.every(x => Math.abs(x - 1 / 3) < 0.03), 'hasard : 1, N et 2 tirés à parts égales (' + hz.parts.map(x => Math.round(x * 100) + ' %').join(' / ') + ')');
  check(hz.petit <= 2187 && hz.petit > 2000, 'hasard : jamais plus de grilles différentes qu’il n’en existe (' + hz.petit + ' sur 2187 en LF7)');
  check(gp.saisons === '2026-2027 2026-2027 2025-2026', 'saison du 1er juillet au 30 juin');
  const lignesAvant = (await FC(g12)).lignes.length;
  await page.click('[data-act=cancel]'); await wait(); await page.evaluate(() => { location.hash = '#preparer'; }); await wait(300); await page.click(`[data-sel="${g12}"]`); await wait();
  await vueTab('pct');
  await page.click('[data-ppsrc=moi]'); await wait();
  check(await page.locator('.ppl .ppr').count() === 12 && !(await page.locator('#pp0_1').isDisabled()) && await page.locator('[data-meth]').count() === 0 && await page.locator('.pct [data-act=valid][data-m=pct]').count() === 1, 'Pourcent. : pourcentages modifiables, plus de choix « cases / pourcentages », « Valider » de cet onglet = les pourcentages (02/01/2027)');
  await page.fill('#pp0_1', '80'); await page.locator('#pp0_1').blur(); await wait(600);
  for (const [id, v] of [['#pp0_N', '10'], ['#pp0_2', '10'], ['#pp1_1', '50'], ['#pp1_N', '50']]) { await page.fill(id, v); await page.locator(id).blur(); await wait(300); }
  check((await S()).f[g12 + '_JULIEN'].methode === 'pct', 'pourcentage saisi : méthode « pourcentages » retenue (la dernière saisie)');
  check((await S()).f[g12 + '_JULIEN'].pp[0]['1'] === 80 && (await FC(g12)).lignes.length === lignesAvant, 'pourcentage enregistré (document perso), sans toucher aux lignes flash');
  check(await page.locator('[data-ppsrc=moi][aria-pressed=true]').count() === 1, 'un pourcentage saisi : « Mes pourcentages » choisi');
  await page.fill('#ppN', '2'); await page.locator('#ppN').blur(); await wait();
  await page.selectOption('#ppTr', '0'); await wait(); await page.selectOption('#ppDb', '2'); await wait();
  await page.click('[data-act=ppcalc]'); await wait();
  check(await page.locator('[data-act=ppadd][disabled]').count() === 1 && /Validez tous les deux vos pronos d’abord/.test(await page.locator('.ppres').innerText()), 'pas encore validés tous les deux : « Ajouter aux grilles jouées ensemble » bloqué (02/01/2027)');
  // Julien valide avec ses pourcentages, Tani avec ses cases, puis Julien ajoute les grilles
  for (let i = 2; i < 12; i++) { await page.fill(`#pp${i}_1`, '60'); await page.locator(`#pp${i}_1`).blur(); await wait(60); }
  await wait(400); await page.click('.pct [data-act=valid][data-m=pct]'); await wait(600);
  await page.click('[data-me=TANI]'); await wait(400); await page.evaluate(() => { location.hash = '#grille'; }); await wait(300); await vueTab('pronos');
  for (let i = 0; i < 12; i++) { if (await page.locator(`[data-pick="${i}"][data-k=TANI][data-s="1"][aria-pressed=false]`).count()) await page.click(`[data-pick="${i}"][data-k=TANI][data-s="1"]`); }
  await wait(500); await page.click('[data-act=valid][data-m=cases]'); await wait(600);
  await page.click('[data-me=JULIEN]'); await wait(400); await page.evaluate(() => { location.hash = '#grille'; }); await wait(300); await vueTab('pct');
  check(await page.evaluate(id => !!(window.__prono.S.v[id + '_TANI'] && window.__prono.S.v[id + '_JULIEN']), g12), 'LF12 : les deux ont validé');
  await page.click('[data-ppsrc=moi]'); await wait();
  await page.fill('#ppN', '2'); await page.locator('#ppN').blur(); await wait();
  await page.selectOption('#ppTr', '0'); await wait(); await page.selectOption('#ppDb', '2'); await wait();
  await page.click('[data-act=ppcalc]'); await wait();
  await page.click('[data-act=ppadd]'); await wait(600);
  await page.click('.pct [data-act=unvalid]'); await wait(500); // Julien déverrouille (suite des tests : ses cases)
  const fp = (await S()).f[g12 + '_JULIEN'], ens = (await S()).g[g12].ensemble || [];
  const nComb = ens.reduce((a, l) => a + l.c.reduce((x, v) => x * v.length, 1), 0);
  check((await FC(g12)).lignes.length === lignesAvant && ens.length >= 1 && nComb === 8 && ens.every(l => l.mode === 'perso') && ens.some(l => l.c[0].includes('1')) && fp.pp[0]['1'] === 80, 'mes pourcentages : 2 grilles à 2 doubles (8 combinaisons, ' + ens.length + ' grille(s) après regroupement) ajoutées aux grilles jouées ensemble, PAS aux flash');
  await vueTab('pronos');
  const avantClic = JSON.stringify(((await S()).p[g12 + '_JULIEN'] || {}).c);
  check(await page.locator('[data-pick][data-k=JULIEN]').count() > 0 && await page.locator('[data-act=valid][data-m=cases]').count() === 1 && /Tes pourcentages de l’onglet « Pourcent\. » ne compteront pas si tu valides ici/.test(await page.locator('.val').innerText()) && JSON.stringify(((await S()).p[g12 + '_JULIEN'] || {}).c) === avantClic, 'onglet Pronos : toujours les cases (cliquables), « Valider » = les cases, avertissement : les pourcentages ne compteront pas');
  await vueTab('pronos');
  check(await page.locator('[data-ensdel]').count() === ens.length && /Grilles jouées ensemble/.test(await page.locator('#app').innerText()), 'onglet Pronos : carte « Grilles jouées ensemble » avec ses grilles');
  // Revenir en arrière (31/12/2026)
  const ensAvant = JSON.stringify((await S()).g[g12].ensemble);
  await page.click('[data-act=ensvid]'); await wait(); await page.click('[data-act=ensvidok]'); await wait(500);
  check(((await S()).g[g12].ensemble || []).length === 0 && await page.locator('[data-act=ensundo]').count() === 1, '« Retirer les grilles ajoutées » (avec confirmation) : plus rien, et le bouton « Revenir en arrière » est là');
  await page.click('[data-act=ensundo]'); await wait(500);
  check(JSON.stringify((await S()).g[g12].ensemble) === ensAvant, '« Revenir en arrière » : les grilles reviennent exactement comme avant');
  await vueTab('pct');

  // Regrouper les grilles (28/12/2026) : grilles qui ne diffèrent que d'un match → doubles/triples, mêmes combinaisons
  await page.selectOption('#ppTr', '0'); await wait(); await page.selectOption('#ppDb', '0'); await wait();
  for (const i of [2, 3, 4]) for (const [x, v] of [['1', '34'], ['N', '33'], ['2', '33']]) { await page.fill(`#pp${i}_${x}`, v); await page.locator(`#pp${i}_${x}`).blur(); await wait(150); }
  await page.fill('#ppN', '8'); await page.locator('#ppN').blur(); await wait();
  await page.click('[data-act=ppcalc]'); await wait();
  const apR = await page.locator('.ppres').innerText(), nAp = +(await page.locator('.ppres .tj-l').getAttribute('data-n')), mise = t => (/pour ([\d,]+ €)/.exec(t) || [])[1];
  check(nAp < 8 && mise(apR) === '8 €' && /8 grilles simples regroupées automatiquement : mêmes 8 combinaisons/.test(apR) && await page.locator('[data-act=ppreg]').count() === 0, '8 grilles simples regroupées d’office en ' + nAp + ' (même mise : ' + mise(apR) + '), sans bouton');
  check(await page.locator('.ppres .tj').count() === nAp && await page.locator('.ppres .tj').first().locator('tbody tr').count() === 12 && (await page.locator('.ppres .tj').first().locator('tbody tr').first().locator('.tj-n').innerText()).trim() === '1' && await page.locator('.ppres .tj').first().locator('tbody tr').first().locator('.tj-c').count() === 3 && await page.locator('.ppres .tj').first().locator('.tj-c.on').count() >= 12, 'chaque grille en tableau 1 N 2 : n° du match, les deux équipes, les choix en surbrillance');
  await page.click('[data-act=ppno]'); await wait();
  // Filtres (31/12/2026) : « au plus 5 N », etc.
  const ft = await page.evaluate(() => { const P = window.__prono, n = 15, rnd = (() => { let x = 7; return () => (x = (x * 16807) % 2147483647) / 2147483647; })();
    const Pp = Array.from({ length: n }, (_, i) => ({ '1': .3, N: .45, '2': .25 })), F = { '1': { min: 4, max: '' }, N: { min: '', max: 5 }, '2': { min: '', max: '' } };
    const cmb = l => { let r = ['']; l.forEach(v => { r = r.flatMap(a => [...v].map(z => a + z)); }); return r; };
    const ok = c => { const nN = [...c].filter(x => x === 'N').length, n1 = [...c].filter(x => x === '1').length; return nN <= 5 && n1 >= 4; };
    const a = P.grillesPerso(Pp, 20, 2, 1, [], F).lignes, b = P.grillesHasard(n, 30, 1, 1, [], rnd, F).lignes;
    const sansF = P.grillesPerso(Pp, 1, 0, 0, []).lignes[0].c.filter(v => v === 'N').length;
    return { na: a.length, nb: b.length, okA: a.every(l => cmb(l.c).every(ok)), okB: b.every(l => cmb(l.c).every(ok)), sansF, fn: P.filtreOk(['1N', 'N', 'N', 'N', 'N', 'N', '1', '1', '1'], F) }; });
  check(ft.sansF === 15 && ft.na === 20 && ft.okA, 'filtres « au moins 4 × 1, au plus 5 × N » (mes %) : 20 grilles, toutes les combinaisons respectent les filtres (sans filtre : 15 N)');
  check(ft.nb === 30 && ft.okB && ft.fn === false, 'filtres au hasard : 30 grilles, toutes les combinaisons dans les filtres ; un double 1N qui pourrait faire 6 N : refusé');
  const fx7 = await page.evaluate(() => { const P = window.__prono, S = ['1', 'N', '2'];
    const P7 = [[.5, .3], [.2, .5], [.3, .3], [.6, .2], [.25, .35], [.4, .3], [.35, .3]].map(([a, b]) => ({ '1': a, N: b, '2': 1 - a - b }));
    const F7 = { '1': { min: '', max: 2 }, N: { min: 3, max: '' }, '2': { min: '', max: '' } }, all = [];
    for (let m = 0; m < 2187; m++) { let x = m; const c = []; for (let i = 0; i < 7; i++) { c.push(S[x % 3]); x = Math.floor(x / 3); } if (P.filtreOk(c, F7)) all.push({ c: c.join(''), p: c.reduce((a, s, i) => a * P7[i][s], 1) }); }
    all.sort((a, b) => b.p - a.p); return JSON.stringify(P.grillesPerso(P7, 10, 0, 0, [], F7).lignes.map(l => l.c.join(''))) === JSON.stringify(all.slice(0, 10).map(x => x.c)); });
  const sx = await page.evaluate(() => { const P = window.__prono, S = ['1', 'N', '2'];
    const P7 = [[.5, .3], [.6, .2], [.55, .25], [.6, .2], [.25, .35], [.4, .3], [.35, .3]].map(([a, b]) => ({ '1': a, N: b, '2': 1 - a - b }));
    const F = { '1': { min: '', max: '' }, N: { min: 1, max: '' }, '2': { min: '', max: '' }, suite: 2 }, all = [];
    for (let m = 0; m < 2187; m++) { let x = m; const c = []; for (let i = 0; i < 7; i++) { c.push(S[x % 3]); x = Math.floor(x / 3); } if (P.filtreOk(c, F)) all.push({ c: c.join(''), p: c.reduce((a, s, i) => a * P7[i][s], 1) }); }
    all.sort((a, b) => b.p - a.p); const g = P.grillesPerso(P7, 12, 0, 0, [], F).lignes.map(l => l.c.join(''));
    const P15 = Array.from({ length: 15 }, () => ({ '1': .5, N: .2, '2': .3 })), t0 = performance.now(), h = P.grillesPerso(P15, 200, 2, 1, [], { '1': { min: '', max: 7 }, N: { min: 2, max: 5 }, '2': { min: '', max: '' }, suite: 3 }).lignes, ms = performance.now() - t0;
    const hz = P.grillesHasard(15, 40, 1, 1, [], null, { '1': { min: '', max: '' }, N: { min: '', max: '' }, '2': { min: '', max: '' }, suite: 2 }).lignes;
    return { exact: JSON.stringify(g) === JSON.stringify(all.slice(0, 12).map(x => x.c)), refus: !P.filtreOk(['1', '1', '1N', 'N', '2', '2', '1'], F), n15: h.length, ms: Math.round(ms), ok15: h.every(l => P.filtreOk(l.c, { '1': { max: 7 }, N: { min: 2, max: 5 }, '2': {}, suite: 3 })), hz: hz.length === 40 && hz.every(l => P.filtreOk(l.c, { '1': {}, N: {}, '2': {}, suite: 2 })) }; });
  check(sx.exact && sx.refus, 'filtre « au plus 2 fois le même signe à la suite » + « au moins 1 N » (LF7, force brute) : exactement les 12 meilleures combinaisons ; 1, 1, 1N refusé (3 × 1 possible)');
  check(sx.n15 === 200 && sx.ok15 && sx.hz, 'LF15 : 200 grilles (1 triple + 2 doubles) dans tous les filtres en ' + sx.ms + ' ms ; au hasard aussi');
  check(fx7, 'filtres (LF7, force brute sur les 2187 combinaisons) : les 10 grilles = exactement les 10 combinaisons les plus probables qui respectent les filtres');
  await page.locator('.pf summary').click(); await wait();
  await page.fill('#pf_N_max', '1'); await page.locator('#pf_N_max').blur(); await wait();
  await page.click('[data-act=ppcalc]'); await wait();
  check(/Filtres : au plus 1 N/.test(await page.locator('.ppres').innerText()) && await page.evaluate(() => { const T = [...document.querySelectorAll('.ppres .tj')]; return T.length > 0 && T.every(t => t.querySelectorAll('tbody tr td:nth-child(4) .tj-c.on').length <= 1); }), 'écran : filtre « au plus 1 N » → chaque grille a au plus 1 N, et c’est écrit');
  // Compteur des grilles terminées (31/12/2026) : chiffres fabriqués pour le test
  await page.evaluate(() => window.__prono.setCompteur({ grilles: { 'lf12-2026-11-02-90': [6, 2, 4, 0, 3], 'lf12-2026-11-09-95': [4, 5, 3, 0, 2], 'lf12-2026-12-20-111': [7, 1, 4, 0, 5], 'lf8-2026-11-02-150': [3, 3, 2, 0, 2] } })); await wait();
  const cptT = await page.locator('.pf').innerText();
  check(/3 grilles du 02\/11\/2026 au 20\/12\/2026/.test(cptT) && /N par grille : de 1 à 5 \(moyenne 2,7\)/.test(cptT) && /suite du même signe : de 2 à 5/.test(cptT) && /1 sur 3/.test(cptT), 'compteur sous les filtres : 3 grilles LF12 (pas la LF8), N de 1 à 5, et « au plus 1 N » aurait laissé passer 1 grille sur 3');
  await page.click('[data-act=pfraz]'); await wait(); await page.click('[data-act=ppno]').catch(() => {}); await wait();
  const rg = await page.evaluate(() => { const P = window.__prono, F = P.FORM.lf15;
    const T = ['1221121 1N1122 12','1221121 1N11N2 12','1221121 1NN122 12','1221121 1NN1N2 12','1221121 12 1122 12','1221121 1N2122 12','1221121 12 11N2 12','1221121 12N122 12','N221121 1N1122 12','1221121 1N21N2 12','1221121 12N1N2 12','N221121 1N11N2 12','N221121 1NN122 12','1221121 1N1N22 12','1221121 122122 12','N221121 1NN1N2 12','N221121 12 1122 12','1221121 1N1NN2 12','1221121 1221N2 12','1221121 1NNN22 12','1121121 1N1122 12','N221121 1N2122 12','N221121 12 11N2 12','N221121 12N122 12','1221121 1NNNN2 12','1121121 1N11N2 12','N221121 1N21N2 12','1221121 12 1N22 12','1121121 1NN122 12','N221121 12N1N2 12','1221121 1N112N 12','1221121 1N2N22 12'].map(x => ({ c: [...x.replace(/ /g, '')] }));
    const R = P.regrouper(T, F), cmb = L => { const s = new Set(); L.forEach(l => { let r = ['']; l.c.forEach(v => { r = r.flatMap(a => [...v].map(z => a + z)); }); r.forEach(k => s.add(k)); }); return s; };
    const a = cmb(T), b = cmb(R), nb = R.reduce((x, l) => x + l.c.reduce((y, v) => y * v.length, 1), 0);
    return { n: R.length, meme: a.size === 32 && b.size === 32 && [...a].every(k => b.has(k)) && nb === 32, fdj: R.every(l => P.legal(l.c.filter(v => v.length === 2).length, l.c.filter(v => v.length === 3).length, F)) }; });
  check(rg.n <= 9 && rg.meme && rg.fdj, 'les 32 grilles LF15 de l’utilisateur regroupées en ' + rg.n + ' : mêmes 32 combinaisons, toutes autorisées par la FDJ');
  await page.evaluate(() => { location.hash = '#ajouer'; }); await wait(300);
  await page.click(`[data-aj=fjoue][data-g="${g12}"][data-v=JULIEN]`); await wait(500);
  const ajT = await page.locator('.aj-c', { hasText: 'Grilles jouées ensemble' }).filter({ has: page.locator(`[data-g="${g12}"]`) }).first().innerText();
  check(/Grilles jouées ensemble/.test(ajT) && /Je les ai jouées|Je l’ai jouée/.test(ajT), 'À jouer : les grilles ajoutées sont dans « Grilles jouées ensemble », à marquer jouées');
  await page.click(`[data-aj=cpay][data-g="${g12}"][data-v=JULIEN]`); await wait(500);
  const gE = (await S()).g[g12];
  check(gE.payeur === 'JULIEN' && await page.evaluate(id => { const g = { id, ...window.__prono.S.g[id] }; return true; }, g12), 'grilles jouées ensemble marquées jouées, payées par Julien');
  { // Anciens flash de chacun (avant le 01/01/2027) : montrés ensemble, comptés comme avant (au nom de chacun)
    const r = await page.evaluate(() => { const P = window.__prono, S = P.S, id = 'lf7-ancien';
      S.g[id] = { formule: 'lf7', date: '2026-11-01', matchs: Array.from({ length: 7 }, () => ({ d: 'A', e: 'B' })), res: Array(7).fill(''), choisie: true };
      S.f[id + '_TANI'] = { g: id, j: 'TANI', prix: 1, lignes: [{ c: ['1', '1', '1', '1', '1', '1', '12'] }] };            // sans « etat » = joué (ancien)
      S.f[id + '_JULIEN'] = { g: id, j: 'JULIEN', prix: 1, etat: 'brouillon', lignes: [{ c: ['2', '2', '2', '2', '2', '2', '2'] }] };
      const F = P.flashOf(id), X = P.compteGrille(P.G(id));
      delete S.g[id]; delete S.f[id + '_TANI']; delete S.f[id + '_JULIEN'];
      return { n: F.lignes.length, commun: F.commun, mise: X.mise, t: X.paye.TANI, j: X.paye.JULIEN }; });
    check(r.n === 2 && !r.commun && r.mise === 2 && r.t === 2 && r.j === 0, 'anciens flash de chacun : réunis à l’écran, comptés comme avant (Tani joués 2 €, Julien pas joués)');
  }
  console.log('Rapports : équilibre, saison, copie de secours');
  await page.evaluate(() => { location.hash = '#rapports'; }); await wait(300);
  const rap = await page.locator('#app').innerText();
  check(/Ensemble : gains et pertes partagés/.test(rap) && /Tani a misé .* de moins : à lui de payer les prochains/.test(rap), 'Rapports : gains en commun, et « à Tani de payer » (il a moins misé)');
  check(/Saison 2026–2027|Saison 20\d\d–20\d\d/.test(rap), 'carte de la saison');
  const tot = await page.evaluate(() => { const e = window.__prono.equilibre(); return e.t.TANI + e.t.JULIEN; });
  const miseTot = (/Misé au total\s*([\d\s ,]+ €)/.exec(rap) || [])[1] || '';
  check(/^Bilans|Tout ce que vous avez joué/.test(rap.replace(/^Mode APERÇU[^\n]*\n/, '')) || rap.indexOf('Misé au total') < rap.indexOf('Mises de chacun'), 'Bilans : « Misé au total / Gagné au total / Bilan » tout en haut');
  check(miseTot && parseFloat(miseTot.replace(/\s| /g, '').replace(',', '.')) === Math.round(tot * 100) / 100 && /Grilles jouées ensemble/.test(rap), 'Bilans : misé au total (' + miseTot + ') = tout ce que Tani et Julien ont payé (grilles jouées ensemble comprises, ' + tot + ' €)');
  await page.fill('#lim', '5'); await page.locator('#lim').blur(); await wait(400);
  check(/Limite dépassée de/.test(await page.locator('#app').innerText()), 'limite de 5 € : dépassée, affichée');
  check(await page.locator('#app [data-act=secours]').count() === 0, 'copie de secours plus dans Rapports (déplacée dans Paramètres)');
  await page.evaluate(() => { location.hash = '#parametres'; }); await wait(300);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=secours]')]);
  const cp = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  check(cp.app === 'loto-foot' && cp.grilles[g12] && cp.grilles[g12].flashC.lignes.length === lignesAvant && cp.grilles[g12].ensemble.length >= 1 && cp.reglages.limite === 5, 'copie de secours : fichier avec grilles, flash et limite');
  await page.evaluate(() => { location.hash = '#bulletin'; }); await wait(300);
  check(/Limite de la saison/.test(await page.locator('#app').innerText()), 'Bulletin : alerte de limite de la saison');
  const rp = await page.evaluate(() => { const d = new Date(Date.now() + 5 * 3600e3); return window.__prono.rappels([{ id: 'lf8-2099-01-01', formule: 'lf8', numero: '9', date: d.toISOString().slice(0, 10), cloture: d.toISOString(), matchs: [], res: [] }]); });
  check(/clôture dans <b>(4|5) h/.test(rp) && /tes pronos ne sont pas validés/.test(rp), 'rappel : grille qui ferme dans 5 h, grille pas validée');
  { const rj = await page.evaluate(() => { const d = new Date(Date.now() + 5 * 3600e3); return window.__prono.rappels([{ id: 'lf8-2099-01-02', formule: 'lf8', numero: '9', date: d.toISOString().slice(0, 10), cloture: d.toISOString(), matchs: [], res: [], payeur: 'TANI', ensemble: [{ c: ['1', '1', '1', '1', '1', '1', '1', '1'] }] }]); });
    check(!/clôture dans/.test(rj), 'rappel : un Loto déjà joué (dans Mes jeux, plus rien à marquer) n’a plus de rappel « pas validé »'); }
  await page.fill('#lim', '').catch(() => {});

  console.log('Lecture d\'un ticket (texte lu par la photo)');
  const tk = await page.evaluate(() => {
    const P = window.__prono;
    // 4 lectures d'un faux ticket LF7, 3 grilles jouées ; équipes fictives ; erreurs du même genre que sur une vraie photo
    const L = (n, d, e, c) => n + ' ' + d + ' / ' + e + ' ' + c;
    const bon = ['--2|1--|-N-', '1--|1--|--2', '-N-|-N-|1--', '--2|--2|--2', '1--|-N-|--2', '1--|1--|1--', '-N-|--2|1--'];
    const eq = [['Riverton', 'Lakeside'], ['Port Ilda', 'Valmont'], ['Corbel', 'Saint Aube'], ['Hautrive', 'Brenne FC'], ['Ostel', 'Mirande'], ['Fauvel', 'Ardoise'], ['Quentel', 'Gaudry']];
    const t1 = bon.map((c, i) => 'Ne | 0] > ' + L(i + 1, eq[i][0], eq[i][1], c) + ' | 83 | py').join('\n');
    const t2 = bon.map((c, i) => L(i + 1, eq[i][0], eq[i][1], i === 2 ? '-N-[-N-]1--' : i === 4 ? '1--|N=|--2' : c.replace(/\|/g, ']|')) + ' ~ 3').join('\n');
    const t3 = bon.map((c, i) => '[+4 S ' + L(i + 1, eq[i][0], eq[i][1], i === 4 ? '1--|-N-|--2' : i === 6 ? '—N-|--2|1——' : c) + ' Sap').join('\n');
    const t4 = 'MONTANT TOTAL 3\n' + bon.map((c, i) => L(i + 1, eq[i][0], eq[i][1], i === 1 ? '1--|1--|' : c)).join('\n');
    const r = P.lireTicket([t1, t2, t3, t4]);
    const casse = P.lireTicket(['1 Riverton / Lakeside --2|1--\n2 Port Ilda / Valmont 1--|ZZZZZ']);
    return { n: r.n, L: r.L, l0: r.lignes[0], l1: r.lignes[1], l2: r.lignes[2], noms: [r.rangs[0].d, r.rangs[0].e, r.rangs[1].d], doutes: r.doutes.flat().filter(Boolean).length, cases: P.lignesTexte('5 Ostel / Mirande -N-|--2|1N-|1-2|1N2')[5].c, casse: casse.doutes[1] };
  });
  check(tk.n === 7 && tk.L === 3, 'ticket : 7 matchs et 3 grilles reconnus');
  if (tk.l0.join('') !== '21N211N') console.log('    lu :', tk.l0, tk.l1, tk.l2);
  check(tk.l0.join('') === '21N211N' && tk.l1.join('') === '11N2N12' && tk.l2.join('') === 'N212211', 'ticket : les 21 cases lues justes malgré les erreurs de lecture');
  check(tk.noms.join('|') === 'Riverton|Lakeside|Port Ilda', 'ticket : noms des équipes nettoyés');
  check(tk.doutes === 0, 'ticket : aucune case douteuse quand les lectures sont d\'accord');
  check(tk.cases.join(',') === 'N,2,1N,12,1N2', 'ticket : cases doubles et triples (1N-, 1-2, 1N2) lues par la position');
  check(tk.casse[1] === true, 'ticket : case illisible marquée « à vérifier »');

  console.log('Grille commune selon vos pourcentages (écran)');
  await page.evaluate(() => { location.hash = '#bulletin'; }); await wait(200);
  await page.click(`[data-sel="${gid}"]`); await wait();
  await vueTab('pct');
  check(await page.locator('#pp0_2').isDisabled() && /validés et verrouillés/.test(await page.locator('#app').innerText()), 'pronos validés : pourcentages verrouillés (pas modifiables)');
  check(/Tani : 8\/8 matchs remplis · Julien : 8\/8 matchs remplis/.test(await page.locator('#app').innerText()), 'sans pourcentages : les cases de chacun comptent en commun (8/8 chacun, après le dévoilement)');
  await page.click('[data-ppsrc=commun]'); await wait();
  await page.fill('#ppN', '1'); await page.locator('#ppN').blur(); await wait();
  await page.selectOption('#ppTr', '0'); await wait(); await page.selectOption('#ppDb', '1'); await wait();
  await page.click('[data-act=ppcalc]'); await wait();
  await page.screenshot({ path: path.join(OUT, 'tel-9-commune-pourcentages.png'), fullPage: true });
  check(await page.locator('[data-act=ppcom]').count() === 1 && await page.locator('.ppres .tj.un').count() === 1, '1 grille « en commun » (affichée en cases 1 N 2) : bouton « Mettre dans la grille commune »');
  await page.click('[data-act=ppcom]'); await wait(600);
  const sp = await S(), cmc = sp.p[gid + '_COMMUNE'].c, tc = sp.p[gid + '_TANI'].c, jc = sp.p[gid + '_JULIEN'].c;
  check(cmc.every(Boolean) && cmc.filter(v => v.length === 2).length <= 1 && cmc.every((v, i) => [...v].some(x => tc[i].includes(x) || jc[i].includes(x))), 'grille commune calculée avec les cases des deux : chaque signe vient de Tani ou de Julien');

  console.log('Valider avec seulement des pourcentages (30/12/2026)');
  {
    const p2 = await browser.newPage({ viewport: { width: 390, height: 844 } }); await p2.addInitScript(() => { window.__PRONO_NOINTRO = true; window.__PRONO_NOMAJ = true; });
    await p2.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); p2.on('pageerror', e => errors.push(String(e)));
    await p2.goto(URL); await p2.waitForTimeout(600); await p2.click('[data-act=exemplescat]'); await p2.waitForTimeout(400);
    await p2.locator('[data-jouer]').filter({ hasText: 'LF 7' }).first().click(); await p2.waitForTimeout(400);
    const g7 = await p2.evaluate(() => Object.keys(window.__prono.S.g).find(k => window.__prono.S.g[k].choisie && /^lf7/.test(k)));
    await p2.click('[data-vue=pct]'); await p2.waitForTimeout(300);
    const PP = [[50, 30, 20], [40, 40, 20], [20, 30, 50], [60, 20, 20], [30, 40, 30], [45, 35, 20], [25, 25, 50]];
    for (let i = 0; i < 7; i++) for (const [k, s] of [[0, '1'], [1, 'N'], [2, '2']]) { await p2.fill(`#pp${i}_${s}`, String(PP[i][k])); await p2.locator(`#pp${i}_${s}`).blur(); await p2.waitForTimeout(40); }
    await p2.waitForTimeout(500);
    check(await p2.locator('.pct [data-act=valid]').isEnabled(), 'pourcentages remplis, aucune case : « Valider mes pronos » actif dans l’onglet Pourcent.');
    await p2.click('.pct [data-act=valid]'); await p2.waitForTimeout(900);
    const pv = await p2.evaluate(g => ({ c: (window.__prono.S.p[g + '_TANI'] || {}).c }), g7);
    check(JSON.stringify(pv.c) === JSON.stringify(['1', '1N', '2', '1', 'N', '1', '2']) && await p2.locator('#pp0_1').isDisabled(), 'validé : grille perso = signe(s) avec le plus de % (égalité 40/40 → 1N), pourcentages verrouillés');
    await p2.click('.pct [data-act=unvalid]'); await p2.waitForTimeout(700);
    check(!(await p2.locator('#pp0_1').isDisabled()), '« Modifier mes pronos » : déverrouillé (l’autre n’a pas encore validé)');
    await p2.close();
  }

  console.log('Remise à zéro des rapports');
  await page.evaluate(() => { location.hash = '#rapports'; }); await wait(300);
  const avantRaz = await page.locator('h2').first().innerText();
  check(!/Rien de joué/.test(avantRaz), 'avant : des grilles comptées (' + avantRaz + ')');
  await page.evaluate(() => { location.hash = '#parametres'; }); await wait(300);
  await page.click('[data-act=razopen]'); await wait();
  const nbCases = await page.locator('[data-raz]').count();
  check(nbCases >= 2 && await page.locator('[data-raz]:checked').count() === nbCases, 'liste des grilles comptées, toutes cochées (' + nbCases + ')');
  await page.screenshot({ path: path.join(OUT, 'tel-14-remise-a-zero.png'), fullPage: true });
  await page.locator(`[data-raz="${g12}"]`).uncheck(); await wait();
  await page.click('[data-act=razok]'); await wait(500);
  const g1 = (await S()).g;
  check(g1[gid].horsRapports && !g1[g12].horsRapports, 'remise à zéro : la grille décochée (LF12) compte toujours, les autres non');
  await page.evaluate(() => { location.hash = '#rapports'; }); await wait(300);
  check(/sur 1 grille/.test(await page.locator('h2').first().innerText()), 'Rapports : plus qu’1 grille comptée (' + await page.locator('h2').first().innerText() + ')');
  await page.evaluate(() => { location.hash = '#bulletin'; }); await wait(200);
  check(await page.locator(`[data-sel="${gid}"]`).count() === 1, 'rien d’effacé : la grille est toujours dans Préparer');
  await page.evaluate(() => { location.hash = '#parametres'; }); await wait(300);
  await page.click('[data-act=razundo]'); await wait(500);
  check(!(await S()).g[gid].horsRapports, '« Annuler la dernière remise à zéro » : la grille compte de nouveau');
  await page.evaluate(() => { location.hash = '#bulletin'; }); await wait(200);
  await page.evaluate(() => { location.hash = '#jeux'; }); await wait(300); await page.click(`[data-sel="${gid}"]`); await wait();
  await page.click(`[data-hr="1"][data-g="${gid}"]`); await wait(400);
  check((await S()).g[gid].horsRapports === 'manuel' && /Pas compté/.test(await page.locator('#app').innerText()), 'Mes jeux : « Compter ce Loto dans les Bilans : Non » pour une seule grille');
  await page.click(`[data-hr="0"][data-g="${gid}"]`); await wait(400);
  check(!(await S()).g[gid].horsRapports, '… et « Oui » la remet');

  console.log('Paramètres : apparence, version');
  const src = f => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
  const V = /const VERSION='([^']+)'/.exec(src('app.js'))[1], vs = src('index.html').match(/\?v=[^"]+/g) || [];
  check(vs.length === 3 && vs.every(x => x === '?v=' + V), 'index.html charge app.js, config.js et style.css avec ?v=' + V + ' (même version que app.js)');
  await page.evaluate(() => { location.hash = '#parametres'; }); await wait(300);
  check(await page.locator('#tp[aria-current=page]').count() === 1, 'onglet Paramètres sélectionné');
  const par = await page.locator('#app').innerText();
  check(/Mise à jour de l’appli/.test(par) && par.includes('Version installée : ' + V) && /Grilles de la FDJ/.test(par) && /Apparence/.test(par) && /Compte/.test(par), 'Paramètres : mise à jour, grilles, apparence, compte');
  await page.click('[data-app=theme][data-v=dark]'); await wait();
  await page.click('[data-app=taille][data-v=grand]'); await wait();
  await page.click('[data-app=anim][data-v=non]'); await wait();
  await page.screenshot({ path: path.join(OUT, 'tel-10-parametres-sombre.png'), fullPage: true });
  const ds = () => page.evaluate(() => ({ ...document.documentElement.dataset }));
  let d = await ds();
  check(d.theme === 'dark' && d.taille === 'grand' && d.anim === 'non', 'apparence : sombre, texte plus grand, sans animations');
  check(await page.evaluate(() => getComputedStyle(document.body).colorScheme) === 'dark', 'thème sombre appliqué');
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), 'texte plus grand : pas de débordement horizontal (téléphone)');
  await page.reload(); await wait(300); d = await ds();
  check(d.theme === 'dark' && d.taille === 'grand' && d.anim === 'non', 'apparence gardée après réouverture');
  await page.click('[data-app=theme][data-v=auto]'); await page.click('[data-app=taille][data-v=""]'); await page.click('[data-app=anim][data-v=""]'); await wait(); d = await ds();
  check(!d.theme && !d.taille && !d.anim, 'retour à l’apparence par défaut');
  await page.screenshot({ path: path.join(OUT, 'tel-11-parametres.png'), fullPage: true });

  console.log('Animation de lancement (5 s) et QR code');
  const ctxI = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); // sans __PRONO_NOINTRO
  const pq = await ctxI.newPage(); await pq.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  pq.on('pageerror', e => errors.push(String(e)));
  await pq.goto(URL); await pq.waitForTimeout(600);
  check(await pq.locator('#intro').count() === 1, 'ouverture normale : animation de lancement');
  let tps = 600;
  for (const [k, ms] of [['a', 1000], ['b', 1800], ['c', 3000], ['d', 3700], ['e', 4500]]) { await pq.waitForTimeout(ms - tps); tps = ms; await pq.screenshot({ path: path.join(OUT, 'tel-13-lancement-' + k + '.png') }); }
  check(await pq.locator('#intro').count() === 1, 'animation encore là à 4,5 s');
  await pq.waitForTimeout(1300);
  check(await pq.locator('#intro').count() === 0 && await pq.locator('.tabs').isVisible(), 'animation finie toute seule vers 5,5 s, l’appli est là');
  check(await pq.locator('.in-conf, .in-pelouse').count() === 0, 'plus de confettis (stade dessiné dans un canvas)');
  await pq.goto(URL); await pq.waitForFunction(() => window.__introTemps && window.__introTemps() > 1);
  check(await pq.locator('#intro button').count() === 0 && /Touche l’écran pour le son/.test(await pq.locator('#intro .in-bas').innerText()), 'son bloqué par le navigateur : pas de bouton, « Touche l’écran pour le son »');
  await pq.click('#intro'); await pq.waitForTimeout(300);
  check(await pq.locator('#intro').count() === 1 && await pq.locator('#intro').getAttribute('data-son') === 'on' && await pq.evaluate(() => window.__introTemps() < 1) && /pour passer/.test(await pq.locator('#intro .in-bas').innerText()), '1re touche : le son part, l’animation repart du début (elle ne se ferme pas)');
  await pq.waitForFunction(() => document.querySelector('#intro .in-ecran.but'), null, { timeout: 4000 }).catch(() => {});
  check(/BUT/.test(await pq.locator('#intro .in-ecran.but').innerText().catch(() => '')), 'écran géant : « BUT ! » après l’impact');
  const sonRendu = await pq.evaluate(async () => { const SR = 22050, c = new OfflineAudioContext(1, SR * 5, SR), m = c.createGain(), comp = c.createDynamicsCompressor(); m.gain.value = .85; m.connect(comp); comp.connect(c.destination); window.__sonStade(c, m); const d = (await c.startRendering()).getChannelData(0);
    const rms = (a, z) => { let s = 0; for (let k = Math.round(a * SR); k < Math.round(z * SR); k++) s += d[k] * d[k]; return Math.sqrt(s / ((z - a) * SR)); }; let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); return { avant: rms(.6, 1.6), apres: rms(2.2, 3.2), pk }; });
  check(sonRendu.avant > .01 && sonRendu.apres > 2 * sonRendu.avant && sonRendu.pk <= 1, 'son (rendu hors ligne) : ambiance, puis clameur après le but plus forte (' + sonRendu.avant.toFixed(3) + ' → ' + sonRendu.apres.toFixed(3) + '), sans saturer');
  await pq.evaluate(() => { localStorage.setItem('son', 'non'); }); await pq.reload(); await pq.waitForTimeout(400);
  check(await pq.locator('#intro').count() === 1 && !/pour le son/.test(await pq.locator('#intro .in-bas').innerText()), 'Paramètres « Son de l’animation : Non » : animation sans son');
  await pq.click('#intro'); await pq.waitForTimeout(800);
  check(await pq.locator('#intro').count() === 0, 'sans son : une touche passe l’animation');
  {
    const b2 = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), p2 = await b2.newPage({ viewport: { width: 390, height: 844 } });
    await p2.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await p2.goto(URL); await p2.waitForTimeout(700);
    check(await p2.locator('#intro').getAttribute('data-son') === 'on', 'navigateur qui accepte le son sans toucher : le son part tout seul');
    await b2.close();
  }
  await pq.evaluate(() => { localStorage.removeItem('son'); });
  await pq.goto(URL + '&qr'); await pq.waitForTimeout(500);
  check(await pq.locator('#intro').count() === 1 && !/qr/.test(new globalThis.URL(pq.url()).search), '« ?qr » (QR code imprimé) : animation, « qr » retiré de l’adresse');
  await pq.mouse.click(200, 400); await pq.waitForTimeout(300);
  check(await pq.locator('#intro').count() === 1 && await pq.locator('#intro').getAttribute('data-son') === 'on', '1re touche (son bloqué) : le son part, l’animation reste');
  await pq.mouse.click(200, 400); await pq.waitForTimeout(800);
  check(await pq.locator('#intro').count() === 0, '2e touche sur l’écran : l’animation est passée');
  // Carte de Noël (QR code « ?noel ») : cadeau à toucher, puis le stade, avec le son déjà débloqué
  await pq.goto(URL + '&noel'); await pq.waitForTimeout(2600);
  check(await pq.locator('#noel').count() === 1 && await pq.locator('#intro').count() === 0 && !/noel/.test(new globalThis.URL(pq.url()).search) && /Joyeux/.test(await pq.locator('#noel').innerText()), '« ?noel » : carte de Noël d’abord (pas encore le stade), « noel » retiré de l’adresse');
  await pq.screenshot({ path: path.join(OUT, 'tel-14-noel-a.png') });
  await pq.mouse.click(195, 700); await pq.waitForTimeout(1500);
  check(await pq.locator('#noel.ouvert').count() === 1, 'touche : le cadeau s’ouvre');
  await pq.screenshot({ path: path.join(OUT, 'tel-14-noel-b.png') });
  await pq.waitForTimeout(2600);
  check(await pq.locator('#noel').count() === 0 && await pq.locator('#intro').count() === 1 && await pq.locator('#intro').getAttribute('data-son') === 'on', 'puis l’animation du stade, avec le son tout de suite (débloqué par la touche sur le cadeau)');
  await pq.mouse.click(200, 400); await pq.waitForTimeout(800);
  check(await pq.locator('#intro').count() === 0, 'une touche passe le stade');
  const sonN = await pq.evaluate(async () => { const SR = 22050, c = new OfflineAudioContext(1, SR * 4, SR), m = c.createGain(); m.gain.value = .8; const comp = c.createDynamicsCompressor(); m.connect(comp); comp.connect(c.destination); window.__sonNoel(c, m); const d = (await c.startRendering()).getChannelData(0); let pk = 0, s = 0; for (const v of d) { pk = Math.max(pk, Math.abs(v)); s += v * v; } return { pk, rms: Math.sqrt(s / d.length) }; });
  check(sonN.rms > .01 && sonN.pk <= 1, 'son de Noël (rendu hors ligne) : boîte à musique audible, sans saturer (' + sonN.rms.toFixed(3) + ')');
  await pq.evaluate(() => { location.hash = '#parametres'; }); await pq.waitForTimeout(300);
  await pq.click('[data-app=intro][data-v=non]'); await pq.reload(); await pq.waitForTimeout(400);
  check(await pq.locator('#intro').count() === 0, 'Paramètres → « Animation au lancement : Non » : plus d’animation');
  await pq.evaluate(() => { localStorage.removeItem('intro'); localStorage.setItem('anim', 'non'); }); await pq.reload(); await pq.waitForTimeout(400);
  check(await pq.locator('#intro').count() === 0, '« Animations : Non » : pas d’animation de lancement');
  await ctxI.close();

  console.log('Ordinateur (1280 px)');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { location.hash = '#bulletin'; }); await wait(300);
  await page.screenshot({ path: path.join(OUT, 'pc-1-bulletin.png'), fullPage: true });
  await page.evaluate(() => { location.hash = '#rapports'; }); await wait(300);
  await page.screenshot({ path: path.join(OUT, 'pc-2-rapports.png'), fullPage: true });

  console.log('Mise à jour de l’appli (petit serveur local)');
  const http = require('http'), racine = path.resolve(__dirname, '..');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
  let enLigne = null; // version « publiée » simulée
  const srv = http.createServer((q, res) => {
    const u = new globalThis.URL(q.url, 'http://x'), f = path.join(racine, u.pathname === '/' ? 'index.html' : u.pathname);
    if (!f.startsWith(racine) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    let body = fs.readFileSync(f);
    if (enLigne && u.pathname === '/app.js') body = Buffer.from(String(body).replace(/const VERSION='[^']+'/, "const VERSION='" + enLigne + "'"));
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); res.end(body);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const p2 = await ctx.newPage(); await p2.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  p2.on('pageerror', e => errors.push(String(e)));
  await p2.goto(base + '?apercu#parametres'); await p2.waitForTimeout(3200);
  check(/L’appli est à jour/.test(await p2.locator('#app').innerText()) && await p2.locator('.majb').count() === 0, 'vérification à l’ouverture : à jour, pas de bandeau');
  enLigne = '2099-01-01.1';
  await p2.click('[data-act=chmaj]'); await p2.waitForTimeout(500);
  check(await p2.locator('.majb').count() === 1 && /Nouvelle version disponible/.test(await p2.locator('#app').innerText()), 'nouvelle version en ligne : bandeau « Mettre à jour » (rien de rechargé tout seul)');
  await p2.screenshot({ path: path.join(OUT, 'tel-12-mise-a-jour.png'), fullPage: false });
  await Promise.all([p2.waitForNavigation(), p2.locator('.majb [data-act=maj]').click()]); await p2.waitForTimeout(800);
  check(/apercu/.test(p2.url()) && !/maj=/.test(p2.url()) && p2.url().endsWith('#parametres'), 'après « Mettre à jour » : appli rouverte, même adresse (aperçu gardé, « maj » retiré)');
  await p2.close(); srv.close();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check(!overflow, 'pas de débordement horizontal (ordinateur)');
  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(`\n${ok} réussies, ${ko} échouées`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
