"use strict";
const $ = i => document.getElementById(i), TAU = Math.PI*2;
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const lim = (x,a=0,b=1) => Math.max(a,Math.min(b,x)), mix = (a,b,p) => a+(b-a)*p, doux = p => p*p*(3-2*p);

/* ---------- ouverture du coffre : la clé vient du QR code ---------- */
async function ouvrir() {
  const oct = t => Uint8Array.from(atob(t.replace(/-/g,"+").replace(/_/g,"/")), c => c.charCodeAt(0));
  const [iv,data] = $("coffre").textContent.trim().split(".").map(oct);
  const k = await crypto.subtle.importKey("raw", oct(location.hash.slice(1)), "AES-GCM", false, ["decrypt"]);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv}, k, data)));
}
addEventListener("hashchange", () => location.reload());
ouvrir().then(demarrer, () => {
  $("main").style.visibility = $("son").style.visibility = "hidden";
  $("porte").innerHTML = "Presque !<small>Scanne le QR code de ta carte pour ouvrir ton cadeau.</small>";
});

function demarrer(D) {
const CASES = D.cases, N = CASES.length, STEP = 360/N;
document.title = D.titre; $("decor").innerHTML = D.decor;

/* ---------- son ---------- */
let ac, sortie, sound = true;
try { sound = localStorage.getItem("roue-son") !== "non" } catch {}
const showSound = () => { $("son").setAttribute("aria-pressed", sound); if (sortie) sortie.gain.value = sound ? .9 : 0 };
$("son").onclick = () => { sound = !sound; wake(); showSound(); try { localStorage.setItem("roue-son", sound?"oui":"non") } catch {} };
function wake() {
  try {
    if (!ac) { ac = new (window.AudioContext||window.webkitAudioContext)(); sortie = ac.createGain(); const c = ac.createDynamicsCompressor(); sortie.connect(c).connect(ac.destination); showSound() }
    ac.resume()?.catch?.(()=>{});
  } catch {}
}
document.addEventListener("visibilitychange", () => { if (ac) document.hidden ? ac.suspend() : ac.resume() });
function note(f, d, type="triangle", v=.12, s=ac?.currentTime, out=sortie, f2) {
  if (!ac) return;
  const o=ac.createOscillator(), g=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f,s);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2,s+d);
  g.gain.setValueAtTime(.0001,s); g.gain.linearRampToValueAtTime(v,s+.006); g.gain.exponentialRampToValueAtTime(.0008,s+d);
  o.connect(g).connect(out); o.start(s); o.stop(s+d+.02);
}
const beep = (f,d,type,v,t=0) => ac && note(f,d,type,v,ac.currentTime+t);
/* clac de la languette sur un clou : choc de bois, plus sourd et plus fort quand la roue ralentit */
let dernierClac = 0;
function clac(vite) {
  if (!ac || ac.currentTime-dernierClac < .034) return;
  const s = dernierClac = ac.currentTime, h = .94+Math.random()*.12, v = mix(.34,.13,vite);
  bruit(s,.028,v*1.5,"bandpass",2600*h); note(1150*h,.045,"triangle",v*.8,s,sortie,620*h); note(330*h,.07,"sine",v*.9,s,sortie,190);
}
/* souffle de la roue, qui suit sa vitesse */
let vent;
function souffler(q) {
  if (!ac) return;
  if (!vent) { bruit(ac.currentTime,.01,.001,"lowpass",300); const n=ac.createBufferSource(), f=ac.createBiquadFilter(), k=ac.createGain(); n.buffer=souffle; n.loop=true; f.type="bandpass"; f.Q.value=.7; k.gain.value=0; n.connect(f).connect(k).connect(sortie); n.start(); vent={n,f,k} }
  vent.k.gain.setTargetAtTime(q*.13,ac.currentTime,.06); vent.f.frequency.setTargetAtTime(250+q*900,ac.currentTime,.06);
  if (q===0) { const v=vent; vent=null; v.n.stop(ac.currentTime+.4) }
}
/* roulement de tambour qui monte, puis fanfare de cuivres, cymbale et carillon */
function roulement(d) { if (ac) for (let t=0,k=0;t<d;t+=.052,k++) { const v=mix(.02,.11,(t/d)**2)*(k%2?.8:1), s=ac.currentTime+t; bruit(s,.075,v,"bandpass",1900); note(185,.06,"triangle",v*.7,s,sortie,150) } }
function cuivre(f,s,d,v) {
  const l=ac.createBiquadFilter(), k=ac.createGain(); l.type="lowpass"; l.Q.value=1; l.frequency.setValueAtTime(f*1.5,s); l.frequency.linearRampToValueAtTime(f*5,s+.07); l.frequency.exponentialRampToValueAtTime(f*2.2,s+d);
  k.gain.setValueAtTime(.0001,s); k.gain.linearRampToValueAtTime(v,s+.035); k.gain.setValueAtTime(v*.85,s+d*.65); k.gain.exponentialRampToValueAtTime(.0006,s+d+.12); l.connect(k).connect(sortie);
  for (const z of [-6,5]) { const o=ac.createOscillator(); o.type="sawtooth"; o.frequency.value=f; o.detune.value=z; o.connect(l); o.start(s); o.stop(s+d+.15) }
}
function fanfare() {
  if (!ac) return; const s=ac.currentTime+.02;
  bruit(s,1.6,.2,"highpass",5200); note(65,.5,"sine",.4,s,sortie,45);
  for (const [t,d,...m] of [[0,.13,67,72,76],[.17,.13,67,72,76],[.34,.13,67,72,76],[.51,.34,69,72,77],[.89,.2,71,74,79],[1.13,1.3,72,76,79,84]]) m.forEach(x=>cuivre(hz(x-12),s+t,d,.075));
  bruit(s+1.13,2,.22,"highpass",4800); note(65,.7,"sine",.4,s+1.13,sortie,45);
  [84,88,91,96,91,96,100].forEach((m,i)=>note(hz(m),.9,"sine",.09,s+1.25+i*.09));
}
let souffle;
function bruit(s, d, v, type, fr, out=sortie) {
  if (!ac) return;
  if (!souffle) { souffle = ac.createBuffer(1,ac.sampleRate,ac.sampleRate); const b=souffle.getChannelData(0); for (let i=0;i<b.length;i++) b[i]=Math.random()*2-1 }
  const n=ac.createBufferSource(), f=ac.createBiquadFilter(), g=ac.createGain(); n.buffer=souffle; f.type=type; f.frequency.value=fr;
  g.gain.setValueAtTime(v,s); g.gain.exponentialRampToValueAtTime(.0005,s+d); n.connect(f).connect(g).connect(out); n.start(s,Math.random()*.5,d+.05);
}
/* « Vive le vent » (air de 1857, domaine public), joué en boîte à musique avec des grelots */
const AIR = "G1E'1D'1C'1G3G.5G.5G1E'1D'1C'1A4A1F'1E'1D'1B4G'1G'1F'1D'1E'4G1E'1D'1C'1G3G1G1E'1D'1C'1A3A1A1F'1E'1D'1G'1G'1G'1G'1A'1G'1F'1D'1C'2G'2"+
  "E'1E'1E'2E'1E'1E'2E'1G'1C'1.5D'.5E'4F'1F'1F'1.5F'.5F'1E'1E'1E'.5E'.5E'1D'1D'1E'1D'2G'2E'1E'1E'2E'1E'1E'2E'1G'1C'1.5D'.5E'4F'1F'1F'1.5F'.5F'1E'1E'1E'.5E'.5G'1G'1F'1D'1C'4";
const BASSE = "CCCFFGGCCCCFFGGCCCCCFCDGCCCCFCGC", DT = {C:0,D:2,E:4,F:5,G:7,A:9,B:11}, hz = m => 440*2**((m-69)/12);
let musique;
function jouer() {
  if (!ac || musique) return;
  musique = ac.createGain(); musique.gain.value = .75; musique.connect(sortie);
  const q=.335, tour = s => {
    let t=s; for (const [,n,o,d] of AIR.matchAll(/([A-G])('?)(\d*\.?\d+)/g)) {
      const f=hz(72+DT[n]+(o?12:0)-(o?0:0)-12); note(f*2,1.1,"sine",.15,t,musique); note(f*4,.5,"sine",.045,t,musique); note(f,.9,"triangle",.06,t,musique); t+=d*q }
    [...BASSE].forEach((c,i) => { const b=48+DT[c], x=s+i*4*q; note(hz(b),.9,"triangle",.12,x,musique);
      for (const [k,m] of [[1,7],[2,12],[3,7]]) note(hz(b+m),.6,"triangle",.05,x+k*q,musique);
      for (let k=0;k<8;k++) bruit(x+k*q/2,.07,k%2?.018:.04,"highpass",7000,musique) });
    return t };
  let fin = tour(ac.currentTime+.1);
  musique.boucle = setInterval(() => { if (ac.currentTime>fin-1) fin = tour(fin) }, 400);
}
function taire() { if (musique) { clearInterval(musique.boucle); musique.gain.setTargetAtTime(0,ac.currentTime,.35); const m=musique; setTimeout(()=>m.disconnect(),2500); musique=null } }

/* ---------- roue ---------- */
const COL = [["#c9151f","#ffffff","#d9303a","#e8404a","#a30d17"],["#fff6e0","#8d1019","#ffecc4","#ffffff","#f6dfae"],["#0f5a41","#ffffff","#17694e","#1f7d5c","#0a412e"],["#ffc531","#5a1a08","#ffd45e","#ffe08a","#f0a615"]];
const pt = (r,d) => { const a=(d-90)*Math.PI/180; return (r*Math.cos(a)).toFixed(1)+" "+(r*Math.sin(a)).toFixed(1) };
const esc = s => s.replace(/[&<>"']/g, c => "&#"+c.charCodeAt(0)+";"), colour = i => COL[i%COL.length];
$("wheel").innerHTML = "<defs>" + COL.map((k,i)=>`<radialGradient id="k${i}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="203"><stop offset=".15" stop-color="${k[3]}"/><stop offset=".7" stop-color="${k[0]}"/><stop offset="1" stop-color="${k[4]}"/></radialGradient>`).join("") + `<path id="arc" d="M${pt(166,-STEP/2)}A166 166 0 0 1 ${pt(166,STEP/2)}"/></defs>` +
  CASES.map((x,i) => `<g transform="rotate(${i*STEP})"><path d="M0 0L${pt(204,-STEP/2)}A204 204 0 0 1 ${pt(204,STEP/2)}Z" fill="url(#k${i%COL.length})"/>
    <text fill="${colour(i)[1]}"><textPath href="#arc" startOffset="50%">${esc(x.r)}</textPath></text><g transform="translate(0 -117) scale(.86)">${x.i}</g></g>`).join("") +
  CASES.map((x,i) => `<path d="M0 0L${pt(204,(i+.5)*STEP)}" stroke="#7a4a0c" stroke-width="5"/><path d="M0 0L${pt(204,(i+.5)*STEP)}" stroke="#ffd96b" stroke-width="2.600"/>`).join("") +
  Array.from({length:24},(_,i)=>`<g transform="translate(${pt(196,(i+.5)*15)})"><circle r="4.600" fill="#5c3507"/><circle r="3.300" cx="-.5" cy="-.5" fill="#ffe184"/></g>`).join("");
$("lampes").innerHTML = Array.from({length:32},(_,i)=>`<circle class="b" r="5" stroke-width="5" transform="translate(${pt(219,(i+.5)*11.25)})"/>`).join("");
$("neige").innerHTML = Array.from({length:26},()=>{const z=4+Math.random()*7;return `<i style="left:${Math.random()*100}%;width:${z}px;height:${z}px;opacity:${.5+Math.random()*.5};animation-duration:${7+Math.random()*9}s;animation-delay:-${Math.random()*16}s"></i>`}).join("");

let vitesse = 0, rot = 0, busy = false, kick = 0, lastPeg = 0;
const flap = $("flap");
/* Deux jeux au choix, un seul vrai tirage gardé dans le téléphone (« ?essai » dans l'adresse = essai, rien n'est gardé).
   Roue : COUPS tours ; chaque cadeau peut être gardé ou refusé tant qu'il reste des tours ; la case « libre » en ajoute 2, une fois.
   Boîtes : une seule boîte, résultat définitif.
   tirage = {jeu, r: cadeau, m: métier, fini, coups, libre, refus[]} ou {jeu, r, m, fini, boites[], b} */
const ESSAI = /[?&]essai\b/.test(location.search), CLE = "cadeau-tirage-3", COUPS = D.coups;
let tirage = null, choisie = -1;
const caseDe = r => CASES.findIndex(x=>x.r===r);
const relire = () => { if (!ESSAI && !tirage) try { const t=JSON.parse(localStorage.getItem(CLE)); if (t && caseDe(t.r)>=0) tirage=t } catch {} return tirage };
const garde = () => { if (!ESSAI) try { localStorage.setItem(CLE, JSON.stringify(tirage)) } catch {} };
const hasardVrai = n => { const b=new Uint32Array(1), max=2**32-2**32%n; do crypto.getRandomValues(b); while (b[0]>=max); return b[0]%n };
const metier = i => CASES[i].metiers ? hasardVrai(CASES[i].metiers.length) : 0;
/* le vrai nom d'un lot surprise (r2) n'apparaît que s'il est sorti */
const nom = r => { const x=CASES[caseDe(r)]; return x.r2 && tirage && (tirage.r===r || tirage.refus?.includes(r)) ? x.r2 : r };
const etiquettes = () => document.querySelectorAll("#wheel textPath").forEach((e,i)=>e.textContent=nom(CASES[i].r));
const numero = () => caseDe(tirage.r);
const libre = () => !!tirage && !!CASES[numero()].libre;
const aJouer = () => !tirage || libre();
const pluriel = n => n+(n>1?" coups":" coup");
const jeu = () => $("main").dataset.jeu;

function affiche() {
  const j=jeu(), t=tirage; let s; etiquettes();
  if (j==="menu") s = D.menu.note;
  else if (t?.fini) s = j==="boites" ? "Voilà ce que cachaient les boîtes." : "Le sort a parlé.\nRésultat définitif.";
  else if (j==="boites") s = choisie<0 ? "Une seule boîte, un seul coup.\nTouche celle qui t'attire." : "Celle-là ? Tu es sûre ?\nTu peux encore changer.";
  else s = !t ? `Tu as ${pluriel(COUPS)}.\nUn cadeau te déplaît ? Tu rejoues.` : libre() ? `Il te reste ${pluriel(t.coups)} !` : "Tu gardes ton cadeau,\nou tu rejoues ?";
  $("reste").textContent = (ESSAI ? "ESSAI, ça ne compte pas.\n" : "")+s;
  $("h1").textContent = j==="menu" ? D.menu.titre : D.h1;
  $("go").textContent = j==="boites" ? (t ? "Mon cadeau" : "Je l'ouvre !") : aJouer() ? "Tourner !" : "Mon cadeau";
  $("go").style.visibility = j==="boites" && !t && choisie<0 ? "hidden" : "";
  $("retour").hidden = j==="menu" || !!t;
}
function mode(j) { $("main").dataset.jeu=j; choisie=-1; if (j==="roue" && tirage) setRot(-numero()*STEP); dessineBoites(); affiche() }

/* ---------- le choix du jeu ---------- */
const PAPIER = [["#d3202a","#a81620","#e23a40","#ffc61a"],["#0f5a41","#0a412e","#17694e","#fff6e0"],["#ffc531","#eda90d","#ffd96b","#d3202a"],["#fff6e0","#ecd9ac","#ffffff","#0f5a41"],["#2f6fb0","#235588","#4688ca","#ffffff"],["#d3202a","#a81620","#e23a40","#ffffff"],["#ffc531","#eda90d","#ffd96b","#0f5a41"],["#0f5a41","#0a412e","#17694e","#ffc531"],["#fff6e0","#ecd9ac","#ffffff","#d3202a"]];
const boite = (i, icone="") => { const [a,b,l,r]=PAPIER[i%9], motif=i%3; return `<svg viewBox="-50 -64 100 100" aria-hidden="true"><ellipse cy="33" rx="42" ry="4" fill="#3a0a0d" opacity=".22"/>
  <g class="dedans"><path d="M-30-14-46-62H46L30-14Z" fill="#fff3c4" opacity=".35"/><g transform="translate(0 -30) scale(.82)">${icone}</g></g>
  <path d="M-33-12H33V33H-33Z" fill="${a}"/>${motif===1 ? [-24,-14,14].map(x=>`<path d="M${x}-12v45" stroke="${l}" stroke-width="4"/>`).join("") : motif===2 ? [[-23,0],[-15,13],[-24,25],[15,1],[14,24]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.200" fill="${l}"/>`).join("") : ""}<path d="M20-12H33V33H20Z" fill="${b}"/><path d="M-7-12H7V33H-7Z" fill="${r}"/>
  <g class="couvercle"><path d="M-38-27H38V-11H-38Z" fill="${l}"/><path d="M22-27H38V-11H22Z" fill="${a}"/><path d="M-7-27H7V-11H-7Z" fill="${r}"/><path d="M0-27C8-54 42-50 30-32 22-24 8-26 0-27-8-26-22-24-30-32-42-50-8-54 0-27Z" fill="${r}"/><path d="M-6-30C-14-40-28-42-26-34-20-29-12-29-6-30ZM6-30C14-40 28-42 26-34 20-29 12-29 6-30Z" fill="#000" opacity=".16"/><circle cy="-28" r="6" fill="${r}"/><circle cy="-28" r="6" fill="#000" opacity=".12"/></g></svg>` };
const miniRoue = `<svg viewBox="-52 -56 104 108" aria-hidden="true"><circle r="50" fill="#5c3507"/><circle r="48" fill="url(#or)"/><circle r="42" fill="#7a1118"/>${CASES.map((x,i)=>`<path d="M0 0L${pt(39,(i-.5)*STEP)}A39 39 0 0 1 ${pt(39,(i+.5)*STEP)}Z" fill="${COL[i%4][0]}" stroke="#ffd96b"/>`).join("")}<circle r="10" fill="url(#or)"/><circle r="6" fill="#d3202a"/><path d="M-8-55H8L0-38Z" fill="url(#or)" stroke="#5c3507"/></svg>`;
$("menu").innerHTML = [["roue",miniRoue],["boites",`<span class="trio">${boite(1)}${boite(2)}${boite(0)}</span>`]].map(([k,d])=>{ const x=D.menu[k]; return `<button id="jeu-${k}">${d}<span><b>${esc(x.t)}</b><em>${esc(x.a)}</em>${x.l.map(l=>`<small>${esc(l)}</small>`).join("")}</span></button>` }).join("");
$("jeu-roue").onclick = () => { wake(); clac(.2); mode("roue") };
$("jeu-boites").onclick = () => { wake(); clac(.2); mode("boites") };
$("retour").onclick = () => mode("menu");

/* ---------- les boîtes ---------- */
function dessineBoites() {
  const t = tirage?.jeu==="boites" ? tirage : null, nb = D.boites.length;
  $("grille").className = t ? "fini" : choisie>=0 ? "vise" : "";
  $("grille").innerHTML = [0,1,2].map(l=>`<div class="rang">${[0,1,2].map(k=>{ const i=l*3+k; if (i>=nb) return ""; const r=t?.boites[i];
    return `<button class="boite${(t?t.b:choisie)===i?" moi":""}" data-i="${i}" aria-label="Boîte ${i+1}${r?" : "+esc(nom(r)):""}" style="--d:${(i*.37%1).toFixed(2)}s"${t?" tabindex=-1":""}>${boite(i, r?CASES[caseDe(r)].i:"")}<span>${r?esc(nom(r)):""}</span></button>` }).join("")}</div>`).join("");
}
$("grille").onclick = e => { const b=e.target.closest(".boite"); if (!b || busy || relire()) return; wake(); choisie=+b.dataset.i; dessineBoites(); affiche(); beep(520+choisie*40,.12,"triangle",.16) };
function ouvreBoite() {
  if (busy) return; busy=true; wake();
  if (relire()) return reveal(numero());
  const L=[...D.boites]; for (let i=L.length-1;i>0;i--) { const k=hasardVrai(i+1); [L[i],L[k]]=[L[k],L[i]] }
  const i=caseDe(L[choisie]); tirage={jeu:"boites",r:L[choisie],m:metier(i),fini:true,boites:L,b:choisie}; garde();
  $("go").style.visibility="hidden"; $("retour").hidden=true; $("reste").textContent="Attention, ça s'ouvre…";
  if (calm) { dessineBoites(); return setTimeout(()=>reveal(i),300) }
  const b=$("grille").querySelector(".moi"), z=b.getBoundingClientRect(), k=Math.min(2.7,innerWidth*.8/z.width), G=$("grille"); G.classList.add("ouvre");
  b.style.transform=`translate(${innerWidth/2-z.left-z.width/2}px,${innerHeight*.5-z.top-z.height/2}px) scale(${k})`;
  roulement(2.5); for (let q=0;q<9;q++) setTimeout(()=>{ if (ac) bruit(ac.currentTime,.05,.1,"bandpass",700) },700+q*200);
  setTimeout(()=>{ b.classList.add("ouverte"); burst(.5,.45,120); if (ac) { bruit(ac.currentTime,.5,.25,"highpass",3500); [784,988,1175,1568].forEach((f,x)=>beep(f,.6,"triangle",.13,x*.06)) } },2650);
  setTimeout(()=>{ reveal(i); setTimeout(dessineBoites,900) },3500);
}

/* ---------- la roue tourne ---------- */
function setRot(r) {
  rot = r; $("wheel").style.transform = `rotate(${r}deg)`;
  const peg = Math.floor(r/15);
  if (peg !== lastPeg) { lastPeg = peg; kick = -26; clac(vitesse) }
}
function spin(dir=1, force=1, encore=false) {
  if (busy) return;
  busy = true; wake(); relire();
  if (tirage && (tirage.jeu!=="roue" || tirage.fini || !(libre() || encore))) { mode(tirage.jeu); return reveal(numero()) }
  $("go").disabled = true; $("retour").hidden = true;
  const t = tirage || {jeu:"roue",coups:COUPS,libre:false,refus:[]};
  if (tirage && !libre()) t.refus.push(t.r); /* un cadeau refusé ne revient pas, la case « libre » non plus */
  const choix = CASES.map((x,i)=>i).filter(i => !(t.libre && CASES[i].libre) && !t.refus.includes(CASES[i].r));
  const win = choix[hasardVrai(choix.length)];
  t.r = CASES[win].r; t.m = metier(win); t.coups--;
  if (CASES[win].libre) { t.libre = true; t.coups += 2 }
  t.fini = t.coups===0; tirage = t; garde();
  const from = rot, mod = x => ((x%360)+360)%360, aim = -win*STEP + (Math.random()-.5)*STEP*.7;
  const turns = Math.round(6+2*force)*360, to = dir>0 ? from+mod(aim-from)+turns : from-mod(from-aim)-turns;
  if (calm) { setRot(to); return setTimeout(()=>reveal(win),300) }
  const T = 8200+900*force; let t0, tambour = false; $("stage").classList.add("tourne");
  requestAnimationFrame(function f(t) {
    t0 ??= t; const p = Math.min(1,(t-t0)/T); vitesse = (1-p)**3; souffler(p<1?vitesse:0);
    if (p>.68 && !tambour) { tambour = true; roulement(T*.32/1000) }
    setRot(from+(to-from)*(1-(1-p)**4)); kick *= .8; flap.style.transform = `rotate(${kick*dir}deg)`;
    if (p<1) requestAnimationFrame(f); else { flap.style.transform=""; $("stage").classList.remove("tourne"); setTimeout(()=>reveal(win),650) }
  });
}
$("go").onclick = () => jeu()==="boites" ? ouvreBoite() : spin();
let drag = null;
const angle = e => { const b=$("stage").getBoundingClientRect(); return Math.atan2(e.clientY-b.top-b.height/2, e.clientX-b.left-b.width/2)*180/Math.PI };
$("wheel").onpointerdown = e => { if (busy || (relire(), !aJouer())) return; wake(); $("wheel").setPointerCapture(e.pointerId); drag={a:angle(e),t:e.timeStamp,v:0,sum:0} };
$("wheel").onpointermove = e => {
  if (!drag) return;
  const a=angle(e); let d=a-drag.a; if (d>180) d-=360; if (d<-180) d+=360;
  drag.v=drag.v*.5+(d/Math.max(1,e.timeStamp-drag.t))*.5; drag.sum+=Math.abs(d); drag.a=a; drag.t=e.timeStamp; setRot(rot+d);
};
$("wheel").onpointerup = e => {
  if (!drag) return; const {v,sum,t}=drag; drag=null;
  if (sum<4) spin(); else if (Math.abs(v)>.08 && e.timeStamp-t<120) spin(Math.sign(v), Math.min(2,Math.abs(v)));
};
$("wheel").onpointercancel = () => drag=null;

/* ---------- réponse ---------- */
let boule;
function reveal(i) {
  const c=CASES[i], R=$("res"), k = c.final ? ["#14285a","#ffffff","#1c3570"] : colour(i);
  ["--c","--t","--r"].forEach((n,x) => R.style.setProperty(n,k[x]));
  R.classList.toggle("final", !!c.final);
  const mot = Math.max(...c.t.split(" ").map(m=>m.length)), max = c.final ? Math.min(innerWidth*.13,innerHeight*.085) : innerWidth*.135;
  $("ans").style.fontSize = Math.min(104, max, (innerWidth-40)/(mot*.74))+"px";
  $("ans").textContent = c.t; $("more").textContent = c.p; clearTimeout(boule);
  boutons();
  R.classList.add("open"); $("main").inert = true; $("ans").focus({preventScroll:true});
  const fete = () => { fanfare(); try { navigator.vibrate?.([60,40,120]) } catch {}
    if (!calm) { burst(.5,.24,110); setTimeout(()=>{burst(0,.75,60,1);burst(1,.75,60,-1)},450) } };
  if (c.metiers) {
    const b=document.createElement("b"), M=c.metiers; $("more").append(b); $("more").className="vite"; $("again").disabled=$("garder").disabled=true;
    let n=0; const fin = calm?1:22; let x=((tirage.m-fin)%M.length+M.length)%M.length;
    (function f() { x=(x+1)%M.length; b.textContent=M[x]+(++n>=fin?" !":""); clac(.3);
      if (n<fin) boule=setTimeout(f, 60+(n/fin)**3*330); else { $("more").className=""; $("again").disabled=$("garder").disabled=false; fete() } })();
  } else fete();
  if (c.final) { 
    if (!calm) for (const [t,a,b] of [[1300,.2,.3],[2000,.8,.25],[2800,.5,.4],[3700,.3,.2],[4400,.7,.35]]) setTimeout(()=>burst(a,b,70),t) }
}
function boutons() {
  const t=tirage, choix=t.jeu==="roue" && !t.fini && !libre();
  $("garder").hidden = $("alerte").hidden = !choix;
  $("alerte").textContent = t.coups===1 ? "Si tu rejoues, tu perds ce cadeau et le suivant est définitif." : `Si tu rejoues, tu perds ce cadeau. Il te reste ${pluriel(t.coups)}.`;
  $("again").textContent = t.jeu==="boites" ? "Voir les autres boîtes" : libre() ? `Je joue mes ${pluriel(t.coups)}` : choix ? "Je rejoue" : "Revoir la roue";
}
const ferme = () => { $("res").classList.remove("open"); affiche(); $("main").inert=false; busy=false; $("go").disabled=false; $("go").focus({preventScroll:true}) };
$("again").onclick = () => { const encore=!tirage.fini && !libre(); ferme(); if (encore) setTimeout(()=>spin(1,1,true),700) };
$("garder").onclick = () => { tirage.fini=true; garde(); boutons(); $("again").focus({preventScroll:true}); fanfare(); if (!calm) { burst(0,.75,60,1); burst(1,.75,60,-1) } };

mode(relire() ? tirage.jeu : "menu");

/* ---------- confettis, et ouverture : les carrés du QR code qui explosent en neige ---------- */
const cv=$("fx"), g=cv.getContext("2d"), TINT=["#ffc61a","#d3202a","#b5e2ee","#ffffff","#0f4433"];
let W,H,bits=[],run=false,intro=null,prev=0;
function burst(x,y,n,side=0) {
  for (let i=0;i<n;i++) { const a=side? -Math.PI/2+side*(.25+Math.random()*.6) : Math.random()*TAU, v=(side?13:4)+Math.random()*13;
    bits.push({x:x*W,y:y*H,vx:Math.cos(a)*v,vy:Math.sin(a)*v-(side?5:4),s:7+Math.random()*9,r:Math.random()*6,w:(Math.random()-.5)*.3,f:Math.random()*6,c:TINT[i%5]}) }
  start();
}
function start(){ if(!run){run=true;prev=0;requestAnimationFrame(tick)} }
function tick(now) {
  const k=prev?Math.min(3,(now-prev)/16.7):1; prev=now; g.clearRect(0,0,W,H);
  if (intro) {
    intro.t0??=now; const t=now-intro.t0; g.fillStyle="#fff"; g.fillRect(0,0,W,H);
    if (t<1150) for (const m of intro.m) { const p=lim((t-m.d)/200), z=intro.u*p*(t>950?1-(t-950)/900:1);
      g.fillStyle="#0f4433"; g.fillRect(m.x+(intro.u-z)/2,m.y+(intro.u-z)/2,z+.5,z+.5) }
    else {
      if (!intro.boom) { intro.boom=true;
        for (const m of intro.m) { const dx=m.x-W/2, dy=m.y-H/2, l=Math.hypot(dx,dy)||1, v=5+Math.random()*15;
          bits.push({x:m.x,y:m.y,vx:dx/l*v,vy:dy/l*v-3,s:intro.u*(.7+Math.random()*.6),r:0,w:(Math.random()-.5)*.4,f:0,c:Math.random()<.75?"#fff":TINT[Math.random()*4|0]}) } }
      const p=lim((t-1150)/650); g.globalCompositeOperation="destination-out"; g.beginPath(); g.arc(W/2,H/2,Math.hypot(W,H)*.52*p*p,0,TAU); g.fill();
      g.globalCompositeOperation="source-over"; if (p===1) intro=null;
    }
  }
  bits=bits.filter(b=>b.y<H+40);
  for (const b of bits) {
    b.vx*=.985**k; b.vy=b.vy*.985**k+.32*k; b.x+=b.vx*k; b.y+=b.vy*k; b.r+=b.w*k; b.f+=.12*k;
    g.save(); g.translate(b.x,b.y); g.rotate(b.r); g.scale(1,Math.cos(b.f)); g.fillStyle=b.c; g.fillRect(-b.s/2,-b.s/2,b.s,b.s); g.restore();
  }
  if (bits.length||intro) requestAnimationFrame(tick); else { run=false; g.clearRect(0,0,W,H) }
}

/* ---------- le film ---------- */
const fv=$("film"), c=fv.getContext("2d");
let u, sol, fond, maisons=[], T=0, amb=0, lance=false, ouvert=-1, filme=true, vuT=0, dpr=1;
const hasard = n => { const x=Math.sin(n*127.1+31.7)*43758.5453; return x-Math.floor(x) };
const ellipse = (x,x2,y,ry,rx=0) => { c.beginPath(); c.ellipse(x,x2,y,ry,rx,0,TAU); c.fill() };
const forme = (k,col,p) => { k.fillStyle=col; k.beginPath(); p.forEach(([x,y],i)=>i?k.lineTo(x,y):k.moveTo(x,y)); k.closePath(); k.fill() };
const lune = () => [W/2+Math.min(14*u,W*.14), H*.29, 13*u];

function taille() {
  dpr=Math.min(2,devicePixelRatio||1); W=innerWidth; H=innerHeight;
  for (const [e,x] of [[cv,g],[fv,c]]) { e.width=W*dpr; e.height=H*dpr; x.setTransform(dpr,0,0,dpr,0,0) }
  if (!filme) return;
  u=Math.min(W/100,H/165); sol=H*.7;
  fond=document.createElement("canvas"); fond.width=W*dpr; fond.height=H*dpr; const f=fond.getContext("2d"); f.scale(dpr,dpr);
  let d=f.createLinearGradient(0,0,0,sol); d.addColorStop(0,"#0b1738"); d.addColorStop(.55,"#223f7c"); d.addColorStop(1,"#6d86c4"); f.fillStyle=d; f.fillRect(0,0,W,H);
  const [lx,ly,lr]=lune(); d=f.createRadialGradient(lx,ly,lr*.8,lx,ly,lr*3.4); d.addColorStop(0,"#fff3c455"); d.addColorStop(1,"#fff3c400"); f.fillStyle=d; f.fillRect(0,0,W,sol);
  f.fillStyle="#fff3cf"; f.beginPath(); f.arc(lx,ly,lr,0,TAU); f.fill(); f.fillStyle="#eedfae"; for (const [a,b,r] of [[-.35,-.2,.2],[.3,.25,.26],[.1,-.5,.12],[-.25,.45,.14]]) { f.beginPath(); f.arc(lx+a*lr,ly+b*lr,r*lr,0,TAU); f.fill() }
  /* montagnes */
  for (let i=-1;i*34*u<W+34*u;i++) { const x=i*34*u+hasard(i)*12*u, h=(24+hasard(i+9)*20)*u, l=30*u, y=sol+2*u;
    forme(f,"#41599a",[[x-l,y],[x,y-h],[x+l,y]]); forme(f,"#354b88",[[x,y-h],[x+l,y],[x+l*.15,y]]);
    forme(f,"#dbe6fb",[[x-l*.3,y-h*.7],[x,y-h],[x+l*.3,y-h*.7],[x+l*.12,y-h*.76],[x,y-h*.66],[x-l*.14,y-h*.76]]) }
  f.fillStyle="#9fb6e4"; f.beginPath(); f.moveTo(0,H); for (let x=0;x<=W+10;x+=10) f.lineTo(x,sol-2*u+Math.sin(x/(17*u)+1)*2.2*u); f.lineTo(W+10,H); f.fill();
  /* village */
  maisons=[]; const n=Math.ceil(W/2/(15*u))+1, MUR=["#a63d3a","#d08a3c","#3f7f7a","#8a4a6b","#c0563c","#4f6fa8"];
  for (let i=-n;i<=n;i++) { const w=(11.5+hasard(i+50)*2.5)*u, h=(9+hasard(i+70)*5)*u, x=W/2+i*15*u-w/2, y=sol+(4+hasard(i+30)*3)*u, eglise=i===-1;
    const mur=eglise?"#d9cdb4":MUR[(i+60)%6];
    if (eglise) { forme(f,"#c3b596",[[x+w*.3,y-h],[x+w*.3,y-h-12*u],[x+w*.7,y-h-12*u],[x+w*.7,y-h]]); forme(f,"#7a2f38",[[x+w*.22,y-h-12*u],[x+w*.5,y-h-24*u],[x+w*.78,y-h-12*u]]); forme(f,"#fff",[[x+w*.38,y-h-19*u],[x+w*.5,y-h-24*u],[x+w*.62,y-h-19*u]]) }
    else { f.fillStyle="#5a2a2a"; f.fillRect(x+w*.68,y-h-6.5*u,2*u,5*u); f.fillStyle="#fff"; f.fillRect(x+w*.68-.3*u,y-h-7.2*u,2.6*u,1.1*u) }
    f.fillStyle=mur; f.fillRect(x,y-h,w,h+3*u); f.fillStyle="#0b173833"; f.fillRect(x+w*.62,y-h,w*.38,h+3*u);
    forme(f,"#f3f8ff",[[x-1.4*u,y-h+.6*u],[x+w/2,y-h-7*u],[x+w+1.4*u,y-h+.6*u]]); forme(f,"#c3d5f3",[[x+w/2,y-h-7*u],[x+w+1.4*u,y-h+.6*u],[x+w*.6,y-h+.6*u]]);
    f.fillStyle="#4a2420"; f.fillRect(x+w*.42,y-4.6*u,2.6*u,7*u);
    maisons.push({t:.9+((i+n)*7%(2*n+1))/(2*n+1)*5, cheminee:eglise?null:[x+w*.68+u,y-h-7*u], f:[[x+w*.14,y-h*.78],[x+w*.68,y-h*.78]].concat(eglise?[[x+w*.42,y-h-8*u]]:[])}) }
  d=f.createLinearGradient(0,sol,0,H); d.addColorStop(0,"#e9f1ff"); d.addColorStop(1,"#a9c0ea"); f.fillStyle=d; f.beginPath(); f.moveTo(0,H); for (let x=0;x<=W+10;x+=10) f.lineTo(x,sol+8*u+Math.sin(x/(24*u)+2.4)*2.4*u); f.lineTo(W+10,H); f.fill();
  /* sapin */
  const sx=W/2+Math.min(35*u,W*.36), sy=sol+22*u; f.fillStyle="#7f9ccf55"; f.beginPath(); f.ellipse(sx,sy,15*u,2.4*u,0,0,TAU); f.fill(); f.fillStyle="#5a3320"; f.fillRect(sx-1.6*u,sy-6*u,3.2*u,6*u);
  for (let k=0;k<4;k++) { const y=sy-4*u-k*9*u, l=(14-k*2.9)*u, h=14*u; forme(f,"#14593f",[[sx-l,y],[sx,y-h],[sx+l,y]]); forme(f,"#0d4230",[[sx,y-h],[sx+l,y],[sx+l*.1,y]]);
    f.fillStyle="#f3f8ff"; f.beginPath(); f.moveTo(sx-l,y); f.quadraticCurveTo(sx-l*.6,y-2.6*u,sx-l*.35,y-.4*u); f.quadraticCurveTo(sx,y-3*u,sx+l*.35,y-.4*u); f.quadraticCurveTo(sx+l*.6,y-2.6*u,sx+l,y); f.quadraticCurveTo(sx,y+1.6*u,sx-l,y); f.fill() }
  sapin=[sx,sy];
}
let sapin=[0,0];

function renne(x,y,a,rouge) {
  c.save(); c.translate(x,y+Math.sin(a)*.8); c.strokeStyle="#6b3f22"; c.lineCap="round"; c.lineWidth=1.1;
  for (const [px,ph] of [[-4,0],[-3,2.6],[4,1.2],[5,3.8]]) { const z=Math.sin(a+ph)*.7; c.beginPath(); c.moveTo(px,1.5); c.lineTo(px+z*3,5); c.lineTo(px+z*5-1,8.4); c.stroke() }
  c.fillStyle="#9a6236"; ellipse(0,0,6,3); c.fillStyle="#b57c4b"; ellipse(-.6,-.9,4.6,1.7); forme(c,"#9a6236",[[3,-1],[6.4,-8],[9,-7],[6,1.4]]);
  c.fillStyle="#9a6236"; ellipse(9.4,-8,2.9,1.7); c.fillStyle="#fff"; ellipse(-6,-1.4,1,1); c.fillStyle=rouge?"#ff3b30":"#3a2013"; ellipse(12,-7.8,rouge?1.1:.7,rouge?1.1:.7); c.fillStyle="#1c0f08"; ellipse(9.6,-8.6,.4,.4);
  c.strokeStyle="#ecd9b0"; c.lineWidth=.8; c.beginPath(); c.moveTo(8,-9.4); c.lineTo(6.6,-14); c.moveTo(7.3,-12); c.lineTo(9.6,-14); c.moveTo(7.7,-10.6); c.lineTo(5,-12); c.stroke();
  c.strokeStyle="#d3202a"; c.lineWidth=1; c.beginPath(); c.moveTo(4.8,-4.6); c.lineTo(7.6,-3); c.stroke(); c.restore();
}
function traineau(x,y,s,a) {
  c.save(); c.translate(x,y); c.scale(s,s); c.rotate(-.06);
  c.strokeStyle="#ffd451"; c.lineWidth=.5; c.beginPath(); c.moveTo(9,-4); c.quadraticCurveTo(30,-1,64,-3); c.stroke();
  [27,43,59].forEach((d,i)=>renne(d,-1,a*9+i*1.9,i===2));
  c.fillStyle="#8a5a2c"; c.beginPath(); c.ellipse(-8,-11,7.5,8,-.2,0,TAU); c.fill(); c.fillStyle="#d3202a"; c.fillRect(-13,-20,4,5); c.fillStyle="#2a8a63"; c.fillRect(-7.5,-21,4.5,5); c.fillStyle="#ffd451"; c.fillRect(-11.4,-20,.9,5); c.fillRect(-5.7,-21,.9,5);
  c.fillStyle="#d3202a"; ellipse(3,-9.5,4.8,6.4); c.fillStyle="#fff"; ellipse(4.4,-12.4,3.1,3.5); c.fillStyle="#f3c2a0"; ellipse(4.8,-15.2,2.5,2.4); forme(c,"#d3202a",[[2,-16.4],[7,-17],[-2.5,-21.6+Math.sin(a*9)*.8]]); c.fillStyle="#fff"; ellipse(-2.6,-21.4+Math.sin(a*9)*.8,1.1,1.1); c.fillRect(1.8,-17.4,5.6,1.5); c.fillStyle="#1c0f08"; ellipse(5.9,-15.4,.4,.4);
  c.strokeStyle="#d3202a"; c.lineWidth=2.6; c.lineCap="round"; c.beginPath(); c.moveTo(4,-9); c.lineTo(9,-6+Math.sin(a*9)); c.stroke();
  c.fillStyle="#b3141e"; c.beginPath(); c.moveTo(-17,-10); c.quadraticCurveTo(-13,-3,-4,-5); c.quadraticCurveTo(5,-6,9,-9); c.quadraticCurveTo(12,-2,7,2); c.lineTo(-11,2); c.quadraticCurveTo(-17,-1,-17,-10); c.fill();
  c.strokeStyle="#ffd451"; c.lineWidth=1.2; c.beginPath(); c.moveTo(-16,6); c.lineTo(9,6); c.quadraticCurveTo(15,5,13,0); c.moveTo(-9,2); c.lineTo(-10,6); c.moveTo(4,2); c.lineTo(5,6); c.stroke(); c.restore();
}
function cadeau(x,y,s,r,to) { /* origine : milieu du bas */
  c.save(); c.translate(x,y); c.scale(s,s); c.translate(0,-9); c.rotate(r); c.translate(0,9);
  c.fillStyle="#7f9ccf66"; if (!r||to>=0) ellipse(0,0,15,2);
  c.fillStyle="#d3202a"; c.fillRect(-11,-15,22,15); c.fillStyle="#a81620"; c.fillRect(4.5,-15,6.5,15); c.fillStyle="#ffc61a"; c.fillRect(-2.4,-15,4.8,15);
  if (to>=0) { const p=lim(to/.9); c.translate(p*9,-p*p*70-p*30); c.rotate(p*2.4) }
  c.fillStyle="#e23a40"; c.fillRect(-12.5,-20,25,5.6); c.fillStyle="#b81f26"; c.fillRect(5,-20,7.5,5.6); c.fillStyle="#ffd451"; c.fillRect(-2.4,-20,4.8,5.6);
  c.fillStyle="#ffc61a"; for (const z of [-1,1]) { c.beginPath(); c.moveTo(0,-20); c.bezierCurveTo(z*3,-30,z*14,-29,z*10,-22); c.quadraticCurveTo(z*7,-19,0,-20); c.fill() } c.fillStyle="#eda90d"; ellipse(0,-20.6,2,2); c.restore();
}
const LACHE=14, CHOC=16.6, FIN=32.5;
const vol = t => { const p=(t-10.4)/7.2; return [mix(-70*u,W+40*u,p), H*.31-Math.sin(p*Math.PI)*4*u] };

function dessine() {
  c.drawImage(fond,0,0,W,H);
  for (let i=0;i<70;i++) { c.globalAlpha=.35+.65*Math.abs(Math.sin(amb*(.5+hasard(i+300))+i)); c.fillStyle="#fff"; const r=.6+hasard(i+400)*1.3, X=hasard(i+100)*W, Y=hasard(i+200)*sol*.62, [lx,ly,lr]=lune(); if (Math.hypot(X-lx,Y-ly)>lr*1.15) c.fillRect(X,Y,r*1.4,r*1.4) }
  c.globalAlpha=1;
  for (const m of maisons) { const p=lim((T-m.t)/.25);
    for (const [x,y] of m.f) { c.fillStyle="#25305a"; c.fillRect(x,y,2.6*u,3*u); if (p) { c.globalAlpha=p*.22; c.fillStyle="#ffd96b"; ellipse(x+1.3*u,y+1.5*u,4.4*u,4.4*u); c.globalAlpha=p; c.fillStyle="#ffd96b"; c.fillRect(x,y,2.6*u,3*u); c.fillStyle="#8a5a1c"; c.fillRect(x+1.1*u,y,.4*u,3*u); c.globalAlpha=1 } }
    if (m.cheminee && p) for (let k=0;k<4;k++) { const z=((amb*.22+k/4+m.t)%1); c.globalAlpha=.35*(1-z); c.fillStyle="#dbe6fb"; ellipse(m.cheminee[0]+Math.sin(z*4+m.t)*2*u+z*3*u, m.cheminee[1]-z*13*u, (.8+z*2.4)*u,(.8+z*2.4)*u) } c.globalAlpha=1 }
  const [sx,sy]=sapin, al=lim((T-6)/2.5);
  for (let k=0;k<4;k++) for (let j=0;j<5-k;j++) { const id=k*7+j; if (id/24>al||!T) continue; const l=(11.5-k*2.7)*u, nb=5-k, X=sx+(nb===1?0:(j/(nb-1)-.5)*2*l*.8), Y=sy-(6.5+k*9)*u-Math.cos((j/(nb-1||1)-.5)*2.6)*1.5*u;
    const o=.45+.55*Math.abs(Math.sin(amb*2.2+id*1.7)); c.globalAlpha=o*.3; c.fillStyle=["#ffd451","#ff5a5f","#7fd6ee","#fff"][id%4]; ellipse(X,Y,2.4*u,2.4*u); c.globalAlpha=1; ellipse(X,Y,.9*u,.9*u) }
  if (T>8.2||!T&&0) { const p=lim((T-8.2)/.6), y=sy-46*u; c.save(); c.translate(sx,y); c.globalAlpha=p*.35; c.fillStyle="#ffd451"; ellipse(0,0,7*u,7*u); c.globalAlpha=1; c.rotate(Math.sin(amb)*.12); c.scale(p*3.4*u,p*3.4*u); c.fillStyle="#ffd451"; c.beginPath(); for (let i=0;i<10;i++) { const a=i*Math.PI/5-Math.PI/2, r=i%2?.45:1; c.lineTo(Math.cos(a)*r,Math.sin(a)*r) } c.fill(); c.restore() }
  if (T>10.3&&T<18.2) { for (let k=1;k<46;k++) { const [x,y]=vol(T-k*.028); c.globalAlpha=(1-k/46)*.9; c.fillStyle=k%3?"#ffe08a":"#fff"; const z=(1-k/50)*.75*u; ellipse(x-14*u*.62+(hasard(k)-.5)*5*u,y+(hasard(k+60)-.3)*8*u+k*.1*u,z,z) } c.globalAlpha=1; const [x,y]=vol(T); traineau(x,y,u*.72,amb) }
  if (T>18) { c.fillStyle=`rgba(10,20,52,${.5*lim(T-18)})`; c.fillRect(0,0,W,H) }
  const bas=sol+21*u;
  if (T>=LACHE) {
    let x=W/2, y=bas, s=u*1.05, r=0;
    if (T<CHOC) { const p=(T-LACHE)/(CHOC-LACHE), [a,b]=vol(LACHE); x=mix(a-6*u,W/2,p); y=mix(b,bas,p*p); s*=mix(.22,1,p); r=p*TAU*2 }
    else { const q=T-CHOC; y=bas-Math.abs(Math.sin(q*5))*9*u*Math.exp(-q*3.2); if (q<1) for (let k=0;k<22;k++) { const a=Math.PI*(1+k/21), v=(9+hasard(k)*15)*u; c.globalAlpha=1-q; c.fillStyle="#fff"; const z=(.7+hasard(k+5)*1.3)*u; ellipse(W/2+Math.cos(a)*v*q*1.6,bas+Math.sin(a)*v*q*1.4+18*u*q*q,z,z) } c.globalAlpha=1 }
    if (T>FIN) { const k=doux(lim((T-FIN)/1.4)); y=mix(bas,H*.63,k); s=u*mix(1.05,2.3,k);
      c.save(); c.translate(W/2,y-10*s); c.rotate(amb*.25); const R=Math.hypot(W,H); c.globalAlpha=k*(ouvert>=0?.55:.2); c.fillStyle="#ffd451"; for (let i=0;i<12;i++) { c.beginPath(); c.moveTo(0,0); c.arc(0,0,R,i*TAU/12,i*TAU/12+TAU/26); c.fill() } c.restore(); c.globalAlpha=1;
      if (ouvert<0 && T>FIN+1.4 && !calm) { const z=(T%1.25)/1.25; r=z<.5?Math.sin(T*42)*.07*Math.sin(z*TAU):0; y-=z<.5?Math.abs(Math.sin(z*TAU))*2*u:0 } }
    cadeau(x,y,s,r,ouvert);
    if (ouvert>=0) { const p=lim((ouvert-.55)/.75); if (p) { c.fillStyle="#fff"; ellipse(W/2,H*.63-10*s,Math.hypot(W,H)*p*p,Math.hypot(W,H)*p*p) } }
  }
  c.fillStyle="#fff"; for (let i=0;i<90;i++) { const z=.35+hasard(i+500)*.9, Y=((hasard(i+600)+amb*.045*z*1.6)%1.05)*H-10, X=(hasard(i+700)*W+Math.sin(amb*.7+i)*4*u*z+W)%W; c.globalAlpha=.4+.5*hasard(i+800); ellipse(X,Y,z*.62*u,z*.62*u) } c.globalAlpha=1;
}

$("lettre").innerHTML = D.lettre.map(l=>`<p>${esc(l)}</p>`).join("")+`<div id="tampon">${esc(D.tampon)}</div>`;
$("porte").innerHTML = `${esc(D.pour)}<small>Touche l'écran et monte le son</small>`; $("porte").classList.add("on");
const LIGNES=[...$("lettre").querySelectorAll("p")], QUAND=[19.4,20.6,22.4,24.2,26.2,27.6,30.6], faits={};
const une = (n,t,f) => { if (T>=t && !faits[n]) { faits[n]=1; f() } };
function textes() {
  const l=D.legendes.find(([a,b])=>T>=a&&T<b); if (l) $("cap").textContent=l[2]; $("cap").style.opacity=l?1:0;
  $("lettre").classList.toggle("on",T>18.4&&T<FIN); LIGNES.forEach((p,i)=>p.classList.toggle("vu",T>=QUAND[i])); $("tampon").classList.toggle("on",T>=29);
  $("tape").classList.toggle("on",T>FIN+1.5&&ouvert<0);
  une("chute",LACHE,()=>ac&&note(1500,CHOC-LACHE,"sine",.07,ac.currentTime,sortie,220));
  une("choc",CHOC,()=>{ if (ac) { bruit(ac.currentTime,.4,.5,"lowpass",420); note(120,.35,"sine",.4,ac.currentTime,sortie,50) } });
  une("tampon",29.2,()=>{ if (ac) { bruit(ac.currentTime,.18,.7,"lowpass",900); note(170,.2,"sine",.5,ac.currentTime,sortie,60) } try { navigator.vibrate?.(80) } catch {} });
}
function boucle(now) {
  if (!filme) return;
  const dt=vuT?Math.min(.06,(now-vuT)/1000):0; vuT=now; if (!calm) amb+=dt;
  if (lance) { if (ouvert<0) T=Math.min(T+dt,FIN+60); textes(); if (T>FIN+12 && ouvert<0) deballe() }
  if (ouvert>=0) ouvert+=dt;
  dessine();
  if (ouvert>1.35) return finFilm();
  requestAnimationFrame(boucle);
}
function deballe() {
  if (ouvert>=0) return; ouvert=0; $("passer").style.visibility="hidden"; taire();
  if (ac) { [523,659,784,1047,1319,1568,2093].forEach((f,i)=>beep(f,.7,"triangle",.14,i*.07)); bruit(ac.currentTime,.9,.15,"highpass",4000) }
  if (!calm) burst(.5,.5,130);
}
function finFilm() {
  if (!filme) return; filme=false; taire();
  for (const i of ["film","cap","porte","lettre","tape","passer"]) $(i).remove();
  $("main").inert=false; $("main").classList.add("monte");
}
fv.onclick = () => {
  wake();
  if (!lance) { lance=true; $("porte").style.opacity=0; $("passer").style.visibility="visible"; if (calm) T=31; jouer(); if (musique) musique.gain.value=.75 }
  else if (T>FIN+1) deballe();
};
$("passer").onclick = () => { wake(); finFilm() };
$("main").inert = true;
addEventListener("resize", taille); taille();
document.fonts?.load("20px Shrikhand");
if (!calm) {
  const n=25,q=Math.min(W,H)*.7/n,m=[];
  const eye=(x,y)=>{ for(const [a,b] of [[0,0],[n-7,0],[0,n-7]]){const i=x-a,j=y-b; if(i>=-1&&i<=7&&j>=-1&&j<=7) return i>=0&&i<7&&j>=0&&j<7&&(i%6===0||j%6===0||(i>1&&i<5&&j>1&&j<5))} return null };
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) if(eye(x,y)??Math.random()<.48) m.push({x:W/2+(x-n/2)*q,y:H/2+(y-n/2)*q,d:Math.random()*450});
  intro={m,u:q}; start();
}
requestAnimationFrame(boucle);
window.__film = t => { T=t; vuT=0 }; /* pour les essais */
}
