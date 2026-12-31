// Scan d'un ticket du PMU, de bout en bout, dans Chromium (Playwright) :
// photo fabriquée d'un faux ticket (équipes des grilles d'exemple) → lecture par Tesseract.js servi en local → vérification → flash enregistrés.
// Lancer : cd tests && npm install && npm run test:scan     (aucune connexion à Internet nécessaire)
const { chromium } = require('playwright');
const http = require('http');
const path = require('path');
const fs = require('fs');

const RACINE = path.resolve(__dirname, '..'), NM = path.join(__dirname, 'node_modules');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json' };
const serveur = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = u.startsWith('/nm/') ? path.join(NM, u.slice(4)) : path.join(RACINE, u === '/' ? 'index.html' : u);
  if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
let ok = 0, ko = 0;
const check = (cond, msg) => { if (cond) { ok++; console.log('  ok  ' + msg); } else { ko++; console.log('  ÉCHEC ' + msg); } };

// Faux ticket LF7, 3 grilles jouées (une ligne par match, une colonne par grille, case 1-- / -N- / --2)
const COL = [['1', 'N', '2', '2', '1', 'N', '1'], ['2', '2', '1', 'N', '1', '1', 'N'], ['N', '1', '1', '2', '2', '1', '2']];
const CASE = { '1': '1--', N: '-N-', '2': '--2' };
const ticketHtml = (matchs, rot) => `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#c9c4b8}#t{width:640px;padding:28px 22px;background:#fbfaf5;font:17px/1.9 'DejaVu Sans Mono',monospace;color:#222;transform:rotate(${rot}deg);transform-origin:0 0;position:absolute;${rot ? 'left:' + (rot === 90 ? '700px' : '0') : 'left:0'};top:0}
.h{font-size:15px;color:#555}</style><div id="w"><div id="t"><div class="h">FDJ - LOTO FOOT 7 - Ticket d'essai</div>
${matchs.map((m, i) => `<div>${i + 1} ${m.d} / ${m.e} ${COL.map(c => CASE[c[i]]).join('|')}</div>`).join('')}
<div class="h">MONTANT TOTAL 3 EUR</div></div></div>`;

(async () => {
  await new Promise(ok => serveur.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + serveur.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { window.__PRONO_NOINTRO = true; });
  await ctx.addInitScript(b => {
    window.__PRONO_OCR = { script: b + '/nm/tesseract.js/dist/tesseract.min.js', workerPath: b + '/nm/tesseract.js/dist/worker.min.js', corePath: b + '/nm/tesseract.js-core', langPath: b + '/nm/@tesseract.js-data/eng/4.0.0_best_int' };
  }, base);
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());   // rien ne sort sur Internet
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const S = () => page.evaluate(() => window.__prono.S);

  await page.goto(base + '/index.html?apercu#grilles');
  await page.click('[data-act=exemplescat]'); await page.waitForTimeout(300);
  const gid = await page.locator('.cat').filter({ hasText: 'Loto Foot 7' }).locator('[data-jouer]').getAttribute('data-jouer');
  await page.click(`[data-jouer="${gid}"]`); await page.waitForTimeout(300);
  await page.click('[data-vue=flash]'); await page.waitForTimeout(200);
  const matchs = (await S()).g[gid].matchs;

  const photo = await browser.newPage({ viewport: { width: 900, height: 900 } });
  for (const [rot, nom] of [[0, 'droite'], [90, 'tournée d\'un quart de tour']]) {
    console.log('Photo ' + nom);
    await photo.setContent(ticketHtml(matchs, rot));
    const bx = await photo.evaluate(() => { const r = document.getElementById('t').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
    const fichier = { name: 'ticket.png', mimeType: 'image/png', buffer: await photo.screenshot({ clip: bx }) };
    const t0 = Date.now();
    await page.setInputFiles('#scanFile', fichier);
    await page.waitForSelector('.scan [data-act=scanok], .scan .alerte', { timeout: 240000 });
    const sc = await page.evaluate(() => window.__prono.scan);
    console.log('    (lecture : ' + Math.round((Date.now() - t0) / 1000) + ' s)');
    check(sc.etat === 'verif', 'ticket lu' + (sc.etat === 'erreur' ? ' (erreur : ' + sc.msg + ')' : ''));
    if (sc.etat !== 'verif') continue;
    check(sc.n === 7 && sc.lignes.length === 3, '7 matchs et 3 lignes trouvés (' + sc.n + ' / ' + sc.lignes.length + ')');
    const justes = sc.lignes.flatMap((c, j) => c.map((v, i) => v === COL[j][i])).filter(Boolean).length;
    check(justes === 21, justes + ' cases justes sur 21' + (justes < 21 ? ' — lu : ' + JSON.stringify(sc.lignes) : ''));
    check(sc.gid === gid, 'grille reconnue par les noms des équipes');
    await page.screenshot({ path: path.join(__dirname, 'captures', 'tel-7-scan-' + rot + '.png'), fullPage: true });
    if (rot) { await page.click('[data-act=scanno]'); continue; }
    // une case corrigée à la main avant d'enregistrer
    await page.selectOption('select[data-scl="2"][data-sci="6"]', '12');
    await page.click('[data-act=scanok][data-v=JULIEN]'); await page.waitForTimeout(500);
    const F = ((await S()).g[gid] || {}).flashC; // Loto Flash à deux (01/01/2027)
    check(F && F.etat === 'joue' && F.payeur === 'JULIEN', 'ticket déjà joué : enregistré comme joué, payé par Julien');
    const att = COL.map((c, j) => (j === 2 ? c.slice(0, 6).concat('12') : c).join(''));
    check(F && F.lignes.length === 3 && F.lignes.every((l, j) => l.c.join('') === att[j] && l.mode === 'pmu'), 'les 3 lignes enregistrées dans les flash (avec la correction), marquées « PMU »');
    check(await page.locator('.fl8 .md').filter({ hasText: 'PMU' }).count() === 3, 'lignes affichées « PMU (ticket scanné) »');
    check(await page.locator('.scan').count() === 0, 'écran de vérification fermé');
  }
  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close(); serveur.close();
  console.log(`\n${ok} réussies, ${ko} échouées`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
