"use strict";
const $ = i => document.getElementById(i), attendre = ms => new Promise(r => setTimeout(r,ms)), lim = (x,a=0,b=1) => Math.max(a,Math.min(b,x));
const esc = s => String(s).replace(/[&<>"']/g, c => "&#"+c.charCodeAt(0)+";");
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const ESSAI = /[?&]essai\b/.test(location.search);

/* ---------- textes chiffrés : #i… = premier joueur, #j… = deuxième joueur, une clé chacun ---------- */
const ROLE = location.hash[1]==="j" ? "j" : "i";
async function ouvrir() {
  const oct = t => Uint8Array.from(atob(t.replace(/-/g,"+").replace(/_/g,"/")), c => c.charCodeAt(0));
  const [iv,data] = $("coffre-"+ROLE).textContent.trim().split(".").map(oct);
  const k = await crypto.subtle.importKey("raw", oct(location.hash.slice(2)), "AES-GCM", false, ["decrypt"]);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv}, k, data)));
}
addEventListener("hashchange", () => location.reload());
document.documentElement.dataset.r = ROLE;
ouvrir().then(mission, () => $("scene").innerHTML = '<div class="plein"><h1>Accès refusé</h1><p class="carton">Scanne le QR code de ta carte pour ouvrir ta mission.</p></div>');

const memo = { lire:k => { if (!ESSAI) try { return JSON.parse(localStorage.getItem("casse3-"+k)) } catch {} return null }, ecrire:(k,v) => { if (!ESSAI) try { localStorage.setItem("casse3-"+k,JSON.stringify(v)) } catch {} } };
const hasardVrai = n => { const b=new Uint32Array(1), max=2**32-2**32%n; do crypto.getRandomValues(b); while (b[0]>=max); return b[0]%n };

/* ---------- son ---------- */
let ac, sortie, souffle, musique, sound = true;
function wake() { try { if (!ac) { ac=new (window.AudioContext||window.webkitAudioContext)(); sortie=ac.createGain(); sortie.gain.value=sound?.9:0; sortie.connect(ac.createDynamicsCompressor()).connect(ac.destination) } ac.resume()?.catch?.(()=>{}); wake.b??=setInterval(()=>ECOUTE.prends(),90) } catch {} }
document.addEventListener("visibilitychange", () => { if (ac) document.hidden ? ac.suspend() : ac.resume() });
$("son").onclick = () => { sound=!sound; wake(); if (sortie) sortie.gain.value=sound?.9:0; $("son").setAttribute("aria-pressed",sound) };
function note(f,d,type="triangle",v=.12,t=0,f2,out=sortie) {
  if (!ac) return; const s=t>ac.currentTime?t:ac.currentTime+t, o=ac.createOscillator(), g=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f,s); if (f2) o.frequency.exponentialRampToValueAtTime(f2,s+d);
  g.gain.setValueAtTime(.0001,s); g.gain.linearRampToValueAtTime(v,s+.006); g.gain.exponentialRampToValueAtTime(.0006,s+d); o.connect(g).connect(out); o.start(s); o.stop(s+d+.03);
}
function bruit(d,v,type,fr,t=0,out=sortie) {
  if (!ac) return; if (!souffle) { souffle=ac.createBuffer(1,ac.sampleRate,ac.sampleRate); const b=souffle.getChannelData(0); for (let i=0;i<b.length;i++) b[i]=Math.random()*2-1 }
  const s=t>ac.currentTime?t:ac.currentTime+t, n=ac.createBufferSource(), f=ac.createBiquadFilter(), g=ac.createGain(); n.buffer=souffle; f.type=type; f.frequency.value=fr; g.gain.setValueAtTime(v,s); g.gain.exponentialRampToValueAtTime(.0005,s+d); n.connect(f).connect(g).connect(out); n.start(s,Math.random()*.5,d+.05);
}
const hz = m => 440*2**((m-69)/12);
/* Deux airs du domaine public : « Carol of the Bells » (M. Leontovytch, 1916) pour le cambriolage,
   « We Wish You a Merry Christmas » (traditionnel) pour le duel et la machine à sous. Cloches, célesta et grelots. */
const cloche = (m,d,v,t) => { note(hz(m),d,"sine",v,t,0,musique); note(hz(m+12),d*.6,"sine",v*.4,t,0,musique); note(hz(m+19),d*.3,"sine",v*.16,t,0,musique) };
const grelot = (t,v) => { bruit(.06,v,"highpass",7500,t,musique); note(4200,.05,"sine",v*.25,t,0,musique) };
function lance(tour,v) { taire(); if (!ac) return; musique=ac.createGain(); musique.gain.value=v; musique.connect(sortie); let fin=tour(ac.currentTime+.15); musique.b=setInterval(()=>{ if (ac.currentTime>fin-1.5) fin=tour(fin) },500) }
/* La musique du cambriolage suit une horloge commune aux deux téléphones : chaque mesure est placée à DEPART + n × mesure.
   ECOUTE relie l'heure du téléphone à ce qui sort VRAIMENT du haut-parleur (retard du son compris), remesuré en continu.
   Quand les deux téléphones sont reliés, ils jouent en duo : le premier la mélodie, le deuxième les basses, les grelots et le contre-chant. */
let DEPART=0, decalage=0, relie=false; const commun = () => Date.now()+decalage;
const ECOUTE = { l:[], o:0, retard:0,
  prends() { if (!ac || ac.state!=="running") return; const p=performance.now(), d=Date.now()/1000, c=ac.currentTime; let e=null; try { e=ac.getOutputTimestamp?.() } catch {}
    let h=e && e.performanceTime>0 && e.contextTime>0 && Math.abs(p-e.performanceTime)<500 ? e.contextTime+(p-e.performanceTime)/1000 : null; const sur=ac.outputLatency||ac.baseLatency||0;
    if (h===null || c-h<.003 || c-h>.8) h=c-sur;
    const x=h-d; if (this.l.length>4 && Math.abs(x-this.o)>.15) { if (++this.saut>3) this.l=[] ; else return } this.saut=0;
    this.l.push(x); if (this.l.length>41) this.l.shift(); this.o=[...this.l].sort((a,b)=>a-b)[this.l.length>>1]; this.retard=Math.max(0,c-h) }, saut:0,
  quand(T) { return (T-decalage)/1000+this.o } };
function cambriolage() { taire(); if (!ac) return; const q=.36, ms=3*q*1000, B=[43,41,39,38]; let n=null, dep=DEPART, out=musique=ac.createGain(), bip=3; musique.gain.value=.85; musique.connect(sortie);
  const mesure = (k,x) => { const b=k%32, p=b>>3, b4=B[b%4], moi=!relie||ROLE==="i", toi=!relie||ROLE==="j", duo=relie&&ROLE==="j";
    if (moi) for (const [k,m] of [[0,82],[1,81],[1.5,82],[2,79]]) { cloche(m-(p===0?12:0),.5,.12,x+k*q); if (p===2) cloche(m+(m===82?4:3),.45,.07,x+k*q) }
    if (toi && (p>0||duo)) { note(hz(b4+(duo?12:0)),1,"triangle",duo?.3:.24,x,0,musique); for (const k of [1,2]) { note(hz(b4+12),.5,"triangle",duo?.14:.09,x+k*q,0,musique); if (duo) note(hz(b4+24),.45,"triangle",.12,x+k*q,0,musique) } }
    if (toi && p===3) [0,.5,1,1.5,2,2.5].forEach((k,i)=>cloche([91,86,82,79,82,86][i],.35,.05,x+k*q));
    if (toi && (p>0||duo)) for (const k of [0,1,2]) grelot(x+k*q,(k?.03:.06)*(duo?1.6:1)) };
  const avance = () => { if (musique!==out || ac.state!=="running") return; for (let k=ECOUTE.l.length?1:9;k--;) ECOUTE.prends(); if (!ECOUTE.l.length) return;
    const t=commun(), av=700+ECOUTE.retard*1000, tot=80+ECOUTE.retard*1000; if (n===null || Math.abs(DEPART-dep)>40 || DEPART+n*ms<t-20) { dep=DEPART; n=Math.max(0,Math.ceil((t+tot-DEPART)/ms)) }
    for (;bip>0 && DEPART-bip*1000<t+av;bip--) if (DEPART-bip*1000>t+tot-40) { const x=ECOUTE.quand(DEPART-bip*1000); note(880,.16,"sine",.2,x,0,musique); note(1760,.1,"sine",.06,x,0,musique) }
    while (DEPART+n*ms<t+av) { mesure(n,Math.max(ac.currentTime+.005,ECOUTE.quand(DEPART+n*ms))); if (window.__mesures) __mesures.push([n,performance.timeOrigin+performance.now()+(DEPART+n*ms-t)]); n++ } };
  avance(); musique.b=setInterval(avance,60) }

/* ---------- rendez-vous des deux téléphones ----------
   Trois relais publics gratuits (MQTT, prévus pour les pages web) font passer « je suis prêt » et l'heure de départ : aucun nom, aucun texte du jeu, rien n'est conservé.
   Un seul des trois suffit. Le 2e joueur mesure l'écart entre les deux horloges (5 allers-retours, on garde le plus rapide). Sans réseau : on démarre avec l'heure du téléphone. */
/* le 1er : port web normal, accès invité public/public documenté par shiftr.io */
const RELAIS = ["wss://public.cloud.shiftr.io/","wss://broker.hivemq.com:8884/mqtt","wss://broker.emqx.io:8084/mqtt"];
function mqtt(adr, sujet, pret, recu, temoin) {
  const te=new TextEncoder(), td=new TextDecoder(), mot=t=>{ const b=te.encode(t); return [b.length>>8,b.length&255,...b] };
  const paquet=(type,corps)=>{ const l=[]; let n=corps.length; do { let o=n%128; n=n>>7; if (n) o|=128; l.push(o) } while (n); return new Uint8Array([type,...l,...corps]) };
  let ws, ok=false, essais=0, vie, tampon=[];
  const invite=adr.includes("shiftr"), qui=invite?[...mot("public"),...mot("public")]:[];
  const ouvrir=()=>{ try { ws=new WebSocket(adr,"mqtt") } catch { return temoin("impossible") }
    ws.binaryType="arraybuffer"; tampon=[];
    ws.onopen=()=>ws.send(paquet(0x10,[...mot("MQTT"),4,invite?0xc2:2,0,60,...mot("casse"+[...crypto.getRandomValues(new Uint8Array(7))].map(x=>x.toString(16).padStart(2,"0")).join("")),...qui]));
    ws.onmessage=e=>{ tampon.push(...new Uint8Array(e.data));
      for (;;) { let n=0,m=1,i=1,o; do { if (i>=tampon.length) return; o=tampon[i++]; n+=(o&127)*m; m*=128 } while (o&128); if (tampon.length<i+n) return;
        const type=tampon[0]>>4, q=(tampon[0]>>1)&3, corps=tampon.slice(i,i+n); tampon=tampon.slice(i+n);
        if (type===2) { if (corps[1]) return ws.close(); ws.send(paquet(0x82,[0,1,...mot(sujet),0])) }
        if (type===9) { if (corps[2]===128) return ws.close(); ok=true; clearInterval(vie); vie=setInterval(()=>ok&&ws.send(paquet(0xc0,[])),30000); temoin("ok"); pret() }
        if (type===3) { const k=2+corps[0]*256+corps[1]+(q?2:0); recu(td.decode(new Uint8Array(corps.slice(k)))) } } };
    ws.onclose=()=>{ ok=false; clearInterval(vie); temoin("coupé"); if (++essais<40) setTimeout(ouvrir,2500) } };
  ouvrir();
  return t => { if (ok) ws.send(paquet(0x30,[...mot(sujet),...te.encode(t)])) };
}
/* Les messages sont chiffrés avec le nom secret du salon. Dès que possible, les deux téléphones se parlent en direct (même wifi : quelques millisecondes),
   et l'écart d'horloge est remesuré toute la partie ; le relais internet ne sert plus que de secours. */
function rendezvous(salon, etat) {
  const moi=ROLE+hasardVrai(1e9), te=new TextEncoder(), td=new TextDecoder(); let parti=false, cale=false, attente={}, ref=null, vu={}, deja=new Set(), redits=0, no=0, cle, pc, canal, voies=[];
  const note_ = (k,v) => { if (!ESSAI) return; vu[k]=v??(vu[k]||0)+1; let d=document.getElementById("diag"); if (!d) { d=document.createElement("div"); d.id="diag"; d.style.cssText="position:fixed;left:0;right:0;top:0;z-index:99;font:10px/1.25 monospace;color:#fff;background:#000a;padding:2px 6px;pointer-events:none"; document.body.append(d) } d.textContent="test : "+Object.entries(vu).map(([a,b])=>a+" "+b).join(" · ") };
  const direct = () => canal?.readyState==="open";
  const dire = async (m,leger) => { const t=JSON.stringify({r:ROLE,id:moi+"-"+no++,...m}); if (direct()) { try { canal.send(t) } catch {} if (leger) return }
    const iv=crypto.getRandomValues(new Uint8Array(12)), c=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},cle,te.encode(t))); const b=btoa(String.fromCharCode(...iv,...c)); for (const f of voies) f(b) };
  const ouvrirMot = async b => { try { const o=Uint8Array.from(atob(b),c=>c.charCodeAt(0)); recu(JSON.parse(td.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:o.slice(0,12)},cle,o.slice(12))))) } catch {} };
  const pars = (E,dec,avec) => { decalage=dec; DEPART=E; relie=!!avec; const deb=!parti; parti=true; if (deb) etat("go",E) };
  const sonder = async nb => { let best=null; for (let k=0;k<nb;k++) { const n=moi+"p"+no, d0=direct(), a=Date.now(), rep=await Promise.race([new Promise(r=>{ attente[n]=r; dire({t:"ping",n},true) }),attendre(d0?400:2500)]); delete attente[n];
      if (rep) { const d=Date.now(); if (!best||d-a<best.tour) best={tour:d-a,dec:rep-(a+d)/2,direct:d0&&direct()} } await attendre(d0?25:80) } return best };
  const retenir = b => { if (!b) return; if (!ref || (b.direct&&!ref.direct) || (b.direct===ref.direct && b.tour<=ref.tour*1.3+3)) ref=b; note_("liaison",ref.direct?"directe":"internet"); note_("aller-retour",ref.tour+"ms"); if (relie) decalage=ref.dec };
  async function mesurer() { if (cale) return; cale=true; if (!parti) etat("cale"); lier(); const b=await sonder(6); cale=false; if (!b) return; const avant=decalage; retenir(b); dire({t:"cale",E:parti?DEPART-avant+ref.dec:0}) }
  /* liaison directe entre les deux téléphones */
  const pret = async p => { if (p.iceGatheringState!=="complete") await Promise.race([new Promise(r=>p.addEventListener("icegatheringstatechange",()=>p.iceGatheringState==="complete"&&r())),attendre(1500)]); return p.localDescription.sdp };
  const brancher = c => { canal=c; c.onmessage=e=>{ try { recu(JSON.parse(e.data)) } catch {} }; c.onopen=()=>{ note_("liaison","directe"); if (ROLE==="j") affiner() } };
  async function lier() { try { pc?.close(); canal=null; pc=new RTCPeerConnection(); const p=pc; brancher(p.createDataChannel("h",{ordered:false,maxRetransmits:0})); await p.setLocalDescription(await p.createOffer()); dire({t:"offre",s:await pret(p)}) } catch {} }
  async function affiner() { if (cale) return attendre(300).then(affiner); clearTimeout(affiner.b); const d=direct(); if (ref) retenir(await sonder(d?12:4)); affiner.b=setTimeout(affiner,d?4000:20000) }
  async function recu(m) { if (!m || (m.r!=="i"&&m.r!=="j") || m.r===ROLE || deja.has(m.id)) return; deja.add(m.id);
    if (m.t==="ping") return dire({t:"pong",n:m.n,b:Date.now()},true);
    if (m.t==="pong") return attente[m.n]?.(m.b);
    note_("reçu",m.t);
    if (m.t==="pret") { dire({t:"la"}); if (ROLE==="j") mesurer() }
    if (m.t==="la" && ROLE==="j" && !parti) mesurer();
    if (m.t==="offre" && ROLE==="i") try { pc?.close(); canal=null; pc=new RTCPeerConnection(); const p=pc; p.ondatachannel=e=>brancher(e.channel); await p.setRemoteDescription({type:"offer",sdp:m.s}); await p.setLocalDescription(await p.createAnswer()); dire({t:"reponse",s:await pret(p)}) } catch {}
    if (m.t==="reponse" && ROLE==="j") try { await pc.setRemoteDescription({type:"answer",sdp:m.s}) } catch {}
    if (m.t==="cale" && ROLE==="i") { const E=parti?DEPART:+m.E||Date.now()+4500; dire({t:"go",E}); pars(E,0,true) }
    if (m.t==="go" && ROLE==="j" && Number.isFinite(m.E) && ref) { pars(m.E,ref.dec,true); affiner() } }
  (async()=>{ const H=async t=>new Uint8Array(await crypto.subtle.digest("SHA-256",te.encode(t+salon+(ESSAI?"-essai":"")))); cle=await crypto.subtle.importKey("raw",(await H("cle")).slice(0,16),"AES-GCM",false,["encrypt","decrypt"]);
    const sujet="casse-"+[...(await H("sujet"))].slice(0,14).map(x=>x.toString(16).padStart(2,"0")).join("");
    (window.__relais||RELAIS).forEach((r,k)=>voies.push(mqtt(r,sujet,()=>dire({t:"pret"}),ouvrirMot,e=>note_("relais"+(k+1),e)))) })();
  const redire = setInterval(() => { if (parti || ++redits>100) return clearInterval(redire); if (!cale) dire({t:"pret"}) },5000);
  if (ESSAI) setInterval(()=>ac&&note_("retard son",Math.round(ECOUTE.retard*1000)+"ms"),1000);
  return { seul:()=>{ if (!parti) pars(Math.ceil(Date.now()/34560)*34560-34560,0) } };
}
const VOEUX = [[62,1],[67,1],[67,.5],[69,.5],[67,.5],[66,.5],[64,1],[64,1],[64,1],[69,1],[69,.5],[71,.5],[69,.5],[67,.5],[66,1],[62,1],[62,1],[71,1],[71,.5],[72,.5],[71,.5],[69,.5],[67,1],[64,1],[62,.5],[62,.5],[64,1],[69,1],[66,1],[67,2]];
function fete(v=.5) { const q=.31, A=[[43,59,62],[48,60,64],[45,61,64],[50,62,66],[47,62,67],[48,60,64],[50,60,66],[43,59,62]];
  lance(s0 => { let t=s0; for (const [m,d] of VOEUX) { cloche(m+12,.5,.13,t); note(hz(m),.3,"triangle",.08,t,0,musique); t+=d*q }
    A.forEach((a,b)=>{ const x=s0+(1+b*3)*q; if (b*3+1<24.5) { note(hz(a[0]),.5,"triangle",.24,x,0,musique); for (const k of [1,2]) for (const m of a.slice(1)) note(hz(m),.18,"triangle",.06,x+k*q,0,musique); for (let k=0;k<6;k++) grelot(x+k*q/2,k%2?.02:.05) } });
    return s0+24*q },v) }
function taire() { if (!musique) return; clearInterval(musique.b); musique.gain.setTargetAtTime(0,ac.currentTime,.25); const m=musique; musique=null; setTimeout(()=>m.disconnect(),2000) }
const ding = (n=0) => { note(hz(84+n),.4,"sine",.17); note(hz(91+n),.35,"sine",.06) }, clic = () => { bruit(.03,.3,"bandpass",2600); note(900,.04,"square",.04) };
const pouet = () => { note(233,.18,"sawtooth",.09); note(208,.4,"sawtooth",.1,.2,165) }, boum = () => { bruit(.25,.7,"lowpass",700); note(150,.25,"sine",.5,0,50) };
const victoire = () => { [60,64,67,72,76,79,84].forEach((m,i)=>{ note(hz(m),.5,"triangle",.17,i*.09); note(hz(m-12),.4,"sawtooth",.05,i*.09) }); bruit(1.3,.18,"highpass",5000,.6) };

/* ---------- dessins ---------- */
const oeil = (x,y,r=5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x+r*.2}" cy="${y+r*.2}" r="${r*.52}" fill="#1b1530"/>`;
const agent = (k,cl="agent") => { const [a,b,h,h2]=k==="i"?["#ffd45c","#e5a51c","#17805a","#0c5a3e"]:["#c9ecf5","#8fc6d8","#e02b38","#a01520"]; return `<svg class="${cl}" viewBox="-60 -84 120 146" aria-hidden="true"><path d="M-52 60C-52 34-30 26 0 26S52 34 52 60Z" fill="#1b1530"/><path d="M-36 30C-46-8-40-52 0-52S46-8 36 30C24 40-24 40-36 30Z" fill="${a}"/><path d="M10-51C42-46 45-6 36 30 28 37 12 38 2 38 30 20 34-24 10-51Z" fill="${b}"/><path d="M-30-14C-30-30-12-30 0-24 12-30 30-30 30-14 30 2 12 4 0-2-12 4-30 2-30-14Z" fill="#fff1d6"/>${oeil(-13,-13,8.500)}${oeil(13,-13,8.500)}<path d="M-9 16Q0 23 9 16" fill="none" stroke="#1b1530" stroke-width="4" stroke-linecap="round"/><path d="M-31-38C-28-76 8-86 38-62 44-56 42-46 37-43 29-54 23-48 28-34Z" fill="${h}"/><path d="M6-74C22-78 34-66 38-62 44-56 42-46 37-43 29-54 23-48 28-34H14C17-52 16-66 6-74Z" fill="${h2}"/><rect x="-37" y="-45" width="70" height="15" rx="7.500" fill="#fff"/><circle cx="39" cy="-41" r="9" fill="#fff"/></svg>` };
const O = {
 buche:'<path d="M-40-10H26V20H-40Z" fill="#7a4526"/><path d="M-40-10C-30-18 20-18 26-10 20-2-10 2-14-2-20 4-34 2-40-10Z" fill="#fff"/><ellipse cx="28" cy="5" rx="12" ry="15" fill="#f3c98b"/><path d="M28-4a8 9 0 1 1-7 10 5 6 0 1 1 7 3" fill="none" stroke="#7a4526" stroke-width="3.500"/><path d="M-20-14Q-28-24-14-24-12-32-4-24 8-24 0-14Z" fill="#17805a"/><circle cx="-10" cy="-14" r="4.500" fill="#e02b38"/>',
 toast:'<path d="M-34 16-28-16Q-26-22-18-22H22Q32-22 32-14L28 16Q27 22 20 22H-28Q-34 22-34 16Z" fill="#e0a45a"/><path d="M-26 8C-24-14-14-18 0-14 14-10 24-20 25-4 26 12 8 6-4 14-14 20-27 18-26 8Z" fill="#ff8f6b"/><path d="M-16 4Q-6-8 14-8M-14 12Q0 0 18 0" fill="none" stroke="#ffd0bd" stroke-width="3.500" stroke-linecap="round"/>',
 sapin:'<path d="M-5 30H5V42H-5Z" fill="#7a4526"/><path d="M0-40 18-14H10L26 8H16L34 32H-34L-16 8H-26L-10-14H-18Z" fill="#17805a"/><path d="M0-40 18-14H10L26 8H16L34 32H8C12 0 8-20 0-40Z" fill="#0c5a3e"/><circle cx="-7" cy="-8" r="4.500" fill="#ffcf33"/><circle cx="10" cy="4" r="4.500" fill="#e02b38"/><circle cx="-12" cy="20" r="4.500" fill="#e02b38"/><circle cx="13" cy="22" r="4.500" fill="#ffcf33"/><path d="M0-48 2.500-42 9-41.500 4-37 6-31 0-34.500-6-31-4-37-9-41.500-2.500-42Z" fill="#ffcf33"/>',
 cadeau:'<path d="M-32-6H32V36H-32Z" fill="#e02b38"/><path d="M14-6H32V36H14Z" fill="#a01520"/><path d="M-37-18H37V-4H-37Z" fill="#ff5a63"/><path d="M-6-18H6V36H-6Z" fill="#ffcf33"/><path d="M0-18C8-44 38-38 26-22 20-16 8-18 0-18-8-18-20-16-26-22-38-38-8-44 0-18Z" fill="#ffcf33"/>',
 boule:null,
 charbon:'<path d="M-30 20-36-4-18-24 6-28 30-14 36 10 22 28-10 30Z" fill="#2b2738"/><path d="M6-28 30-14 36 10 22 28 10 4Z" fill="#17141f"/><path d="M-24-4-10-14 4-10" fill="none" stroke="#5b5570" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
 sucre:'<path d="M-12 42V-14A16 16 0 0 1 20-14V-6" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/><path d="M-12 42V-14A16 16 0 0 1 20-14V-6" fill="none" stroke="#e02b38" stroke-width="15" stroke-dasharray="9 9"/>',
 quenelle:'<ellipse cx="0" cy="0" rx="42" ry="17" fill="#f7dfa6"/><path d="M34-10C42 0 34 17 0 17-18 17-34 13-40 5-10 12 26 8 34-10Z" fill="#e0b35f"/><path d="M-26-6Q-14-11 0-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
 raclette:'<path d="M-40 10-26-18H30L42 10Z" fill="#ffd451"/><path d="M-40 10H42V22H-40Z" fill="#e79a12"/><circle cx="-10" cy="-5" r="5" fill="#e79a12"/><circle cx="16" cy="0" r="6" fill="#e79a12"/>',
 haricot:'<path d="M-40-8C-20 16 20 16 40-10" fill="none" stroke="#2f8f3e" stroke-width="13" stroke-linecap="round"/><path d="M-38-10C-18 10 18 10 38-12" fill="none" stroke="#5cc26a" stroke-width="4" stroke-linecap="round"/>',
 tartiflette:'<path d="M-40-8H40L32 20H-32Z" fill="#b5502f"/><ellipse cy="-8" rx="40" ry="11" fill="#ffd98a"/><circle cx="-14" cy="-9" r="6" fill="#e79a12"/><circle cx="12" cy="-6" r="7" fill="#e79a12"/>',
 manette:'<path d="M-24-20H24C38-20 42 0 43 14 44 30 32 34 25 24L17 14H-17L-25 24C-32 34-44 30-43 14-42 0-38-20-24-20Z" fill="#5a3f9e"/><circle cx="-18" cy="-2" r="8" fill="#fff1d6"/><circle cx="18" cy="-2" r="8" fill="#fff1d6"/><circle cy="-10" r="3.500" fill="#ffcf33"/>',
 raquette:'<path d="M-6 12-30 38" stroke="#1b1530" stroke-width="8" stroke-linecap="round"/><ellipse cx="12" cy="-12" rx="22" ry="28" transform="rotate(42 12 -12)" fill="#fff" stroke="#17a398" stroke-width="6"/><path d="M-4-22 24 8M4-32 32-2M-6-4 22-30M4 8 32-20" stroke="#17a398" stroke-width="2"/>',
 opel:'<path d="M-44 14C-46 0-36-4-26-6-16-22-6-24 8-24 22-24 30-16 34-6 44-4 46 4 45 14Z" fill="#7d8b99"/><path d="M-18-6C-11-17-6-19 0-19V-6ZM6-19C18-19 22-14 27-6H6Z" fill="#cfe8f2"/><circle cx="-24" cy="16" r="9" fill="#1b1530"/><circle cx="26" cy="16" r="9" fill="#1b1530"/><circle cx="-24" cy="16" r="4" fill="#fff"/><circle cx="26" cy="16" r="4" fill="#fff"/><circle cx="41" cy="3" r="3" fill="#ffcf33"/>',
 avion:'<path d="M0-42C7-42 8-30 8-20L42 6V15L8 6 6 24 16 32V39L0 34-16 39V32L-6 24-8 6-42 15V6L-8-20C-8-30-7-42 0-42Z" fill="#17a398"/><path d="M0-42C7-42 8-30 8-20L42 6V15L8 6 6 24 16 32V39L0 34Z" fill="#0d7f77"/><circle cy="-25" r="3.500" fill="#fff1d6"/>'
};
const boule = (a,b,c="#fff") => `<path d="M0-44V-28" stroke="#8a5a10" stroke-width="3"/><path d="M-7-32H7V-22H-7Z" fill="#ffcf33"/><circle cy="8" r="31" fill="${a}"/><path d="M10-21A31 31 0 0 1 8 38C26 20 24-6 10-21Z" fill="${b}"/><path d="M-29-2Q0 12 29-2M-30 14Q0 28 30 14" fill="none" stroke="${c}" stroke-width="4.500"/><path d="M-18-8Q-14-15-7-17" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="5" stroke-linecap="round"/>`;
O.boule = boule("#2f7fe0","#1d5cb0");
const obj = (k,cl="") => `<svg ${cl?`class="${cl}"`:""} viewBox="-50 -48 100 96" aria-hidden="true">${k==="chat"?chat({p:0,c:0,o:0,q:1},1):O[k]}</svg>`;
/* chat : p = poil (0 roux, 1 gris, 2 noir), c = collier (0 rouge, 1 bleu, 2 aucun), o = clin d'œil, q = queue rayée */
function chat(t,nu) {
  const [a,b,r]=[["#f0913a","#c96a18","#8f4308"],["#a9b1bd","#7f8896","#555d6b"],["#3c3650","#28233a","#9087b0"]][t.p];
  const s=`<path d="M24 32C48 34 48 2 36-8" fill="none" stroke="${a}" stroke-width="10" stroke-linecap="round"/>${t.q?`<path d="M31 27l6 8M39 16l9 3M39 4l9-2" stroke="${r}" stroke-width="4.500"/>`:""}<path d="M-24 40C-26 14-16 4 0 4S26 14 24 40Z" fill="${a}"/><path d="M6 5C20 8 26 20 24 40H8C16 26 16 12 6 5Z" fill="${b}"/><path d="M-26-16-28-42-10-32Q0-35 10-32L28-42 26-16C28 6 12 10 0 10S-28 6-26-16Z" fill="${a}"/><path d="M10-32 28-42 26-16C28 6 12 10 2 10 20 0 20-22 10-32Z" fill="${b}"/>${t.c<2?`<path d="M-17 9Q0 17 17 9" fill="none" stroke="${["#e02b38","#2f7fe0"][t.c]}" stroke-width="6.500" stroke-linecap="round"/><circle cy="16" r="4.500" fill="#ffcf33"/>`:""}${oeil(-11,-13,6.500)}${t.o?'<path d="M4-12Q11-18 18-12" fill="none" stroke="#1b1530" stroke-width="4" stroke-linecap="round"/>':oeil(11,-13,6.500)}<path d="M-3-4H3L0 0Z" fill="#ff9db0"/><path d="M-6 3Q-3 5 0 1 3 5 6 3" fill="none" stroke="${t.p===2?"#fff1d6":"#1b1530"}" stroke-width="2" stroke-linecap="round"/>`;
  return nu ? s : `<svg viewBox="-50 -46 104 90" aria-hidden="true">${s}</svg>`;
}
/* touches de la manette : formes inventées, avec leur nom */
const T = [["haut",'<path d="M0-30 28 10H12V28H-12V10H-28Z" fill="#fff1d6"/>'],["bas",'<path d="M0 30 28-10H12V-28H-12V-10H-28Z" fill="#fff1d6"/>'],["gauche",'<path d="M-30 0 10-28V-12H28V12H10V28Z" fill="#fff1d6"/>'],["droite",'<path d="M30 0-10-28V-12H-28V12H-10V28Z" fill="#fff1d6"/>'],
 ["étoile",'<path d="M0-30 8.500-10 30-9 13 5 19 27 0 15-19 27-13 5-30-9-8.500-10Z" fill="#ffcf33"/>'],["lune",'<path d="M12-29A30 30 0 1 0 27 14 25 25 0 0 1 12-29Z" fill="#8fd3ff"/>'],["cœur",'<path d="M0 28C-46-4-26-34 0-14 26-34 46-4 0 28Z" fill="#ff5d6c"/>'],["éclair",'<path d="M8-32-20 6H-2L-8 32 20-8H2Z" fill="#7be07b"/>']];
const touche = i => `<svg viewBox="-36 -36 72 72" aria-hidden="true">${T[i][1]}</svg>`;
const SUITE = [4,0,6,3,5,7], IMPACTS = [7,0,11,4,2];
const SUSPECTS = [[1,0,1,1,415],[0,1,1,1,682],[0,0,0,1,193],[2,0,1,1,507],[0,0,1,0,864],[0,0,1,1,728],[0,2,1,1,356],[1,1,0,0,941],[2,2,0,1,270],[0,1,0,1,639],[1,0,0,1,582],[2,0,1,0,117]];
/* couronne de houx */
const couronne = (x,y,R,k) => `<g transform="translate(${x} ${y})">${Array.from({length:26},(_,i)=>`<ellipse cx="${R}" rx="${15*k}" ry="${8.500*k}" transform="rotate(${i*360/26}) translate(${i%2?4*k:-4*k} 0) rotate(${i%2?62:118} ${R} 0)" fill="${i%2?"#17805a":"#0c5a3e"}"/>`).join("")}${[20,75,130,195,245,310].map(a=>`<g transform="rotate(${a}) translate(${R} 0)" fill="#e02b38"><circle r="${5.500*k}"/><circle cx="${7*k}" cy="${7*k}" r="${4.500*k}"/></g>`).join("")}<g transform="translate(0 ${R}) scale(${k})"><path d="M-4 4-18 42-6 36 2 46 6 6ZM4 4 18 42 6 36-2 46-6 6Z" fill="#a01520"/><path d="M0 2C14-24 46-22 36 6 28 18 10 10 0 2-10 10-28 18-36 6-46-22-14-24 0 2Z" fill="#e02b38"/><circle cy="3" r="8" fill="#ff5a63"/></g></g>`;
const coffre = `<svg id="porteCoffre" viewBox="0 0 300 300" aria-hidden="true"><rect x="6" y="6" width="288" height="288" rx="26" fill="#1b1530"/><rect x="26" y="26" width="248" height="248" rx="14" fill="#0a0716"/><circle cx="150" cy="150" r="100" fill="#ffcf33" opacity=".22"/><circle cx="150" cy="150" r="70" fill="#ffcf33" opacity=".25"/><g transform="translate(150 132) scale(1.7)">${O.avion}</g><g transform="translate(82 236) scale(.9)">${O.cadeau}</g><g transform="translate(222 232) scale(.95)">${O.sapin}</g><g transform="translate(166 246) scale(.6)">${O.boule}</g><g id="battant"><rect x="26" y="26" width="248" height="248" rx="14" fill="#8794a3"/><path d="M150 26H260Q274 26 274 40V260Q274 274 260 274H150Z" fill="#6f7c8b"/><circle cx="150" cy="150" r="92" fill="#a9b5c2" stroke="#4c5765" stroke-width="7"/><g id="roueC" fill="none" stroke="#1b1530" stroke-width="15" stroke-linecap="round"><path d="M150 82V218M91 116 209 184M91 184 209 116"/><circle cx="150" cy="150" r="24" fill="#ffcf33" stroke-width="9"/></g>${couronne(150,150,101,1)}<path d="M20 78h16v34H20zM20 188h16v34H20z" fill="#1b1530"/></g><path d="M0 24Q4-10 34 2 54-18 84 0 118-20 150 0 186-18 214 2 246-16 268 2 298-8 300 24 292 40 278 26 262 42 244 26 216 44 190 24 160 40 134 26 104 42 84 24 56 42 40 26 14 44 0 24Z" fill="#fff"/></svg>`;

/* ---------- décor de Noël : neige et guirlande ---------- */
$("neige").innerHTML = Array.from({length:30},()=>{ const z=4+Math.random()*8; return `<i style="left:${Math.random()*100}%;width:${z}px;height:${z}px;opacity:${.45+Math.random()*.55};animation-duration:${7+Math.random()*9}s;animation-delay:-${Math.random()*16}s"></i>` }).join("");
$("guirlande").innerHTML = (n=>`<svg viewBox="0 0 ${n*60} 40" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="M0 2${Array.from({length:n},(_,i)=>`Q${i*60+30} 26 ${i*60+60} 2`).join("")}" fill="none" stroke="#0a3a29" stroke-width="3"/>${Array.from({length:n*3},(_,i)=>{ const u=((i%3)+.5)/3, x=(i/3|0)*60+u*60, y=2+48*u*(1-u); return `<g transform="translate(${x} ${y})"><path d="M-3-1h6v5h-6z" fill="#0a3a29"/><ellipse class="amp" cy="11" rx="5.500" ry="8" fill="${["#ffcf33","#ff5a63","#6fd3ff","#7be07b"][i%4]}" style="animation-delay:-${(i%4)*.4}s"/></g>` }).join("")}</svg>`)(9);

/* ---------- confettis ---------- */
const cv=$("fx"), g=cv.getContext("2d"); let W,H,bits=[],run=false,prev=0;
const taille=()=>{const d=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0)}; taille(); addEventListener("resize",taille);
function burst(x,y,n) { if (calm) return; const c=["#ffcf33","#fff","#17805a","#fff","#e02b38"]; for (let i=0;i<n;i++) { const a=Math.random()*6.28,v=4+Math.random()*13; bits.push({x:x*W,y:y*H,vx:Math.cos(a)*v,vy:Math.sin(a)*v-5,s:7+Math.random()*9,r:Math.random()*6,w:(Math.random()-.5)*.3,f:Math.random()*6,c:c[i%5]}) } if (!run) { run=true; prev=0; requestAnimationFrame(tick) } }
function tick(t) { const k=prev?Math.min(3,(t-prev)/16.7):1; prev=t; g.clearRect(0,0,W,H); bits=bits.filter(b=>b.y<H+40);
  for (const b of bits) { b.vx*=.985**k; b.vy=b.vy*.985**k+.32*k; b.x+=b.vx*k; b.y+=b.vy*k; b.r+=b.w*k; b.f+=.12*k; g.save(); g.translate(b.x,b.y); g.rotate(b.r); g.scale(1,Math.cos(b.f)); g.fillStyle=b.c; g.fillRect(-b.s/2,-b.s/2,b.s,b.s); g.restore() }
  if (bits.length) requestAnimationFrame(tick); else { run=false; g.clearRect(0,0,W,H) } }

/* ---------- la mission ---------- */
async function mission(X) {
  const C=X.commun, D=X.moi, S=$("scene"), clicSur = q => new Promise(r => S.querySelector(q).onclick=r);
  document.title=C.titre;
  let etape=memo.lire("etape-"+ROLE)||0; const L=D.l;
  S.innerHTML=`<div class="plein">${agent(ROLE)}<h1>${esc(D.pour)}</h1><p><b>${esc(D.mission)}</b></p><p class="carton">${esc(D.regle)}</p><button class="btn">${esc(D.go)}</button></div>`;
  await clicSur(".btn"); wake(); ding();
  await new Promise(fini => { const A=D.attente; let dedans=false;
    S.innerHTML=`<div class="plein" id="salon"><div class="duo2">${agent("i","")}${agent("j","")}</div><h1>${esc(A.t)}</h1><p class="carton">${esc(A.p)}</p><button class="btn" style="visibility:hidden">${esc(A.seul)}</button></div>`;
    const autre=S.querySelectorAll(".duo2 svg")[ROLE==="i"?1:0]; autre.classList.add("absent");
    const rdv=rendezvous(C.salon,async (e,E)=>{ if (dedans) return; /* arrivée plus tard : la musique se recale toute seule */
      if (e==="cale") { autre.classList.remove("absent"); $("salon")?.querySelector("h1").replaceChildren(A.cale); return }
      dedans=true; autre.classList.remove("absent"); const P=$("salon"), fin=()=>{ $("son").hidden=false; fini() }; let der=99; cambriolage();
      if (E-commun()<300) return fin();
      P.innerHTML=`<div class="duo2">${agent("i","")}${agent("j","")}</div><div id="compte"></div>`;
      (function f() { const r=Math.ceil((E-commun())/1000); if (r<=0) return fin(); if (r!==der) { der=r; if (r<=3) { $("compte").innerHTML=`<b>${r}</b>` } } setTimeout(f,15) })() });
    setTimeout(()=>{ const b=S.querySelector("#salon .btn"); if (b) { b.style.visibility=""; b.onclick=()=>rdv?.seul()??(dedans||(dedans=true,$("son").hidden=false,cambriolage(),fini())) } }, 12000) });
  for (; etape<L.length; etape++) { await serrure(L[etape],etape); memo.ecrire("etape-"+ROLE,etape+1) }

  async function serrure(l,n) {
    S.innerHTML=`<div id="jeu"><header><div><small>${esc(C.serrure)} ${n+1} ${esc(C.sur)} ${L.length}</small><h2>${esc(l.t)}</h2></div><div id="pts">${L.map((_,i)=>`<i class="${i<n?"ok":""}"></i>`).join("")}</div></header><p id="q">${esc(l.q)}</p><div id="vue"></div><div id="bas"></div></div>`;
    const V=$("vue"), dit = async (t,ms) => { $("dit")?.remove(); V.insertAdjacentHTML("beforeend",`<div id="dit">${esc(t)}</div>`); if (ms) { await attendre(ms); $("dit")?.remove() } };
    const agit = l.type==="manette" || l.type==="court";
    if (l.type==="recette") V.innerHTML=`<div class="liste">${l.d.map(([q,t,o])=>`<div>${obj(o)}<span>${esc(t)}</span><b>× ${q}</b></div>`).join("")}</div>`;
    if (l.type==="balance") V.innerHTML=`<div class="liste">${l.d.map(([t,p,o])=>`<div>${obj(o)}<span>${esc(t)}</span><b>${p} g</b></div>`).join("")}</div>`;
    if (l.type==="notice") V.innerHTML=`<div class="touches">${SUITE.map((k,i)=>`<div>${touche(k).replace(/#fff1d6/g,"#1b1530")}${i+1}. ${T[k][0]}</div>`).join("")}</div>`;
    if (l.type==="plan") V.innerHTML=`<div class="terrain">${Array.from({length:12},(_,i)=>`<div class="${IMPACTS.includes(i)?"vu":""}">${IMPACTS.includes(i)?IMPACTS.indexOf(i)+1:""}</div>`).join("")}</div>`;
    if (l.type==="portrait") V.innerHTML=`<div class="portrait">${l.d.map(t=>`<div>${esc(t)}</div>`).join("")}</div>`;
    if (l.type==="chats") V.innerHTML=`<div class="chats">${SUSPECTS.map(([p,c,o,q,b])=>`<div>${chat({p,c,o,q})}<b>${b}</b></div>`).join("")}</div>`;
    if (l.type==="moitie") V.innerHTML=`<svg class="colle" style="position:static;width:58%;height:auto" viewBox="-70 -60 140 120" aria-hidden="true"><g stroke="#1b1530" stroke-width="5"><rect x="-62" y="-52" width="58" height="104" rx="9" fill="#e02b38"/><rect x="4" y="-52" width="58" height="104" rx="9" fill="#17805a"/></g><path d="M-44 0h22m-9-9 9 9-9 9M44 0H22m9-9-9 9 9 9" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg><div class="moitie">${[...l.code].map((k,i)=>`<span style="top:${i*63}px">${k}</span>`).join("")}</div>`;
    if (agit) await (l.type==="manette" ? manette : court)(l,V,dit); else await pave(l,dit);
    ding(4); boum(); burst(.5,.45,50); try { navigator.vibrate?.(60) } catch {}
    $("bas").innerHTML=""; S.querySelectorAll("#pts i")[n].classList.add("ok");
    if (agit) { V.innerHTML=`<div class="donne">${esc(l.donne)}<b>${esc(l.code)}</b></div>`; $("q").textContent=l.win; }
    else { await dit(l.win,0); $("dit").insertAdjacentHTML("afterbegin",`<span class="b" style="display:block;color:var(--or);font-size:22px;margin-bottom:6px">${esc(C.ouvert)}</span>`) }
    $("bas").innerHTML=`<button class="btn" style="display:block;width:100%">${esc(C.suite)}</button>`; await clicSur("#bas .btn"); clic();
  }

  function pave(l,dit) { return new Promise(r => { let s="", rate=0, fige=false;
    $("bas").innerHTML=`<div id="ecran">${"<span></span>".repeat(l.code.length)}</div><div id="pave">${["1","2","3","4","5","⌫","6","7","8","9","0",C.ok].map(k=>`<button data-k="${k}" class="${k===C.ok?"ok":""}" ${k==="⌫"?'aria-label="Effacer"':""}>${k}</button>`).join("")}</div>`;
    const aff=()=>document.querySelectorAll("#ecran span").forEach((e,i)=>e.textContent=s[i]||"");
    $("pave").onclick=async e => { const k=e.target.closest("button")?.dataset.k; if (!k || fige) return; clic();
      if (k==="⌫") s=s.slice(0,-1); else if (k!==C.ok) { if (s.length<l.code.length) s+=k } else if (s===l.code) { fige=true; return r() }
      else if (s) { fige=true; pouet(); $("ecran").className=""; void $("ecran").offsetWidth; $("ecran").className="non"; await dit(C.rate[rate++%C.rate.length],1500); s=""; fige=false }
      aff() } }) }

  function manette(l,V,dit) { return new Promise(r => { let n=0;
    V.innerHTML=`<div style="width:100%;display:grid;justify-items:center"><div class="jalons">${SUITE.map(()=>"<i></i>").join("")}</div><div id="pad">${T.map((t,i)=>`<button data-i="${i}" aria-label="${t[0]}">${touche(i)}</button>`).join("")}</div></div>`; $("bas").innerHTML=`<svg viewBox="-150 -34 300 68" style="display:block;height:62px;margin:auto" aria-hidden="true">${O.manette}</svg>`;
    const maj=()=>V.querySelectorAll(".jalons i").forEach((e,i)=>e.className=i<n?"ok":"");
    $("pad").onclick=e => { const b=e.target.closest("button"); if (!b) return; if (+b.dataset.i===SUITE[n]) { n++; note(hz(72+n*2),.15,"square",.06); maj(); if (n===SUITE.length) { $("pad").onclick=null; [79,74,69,62].forEach((m,i)=>note(hz(m),.2,"square",.06,i*.12)); setTimeout(r,650) } } else { n=0; maj(); pouet(); dit(l.rate,1500) } } }) }

  function court(l,V,dit) { return new Promise(r => { let n=0;
    V.innerHTML=`<div class="terrain">${Array.from({length:12},(_,i)=>`<button data-i="${i}" aria-label="${i+1}"></button>`).join("")}</div>`; $("bas").innerHTML=`<div class="jalons" style="margin:14px 0">${IMPACTS.map(()=>'<i style="background:#fff3"></i>').join("")}</div>`;
    const J=()=>document.querySelectorAll("#bas .jalons i").forEach((e,i)=>e.style.background=i<n?"var(--or)":"#fff3"), Z=V.querySelector(".terrain");
    Z.onclick=e => { const b=e.target.closest("button"); if (!b) return; note(240,.1,"triangle",.3,0,100); bruit(.08,.4,"bandpass",1600);
      if (+b.dataset.i===IMPACTS[n]) { n++; b.classList.add("vu"); b.textContent=n; J(); if (n===IMPACTS.length) { Z.onclick=null; setTimeout(r,500) } } else { n=0; J(); Z.querySelectorAll("button").forEach(x=>{ x.className=""; x.textContent="" }); pouet(); dit(l.rate,1300) } } }) }

  /* le coffre s'ouvre */
  taire(); $("scene").dataset.fin=1; const fin = ROLE==="i" ? D.duel : D.pose;
  S.innerHTML=`<div class="plein ouvre">${coffre}<h1 style="font-size:clamp(28px,8.500vw,48px)">${esc(fin.t)}</h1><p class="carton">${esc(fin.p)}</p>${ROLE==="i"?`<p><b>${esc(fin.pose)}</b></p><button class="btn">${esc(fin.b)}</button>`:agent("j","agent").replace('class="agent"','class="agent" style="width:min(26vw,14vh)"')}</div>`;
  if (!calm) for (let i=0;i<9;i++) setTimeout(clic,i*85); setTimeout(()=>{ boum(); victoire(); burst(.5,.35,90) },800);
  if (ROLE==="j") return;
  let etat=memo.lire("tirage"); if (!etat && !memo.lire("vainqueur")) { await clicSur(".btn"); wake(); const gagnant=await duel(D.duel,C.noms); await apres(gagnant); memo.ecrire("vainqueur",gagnant) } else { await clicSur(".btn"); wake() }
  fete(.4); return tenter();

  /* ---------- le duel, un camp chacun ---------- */
  async function duel(d,noms) {
    const E=document.createElement("div"); E.id="duel"; document.body.append(E); fete(.32); $("son").hidden=true; const sc={i:0,j:0}, camp=k=>E.querySelector(`[data-c=${k}]`), autre=k=>k==="i"?"j":"i";
    const pose=f=>{ E.innerHTML=["j","i"].map(k=>`<div class="camp" data-c="${k}">${f(k)}<span class="sc">${sc[k]}</span></div>`).join("") };
    for (const [n,jeu] of [balance,minou,tennis].entries()) {
      if (Math.max(sc.i,sc.j)===2) break; const m=d.m[n];
      pose(k=>`<div class="b">${esc(m.t)}</div><p>${esc(m.r)}</p><p style="background:var(--or);border-radius:12px;padding:12px 18px" class="go">${esc(d.pret)}</p>`);
      await new Promise(r => { const P={}; for (const k of ["i","j"]) camp(k).onpointerdown=()=>{ if (P[k]) return; P[k]=1; ding(k==="i"?0:5); camp(k).querySelector(".go").textContent=d.attends; if (P.i&&P.j) r() } });
      await attendre(500); let v; do { v=await jeu(m,d); if (!v) { pouet(); for (const k of ["i","j"]) camp(k).innerHTML=`<div class="b">${esc(d.egal)}</div>`; await attendre(1300) } } while (!v);
      sc[v]++; $("balle")?.remove(); $("filet")?.remove(); for (const k of ["i","j"]) { const c=camp(k); c.onpointerdown=null; c.classList.add(k===v?"ok":"ko"); c.innerHTML=`${agent(k,"objet")}<div class="b">${esc(k===v?d.gagne:d.perd)}</div>${c.dataset.info?`<p>${esc(c.dataset.info)}</p>`:""}<span class="sc">${sc[k]}</span>` }
      victoire(); try { navigator.vibrate?.(80) } catch {} await attendre(2300);
    }
    E.remove(); $("son").hidden=false; taire(); return sc.i>sc.j?"i":"j";

    /* arrêter l'aiguille sur 100 g */
    function balance(m) { pose(k=>`<svg class="cad" viewBox="0 0 260 150" aria-hidden="true"><path d="M16 140A114 114 0 0 1 244 140Z" fill="#fff1d6" stroke="#1b1530" stroke-width="7"/><path d="M118 32h24l-5 36h-14Z" fill="#2fae5a"/><text x="130" y="24" text-anchor="middle" font-family="Bungee" font-size="1"> </text><path class="aig" d="M124 140 130 38 136 140Z" fill="#d3202a"/><circle cx="130" cy="138" r="13" fill="#1b1530"/></svg><div class="b val">…</div>`);
      return new Promise(r => { const R={}, t0=performance.now(), ph={i:0,j:1.3}, val=(k,t)=>100+100*Math.sin(((t-t0)/1000)*2.9+ph[k])*.98;
        for (const k of ["i","j"]) camp(k).onpointerdown=()=>{ if (R[k]!==undefined||performance.now()-t0<350) return; R[k]=Math.round(val(k,performance.now())); clic(); camp(k).querySelector(".val").textContent=R[k]+" "+m.u; camp(k).dataset.info=R[k]+" "+m.u; tour(k,R[k]);
          if (R.i!==undefined&&R.j!==undefined) setTimeout(()=>{ const a=Math.abs(R.i-100), b=Math.abs(R.j-100); r(a===b?null:a<b?"i":"j") },900) };
        const tour=(k,v)=>camp(k).querySelector(".aig")?.setAttribute("transform",`rotate(${(v-100)*.82} 130 138)`);
        requestAnimationFrame(function f(t){ for (const k of ["i","j"]) if (R[k]===undefined) tour(k,val(k,t)); if (R.i===undefined||R.j===undefined) requestAnimationFrame(f) }) }) }

    /* taper dès que le chat apparaît */
    function minou(m,d) { pose(()=>`<div class="objet"></div>`); for (const k of ["i","j"]) delete camp(k).dataset.info;
      return new Promise(r => { let vu="", fini=false; const met=o=>{ vu=o; E.querySelectorAll(".objet").forEach(e=>e.innerHTML=o?obj(o):"") }, fin=(v,info,k)=>{ if (fini) return; fini=true; if (info) camp(k).dataset.info=info; r(v) };
        for (const k of ["i","j"]) camp(k).onpointerdown=()=>vu==="chat"?fin(k):fin(autre(k),d.trop,k);
        (async()=>{ await attendre(700); const L=["opel","cadeau","manette","sapin"], n=2+hasardVrai(5); let av=-1; for (let i=0;i<n&&!fini;i++) { let x; do x=hasardVrai(4); while (x===av); av=x; met(L[x]); clic(); await attendre(650+Math.random()*650); if (fini) return; met(""); await attendre(130+Math.random()*250) } if (!fini) { met("chat"); note(900,.25,"sawtooth",.08,0,520) } })() }) }

    /* renvoyer la balle dans sa zone */
    function tennis(m,d) { pose(()=>`<div class="zone"></div>`); for (const k of ["i","j"]) delete camp(k).dataset.info; E.insertAdjacentHTML("beforeend",'<div id="filet"></div><div id="balle"></div>');
      return new Promise(r => { const B=$("balle"); let y=.5, x=.5, dx=.1, vers=hasardVrai(2)?"i":"j", v=.34, av=0, fini=false; const fin=k=>{ if (!fini) { fini=true; r(k) } };
        for (const k of ["i","j"]) camp(k).onpointerdown=()=>{ if (fini||vers!==k) return; const dist=k==="i"?1-y:y; if (dist<.23) { vers=autre(k); v=Math.min(1.7,v*1.13); dx=(Math.random()-.5)*.9; note(260,.1,"triangle",.3,0,110); bruit(.08,.4,"bandpass",1600) } else { camp(k).dataset.info=d.trop; fin(autre(k)) } };
        setTimeout(()=>requestAnimationFrame(function f(t){ if (fini) return; const dt=av?Math.min(.05,(t-av)/1000):0; av=t; y+=(vers==="i"?1:-1)*v*dt; x+=dx*dt; if (x<.12||x>.88) { dx=-dx; x=lim(x,.12,.88) } B.style.top=y*100+"%"; B.style.left=x*100+"%"; if (y>1.02) return fin("j"); if (y<-.02) return fin("i"); requestAnimationFrame(f) }),600) }) }
  }

  async function apres(v) { const d=D.duel, p=v==="i"?"j":"i", G=[...d.gages[p],...d.gages.x], gage=G[hasardVrai(G.length)];
    S.innerHTML=`<div class="plein">${agent(v)}<h1>${esc(d.vainqueur.replace("$",C.noms[v]))}</h1><p><b>${esc(d.levier)}</b></p><div class="carton"><b class="b" style="font-size:20px;display:block;margin-bottom:6px">${esc(d.gage.replace("$",C.noms[p]))}</b>${esc(gage)}</div><button class="btn">${esc(d.b2)}</button></div>`;
    victoire(); burst(.5,.3,110); await clicSur(".btn"); clic() }

  /* ---------- le voyage : deux jeux au choix, de vrais tirages gardés dans ce téléphone ---------- */
  async function tenter() { const c=D.choix, e=memo.lire("tirage"); if (e) return e.fini ? finale(e.gagne) : machine(e);
    S.innerHTML=`<div class="plein"><h1>${esc(c.t)}</h1><p><b>${esc(ESSAI?c.essai:c.p)}</b></p><div id="choix">${["sapin","sous"].map(k=>`<button data-k="${k}">${k==="sapin"?obj("sapin"):`<span class="mini">${obj("avion")}${obj("avion")}${obj("avion")}</span>`}<span><b>${esc(c[k].t)}</b><em>${esc(c[k].a)}</em>${c[k].l.map(t=>`<small><strong>${esc(t)}</strong></small>`).join("")}</span></button>`).join("")}</div></div>`;
    const k=await new Promise(r=>$("choix").onclick=e=>{ const b=e.target.closest("button"); if (b) r(b.dataset.k) }); wake(); ding(); return k==="sapin" ? sapin() : machine(null) }
  function retour() { S.querySelector(".plein").insertAdjacentHTML("beforeend",'<button id="retour" aria-label="Changer de jeu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5 7 12l7 7"/></svg></button>') }

  /* le sapin : une seule boule */
  async function sapin() { const s=D.sapin, C6=[["#e02b38","#a01520"],["#ffcf33","#d99a12"],["#2f7fe0","#1d5cb0"],["#f4f0ff","#c5bde0","#e02b38"],["#8a4fd0","#6533a3"],["#ff8f3a","#d4641a"],["#17c3b4","#0e8a80"],["#ff9cc8","#e0669e"]], pos=[[50,24],[33,45],[50,41],[67,45],[21,68],[40,63],[60,64],[79,68]];
    S.innerHTML=`<div class="plein"><h1>${esc(s.t)}</h1><p class="carton" id="mot">${esc(s.p)}</p><div id="arbre"><svg viewBox="-150 -178 300 370" aria-hidden="true"><ellipse cy="180" rx="130" ry="14" fill="#fff"/><path d="M-17 128H17V182H-17Z" fill="#7a4526"/><path d="M0-150 66-52H38L104 42H68L142 138H-142L-68 42H-104L-38-52H-66Z" fill="#1c9166"/><path d="M0-150 66-52H38L104 42H68L142 138H34C66 40 40-80 0-150Z" fill="#127050"/><g fill="none" stroke="#ffe48a" stroke-width="4" stroke-linecap="round"><path d="M-46-54Q8-26 44-56M-76 40Q8 78 80 38M-112 130Q0 160 112 128"/></g><path d="M0-176 7-157 27-156 11-143 17-124 0-135-17-124-11-143-27-156-7-157Z" fill="#ffcf33"/></svg>${pos.map(([x,y],i)=>`<button data-i="${i}" aria-label="Boule ${i+1}" style="left:${x}%;top:${y}%"><svg viewBox="-36 -46 72 88" aria-hidden="true">${boule(...C6[i])}</svg></button>`).join("")}</div><button class="btn" style="visibility:hidden">${esc(s.b)}</button></div>`; retour();
    const A=$("arbre"), B=S.querySelector(".btn"); let i=-1; A.onclick=e=>{ const b=e.target.closest("button"); if (!b) return; i=+b.dataset.i; A.querySelectorAll("button").forEach(x=>x.classList.toggle("moi",x===b)); B.style.visibility=""; $("mot").textContent=s.sur; note(1300+i*90,.4,"sine",.13); note(2700+i*150,.25,"sine",.05) };
    const go=await new Promise(r=>{ B.onclick=()=>r(1); $("retour").onclick=()=>r(0) }); if (!go) return tenter();
    A.onclick=null; $("retour").remove(); B.style.visibility="hidden"; $("mot").style.visibility="hidden";
    const L=Array.from({length:s.boules},(_,k)=>k<s.gagnantes); for (let k=L.length-1;k>0;k--) { const h=hasardVrai(k+1); [L[k],L[h]]=[L[h],L[k]] }
    const e={jeu:"sapin",gagne:L[i],fini:true}; memo.ecrire("tirage",e);
    const b=A.querySelector(".moi"); b.classList.add("tremble"); for (let k=0;k<12;k++) note(1200+k*70,.08,"sine",.08,k*.13); await attendre(1700); b.classList.remove("tremble"); b.classList.add("tombe"); note(1500,.5,"sine",.1,0,300); await attendre(520);
    bruit(.35,.6,"highpass",4200); [2100,2800,3500,4300].forEach((f,k)=>note(f,.35,"sine",.09,k*.035)); const z=b.getBoundingClientRect(); burst((z.left+z.width/2)/W,(z.top+z.height/2)/H,60); try { navigator.vibrate?.(90) } catch {}
    b.innerHTML=obj(e.gagne?"avion":"charbon"); b.className="sorti"; e.gagne?victoire():pouet(); await attendre(1500);
    A.querySelectorAll("button:not(.sorti)").forEach(x=>{ x.innerHTML=obj(L[x.dataset.i]?"avion":"charbon"); x.className="autre" }); clic(); await attendre(1900); return finale(e.gagne) }

  /* la machine à sous : deux essais */
  async function machine(e) { const s=D.sous, R=["avion","chat","sapin","cadeau","boule","sucre"]; e??={jeu:"sous",coups:0,gagne:false,fini:false}; let vus=[1,3,5];
    while (!e.fini) { S.innerHTML=`<div class="plein"><h1>${esc(s.t)}</h1><div id="sous">${vus.map(i=>`<div><span class="bande">${obj(R[i])}</span></div>`).join("")}</div><p class="carton">${esc(e.coups?s.rate:s.p.replace("$",s.chance))}</p><button class="btn">${esc(s.b[e.coups])}</button></div>`; if (!e.coups) retour();
      const go=await new Promise(r=>{ S.querySelector(".btn").onclick=()=>r(1); if ($("retour")) $("retour").onclick=()=>r(0) }); if (!go) return tenter();
      wake(); $("retour")?.remove(); S.querySelector(".btn").style.visibility="hidden";
      e.gagne=hasardVrai(s.chance)===0; e.coups++; e.fini=e.gagne||e.coups>=s.essais; memo.ecrire("tirage",e);
      /* perdu : trois dessins tirés au hasard, jamais trois avions */
      let C; do C=[0,0,0].map(()=>e.gagne?0:hasardVrai(R.length)); while (!e.gagne && C.every(k=>k===0));
      bruit(.3,.4,"bandpass",700); note(180,.3,"square",.08,0,90);
      await Promise.all([...S.querySelectorAll(".bande")].map(async (b,i)=>{ const n=14+i*9, L=[vus[i],...Array.from({length:n-1},(_,k)=>(k*5+i*2+1)%6),C[i]]; b.innerHTML=L.map(k=>obj(R[k])).join(""); const h=b.parentNode.clientHeight, T=calm?300:[2000,3300,5600][i], t0=performance.now(); let der=-1;
        await new Promise(r=>requestAnimationFrame(function f(t){ const p=lim((t-t0)/T), y=(1-(1-p)**3)*n; b.style.transform=`translateY(${-y*h}px)`; if ((y|0)!==der) { der=y|0; if (i===2||p<.9) clic() } p<1?requestAnimationFrame(f):r() })); boum(); note(hz(76+i*4),.3,"square",.08) }));
      vus=C; if (!e.fini) pouet(); await attendre(1000) }
    return finale(e.gagne) }

  function finale(gagne) { const f=gagne?D.gagne:D.perdu; let lot=memo.lire("lot"); if (!gagne && lot===null) { lot=hasardVrai(f.lots.length); memo.ecrire("lot",lot) }
    S.innerHTML=`<div id="finale" class="plein${gagne?" gagne":""}">${gagne?`<div class="decor">${D.decor}</div>`:obj("chat","embl")}<h1>${esc(f.h)}</h1><p>${esc(f.p)}</p>${gagne?"":`<p class="carton lot">${esc(f.lots[lot])}</p>`}<p><b>${esc(D.fin)}</b></p><div class="duo">${agent("i","")}${agent("j","")}</div><p class="b" style="font-size:25px">${esc(D.s)}</p></div>`;
    if (gagne) { victoire(); for (let i=0;i<8;i++) setTimeout(()=>{ burst(.15+Math.random()*.7,.2+Math.random()*.3,60); if (i%2) victoire() },i*650) } else { pouet(); setTimeout(()=>{ burst(.5,.3,70); ding() },900) } }
}
