"use strict";
const $ = i => document.getElementById(i), calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const attendre = ms => new Promise(r => setTimeout(r, calm ? ms*.5 : ms)), lim = (x,a=0,b=1) => Math.max(a,Math.min(b,x));
const esc = s => String(s).replace(/[&<>"']/g, c => "&#"+c.charCodeAt(0)+";"), nb = n => Math.round(n).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g," ");

/* ---------- textes chiffrés, clé dans le QR code ---------- */
async function ouvrir() {
  const oct = t => Uint8Array.from(atob(t.replace(/-/g,"+").replace(/_/g,"/")), c => c.charCodeAt(0));
  const [iv,data] = $("coffre").textContent.trim().split(".").map(oct);
  const k = await crypto.subtle.importKey("raw", oct(location.hash.slice(1)), "AES-GCM", false, ["decrypt"]);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv}, k, data)));
}
addEventListener("hashchange", () => location.reload());
ouvrir().then(seance, () => { $("salle").style.visibility="hidden"; $("porte").innerHTML='<div class="papier"><h1>Séance privée</h1><p>Scanne le QR code de ta convocation pour entrer.</p></div>' });

/* ---------- son : musique d'ascenseur de Noël et bruitages ---------- */
let ac, sortie, souffle, musique, sound = true;
function wake() { try { if (!ac) { ac=new (window.AudioContext||window.webkitAudioContext)(); sortie=ac.createGain(); sortie.gain.value=sound?.9:0; sortie.connect(ac.createDynamicsCompressor()).connect(ac.destination) } ac.resume()?.catch?.(()=>{}) } catch {} }
document.addEventListener("visibilitychange", () => { if (ac) document.hidden ? ac.suspend() : ac.resume() });
$("son").onclick = () => { sound=!sound; wake(); if (sortie) sortie.gain.value=sound?.9:0; $("son").setAttribute("aria-pressed",sound) };
function note(f,d,type="triangle",v=.12,t=0,f2,out=sortie) {
  if (!ac) return; const s=Math.max(ac.currentTime,typeof t==="number"&&t>ac.currentTime?t:ac.currentTime+t), o=ac.createOscillator(), g=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f,s); if (f2) o.frequency.exponentialRampToValueAtTime(f2,s+d);
  g.gain.setValueAtTime(.0001,s); g.gain.linearRampToValueAtTime(v,s+.008); g.gain.exponentialRampToValueAtTime(.0006,s+d); o.connect(g).connect(out); o.start(s); o.stop(s+d+.03);
}
function bruit(d,v,type,fr,t=0,out=sortie) {
  if (!ac) return; if (!souffle) { souffle=ac.createBuffer(1,ac.sampleRate,ac.sampleRate); const b=souffle.getChannelData(0); for (let i=0;i<b.length;i++) b[i]=Math.random()*2-1 }
  const s=t>ac.currentTime?t:ac.currentTime+t, n=ac.createBufferSource(), f=ac.createBiquadFilter(), g=ac.createGain(); n.buffer=souffle; f.type=type; f.frequency.value=fr; g.gain.setValueAtTime(v,s); g.gain.exponentialRampToValueAtTime(.0005,s+d); n.connect(f).connect(g).connect(out); n.start(s,Math.random()*.5,d+.05);
}
const hz = m => 440*2**((m-69)/12), DT = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
/* « Vive le vent » (air de 1857, domaine public) en bossa d'ascenseur */
const AIR = "E1E1E2E1E1E2E1G1C1.5D.5E4F1F1F1.5F.5F1E1E1E.5E.5E1D1D1E1D2G2E1E1E2E1E1E2E1G1C1.5D.5E4F1F1F1.5F.5F1E1E1E.5E.5G1G1F1D1C4";
const ACC = [[48,64,67,71],[45,64,67,72],[48,64,67,71],[45,64,67,72],[50,65,69,72],[48,64,67,71],[50,66,69,72],[43,65,71,74]];
function ascenseur() {
  if (!ac || musique) return; musique=ac.createGain(); musique.gain.value=.85; musique.connect(sortie);
  const q=.44, tour = s0 => {
    let t=s0; for (const [,n,d] of AIR.matchAll(/([A-G])(\d*\.?\d+)/g)) { const f=hz(72+DT[n]), swing=(Math.round((t-s0)/q*2)%2)?.05:0; note(f,.9,"sine",.13,t+swing,0,musique); note(f*4,.18,"sine",.03,t+swing,0,musique); t+=d*q }
    for (let b=0;b<16;b++) { const a=ACC[b===14?7:b===15?0:b%8], x=s0+b*4*q;
      for (const [k,m] of [[0,0],[1.5,7],[2,7],[3.5,0]]) note(hz(a[0]+m-(k===1.5||k===2?12:0)),.34,"triangle",.17,x+k*q,0,musique);
      for (const k of [0,1,2.5,3.5]) for (const m of a.slice(1)) note(hz(m-12),.2,"triangle",.035,x+k*q,0,musique);
      for (let k=0;k<8;k++) bruit(.045,k%2?.02:.035,"highpass",6500,x+k*q/2,musique) }
    return t };
  let fin=tour(ac.currentTime+.15); musique.b=setInterval(()=>{ if (ac.currentTime>fin-1.5) fin=tour(fin) },500);
}
const pouet = () => { note(233,.18,"sawtooth",.09); note(220,.18,"sawtooth",.09,.2); note(208,.5,"sawtooth",.1,.4,170) };
const boum = () => { bruit(.2,.7,"lowpass",800); note(160,.22,"sine",.5,0,55) };
const ding = (n=0) => { note(hz(84+n),.5,"sine",.16); note(hz(91+n),.4,"sine",.06) };
const VOIX = {muscle:[110,"sawtooth",.05],tableur:[330,"square",.035],auto:[520,"sine",.1],banque:[247,"triangle",.12],maison:[196,"triangle",.12],manette:[415,"square",.035]};
const cause = q => { const [f,t,v]=VOIX[q]; for (let i=0;i<9;i++) note(f*(1+Math.random()*.5),.07,t,v,i*.085+Math.random()*.02,f*(.9+Math.random()*.5)) };

/* ---------- personnages ---------- */
const oeil = (x,y,r=5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x+1}" cy="${y+1}" r="${r*.52}" fill="#2a0c22"/>`;
const bonnet = (x,y,s=1,r=0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M-17 0C-14-20 4-28 22-16 26-12 25-6 22-4 17-10 13-8 16 0Z" fill="#d92d3c"/><path d="M4-20C12-23 20-18 22-16 26-12 25-6 22-4 17-10 13-8 16 0H8C9-8 9-15 4-20Z" fill="#a91b2a"/><rect x="-20" y="-3" width="39" height="9" rx="4.500" fill="#fff"/><circle cx="23" cy="-3" r="5.500" fill="#fff"/></g>`;
const cravate = (x,y,c="#d92d3c") => `<path d="M${x-5} ${y}h10l-3 6 5 15-7 7-7-7 5-15Z" fill="${c}"/>`;
const P = {
 muscle:`<path d="M-19-2C-30-42 30-42 19-2" fill="none" stroke="#1f2a3a" stroke-width="12" stroke-linecap="round"/><circle cy="19" r="34" fill="#33435c"/><path d="M13-12C27-6 34 6 34 19 34 38 19 53 0 53 -4 53-8 52-11 51 22 46 30 14 13-12Z" fill="#1f2a3a"/><path d="M-32 5Q0-7 32 5L34 14Q0 1-34 14Z" fill="#d92d3c"/><path d="M-32 5-44-1-40 9-47 16-34 14Z" fill="#a91b2a"/>${oeil(-11,20,6.500)}${oeil(11,20,6.500)}<path d="M-9 34Q0 43 9 34Z" fill="#fff"/><path d="M-20 24C-24 19-26 15-26 11" fill="none" stroke="#5d7191" stroke-width="4" stroke-linecap="round"/>`,
 tableur:`<rect x="-32" y="-34" width="64" height="86" rx="6" fill="#1f8a4c"/><path d="M18-34H26Q32-34 32-28V52H18Z" fill="#166b3a"/><rect x="-25" y="-26" width="50" height="40" rx="2" fill="#fff"/><path d="M-25-16H25M-25-6H25M-25 4H25M-12-26V14M0-26V14M13-26V14" stroke="#b9dcc6" stroke-width="2"/><rect x="-12" y="-16" width="12" height="10" fill="#ffd23f"/>${oeil(-10,-3,6)}${oeil(10,-3,6)}<path d="M-16-3H-22M4-3H-4M16-3H22" stroke="#2a0c22" stroke-width="2"/><circle cx="-10" cy="-3" r="7.500" fill="none" stroke="#2a0c22" stroke-width="2"/><circle cx="10" cy="-3" r="7.500" fill="none" stroke="#2a0c22" stroke-width="2"/><path d="M-7 9H7" stroke="#2a0c22" stroke-width="3" stroke-linecap="round"/>${cravate(0,20)}`,
 auto:`<path d="M-26 2C-22-22-16-28 0-28S22-22 26 2Z" fill="#2c3b52"/><path d="M-20 0C-17-17-13-22 0-22S17-17 20 0Z" fill="#a9d5ea"/><path d="M-42 50V20C-42 6-34 0-24 0H24C34 0 42 6 42 20V50Z" fill="#f4f6f8"/><path d="M24 0C34 0 42 6 42 20V50H26C32 34 32 14 24 0Z" fill="#cdd6de"/>${oeil(-24,17,7.500)}${oeil(24,17,7.500)}<path d="M-13 32Q0 41 13 32" fill="none" stroke="#2a0c22" stroke-width="3.500" stroke-linecap="round"/><path d="M-42 44H42V50H-42Z" fill="#2c3b52"/><path d="M28 39 38 35M29 43 36 40" stroke="#d92d3c" stroke-width="2"/>`,
 banque:`<path d="M-30-14-36-32-16-24ZM30-14 36-32 16-24Z" fill="#2f63a8"/><ellipse cy="14" rx="41" ry="38" fill="#4a86d4"/><path d="M14-22C32-18 41-2 41 14 41 34 24 52 6 52 26 36 30 4 14-22Z" fill="#3a70b9"/><rect x="-11" y="-22" width="22" height="5" rx="2.500" fill="#1c3f70"/>${oeil(-16,4,6)}${oeil(16,4,6)}<ellipse cy="20" rx="13" ry="9.500" fill="#8ab6ee"/><circle cx="-5" cy="20" r="2.600" fill="#1c3f70"/><circle cx="5" cy="20" r="2.600" fill="#1c3f70"/><path d="M-9 38Q0 32 9 38" fill="none" stroke="#1c3f70" stroke-width="3" stroke-linecap="round"/><path d="M-21 13C-24 19-24 23-21 24S-17 19-21 13Z" fill="#d6ecff"/>`,
 maison:`<rect x="-31" y="-6" width="62" height="58" fill="#fff4dc"/><path d="M14-6H31V52H14Z" fill="#ecd7ab"/><path d="M-42-4 0-40 42-4Z" fill="#d9593f"/><path d="M0-40 42-4H20Z" fill="#b5432c"/><rect x="-23" y="2" width="17" height="15" fill="#a9d5ea"/><rect x="6" y="2" width="17" height="15" fill="#a9d5ea"/><circle cx="-14" cy="10" r="4" fill="#2a0c22"/><circle cx="15" cy="10" r="4" fill="#2a0c22"/><path d="M-11 52V32Q0 20 11 32V52Z" fill="#8d2f22"/><circle cx="6" cy="42" r="2" fill="#ffd23f"/>`,
 manette:`<path d="M-22-14H22C38-14 43 4 44 24 45 42 34 48 26 38L18 28H-18L-26 38C-34 48-45 42-44 24-43 4-38-14-22-14Z" fill="#5a3f9e"/><path d="M22-14C38-14 43 4 44 24 45 42 34 48 26 38L18 28C34 24 34-4 22-14Z" fill="#45307d"/>${oeil(-15,8,9)}${oeil(15,8,9)}<circle cy="-5" r="3" fill="#ffd23f"/><path d="M-8 22Q0 27 8 22" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M-28 52H28V44H-28Z" fill="#45307d" opacity="0"/>`
};
const CHAPEAU = {muscle:[0,-35,1,0],tableur:[0,-34,1.25,0],auto:[0,-27,1,0],banque:[2,-22,1.15,5],maison:[12,-31,.9,30],manette:[0,-13,1.1,0]};
const perso = k => `<svg viewBox="-50 -66 100 118" data-q="${k}" aria-hidden="true">${P[k]}${bonnet(...CHAPEAU[k])}</svg>`;
const QUI = ["muscle","tableur","auto","banque","maison","manette"];
const cerveau = `<svg class="cerveau" viewBox="-100 -112 200 200" aria-hidden="true"><path d="M-88 10C-100-14-84-44-60-46-52-74-14-82 0-64 14-82 54-76 62-46 88-42 100-10 86 12 94 40 66 66 40 58 28 78-2 76-12 60-40 76-72 62-70 38-84 34-92 22-88 10Z" fill="#ffb3c4" stroke="#35102b" stroke-width="9" stroke-linejoin="round"/><path d="M62-46C88-42 100-10 86 12 94 40 66 66 40 58 28 78-2 76-12 60 40 64 76 20 62-46Z" fill="#f48ba6"/><path d="M0-62C-10-44 8-36-4-20M-58-44C-44-46-36-34-44-24M-86 8C-70-4-58 6-64 18M60-44C46-42 42-30 52-22M84 10C70 2 60 10 66 22M-12 58C-6 48-16 42-8 34M-36-6C-26-14-16-8-20 2" fill="none" stroke="#c94f72" stroke-width="7" stroke-linecap="round"/><circle cx="-24" cy="12" r="13" fill="#fff"/><circle cx="26" cy="12" r="13" fill="#fff"/><circle cx="-21" cy="14" r="6.500" fill="#2a0c22"/><circle cx="29" cy="14" r="6.500" fill="#2a0c22"/><path d="M-16 34Q2 52 20 34Z" fill="#7a1f2b"/>${bonnet(0,-58,2.700,-4)}</svg>`;

/* ---------- confettis ---------- */
const cv=$("fx"), g=cv.getContext("2d"); let W,H,bits=[],run=false,prev=0;
const taille=()=>{const d=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0)}; taille(); addEventListener("resize",taille);
function burst(x,y,n,c=["#ffd23f","#d92d3c","#127a77","#fff","#5a3f9e"]) { if (calm) return; for (let i=0;i<n;i++) { const a=Math.random()*6.28,v=4+Math.random()*13; bits.push({x:x*W,y:y*H,vx:Math.cos(a)*v,vy:Math.sin(a)*v-5,s:7+Math.random()*9,r:Math.random()*6,w:(Math.random()-.5)*.3,f:Math.random()*6,c:c[i%c.length]}) } if (!run) { run=true; prev=0; requestAnimationFrame(tick) } }
function tick(t) { const k=prev?Math.min(3,(t-prev)/16.7):1; prev=t; g.clearRect(0,0,W,H); bits=bits.filter(b=>b.y<H+40);
  for (const b of bits) { b.vx*=.985**k; b.vy=b.vy*.985**k+.32*k; b.x+=b.vx*k; b.y+=b.vy*k; b.r+=b.w*k; b.f+=.12*k; g.save(); g.translate(b.x,b.y); g.rotate(b.r); g.scale(1,Math.cos(b.f)); g.fillStyle=b.c; g.fillRect(-b.s/2,-b.s/2,b.s,b.s); g.restore() }
  if (bits.length) requestAnimationFrame(tick); else { run=false; g.clearRect(0,0,W,H) } }

/* ---------- la séance ---------- */
async function seance(D) {
  document.title=D.titre; $("cpt").firstElementChild.textContent=D.compteur; $("table").innerHTML=QUI.map(perso).join("");
  const S=$("scene"), Z=$("pupitre"), bilan={saisons:1,prix:0};
  const el = k => $("table").querySelector(`[data-q=${k}]`);
  function dit(q,t) { const b=$("bulle"); b.classList.remove("la"); void b.offsetWidth; b.style.setProperty("--q",QUI.indexOf(q)); b.children[0].textContent=D.membres[q]; b.children[1].textContent=t; b.classList.add("la");
    const e=el(q); e.classList.add("la"); e.classList.remove("parle"); void e.getBoundingClientRect(); e.classList.add("parle"); cause(q) }
  const boutons = (L,cl="") => new Promise(r => { Z.innerHTML=L.map((t,i)=>`<button class="btn ${L.length>1?"deux ":""}${i?"b2 ":""}${cl}" data-i="${i}">${esc(t)}</button>`).join(""); Z.querySelectorAll("button").forEach(b=>b.onclick=()=>{ Z.innerHTML=""; ding(); r(+b.dataset.i) }) });
  const avis = t => { S.querySelector(".avis")?.remove(); const a=document.createElement("div"); a.className="avis"; a.textContent=t; S.append(a) };
  let rang=0; const titre = p => { rang++; $("titre").innerHTML=`<small>${esc(D.point.replace("$1",rang).replace("$2",10))}</small>${esc(p.t)}`; $("tampon").classList.remove("la"); S.innerHTML=""; Z.innerHTML=""; dit(...p.q) };
  async function reporte(p) { S.querySelector(".avis")?.remove(); dit(...p.fin); await attendre(1700); const t=$("tampon"); t.querySelector(".gros").textContent=D.reporte; t.querySelector("p").textContent=p.v; t.classList.add("la"); await attendre(260); boum(); try { navigator.vibrate?.(60) } catch {} pouet(); await attendre(500); await boutons([D.suivant]) }

  /* convocation */
  $("porte").innerHTML=`<div class="papier">${cerveau}<h1>${esc(D.pour)}<small>${esc(D.convoc)}</small></h1><p>${esc(D.objet)}</p><p><b>${esc(D.ordre)}</b></p><button class="btn">${esc(D.arrive)}</button></div>`;
  await new Promise(r => $("porte").querySelector("button").onclick=r);
  wake(); ascenseur(); ding(); $("porte").remove(); $("son").hidden=false;
  $("titre").textContent=D.seance;
  S.innerHTML=cerveau.replace("cerveau","tete");
  for (const [q,t] of D.intro) { dit(q,t); await attendre(350); if (q==="tableur") ["auto","maison"].forEach((k,i)=>setTimeout(()=>el(k).classList.add("la"),500+i*250)); await boutons([D.suite]) }

  /* 1. la muscu */
  { const p=D.muscu; titre(p); let y=0, saison=1;
    S.innerHTML=`<svg viewBox="0 0 360 260"><ellipse cx="180" cy="250" rx="110" ry="9" fill="#c94f72"/><g id="bras" fill="none" stroke="#e97392" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"></g><g transform="translate(180 176) scale(.82)">${cerveau.replace(/<\/?svg[^>]*>/g,"")}</g><path d="M152 238v12h-16M208 238v12h16" fill="none" stroke="#35102b" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><g id="barre"><rect x="30" y="-4" width="300" height="8" rx="4" fill="#35102b"/><path d="M52-38h15v76H52zM293-38h15v76h-15z" fill="#127a77"/><path d="M36-27h12v54H36zM312-27h12v54h-12z" fill="#ffd23f"/></g></svg><div class="jauges" style="grid-template-columns:auto;justify-content:end"><div style="padding-inline:14px">${esc(p.saison)}<b id="sais">1</b></div></div>`;
    const barre=$("barre"), pose=()=>{ const Y=214-y*176, k=16+Math.abs(Y-176)*.16; barre.setAttribute("transform",`translate(0 ${Y}) rotate(${Math.sin(y*22)*2.5} 180 0)`); const B=`<path d="M112 178Q${92-(1-y)*8} ${(178+Y)/2} 84 ${Y}M248 178Q${268+(1-y)*8} ${(178+Y)/2} 276 ${Y}"/>`; $("bras").innerHTML=`<g stroke="#35102b" stroke-width="23">${B}</g><g stroke="#ffb3c4" stroke-width="14">${B}</g>` }; pose();
    for (let c=0;c<3;c++) {
      const taps=[9,6,3][c]; Z.innerHTML=`<button class="btn" style="font-size:24px;padding:17px 34px">${esc(p.b)}</button>`;
      await new Promise(r => { let n=0; Z.firstChild.onclick=()=>{ n++; y=n/taps*.93; pose(); note(180+n*40,.12,"square",.05); if (n>=taps) r() } });
      Z.innerHTML=""; await attendre(250); avis(p.stop[c]); pouet();
      const h=y, t0=performance.now(); await new Promise(r=>requestAnimationFrame(function f(t){ const k=lim((t-t0)/380); y=h*(1-k*k); pose(); k<1?requestAnimationFrame(f):r() })); boum();
      await attendre(1500); saison++; $("sais").textContent=saison; if (c<2) { avis(p.reprend); ding(); await attendre(500) } }
    bilan.saisons=saison; await reporte(p) }

  /* 2. la nutrition */
  { const p=D.nutri; titre(p);
    const mot=(t,i)=>`<g class="tombe"><g transform="translate(${[180,112,248][i]} ${[122,126,126][i]}) rotate(${[-4,7,-8][i]})">${i===0?'<path d="M-46 14-34-20H34L46 14Z" fill="#ffc531"/><path d="M-46 14H46V24H-46Z" fill="#e79a12"/><circle cx="-14" cy="-4" r="6" fill="#e79a12"/><circle cx="16" cy="2" r="5" fill="#e79a12"/>':'<rect x="-34" y="-30" width="68" height="54" rx="4" fill="#fff4dc"/><path d="M-24 12H24" stroke="#c9a878" stroke-width="4"/>'}<text y="${i?-4:8}" text-anchor="middle" font-size="16" font-weight="700" fill="#35102b" font-family="Rubik,sans-serif">${esc(t)}</text></g></g>`;
    S.innerHTML=`<svg viewBox="0 0 360 260"><ellipse cx="180" cy="252" rx="128" ry="8" fill="#c94f72"/><path d="M64 250 88 152H272L296 250Z" fill="#127a77"/><path d="M240 152H272L296 250H252Z" fill="#0c5c5a"/><rect x="68" y="140" width="224" height="16" rx="8" fill="#35102b"/><path d="M118 236A62 62 0 0 1 242 236Z" fill="#fff4dc"/><path d="M130 236A50 50 0 0 1 155 193" fill="none" stroke="#ffd23f" stroke-width="13"/><path d="M205 193A50 50 0 0 1 230 236" fill="none" stroke="#d92d3c" stroke-width="13"/><g id="aig"><path d="M176 236 180 186 184 236Z" fill="#35102b"/></g><circle cx="180" cy="236" r="8" fill="#35102b"/><g id="poids"></g></svg>`;
    Z.innerHTML=`<div class="glisse"><span>${esc(p.g)}</span><input id="curseur" type="range" min="0" max="100" value="12" aria-label="${esc(p.g)} – ${esc(p.d)}"><span>${esc(p.d)}</span></div>`;
    const c=$("curseur"), aig=()=>$("aig").setAttribute("transform",`rotate(${(c.value-50)*1.55} 180 236)`); aig();
    for (let i=0;i<3;i++) {
      await new Promise(r => { let vu=0; c.disabled=false; c.oninput=()=>{ aig(); if (Math.abs(c.value-vu)>5) { vu=+c.value; note(300+vu*5,.05,"sine",.07) } if (c.value>=[93,80,55][i]) r() }; c.onchange=()=>{ if (c.value>40) r() } });
      c.oninput=c.onchange=null; c.disabled=true; $("poids").insertAdjacentHTML("beforeend",mot(p.objets[i],i)); await attendre(360); boum();
      const h=+c.value, t0=performance.now(); await new Promise(r=>requestAnimationFrame(function f(t){ const k=lim((t-t0)/500); c.value=h+(6-h)*(1-(1-k)**3); aig(); k<1?requestAnimationFrame(f):r() })); c.value=6; aig(); avis(p.non[i]); pouet(); await attendre(i<2?900:1700) }
    await reporte(p) }

  /* la quenelle */
  { const p=D.quenelle; titre(p);
    S.innerHTML=`<svg viewBox="0 0 360 260"><ellipse cx="180" cy="214" rx="150" ry="30" fill="#c94f72"/><ellipse cx="180" cy="204" rx="150" ry="30" fill="#fff"/><ellipse cx="180" cy="202" rx="118" ry="21" fill="#ff9d5c"/><ellipse cx="160" cy="198" rx="60" ry="9" fill="#ffb780"/><g id="qn"><path d="M58 158C70 112 120 98 180 98S290 112 302 158C292 196 236 206 180 206S68 196 58 158Z" fill="#f7dfa6"/><path d="M262 112C286 122 298 138 302 158 292 196 236 206 180 206 150 206 118 203 94 195 200 200 270 176 262 112Z" fill="#e6bf74"/><path d="M104 130Q134 112 176 112" fill="none" stroke="#fff4dc" stroke-width="8" stroke-linecap="round"/>${oeil(154,150,13)}${oeil(206,150,13)}<path id="bq" d="M164 178Q180 186 196 178" fill="none" stroke="#7a1f2b" stroke-width="5" stroke-linecap="round"/>${bonnet(178,104,2.300,-3)}</g></svg>`;
    const Q=$("qn"); Q.style.cssText="transform-box:fill-box;transform-origin:50% 60%;transition:transform .7s cubic-bezier(.3,1.500,.5,1)";
    for (let i=0;i<3;i++) { await boutons(p.b); Q.style.transform=["rotate(-9deg) translateY(-10px)","rotate(360deg)","rotate(372deg) scale(.94)"][i]; $("bq").setAttribute("d",["M168 182Q180 172 192 182","M170 178Q180 192 190 178Q180 172 170 178","M164 184Q180 170 196 184"][i]); pouet(); dit("tableur",p.rep[i]); await attendre(i<2?1300:2300) }
    await reporte(p) }

  /* 3. la salle */
  { const p=D.salle; titre(p); const BAR=[34,52,40,66,48,72,38,60];
    S.innerHTML=`<svg viewBox="0 0 360 260"><rect x="14" y="8" width="332" height="244" rx="12" fill="#1f8a4c"/><circle cx="32" cy="24" r="5" fill="#ffd23f"/><circle cx="48" cy="24" r="5" fill="#fff"/><path d="M22 40H338V244H22Z" fill="#fff"/><path d="${Array.from({length:7},(_,i)=>`M22 ${66+i*25.5}H338`).join("")}${Array.from({length:7},(_,i)=>`M${62+i*39.5} 40V244`).join("")}" stroke="#cfe6d8" stroke-width="1.500"/><g id="tab" font-family="Rubik,sans-serif" font-size="13" font-weight="700" fill="#35102b"><text x="28" y="58">7</text><text x="68" y="58">/ 550</text></g></svg>`;
    const T=$("tab");
    for (let i=0;i<3;i++) { await boutons(p.tours[i]);
      if (i===0) T.insertAdjacentHTML("beforeend",Array.from({length:21},(_,k)=>`<text class="ajout" style="animation-delay:${k*30}ms" x="${68+(k%7)*39.5}" y="${84+Math.floor(k/7)*25.5}">${3+(k*7)%11}</text>`).join("")+BAR.map((h,k)=>`<rect class="ajout" style="animation-delay:${.3+k*.06}s" x="${40+k*37}" y="${240-h}" width="24" height="${h}" fill="#4a86d4"/>`).join(""));
      if (i===1) T.insertAdjacentHTML("beforeend",'<path class="trace" d="M40 206C90 150 120 214 170 168S250 214 324 150" fill="none" stroke="#d92d3c" stroke-width="5" stroke-linecap="round"/><path class="trace" style="animation-delay:.5s" d="M40 226C100 190 130 230 180 196S260 226 324 176" fill="none" stroke="#5a3f9e" stroke-width="5" stroke-linecap="round" stroke-dasharray="700"/>');
      if (i===2) T.insertAdjacentHTML("beforeend",'<g class="ajout"><circle cx="262" cy="112" r="58" fill="#ffd23f"/><path d="M262 112V54A58 58 0 0 1 312 141Z" fill="#d92d3c"/><path d="M262 112 312 141A58 58 0 0 1 210 138Z" fill="#127a77"/></g><path class="trace" style="animation-delay:.4s" d="M36 100C80 40 130 130 180 80" fill="none" stroke="#ff7a1a" stroke-width="6" stroke-linecap="round"/>');
      for (let k=0;k<7;k++) note(700+k*90,.05,"square",.03,k*.06); dit("tableur",p.rep[i]); await attendre(i<2?1200:2400) }
    await reporte(p) }

  /* la négociation contre lui-même */
  { const p=D.patron; titre(p); const c=cerveau.replace(/<\/?svg[^>]*>/g,"");
    S.innerHTML=`<svg viewBox="0 0 360 260" font-family="Bowlby,sans-serif" text-anchor="middle" font-size="16"><g id="p0"><g transform="translate(94 148) scale(.78)">${c}</g><g transform="translate(94 196) scale(1.3)">${cravate(0,0)}</g></g><g id="p1"><g transform="translate(266 148) scale(-.78 .78)">${c}</g><path d="M222 206H310L304 218H228Z" fill="#127a77"/></g><rect x="8" y="216" width="344" height="17" rx="6" fill="#8d4a2a"/><path d="M26 233h16v24H26zM318 233h16v24h-16z" fill="#6b341b"/><path d="M160 204h40l7 12h-54Z" fill="#fff4dc"/><path d="M168 209h22" stroke="#c9a878" stroke-width="2.500"/><g fill="#35102b"><text x="94" y="253">${esc(p.roles[0])}</text><text x="266" y="253">${esc(p.roles[1])}</text></g></svg><div class="jauges" style="grid-template-columns:auto;justify-content:center"><div style="padding-inline:18px">${esc(p.h)}<b id="heures" style="font-size:26px">50 h</b></div></div>`;
    for (const k of ["p0","p1"]) $(k).style.cssText="transform-box:fill-box;transform-origin:50% 100%;transition:transform .35s cubic-bezier(.2,1.700,.5,1)";
    for (let i=0;i<3;i++) { await boutons(p.tours[i]); $("p1").style.transform="scale(1.06)"; cause("muscle"); await attendre(650);
      $("p1").style.transform=`scale(${.94-i*.09})`; $("p0").style.transform=`scale(${1.05+i*.05})`; pouet(); dit("banque",p.rep[i]); $("heures").textContent=(55+i*5)+" h"; await attendre(i<2?1200:2200) }
    await reporte(p) }

  /* 4. la maison */
  { const p=D.chantier; titre(p); let prix=0;
    const F=[ '<g transform="translate(180 150) scale(1.25)">'+P.maison+'</g>',
      '<ellipse cx="92" cy="226" rx="58" ry="17" fill="#fff4dc"/><ellipse cx="92" cy="225" rx="50" ry="13" fill="#5cc5e8"/><path d="M62 223q8-5 16 0t16 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
      '<path d="M22 212V172H82V212H72V184H32V212Z" fill="#a8683a"/><path d="M14 174 52 150 90 174Z" fill="#127a77"/>',
      '<path d="M246 214H344V236H246Z" fill="#7a4526"/><g fill="#1f8a4c"><circle cx="260" cy="212" r="8"/><circle cx="280" cy="210" r="9"/><circle cx="300" cy="212" r="8"/><circle cx="322" cy="209" r="10"/></g><g fill="#ff7a1a"><path d="M268 226l4-9 4 9ZM310 226l4-9 4 9Z"/></g>',
      '<g transform="translate(-4 4)"><ellipse cx="188" cy="238" rx="46" ry="8" fill="#5cc5e8"/>'+[[172,1],[206,-1]].map(([x,k])=>`<g transform="translate(${x} 234) scale(${k} 1)"><path d="M-14-4C-14 4 10 5 11-3L10-9H2C0-5-8-4-14-9Z" fill="#fff"/><circle cx="8" cy="-13" r="6.500" fill="#fff"/><path d="M13-14 21-11 13-9Z" fill="#ff7a1a"/><circle cx="10" cy="-14" r="1.500" fill="#2a0c22"/></g>`).join("")+'</g>',
      '<path d="M132 118V214M146 118V214M132 134h14M132 152h14M132 170h14M132 188h14" stroke="#ffd23f" stroke-width="5"/><path d="M139 112C176 120 90 160 128 222" fill="none" stroke="#d92d3c" stroke-width="15" stroke-linecap="round"/>',
      '<g><path d="M298 206V160" stroke="#7a4526" stroke-width="6"/><path d="M262 166Q298 122 334 166Z" fill="#e0b04a"/><path d="M298 144Q318 146 334 166H306Z" fill="#c4902f"/></g>',
      '<path d="M250 112v100M340 112v100" stroke="#35102b" stroke-width="6"/><path d="M225 66h140v50H225z" fill="#35102b"/><text x="295" y="87" text-anchor="middle" font-family="Rubik,sans-serif" font-weight="700" font-size="13" fill="#ffd23f">'+esc(p.enseigne)+'</text><g fill="#ffd23f">'+[266,285,304,323].map(x=>`<path d="M${x} 94l2.400 5 5.600.6-4.200 3.800 1.200 5.600-5-2.900-5 2.900 1.200-5.600-4.200-3.800 5.600-.6Z"/>`).join("")+'</g>' ];
    S.innerHTML=`<svg viewBox="0 0 360 260"><rect y="204" x="-14" width="388" height="52" rx="14" fill="#58a84f"/><path d="M-14 224H374V242Q374 256 360 256H0Q-14 256-14 242Z" fill="#468f3f"/><g id="site"></g></svg><div class="jauges" style="grid-template-columns:auto;justify-content:center"><div style="padding-inline:18px"><b id="prix" style="font-size:26px">0 €</b>${esc(p.note)}</div></div>`;
    for (let i=0;i<p.ajouts.length;i++) { const [n,e]=p.ajouts[i]; await boutons([`${p.b} ${n}`]);
      const s=$("site"); s.insertAdjacentHTML(i===2||i===5||i===7?"afterbegin":"beforeend",`<g class="ajout">${F[i]}</g>`); boum();
      const h=prix; prix+=e; const t0=performance.now(); await new Promise(r=>requestAnimationFrame(function f(t){ const k=lim((t-t0)/550); $("prix").textContent=nb(h+(prix-h)*k)+" €"; k<1?requestAnimationFrame(f):r() })); note(1300,.09,"square",.05); note(1700,.2,"square",.05,.09) }
    bilan.prix=prix; await attendre(500); await reporte(p) }

  /* 5. la voiture */
  { const p=D.route; titre(p); let d=0,v=0,appui=false,choc=0; const FIN=2350;
    const sapin=x=>`<path d="M${x} 176l-17 26h9l-15 24h46l-15-24h9Z" fill="#127a77"/>`, tour=x=>`<path d="M${x} 130h46v96h-46z" fill="#c94f72"/><path d="M${x+8} 142h9v11h-9zM${x+28} 142h9v11h-9zM${x+8} 166h9v11h-9zM${x+28} 166h9v11h-9zM${x+8} 190h9v11h-9z" fill="#ffd9a0"/>`;
    S.innerHTML=`<svg viewBox="0 0 360 260"><clipPath id="cl"><rect x="-14" y="66" width="388" height="190" rx="14"/></clipPath><g clip-path="url(#cl)"><rect x="-14" y="66" width="388" height="190" fill="#ffd9a0"/><g id="fond">${Array.from({length:14},(_,i)=>i%3?sapin(40+i*95):tour(20+i*95)).join("")}</g><rect x="-14" y="222" width="388" height="40" fill="#35102b"/><g id="lignes">${Array.from({length:60},(_,i)=>`<path d="M${i*52} 240h26v4h-26z" fill="#fff4dc"/>`).join("")}</g><g id="arrivee"><path d="M0 116h180v110H0z" fill="#fff4dc"/><path d="M0 116h180v34H0z" fill="#127a77"/><text x="90" y="140" text-anchor="middle" font-family="Bowlby,sans-serif" font-size="21" fill="#fff">${esc(p.magasin)}</text><path d="M60 176h60v50H60z" fill="#a9d5ea"/><path d="M90 176v50" stroke="#127a77" stroke-width="3"/></g><g id="caddie"><path d="M-26-30H22L14-8H-18Z" fill="none" stroke="#4a86d4" stroke-width="4"/><path d="M-26-30-36-38M-18-8-20 0H14M-10-30-6-8M6-30 4-8" fill="none" stroke="#4a86d4" stroke-width="3"/><circle cx="-16" cy="5" r="4" fill="#fff"/><circle cx="12" cy="5" r="4" fill="#fff"/></g>
      <g id="voit"><path d="M-66 0C-68-16-58-22-40-24-28-44-14-48 6-48 28-48 40-34 48-24 66-22 74-14 72 0Z" fill="#f4f6f8"/><path d="M48-24C66-22 74-14 72 0H-66C-67-5-67-8-66-11 0-6 40-10 48-24Z" fill="#cdd6de"/><path d="M-30-25C-20-39-12-42-2-42V-25ZM4-42C22-42 30-34 38-25H4Z" fill="#2c3b52"/><circle cx="66" cy="-13" r="4" fill="#ffd23f"/><g class="roue"><circle cx="-38" cy="2" r="13" fill="#2a0c22"/><circle cx="-38" cy="2" r="6" fill="#cdd6de"/></g><circle cx="44" cy="2" r="13" fill="#2a0c22"/><circle cx="44" cy="2" r="6" fill="#cdd6de"/>${bonnet(2,-47,.9,0)}</g></g></svg><div class="jauges">${p.jauges.map((j,i)=>`<div>${esc(j)}<b id="j${i}"></b></div>`).join("")}</div>`;
    Z.innerHTML=`<button class="btn" style="font-size:24px;padding:18px 38px">${esc(p.b)}</button>`; const b=Z.firstChild;
    const on=e=>{ e.preventDefault(); appui=true }, off=()=>appui=false; b.onpointerdown=on; b.onkeydown=e=>{ if (e.key===" "||e.key==="Enter") appui=true }; b.onkeyup=off; b.oncontextmenu=e=>e.preventDefault(); addEventListener("pointerup",off); addEventListener("pointercancel",off);
    await new Promise(r => { let av, son=0; requestAnimationFrame(function f(t){ const k=av?Math.min(40,t-av):16; av=t; v+=((appui?.52:0)-v)*(1-.992**k); d=Math.min(FIN,d+v*k);
      $("fond").setAttribute("transform",`translate(${-d*.42} 0)`); $("lignes").setAttribute("transform",`translate(${-d} 0)`); $("arrivee").setAttribute("transform",`translate(${FIN+176-d} 0)`);
      const cx=1300+190-d; $("caddie").setAttribute("transform",choc?`translate(${cx+choc*2.2} ${218-Math.sin(Math.min(3.14,choc/14))*70}) rotate(${choc*7})`:`translate(${cx} 218)`);
      if (!choc && cx<196) { choc=1; boum(); bruit(.4,.3,"highpass",3000); avis(p.choc); setTimeout(()=>S.querySelector(".avis")?.remove(),1700) } if (choc) choc+=k*.06;
      $("voit").setAttribute("transform",`translate(118 ${224-Math.abs(Math.sin(d*.06))*v*3}) rotate(${-v*2.5})`);
      $("j0").textContent=(100-d*.0032).toFixed(1).replace(".",",")+" %"; $("j1").textContent=(100-d*.0021-(choc?.07:0)).toFixed(2).replace(".",",")+" %"; $("j2").textContent=choc?p.raye:p.neuf;
      if (v>.05 && t-son>95) { son=t; note(90+v*260,.12,"triangle",.07,0,100+v*300) }
      if (d>=FIN-1) r(); else requestAnimationFrame(f) }) });
    removeEventListener("pointerup",off); removeEventListener("pointercancel",off); Z.innerHTML=""; ding(); await attendre(400); await reporte(p) }

  /* 6. le jeu vidéo */
  { const p=D.jeu; titre(p); let V=[[86,64,78],[70,88,72]];
    S.innerHTML=`<div class="armes">${p.armes.map((a,i)=>`<button data-i="${i}"><span class="gros">${esc(a)}</span>${p.stats.map((s,k)=>`<small>${esc(s)}<i style="--v:${V[i][k]}%"></i></small>`).join("")}</button>`).join("")}</div>`;
    const A=[...S.querySelectorAll(".armes button")], maj=()=>A.forEach((b,i)=>b.querySelectorAll("i").forEach((e,k)=>e.style.setProperty("--v",V[i][k]+"%")));
    for (let n=0;n<3;n++) { const i=await new Promise(r=>A.forEach((b,i)=>b.onclick=()=>r(i))); A.forEach(b=>b.onclick=null); A[i].classList.remove("nul"); ding(); await attendre(250);
      V[i]=[9,14,6].map(x=>Math.max(4,x-n*3)); V[1-i]=n<2?[92-n*8,90,95]:V[1-i]; maj(); if (n<2) A[1-i].classList.remove("nul"); void A[i].offsetWidth; A[i].classList.add("nul"); pouet(); dit("manette",p.nerf[n].replace("$",p.armes[i])); await attendre(n<2?700:2600) }
    await reporte(p) }

  /* le tennis */
  { const p=D.tennis; titre(p); const c=cerveau.replace(/<\/?svg[^>]*>/g,"");
    S.innerHTML=`<svg viewBox="0 0 360 260"><path d="M14 236 92 132H330L374 236Q374 250 360 250H0Q-6 250 14 236Z" fill="#d9713f"/><path d="M40 236 108 142H312L346 236Z" fill="none" stroke="#fff" stroke-width="3.500"/><path d="M76 188H330M206 142V188" stroke="#fff" stroke-width="3"/><g transform="translate(92 176) scale(.62)">${c}</g><g id="raq"><path d="M0 0 18-22" stroke="#35102b" stroke-width="7" stroke-linecap="round"/><ellipse cx="32" cy="-40" rx="18" ry="23" transform="rotate(38 32 -40)" fill="#fff8" stroke="#127a77" stroke-width="5"/></g><path d="M216 118V236" stroke="#35102b" stroke-width="5"/><path d="M216 126 300 104V196L216 226Z" fill="#fff" opacity=".45"/><path d="M216 126 300 104" stroke="#fff" stroke-width="6"/><path d="${[0,1,2,3].map(k=>`M216 ${146+k*20} 300 ${122+k*18.5}`).join("")}${[1,2,3,4].map(k=>`M${216+k*17} ${126-k*4.400}V${226-k*6}`).join("")}" stroke="#35102b" stroke-opacity=".45" stroke-width="1.500"/><circle id="bal" r="9" fill="#d8f03c" stroke="#8fa516" stroke-width="2"/></svg><div class="jauges" style="grid-template-columns:auto;justify-content:end"><div style="padding-inline:14px">${esc(p.score)}<b id="sc">0 – 0</b></div></div>`;
    const R=$("raq"), B=$("bal"), raq=a=>R.setAttribute("transform",`translate(146 190) rotate(${a})`), bal=(x,y)=>B.setAttribute("transform",`translate(${x} ${y})`);
    const anime=(ms,f)=>{ const t0=performance.now(); return new Promise(r=>requestAnimationFrame(function g(t){ const k=lim((t-t0)/ms); f(k); k<1?requestAnimationFrame(g):r() })) };
    for (let i=0;i<3;i++) { raq(-34); bal(176,132);
      Z.innerHTML=`<button class="btn force"><span class="jauge"><i></i></span>${esc(p.coups[i])}</button>`; const J=Z.querySelector("i"), t0=performance.now(); let v=0, stop=false;
      requestAnimationFrame(function f(t){ if (stop) return; v=.5-.5*Math.cos((t-t0)/(620-i*90)); J.style.left=v*100+"%"; requestAnimationFrame(f) });
      await new Promise(r=>Z.firstChild.onclick=r); stop=true; await attendre(180); Z.innerHTML=""; note(220,.12,"triangle",.3,0,90); bruit(.09,.4,"bandpass",1600);
      const cas=v<.38?"bas":v>.66?"haut":"ok"; anime(200,k=>raq(-34+k*70));
      await anime(cas==="haut"?800:620,k=>cas==="bas"?bal(176+k*72,132+k*k*70):cas==="haut"?bal(176+k*230,132-Math.sin(k*1.9)*170):bal(176+k*142,132-Math.sin(k*3.14)*46+k*42));
      if (cas==="ok") { ding(); for (let k=0;k<4;k++) { note(1400,.06,"square",.05,.5+k*.13); note(1100,.06,"square",.05,.565+k*.13) } } else pouet();
      avis(p[cas]); $("sc").textContent=`0 – ${p.pts[i+1]}`; await attendre(cas==="ok"?2100:1500); if (i<2) S.querySelector(".avis")?.remove() }
    await reporte(p) }

  /* 7. le vote */
  { const p=D.vote; titre(p); S.innerHTML=`<button id="fuyard" class="btn">${esc(p.oui)}</button>`; const f=$("fuyard"); let n=0;
    Z.innerHTML=`<button class="btn b2">${esc(p.non)}</button>`; Z.firstChild.onclick=()=>{ pouet(); dit("tableur",p.refus) };
    await new Promise(r => { f.onpointerdown=f.onclick=e=>{ if (n<p.fuite.length) { if (e.type==="click"&&e.detail) return; e.preventDefault(); const [x,y]=[[22,18],[78,30],[24,78],[76,76],[50,48]][n]; f.style.left=x+"%"; f.style.top=y+"%"; note(500,.2,"sine",.15,0,1200); dit(["tableur","banque","tableur","manette","tableur"][n],p.fuite[n]); n++; f.style.pointerEvents="none"; setTimeout(()=>f.style.pointerEvents="",420) } else if (e.type==="click") r() } });
    f.remove(); Z.innerHTML=""; $("bulle").classList.remove("la"); $("table").classList.add("panique");
    S.innerHTML=`<svg viewBox="0 0 360 260" font-family="Bowlby,sans-serif" text-anchor="middle"><rect x="30" y="50" width="300" height="160" rx="20" fill="#35102b"/><path d="M180 70V190" stroke="#fff4dc" stroke-width="4" stroke-dasharray="8 8"/><text id="oui" x="105" y="160" font-size="80" fill="#6fe0b0">0</text><text id="non" x="255" y="160" font-size="80" fill="#ff7b86">0</text></svg>`;
    for (let k=0;k<6;k++) { await attendre(420+k*130); const e=$(k%2?"non":"oui"); e.textContent=+e.textContent+1; note(k%2?300:600,.2,"square",.06) }
    await attendre(600); pouet(); $("table").classList.remove("panique"); dit(...p.egal); await attendre(700); await boutons([D.suite]) }

  /* procès-verbal */
  { const p=D.pv, e=document.createElement("div"); e.id="pv"; e.className="plein";
    const v=t=>t.replace("$1",bilan.saisons).replace("$2",nb(bilan.prix));
    e.innerHTML=`<div class="papier"><h2>${esc(p.t)}</h2><dl>${p.l.map(([a,b])=>`<div><dt>${esc(a)}</dt><dd>${esc(v(b))}</dd></div>`).join("")}</dl><p class="tot">${esc(D.compteur)} : <b>0</b></p><p>${esc(p.slogan)}</p></div><p>${esc(p.divers)}</p><button class="btn">${esc(p.b)}</button>`;
    document.body.append(e); for (const x of e.querySelectorAll("dl div")) { await attendre(330); x.classList.add("la"); note(900,.05,"square",.04) }
    await new Promise(r=>e.querySelector("button").onclick=r); e.remove() }

  /* la fin */
  { const p=D.fin, e=document.createElement("div"); e.id="noel"; e.className="plein";
    e.innerHTML=`${cerveau}<h1>${esc(p.h)}</h1><p>${esc(p.p)}</p><p class="sig">${esc(p.s)}</p><div class="un">${esc(D.compteur)} : <b>1</b></div><div class="fete">${QUI.map(perso).join("")}</div><button class="btn">${esc(p.b)}</button>`;
    document.body.append(e); [72,76,79,84,79,84,88].forEach((m,i)=>{ note(hz(m),.5,"triangle",.18,i*.12); note(hz(m-12),.5,"sawtooth",.05,i*.12) }); burst(.5,.3,130); for (let i=1;i<6;i++) setTimeout(()=>burst(Math.random(),.2+Math.random()*.3,60),i*700);
    e.querySelector("button").onclick=()=>location.reload() }
}
