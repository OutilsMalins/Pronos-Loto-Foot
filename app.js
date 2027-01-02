/* Loto Foot (7, 8, 12 et 15) pour Tani et Julien.
   Repris de la maquette claude.ai. Les données passent par un « adaptateur » (db) :
   - aperçu (config FIREBASE = null) : en mémoire, avec les mêmes règles que Firestore (grilles perso cachées) ;
   - Firebase (étape 2) : même interface. */
'use strict';
(function(){
const CFG=window.PRONO_CONFIG||{};
/* Version de l'appli : à changer à CHAQUE modification, avec les « ?v= » d'index.html (le test smoke vérifie qu'ils sont égaux). */
const VERSION='2027-01-02.4';
const P=[{k:'TANI',n:'Tani',c:'var(--t)'},{k:'JULIEN',n:'Julien',c:'var(--j)'},{k:'COMMUNE',n:'Commune',c:'var(--co)'}];
const ME=P.slice(0,2),SG=['1','N','2'],RES=['1','N','2','A'],PAY=[['','Pas jouée'],['TANI','Tani'],['JULIEN','Julien'],['PARTAGE','Moitié chacun']];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ld=k=>{try{return localStorage.getItem(k)}catch(e){return null}},sv=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const eur=n=>{n=Math.round((+n||0)*100)/100;return n.toLocaleString('fr-FR',{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})+' €'};
const sgn=n=>(n>0?'+':n<0?'−':'')+eur(Math.abs(n));
const dObj=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||'');return m?new Date(+m[1],m[2]-1,+m[3]):null};
const fdate=s=>{const d=dObj(s);return d?d.toLocaleDateString('fr-FR',{weekday:'short',day:'2-digit',month:'2-digit'}):esc(s)};
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>ymd(new Date());
const gname=g=>esc(fOf(g).nom)+(g.numero?' n°'+esc(g.numero):' (pré-liste)');
const pct=n=>Math.round(n*100)+' %',dec=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:1});
const pname=k=>(P.find(p=>p.k===k)||{n:k}).n,other=k=>k==='TANI'?'JULIEN':'TANI';
const LOCK='<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5" width="8" height="6" rx="1.5" fill="currentColor"/><path d="M4 5V3.5a2 2 0 0 1 4 0V5" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>';
const sig=v=>v&&v.length>1?v.split('').join('·'):v; // « 12 » s'afficherait comme douze : on montre « 1·2 »
const norm=(c,n)=>Array.from({length:n||8},(_,i)=>{const v=String((c||[])[i]||'');return SG.filter(s=>v.includes(s)).join('')});
const HID={cachee:true}; // marqueur : document que les règles refusent de lire (grille de l'autre pas encore dévoilée)
const KEYRE=/^(.*)_(TANI|JULIEN|COMMUNE)$/;
/* Formules (config.js). Une grille porte « formule » (lf7, lf8, lf12, lf15) ; les anciennes grilles n'en ont pas :
   on la lit au début de l'identifiant (« lf8-… »), sinon Loto Foot 8. */
const FORM=CFG.FORMULES||{lf8:{nom:'Loto Foot 8',n:8,rangs:[8,7],maxDoubles:{0:5,1:3,2:2,3:0},annuleSi:3}};
const FKEYS=Object.keys(FORM);
const fk=g=>{const k=g&&g.formule;if(FORM[k])return k;const m=/^(lf\d+)-/.exec(g&&g.id||'');return m&&FORM[m[1]]?m[1]:'lf8'};
const fOf=g=>FORM[fk(g)]||FORM[FKEYS[0]],nOf=g=>fOf(g).n;
const G=id=>({id,...(S.g[id]||{})});
// Rapport d'un rang (en euros) : « rapports » ; anciennes grilles : r8 / r7.
const rapOf=(g,k)=>{const r=g.rapports,v=r&&r[k]!=null&&r[k]!==''?r[k]:g['r'+k];return v==null?'':v};
// Clubs de Ligue 2 (config.js) : on compare les noms sans accents ni majuscules, mot entier.
const nrm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const L2N=(CFG.CLUBS_LIGUE2||[]).map(c=>[c.nom,...(c.alias||[])].map(nrm).filter(Boolean));
const estL2=nom=>{const x=' '+nrm(nom)+' ';return x.trim()!==''&&L2N.some(a=>a.some(v=>x.includes(' '+v+' ')))};
const nbL2=g=>(Array.isArray(g.matchs)?g.matchs:[]).filter(m=>m&&(estL2(m.d)||estL2(m.e))).length;
const PARIS={timeZone:'Europe/Paris'};
const fheure=iso=>{const d=new Date(iso);return isNaN(d)?'':d.toLocaleTimeString('fr-FR',{...PARIS,hour:'2-digit',minute:'2-digit'}).replace(':','h')};
const fjour=iso=>{const d=new Date(iso);return isNaN(d)?'':d.toLocaleDateString('fr-FR',{...PARIS,weekday:'short',day:'2-digit',month:'2-digit'})};
// Grille dont la clôture est passée (heure exacte si la FDJ la donne, sinon le jour)
const passee=g=>g.cloture?Date.parse(g.cloture)<=Date.now():String(g.date||'')<today();

/* ---------- Adaptateur « aperçu » : en mémoire, mêmes règles que Firestore ---------- */
function memoireDB(){
  const D=new Map(),L=new Set();let user=null;
  const sp=p=>{const i=p.indexOf('/'),col=p.slice(0,i),id=p.slice(i+1),m=KEYRE.exec(id);return{col,id,gid:m?m[1]:null,k:m?m[2]:null}};
  const both=gid=>D.has('valid/'+gid+'_TANI')&&D.has('valid/'+gid+'_JULIEN');
  const canRead=p=>{const s=sp(p);return s.col!=='pronos'||s.k==='COMMUNE'||s.k===user||both(s.gid)};
  function canWrite(p,isDel){const s=sp(p);
    if(isDel&&(s.col==='pronos'||s.col==='valid'||s.col==='flash')&&!D.has('grilles/'+s.gid))return true; // ménage après suppression de la grille
    if(s.col==='pronos')return s.k==='COMMUNE'?both(s.gid):s.k===user&&!D.has('valid/'+s.gid+'_'+s.k);
    if(s.col==='valid')return s.k===user; // retirer sa validation : toujours permis (31/12/2026)
    if(s.col==='flash')return s.k===user;
    return true}
  const clone=o=>o==null?null:JSON.parse(JSON.stringify(o));
  const tick=()=>setTimeout(()=>L.forEach(l=>l()),0);
  const deny=()=>Promise.reject({code:'permission-denied'});
  return{
    local:true,
    setUser(k){user=k},
    listenCol(col,cb){const l=()=>{const o={};D.forEach((v,p)=>{const s=sp(p);if(s.col===col&&canRead(p))o[s.id]=clone(v)});cb(o)};L.add(l);setTimeout(l,0);return()=>L.delete(l)},
    listenDoc(p,cb,err){const l=()=>{if(!canRead(p)){L.delete(l);if(err)err({code:'permission-denied'});return}cb(clone(D.get(p)))};L.add(l);setTimeout(l,0);return()=>L.delete(l)},
    set(p,data,o){if(!canWrite(p,false))return deny();D.set(p,o&&o.merge?{...(D.get(p)||{}),...clone(data)}:clone(data));tick();return Promise.resolve()},
    del(p){if(!canWrite(p,true))return deny();D.delete(p);tick();return Promise.resolve()}
  };
}

/* ---------- Adaptateur Firebase (Firestore, SDK « compat ») ---------- */
function firebaseDB(fs){
  return{
    local:false,
    setUser(){},
    // includeMetadataChanges : on sait si les données viennent du serveur ou seulement de la mémoire du téléphone
    listenCol(col,cb,err){return fs.collection(col).onSnapshot({includeMetadataChanges:true},s=>{const o={};s.forEach(d=>{o[d.id]=d.data()});cb(o,{cache:s.metadata.fromCache})},e=>{if(err)err(e)})},
    listenDoc(p,cb,err){return fs.doc(p).onSnapshot(d=>cb(d.exists?d.data():null),e=>{if(err)err(e)})},
    set(p,data,o){return o&&o.merge?fs.doc(p).set(data,{merge:true}):fs.doc(p).set(data)},
    del(p){return fs.doc(p).delete()}
  };
}

/* ---------- État ---------- */
let S={g:{},p:{},v:{},f:{},j:{}},db=null,moi=null,local=true,ready=false;
let phase='load',usr=null,auth=null,fsdb=null,jSub=null,claiming=false; // phase (Firebase) : load | login | refus | erreur | gate | ok
let reglages=null,reglErr=false,ppD=null,ppGid=null,ppNb='1',ppDb=0,ppTr=0,ppRes=null,ppSrc=null;
let vue=ld('vue')||'pronos';
let gCache=false,gRecu=null; // grilles : seulement la mémoire du téléphone (pas de réponse du serveur) ? heure de réception
let rapOuvert=false; // les rapports restent ouverts pendant la saisie (le rendu refait la page)
let sel=ld('sel'),creating=false,confirmDel=false,flEdit=null,draft=null,catF=ld('catF')||'',meta=null,compteur=null;
const subs=[],pronoSubs={},essais={};
const app=document.getElementById('app'),noteEl=document.getElementById('note'),note=t=>noteEl.textContent=t;
let fT;const flash=t=>{note(t);clearTimeout(fT);fT=setTimeout(()=>note(''),3500)};
const msgErr=e=>e&&e.code==='permission-denied'?'Refusé : cette modification n’est pas permise (grille déjà validée ?).':'Échec de l’enregistrement, réessaie.';

/* Enregistrements regroupés (400 ms) ; PEND = ce qui n'est pas encore parti */
const T={},PEND={};
function save(path,data,merge){const o=PEND[path];PEND[path]=merge&&o&&o.merge?{data:{...o.data,...data},merge}:{data,merge};clearTimeout(T[path]);T[path]=setTimeout(()=>flush(path),400)}
function flush(path){clearTimeout(T[path]);delete T[path];const x=PEND[path];if(!x)return Promise.resolve();delete PEND[path];
  return db.set(path,x.data,x.merge?{merge:true}:undefined).then(()=>{if(!local)flash('Enregistré')},e=>{flash(msgErr(e))})}
const flushAll=()=>Promise.all(Object.keys(PEND).map(flush));
const del=path=>db.del(path).catch(e=>flash(msgErr(e)));
// garde les modifications locales pas encore envoyées quand la base renvoie des données
const withPend=(col,o)=>{Object.keys(PEND).forEach(p=>{if(p.startsWith(col+'/'))o[p.slice(col.length+1)]=PEND[p].merge?{...(o[p.slice(col.length+1)]||{}),...PEND[p].data}:PEND[p].data});return o};

function stopData(){
  subs.splice(0).forEach(u=>u());Object.keys(pronoSubs).forEach(k=>{pronoSubs[k]();delete pronoSubs[k]});
  if(jSub){jSub();jSub=null}
  S={g:{},p:{},v:{},f:{},j:{}};ready=false;flEdit=null;meta=null;reglages=null;reglErr=false;
}
function startData(){
  stopData();
  subs.push(db.listenCol('grilles',(o,m)=>{S.g=withPend('grilles',o);gCache=!!(m&&m.cache);gRecu=new Date();ready=true;syncPronos();render()},()=>{ready=true;note('Grilles indisponibles pour le moment.');render()}));
  subs.push(db.listenCol('valid',o=>{S.v=o;syncPronos();render()},()=>{}));
  subs.push(db.listenCol('flash',o=>{S.f=withPend('flash',o);render()},()=>{}));
  subs.push(db.listenDoc('meta/robot',d=>{meta=d;render()},()=>{})); // compte rendu du robot de récupération (GitHub)
  subs.push(db.listenDoc('meta/compteur',d=>{compteur=d;render()},()=>{})); // compteur des grilles terminées (31/12/2026)
  subs.push(db.listenDoc('reglages/commun',d=>{reglages=d||{};reglErr=false;render()},()=>{reglErr=true;render()})); // limite de mise par saison
}
/* Une écoute par document de pronos : Firestore refuse une écoute de toute la collection
   dès qu'un seul document est illisible. Un refus = « cachée » ; on réécoute au dévoilement. */
function syncPronos(){
  Object.keys(S.g).forEach(gid=>P.forEach(p=>{const key=gid+'_'+p.k;
    if(pronoSubs[key]&&!(S.p[key]===HID&&revealed(gid)))return;
    if(pronoSubs[key])pronoSubs[key]();
    pronoSubs[key]=db.listenDoc('pronos/'+key,d=>{essais[key]=0;if(PEND['pronos/'+key])return;S.p[key]=d;render()},()=>{S.p[key]=HID;render();
      // Dévoilement vu avant que le serveur ait enregistré la 2e validation (affichage immédiat de Firestore) :
      // la lecture est refusée une fraction de seconde trop tôt, on réessaie.
      if(revealed(gid)&&(essais[key]=(essais[key]||0)+1)<=6)setTimeout(()=>{if(S.p[key]===HID&&revealed(gid)&&pronoSubs[key]){pronoSubs[key]();delete pronoSubs[key];syncPronos()}},800*essais[key])})}));
  Object.keys(pronoSubs).forEach(key=>{const m=KEYRE.exec(key);if(m&&!S.g[m[1]]){pronoSubs[key]();delete pronoSubs[key];delete S.p[key]}});
}

/* ---------- Calculs ---------- */
const resOf=g=>Array.from({length:nOf(g)},(_,i)=>{const v=String((g.res||[])[i]||'');return RES.includes(v)?v:''});
const revealed=gid=>!!(S.v[gid+'_TANI']&&S.v[gid+'_JULIEN']);
const validated=(gid,k)=>!!S.v[gid+'_'+k];
function picks(gid,k){const d=S.p[gid+'_'+k];if(d===HID)return null;if(k!=='COMMUNE'&&k!==moi&&!revealed(gid))return null;return norm(d&&d.c,nOf(G(gid)))}
// Grille autorisée par la FDJ ? (nombre de triples -> doubles maximum de la formule, voir config.js)
const legal=(d,t,f)=>{const m=((f||FORM.lf8||{}).maxDoubles||{})[t];return m!=null&&d<=m};
/* Combinaisons = produit du nombre de signes par match. Répartition des bons : polynôme (bons·x + mauvais)
   multiplié match par match ; le coefficient de xᵏ = nombre de lignes à k bons (rangs payés : config.js).
   Match annulé ou reporté (« A ») : réputé gagnant pour tous les pronostics (règlement FDJ, art. 6.1). */
function calc(c,g,prix){
  const f=fOf(g),n=f.n,r=resOf(g);let comb=1,full=true,known=0,hits=0,poly=[1],d=0,t=0,ann=0;
  for(let i=0;i<n;i++){const ci=c[i]||'';if(!ci)full=false;comb*=Math.max(ci.length,1);if(ci.length===2)d++;if(ci.length===3)t++;
    if(r[i]){known++;if(r[i]==='A')ann++;const ok=r[i]==='A'?ci.length:(ci.includes(r[i])?1:0);if(ok)hits++;const bad=ci.length-ok,np=Array(poly.length+1).fill(0);poly.forEach((v,j)=>{np[j]+=v*bad;np[j+1]+=v*ok});poly=np}}
  const done=full&&known===n,rg={};let gain=0;
  f.rangs.forEach(k=>{rg[k]=done?poly[k]||0:0;gain+=rg[k]*(+rapOf(g,k)||0)});
  return{c,n,f,full,known,hits,comb,d,t,ann,legal:legal(d,t,f),mise:full?comb*prix:0,done,rg,gain,any:c.some(Boolean),hidden:false};
}
const prixOf=g=>+g.prix>0?+g.prix:(CFG.PRIX_DEFAUT||1);
function stats(g,k){const c=picks(g.id,k);if(!c){const z=calc(Array(nOf(g)).fill(''),g,1);z.hidden=true;return z}return calc(c,g,prixOf(g))}
// lignes = signes ; info = {mode: ''|perso|pmu (anciennes : prudent|malin|audacieux), pr: chance estimée d'avoir tout bon, au moment du tirage}
/* Loto Flash À DEUX (demande du 01/01/2027 : « l'appli est faite pour qu'on joue ensemble ; les flash à deux, garder qui a payé ») :
   grilles/{gid}.flashC = {lignes:[{c,mode?,pr?}], prix, etat: brouillon|joue|nonjoue, payeur: TANI|JULIEN|PARTAGE, joueLe}
   (dans le document de la grille : modifiable par les deux, règles Firebase inchangées).
   Avant : flash/{gid}_{NOM}.lignes (flash de chacun). Tant que la grille n'a pas de flashC, ces anciennes lignes sont montrées
   ensemble et comptées comme avant (au nom de chacun) ; à la première modification, elles sont recopiées dans flashC. */
const flashAncien=(gid,k)=>{const d=S.f[gid+'_'+k],L=d&&Array.isArray(d.lignes)?d.lignes:[];
  return{k,prix:d&&+d.prix>0?+d.prix:(CFG.PRIX_DEFAUT||1),lignes:L.map(l=>norm(l&&l.c,nOf(G(gid)))),info:L.map(l=>({mode:l&&l.mode||'',pr:l&&+l.pr||0})),etat:d&&d.etat||'',joueLe:d&&d.joueLe||0}};
const joueEtat=e=>e===''||e==='joue'; // '' = anciens flash (comptés comme avant) ; 'brouillon' et 'nonjoue' ne comptent pas
const flashOf=gid=>{const g=S.g[gid]||{},d=g.flashC;
  if(d&&typeof d==='object'){const L=Array.isArray(d.lignes)?d.lignes:[];
    return{commun:true,prix:+d.prix>0?+d.prix:(CFG.PRIX_DEFAUT||1),lignes:L.map(l=>norm(l&&l.c,nOf(G(gid)))),info:L.map(l=>({mode:l&&l.mode||'',pr:l&&+l.pr||0})),
      etat:d.etat||'brouillon',payeur:d.payeur||'',joueLe:d.joueLe||0}}
  const A=ME.map(p=>flashAncien(gid,p.k)).filter(F=>F.lignes.length),E=A.map(F=>joueEtat(F.etat)?'joue':F.etat);
  const etat=!A.length?'brouillon':E.every(e=>e==='joue')?'joue':E.every(e=>e==='nonjoue')?'nonjoue':'brouillon';
  return{commun:false,ancien:A,prix:A.length?A[0].prix:(CFG.PRIX_DEFAUT||1),lignes:[].concat(...A.map(F=>F.lignes)),info:[].concat(...A.map(F=>F.info)),
    etat,payeur:etat==='joue'?(A.length===1?A[0].k:'CHACUN'):'',joueLe:Math.max(0,...A.map(F=>F.joueLe))}};
const flashJoue=gid=>{const F=flashOf(gid);return F.lignes.length>0&&F.etat==='joue'};
const payeurNom=v=>v==='PARTAGE'?'moitié chacun':v==='CHACUN'?'chacun ses lignes':v?pname(v):'';
function fstats(g){const F=flashOf(g.id);let mise=0,gain=0,best=0,all=true;const L=F.lignes.map(c=>{const s=calc(c,g,F.prix);mise+=s.mise;gain+=s.gain;best=Math.max(best,s.hits);if(!s.done)all=false;return s});
  return{n:L.length,L,mise,gain,best,done:L.length>0&&all,F,joue:L.length>0&&F.etat==='joue'}}
const grids=()=>Object.entries(S.g).map(([id,v])=>({id,...v})).sort((a,b)=>String(a.cloture||a.date||'').localeCompare(String(b.cloture||b.date||''))||String(a.numero||'').localeCompare(String(b.numero||'')));
// Grilles choisies (Préparer, Mes jeux, Bilans). « choisie: false » = grille récupérée sur le site FDJ, pas encore choisie.
const mesGrilles=()=>grids().filter(g=>g.choisie!==false);
/* Grilles jouées ensemble (demande de l'utilisateur, 29/12/2026 : « les grilles générées selon nos pourcentages, ce ne sont pas des
   flash ; il faut juste les ajouter pour qu'on les joue » ; réponses : « jouées ensemble », « fusionner avec la grille commune »).
   grilles.ensemble = [{c, mode, pr}] (dans le document de la grille : règles Firebase inchangées). Avec la grille commune, elles
   forment « les grilles jouées ensemble » : un seul payeur (Tani, Julien, moitié chacun), gains communs. Les flash restent les
   grilles au hasard, le ticket scanné et les lignes à la main de chacun. Ajouter, supprimer ou regrouper une de ces grilles
   annule « jouées » (à re-marquer dans À jouer). */
const ensOf=g=>(Array.isArray(g.ensemble)?g.ensemble:[]).map(l=>({c:norm(l&&l.c,nOf(g)),mode:l&&l.mode||'',pr:l&&+l.pr||0}));
const ensStats=g=>ensOf(g).map(l=>calc(l.c,g,prixOf(g)));
const comPrete=g=>revealed(g.id)&&stats(g,'COMMUNE').full;
// toutes les grilles jouées ensemble : la commune (si remplie) puis les grilles ajoutées
const ensTout=g=>{const L=[],c=stats(g,'COMMUNE');if(c.full)L.push({k:'C',s:c});ensStats(g).forEach((s,i)=>L.push({k:'G'+(i+1),s,i}));return L};
const miseEns=g=>ensTout(g).reduce((a,x)=>a+x.s.mise,0);
const played=g=>!!g.payeur&&(stats(g,'COMMUNE').full||ensOf(g).length>0);
// Remise à zéro des rapports (11/12/2026) : « horsRapports » (date de la remise à zéro, ou « manuel ») = grille gardée dans le Bulletin mais plus comptée.
const enRapports=()=>mesGrilles().filter(g=>!g.horsRapports);
/* Mise et gains d'une grille : commune (si jouée) + flash des deux. Gains et pertes sont communs (demande de l'utilisateur, 06/12/2026) ;
   « paye » = ce que chacun a misé (commune selon le payeur, moitié chacun si PARTAGE ; ses propres flash). */
function compteGrille(g){const o={mise:0,gain:0,paye:{TANI:0,JULIEN:0},joue:false,ens:{mise:0,gain:0},fl:{mise:0,gain:0,n:0}};
  const payer=(v,m)=>{if(v==='TANI'||v==='JULIEN')o.paye[v]+=m;else{o.paye.TANI+=m/2;o.paye.JULIEN+=m/2}};
  if(played(g)){o.joue=true;const T=ensTout(g),m=T.reduce((a,x)=>a+x.s.mise,0),ga=T.reduce((a,x)=>a+(x.s.done?x.s.gain:0),0);o.ens={mise:m,gain:ga};o.mise+=m;o.gain+=ga;payer(g.payeur,m)}
  const f=fstats(g);
  if(f.F.commun){if(f.joue){o.joue=true;o.fl={mise:f.mise,gain:f.gain,n:f.n};o.mise+=f.mise;o.gain+=f.gain;payer(f.F.payeur,f.mise)}}
  else f.F.ancien.forEach(A=>{if(!joueEtat(A.etat))return;o.joue=true;A.lignes.forEach(c=>{const s=calc(c,g,A.prix);o.fl.mise+=s.mise;o.fl.n++;o.mise+=s.mise;o.paye[A.k]+=s.mise;if(s.done){o.fl.gain+=s.gain;o.gain+=s.gain}})}); // anciens flash : comptés comme avant
  return o}
// Saison de foot : du 1er juillet au 30 juin (d'après le jour de clôture de la grille)
const saisonDe=d=>{const y=+String(d||'').slice(0,4),m=+String(d||'').slice(5,7);return y?(m>=7?y+'-'+(y+1):(y-1)+'-'+y):''};
const saisonNom=k=>k?k.replace('-','–'):'';
function bilanSaison(k){const o={mise:0,gain:0,n:0};enRapports().filter(g=>saisonDe(g.date)===k).forEach(g=>{const x=compteGrille(g);if(x.joue){o.n++;o.mise+=x.mise;o.gain+=x.gain}});return o}
// Qui a misé le moins : à lui de payer la suite pour équilibrer
function equilibre(){const t={TANI:0,JULIEN:0};enRapports().forEach(g=>{const x=compteGrille(g);t.TANI+=x.paye.TANI;t.JULIEN+=x.paye.JULIEN});
  const d=Math.round((t.TANI-t.JULIEN)*100)/100;return{t,ecart:Math.abs(d),retard:d>0?'JULIEN':d<0?'TANI':''}}
const limiteSaison=()=>+(reglages&&reglages.limite)||0;
const equiTxt=e=>e.retard?`<b>${pname(e.retard)}</b> a misé ${eur(e.ecart)} de moins : à lui de payer les prochains ${eur(e.ecart)} pour équilibrer.`:'Vous avez misé autant l’un que l’autre.';
const multTxt=x=>`${x.d} double${x.d>1?'s':''}${x.t?`, ${x.t} triple${x.t>1?'s':''}`:''}`;

/* ---------- Flash automatiques ----------
   Les chances de chaque match sont calculées par le robot GitHub (robot/recup.js, « probasMatchs ») : à chaque passage,
   il relit les résultats sur le site FDJ, calcule, et range seulement 3 pourcentages par match dans la grille
   (« proba », « probaInfo »). Aucun historique n'est gardé (demande de l'utilisateur, 05/12/2026).
   Sans chances calculées : 1 chance sur 3 pour chaque signe. Ce n'est pas une prédiction : un tirage au sort pondéré. */
function probas(g){
  const n=nOf(g),P=Array.isArray(g.proba)?g.proba:[];
  return Array.from({length:n},(_,i)=>{const p=P[i]||{},a=+p['1'],b=+p.N,c=+p['2'],t=a+b+c;
    return t>0&&a>=0&&b>=0&&c>=0?{'1':a/t,N:b/t,'2':c/t,nd:+p.nd||0,ne:+p.ne||0}:{'1':1/3,N:1/3,'2':1/3,nd:0,ne:0}})}
// Prudent / Malin / Audacieux retirés à la demande de l'utilisateur (06/12/2026) : étiquettes gardées pour les anciennes lignes.
const LIB={prudent:'Prudent',malin:'Malin',audacieux:'Audacieux',pmu:'PMU (ticket scanné)',perso:'selon tes pourcentages',commun:'selon vos pourcentages en commun',hasard:'au hasard'};
/* ---------- Scan d'un ticket du PMU ----------
   Gratuit : lecture du texte dans le téléphone (Tesseract.js, chargé depuis jsDelivr au premier scan seulement).
   Ticket Loto Foot (photo du 05/12/2026) : « Loto Foot 8 N° … », puis une ligne par match
   « 1 Équipe A / Équipe B --2|--2|… » : une colonne par grille jouée ; chaque case a 3 positions
   « 1-- » = 1, « -N- » = N, « --2 » = 2 (un double aurait 2 positions marquées : supposé, pas encore vu).
   C'est la POSITION qui donne le signe : un « 2-- » mal lu reste un 1.
   La photo est lue 4 fois (couleur, gris contrasté, agrandie, noir et blanc) et chaque case est votée.
   Toujours un écran de vérification avant d'enregistrer. */
const POS=['1','N','2'];
function casesTicket(s){
  s=s.replace(/[–—_=~−]/g,'-').replace(/n/g,'N').replace(/[lI]/g,'1').replace(/[Zz]/g,'2');
  const out=[];
  s.split(/[^12N-]+/).filter(t=>t.includes('-')||t==='1N2').forEach(t=>{
    if(t.length%3===0)for(let i=0;i<t.length;i+=3)out.push(t.slice(i,i+3));
    else if(t.length===4)out.push(t.slice(1));
    else out.push(null)});
  return out.map(c=>{if(!c)return'?';const v=[...c].map((x,i)=>x!=='-'?POS[i]:'').join('');return v||'?'});
}
const RANG=/(?:^|[^0-9A-Za-z])([1-9]|1[0-5])\s+([A-Za-zÀ-ÿ][^\/¥]*?)\s*[\/¥]\s*(.*)$/;
function lignesTexte(t){
  const rangs={};
  String(t||'').split('\n').forEach(l=>{
    // dernier « numéro + nom » avant la barre (des débris peuvent précéder : « [+4 S 4 Annecy FC / … »)
    let m=null,s=l;for(;;){const x=RANG.exec(s);if(!x)break;if(/^[A-Za-zÀ-ÿ]/.test(x[2]))m=x;s=s.slice(x.index+1+(x[0].length-x[0].trimStart().length))}
    if(!m)return;const reste=m[3],k=reste.search(/\S*[-–—_=~−]/);if(k<0)return;
    const net=v=>v.replace(/^[^A-Za-zÀ-ÿ0-9]+|[^A-Za-zÀ-ÿ0-9.]+$/g,'').replace(/\s+/g,' ').trim();
    const r={num:+m[1],d:net(m[2]),e:net(reste.slice(0,k)),c:casesTicket(reste.slice(k))};
    if(!rangs[r.num]||rangs[r.num].c.length<r.c.length)rangs[r.num]=r});
  return rangs;
}
function lireTicket(textes){
  const passes=textes.map(lignesTexte),lg={};
  // cases illisibles en fin de ligne = débris après le tableau : retirées
  passes.forEach(p=>Object.values(p).forEach(r=>{while(r.c.length&&r.c[r.c.length-1]==='?')r.c.pop();if(r.c.length)lg[r.c.length]=(lg[r.c.length]||0)+1}));
  const L=+Object.keys(lg).sort((a,b)=>lg[b]-lg[a]||b-a)[0]||0;
  const nums=[...new Set(passes.flatMap(p=>Object.keys(p).map(Number)))].sort((a,b)=>a-b),n=nums.length?nums[nums.length-1]:0;
  const maj=a=>{const c={};a.filter(Boolean).forEach(v=>c[v]=(c[v]||0)+1);const k=Object.keys(c).sort((x,y)=>c[y]-c[x]);return{v:k[0]||'',accord:k.length<=1,nb:k.length?c[k[0]]:0}};
  const rangs=[];
  for(let i=1;i<=n;i++){
    const C=passes.map(p=>p[i]).filter(Boolean),ok=C.filter(r=>r.c.length===L);
    const cel=Array.from({length:L},(_,j)=>maj(ok.map(r=>r.c[j]).filter(v=>v!=='?')));
    rangs.push({num:i,d:maj(C.map(r=>r.d)).v,e:maj(C.map(r=>r.e)).v,c:cel.map(x=>x.v),doute:cel.map(x=>!x.v||!x.accord||x.nb<2)});
  }
  return{n,L,rangs,lignes:Array.from({length:L},(_,j)=>rangs.map(r=>r.c[j]||'')),doutes:Array.from({length:L},(_,j)=>rangs.map(r=>r.doute[j]))};
}
// Grilles de l'appli qui ressemblent au ticket (mêmes équipes), la meilleure d'abord
const egalNom=(a,b)=>{const x=nrm(a),y=nrm(b);return!!x&&!!y&&(x===y||x.includes(y)||y.includes(x))};
function grillesTicket(t){
  return grids().filter(g=>nOf(g)===t.n).map(g=>{const M=Array.isArray(g.matchs)?g.matchs:[];let s=0;
    t.rangs.forEach((r,i)=>{const m=M[i]||{};if(egalNom(r.d,m.d))s++;if(egalNom(r.e,m.e))s++});return{g,s}})
    .sort((a,b)=>b.s-a.s||String(b.g.cloture||b.g.date).localeCompare(String(a.g.cloture||a.g.date)));
}
// Lecteur de texte (Tesseract.js, logiciel libre), chargé seulement au premier scan ; versions fixées
const OCR=Object.assign({script:'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js',workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js',
  corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',langPath:'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int'},window.__PRONO_OCR||{});
let scan=null;
// Bouton « Scanner un ticket du PMU » (01/01/2027, l'utilisateur : « tu as enlevé le fait de pouvoir scanner un ticket pour ajouter un loto
// fait sans l'appli ») : dans Préparer, Mes jeux et l'onglet Loto Flash ; la grille est reconnue par les noms des équipes.
const scanBtn=(txt,go)=>`<label class="scanbtn${go?' go':''}">${txt||'Scanner un ticket du PMU'}<input type="file" class="scanIn" accept="image/*" hidden></label>`;
// Photo → toile tournée de rot degrés, réduite à 2016 px de large au plus ; v : couleur | gris | grand | nb
function variante(img,rot,v){
  const W0=img.naturalWidth||img.width,H0=img.naturalHeight||img.height,k=Math.min(1,2016/Math.max(W0,H0))*(v==='grand'?1.5:1);
  const w=Math.round(W0*k),h=Math.round(H0*k),c=document.createElement('canvas'),tour=rot%180!==0;c.width=tour?h:w;c.height=tour?w:h;
  const x=c.getContext('2d');x.translate(c.width/2,c.height/2);x.rotate(rot*Math.PI/180);x.drawImage(img,-w/2,-h/2,w,h);
  if(v!=='couleur'){const d=x.getImageData(0,0,c.width,c.height),p=d.data,H=new Uint32Array(256),N=p.length/4;
    for(let i=0;i<p.length;i+=4){const g=Math.round(0.299*p[i]+0.587*p[i+1]+0.114*p[i+2]);p[i]=g;H[g]++}
    let lo=0,hi=255,a=0;while(lo<255&&(a+=H[lo])<N*0.01)lo++;a=0;while(hi>0&&(a+=H[hi])<N*0.01)hi--;if(hi<=lo){lo=0;hi=255}
    for(let i=0;i<p.length;i+=4){let g=Math.max(0,Math.min(255,(p[i]-lo)*255/(hi-lo)));if(v==='nb')g=g>140?255:0;p[i]=p[i+1]=p[i+2]=g}
    x.putImageData(d,0,0)}
  return c;
}
const chargerImage=file=>new Promise((ok,ko)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=()=>{URL.revokeObjectURL(u);ko(new Error('photo illisible'))};i.src=u});
const scanMsg=t=>{if(scan)scan.msg=t;const el=document.getElementById('scMsg');if(el)el.textContent=t;else render()};
async function scanner(file){
  scan={etat:'lecture',msg:'Préparation de la photo…'};render();let w=null;
  try{
    const img=await chargerImage(file);
    scanMsg('Chargement du lecteur (la première fois, quelques Mo)…');
    if(!window.Tesseract)await charger(OCR.script);
    const o={};['workerPath','corePath','langPath'].forEach(k=>{if(OCR[k])o[k]=OCR[k]});
    let etape='';o.logger=m=>{if(m&&m.status==='recognizing text')scanMsg(etape+' '+Math.round((m.progress||0)*100)+' %')};
    w=await Tesseract.createWorker('eng',1,o);await w.setParameters({tessedit_pageseg_mode:'6'});
    const textes=[];let rot=null;
    for(const r of[0,90,270,180]){etape=`Recherche du sens du ticket${r?' ('+r+'°)':''} :`;const t=(await w.recognize(variante(img,r,'gris'))).data.text;
      if(Object.keys(lignesTexte(t)).length>=3){rot=r;textes.push(t);break}}
    if(rot===null)throw new Error('aucune ligne de match trouvée sur la photo');
    const V=['couleur','grand','nb'];for(let i=0;i<V.length;i++){etape=`Lecture ${i+2}/4 :`;textes.push((await w.recognize(variante(img,rot,V[i]))).data.text)}
    await w.terminate();w=null;
    const t=lireTicket(textes);
    if(!t.L||!FKEYS.some(k=>FORM[k].n===t.n))throw new Error(t.n?`${t.n} matchs trouvés : ce n’est pas une formule Loto Foot`:'aucune grille lue');
    const C=grillesTicket(t);
    scan={etat:'verif',n:t.n,rangs:t.rangs,lignes:t.lignes,doutes:t.doutes,cands:C.map(x=>({id:x.g.id,s:x.s})),gid:C.length&&C[0].s>=t.n/2?C[0].g.id:''};render();
  }catch(e){if(w)try{await w.terminate()}catch(x){}scan={etat:'erreur',msg:e&&e.message||String(e)};render()}
}
function viewScan(){
  if(!scan)return'';
  if(scan.etat==='lecture')return`<div class="card scan"><h2>Lecture du ticket…</h2><p class="sub" id="scMsg">${esc(scan.msg)}</p><p class="leg">La photo est lue 4 fois dans le téléphone (rien n’est envoyé ailleurs). Cela peut prendre une minute.</p></div>`;
  if(scan.etat==='erreur')return`<div class="card scan"><p class="alerte"><b>Ticket pas lu</b> : ${esc(scan.msg)}.</p><p class="sub">Reprends la photo bien à plat, avec de la lumière, le tableau des matchs entier. Sinon ajoute les lignes à la main.</p><div class="row"><button data-act="scanno">Fermer</button></div></div>`;
  const g=scan.gid&&S.g[scan.gid]?G(scan.gid):null,F=g?flashOf(g.id):null,prix=F?F.prix:(CFG.PRIX_DEFAUT||1);
  const opts=scan.cands.map(c=>{const x=G(c.id);return`<option value="${esc(c.id)}"${c.id===scan.gid?' selected':''}>${gname(x)} · clôture ${fdate(x.date)} · ${c.s}/${2*scan.n} équipes reconnues</option>`}).join('');
  const VALS=['','1','N','2','1N','12','N2','1N2'];
  const L=scan.lignes.map(c=>calc(c,g||{formule:FKEYS.find(k=>FORM[k].n===scan.n),res:[]},prix));
  const deja=F?scan.lignes.filter(c=>F.lignes.some(l=>l.join('|')===c.join('|'))).length:0,vides=scan.lignes.some(c=>c.some(v=>!v)),nd=scan.doutes.flat().filter(Boolean).length;
  return`<div class="card scan"><h2>Vérifie le ticket</h2>
  <p class="sub">${scan.lignes.length} ligne${scan.lignes.length>1?'s':''} lue${scan.lignes.length>1?'s':''} sur ${scan.n} matchs. Compare avec le ticket : ${nd?`<b>${nd} case${nd>1?'s':''} en orange</b> à vérifier en priorité (lecture pas sûre).`:'toutes les cases ont été lues de la même façon par plusieurs lectures.'} Touche une case pour la corriger.</p>
  <label>Grille<select id="scG"><option value="">— choisir la grille —</option>${opts}</select></label>
  ${scan.cands.length&&!scan.gid?'<p class="warn">Grille pas reconnue : choisis-la dans la liste (ou ajoute-la d’abord dans Préparer → « Grilles FDJ à venir »).</p>':''}
  <div class="scm">${scan.rangs.map(r=>`<span>${r.num}. ${esc(r.d)} – ${esc(r.e)}</span>`).join('')}</div>
  <div class="fx">${scan.lignes.map((c,j)=>`<div class="fl8"><span class="k">${j+1}</span>${c.map((v,i)=>`<select class="scc${scan.doutes[j][i]?' doute':''}" data-scl="${j}" data-sci="${i}" aria-label="Ligne ${j+1}, match ${i+1}">${VALS.map(x=>`<option value="${x}"${x===v?' selected':''}>${x?sig(x):'?'}</option>`).join('')}</select>`).join('')}<span class="sc">${L[j].full?eur(L[j].mise):''}</span>${L[j].full&&!L[j].legal?`<span class="warn">${multTxt(L[j])} : la FDJ refuse cette ligne.</span>`:''}</div>`).join('')}</div>
  <p class="sub" style="margin-top:10px">Mise : <b>${eur(L.reduce((a,x)=>a+x.mise,0))}</b> (${eur(prix)} la combinaison). Elle doit être égale au « montant total » imprimé sur le ticket.</p>
  ${deja?`<p class="warn">${deja} de ces lignes sont déjà dans vos Loto Flash de cette grille (ticket déjà scanné ?).</p>`:''}
  ${g&&!vides&&F&&!F.lignes.length?`<p class="leg" style="margin:10px 0 6px">Ticket déjà joué ? Enregistre-le comme <b>joué</b>, payé par :</p>
  <div class="row" style="margin-top:0">${PAY.filter(([k])=>k).map(([k,l])=>`<button class="go" data-act="scanok" data-v="${k}">${l}</button>`).join('')}</div>`:''}
  <div class="row"><button class="${g&&!vides&&F&&!F.lignes.length?'':'go'}" data-act="scanok"${!g||vides?' disabled':''}>${!g?'Choisis la grille':vides?'Complète les cases « ? »':g&&F&&!F.lignes.length?'Enregistrer sans marquer joué':'Enregistrer dans les Loto Flash'}</button><button data-act="scanno">Annuler</button></div>
  ${g&&F&&F.lignes.length?'<p class="leg">Cette grille a déjà des Loto Flash : les lignes du ticket s’y ajoutent, puis marquez le tout joué dans « À jouer » (avec qui a payé).</p>':''}</div>`;
}
const chance=pr=>pr>0?(pr>=0.5?'1 sur 2':'1 sur '+Math.round(1/pr).toLocaleString('fr-FR')):'';

/* ---------- Onglets (demande de l'utilisateur, 12/12/2026) : Préparer · À jouer · Mes jeux · Bilans · Paramètres ----------
   Anciennes adresses gardées : #bulletin → Préparer, #rapports → Bilans ; #grilles → Préparer (liste) ; #grille = une grille ouverte dans Préparer. */
const route=()=>{const h=location.hash;return h==='#parametres'?'param':h==='#rapports'||h==='#bilans'?'bilans':h==='#grille'?'pgrille':h==='#ajouer'?'ajouer':h==='#jeux'?'jeux':'prep'};
const ONG={prep:'tpr',pgrille:'tpr',ajouer:'taj',jeux:'tje',bilans:'tbi',param:'tp'};
/* ---------- En-tête ---------- */
function renderTop(){
  const el=document.getElementById('me');
  if(local){el.className='me';el.innerHTML='<span>Aperçu, je suis</span>'+ME.map(p=>`<button data-me="${p.k}" aria-pressed="${p.k===moi}" style="--x:${p.c}">${p.n}</button>`).join('')}
  // 12/12/2026 : plus rien en haut dans la vraie appli (pas de changement de nom) ; compte et « Se déconnecter » dans Paramètres
  else{el.className='';el.innerHTML=''}
  const h=ONG[route()];Object.values(ONG).forEach(id=>{const a=document.getElementById(id);if(a)a.setAttribute('aria-current',id===h?'page':'false')});
  const nb=document.getElementById('ajNb');if(nb){const k=ready&&moi?aJouerNb():0;nb.textContent=k||'';nb.hidden=!k}
}
const ro=typeof ResizeObserver==='function'?new ResizeObserver(()=>drawCum()):null;
function render(){
  renderTop();const a=document.activeElement,aid=a&&a.id,val=a&&a.value;
  const pages=()=>{if(!ready)return'<p>Chargement…</p>';const r=route();return r==='bilans'?viewRap():r==='pgrille'?viewBul():r==='ajouer'?viewAJouer():r==='jeux'?viewJeux():viewCat()};
  app.innerHTML=bandeauMaj()+(location.hash==='#parametres'?viewParam():local?(moi?pages():'<p>Chargement…</p>'):phase==='login'?viewLogin():phase==='refus'?viewRefus():phase==='erreur'?viewErreur():phase==='gate'?viewGate():phase==='ok'?pages():'<p>Chargement…</p>');
  if(aid&&a.tagName==='INPUT'&&a.type!=='file'){const n=document.getElementById(aid);if(n&&n!==a){n.value=val;n.focus()}}
  if(ro){ro.disconnect();const c=document.getElementById('cumfig');if(c)ro.observe(c)}
  drawCum();
}

/* ---------- Connexion ---------- */
function viewLogin(){
  return`<div class="card gate"><h2>Connecte-toi pour jouer</h2><p class="sub">Avec ton compte Google. L’appli est réservée à Tani et Julien.</p>
  <div class="row"><button class="go" data-act="login">Se connecter avec Google</button></div></div>`;
}
function viewRefus(){
  return`<div class="card gate"><h2>Compte non autorisé</h2><p class="sub">Le compte ${esc(usr&&usr.email)} n’a pas accès à cette appli. Elle est réservée aux comptes Google de Tani et Julien.</p>
  <div class="row"><button data-act="logout">Changer de compte</button></div></div>`;
}
function viewErreur(){
  return`<div class="card gate"><h2>Connexion impossible</h2><p class="sub">La base ne répond pas. Vérifie ta connexion internet, puis réessaie.</p>
  <div class="row"><button class="go" data-act="retry">Réessayer</button><button data-act="logout">Se déconnecter</button></div></div>`;
}
function viewGate(){
  return`<div class="card gate"><h2>Qui es-tu ?</h2><p class="sub">Ce choix est lié à ton compte Google (${esc(usr&&usr.email)}). Ta grille perso reste invisible pour l’autre tant que vous n’avez pas validé tous les deux.</p>
  <div class="sw" style="margin-top:16px">${ME.map(p=>{const j=S.j[p.k],pris=!!(j&&j.uid&&j.uid!==usr.uid);return`<button data-claim="${p.k}" ${pris||claiming?'disabled':''} style="color:${p.c}">${p.n}${pris?' (déjà pris)':''}</button>`}).join('')}</div><div class="row"><button data-act="logout">Se déconnecter</button></div></div>`;
}
const loginErr=e=>{const c=e&&e.code||'';
  if(c==='auth/unauthorized-domain')return'Ce site n’est pas autorisé dans Firebase : Authentication → Paramètres → Domaines autorisés → ajouter outilsmalins.github.io.';
  if(c==='auth/network-request-failed')return'Pas de réseau : réessaie.';
  return'Connexion impossible ('+c+').'};
async function login(){
  const pr=new firebase.auth.GoogleAuthProvider();pr.setCustomParameters({prompt:'select_account'});
  try{await auth.signInWithPopup(pr)}
  catch(e){const c=e&&e.code;
    if(c==='auth/popup-blocked'||c==='auth/operation-not-supported-in-this-environment'){try{await auth.signInWithRedirect(pr)}catch(e2){flash(loginErr(e2))}}
    else if(c!=='auth/popup-closed-by-user'&&c!=='auth/cancelled-popup-request')flash(loginErr(e))}
}
// 12/12/2026 : le nom est lié à l'adresse Google (règles Firestore) ; plus de choix ni de « Changer ».
// L'appli lit qui/TANI et qui/JULIEN : les règles ne laissent lire que le sien.
async function quiSuisJe(){
  for(const p of ME){try{await fsdb.doc('qui/'+p.k).get({source:'server'});return p.k}catch(e){if(!e||e.code!=='permission-denied')return null}}
  return null}
async function identifier(){
  phase='load';render();
  const k=await quiSuisJe();
  if(k){try{const jd=await fsdb.doc('joueurs/'+k).get();if(!(jd.exists&&jd.data().uid===usr.uid))await fsdb.doc('joueurs/'+k).set({uid:usr.uid});
      const ud=await fsdb.doc('users/'+usr.uid).get();if(!(ud.exists&&ud.data().nom===k))await fsdb.doc('users/'+usr.uid).set({nom:k})}catch(e){}
    entrer(k);return}
  // Anciennes règles (pas encore recollées dans la console) ou pas de réseau : comme avant
  try{
    const d=await fsdb.doc('users/'+usr.uid).get(),nom=d.exists?d.data().nom:null;
    if(nom&&ME.some(p=>p.k===nom)){const jd=await fsdb.doc('joueurs/'+nom).get();if(jd.exists&&jd.data().uid===usr.uid){entrer(nom);return}}
    phase='gate';if(jSub)jSub();jSub=db.listenCol('joueurs',o=>{S.j=o;render()},()=>{});render();
  }catch(e){phase=e&&e.code==='permission-denied'?'refus':'erreur';render()}
}
function entrer(nom){moi=nom;phase='ok';startData();render()}
async function claim(k){
  if(!usr||claiming)return;claiming=true;render();
  try{const j=S.j[k];if(!(j&&j.uid===usr.uid))await fsdb.doc('joueurs/'+k).set({uid:usr.uid});await fsdb.doc('users/'+usr.uid).set({nom:k});claiming=false;entrer(k)}
  catch(e){claiming=false;flash(e&&e.code==='permission-denied'?pname(k)+' est déjà pris par un autre compte.':'Impossible d’enregistrer ton choix, réessaie.');render()}
}

/* ---------- Bulletin ---------- */
// Préparer : grilles choisies pas encore clôturées, et celles clôturées depuis moins de 14 jours où rien n'est joué (ticket PMU à ajouter)
const enPrep=g=>!passee(g)||(!compteGrille(g).joue&&Date.now()-Date.parse(g.cloture||g.date+'T23:59:59')<GARDE_JOURS*864e5);
// Mes jeux : grilles où quelque chose est joué (grille commune payée, ou flash joués)
const enJeux=g=>compteGrille(g).joue;
const choisirSel=(gs,cle,defaut)=>{if(sel&&gs.some(g=>g.id===sel))return;const m=ld(cle);sel=gs.some(g=>g.id===m)?m:(defaut||gs[gs.length-1]||{}).id||null};
// Préparer (12/12/2026) : la liste des grilles (viewCat), chacune avec son bouton « Préparer » ; une grille ouverte = #grille
function viewBul(){
  const gs=mesGrilles().filter(enPrep);choisirSel(gs,'selP',gs.find(g=>!passee(g)));
  const retour=`<div class="row prept"><a href="#preparer" class="btn">← Toutes les grilles</a></div>`;
  const vide=`<div class="card"><h2>Aucune grille ouverte</h2><p class="sub">Choisis une grille dans la liste de « Préparer ».</p></div>`;
  // 02/01/2027 : onglet « Infos » retiré (« ça sert à rien, c'est dans le Bilan ») ; seule la suppression reste, en bas de l'écran.
  const del=!creating&&sel&&S.g[sel]?`<div class="card del" style="margin-top:12px"><div class="row" style="margin-top:0">${confirmDel?`<span>Supprimer cette grille, vos pronos et vos flash ?</span><button class="danger" data-act="delok">Oui, supprimer</button><button data-act="delno">Non</button>`:'<button class="danger" data-act="del">Supprimer la grille</button>'}</div></div>`:'';
  return bandeauApercu()+retour+viewScan()+(creating?viewForm():sel&&S.g[sel]?viewGrid({id:sel,...S.g[sel]}):vide)+del;
}

/* ---------- Mes jeux : ce qui est joué, résultats et gains ---------- */
function viewJeux(){
  const gs=mesGrilles().filter(enJeux);choisirSel(gs,'selJ',null);
  const tk=`<div class="row" style="margin:0 0 12px">${scanBtn('Ajouter un ticket joué sans l’appli (scanner)')}</div>`;
  if(!gs.length)return bandeauApercu()+viewScan()+`<div class="card"><h2>Mes jeux</h2><p class="empty">Rien de joué pour l’instant. Prépare une grille, puis dis dans « À jouer » ce que tu as joué au PMU : elle arrive ici, avec ses résultats et ses gains.</p>${tk}</div>`;
  const rail=`<div class="rail">${gs.slice().reverse().map(g=>{const n=nOf(g),r=resOf(g).filter(Boolean).length,x=compteGrille(g);
    const st=r===n?(x.gain-x.mise>=0?'+':'−')+eur(Math.abs(x.gain-x.mise)):r?r+'/'+n+' résultats':passee(g)?'en attente des résultats':'pas encore clôturée';
    return`<button class="gc f-${fk(g)}" data-sel="${esc(g.id)}" aria-current="${g.id===sel}"><b>LF${fk(g).slice(2)} ${g.numero?'n°'+esc(g.numero):'pré-liste'}</b><small>${fdate(g.date)} · ${st}</small></button>`}).join('')}</div>`;
  return bandeauApercu()+viewScan()+tk+rail+viewJeu({id:sel,...S.g[sel]});
}
/* Mes jeux (01/01/2027, l'utilisateur : « dans Mes jeux, je veux toutes les grilles qu'on va payer à la FDJ : flash, grilles
   jouées ensemble, grilles de chacun de son côté, pour nous deux ») : seulement ce qui est marqué joué, avec les résultats, les
   bons et les gains. Plus les pronos perso (ils restent dans Préparer et comptent dans le Bilan « qui a été le meilleur »). */
function viewJeu(g){const n=nOf(g),f=fOf(g),r=resOf(g),M=Array.isArray(g.matchs)?g.matchs:[],x=compteGrille(g),fini=r.filter(Boolean).length===n;
  const piedDe=s=>`${s.known?`<i>${s.hits}/${s.known} bons</i>`:''}<i>${eur(s.mise)}</i>${s.done?`<i><b>${s.gain?'gagne '+eur(s.gain):'0 €'}</b></i>`:''}`;
  const tete=`<div class="card tete"><div class="gh"><div><h2>${gname(g)}</h2><p class="sub">${g.exemple?'<b class="fictif">Exemple fictif</b> · ':''}Clôture ${fdate(g.date)}${g.heure?' à '+esc(g.heure):''} · ${fini?'résultats complets':r.filter(Boolean).length+'/'+n+' résultats'}</p></div></div></div>`;
  const blocs=[];
  if(played(g)){const T=ensTout(g),pay=g.payeur==='PARTAGE'?'moitié chacun':pname(g.payeur);
    blocs.push(`<div class="card" style="margin-top:12px"><h2>Grilles jouées ensemble</h2><p class="sub">${T.length} grille${T.length>1?'s':''} · ${eur(miseEns(g))} · payé par ${esc(pay)} <button class="lien" data-aj="cann" data-g="${esc(g.id)}">Annuler « joué »</button></p>${tableJeu(g,T.map(t=>t.s.c),{noms:T.map(t=>t.k==='C'?'Grille commune':'Grille '+t.k.slice(1)),pied:T.map(t=>piedDe(t.s))})}</div>`)}
  {const fs=fstats(g),A=fs.F.commun?null:fs.F.ancien.filter(a=>joueEtat(a.etat));
    const lig=A?[].concat(...A.map(a=>a.lignes)):fs.joue?fs.F.lignes:[];
    if(lig.length){const L=lig.map(c=>calc(c,g,fs.F.prix)),m=A?compteGrille(g).fl.mise:fs.mise;
      blocs.push(`<div class="card" style="margin-top:12px"><h2>Loto Flash</h2><p class="sub">${lig.length} ligne${lig.length>1?'s':''} · ${eur(m)} · payé par ${esc(A?(A.length>1?'chacun ses lignes':pname(A[0].k)):payeurNom(fs.F.payeur))}${A?'':` <button class="lien" data-aj="fann" data-g="${esc(g.id)}">Annuler « joué »</button>`}</p>${tableJeu(g,lig,{noms:lig.map((_,i)=>'Flash '+(i+1)),pied:L.map(piedDe)})}</div>`)}}
  const resultats=`<div class="card" style="margin-top:12px"><h2>Résultats</h2><p class="sub">Remplis tout seuls par le robot le lendemain matin. Tu peux aussi les mettre à la main (A = match annulé ou reporté, compté bon pour tout le monde).</p>
    <div class="rsl">${Array.from({length:n},(_,i)=>{const m=M[i]||{};return`<div class="rsr"><span class="tj-n">${i+1}</span><span class="tj-m"><span>${esc(m.d)}</span><span>${esc(m.e)}</span></span><span class="bx">${RES.map(s=>`<button class="b res${s==='A'?' ann':''}${r[i]===s?' on':''}" data-res="${i}" data-s="${s}" aria-pressed="${r[i]===s}" aria-label="Résultat match ${i+1} : ${s==='A'?'annulé ou reporté':s}">${s}</button>`).join('')}</span></div>`}).join('')}</div>
    <details class="ppd" data-rapo${rapOuvert?' open':''}><summary>Rapports FDJ (remplis par le robot)</summary><div class="fl">${f.rangs.map(k=>`<label>Rapport ${k} bons (€)<input id="rap${k}" data-rap="${k}" inputmode="decimal" value="${esc(rapOf(g,k))}" placeholder="officiel FDJ"></label>`).join('')}</div></details></div>`;
  const total=`<div class="card" style="margin-top:12px"><h2>Bilan de ce Loto</h2><div class="st"><div><span>Misé</span><b>${eur(x.mise)}</b></div><div><span>Gagné</span><b>${fini?eur(x.gain):'—'}</b></div><div><span>Bilan</span><b class="${x.gain-x.mise>=0?'pos':'neg'}">${fini?sgn(x.gain-x.mise):'—'}</b></div></div>
    <p class="leg">Tani a payé ${eur(x.paye.TANI)} · Julien a payé ${eur(x.paye.JULIEN)}. Gains en commun.${fini?'':' Gains calculés quand tous les résultats sont là.'}</p>
    <p class="leg" style="margin:10px 0 4px">Compter ce Loto dans les Bilans ?${g.horsRapports?' <b>Pas compté</b> (essai).':''}</p><div class="sw" style="margin:0"><button data-hr="0" data-g="${esc(g.id)}" aria-pressed="${!g.horsRapports}">Oui</button><button data-hr="1" data-g="${esc(g.id)}" aria-pressed="${!!g.horsRapports}">Non (essai)</button></div></div>`;
  return tete+(blocs.length?blocs.join(''):'<div class="card" style="margin-top:12px"><p class="empty">Rien de joué sur ce Loto.</p></div>')+total+resultats}
// Rappels : grilles choisies qui ferment dans les 48 h (rien n'est bloqué après la clôture), limite de la saison
function rappels(gs){
  const now=Date.now(),L=gs.filter(g=>!passee(g)&&!versJeux(g)).map(g=>({g,fin:g.cloture?Date.parse(g.cloture):Date.parse(g.date+'T23:59:59')})).filter(x=>x.fin-now<=48*3600e3);
  const dans=ms=>{const h=Math.floor(ms/3600e3),m=Math.floor(ms%3600e3/60e3);return h>=1?`${h} h${m?' '+String(m).padStart(2,'0'):''}`:`${Math.max(m,1)} min`};
  const items=L.map(({g,fin})=>{const o=other(moi),manque=[];
    if(!validated(g.id,moi))manque.push('tes pronos ne sont pas validés');if(!validated(g.id,o))manque.push(pname(o)+' n’a pas validé ses pronos');
    if(etatCommune(g)==='ajouer')manque.push('grilles jouées ensemble pas marquées jouées (onglet À jouer)');
    if(flashOf(g.id).lignes.length&&!flashJoue(g.id))manque.push('Loto Flash pas marqués joués (onglet À jouer)');
    return`<li><button class="lien" data-sel="${esc(g.id)}">${gname(g)}</button> : clôture dans <b>${dans(fin-now)}</b>${g.cloture?` (${fjour(g.cloture)} à ${fheure(g.cloture)})`:''}${manque.length?' · '+manque.join(', '):' · tout est prêt'}</li>`}).join('');
  const lim=limiteSaison(),k=saisonDe(today()),b=lim?bilanSaison(k):null;
  const limTxt=lim&&b.mise>=lim*0.8?`<p class="${b.mise>lim?'alerte':'pre'}" style="margin:0 0 12px"><b>Limite de la saison ${saisonNom(k)}</b> : ${eur(b.mise)} misés sur ${eur(lim)}${b.mise>lim?` — <b>dépassée de ${eur(b.mise-lim)}</b>`:` — il reste ${eur(lim-b.mise)}`}.</p>`:'';
  return(items?`<div class="card rappel"><h3>À ne pas oublier</h3><ul>${items}</ul><p class="leg" style="margin:6px 0 0">Rappel seulement : après la clôture, vous pouvez toujours ajouter vos lignes (à la main ou en scannant le ticket).</p></div>`:'')+limTxt;
}
// Brouillon du formulaire : gardé quand on change de formule (la page est redessinée)
function lireForm(){const q=id=>document.getElementById(id);if(!draft||!q('fd'))return;const n=FORM[draft.f].n;
  draft.num=q('fn').value;draft.date=q('fd').value;draft.heure=q('fh').value;
  for(let i=0;i<n;i++)draft.m[i]={d:q('fa'+i).value,e:q('fb'+i).value}}
function viewForm(){
  const clubs=(CFG.CLUBS_LIGUE2||[]).map(c=>`<option value="${esc(c.nom)}">`).join(''),f=FORM[draft.f],m=i=>draft.m[i]||{};
  return`<div class="card"><div class="gh"><div><h2>Nouvelle grille à la main</h2><p class="sub">Pour une grille pas encore dans « Grilles FDJ à venir ». Les ${f.n} matchs dans l’ordre du bulletin officiel.</p></div></div>
  <div class="fl"><label>Formule<select id="ff">${FKEYS.map(k=>`<option value="${k}"${k===draft.f?' selected':''}>${esc(FORM[k].nom)}</option>`).join('')}</select></label><label>Numéro (vide si pré-liste)<input id="fn" inputmode="numeric" placeholder="ex. 172" value="${esc(draft.num)}"></label><label>Jour de clôture<input id="fd" type="date" value="${esc(draft.date)}"></label><label>Heure de clôture<input id="fh" placeholder="19h55" value="${esc(draft.heure)}"></label></div>
  <datalist id="clubs">${clubs}</datalist>
  <div style="margin-top:16px">${Array.from({length:f.n},(_,i)=>`<div class="mrf"><span class="cd" style="font-size:20px;color:var(--mut)">${i+1}</span><input id="fa${i}" list="clubs" placeholder="Domicile" aria-label="Match ${i+1}, domicile" value="${esc(m(i).d)}"><input id="fb${i}" list="clubs" placeholder="Extérieur" aria-label="Match ${i+1}, extérieur" value="${esc(m(i).e)}"></div>`).join('')}</div>
  <div class="row"><button class="add" data-act="create">Créer la grille</button><button data-act="cancel">Annuler</button><span id="ferr" class="danger"></span></div></div>`;
}
function seg(g,p,i,r){
  const c=picks(g.id,p.k),rv=revealed(g.id); // onglet Pronos = toujours les cases (02/01/2027)
  if(!c||(p.k==='COMMUNE'&&!rv&&!c[i]))return`<div class="seg" style="--x:${p.c}"><span class="sl">${p.n}</span><span class="hid">${LOCK}${p.k==='COMMUNE'?'':' cachée'}</span></div>`;
  const ed=(p.k===moi&&!validated(g.id,moi))||(p.k==='COMMUNE'&&rv),mine=p.k===moi;
  return`<div class="seg${mine?' mine':''}" style="--x:${p.c}"><span class="sl">${p.n}</span><span class="bx">${SG.map(s=>{const on=c[i].includes(s);const cl='b'+(on?' on':'')+(on&&r?(r==='A'||s===r?' hit':' miss'):'')+(ed?'':' ro');
    return ed?`<button class="${cl}" data-pick="${i}" data-k="${p.k}" data-s="${s}" aria-pressed="${on}" aria-label="${p.n}, match ${i+1} : ${s}">${s}</button>`:`<span class="${cl}">${s}</span>`}).join('')}</span></div>`;
}
// 02/01/2027 : « dans Pronos et %, pouvoir ramener en commun nos pronos et jouer le commun » : la grille commune = les signes de Tani
// et ceux de Julien réunis, match par match (d'accord = un signe, pas d'accord = un double ou un triple). Ensuite : « À jouer ».
const unionPronos=g=>{const t=picks(g.id,'TANI')||[],j=picks(g.id,'JULIEN')||[];return Array.from({length:nOf(g)},(_,i)=>SG.filter(s=>(t[i]||'').includes(s)||(j[i]||'').includes(s)).join(''))};
function viewUnion(g){
  if(!revealed(g.id))return`<div class="card" style="margin-top:12px"><h2>Vos pronos en commun</h2><p class="sub" style="margin:0">Quand vous aurez validé tous les deux, vous pourrez réunir vos deux grilles dans la grille commune (ici), ou la faire avec vos pourcentages en commun (<button class="lien" data-vue="pct">onglet Pourcent.</button>).</p></div>`;
  const u=unionPronos(g),x=calc(u,g,prixOf(g)),cm=picks(g.id,'COMMUNE')||[],deja=cm.some(Boolean),meme=u.join('|')===cm.join('|'),acc=u.filter(v=>v.length===1).length;
  return`<div class="card" style="margin-top:12px"><h2>Vos pronos en commun</h2>
  <p class="sub">Réunir vos deux grilles : là où vous êtes d’accord (${acc} match${acc>1?'s':''} sur ${nOf(g)}), un signe ; ailleurs, les signes des deux (double ou triple). ${multTxt(x)} · <b>${x.full?eur(x.mise):'incomplète'}</b>.</p>
  ${x.full&&!x.legal?`<p class="warn">${multTxt(x)} : la FDJ refuse cette grille. Faites la grille commune à la main (colonne verte ci-dessus), ou avec vos pourcentages en commun en choisissant le nombre de doubles et de triples (<button class="lien" data-vue="pct">onglet Pourcent.</button>).</p>`:''}
  ${meme?'<p class="ok2" style="margin:0 0 8px">✓ La grille commune est déjà la réunion de vos deux grilles.</p>':deja?'<p class="pre" style="margin:0 0 8px">Cela remplace la grille commune actuelle.</p>':''}
  <div class="row"><button class="go" data-act="comunion"${!x.full||!x.legal||meme?' disabled':''}>Réunir nos pronos dans la grille commune${x.full?' ('+eur(x.mise)+')':''}</button></div>
  <p class="leg">Vous pouvez ensuite la modifier case par case (colonne verte), ou la faire selon vos pourcentages en commun (<button class="lien" data-vue="pct">onglet Pourcent.</button>). Une fois remplie, elle est dans « À jouer ».</p></div>`}
function valBar(g,tab){
  const o=other(moi),me=stats(g,moi),n=nOf(g),vm=validated(g.id,moi),vo=validated(g.id,o),rv=revealed(g.id);
  if(rv)return`<div class="val">${ecartPct(g).length?`<p class="warn"><b>Ta grille validée ne suit pas tes pourcentages sur ${ecartPct(g).length} match${ecartPct(g).length>1?'s':''}</b> (${ecartPct(g).slice(0,4).map(x=>`match ${x.i+1} : ${x.c} au lieu de ${x.v}`).join(' ; ')}). « Modifier mes pronos » puis « Valider mes pronos » la refait d’après tes pourcentages.</p>`:''}<p><b>✓ Vos deux pronos sont validés et verrouillés, et dévoilés.</b> Faites la grille commune (onglet Pronos, colonne verte) ou générez vos grilles en commun (onglet « Pourcent. »). Besoin de changer quelque chose ? « Modifier mes pronos » les déverrouille : les deux grilles perso redeviennent secrètes jusqu’à ce que tu revalides (la grille commune et les grilles déjà faites ne bougent pas).</p><button data-act="unvalid">Modifier mes pronos</button></div>`;
  const ec=ecartPct(g),ecTxt=ec.length?`<p class="warn"><b>Ta grille validée ne suit pas tes pourcentages sur ${ec.length} match${ec.length>1?'s':''}</b> : ${ec.slice(0,4).map(x=>`match ${x.i+1} (${esc(x.m.d)} – ${esc(x.m.e)}) : ${x.c} au lieu de ${x.v}`).join(' ; ')}${ec.length>4?'…':''}. Touche « Modifier mes pronos » puis « Valider mes pronos » : elle sera refaite d’après tes pourcentages.</p>`:'';
  if(vm)return`<div class="val">${ecTxt}<p><b>✓ Tes pronos sont validés et verrouillés</b>, ${methodeDe(g,moi)==='pct'?'avec tes pourcentages':'avec tes cases'}. ${vo?'':`${pname(o)} n’a pas encore validé les siens : tout se dévoile quand il le fera.`}</p><button data-act="unvalid">Modifier mes pronos</button></div>`;
  const pc=tab==='pct',c=pronoAValider(g,pc?'pct':'cases'),manque=c.filter(v=>!v).length,bad=!pc&&me.full&&!me.legal;
  const autre=pc?(picks(g.id,moi)||[]).some(Boolean):ppSaisis(ppDe(g.id,moi));
  return`<div class="val"><p>${vo?`<b>${pname(o)} a validé ses pronos.</b> `:''}${pc?`Ici, tes pronos se font <b>avec les pourcentages</b> : ta grille sera le signe qui a le plus de % sur chaque match (deux signes à égalité = un double).`:`Ici, tes pronos se font <b>en cochant les cases</b> de ta colonne.`} Puis valide : tout sera verrouillé et ${pname(o)} ne verra ta grille qu’une fois la sienne validée.${autre?` <span class="pre" style="display:inline">${pc?'Tes cases de l’onglet Pronos ne compteront pas si tu valides ici.':'Tes pourcentages de l’onglet « Pourcent. » ne compteront pas si tu valides ici.'} C’est l’onglet où tu valides qui compte.</span>`:''}${bad?` <span class="warn">Attention : ${multTxt(me)}, la FDJ refuse cette grille.</span>`:''}</p><button class="go" data-act="valid" data-m="${pc?'pct':'cases'}" ${manque?'disabled':''}>${manque?`Encore ${manque} match${manque>1?'s':''} à remplir${pc?' (pourcentages)':''}`:pc?'Valider mes pronos (pourcentages)':'Valider mes pronos (cases)'}</button></div>`;
}
const IC={
  pronos:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  flash:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  mise:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.6-1-1.7-1.5-3-1.5-1.9 0-3 1-3 2.2 0 2.8 6 1.6 6 4.4 0 1.3-1.2 2.4-3 2.4-1.4 0-2.6-.6-3.2-1.6M12 6v2M12 16.8V18"/></svg>'};
// Onglets d'une grille (demande de l'utilisateur, 06/12/2026 : « du design avec des onglets »)
IC.pct='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></svg>';
// Onglet « Pourcentages » séparé de Loto Flash (demande de l'utilisateur, 16/12/2026 : « c'est vraiment autre chose ») ; seulement dans Préparer
const VUES=[['pronos','Pronos',IC.pronos],['pct','Pourcentages',IC.pct],['flash','Loto Flash',IC.flash],['mise','Mise et résultats',IC.mise]];
const NOMS_VUES={prep:{pronos:'Pronos',pct:'Pourcent.',flash:'Loto Flash'},jeux:{pronos:'Résultats',flash:'Loto Flash',mise:'Gains'}};
const vuesDe=r=>VUES.filter(([k])=>NOMS_VUES[r==='jeux'?'jeux':'prep'][k]);
function viewGrid(g){
  const f=fOf(g),n=f.n,r=resOf(g),M=Array.isArray(g.matchs)?g.matchs:[],ST={};P.forEach(p=>ST[p.k]=stats(g,p.k));const rv=revealed(g.id);
  const tp=picks(g.id,'TANI'),jp=picks(g.id,'JULIEN');let agree=0;const nA=r.filter(x=>x==='A').length;
  const rows=Array.from({length:n},(_,i)=>{const m=M[i]||{},ag=!!(tp&&jp&&tp[i]&&tp[i]===jp[i]);if(ag)agree++;
    const info=[m.debut?fjour(m.debut)+' '+fheure(m.debut):'',ag?'Tani et Julien d’accord':''].filter(Boolean).join(' · ');
    return`<div class="mr${ag?' agree':''}"><div class="tm"><span class="n">${i+1}</span><div><b>${esc(m.d)} – ${esc(m.e)}</b>${info?`<small>${info}</small>`:''}</div></div>${P.map(p=>seg(g,p,i,r[i])).join('')}
    <div class="seg" style="--x:var(--ink)"><span class="sl">Résultat</span><span class="bx">${RES.map(s=>`<button class="b res${s==='A'?' ann':''}${r[i]===s?' on':''}" data-res="${i}" data-s="${s}" aria-pressed="${r[i]===s}" aria-label="Résultat match ${i+1} : ${s==='A'?'annulé ou reporté':s}"${s==='A'?' title="Match annulé ou reporté"':''}>${s}</button>`).join('')}</span></div></div>`}).join('');
  const ft=`<div class="ft"><span>Combinaisons et mise</span>${P.map(p=>{const x=ST[p.k];return`<span><strong>${x.hidden?'cachée':x.any?x.comb+' comb.':'–'}</strong>${!x.hidden&&x.any?(x.full?eur(x.mise):'incomplète'):''}${!x.hidden&&x.full&&!x.legal?'<span class="warn">refusée par la FDJ</span>':''}${p.k==='COMMUNE'&&rv?`<span class="cp"><button data-copy="TANI">Reprendre Tani</button><button data-copy="JULIEN">Reprendre Julien</button></span>`:''}</span>`}).join('')}<span><strong>${r.filter(Boolean).length}/${n}</strong>résultats</span></div>
  <p class="leg">Résultat « A » : match annulé ou reporté, compté bon pour tout le monde (règlement FDJ, art. 6.1).${nA>=f.annuleSi?` <span class="warn">${f.annuleSi} matchs annulés ou plus : d’après le règlement (art. 6.3), l’événement est annulé.</span>`:''}</p>`;
  const chip=p=>{const v=p.k==='COMMUNE'?(ST.COMMUNE.full?'prête':rv?'à faire':'après validation'):validated(g.id,p.k)?'pronos validés':p.k===moi?(ST[p.k].any||ppSaisis(ppDe(g.id,moi))?'en cours':'à faire'):'pas validée';return`<span class="chip ${/validée|prête/.test(v)?'ok':'no'}" style="--x:${p.c}"><i></i>${p.n} ${v}</span>`};
  const cards=P.map(p=>{const x=ST[p.k],isC=p.k==='COMMUNE';return`<div class="pk" style="--x:${p.c}"><h3>${isC?'Grille commune':'Grille de '+p.n}</h3>${x.hidden?'<p>Cachée jusqu’à la validation des deux.</p>':!x.any?'<p>Pas encore de pronos.</p>':`
    <div class="big">${x.hits}<small>/${x.known||n}</small></div><p>${x.known<n?`bons sur ${x.known} résultat${x.known>1?'s':''} connu${x.known>1?'s':''}`:'bons résultats'}</p>
    <p>${multTxt(x)} · ${x.full?eur(x.mise):'incomplète'}</p>
    ${x.done?`<p>Lignes ${f.rangs.map(k=>`${k} bons : <b>${x.rg[k]}</b>`).join(' · ')}</p><p>${isC?'Gains':'Aurait rapporté'} : <b>${eur(x.gain)}</b></p>${isC?(played(g)?`<p>Bilan : <b class="${x.gain-x.mise>=0?'pos':'neg'}">${sgn(x.gain-x.mise)}</b></p>`:'<p>Grille marquée non jouée.</p>'):''}`:`<p>Rapports calculés une fois les ${n} résultats saisis.</p>`}`}</div>`}).join('');
  const nf=flashOf(g.id).lignes.length,VV=vuesDe(route()),V=VV.some(([k])=>k===vue)?vue:'pronos';
  const NV=NOMS_VUES[route()==='jeux'?'jeux':'prep'],ong=`<div class="ong" role="tablist" aria-label="Parties de la grille" style="--nv:${VV.length}">${VV.map(([k,l,ic])=>`<button role="tab" data-vue="${k}" aria-selected="${V===k}">${ic}<span>${NV[k]||l}</span>${k==='flash'&&nf?`<i class="nb">${nf}</i>`:''}</button>`).join('')}</div>`;
  const tete=`<div class="card tete">${g.alerte?`<p class="alerte"><b>Alerte</b> : ${esc(g.alerte)}</p>`:''}${g.numero?'':'<p class="pre"><b>Pré-liste</b> : la FDJ peut encore changer les matchs. Ajoute le numéro officiel dès qu’il sort.</p>'}${g.source==='fdj'?'<p class="leg" style="margin:0 0 8px">Grille récupérée automatiquement sur le site de la FDJ.</p>':''}
  <div class="gh"><div><h2>${gname(g)}</h2><p class="sub">${g.exemple?'<b>Exemple fictif</b> · ':''}Clôture ${fdate(g.date)}${g.heure?' à '+esc(g.heure):''}${nbL2(g)?` · ${nbL2(g)}/${n} matchs de Ligue 2`:''}${tp&&jp?` · d’accord sur ${agree}/${n} matchs`:''}</p></div><div class="chips">${P.map(chip).join('')}</div></div>${ong}</div>`;
  if(V==='flash')return tete+viewFlash(g);
  if(V==='pct')return tete+viewPct(g);
  return tete+`<div class="card" style="margin-top:12px"><div class="hd"><span>Match</span>${P.map(p=>`<span style="--x:${p.c}"><i></i>${p.k===moi?p.n+' (toi)':p.n}</span>`).join('')}<span>Résultat</span></div>
  ${rows}${ft}${valBar(g,'cases')}</div>${route()==='jeux'?'':viewUnion(g)}${viewEns(g)}`;
}

function viewEns(g){const E=ensStats(g);if(!E.length)return route()!=='jeux'&&histoEns(g).length?`<div class="card" style="margin-top:12px"><h2>Grilles jouées ensemble</h2><p class="sub">Aucune grille ajoutée pour l’instant.</p>${ctrlEns(g)}</div>`:'';const n=nOf(g),f=fOf(g),ed=route()!=='jeux',I=ensOf(g),c=stats(g,'COMMUNE');
  const gain=E.reduce((a,s)=>a+(s.done?s.gain:0),0),fini=E.every(s=>s.done);
  const pied=E.map((s,i)=>`${s.known?`<i>${s.hits}/${s.known} bons</i>`:''}<i>${eur(s.mise)}</i>${ed?`<button class="x" data-ensdel="${i}" aria-label="Supprimer la grille G${i+1}">Supprimer</button>`:''}`);
  return`<div class="card" style="margin-top:12px"><h2>Grilles jouées ensemble</h2><p class="sub">${c.full?'La grille commune (ci-dessus) et ':''}${E.length} grille${E.length>1?'s':''} ajoutée${E.length>1?'s':''} depuis l’onglet Pourcentages · <b>${eur(miseEns(g))}</b> en tout · ${played(g)?'✓ jouées':'pas encore marquées jouées (onglet À jouer)'}</p>
  ${ed?ctrlEns(g):''}${tableJeu(g,E.map(s=>s.c),{pied})}${I.some(x=>x.pr)?`<p class="leg">Chance estimée d’avoir tout bon, grille par grille : ${I.map((x,i)=>x.pr?`G${i+1} : ${chance(x.pr)}`:'').filter(Boolean).join(' · ')}.</p>`:''}${fini?`<p>Gains de ces ${E.length} grille${E.length>1?'s':''} : <b>${eur(gain)}</b></p>`:''}
</div>`}
/* ---------- À jouer (12/12/2026) : ce qu'il faut recopier au PMU, et dire si on l'a joué ou non ----------
   Grille commune : jouée = payeur choisi (Tani, Julien, moitié chacun) ; « On ne la joue pas » = nonJouee.
   Loto Flash (à deux depuis le 01/01/2027) : joués + payés par Tani, Julien ou moitié chacun, ou « On ne les joue pas ». */
const ajGrilles=()=>mesGrilles().filter(g=>!passee(g)||Date.now()-Date.parse(g.cloture||g.date+'T23:59:59')<GARDE_JOURS*864e5);
const etatCommune=g=>played(g)?'jouee':g.nonJouee?'nonjouee':comPrete(g)||ensOf(g).length?'ajouer':'pasprete';
const flashEtat=g=>{const F=flashOf(g.id);return!F.lignes.length?'':F.etat};
// 02/01/2027 : « une fois marqués joués, ils doivent aller dans Mes jeux et partir de À jouer » : une grille quitte À jouer dès que
// quelque chose y est joué et qu'il ne reste rien à marquer (grilles jouées ensemble et Loto Flash). « Annuler » se fait alors dans Mes jeux.
const resteAJouer=g=>etatCommune(g)==='ajouer'||flashEtat(g)==='brouillon';
const versJeux=g=>compteGrille(g).joue&&!resteAJouer(g);
function aJouerNb(){return ajGrilles().reduce((a,g)=>a+(etatCommune(g)==='ajouer'?1:0)+(flashEtat(g)==='brouillon'?1:0),0)}
/* Grilles affichées « comme sur Pronosoft » (demande de l'utilisateur, 30/12/2026) : une ligne par match avec son numéro et les
   deux équipes, puis ce qui est choisi. Une seule grille : les cases 1, N, 2 (cochées en couleur). Plusieurs grilles : une colonne
   par grille (le ou les signes joués), comme sur un bulletin. Avec les résultats : vert = bon, rouge = raté. Mise en page à nous. */
function tableJeu(g,L,o){o=o||{};const M=Array.isArray(g.matchs)?g.matchs:[],r=resOf(g),n=nOf(g),col=o.col||'var(--co)',noms=o.noms||L.map((_,j)=>'Grille '+(j+1));
  // 31/12/2026, l'utilisateur : « comme sur Pronosoft pour les grilles finales : chaque match 1 N 2, et les choix en surbrillance ».
  // Chaque grille a donc son propre tableau (n° du match, les deux équipes, les cases 1 N 2), l'une sous l'autre.
  const eq=i=>{const m=M[i]||{};return`<td class="tj-n">${i+1}</td><td class="tj-m"><span>${esc(m.d)||'—'}</span><span>${esc(m.e)||'—'}</span></td>`};
  const une=(c,j)=>{const tete=L.length>1||o.noms||o.pied?`<div class="tj-h" style="--x:${col}"><b>${esc(noms[j])}</b>${o.pied&&o.pied[j]?`<span>${o.pied[j]}</span>`:''}</div>`:'';
    return`<div class="tj-g">${tete}<table class="tj un" style="--x:${col}"><thead><tr><th>N°</th><th>Match</th>${SG.map(s=>`<th>${s}</th>`).join('')}</tr></thead><tbody>${Array.from({length:n},(_,i)=>`<tr>${eq(i)}${SG.map(s=>{const on=(c[i]||'').includes(s);return`<td><span class="tj-c${on?' on':''}${on&&r[i]?(r[i]==='A'||r[i]===s?' hit':' miss'):''}${!on&&r[i]===s?' res':''}" aria-label="Match ${i+1} : ${s}${on?' choisi':''}">${s}</span></td>`}).join('')}</tr>`).join('')}</tbody></table></div>`};
  return`<div class="tj-l" data-n="${L.length}">${L.map(une).join('')}</div>`}
const ligneJeu=(c,col,k)=>`<div class="fl8 aj"><span class="k">${k}</span>${c.map(v=>`<span class="b on ro" style="--x:${col}">${esc(sig(v))||'·'}</span>`).join('')}</div>`;
function viewAJouer(){
  const L=ajGrilles().filter(g=>!versJeux(g)&&(!passee(g)||resteAJouer(g)));
  const intro=`<div class="card"><h2>À jouer</h2><p class="sub">Recopie ces grilles au PMU (bulletin papier) ou dans l’appli de la FDJ, puis dis ici si tu les as jouées. Seul ce qui est marqué <b>joué</b> compte dans les Bilans.</p></div>`;
  if(!L.length)return bandeauApercu()+intro+`<div class="card"><p class="empty">Rien à jouer pour l’instant. Prépare une grille dans « Préparer ».</p></div>`;
  const carte=g=>{const n=nOf(g),M=Array.isArray(g.matchs)?g.matchs:[],ec=etatCommune(g),c=picks(g.id,'COMMUNE')||[],sc=stats(g,'COMMUNE'),id=esc(g.id);
    const fin=passee(g)?'<b class="fictif">clôturée</b>':`clôture ${g.cloture?fjour(g.cloture)+' à '+fheure(g.cloture):fdate(g.date)+(g.heure?' à '+esc(g.heure):'')}`;
    const pay=g.payeur==='PARTAGE'?'moitié chacun':pname(g.payeur);
    const T=ensTout(g),mE=miseEns(g),nE=T.length,lE=tableJeu(g,T.map(x=>x.s.c),{noms:T.map(x=>x.k==='C'?'Grille commune':'Grille '+x.k.slice(1)),pied:T.map(x=>`<i>${eur(x.s.mise)}</i>`)})+`<p class="sub" style="margin:6px 0">${nE} grille${nE>1?'s':''} · <b>${eur(mE)}</b></p>`+(!sc.full&&ensOf(g).length?'<p class="leg" style="margin:0 0 6px">La grille commune n’est pas encore remplie : seules les grilles ci-dessus sont comptées.</p>':'');
    const liens=`<p class="leg" style="margin:4px 0 8px"><button class="lien" data-prep="${id}" data-pv="pct">Voir les pourcentages</button> · <button class="lien" data-prep="${id}" data-pv="pronos">Voir les pronos et la grille commune</button></p>`;
    const com=ec==='pasprete'?`<p class="leg">Pas encore prête : chacun valide ses pronos, puis vous faites la grille commune dans « Préparer » (ou vous ajoutez des grilles depuis l’onglet Pourcentages). <button class="lien" data-prep="${id}">Préparer</button></p>`
      :ec==='ajouer'?`${lE}<p class="leg" style="margin:0 0 6px">${nE>1?'Je les ai jouées, payées':'Je l’ai jouée, payée'} par :</p>
        <div class="row" style="margin-top:0">${PAY.filter(([k])=>k).map(([k,l])=>`<button class="go" data-aj="cpay" data-g="${id}" data-v="${k}">${l}</button>`).join('')}<button data-aj="cnon" data-g="${id}">${nE>1?'On ne les joue pas':'On ne la joue pas'}</button></div>`
      :ec==='jouee'?`${tableJeu(g,T.map(x=>x.s.c),{noms:T.map(x=>x.k==='C'?'Grille commune':'Grille '+x.k.slice(1)),pied:T.map(x=>`<i>${eur(x.s.mise)}</i>`)})}<p class="ok2" style="margin:6px 0 0">✓ ${nE>1?nE+' grilles jouées':'Jouée'} · ${eur(mE)} · payée${nE>1?'s':''} par ${pay} <button class="lien" data-aj="cann" data-g="${id}">Annuler</button></p>`
      :`<p class="sub" style="margin:0">Pas jouée <button class="lien" data-aj="cann" data-g="${id}">Annuler</button></p>`;
    const mf=fstats(g),ef=flashEtat(g),pb=mf.L.filter(s=>!s.full||!s.legal).length;
    const mes=!mf.n?`<p class="leg">Aucun flash. <button class="lien" data-prep="${id}" data-pv="flash">En préparer</button></p>`
      :`${tableJeu(g,mf.F.lignes,{noms:mf.F.lignes.map((_,i)=>'Flash '+(i+1))})}<p class="sub" style="margin:6px 0">${mf.n} ligne${mf.n>1?'s':''} · <b>${eur(mf.mise)}</b></p>`+
        (ef==='brouillon'?(pb?`<p class="warn">${pb} ligne${pb>1?'s':''} incomplète${pb>1?'s':''} ou refusée${pb>1?'s':''} par la FDJ : corrige dans « Préparer ».</p>`:'')+`<p class="leg" style="margin:0 0 6px">Joués (${eur(mf.mise)}), payés par :</p>
          <div class="row" style="margin-top:0">${PAY.filter(([k])=>k).map(([k,l])=>`<button class="go" data-aj="fjoue" data-g="${id}" data-v="${k}"${pb?' disabled':''}>${l}</button>`).join('')}<button data-aj="fnon" data-g="${id}">On ne les joue pas</button></div>`
        :ef==='joue'?`<p class="ok2" style="margin:0">✓ Joués · ${eur(mf.mise)} · payés par ${esc(payeurNom(mf.F.payeur))} <button class="lien" data-aj="fann" data-g="${id}">Annuler</button></p>`
        :`<p class="sub" style="margin:0">Pas joués <button class="lien" data-aj="fann" data-g="${id}">Annuler</button></p>`);
    return`<div class="card aj-c"><div class="gh"><div><h2>${gname(g)}</h2><p class="sub">${g.exemple?'<b class="fictif">Exemple fictif</b> · ':''}${fin}</p></div></div>
    <h3 class="ajh" style="--x:var(--co)">Grilles jouées ensemble</h3>${liens}${ec==='ajouer'||ec==='pasprete'?ctrlEns(g):''}${com}
    <h3 class="ajh" style="--x:var(--co)">Loto Flash</h3>${mes}</div>`};
  return bandeauApercu()+intro+L.map(carte).join('');
}

/* ---------- Loto Flash ---------- */
/* Validation des flash (demande de l'utilisateur, 11/12/2026 : « je ne sais pas si c'est validé ») : chacun valide SES flash ;
   seuls les flash validés comptent dans les Rapports (mise au nom de celui qui les a joués, gains en commun). */
// Récapitulatif des mises d'une grille (onglet Mise et résultats)
function valFlash(g,f){
  if(!f.n)return'';
  const e=f.F.etat;
  if(e==='joue'){const q=f.F.joueLe?` le ${new Date(f.F.joueLe).toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit'})} à ${new Date(f.F.joueLe).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}`:'';
    return`<div class="fval ok"><p><b>✓ Vos flash sont joués</b>${q} : <b>${eur(f.mise)}</b>, payés par ${esc(payeurNom(f.F.payeur))}, comptés dans les Bilans. Gains en commun.</p><div class="row"><button data-act="flmod">Modifier les flash</button></div></div>`}
  if(e==='nonjoue')return`<div class="fval"><p><b>Pas joués</b> : vous avez indiqué ne pas jouer ces ${f.n} ligne${f.n>1?'s':''}. Elles ne comptent pas.</p><div class="row"><button data-act="flmod">Annuler (les remettre à jouer)</button></div></div>`;
  return`<div class="fval"><p><b>Pas encore joués</b> : ces ${f.n} ligne${f.n>1?'s':''} (${eur(f.mise)}) ne comptent pas dans les Bilans. Recopiez-les au PMU, puis dites-le dans « À jouer » (et qui a payé).</p>
  <div class="row"><a class="btn go" href="#ajouer">Aller dans « À jouer »</a></div></div>`;
}
function etatFlash(gid,etat,payeur){const g=G(gid),F=flashOf(gid);
  if(etat==='joue'){const f=fstats(g);if(!f.n||f.L.some(s=>!s.full||!s.legal)||!['TANI','JULIEN','PARTAGE'].includes(payeur))return}
  flEdit=null;ecrireFlash(gid,F,F.lignes,F.info,F.prix,etat,etat==='joue'?payeur:'')}
function viewFlash(g){
  const n=nOf(g),r=resOf(g),M=Array.isArray(g.matchs)?g.matchs:[],f0=fstats(g);
  const col=()=>{const f=fstats(g),ed=!f.joue&&route()!=='jeux',p={c:'var(--co)'};
    return`<div><div class="gh" style="margin:0 0 4px"><h3 style="font-size:22px">Vos Loto Flash</h3><span class="sub" style="margin:0">${f.n?(f.joue?'<b class="fj ok">✓ joués</b> · ':f.F.etat==='nonjoue'?'<b class="fj">pas joués</b> · ':'<b class="fj">pas encore joués</b> · '):''}${f.n} ligne${f.n>1?'s':''} · ${eur(f.mise)}${f.n&&r.some(Boolean)?` · meilleure : ${f.best}/${n}`:''}${f.done?` · gains ${eur(f.gain)}`:''}</span></div>
    <div class="fx">${f.n?f.F.lignes.map((c,li)=>{const s=f.L[li],open=ed&&flEdit&&flEdit.li===li;
      const cells=c.map((v,i)=>{const cl='b'+(v?' on':'')+(v&&r[i]?(r[i]==='A'||v.includes(r[i])?' hit':' miss'):'')+(ed?'':' ro')+(open&&flEdit.i===i?' sel':'');
        return ed?`<button class="${cl}" style="--x:${p.c}" data-fl="${li}" data-cell="${i}" aria-label="Ligne ${li+1}, match ${i+1} : ${v||'vide'}">${sig(v)||'·'}</button>`:`<span class="${cl}" style="--x:${p.c}">${esc(sig(v))||'·'}</span>`}).join('');
      const pick=open?(()=>{const i=flEdit.i,m=M[i]||{},v=c[i];return`<div class="pick"><span>Match ${i+1} : <b>${esc(m.d)} – ${esc(m.e)}</b></span>${SG.map(x=>`<button class="b${v.includes(x)?' on':''}" style="--x:${p.c}" data-flp="${x}" aria-pressed="${v.includes(x)}" aria-label="Match ${i+1} : ${x}">${x}</button>`).join('')}<button class="ok" data-act="flnext">${i<n-1?'Match suivant':'Terminé'}</button></div>`})():'';
      const inf=f.F.info[li]||{},md=LIB[inf.mode];
      return`<div class="fl8"><span class="k">${li+1}</span>${cells}<span class="sc">${s.known?s.hits+'/'+s.known:''}${s.full&&s.comb>1?`<small>${eur(s.mise)}</small>`:''}</span>${md?`<span class="md">Flash ${md}${inf.pr?` · chance estimée d’avoir tout bon : ${chance(inf.pr)}`:''}</span>`:''}${ed?`<button class="x" data-fldel="${li}" aria-label="Supprimer la ligne ${li+1}">Suppr.</button>`:''}${s.full&&!s.legal?`<span class="warn">${multTxt(s)} : la FDJ refuse cette ligne.</span>`:''}${pick}</div>`}).join(''):'<p class="empty" style="padding:4px 0">Aucune ligne flash.</p>'}</div>
    ${valFlash(g,f)}${ed?`${passee(g)?'<p class="leg" style="margin:10px 0 0">Grille clôturée : plus de génération de grilles. Vous pouvez toujours ajouter vos lignes à la main ou scanner le ticket.</p>':''}
    <div class="row" style="margin-top:10px"><button data-act="fladd">+ Ligne à la main</button>${f.n>1&&peutRegrouper(f.F.lignes.map(c=>({c})),fOf(g))?'<button data-act="flreg">Regrouper les lignes</button>':''}<label style="flex-direction:row;display:flex;align-items:center;gap:8px">Prix d’une combinaison<input id="fp" inputmode="decimal" value="${esc(flashOf(g.id).prix)}" style="width:80px"></label></div>`:''}</div>`};
  const scanL=route()==='jeux'?'':`<div class="row" style="margin-top:10px"><label class="scanbtn">Scanner un ticket du PMU<input type="file" id="scanFile" accept="image/*" hidden></label></div>${f0.joue?'<p class="leg" style="margin:4px 0 0">Les lignes d’un nouveau ticket s’ajoutent ; les flash repassent alors « pas joués » : à re-marquer dans « À jouer ».</p>':''}`;
  return`<div class="card" style="margin-top:16px"><div class="gh"><div><h2>Loto Flash</h2>${route()==='jeux'?'<p class="sub">Vos lignes et leurs résultats.</p>':`<p class="sub">Vos Loto Flash à deux, une seule liste pour vous deux (chacun peut ajouter ou modifier) : à la main, en scannant le ticket, ou en les tirant au hasard (plus bas). Les grilles selon vos pourcentages : <button class="lien" data-vue="pct">onglet Pourcent.</button>.</p>`}</div></div>
  ${f0.F.commun||!f0.n?'':`<p class="leg" style="margin:0 0 8px">Anciennes lignes de chacun, réunies ici. Elles comptent comme avant tant que vous n’y touchez pas ; à la première modification, elles deviennent vos flash à deux (à re-marquer jouées dans « À jouer »).</p>`}${col()}${scanL}</div>${route()==='jeux'||f0.joue?'':viewGener(g)}`;
}

/* ---------- Grilles selon mes pourcentages (demande de l'utilisateur, 06/12/2026) ----------
   Chacun met ses pourcentages sur 1, N, 2 pour chaque match, le budget et le type de grille (simples, x doubles, y triples).
   Les grilles sont choisies une par une : chacune couvre les combinaisons les plus probables (d'après CES pourcentages)
   pas encore couvertes par les précédentes (base = combinaison la plus probable restante, puis triples et doubles placés là où
   ils ajoutent le plus). Méthode « gloutonne » : pas garantie la meilleure possible, mais la chance affichée est exacte
   d'après les pourcentages (les combinaisons couvertes sont distinctes, leurs chances s'additionnent). */
/* Pourcentages en commun (demande de l'utilisateur, 06/12/2026) : quand les deux grilles sont dévoilées, les pourcentages de Tani
   et de Julien (saisis dans Loto Flash) sont mis en commun : moyenne des deux, match par match (chacun ramené à 100 % d'abord) ;
   un match rempli par un seul : ses chiffres ; par aucun : 1 chance sur 3. La grille commune est recalculée avec ces chiffres. */
const ppDe=(gid,k)=>{const d=S.f[gid+'_'+k];return d&&Array.isArray(d.pp)?d.pp:null};
const pct1=x=>{if(!x||SG.every(s=>vide(x[s])))return null;const v=SG.map(s=>Math.max(0,+x[s]||0)),t=v[0]+v[1]+v[2];return t>0?{'1':v[0]/t,N:v[1]/t,'2':v[2]/t}:null};
/* 30/12/2026, l'utilisateur : « en commun, ça met en commun soit les pourcentages qu'on a faits, soit, si on n'a pas fait de
   pourcentage, les choix qu'on a décidés chacun de notre côté ». Pour chaque match : ses pourcentages s'il en a mis, sinon ses
   cases de l'onglet Pronos (1 signe = 100 %, 2 signes = 50/50, 3 signes = 1/3 chacun). Les cases de l'autre ne sont lisibles
   qu'une fois les deux pronos validés (secret) : avant, seuls ses pourcentages comptent. */
const pctCases=v=>v?{...Object.fromEntries(SG.map(s=>[s,v.includes(s)?1/v.length:0])),cases:true}:null;
/* 01/01/2027, l'utilisateur : « ça ne doit pas être possible d'avoir les deux : soit on fait les pourcentages, soit on coche les
   cases ». Chacun choisit sa méthode pour chaque Loto (flash/{gid}_{NOM}.methode = 'pct' | 'cases' ; sans choix enregistré :
   'pct' s'il a mis des pourcentages, sinon 'cases'). En « pourcentages », sa grille perso = le ou les favoris de chaque match
   (calculée à la validation, cases pas cliquables) ; en « cases », ses pourcentages ne servent pas (gardés, pas effacés). */
const methodeDe=(g,k)=>{const d=S.f[g.id+'_'+k];if(d&&(d.methode==='pct'||d.methode==='cases'))return d.methode;if(ppSaisis(ppDe(g.id,k)))return'pct';const c=k===moi||revealed(g.id)?picks(g.id,k):null;return c&&c.some(Boolean)?'cases':''}; // '' = rien rempli : la 1re case ou le 1er % choisit
const poserMethode=(gid,m)=>{const key=gid+'_'+moi;if(S.f[key]&&S.f[key].methode===m)return;const d={...(S.f[key]||{g:gid,j:moi,lignes:[]}),methode:m};S.f[key]=d;save('flash/'+key,d)};
function ppJoueur(g,k){const A=ppDe(g.id,k),c=picks(g.id,k),m=methodeDe(g,k);return Array.from({length:nOf(g)},(_,i)=>m==='pct'?pct1(A&&A[i]):pctCases(c&&c[i]))}
const nbJoueur=(g,k)=>ppJoueur(g,k).filter(Boolean).length;
const ppMoi=g=>ppJoueur(g,moi).map(x=>x||{'1':1/3,N:1/3,'2':1/3});
function ppCommun(g){const A=ppJoueur(g,'TANI'),B=ppJoueur(g,'JULIEN');
  return Array.from({length:nOf(g)},(_,i)=>{const t=A[i],j=B[i],L=[t,j].filter(Boolean);
    const m=L.length?Object.fromEntries(SG.map(s=>[s,L.reduce((a,x)=>a+x[s],0)/L.length])):{'1':1/3,N:1/3,'2':1/3};return{...m,t,j}})}
function ppNorm(pp,n){return Array.from({length:n},(_,i)=>{const x=pp&&pp[i]||{},v=SG.map(s=>Math.max(0,+x[s]||0)),t=v[0]+v[1]+v[2];
  return t>0?{'1':v[0]/t,N:v[1]/t,'2':v[2]/t}:{'1':1/3,N:1/3,'2':1/3}})}
// Pourcentages : vides par défaut (= grilles au hasard). Une case vide vaut 0 ; un match tout vide = 1 chance sur 3.
const vide=v=>v===''||v==null;
function ppDepart(g){const d=S.f[g.id+'_'+moi];if(d&&Array.isArray(d.pp)&&d.pp.length===nOf(g))return d.pp.map(x=>({'1':vide(x['1'])?'':+x['1'],N:vide(x.N)?'':+x.N,'2':vide(x['2'])?'':+x['2']}));
  return Array.from({length:nOf(g)},()=>({'1':'',N:'',2:''}))}
const ppEstim=g=>probas(g).map(p=>{const v=SG.map(s=>Math.round(p[s]*100)),e=100-v[0]-v[1]-v[2],k=v.indexOf(Math.max(...v));v[k]+=e;return{'1':v[0],N:v[1],'2':v[2]}});
const ppSaisis=D=>!!D&&D.some(x=>SG.some(s=>!vide(x[s])));
/* Grilles complètement au hasard (demande de l'utilisateur, 06/12/2026) : chaque signe a la même chance ; les triples et les doubles
   tombent sur des matchs tirés au sort ; jamais deux fois la même grille (ni une grille déjà dans les flash). */
/* Filtres (31/12/2026, demande : « des filtres du genre max 5 N dans le loto, un peu comme Pronofoot 1N2 ») : nombre minimum et
   maximum de 1, de N et de 2 dans chaque combinaison jouée. Une grille avec doubles ou triples n'est gardée que si TOUTES ses
   combinaisons respectent les filtres (pour un signe s : au moins « cases = s seul », au plus « cases qui contiennent s »),
   donc pas un euro sur une combinaison hors filtres. Les filtres valent pour la génération (au hasard, mes %, en commun). */
let ppF={'1':{min:'',max:''},N:{min:'',max:''},'2':{min:'',max:''},suite:''};
const fVal=v=>v===''||v==null?null:+v;
const fActifs=F=>!!F&&(fVal(F.suite)!=null||SG.some(s=>F[s]&&(fVal(F[s].min)!=null||fVal(F[s].max)!=null)));
// « Même signe à la suite » (31/12/2026) : plus longue suite de matchs consécutifs (dans l'ordre de la grille) qui peuvent avoir
// le même signe. Avec un double ou un triple, la case compte pour chacun de ses signes (toutes les combinaisons doivent passer).
const suiteMax=l=>Math.max(0,...SG.map(s=>{let m=0,c=0;l.forEach(v=>{c=v&&v.includes(s)?c+1:0;if(c>m)m=c});return m}));
function filtreOk(l,F){if(!fActifs(F))return true;
  const su=fVal(F.suite);if(su!=null&&suiteMax(l)>su)return false;
  return SG.every(s=>{const x=F[s]||{},mi=fVal(x.min),ma=fVal(x.max),lo=l.filter(v=>v===s).length,hi=l.filter(v=>v&&v.includes(s)).length;return(mi==null||lo>=mi)&&(ma==null||hi<=ma)})}
/* Compteur des grilles terminées (31/12/2026) : écrit par le robot dans meta/compteur, {grilles: {id: [n1, nN, n2, nA, suite]}}.
   Affiché sous les filtres : ce qu'on a vu sur les vraies grilles de la même formule, et combien les filtres choisis auraient laissé passer. */
function vuCompteur(g,F){const k=fk(g),L=Object.entries(compteur&&compteur.grilles||{}).filter(([id])=>id.startsWith(k+'-'));
  if(!L.length)return`<p class="leg">${local?'Aperçu : pas de compteur ici.':'Le robot n’a pas encore compté de grilles terminées pour cette formule : les chiffres arriveront à son prochain passage.'}</p>`;
  const d=L.map(([id])=>id.slice(k.length+1,k.length+11)).sort(),V=L.map(([,v])=>v),n=V.length,moy=a=>(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1).replace('.',',');
  const ligne=(nom,j)=>{const a=V.map(v=>v[j]);return`<li>${nom} : de <b>${Math.min(...a)}</b> à <b>${Math.max(...a)}</b> (moyenne ${moy(a)})</li>`};
  const passe=V.filter(v=>{const su=fVal(F.suite);if(su!=null&&v[4]>su)return false;return SG.every((s,j)=>{const x=F[s]||{},mi=fVal(x.min),ma=fVal(x.max),c=v[[0,1,2][j]];return(mi==null||c>=mi)&&(ma==null||c<=ma)})}).length;
  return`<div class="cpt"><p class="leg" style="margin:8px 0 4px"><b>Sur les vraies grilles ${esc(fOf(g).nom||k.toUpperCase())} terminées</b> (FDJ, ${n} grille${n>1?'s':''} du ${d[0].split('-').reverse().join('/')} au ${d[d.length-1].split('-').reverse().join('/')}) :</p>
    <ul class="leg">${ligne('1 par grille',0)}${ligne('N par grille',1)}${ligne('2 par grille',2)}${ligne('Plus longue suite du même signe',4)}</ul>
    ${fActifs(F)?`<p class="leg">Avec tes filtres, <b>${passe} sur ${n}</b> de ces grilles les auraient respectés.</p>`:''}
    ${n<30?'<p class="leg">Encore peu de grilles : à prendre avec prudence. Le compteur grandit à chaque passage du robot.</p>':''}</div>`}
const fTexte=F=>SG.map(s=>{const x=F[s]||{},mi=fVal(x.min),ma=fVal(x.max);return mi!=null&&ma!=null?(mi===ma?`${mi} ${s}`:`${mi} à ${ma} ${s}`):mi!=null?`au moins ${mi} ${s}`:ma!=null?`au plus ${ma} ${s}`:''}).concat(fVal(F.suite)!=null?[`au plus ${fVal(F.suite)} fois le même signe à la suite`]:[]).filter(Boolean).join(', ');
/* Avec des filtres : les combinaisons simples qui respectent les filtres, de la plus probable à la moins probable, sans parcourir
   les autres. D[i][c1][cN] = meilleure chance possible pour finir les matchs i… en respectant les filtres (calcul exact), puis
   recherche « meilleur d'abord » guidée par D : chaque combinaison sortie est la suivante dans l'ordre exact. */
function suiteFiltree(P,F){const n=P.length,lim=s=>{const x=F[s]||{},a=fVal(x.min),b=fVal(x.max);return[a==null?0:a,b==null?n:b]};
  const [a1,b1]=lim('1'),[aN,bN]=lim('N'),[a2,b2]=lim('2'),su=fVal(F.suite)==null?n:Math.max(1,fVal(F.suite)),N1=n+1;
  // D(i, c1, cN, dernier signe ls (0..2, 3 = aucun), longueur de la suite rl) : meilleure fin possible dans les filtres (exact)
  const D=new Float64Array(N1*N1*N1*4*N1).fill(-1),K=(i,c1,cN,ls,rl)=>(((i*N1+c1)*N1+cN)*4+ls)*N1+rl;
  const best=(i,c1,cN,ls,rl)=>{const k=K(i,c1,cN,ls,rl);if(D[k]>=0)return D[k];let v=0;
    if(i===n){const c2=n-c1-cN;v=c1>=a1&&c1<=b1&&cN>=aN&&cN<=bN&&c2>=a2&&c2<=b2?1:0}
    else for(let z=0;z<3;z++){const r=z===ls?rl+1:1;if(r>su)continue;const p=P[i][SG[z]];if(p<=0)continue;const w=p*best(i+1,c1+(z===0),cN+(z===1),z,r);if(w>v)v=w}
    D[k]=v;return v};
  const H=[],push=x=>{H.push(x);let i=H.length-1;while(i>0){const q=(i-1)>>1;if(H[q].k>=H[i].k)break;[H[q],H[i]]=[H[i],H[q]];i=q}};
  const pop=()=>{const top=H[0],last=H.pop();if(H.length){H[0]=last;let i=0;for(;;){const a=2*i+1,b=a+1;let m=i;if(a<H.length&&H[a].k>H[m].k)m=a;if(b<H.length&&H[b].k>H[m].k)m=b;if(m===i)break;[H[m],H[i]]=[H[i],H[m]];i=m}}return top};
  const k0=best(0,0,0,3,0);if(k0>0)push({c:[],c1:0,cN:0,ls:3,rl:0,p:1,k:k0});let tours=0;
  return()=>{while(H.length&&tours++<400000){const x=pop(),i=x.c.length;if(i===n)return{c:x.c,p:x.p};
    for(let z=0;z<3;z++){const r=z===x.ls?x.rl+1:1;if(r>su)continue;const p=x.p*P[i][SG[z]];if(p<=0)continue;const c1=x.c1+(z===0),cN=x.cN+(z===1),k=p*best(i+1,c1,cN,z,r);if(k>0)push({c:x.c.concat(SG[z]),c1,cN,ls:z,rl:r,p,k})}}return null}}
function grillesHasard(n,nb,d,t,deja,rng,F){rng=rng||Math.random;const vu=new Set((deja||[]).map(c=>c.join('|'))),out=[];
  const melange=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  for(let essai=0;out.length<nb&&essai<nb*(fActifs(F)?3000:200);essai++){const ix=melange([...Array(n).keys()]),l=Array(n);
    ix.forEach((i,k)=>{l[i]=k<t?'1N2':k<t+d?['1N','12','N2'][Math.floor(rng()*3)]:SG[Math.floor(rng()*3)]});
    if(!filtreOk(l,F))continue;const key=l.join('|');if(vu.has(key))continue;vu.add(key);out.push({c:l})}
  return{lignes:out}}
function typesGrille(f,prix){const L=[];Object.keys(f.maxDoubles||{}).map(Number).forEach(t=>{for(let d=0;d<=f.maxDoubles[t];d++)L.push({d,t,cout:Math.pow(2,d)*Math.pow(3,t)*prix})});
  return L.sort((a,b)=>a.cout-b.cout||a.t-b.t)}
const typeNom=x=>!x.d&&!x.t?'Grilles simples':[x.t?x.t+' triple'+(x.t>1?'s':''):'',x.d?x.d+' double'+(x.d>1?'s':''):''].filter(Boolean).join(' + ');
function grillesPerso(P,nb,d,t,deja,F){
  const n=P.length,ord=P.map(p=>SG.slice().sort((a,b)=>p[b]-p[a])),cov=new Set(),out=[];let total=0;
  const pr=c=>c.reduce((a,s,i)=>a*P[i][s],1);
  const combos=l=>{let r=[''];l.forEach(v=>{const nr=[];r.forEach(x=>[...v].forEach(s=>nr.push(x+s)));r=nr});return r};
  const gain=l=>combos(l).reduce((a,k)=>cov.has(k)?a:a+pr([...k]),0);
  // combinaisons simples de la plus probable à la moins probable (meilleur d'abord, tas binaire)
  const H=[],vu=new Set(),push=ix=>{const k=ix.join(',');if(vu.has(k))return;vu.add(k);const x={ix,p:pr(ix.map((j,i)=>ord[i][j]))};H.push(x);let i=H.length-1;while(i>0){const q=(i-1)>>1;if(H[q].p>=H[i].p)break;[H[q],H[i]]=[H[i],H[q]];i=q}};
  const pop=()=>{const top=H[0],last=H.pop();if(H.length){H[0]=last;let i=0;for(;;){const a=2*i+1,b=a+1;let m=i;if(a<H.length&&H[a].p>H[m].p)m=a;if(b<H.length&&H[b].p>H[m].p)m=b;if(m===i)break;[H[m],H[i]]=[H[i],H[m]];i=m}}return top};
  (deja||[]).forEach(l=>{if(l.every(v=>v))combos(l).forEach(k=>cov.add(k))}); // combinaisons déjà jouées dans les flash : pas refaites
  push(Array(n).fill(0));
  const suivante=fActifs(F)?suiteFiltree(P,F):()=>{if(!H.length)return null;const x=pop();x.ix.forEach((j,i)=>{if(j<2){const y=x.ix.slice();y[i]=j+1;push(y)}});return{c:x.ix.map((j,i)=>ord[i][j]),p:x.p}};
  while(out.length<nb){
    const x=suivante();if(!x)break;
    const base=x.c;if(cov.has(base.join('')))continue;if(x.p<=0)break;
    const l=base.slice();
    for(let k=0;k<t;k++){let best=null;for(let i=0;i<n;i++)if(l[i].length===1){const y=l.slice();y[i]='1N2';if(!filtreOk(y,F))continue;const v=gain(y);if(!best||v>best.v)best={i,v}}if(best)l[best.i]='1N2'}
    for(let k=0;k<d;k++){let best=null;for(let i=0;i<n;i++)if(l[i].length===1)SG.forEach(s=>{if(s===l[i])return;const y=l.slice();y[i]=SG.filter(z=>z===s||z===l[i]).join('');if(!filtreOk(y,F))return;const v=gain(y);if(!best||v>best.v)best={i,y:y[i],v}});if(best)l[best.i]=best.y}
    const v=gain(l);combos(l).forEach(k=>cov.add(k));total+=v;out.push({c:l,pr:P.reduce((a,p,i)=>a*[...l[i]].reduce((z,s)=>z+p[s],0),1)});
  }
  return{lignes:out,total}}
/* Regrouper les grilles (demande de l'utilisateur, 28/12/2026) : deux grilles identiques sauf sur UN match, avec des signes
   différents sur ce match, deviennent une seule grille avec un double (ou un triple). Les combinaisons jouées sont exactement les
   mêmes (ni ajoutées ni perdues), donc même mise et mêmes chances ; il y a juste moins de grilles à remplir. Une fusion n'est faite
   que si la grille obtenue est autorisée par la FDJ (nombre de doubles et de triples). Méthode simple (fusions deux à deux tant
   qu'il y en a) : pas prouvé que c'est le plus petit nombre de grilles possible. Lignes incomplètes : laissées telles quelles. */
const nSig=v=>SG.filter(s=>v.includes(s)).join('');
function fusionDe(a,b,f){if(a.c.length!==b.c.length||a.c.some(v=>!v)||b.c.some(v=>!v))return null;let k=-1;
  for(let i=0;i<a.c.length;i++)if(a.c[i]!==b.c[i]){if(k>=0)return null;k=i}
  if(k<0||[...a.c[k]].some(s=>b.c[k].includes(s)))return null;
  const c=a.c.slice();c[k]=nSig(c[k]+b.c[k]);let d=0,t=0;c.forEach(v=>{if(v.length===2)d++;else if(v.length===3)t++});return legal(d,t,f)?c:null}
function regrouper(L,f){const R=L.map(l=>({...l,c:l.c.slice()}));
  for(let fait=true;fait;){fait=false;
    for(let a=0;a<R.length&&!fait;a++)for(let b=a+1;b<R.length;b++){const c=fusionDe(R[a],R[b],f);if(!c)continue;
      const x=R[a],y=R[b],o={...x,c};if(x.pr&&y.pr)o.pr=x.pr+y.pr;else delete o.pr;if(x.mode!==y.mode)delete o.mode;R[a]=o;R.splice(b,1);fait=true;break}}
  return R}
const peutRegrouper=(L,f)=>L.some((a,i)=>L.some((b,j)=>j>i&&fusionDe(a,b,f)));
const combLigne=c=>c.reduce((a,v)=>a*(v?v.length:0),1);
const maxTr=f=>Math.max(...Object.keys(f.maxDoubles||{0:0}).map(Number));
const maxDb=(f,t)=>(f.maxDoubles||{})[t]||0;
/* Onglet Pourcentages (demande de l'utilisateur, 16/12/2026) : 1. chacun met ses pourcentages ; 2. l'appli les met en commun
   (moyenne, voir ppCommun) ; 3. elle génère les grilles selon la mise totale, les triples, les doubles et le nombre de grilles,
   à partir de MES pourcentages, des pourcentages EN COMMUN, ou au hasard. Selon des pourcentages : grilles jouées ensemble ; au hasard : Loto Flash ; une seule grille
   « en commun » peut aussi remplir la grille commune (une fois les deux pronos validés). */
function srcEstim(g){const I=g.probaInfo,n=nOf(g),bien=probas(g).filter(p=>p.nd>=5&&p.ne>=5).length;
  return I&&I.n?`calculées par le robot le ${fjour(I.maj)} à ${fheure(I.maj)} d’après la forme des équipes (résultats officiels FDJ : ${I.n} matchs depuis le ${fdate(I.deb)} ; ${bien}/${n} match${bien>1?'s':''} où les deux équipes ont au moins 5 matchs connus)`:'pas encore calculées par le robot : 1 chance sur 3 pour chaque signe'}
const nbRemplis=pp=>pp?pp.filter(x=>pct1(x)).length:0;
// 02/01/2027 : « le Loto Flash, c'est du hasard » : au hasard dans l'onglet Loto Flash, selon les pourcentages dans l'onglet Pourcent.
function srcDe(g){if(vue==='flash')return'hasard';if(ppSrc&&ppSrc!=='hasard')return ppSrc;const a=nbJoueur(g,moi)>0,b=nbJoueur(g,other(moi));return a&&b?'commun':a?'moi':b?'commun':'moi'}
function viewPct(g){
  if(!ppD||ppGid!==g.id){ppD=ppDepart(g);ppGid=g.id;ppRes=null;ppSrc=null}
  const n=nOf(g),f=fOf(g),M=Array.isArray(g.matchs)?g.matchs:[],prix=flashOf(g.id).prix,o=other(moi),pc=v=>Math.round(v*100);
  const mine=nbJoueur(g,moi)>0,nT=nbJoueur(g,'TANI'),nJ=nbJoueur(g,'JULIEN'),C=ppCommun(g),src=srcDe(g),vm=validated(g.id,moi),rvl=revealed(g.id);
  ppTr=Math.min(ppTr,maxTr(f));ppDb=Math.min(ppDb,maxDb(f,ppTr));
  const cout=Math.pow(2,ppDb)*Math.pow(3,ppTr)*prix,nb=Math.max(0,Math.floor(num(ppNb)||0));
  const rows=ppD.map((x,i)=>{const m=M[i]||{},t=SG.reduce((a,s)=>a+(+x[s]||0),0),vd=SG.every(s=>vide(x[s]));
    return`<div class="ppr"><span class="ppm"><b>${i+1}.</b> ${esc(m.d)} – ${esc(m.e)}</span>${SG.map(s=>`<label>${s}<input id="pp${i}_${s}" data-pp="${i}" data-s="${s}" inputmode="numeric" value="${esc(x[s])}" aria-label="Match ${i+1}, ${s} en %"${vm?' disabled':''}></label>`).join('')}<span class="ppt${vd||Math.round(t)===100?'':' warn'}">${vd?'–':Math.round(t)+' %'}</span></div>`}).join('');
  const c1=`<div class="card pct" style="margin-top:12px"><h2><i class="et">1</i>Mes pourcentages</h2>
    <p class="sub">Pour chaque match, ta chance (en %) de 1, N et 2 (ou bien coche tes cases dans l’onglet Pronos et valide là-bas). Enregistrés tout seuls, ${pname(o)} voit tes pourcentages. Un match laissé vide = 1 chance sur 3 ; un total différent de 100 % est ramené à 100 %.</p>
    ${valBar(g,'pct')}
    <div class="ppl${vm?' verrou':''}">${rows}</div>
    ${vm?'':`<div class="row"><button data-act="ppestim">Remplir avec l’estimation de l’appli</button>${ppSaisis(ppD)?'<button data-act="ppreset">Tout effacer</button>':''}</div>`}
    <p class="leg">Estimation de l’appli : ${srcEstim(g)}.</p></div>`;
  const dq=x=>SG.map(s=>pc(x[s])).join('/')+(x.cases?' (cases)':''),qui=x=>x.t&&x.j?`Tani ${dq(x.t)} · Julien ${dq(x.j)}`:x.t?'Tani seul':x.j?'Julien seul':'personne : 1 chance sur 3';
  const crow=C.map((x,i)=>{const m=M[i]||{};return`<div class="cpr"><span class="ppm"><b>${i+1}.</b> ${esc(m.d)} – ${esc(m.e)}<small>${qui(x)}</small></span>${SG.map(s=>`<span class="cpv"><i>${s}</i>${pc(x[s])} %</span>`).join('')}</div>`}).join('');
  const c2=`<div class="card pct" style="margin-top:12px"><h2><i class="et">2</i>Pourcentages en commun</h2>
    <p class="sub">Tani : <b>${nT}/${n}</b> match${nT>1?'s':''} rempli${nT>1?'s':''} · Julien : <b>${nJ}/${n}</b> match${nJ>1?'s':''} rempli${nJ>1?'s':''}. La moyenne des deux, match par match : les pourcentages de chacun, ou ses cases de l’onglet Pronos s’il n’a pas mis de pourcentage (1 signe = 100 %, 2 signes = 50/50). Un match rempli par un seul : ses chiffres.${rvl?'':` Les cases de ${pname(o)} ne comptent qu’une fois vos deux pronos validés (elles restent secrètes avant).`}</p>
    ${nT||nJ?`<details class="ppd"${nT&&nJ?' open':''}><summary>Voir les pourcentages en commun</summary><div class="cpl">${crow}</div></details>`:'<p class="empty" style="padding:4px 0">Personne n’a encore mis de pourcentages ni de cases.</p>'}</div>`;
  return c1+c2+viewGener(g);
}
// Générateur de grilles : onglet Pourcent. (selon mes pourcentages / en commun) ou onglet Loto Flash (au hasard).
function viewGener(g){
  if(!ppD||ppGid!==g.id){ppD=ppDepart(g);ppGid=g.id;ppRes=null;ppSrc=null}
  const n=nOf(g),f=fOf(g),prix=flashOf(g.id).prix,mine=nbJoueur(g,moi)>0,nT=nbJoueur(g,'TANI'),nJ=nbJoueur(g,'JULIEN'),src=srcDe(g),hz=src==='hasard';
  ppTr=Math.min(ppTr,maxTr(f));ppDb=Math.min(ppDb,maxDb(f,ppTr));
  const cout=Math.pow(2,ppDb)*Math.pow(3,ppTr)*prix,nb=Math.max(0,Math.floor(num(ppNb)||0));
  const sel=(id,max,v)=>`<select id="${id}">${Array.from({length:max+1},(_,k)=>`<option value="${k}"${k===v?' selected':''}>${k}</option>`).join('')}</select>`;
  const SRC=[['moi','Mes pourcentages'],['commun','En commun']];
  const manque=src==='moi'&&!mine?'Tu n’as encore mis ni pourcentages (étape 1) ni cases (onglet Pronos).':src==='commun'&&!nT&&!nJ?'Personne n’a encore mis de pourcentages ni de cases.':src==='commun'&&!(nT&&nJ)?`Seuls les choix de ${nT?'Tani':'Julien'} sont connus : la moyenne attendra ceux de ${nT?'Julien':'Tani'}.`:'';
  const bloque=src==='moi'&&!mine||src==='commun'&&!nT&&!nJ;
  const r=ppRes&&ppRes.gid===g.id&&(ppRes.mode==='hasard')===hz?ppRes:null,joue=flashJoue(g.id),rv=revealed(g.id),com=picks(g.id,'COMMUNE')||[];
  const dit=r&&(r.mode==='commun'?'vos pourcentages en commun':'tes pourcentages');
  const misR=r?r.lignes.reduce((a,l)=>a+combLigne(l.c),0)*prix:0;
  const res=r?`<div class="ppres"><p><b>${r.lignes.length} grille${r.lignes.length>1?'s':''}</b> (${r.reg?`${r.av} grilles ${!r.type.d&&!r.type.t?'simples':'à '+typeNom(r.type)} regroupées automatiquement : mêmes ${r.reg} combinaisons, même mise`:typeNom(r.type)}) pour <b>${eur(misR)}</b>.</p>
    ${r.mode==='hasard'?'<p>Grilles tirées <b>complètement au hasard</b>, toutes différentes. Touche « Générer » à nouveau pour un autre tirage.</p>':`<p>Chance d’avoir les ${n} bons avec l’une de ces grilles : <b>${chance(r.total)||'quasi nulle'}</b>${r.lignes.length>1&&!r.reg?` (une seule grille : ${chance(r.lignes[0].pr)||'quasi nulle'})`:''}, d’après ${dit}.</p>`}
    ${r.filtres?`<p class="leg">Filtres : <b>${esc(r.filtres)}</b> dans chaque combinaison jouée.${r.moins?` ${r.moins} grille${r.moins>1?'s ont':' a'} moins de doubles ou de triples que demandé : sinon des combinaisons sortaient des filtres.`:''}</p>`:''}
    ${(r.av||r.lignes.length)<r.voulu?`<p class="warn">Seulement ${r.av||r.lignes.length} grille${(r.av||r.lignes.length)>1?'s':''} différente${(r.av||r.lignes.length)>1?'s':''} possible${(r.av||r.lignes.length)>1?'s':''} : les autres seraient des doublons.</p>`:''}
    ${tableJeu(g,r.lignes.map(l=>l.c),{pied:r.lignes.map(l=>`<i>${eur(combLigne(l.c)*prix)}</i>`)})}

    ${r.mode!=='hasard'&&!rv?`<p class="warn">Validez tous les deux vos pronos d’abord : ensuite vous pourrez ajouter ces grilles aux grilles jouées ensemble.${validated(g.id,moi)?` (${pname(other(moi))} n’a pas encore validé.)`:' (Tu n’as pas encore validé.)'}</p>`:''}
    ${r.mode!=='hasard'?`<p class="leg">Elles s’ajoutent aux <b>grilles jouées ensemble</b> (avec la grille commune, même payeur, gains communs), pas aux Loto Flash.${played(g)?' Elles sont déjà marquées jouées : il faudra les re-marquer dans « À jouer ».':''}</p>`:''}
    ${joue&&r.mode==='hasard'?'<p class="leg">Vos Loto Flash de cette grille sont marqués joués : pour en ajouter, touche d’abord « Modifier les flash » dans l’onglet Loto Flash.</p>':''}
    ${r.mode==='commun'&&r.lignes.length===1?(rv?`${com.some(Boolean)?'<p class="warn">« Mettre dans la grille commune » remplace la grille commune actuelle.</p>':''}`:'<p class="leg">La grille commune se remplit une fois vos deux pronos validés (onglet Pronos).</p>'):''}
    <div class="row">${r.mode==='commun'&&r.lignes.length===1&&rv?'<button class="go" data-act="ppcom">Mettre dans la grille commune</button>':''}<button class="${r.mode==='commun'&&r.lignes.length===1&&rv?'':'go'}" data-act="ppadd"${(joue&&r.mode==='hasard')||(r.mode!=='hasard'&&!rv)?' disabled':''}>Ajouter ${r.lignes.length>1?'ces '+r.lignes.length+' grilles':'cette grille'} (${eur(misR)}) ${r.mode==='hasard'?'aux Loto Flash':'aux grilles jouées ensemble'}</button><button data-act="ppno">Annuler</button></div></div>`:'';
  return`<div class="card pct" style="margin-top:12px"><h2>${hz?'Tirer des grilles au hasard':'<i class="et">3</i>Générer les grilles'}</h2>
    ${passee(g)?'<p class="sub">Grille clôturée : plus de génération de grilles.</p>':`${hz?'<p class="sub">Chaque signe a la même chance. Les grilles tirées vont dans vos Loto Flash.</p>':`<p class="sub">À partir de :</p>
    <div class="sw" style="margin:6px 0 10px">${SRC.map(([k,l])=>`<button data-ppsrc="${k}" aria-pressed="${src===k}">${l}</button>`).join('')}</div>`}
    ${manque?`<p class="warn" style="margin:0 0 8px">${manque}</p>`:''}
    <div class="fl">
    <label>Mise totale (€)<input id="ppB" inputmode="decimal" value="${nb?String(Math.round(nb*cout*100)/100).replace('.',','):''}"></label>
    <label>Triples par grille${sel('ppTr',maxTr(f),ppTr)}</label>
    <label>Doubles par grille${sel('ppDb',maxDb(f,ppTr),ppDb)}</label>
    <label>Nombre de grilles<input id="ppN" inputmode="numeric" value="${esc(ppNb)}"></label></div>
    <details class="ppd pf"${fActifs(ppF)?' open':''}><summary>Filtres (facultatif)${fActifs(ppF)?` · <b>${esc(fTexte(ppF))}</b>`:''}</summary>
      <p class="leg" style="margin:6px 0">Nombre de 1, de N et de 2 dans chaque grille (sur ${n} matchs), et nombre maximum de fois le même signe à la suite (matchs qui se suivent dans la grille). Vide = pas de limite. Avec des doubles ou des triples, toutes les combinaisons de la grille doivent respecter les filtres.</p>
      <div class="pfl">${SG.map(s=>`<span class="pfs">Nombre de <b>${s}</b></span><label>min<input id="pf_${s}_min" data-pf="${s}" data-b="min" inputmode="numeric" value="${esc(ppF[s].min)}" aria-label="Nombre minimum de ${s}"></label><label>max<input id="pf_${s}_max" data-pf="${s}" data-b="max" inputmode="numeric" value="${esc(ppF[s].max)}" aria-label="Nombre maximum de ${s}"></label>`).join('')}<span class="pfs">Même signe <b>à la suite</b></span><span></span><label>max<input id="pf_suite" data-pf="suite" inputmode="numeric" value="${esc(ppF.suite)}" aria-label="Nombre maximum de fois le même signe à la suite"></label></div>
      ${fActifs(ppF)?'<div class="row"><button data-act="pfraz">Effacer les filtres</button></div>':''}${vuCompteur(g,ppF)}</details>
    <p class="sub" style="margin:6px 0">${nb?`${nb} grille${nb>1?'s':''} × ${eur(cout)} = <b>${eur(nb*cout)}</b>`:'Indique la mise ou le nombre de grilles.'} · avec ${ppTr} triple${ppTr>1?'s':''}, au plus ${maxDb(f,ppTr)} double${maxDb(f,ppTr)>1?'s':''} (limite FDJ). Changer la mise change le nombre de grilles.</p>
    <div class="row"><button class="go" data-act="ppcalc"${nb&&!bloque?'':' disabled'}>Générer ${nb>1?'les '+nb+' grilles':'la grille'}</button><span class="danger" id="pperr"></span></div>${res}
    <p class="leg">${src==='hasard'?'Au hasard : chaque signe a la même chance, triples et doubles sur des matchs tirés au sort.':'L’appli prend les combinaisons les plus probables d’après ces pourcentages, puis place les triples et les doubles là où ils ajoutent le plus de chances.'} Jamais deux fois la même grille, ni une grille déjà jouée (au hasard : déjà dans vos Loto Flash ; selon les pourcentages : déjà dans les grilles jouées ensemble). Ce n’est pas une prédiction : aucune grille ne garantit un gain. L’appli ne joue pas pour vous : recopiez les grilles au PMU ou dans l’appli FDJ.</p>`}</div>`;
}

// Mode aperçu (« ?apercu » dans l'adresse) : bien visible, pour ne pas le confondre avec la vraie appli (08/12/2026 : l'utilisateur
// a pris une grille d'exemple fictive « n°100 Saint-Étienne – Nancy » pour une vraie grille).
const vraieAdresse=()=>{try{const u=new URL(location.href);u.searchParams.delete('apercu');return u.toString()}catch(e){return location.pathname}};
const bandeauApercu=()=>local?`<div class="apercu"><b>Mode APERÇU (essai)</b> : rien n’est enregistré, et les grilles d’exemple sont <b>fictives</b> (ni vos vraies grilles, ni celles de la FDJ).${CFG.FIREBASE?` <a href="${esc(vraieAdresse())}">Ouvrir la vraie appli</a>`:''}</div>`:'';

/* ---------- Grilles à venir (récupérées sur le site FDJ par le robot GitHub) ---------- */
const GARDE_JOURS=14; // même durée que le robot (robot/recup.js)
const FILTRES=[['','Toutes'],...FKEYS.map(k=>[k,'LF'+k.slice(2)]),['l2','Ligue 2']];
// Préparer (12/12/2026, d'après une capture d'une autre appli envoyée par l'utilisateur) : chaque grille avec ses matchs
// et un bouton « Préparer LF… » ; grilles déjà choisies : « Continuer » ; une grille manquante s'ajoute à la main.
const LONG={...PARIS,weekday:'long',day:'numeric',month:'long'};
const fvalid=g=>{if(g.cloture){const d=new Date(g.cloture);if(!isNaN(d))return d.toLocaleDateString('fr-FR',LONG)+' '+fheure(g.cloture)}const d=new Date((g.date||'')+'T12:00:00Z');return(isNaN(d)?fdate(g.date):d.toLocaleDateString('fr-FR',LONG))+(g.heure?' '+esc(g.heure):'')};
const tCl=g=>Date.parse(g.cloture||g.date+'T23:59:59')||0;
function viewCat(){
  const all=grids().filter(g=>!passee(g)).sort((a,b)=>tCl(a)-tCl(b));
  const finies=grids().filter(g=>passee(g)&&Date.now()-tCl(g)<GARDE_JOURS*864e5&&(g.choisie===false||enPrep(G(g.id)))).sort((a,b)=>tCl(b)-tCl(a));
  const okF=g=>!catF||(catF==='l2'?nbL2(g)*2>=nOf(g):fk(g)===catF),L=all.filter(okF);
  const quand=meta&&meta.at?`${fjour(meta.at)} à ${fheure(meta.at)}`:'';
  const etat=meta?(meta.ok?`<p class="leg">Dernière récupération sur le site FDJ : ${quand}.</p>`:`<p class="alerte"><b>Dernière récupération échouée</b> (${quand}) : ${esc(meta.message||'raison inconnue')}. Ajoute la grille à la main (bouton en bas de la liste).</p>`)
    :`<p class="leg">${local?'Aperçu : pas de récupération automatique ici.':'Pas encore de récupération automatique (le robot GitHub n’a pas encore tourné).'}</p>`;
  const carte=g=>{const M=Array.isArray(g.matchs)?g.matchs:[],choisie=g.choisie!==false,LF='LF '+fk(g).slice(2),gg=G(g.id),n=nOf(g);
    const st=!choisie?'':compteGrille(gg).joue?'jouée':revealed(g.id)?'grilles dévoilées':validated(g.id,moi)?'pronos validés':'à pronostiquer';
    const btn=!choisie?`<button class="go pbtn" data-jouer="${esc(g.id)}">${passee(g)?'Ajouter un ticket joué · '+LF:'Préparer '+LF}</button>`
      :`<button class="pbtn" data-sel="${esc(g.id)}">✓ ${passee(g)?'Ouvrir':'Continuer'} ${LF} · ${st}</button>`;
    return`<div class="card cat f-${fk(g)}${choisie?' choisie':''}"><h2>${gname(g)}</h2><p class="valid">${g.exemple?'<b class="fictif">Exemple fictif</b> · ':''}${passee(g)?'Clôturée':'Validation avant'} ${fvalid(g)}</p>
    ${M.length?`<ol class="pm">${M.map((m,i)=>`<li${estL2(m.d)||estL2(m.e)?' class="l2"':''}><i>${i+1}</i><span class="d">${esc(m.d)}</span><span class="e">${esc(m.e)}</span></li>`).join('')}</ol>`:`<p class="sub">${n} matchs (liste pas encore connue).</p>`}${btn}</div>`};
  const tick=`<div class="card"><h2>Un ticket joué sans l’appli ?</h2><p class="sub">Prends le ticket du PMU en photo : l’appli lit les lignes, retrouve la grille d’après les équipes, et tu l’enregistres comme jouée (avec qui a payé). La photo est lue dans le téléphone, rien n’est envoyé ailleurs.</p><div class="row">${scanBtn('Scanner un ticket du PMU',true)}</div><p class="leg">La grille doit être dans l’appli (grilles à venir ou clôturées depuis moins de ${GARDE_JOURS} jours) ; sinon ajoute-la d’abord à la main, ci-dessous.</p></div>`;
  const main=`<div class="card"><h2>Grille pas dans la liste ?</h2><p class="sub">Si la FDJ n’a pas pu être lue, ajoute la grille toi-même : formule, numéro, date et matchs dans l’ordre du bulletin.</p><div class="row"><button data-act="new">+ Ajouter une grille à la main</button></div></div>`;
  return bandeauApercu()+viewScan()+etatGrilles()+rappels(mesGrilles().filter(enPrep))+`<div class="card"><h2>Préparer</h2><p class="sub">Les grilles Loto Foot proposées par la FDJ. Touche « Préparer » sous celle que vous jouez : elle est ajoutée pour Tani et pour Julien.</p>${etat}
  <div class="sw filt">${FILTRES.map(([k,l])=>`<button data-catf="${k}" aria-pressed="${catF===k}">${l}</button>`).join('')}</div>
  <p class="leg">« Ligue 2 » : au moins la moitié des matchs avec un club de Ligue 2 (liste dans config.js). Les matchs de Ligue 2 sont en gras.</p></div>${tick}
  ${L.length?L.map(carte).join(''):`<div class="card"><p class="empty">${all.length?'Aucune grille avec ce filtre.':'Aucune grille à venir pour l’instant.'}</p></div>`}
  ${local&&(!all.some(g=>g.choisie===false)||!mesGrilles().length)?`<div class="card"><div class="row" style="margin-top:0">${mesGrilles().length?'':'<button data-act="exemple">Créer une grille d’exemple (fictive)</button>'}${all.some(g=>g.choisie===false)?'':'<button data-act="exemplescat">Créer des grilles d’exemple (fictives)</button>'}</div></div>`:''}
  ${main}
  ${finies.length?`<div class="card"><h2>Déjà clôturées</h2><p class="sub">Les grilles des ${GARDE_JOURS} derniers jours où rien n’est noté comme joué, pour ajouter un ticket joué au PMU (à la main ou en le scannant).</p></div>${finies.map(carte).join('')}`:''}`;
}

/* ---------- Paramètres (08/12/2026) : mise à jour de l'appli, grilles, apparence, compte, copie de secours ---------- */
const DEPOT='https://github.com/OutilsMalins/Pronos-Loto-Foot/actions/workflows/grilles.yml';
let majDispo=null,majEtat='',majCours=false,raz=null;
const derniereRaz=()=>Object.values(S.g).map(g=>g.horsRapports).filter(v=>v&&v!=='manuel').sort().pop()||'';
// Lit la version en ligne (sans cache) : « const VERSION='…' » dans app.js
async function chercherMaj(manuel){
  if(majCours)return;majCours=true;if(manuel){majEtat='cherche';render()}
  try{const r=await fetch('app.js?verif='+Date.now(),{cache:'no-store'});if(!r.ok)throw new Error(r.status);
    const m=/const VERSION='([^']+)'/.exec(await r.text());if(!m)throw new Error('version');
    majDispo=m[1]!==VERSION?m[1]:null;majEtat=majDispo?'dispo':'ajour'}
  catch(e){majEtat=manuel?'erreur':majEtat}
  majCours=false;render()}
// Recharge l'appli en allant chercher les fichiers à jour (jamais tout seul : seulement sur un bouton)
async function majApp(){
  majEtat='charge';render();await flushAll().catch(()=>{});
  const v=majDispo||VERSION;
  await Promise.all(['./','index.html','app.js?v='+v,'style.css?v='+v,'config.js?v='+v].map(u=>fetch(u,{cache:'reload'}).catch(()=>{})));
  const u=new URL(location.href);u.searchParams.set('maj',Date.now());location.replace(u.toString())}
const bandeauMaj=()=>majDispo?`<div class="majb"><span><b>Nouvelle version de l’appli</b> disponible.</span><button class="go" data-act="maj">Mettre à jour</button></div>`:'';
// Apparence, gardée sur ce téléphone (appliquée aussi dès l'ouverture par index.html)
const APP=[['intro','Animation au lancement',[['','Oui'],['non','Non']]],['son','Son de l’animation',[['','Oui'],['non','Non']]],['theme','Thème',[['auto','Automatique'],['light','Clair'],['dark','Sombre']]],['taille','Taille du texte',[['','Normale'],['grand','Grande'],['tgrand','Très grande']]],['anim','Animations',[['','Oui'],['non','Non']]]];
function appliquerApparence(){const r=document.documentElement;APP.forEach(([k])=>{const v=ld(k)||'';if(v&&v!=='auto')r.dataset[k]=v;else delete r.dataset[k]})}
function viewRaz(){
  if(!(local&&moi)&&phase!=='ok')return'<p class="sub">Connecte-toi d’abord.</p>';
  const st=derniereRaz(),nbRaz=st?Object.values(S.g).filter(g=>g.horsRapports===st).length:0;
  const annul=st?`<p class="leg">Dernière remise à zéro le ${fjour(st)} à ${fheure(st)} (${nbRaz} grille${nbRaz>1?'s':''}).</p><div class="row"><button data-act="razundo">Annuler la dernière remise à zéro</button></div>`:'';
  if(!raz)return`<p class="sub">Pour repartir de zéro après des essais : les grilles choisies ne comptent plus dans les Bilans (bilan, saison, équilibre, limite). <b>Rien n’est effacé</b> : elles restent dans « Mes jeux », et tu peux annuler.</p>
    <div class="row"><button class="danger" data-act="razopen">Remettre les rapports à zéro…</button></div>${annul}`;
  const L=enRapports().filter(g=>compteGrille(g).joue);
  return`<p class="sub">Coche les grilles qui ne doivent <b>plus</b> compter (décoche une vraie grille que tu joues, par exemple celle de ce soir).</p>
  ${L.length?`<div class="razl">${L.map(g=>`<label class="razi"><input type="checkbox" data-raz="${esc(g.id)}"${raz.sel.has(g.id)?' checked':''}><span>${gname(g)} · ${g.cloture?fjour(g.cloture):fdate(g.date)} · ${eur(compteGrille(g).mise)}</span></label>`).join('')}</div>`:'<p class="empty">Aucune grille comptée dans les Bilans.</p>'}
  <div class="row"><button class="danger" data-act="razok"${raz.sel.size?'':' disabled'}>Oui, ne plus compter ${raz.sel.size} grille${raz.sel.size>1?'s':''}</button><button data-act="razno">Annuler</button></div>`;
}
function viewParam(){
  const v=k=>ld(k)||(k==='theme'?'auto':'');
  const etat={cherche:'<p class="leg">Recherche en cours…</p>',ajour:'<p class="ok2">✓ L’appli est à jour.</p>',erreur:'<p class="alerte">Impossible de vérifier (pas de connexion ?). Tu peux quand même recharger l’appli.</p>',dispo:`<p class="ok2"><b>Nouvelle version disponible</b> (${esc(majDispo)}).</p>`,charge:'<p class="leg">Mise à jour…</p>'}[majEtat]||'';
  const quand=meta&&meta.at?`${fjour(meta.at)} à ${fheure(meta.at)}`:'';
  const robot=local?'<p class="leg">Aperçu : pas de récupération automatique ici.</p>':meta?(meta.ok?`<p class="leg">Dernière récupération sur le site FDJ : <b>${quand}</b>.</p>`:`<p class="alerte"><b>Dernière récupération échouée</b> (${quand}) : ${esc(meta.message||'raison inconnue')}.</p>`):'<p class="leg">Pas encore d’information du robot.</p>';
  const compte=local?`<p class="sub">Mode aperçu (essai) : rien n’est enregistré.</p>${CFG.FIREBASE?`<div class="row"><a class="btn go" href="${esc(vraieAdresse())}">Ouvrir la vraie appli</a></div>`:''}`
    :usr?`<p class="sub">Connecté${moi?' : <b>'+pname(moi)+'</b>':''}${usr.email?' ('+esc(usr.email)+')':''}.</p><p class="leg">Le nom est lié à l’adresse Google : impossible de passer de Tani à Julien ou l’inverse. Pour changer de compte : « Se déconnecter », puis « Se connecter avec Google » avec l’autre compte.</p><div class="row"><button data-act="logout">Se déconnecter</button></div>`:'<p class="sub">Pas connecté.</p><div class="row"><button class="go" data-act="login">Se connecter avec Google</button></div>';
  return bandeauApercu()+`<div class="card par"><h2>Mise à jour de l’appli</h2>
  <p class="sub">Version installée : <b>${VERSION}</b>. L’appli vérifie toute seule à l’ouverture et te propose de la mettre à jour (bandeau en haut). Si ça ne marche pas, fais-le ici.</p>${etat}
  <div class="row"><button data-act="chmaj"${majCours?' disabled':''}>Rechercher une mise à jour</button><button class="go" data-act="maj">${majDispo?'Mettre à jour maintenant':'Recharger l’appli'}</button></div>
  <p class="leg">« Recharger » va chercher les derniers fichiers sur internet, puis rouvre l’appli. Tes grilles ne sont pas touchées (elles sont dans la base).</p></div>
  <div class="card par"><h2>Grilles de la FDJ</h2>${robot}${local?'':resumeGrilles()}
  <p class="sub">Le robot lit les grilles sur le site de la FDJ <b>une fois par jour, vers 6 h 30 du matin</b> (7 h 30 en été ; GitHub le lance parfois avec du retard) et les met dans Préparer. Une grille publiée par la FDJ dans la journée n’arrive que le lendemain matin : pour l’avoir tout de suite, lance le robot à la main (lien ci-dessous) ou ajoute la grille à la main.</p>
  <div class="row"><button data-act="relire"${local?' disabled':''}>Relire les grilles maintenant</button></div>
  <p class="leg">« Relire » recharge ce que le robot a déjà récupéré. L’appli ne peut pas lancer le robot elle-même (il faudrait mettre une clé secrète dans la page, que tout le monde pourrait lire). Pour le lancer à la main : <a href="${DEPOT}" target="_blank" rel="noopener">page du robot sur GitHub</a> → « Run workflow » → « Run workflow » (connecté à GitHub). Une grille manquante peut aussi être ajoutée à la main dans « Préparer ».</p></div>
  <div class="card par"><h2>Apparence</h2><p class="sub">Réglée pour ce téléphone seulement.</p>
  ${APP.map(([k,t,o])=>`<div class="parl"><span>${t}</span><div class="choix">${o.map(([x,l])=>`<button data-app="${k}" data-v="${x}" aria-pressed="${v(k)===x}">${l}</button>`).join('')}</div></div>`).join('')}<div class="row"><button data-act="appdef">Remettre l’apparence par défaut</button></div></div>
  <div class="card par"><h2>Remise à zéro des rapports</h2>${viewRaz()}</div>
  <div class="card par"><h2>Compte</h2>${compte}</div>`+((local&&moi)||phase==='ok'?viewSecours():'')+`<p class="leg" style="text-align:center;margin-top:16px">Loto Foot · version ${VERSION}</p>`;
}

// Ce que le téléphone a reçu : avertit si les grilles ne viennent que de sa mémoire (pas de connexion à la base)
const etatGrilles=()=>!local&&gCache?`<div class="alerte"><b>Grilles pas à jour</b> : le téléphone n’arrive pas à joindre la base, il montre les grilles gardées en mémoire. Vérifie ta connexion internet, puis Paramètres → « Relire les grilles maintenant » ou « Recharger l’appli ».</div>`:'';
function resumeGrilles(){
  const av=grids().filter(g=>!passee(g)),der=av[av.length-1],ch=av.filter(g=>g.choisie!==false).length;
  return`<p class="leg">Sur ce téléphone : <b>${av.length}</b> grille${av.length>1?'s':''} à venir${ch?' (dont '+ch+' déjà choisies)':''}${der?', la plus lointaine : '+gname(der)+' ('+(der.cloture?fjour(der.cloture):fdate(der.date))+')':''}${gRecu?' · reçues à '+gRecu.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+(gCache?' depuis la <b>mémoire du téléphone</b> (pas de connexion à la base)':' depuis la base'):''}.</p>`}

/* ---------- Bilans (ancien onglet « Rapports ») ---------- */
let CUM=[];
function viewRap(){
  const gs=enRapports(),fin=gs.filter(g=>resOf(g).every(Boolean));
  // 01/01/2027 : tout est à deux (« les pertes et les gains c'est à deux, et les jeux pareil ») : un seul total, d'après compteGrille
  // (grilles jouées ensemble + Loto Flash, dès qu'ils sont marqués joués dans « À jouer »). On garde seulement qui a payé quoi.
  const pay={TANI:0,JULIEN:0};let spC=0,gaC=0,spF=0,gaF=0,cum=0;CUM=[];
  gs.forEach(g=>{const X=compteGrille(g);if(!X.joue)return;spC+=X.ens.mise;gaC+=X.ens.gain;spF+=X.fl.mise;gaF+=X.fl.gain;pay.TANI+=X.paye.TANI;pay.JULIEN+=X.paye.JULIEN;
    cum+=X.gain-X.mise;CUM.push({l:(g.numero?'n°'+g.numero:fdate(g.date)),v:cum})});
  const tot=spC+spF,gain=gaC+gaF,bil=gain-tot,mx=Math.max(pay.TANI,pay.JULIEN,1);
  const title=CUM.length?`${sgn(bil)} au total sur ${CUM.length} grille${CUM.length>1?'s':''}`:'Rien de joué pour l’instant';
  const brk=[['Grilles jouées ensemble',spC,gaC],['Loto Flash',spF,gaF]];
  const haut=`<div class="card tot"><p class="sub" style="margin:0 0 8px">Tout ce que vous avez joué à la FDJ (grilles jouées ensemble et flash, dès qu’ils sont marqués joués dans « À jouer »)</p>
    <div class="kp tk3"><div class="k"><span>Misé au total</span><strong>${eur(tot)}</strong></div><div class="k"><span>Gagné au total</span><strong>${eur(gain)}</strong></div><div class="k"><span>Bilan</span><strong class="${tot||gain?(bil>=0?'pos':'neg'):''}">${tot||gain?sgn(bil):'–'}</strong></div></div>
    ${CUM.length?`<p class="leg" style="margin:8px 0 0">${CUM.length} Loto${CUM.length>1?'s':''} joué${CUM.length>1?'s':''}. Les gains d’un Loto comptent quand tous ses résultats sont là.</p>`:''}</div>`;
  const hero=`<div class="card hero"><div><p class="sub" style="margin:0 0 6px">Ensemble : gains et pertes partagés</p><h2 style="font-size:clamp(28px,4vw,40px)" class="${CUM.length?(bil>=0?'pos':'neg'):''}">${title}</h2>
    <h3 style="font-size:20px;margin-top:18px">Qui a payé</h3><p class="sub" style="margin:0 0 6px">${equiTxt(equilibre())}</p><div class="bars">${ME.map(p=>`<div class="bar" style="--x:${p.c}"><span>${p.n}</span><span class="tk"><i style="width:${(pay[p.k]/mx*100).toFixed(1)}%"></i></span><span>${eur(pay[p.k])}</span></div>`).join('')}</div>
    <p class="sub">« Moitié chacun » compte pour moitié à chacun. Gains et pertes sont communs : ceci sert seulement à équilibrer qui paie.</p>
    <div class="scroll"><table style="margin-top:8px"><thead><tr><th>Poste</th><th>Dépensé</th><th>Gagné</th><th>Bilan</th></tr></thead><tbody>${brk.map(([n,s,g])=>`<tr><td>${n}</td><td>${eur(s)}</td><td>${eur(g)}</td><td class="${g-s>=0?'pos':'neg'}">${s||g?sgn(g-s):'–'}</td></tr>`).join('')}</tbody></table></div></div>
    <div><p class="sub" style="margin:0 0 6px">Bilan cumulé, grille après grille</p>${CUM.length>1?'<div class="fig" id="cumfig"><svg id="cum" role="img" aria-label="Bilan cumulé"></svg></div>':'<p class="empty">La courbe apparaît à partir de deux grilles jouées.</p>'}</div></div>`;
  const per=ME.map(p=>{const L=fin.map(g=>({g,s:stats(g,p.k)})).filter(x=>x.s.done),o=other(p.k);
    let won=0,tie=0,kept=0,kn=0;L.forEach(({g,s})=>{const os=stats(g,o);if(os.done){if(s.hits>os.hits)won++;else if(s.hits===os.hits)tie++}const cm=picks(g.id,'COMMUNE');s.c.forEach((x,i)=>{if(x&&cm[i]){kn+=x.length;kept+=[...x].filter(z=>cm[i].includes(z)).length}})});
    // Les formules n'ont pas le même nombre de matchs : on compare des taux de bons (bons / matchs).
    const mbx=L.reduce((a,x)=>!a||x.s.hits/x.s.n>a.s.hits/a.s.n?x:a,null),mb=mbx&&mbx.s;
    const avg=L.length?L.reduce((a,x)=>a+x.s.hits/x.s.n,0)/L.length:0,ga=L.reduce((a,x)=>a+x.s.gain,0),mi=L.reduce((a,x)=>a+x.s.mise,0);
    return`<div class="card" style="border-top:5px solid ${p.c}"><p class="sub" style="margin:0">Ses pronos (qui est le meilleur ?)</p><h2 style="font-size:32px;color:${p.c}">${p.n}</h2>
    ${L.length?`<div class="big" style="margin-top:8px">${pct(avg)}<small> de bons en moyenne</small></div>`:'<p class="empty">Pronos perso : rien tant qu’une grille dévoilée n’a pas tous ses résultats.</p>'}
    <div class="st">${L.length?`<div><span>Grilles notées</span><b>${L.length}</b></div><div><span>Meilleur résultat de ses pronos</span><b>${mb.hits} bons sur ${mb.n}</b><small>${gname(mbx.g)}</small></div>
    <div><span>Duels gagnés</span><b>${won} sur ${L.length}${tie?` (${tie} égalité${tie>1?'s':''})`:''}</b></div><div><span>Signes gardés en commune</span><b>${kn?pct(kept/kn):'–'}</b></div>
    <div><span>Sa grille aurait coûté</span><b>${eur(mi)}</b></div><div><span>Et rapporté</span><b class="${ga-mi>=0?'pos':'neg'}">${eur(ga)}</b></div>`:''}
</div>
    <p class="sub">« Meilleur résultat de ses pronos » : sur toutes les grilles terminées, le plus grand nombre de matchs qu’il a trouvés avec sa grille perso (celle qu’il remplit avant la grille commune), jouée ou non. Ex. « 7 bons sur 8 » = 7 matchs justes sur 8.${L.length?' « Aurait rapporté » : gains de sa grille perso si elle avait été jouée.':''}</p></div>`}).join('');
  const tab=fin.length?`<div class="scroll"><table><thead><tr><th>Grille</th><th>Tani</th><th>Julien</th><th>Commune</th><th>Dépensé</th><th>Gagné</th><th>Bilan</th></tr></thead><tbody>${fin.slice().reverse().map(g=>{const t=stats(g,'TANI'),j=stats(g,'JULIEN'),c=stats(g,'COMMUNE'),pj=played(g),m=Math.max(t.done?t.hits:-1,j.done?j.hits:-1);
    const cel=(x,col)=>x.done?`<span style="color:${col};font-weight:${x.hits===m?700:400}">${x.hits}/${x.n}</span>`:'–';const X=compteGrille(g),s=X.mise,ga=X.gain;
    return`<tr><td>${gname(g)} · ${fdate(g.date)}</td><td>${cel(t,'var(--t)')}</td><td>${cel(j,'var(--j)')}</td><td>${c.done?c.hits+'/'+c.n:'–'}</td><td>${eur(s)}</td><td>${eur(ga)}</td><td class="${ga-s>=0?'pos':'neg'}">${s||ga?sgn(ga-s):'–'}</td></tr>`}).join('')}</tbody></table></div>`:'<p class="empty">Aucune grille terminée.</p>';
  return bandeauApercu()+haut+hero+viewSaison()+`<div class="two">${per}</div><div class="card" style="margin-top:16px"><h2 style="font-size:28px;margin-bottom:8px">Grille par grille</h2>${tab}</div>`;
}
function viewSaison(){
  const k=saisonDe(today()),b=bilanSaison(k),lim=limiteSaison(),pc=lim?Math.min(100,b.mise/lim*100):0;
  const autres=[...new Set(enRapports().map(g=>saisonDe(g.date)).filter(x=>x&&x!==k))].sort().reverse().map(x=>({k:x,...bilanSaison(x)})).filter(x=>x.n);
  return`<div class="card" style="margin-top:16px"><h2 style="font-size:28px">Saison ${saisonNom(k)}</h2><p class="sub">Du 1er juillet au 30 juin, d’après le jour de clôture des grilles.</p>
  <div class="kp"><div class="k"><span>Misé</span><strong>${eur(b.mise)}</strong></div><div class="k"><span>Gagné</span><strong>${eur(b.gain)}</strong></div><div class="k"><span>Bilan</span><strong class="${b.gain-b.mise>=0?'pos':'neg'}">${sgn(b.gain-b.mise)}</strong></div></div>
  ${lim?`<div class="bars"><div class="bar" style="--x:${b.mise>lim?'var(--ko)':'var(--co)'}"><span>Limite</span><span class="tk"><i style="width:${pc.toFixed(1)}%"></i></span><span>${eur(b.mise)} / ${eur(lim)}</span></div></div>
  <p class="${b.mise>lim?'alerte':'sub'}">${b.mise>lim?`<b>Limite dépassée de ${eur(b.mise-lim)}.</b>`:`Il reste ${eur(lim-b.mise)} à miser cette saison.`}</p>`:''}
  <div class="fl"><label>Limite de mise pour la saison (€, vide = pas de limite)<input id="lim" inputmode="decimal" value="${lim||''}" placeholder="ex. 300"></label></div>
  ${reglErr?'<p class="alerte">La limite ne peut pas être lue : les règles Firebase doivent être mises à jour (voir les explications de Claude).</p>':''}
  <p class="leg">La limite est commune à Tani et Julien. Elle ne bloque rien : l’appli prévient à partir de 80 %.</p>
  ${autres.length?`<div class="scroll"><table style="min-width:0"><thead><tr><th>Saison</th><th>Grilles</th><th>Misé</th><th>Gagné</th><th>Bilan</th></tr></thead><tbody>${autres.map(x=>`<tr><td>${saisonNom(x.k)}</td><td>${x.n}</td><td>${eur(x.mise)}</td><td>${eur(x.gain)}</td><td class="${x.gain-x.mise>=0?'pos':'neg'}">${sgn(x.gain-x.mise)}</td></tr>`).join('')}</tbody></table></div>`:''}</div>`;
}
const viewSecours=()=>`<div class="card par"><h2>Copie de secours</h2><p class="sub">Télécharge toutes vos grilles, pronos visibles, validations, flash et réglages dans un fichier (format JSON), à garder où tu veux. La grille perso de l’autre n’y est que si elle est déjà dévoilée.</p><div class="row"><button data-act="secours">Télécharger la copie de secours</button></div></div>`;
function copieSecours(){
  const pr={};Object.keys(S.p).forEach(k=>{if(S.p[k]&&S.p[k]!==HID)pr[k]=S.p[k]});
  const o={app:'loto-foot',version:1,le:new Date().toISOString(),par:pname(moi),grilles:S.g,pronos:pr,valid:S.v,flash:S.f,reglages:reglages||{}};
  const nom='loto-foot-copie-'+today()+'.json',txt=JSON.stringify(o,null,1),blob=new Blob([txt],{type:'application/json'});
  let fichier=null;try{fichier=new File([blob],nom,{type:'application/json'})}catch(e){}
  if(fichier&&/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)&&navigator.canShare&&navigator.canShare({files:[fichier]})){navigator.share({files:[fichier],title:nom}).catch(()=>{});return}
  const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=nom;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);flash('Copie de secours téléchargée.');
}
function drawCum(){
  const s=document.getElementById('cum');if(!s||CUM.length<2)return;const W=s.clientWidth,H=s.clientHeight;if(!W||!H)return;
  const pl=68,pr=16,pt=14,pb=30,vs=CUM.map(x=>x.v),lo=Math.min(0,...vs),hi=Math.max(0,...vs),sp=hi-lo||1;
  const X=i=>pl+i*(W-pl-pr)/(CUM.length-1),Y=v=>pt+(hi-v)/sp*(H-pt-pb);
  const pts=CUM.map((x,i)=>X(i).toFixed(1)+','+Y(x.v).toFixed(1)).join(' '),last=CUM[CUM.length-1].v,col=last>=0?'var(--ok)':'var(--ko)',step=Math.ceil(CUM.length/(W<520?4:8));
  s.innerHTML=`<line x1="${pl}" x2="${W-pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--mut)" stroke-dasharray="4 4"/>
  ${hi>0?`<text x="${pl-8}" y="${Y(hi)+4}" text-anchor="end" font-size="12" fill="var(--mut)">${esc(eur(hi))}</text>`:''}${lo<0?`<text x="${pl-8}" y="${Y(lo)+4}" text-anchor="end" font-size="12" fill="var(--mut)">${esc(sgn(lo))}</text>`:''}<text x="${pl-8}" y="${Y(0)+4}" text-anchor="end" font-size="12" fill="var(--mut)">0</text>
  <polyline points="${pts}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>
  ${CUM.map((x,i)=>`<circle cx="${X(i)}" cy="${Y(x.v)}" r="4" fill="${col}"/>${i%step===0||i===CUM.length-1?`<text x="${X(i)}" y="${H-8}" text-anchor="${i===0?'start':i===CUM.length-1?'end':'middle'}" font-size="12" fill="var(--mut)">${esc(x.l)}</text>`:''}`).join('')}`;
}

/* ---------- Actions ---------- */
// Ouvre une grille : dans l'onglet où l'on est si elle y est, sinon Préparer (pas encore jouée) ou Mes jeux
function ouvrir(id){const g=S.g[id];if(!g)return;const r=route(),gg=G(id);sel=id;creating=false;confirmDel=false;flEdit=null;
  const t=r==='jeux'&&enJeux(gg)?'jeux':(r==='prep'||r==='pgrille')&&enPrep(gg)?'prep':enPrep(gg)&&!enJeux(gg)?'prep':enJeux(gg)?'jeux':'prep';
  sv(t==='jeux'?'selJ':'selP',id);const h=t==='jeux'?'#jeux':'#grille';if(location.hash!==h)location.hash=h;else render()}
// Grilles jouées ensemble : toute modification annule « jouées » (comme les flash repassent en brouillon)
/* Revenir en arrière (31/12/2026, l'utilisateur : « remets comme avant, ou ajoute un bouton retour en arrière ») : avant chaque
   modification des grilles jouées ensemble, l'état précédent (grilles, payeur, « pas jouée ») est gardé dans grilles.ensHisto
   (10 derniers). « Revenir en arrière » le remet tel quel. */
const propre=E=>E.map(l=>({c:l.c,...(l.mode?{mode:l.mode}:{}),...(l.pr?{pr:l.pr}:{})}));
function setEns(id,E,etait,quoi){const g=S.g[id]||{},avant={l:propre(ensOf({id,...g})),payeur:g.payeur||'',nonJouee:!!g.nonJouee,at:Date.now(),quoi:quoi||''};
  const H=(Array.isArray(g.ensHisto)?g.ensHisto:[]).concat([avant]).slice(-10);
  const p={ensemble:E,choisie:true,ensHisto:H};if(etait||g.nonJouee)Object.assign(p,{payeur:'',nonJouee:null});setGrid(id,p)}
const histoEns=g=>Array.isArray(g.ensHisto)?g.ensHisto:[];
let ensVider=null;
function ctrlEns(g){const H=histoEns(g),d=H[H.length-1],id=esc(g.id),nE=ensOf(g).length;
  const prix=prixOf(g),mAv=d?d.l.reduce((a,l)=>a+(Array.isArray(l.c)?l.c.reduce((x,v)=>x*(v?v.length:1),1):0),0)*prix:0;
  const ret=d?`<button data-act="ensundo" data-g="${id}">↩ Revenir en arrière${d.quoi?` (annuler : ${esc(d.quoi)})`:''} → ${d.l.length?`${d.l.length} grille${d.l.length>1?'s':''} · ${eur(mAv)}`:'aucune grille ajoutée'}</button>`:'';
  const vid=nE?(ensVider===g.id?`<span>Retirer les ${nE} grille${nE>1?'s':''} ajoutée${nE>1?'s':''} (${eur(ensStats(g).reduce((a,s)=>a+s.mise,0))}) ? On pourra revenir en arrière.</span><button class="danger" data-act="ensvidok" data-g="${id}">Oui, retirer</button><button data-act="ensvidno">Non</button>`:`<button data-act="ensvid" data-g="${id}">Retirer les grilles ajoutées</button>`):'';
  return ret||vid?`<div class="row">${ret}${vid}</div>`:''}
function setGrid(id,patch){S.g[id]={...S.g[id],...patch};save('grilles/'+id,patch,true);render()}
function setPick(k,c){const key=sel+'_'+k,d={g:sel,j:k,c};S.p[key]=d;save('pronos/'+key,d);render()}
// Écrit les Loto Flash à deux de la grille (tout l'objet : une écriture « merge » de Firestore garderait sinon les anciens champs).
function ecrireFlash(gid,F,lignes,info,prix,etat,payeur){const I=info||F.info;
  setGrid(gid,{flashC:{prix:prix??F.prix,lignes:lignes.map((c,i)=>{const o={c},x=I[i];if(x&&x.mode){o.mode=x.mode;if(x.pr)o.pr=x.pr}return o}),
    etat:etat||'brouillon',payeur:payeur||'',joueLe:etat==='joue'?Date.now():0,par:moi,maj:Date.now()}})}
// Toute modification des lignes (ajout, scan, case, suppression, prix) les remet « pas jouées » : à re-marquer dans « À jouer ».
function setFlash(lignes,prix,info){ecrireFlash(sel,flashOf(sel),lignes,info,prix,'brouillon','')}
const num=v=>{const n=parseFloat(String(v).replace(',','.').replace(/\s/g,''));return isFinite(n)&&n>=0?n:null};
/* Valider (30/12/2026, l'utilisateur : « je veux mon bouton Valider, que ça bloque, et pouvoir modifier si jamais ») : on peut
   remplir ses cases (onglet Pronos) OU ses pourcentages. Un match sans case prend le ou les signes qui ont le plus de % (égalité :
   les signes à égalité, donc un double ou un triple) : c'est ta grille perso, verrouillée par la validation comme avant
   (règles Firebase inchangées). Les pourcentages sont verrouillés aussi (dans l'appli). « Modifier » = annuler sa validation,
   possible tant que l'autre n'a pas validé (une fois les deux validés, les grilles sont dévoilées : plus de modification). */
const favoris=x=>{const v=SG.map(s=>+x[s]||0),m=Math.max(...v);return m>0?SG.filter((s,i)=>v[i]===m).join(''):''};
function pronoAValider(g,m){const A=ppDe(g.id,moi);
  if((m||methodeDe(g,moi))==='pct')return Array.from({length:nOf(g)},(_,i)=>{const x=pct1(A&&A[i]);return x?favoris(x):''});
  return(picks(g.id,moi)||Array(nOf(g)).fill('')).slice()}
// grille validée qui ne suit pas les pourcentages (validée avant le 01/01/2027, ou cases cochées en plus des %)
function ecartPct(g){if(methodeDe(g,moi)!=='pct'||!validated(g.id,moi))return[];const c=picks(g.id,moi)||[],f=pronoAValider(g),M=Array.isArray(g.matchs)?g.matchs:[];
  return f.map((v,i)=>v&&c[i]&&v!==c[i]?{i,c:c[i],v,m:M[i]||{}}:null).filter(Boolean)}
// 02/01/2027 : l'onglet où l'on valide décide (Pronos = les cases, Pourcent. = les pourcentages) ; plus de choix à part.
async function valider(m){
  const g={id:sel,...S.g[sel]};if(validated(sel,moi))return;m=m==='pct'?'pct':'cases';const c=pronoAValider(g,m);if(c.some(v=>!v))return;
  const key=sel+'_'+moi;if((S.f[key]||{}).methode!==m){const d={...(S.f[key]||{g:sel,j:moi,lignes:[]}),methode:m};S.f[key]=d;save('flash/'+key,d)}
  const av=picks(sel,moi)||[];if(c.some((v,i)=>v!==av[i]))setPick(moi,c);
  await flushAll();
  try{await db.set('valid/'+sel+'_'+moi,{at:Date.now()});flash('Pronos validés.')}catch(e){flash(msgErr(e))}
}
async function supprimer(id){
  // la grille d'abord : les règles n'autorisent le ménage (pronos, validations, flash) qu'une fois la grille partie
  Object.keys(PEND).forEach(p=>{if(p.endsWith('/'+id)||p.includes('/'+id+'_')){clearTimeout(T[p]);delete T[p];delete PEND[p]}});
  try{await db.del('grilles/'+id)}catch(e){flash(msgErr(e));return}
  P.forEach(p=>del('pronos/'+id+'_'+p.k));ME.forEach(p=>{del('valid/'+id+'_'+p.k);del('flash/'+id+'_'+p.k)});
}
function exemple(){
  const C=(CFG.CLUBS_LIGUE2||[]).map(c=>c.nom);const d=new Date();d.setDate(d.getDate()+3);const dt=ymd(d),id='lf8-'+dt;
  const matchs=Array.from({length:8},(_,i)=>({d:C[2*i]||'Équipe '+(2*i+1),e:C[2*i+1]||'Équipe '+(2*i+2)}));
  const doc={formule:'lf8',numero:'',date:dt,heure:'',matchs,res:Array(8).fill(''),prix:CFG.PRIX_DEFAUT||1,rapports:{},payeur:'',choisie:true,exemple:true};
  S.g[id]=doc;db.set('grilles/'+id,doc);sel=id;sv('selP',id);if(location.hash!=='#grille')location.hash='#grille';else render();
}
// Aperçu seulement : des grilles fictives dans « Grilles à venir », pour voir l'écran sans le robot.
function exemplesCat(){
  const C=(CFG.CLUBS_LIGUE2||[]).map(c=>c.nom),d=new Date();
  ['lf7','lf12','lf15'].forEach((k,x)=>{const f=FORM[k];if(!f)return;const j=new Date(d);j.setDate(j.getDate()+2+x);const dt=ymd(j),id=k+'-'+dt;
    const matchs=Array.from({length:f.n},(_,i)=>i<4?{d:C[(2*i+x)%C.length],e:C[(2*i+1+x)%C.length]}:{d:'Équipe '+(2*i+1),e:'Équipe '+(2*i+2)});
    db.set('grilles/'+id,{formule:k,numero:String(100+x),date:dt,heure:'19h55',matchs,res:Array(f.n).fill(''),prix:CFG.PRIX_DEFAUT||1,rapports:{},payeur:'',choisie:false,exemple:true})});
}
document.addEventListener('click',e=>{
  {const sm=e.target.closest&&e.target.closest('details[data-rapo] > summary');if(sm)rapOuvert=!sm.parentElement.open}
  const b=e.target.closest('button');if(!b)return;const ds=b.dataset;
  if(ds.claim){claim(ds.claim);return}
  if(ds.catf!==undefined){catF=ds.catf;sv('catF',catF);render();return}
  if(ds.jouer){const id=ds.jouer;if(!S.g[id])return;setGrid(id,{choisie:true});sel=id;sv('selP',id);creating=false;vue='pronos';sv('vue',vue);flash('Grille ajoutée : à toi de faire tes pronos.');location.hash='#grille';return}
  if(ds.me&&local){if(ds.me===moi)return;flushAll().then(()=>{moi=ds.me;sv('moi',moi);db.setUser(moi);startData()});return}
  if(ds.ppsrc){ppSrc=ds.ppsrc;ppRes=null;render();return}
  if(ds.vue){vue=ds.vue;sv('vue',vue);flEdit=null;render();return}
  if(ds.sel){ouvrir(ds.sel);return}
  if(ds.prep){if(ds.pv){vue=ds.pv;sv('vue',vue)}sel=ds.prep;sv('selP',sel);creating=false;flEdit=null;location.hash='#grille';render();return}
  if(ds.aj&&ds.g&&S.g[ds.g]){const id=ds.g,g=G(id),k=ds.aj;
    if(k==='cpay'){if(!stats(g,'COMMUNE').full&&!ensOf(g).length)return;setGrid(id,{payeur:ds.v,nonJouee:null});flash((ensTout(g).length>1?'Grilles jouées ensemble marquées jouées.':'Grille commune marquée jouée.')+(versJeux(G(id))?' Le Loto est maintenant dans « Mes jeux ».':''));return}
    if(k==='cnon'){setGrid(id,{payeur:'',nonJouee:true});return}
    if(k==='cann'){setGrid(id,{payeur:'',nonJouee:null});return}
    if(k==='fjoue'){etatFlash(id,'joue',ds.v);if(flashJoue(id))flash('Loto Flash marqués joués : '+eur(fstats(G(id)).mise)+', payés par '+payeurNom(ds.v)+'.'+(versJeux(G(id))?' Le Loto est maintenant dans « Mes jeux ».':''));return}
    if(k==='fnon'){etatFlash(id,'nonjoue');return}
    if(k==='fann'){etatFlash(id,'brouillon');return}
    return}
  if(ds.pick!==undefined&&sel){const k=ds.k;if(k===moi&&validated(sel,moi))return;if(k===moi)poserMethode(sel,'cases');if(k!==moi&&!(k==='COMMUNE'&&revealed(sel)))return;
    const i=+ds.pick,c=picks(sel,k);if(!c)return;let v=c[i];v=v.includes(ds.s)?v.replace(ds.s,''):v+ds.s;c[i]=SG.filter(x=>v.includes(x)).join('');setPick(k,c);return}
  if(ds.copy&&sel&&revealed(sel)){const c=picks(sel,ds.copy);if(c)setPick('COMMUNE',c);return}
  if(ds.res!==undefined&&sel){const i=+ds.res,res=resOf(G(sel));res[i]=res[i]===ds.s?'':ds.s;setGrid(sel,{res});return}
  if(ds.pay!==undefined&&sel){setGrid(sel,{payeur:ds.pay,nonJouee:ds.pay?null:true});return}
  if(ds.hr!==undefined&&(ds.g||sel)){const id=ds.g&&S.g[ds.g]?ds.g:sel;setGrid(id,{horsRapports:ds.hr==='1'?'manuel':null});return}
  if((ds.fl!==undefined||ds.flp||ds.fldel!==undefined)&&sel&&flashJoue(sel))return;
  if(ds.fl!==undefined&&sel){const li=+ds.fl,i=+ds.cell;flEdit=flEdit&&flEdit.li===li&&flEdit.i===i?null:{li,i};render();return}
  if(ds.flp&&sel&&flEdit){const L=flashOf(sel).lignes,l=L[flEdit.li];if(!l)return;let v=l[flEdit.i];v=v.includes(ds.flp)?v.replace(ds.flp,''):v+ds.flp;l[flEdit.i]=SG.filter(x=>v.includes(x)).join('');setFlash(L);return}
  if(ds.ensdel!==undefined&&sel){const g=G(sel),E=ensOf(g),etait=played(g);E.splice(+ds.ensdel,1);setEns(sel,E.map(l=>({c:l.c,...(l.mode?{mode:l.mode}:{}),...(l.pr?{pr:l.pr}:{})})),etait,'suppression d’une grille');flash('Grille supprimée des grilles jouées ensemble.'+(etait?' À re-marquer jouées dans « À jouer ».':''));return}
  if(ds.fldel!==undefined&&sel){const F=flashOf(sel);F.lignes.splice(+ds.fldel,1);F.info.splice(+ds.fldel,1);flEdit=null;setFlash(F.lignes,undefined,F.info);return}
  if(ds.app){const k=ds.app;if(!APP.some(x=>x[0]===k))return;if(ds.v&&ds.v!=='auto')sv(k,ds.v);else{try{localStorage.removeItem(k)}catch(e){}}appliquerApparence();render();return}
  const a=ds.act;
  if(a==='scanno'){scan=null;render();return}
  if(a==='scanok'&&scan&&scan.etat==='verif'&&scan.gid&&S.g[scan.gid]){const id=scan.gid;if(scan.lignes.some(c=>c.some(v=>!v)))return;
    if(S.g[id].choisie===false)setGrid(id,{choisie:true});sel=id;sv('sel',id);creating=false;flEdit=null;vue='flash';sv('vue',vue);
    const F=flashOf(id),vide=!F.lignes.length;scan.lignes.forEach(c=>{F.lignes.push(c.slice());F.info.push({mode:'pmu'})});const nb=scan.lignes.length;scan=null;
    setFlash(F.lignes,undefined,F.info);const pl=nb>1?'s':'';
    if(vide&&ds.v){etatFlash(id,'joue',ds.v);if(flashJoue(id))flash(nb+' ligne'+pl+' du ticket enregistrée'+pl+', jouée'+pl+' et payée'+pl+' par '+payeurNom(ds.v)+' : comptée'+pl+' dans les Bilans.');
      else flash(nb+' ligne'+pl+' enregistrée'+pl+', mais pas marquée'+pl+' jouée'+pl+' (ligne incomplète ou refusée par la FDJ) : vérifie dans Loto Flash.')}
    else flash(nb+' ligne'+pl+' du ticket ajoutée'+pl+' aux Loto Flash : vérifie, puis marquez-les joués dans « À jouer ».');
    if(location.hash!=='#grille')location.hash='#grille';window.scrollTo(0,0);render();return}
  if(a==='ensundo'&&ds.g&&S.g[ds.g]){const g=S.g[ds.g],H=histoEns(g).slice(),d=H.pop();if(!d)return;
    setGrid(ds.g,{ensemble:d.l||[],payeur:d.payeur||'',nonJouee:d.nonJouee?true:null,ensHisto:H});flash('Retour en arrière : '+((d.l||[]).length?(d.l.length+' grille'+(d.l.length>1?'s':'')+' remise'+(d.l.length>1?'s':'')):'plus aucune grille ajoutée')+'.');return}
  if(a==='ensvid'&&ds.g){ensVider=ds.g;render();return}
  if(a==='ensvidno'){ensVider=null;render();return}
  if(a==='ensvidok'&&ds.g&&S.g[ds.g]){ensVider=null;const g=G(ds.g);setEns(ds.g,[],played(g),'retrait de '+ensOf(g).length+' grille(s)');flash('Grilles ajoutées retirées. « Revenir en arrière » les remet.');return}
  if(a==='ppno'){ppRes=null;render();return}
  if(a==='pfraz'){SG.forEach(s=>ppF[s]={min:'',max:''});ppF.suite='';ppRes=null;render();return}
  if(a==='ppreg'&&sel&&ppRes&&ppRes.gid===sel){const av=ppRes.lignes.length,nc=ppRes.lignes.reduce((x,l)=>x+combLigne(l.c),0);ppRes.lignes=regrouper(ppRes.lignes,fOf(G(sel)));ppRes.reg=nc;
    flash(av+' grilles regroupées en '+ppRes.lignes.length+' : mêmes combinaisons, même mise.');render();return}
  if(a==='flmod'&&sel){etatFlash(sel,'brouillon');return}
  if(a==='razopen'){raz={sel:new Set(enRapports().filter(g=>compteGrille(g).joue).map(g=>g.id))};render();return}
  if(a==='razno'){raz=null;render();return}
  if(a==='razok'&&raz){const st=new Date().toISOString(),n=raz.sel.size;raz.sel.forEach(id=>{if(S.g[id]){S.g[id]={...S.g[id],horsRapports:st};save('grilles/'+id,{horsRapports:st},true)}});raz=null;render();flash(n?'Bilans remis à zéro ('+n+' grille'+(n>1?'s':'')+').':'Aucune grille choisie.');return}
  if(a==='razundo'){const st=derniereRaz();if(!st)return;let n=0;Object.keys(S.g).forEach(id=>{if(S.g[id].horsRapports===st){n++;S.g[id]={...S.g[id],horsRapports:null};save('grilles/'+id,{horsRapports:null},true)}});render();flash(n+' grille'+(n>1?'s':'')+' de nouveau dans les Bilans.');return}
  if(a==='appdef'){APP.forEach(([k])=>{try{localStorage.removeItem(k)}catch(e){}});appliquerApparence();render();flash('Apparence remise par défaut.');return}
  if(a==='ppcom'&&sel&&ppRes&&ppRes.gid===sel&&ppRes.mode==='commun'&&ppRes.lignes.length===1&&revealed(sel)){const c=ppRes.lignes[0].c.slice();ppRes=null;setPick('COMMUNE',c);flash('Grille commune remplie avec vos pourcentages en commun (onglet Pronos).');return}
  if((a==='ppreset'||a==='ppestim')&&sel&&validated(sel,moi))return;
  if(a==='ppreset'&&sel){const key=sel+'_'+moi;if(S.f[key]){const d={...S.f[key]};delete d.pp;if(d.methode==='pct')delete d.methode;S.f[key]=d;save('flash/'+key,d)}ppD=null;ppRes=null;render();return}
  if(a==='ppestim'&&sel){ppD=ppEstim(G(sel));ppRes=null;const key=sel+'_'+moi;S.f[key]={...(S.f[key]||{g:sel,j:moi,lignes:[]}),pp:ppD.map(x=>({...x}))};poserMethode(sel,'pct');save('flash/'+key,S.f[key]);render();return}
  if(a==='ppadd'&&sel&&ppRes&&ppRes.mode==='hasard'&&flashJoue(sel))return;
  if(a==='ppcalc'&&sel&&ppD){const g=G(sel);if(passee(g))return;const prix=flashOf(sel).prix,nb=Math.min(200,Math.floor(num(ppNb)||0)),type={d:ppDb,t:ppTr,cout:Math.pow(2,ppDb)*Math.pow(3,ppTr)*prix};
    if(!nb){document.getElementById('pperr').textContent='Indique le nombre de grilles.';return}
    const mode=srcDe(g),cm=stats(g,'COMMUNE'),deja=mode==='hasard'?flashOf(sel).lignes:ensOf(g).map(l=>l.c).concat(cm.full?[cm.c]:[]);if(mode==='moi'&&!nbJoueur(g,moi))return;
    const F=fActifs(ppF)?JSON.parse(JSON.stringify(ppF)):null,x=mode==='hasard'?grillesHasard(nOf(g),nb,ppDb,ppTr,deja,null,F):grillesPerso(mode==='commun'?ppCommun(g):ppMoi(g),nb,ppDb,ppTr,deja,F);
    // regroupées d'office quand c'est possible (demande de l'utilisateur, 30/12/2026) : mêmes combinaisons, même mise
    const L=regrouper(x.lignes,fOf(g)),nc=x.lignes.reduce((a,l)=>a+combLigne(l.c),0);
    const moins=x.lignes.filter(l=>l.c.filter(v=>v.length===2).length<ppDb||l.c.filter(v=>v.length===3).length<ppTr).length;
    ppRes={gid:sel,type,lignes:L,total:x.total||0,voulu:nb,mode,av:x.lignes.length,reg:L.length<x.lignes.length?nc:0,filtres:F?fTexte(F):'',moins};render();return}
  // 02/01/2027 : « tant que les deux n'ont pas validé leurs pronos, on ne peut pas jouer en commun »
  if(a==='ppadd'&&sel&&ppRes&&ppRes.mode!=='hasard'&&!revealed(sel)){flash('Validez tous les deux vos pronos d’abord : ensuite vous pourrez ajouter ces grilles aux grilles jouées ensemble.');return}
  if(a==='ppadd'&&sel&&ppRes&&ppRes.gid===sel&&ppRes.mode!=='hasard'){const g=G(sel),av=ensOf(g),nb=ppRes.lignes.length,etait=played(g),md=ppRes.mode==='commun'?'commun':'perso';
    const E=regrouper(av.map(l=>({c:l.c,...(l.mode?{mode:l.mode}:{}),...(l.pr?{pr:l.pr}:{})})).concat(ppRes.lignes.map(l=>({c:l.c.slice(),mode:md,...(l.pr?{pr:l.pr}:{})}))),fOf(g)).map(l=>({c:l.c,...(l.mode?{mode:l.mode}:{}),...(l.pr?{pr:l.pr}:{})}));ppRes=null;
    setEns(sel,E,etait,'ajout de '+nb+' grille'+(nb>1?'s':''));flash(nb+' grille'+(nb>1?'s':'')+' ajoutée'+(nb>1?'s':'')+' aux grilles jouées ensemble (onglet Pronos)'+(etait?' : à re-marquer jouées dans « À jouer ».':' : marquez-les jouées dans « À jouer ».'));return}
  if(a==='ensreg'&&sel){const g=G(sel),av=ensOf(g),R=regrouper(av.map(l=>({...l,c:l.c.slice()})),fOf(g));if(R.length===av.length)return;const etait=played(g);
    setEns(sel,R.map(l=>({c:l.c,...(l.mode?{mode:l.mode}:{}),...(l.pr?{pr:l.pr}:{})})),etait);flash(av.length+' grilles regroupées en '+R.length+' : mêmes combinaisons, même mise.'+(etait?' À re-marquer jouées dans « À jouer ».':''));return}
  if(a==='ppadd'&&sel&&ppRes&&ppRes.gid===sel){const F=flashOf(sel);ppRes.lignes.forEach(l=>{F.lignes.push(l.c.slice());F.info.push(ppRes.mode==='hasard'?{mode:'hasard'}:{mode:ppRes.mode==='commun'?'commun':'perso',pr:l.pr})});const nb=ppRes.lignes.length;ppRes=null;
    setFlash(F.lignes,undefined,F.info);flash(nb+' grille'+(nb>1?'s':'')+' ajoutée'+(nb>1?'s':'')+' aux Loto Flash : marquez-les joués dans « À jouer » quand ils sont joués.');return}
  if(a==='secours'){copieSecours();return}
  if(a==='chmaj'){chercherMaj(true);return}
  if(a==='maj'){majApp();return}
  if(a==='relire'&&!local&&moi){startData();flash('Grilles relues.');return}
  if(a==='login'){login();return}
  if(a==='logout'){flushAll().then(()=>auth.signOut());if(location.hash==='#parametres')location.hash='#preparer';return}
  if(a==='retry'){identifier();return}
  if(a==='flnext'){if(flEdit&&flEdit.i<nOf(G(sel))-1)flEdit={li:flEdit.li,i:flEdit.i+1};else flEdit=null;render();return}
  if(a==='valid'&&sel){valider(ds.m);return}
  if(a==='comunion'&&sel&&revealed(sel)){const g=G(sel),u=unionPronos(g),x=calc(u,g,prixOf(g));if(!x.full||!x.legal)return;setPick('COMMUNE',u);flash('Grille commune remplie avec vos deux grilles réunies ('+eur(x.mise)+') : elle est dans « À jouer ».');return}
  if(a==='unvalid'&&sel){const rv=revealed(sel);del('valid/'+sel+'_'+moi);if(rv)flash('Tes pronos sont de nouveau modifiables. Les deux grilles perso sont recachées jusqu’à ce que tu revalides.');return}
  if(a==='flreg'&&sel&&!flashJoue(sel)){const F=flashOf(sel),av=F.lignes.length,R=regrouper(F.lignes.map((c,i)=>({...(F.info[i]||{}),c})),fOf(G(sel)));if(R.length===av)return;
    flEdit=null;setFlash(R.map(x=>x.c),undefined,R.map(({c,...x})=>x));flash(av+' lignes regroupées en '+R.length+' : mêmes combinaisons, même mise.');return}
  if(a==='fladd'&&sel){const F=flashOf(sel);F.lignes.push(Array(nOf(G(sel))).fill(''));F.info.push({});flEdit={li:F.lignes.length-1,i:0};setFlash(F.lignes,undefined,F.info);return}
  if(a==='exemple'){exemple();return}
  if(a==='exemplescat'){exemplesCat();return}
  if(a==='new'){creating=true;draft={f:'lf8',num:'',date:today(),heure:'',m:[]};location.hash='#grille';render();return}
  if(a==='cancel'){creating=false;render();return}
  if(a==='del'){confirmDel=true;render();return}
  if(a==='delno'){confirmDel=false;render();return}
  if(a==='delok'){const id=sel;sel=null;confirmDel=false;flEdit=null;supprimer(id);if(location.hash==='#grille')location.hash='#preparer';return}
  if(a==='create'){const q=id=>document.getElementById(id),n=q('fn').value.trim(),dt=q('fd').value,err=q('ferr'),fo=q('ff').value,F=FORM[fo];
    const matchs=Array.from({length:F.n},(_,i)=>({d:q('fa'+i).value.trim(),e:q('fb'+i).value.trim()}));
    if(n&&!/^\d{1,5}$/.test(n)){err.textContent='Le numéro ne contient que des chiffres.';return}
    if(!dObj(dt)){err.textContent='Choisis le jour de clôture.';return}
    if(matchs.some(m=>!m.d||!m.e)){err.textContent='Il manque une équipe dans au moins un match.';return}
    const id=fo+'-'+dt;if(S.g[id]){err.textContent='Une grille '+F.nom+' existe déjà pour ce jour.';return}
    const doc={formule:fo,numero:n,date:dt,heure:q('fh').value.trim(),matchs,res:Array(F.n).fill(''),prix:CFG.PRIX_DEFAUT||1,rapports:{},payeur:'',choisie:true};
    S.g[id]=doc;db.set('grilles/'+id,doc).catch(e=>flash(msgErr(e)));sel=id;sv('sel',id);creating=false;draft=null;render()}
});
document.addEventListener('change',e=>{const t=e.target;
  if((t.id==='scanFile'||t.classList.contains('scanIn'))&&t.files&&t.files[0]){const f=t.files[0];t.value='';window.scrollTo(0,0);scanner(f);return}
  if(t.id==='scG'&&scan){scan.gid=t.value;render();return}
  if(t.dataset&&t.dataset.scl!==undefined&&scan&&scan.etat==='verif'){const j=+t.dataset.scl,i=+t.dataset.sci;scan.lignes[j][i]=t.value;scan.doutes[j][i]=false;render();return}
  if(t.dataset&&t.dataset.raz&&raz){if(t.checked)raz.sel.add(t.dataset.raz);else raz.sel.delete(t.dataset.raz);render();return}
  if(t.id==='ff'&&draft){lireForm();draft.f=FORM[t.value]?t.value:'lf8';render();return}
  if(t.id==='lim'){const v=t.value.trim()===''?0:num(t.value);if(v===null){flash('Montant non valide.');return}reglages={...(reglages||{}),limite:v};
    db.set('reglages/commun',{limite:v},{merge:true}).then(()=>flash(v?'Limite enregistrée.':'Limite retirée.'),e=>flash(e&&e.code==='permission-denied'?'Refusé : les règles Firebase doivent être mises à jour pour la limite.':'Échec de l’enregistrement, réessaie.'));render();return}
  if(t.id==='ppN'){const v=num(t.value);ppNb=v?String(Math.min(200,Math.floor(v))):'';ppRes=null;render();return}
  if(t.id==='ppB'){const v=num(t.value),c=Math.pow(2,ppDb)*Math.pow(3,ppTr)*flashOf(sel).prix;ppNb=v?String(Math.min(200,Math.floor(v/c+1e-9))):'';if(v&&v<c)flash('Mise trop petite : une grille coûte '+eur(c)+'.');ppRes=null;render();return}
  if(t.id==='ppTr'){ppTr=+t.value||0;ppRes=null;render();return}
  if(t.id==='ppDb'){ppDb=+t.value||0;ppRes=null;render();return}
  if(t.dataset&&t.dataset.pf&&sel){const g=G(sel),n=nOf(g),v=t.value.trim()===''?'':Math.round(num(t.value));
    if(v!==''&&(v===null||isNaN(v)||v<0||v>n)){flash('Un nombre entre 0 et '+n+'.');render();return}
    if(t.dataset.pf==='suite'){if(v===0){flash('Au moins 1.');render();return}ppF.suite=v;ppRes=null;render();return}
    const x=ppF[t.dataset.pf];x[t.dataset.b]=v;if(x.min!==''&&x.max!==''&&+x.min>+x.max)flash('Le minimum est plus grand que le maximum : aucune grille possible.');
    const mins=SG.reduce((a,s)=>a+(+ppF[s].min||0),0);if(mins>n)flash('Les minimums dépassent '+n+' matchs : aucune grille possible.');ppRes=null;render();return}
  if(t.dataset&&t.dataset.pp!==undefined&&sel&&ppD){if(validated(sel,moi)){render();return}if(t.value.trim()!=='')poserMethode(sel,'pct');const v=t.value.trim()===''?'':num(t.value);if(v===null||v>100){flash('Pourcentage entre 0 et 100.');render();return}
    ppD[+t.dataset.pp][t.dataset.s]=v;ppRes=null;const key=sel+'_'+moi,pp=ppD.map(x=>({...x})),d={...(S.f[key]||{g:sel,j:moi,lignes:[]}),pp};
    if(!ppSaisis(ppD))delete d.pp;S.f[key]=d;save('flash/'+key,S.f[key]);render();return} // document entier : ne pas écraser des lignes pas encore envoyées
  if(!sel||!S.g[sel])return;
  if(t.id==='fp'){const v=num(t.value);if(!v){flash('Prix non valide.');return}setFlash(flashOf(sel).lignes,v);return}
  if(t.id==='rn'){const v=t.value.trim();if(v&&!/^\d{1,5}$/.test(v)){flash('Numéro non valide.');return}setGrid(sel,{numero:v});return}
  if(t.id!=='rp'&&!t.dataset.rap)return;const v=num(t.value);if(t.value.trim()!==''&&v===null){flash('Montant non valide.');return}
  if(t.id==='rp'){setGrid(sel,{prix:v||CFG.PRIX_DEFAUT||1});return}
  // tous les rangs sont réécrits (les anciennes grilles avaient r8 / r7)
  const g=G(sel),rapports={};fOf(g).rangs.forEach(k=>rapports[k]=rapOf(g,k));rapports[t.dataset.rap]=v===null?'':v;setGrid(sel,{rapports})});
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});
window.addEventListener('beforeunload',()=>{flushAll()});

/* ---------- Démarrage ---------- */
const SDK='https://www.gstatic.com/firebasejs/10.14.1/';
const charger=src=>new Promise((ok,ko)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>ko(new Error(src));document.head.appendChild(s)});
async function fbStart(){
  local=false;phase='load';render();
  try{for(const f of['firebase-app-compat.js','firebase-auth-compat.js','firebase-firestore-compat.js'])await charger((window.__PRONO_SDK||SDK)+f)}
  catch(e){phase='erreur';render();return}
  firebase.initializeApp(CFG.FIREBASE);auth=firebase.auth();fsdb=firebase.firestore();
  if(window.__PRONO_EMU){auth.useEmulator('http://127.0.0.1:9099',{disableWarnings:true});fsdb.useEmulator('127.0.0.1',8080)}
  else fsdb.enablePersistence({synchronizeTabs:true}).catch(()=>{});
  db=firebaseDB(fsdb);
  auth.getRedirectResult().catch(e=>flash(loginErr(e)));
  auth.onAuthStateChanged(u=>{usr=u;stopData();moi=null;if(!u){phase='login';render();return}identifier()});
}
// « ?apercu » à la fin de l'adresse : mode aperçu (en mémoire) même quand Firebase est configuré.
appliquerApparence();
/* Animation de lancement. 11/12/2026 : « environ 5 secondes, sympa, stylé ». 16/12/2026 : « ajoute des sons, enlève les confettis,
   fais un truc plus réel ». À chaque ouverture (et par le QR code imprimé, « ?qr »). Vue de derrière le filet d'un but, stade la nuit :
   tribunes pleines, projecteurs qui s'allument, pelouse tondue en bandes, une frappe de loin qui finit au fond des filets (le filet se
   déforme), le public se lève, flashs des téléphones, l'écran géant affiche « BUT ! » puis « LOTO FOOT ». Tout est dessiné dans un
   <canvas> (aucune image ni marque). Sons fabriqués par le téléphone (Web Audio, aucun fichier) : ambiance, frappe, filet, clameur,
   sifflet. Les navigateurs (Safari surtout) interdisent le son avant une touche : bouton « Activer le son », qui relance l'animation
   avec le son. Sur iPhone, le bouton silencieux coupe aussi ce son. Une touche ailleurs passe l'animation.
   Pas d'animation si « Animation au lancement : Non », « Animations : Non » ou « réduire les animations » du téléphone ;
   pas de son si « Son de l'animation : Non ». */
function intro(o){
  o=o||{};const r=document.documentElement;
  if(window.__PRONO_NOINTRO||ld('intro')==='non'||r.dataset.anim==='non'||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
  const AC=window.AudioContext||window.webkitAudioContext,sonOk=!!AC&&ld('son')!=='non';
  const el=document.createElement('div');el.id='intro';el.setAttribute('aria-hidden','true');
  el.innerHTML=`<canvas class="in-cv"></canvas><div class="in-ecran"><span class="in-horloge">89:47</span><b class="in-but">BUT !</b><div class="in-t"><b class="in-titre">LOTO FOOT</b><small class="in-sous">Tani &amp; Julien</small></div></div>
  <div class="in-bas"><div class="in-barre"><i></i></div><p>Touche l’écran pour passer</p></div>`;
  document.body.appendChild(el);
  const cv=el.querySelector('canvas'),g=cv.getContext('2d'),ecran=el.querySelector('.in-ecran'),horloge=el.querySelector('.in-horloge'),barre=el.querySelector('.in-barre i');
  const W=Math.max(1,innerWidth),H=Math.max(1,innerHeight),dpr=Math.min(2,window.devicePixelRatio||1);
  cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
  ecran.style.top=Math.round(H*.115)+'px';
  // Caméra : 1,6 m de haut, derrière le filet (plan du filet à 2 m, ligne de but à 4 m)
  const K=1.1*H,yH=.3*H,HC=1.6,P=(X,Y,d)=>[W/2+K*X/d,yH+K*(HC-Y)/d];
  const DUREE=5,TK=.75,TI=1.8,X0=.15,Y0=1.25,NET=2,RB=.11; // départ de la frappe, impact, point d'impact (m)
  const rnd=(a,b)=>a+Math.random()*(b-a),cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  const toile=(w,h)=>{const c=document.createElement('canvas');c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);return[c,x]};

  // ---- Décor fixe : ciel, toit, panneaux, pelouse, lignes, but d'en face, barre transversale ----
  const [fond,f]=toile(W,H);
  const yToit=P(0,31,126)[1],yBase=P(0,0,111)[1];
  let gr=f.createLinearGradient(0,0,0,yBase);gr.addColorStop(0,'#03070e');gr.addColorStop(1,'#0b1522');f.fillStyle=gr;f.fillRect(0,0,W,yBase);
  f.fillStyle='#05080c';f.fillRect(0,yToit-H*.03,W,H*.035); // toit
  f.fillStyle='#10151c';f.fillRect(0,yToit,W,yBase-yToit); // béton des tribunes (sous le public)
  // anneau entre les deux tribunes, avec un ruban lumineux
  const yAn1=P(0,15.5,121)[1],yAn2=P(0,13.2,119)[1];f.fillStyle='#0a0e13';f.fillRect(0,yAn1,W,yAn2-yAn1);
  f.fillStyle='rgba(255,190,80,.55)';f.fillRect(0,yAn2-Math.max(1,(yAn2-yAn1)*.25),W,Math.max(1,(yAn2-yAn1)*.25));
  // pelouse : bord, puis bandes de tonte (5,25 m) entre les deux lignes de but
  f.fillStyle='#173f22';f.fillRect(0,yBase,W,H-yBase);
  const quad=(pts,c)=>{f.fillStyle=c;f.beginPath();pts.forEach(([X,d],i)=>{const p=P(X,0,d);i?f.lineTo(p[0],p[1]):f.moveTo(p[0],p[1])});f.closePath();f.fill()};
  quad([[-40,2.4],[40,2.4],[40,4],[-40,4]],'#225f2b');
  for(let i=0;i<20;i++){const d1=4+i*5.25,d2=d1+5.25;quad([[-34,d1],[34,d1],[34,d2],[-34,d2]],i%2?'#2c7a33':'#26692c')}
  quad([[-40,109],[40,109],[40,111],[-40,111]],'#1f5426');
  // grain de l'herbe
  for(let i=0;i<2600;i++){const y=rnd(yBase,H),s=.6+1.6*(y-yBase)/(H-yBase);f.fillStyle=Math.random()<.5?'rgba(255,255,255,.05)':'rgba(0,0,0,.07)';f.fillRect(rnd(0,W),y,s,s*.6)}
  // éclairage des projecteurs sur la pelouse (plus clair au centre)
  gr=f.createRadialGradient(W/2,H*.5,H*.05,W/2,H*.5,H*.8);gr.addColorStop(0,'rgba(255,255,230,.10)');gr.addColorStop(.6,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.35)');
  f.fillStyle=gr;f.fillRect(0,yBase,W,H-yBase);
  // lignes blanches (au sol)
  const trait=pts=>{if(pts.length<2)return;f.strokeStyle='rgba(240,244,236,.8)';f.lineCap='round';
    for(let i=1;i<pts.length;i++){const [X1,d1]=pts[i-1],[X2,d2]=pts[i],dm=(d1+d2)/2,a=P(X1,0,d1),b=P(X2,0,d2),trav=Math.abs(b[0]-a[0])/(Math.hypot(b[0]-a[0],b[1]-a[1])||1);
      f.lineWidth=Math.max(.5,trav*K*HC*.12/(dm*dm)+(1-trav)*K*.12/dm);f.beginPath();f.moveTo(a[0],a[1]);f.lineTo(b[0],b[1]);f.stroke()}};
  const point=d=>{const p=P(0,0,d);f.fillStyle='rgba(240,244,236,.85)';f.beginPath();f.ellipse(p[0],p[1],Math.max(.8,K*.15/d),Math.max(.5,K*HC*.15/(d*d)),0,0,7);f.fill()};
  const cercle=(cd,R,garde)=>{const pts=[];for(let a=0;a<=64;a++){const t=a/64*2*Math.PI,X=R*Math.sin(t),d=cd+R*Math.cos(t);if(garde(d))pts.push([X,d]);else{trait(pts);pts.length=0}}trait(pts)};
  [4,56.5,109].forEach(d=>trait([[-34,d],[34,d]]));
  [-34,34].forEach(X=>trait([[X,4],[X,109]]));
  [[4,1],[109,-1]].forEach(([d0,s])=>{
    trait([[-9.16,d0],[-9.16,d0+s*5.5],[9.16,d0+s*5.5],[9.16,d0]]);
    trait([[-20.16,d0],[-20.16,d0+s*16.5],[20.16,d0+s*16.5],[20.16,d0]]);
    const sp=d0+s*11;cercle(sp,9.15,d=>s>0?d>d0+16.5:d<d0-16.5);point(sp)});
  cercle(56.5,9.15,()=>true);point(56.5);
  // but d'en face (petit)
  f.strokeStyle='rgba(250,250,250,.9)';f.lineWidth=Math.max(.8,K*.12/109);f.beginPath();
  [[-3.66,0],[-3.66,2.44],[3.66,2.44],[3.66,0]].forEach(([X,Y],i)=>{const p=P(X,Y,109);i?f.lineTo(p[0],p[1]):f.moveTo(p[0],p[1])});f.stroke();
  // panneaux lumineux au bord du terrain, en face
  const pa=P(0,.9,111.5)[1],pb=P(0,0,111.5)[1];f.fillStyle='#0b0f14';f.fillRect(0,pa,W,pb-pa);
  f.fillStyle='#ffb347';f.font=`700 ${Math.max(5,(pb-pa)*.8)}px "Barlow Condensed",Barlow,sans-serif`;f.textBaseline='middle';
  for(let x=-((pb-pa)*6);x<W;x+=(pb-pa)*14)f.fillText('LOTO FOOT · TANI & JULIEN',x,(pa+pb)/2);
  // vignettage
  gr=f.createRadialGradient(W/2,H*.48,Math.min(W,H)*.25,W/2,H*.48,Math.hypot(W,H)*.62);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.6)');f.fillStyle=gr;f.fillRect(0,0,W,H);

  // ---- Public : deux dessins (assis / debout qui saute), alternés après le but ----
  const gens=[],TEINT=['#e0b896','#c99a7a','#a8765a','#7a5038','#f0c9a8'],HABIT=['#1b2029','#262b35','#323846','#3d4352','#cfd3d8','#8a1f2b','#1f3f7a','#2f6a3f','#c9a227','#b04a1a','#5a2a6e','#e8e8e8'];
  const rangs=(Ya,Yb,da)=>{for(let Y=Ya,d=da;Y<Yb;Y+=.42,d+=.8){const pw=K*.47/d,y=P(0,Y,d)[1],lum=.32+.38*cl((Yb-Y)/(Yb-Ya),0,1);
    for(let x=-pw*rnd(0,1);x<W+pw;x+=pw*rnd(.72,.9)){if(Math.random()<.04)continue;gens.push({x,y,pw,lum,c:HABIT[Math.random()<.72?(Math.random()*4|0):(4+Math.random()*8|0)],t:TEINT[Math.random()*5|0],s:rnd(.3,1)})}}};
  rangs(1.2,13.2,112.5);rangs(15.6,30.5,122);
  const foule=saut=>{const [c,x]=toile(W,H);gens.forEach(p=>{const dy=saut?-p.pw*p.s*.7:0;x.globalAlpha=p.lum;x.fillStyle=p.c;x.fillRect(p.x,p.y-p.pw*.95+dy,p.pw*.78,p.pw*.95);
    x.fillStyle=p.t;x.fillRect(p.x+p.pw*.2,p.y-p.pw*1.35+dy,p.pw*.38,p.pw*.4);if(saut&&p.s>.6){x.fillStyle=p.t;x.fillRect(p.x-p.pw*.08,p.y-p.pw*1.75+dy,p.pw*.14,p.pw*.5);x.fillRect(p.x+p.pw*.72,p.y-p.pw*1.75+dy,p.pw*.14,p.pw*.5)}});return c};
  const fouleA=foule(false),fouleB=foule(true);

  // ---- Lumières : projecteurs sous le toit, flashs des téléphones ----
  const lueur=(rad,c,a)=>{const [s,x]=toile(rad*2,rad*2),q=x.createRadialGradient(rad,rad,0,rad,rad,rad);q.addColorStop(0,c+a+')');q.addColorStop(.25,c+(a*.35)+')');q.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=q;x.fillRect(0,0,rad*2,rad*2);return s};
  const LAMPE=lueur(40,'rgba(255,250,225,',1),FLASH=lueur(10,'rgba(255,255,255,',1);
  const lampes=[];for(let X=-90;X<=90;X+=8){const p=P(X,30.6,126);if(p[0]>-40&&p[0]<W+40)lampes.push({x:p[0],y:p[1],on:rnd(.12,.65)})}
  let flashs=[];

  // ---- Ballon : coordonnées 3D (X, hauteur, distance), dessin avec ombres et pentagones ----
  const PHI=(1+Math.sqrt(5))/2,ICO=[[0,1,PHI],[0,-1,PHI],[0,1,-PHI],[0,-1,-PHI],[1,PHI,0],[-1,PHI,0],[1,-PHI,0],[-1,-PHI,0],[PHI,0,1],[-PHI,0,1],[PHI,0,-1],[-PHI,0,-1]].map(v=>{const n=Math.hypot(...v);return v.map(a=>a/n)});
  const ballon=(x,y,rad,rot,alpha)=>{g.save();g.globalAlpha=alpha;g.beginPath();g.arc(x,y,rad,0,7);g.fillStyle='#f4f5f6';g.fill();
    if(rad>4){g.clip();const ca=Math.cos(rot),sa=Math.sin(rot),cb2=Math.cos(rot*.37),sb=Math.sin(rot*.37);g.fillStyle='#14171b';
      ICO.forEach(([a,b,c])=>{let X=a*ca+c*sa,Z=-a*sa+c*ca,Y=b*cb2-Z*sb;Z=b*sb+Z*cb2;if(Z<.05)return;const ux=X,uy=-Y,n=Math.hypot(ux,uy)||1,s=rad*.36;
        g.beginPath();for(let k=0;k<5;k++){const t=k/5*2*Math.PI+rot*.2,la=Math.cos(t)*s*Z,lb=Math.sin(t)*s;const px=x+X*rad+(ux/n)*la-(uy/n)*lb,py=y-Y*rad+(uy/n)*la+(ux/n)*lb;k?g.lineTo(px,py):g.moveTo(px,py)}g.closePath();g.fill()})}
    const q=g.createRadialGradient(x-rad*.35,y-rad*.4,rad*.1,x,y,rad*1.05);q.addColorStop(0,'rgba(255,255,255,.55)');q.addColorStop(.5,'rgba(0,0,0,0)');q.addColorStop(1,'rgba(0,0,0,.55)');
    g.fillStyle=q;g.fillRect(x-rad,y-rad,rad*2,rad*2);g.restore()};
  let bal=null;const balRaz=()=>{bal={phase:0,X:X0,Y:Y0,d:NET+RB,vy:0,vd:0,rot:0}};
  const posBallon=(t,dt)=>{
    if(t<TK)return null;
    if(t<TI){const u=(t-TK)/(TI-TK),e=u*(1.15-.15*u);return{X:-2.2+(X0+2.2)*u+.8*Math.sin(Math.PI*u),Y:1.6+(Y0-1.6)*u+.35*Math.sin(Math.PI*u),d:34+(NET+RB-34)*e,rot:t*22}}
    const s=t-TI;if(s<.18){balRaz();return{X:X0,Y:Y0,d:NET+RB-.6*Math.sin(Math.PI*s/.18),rot:TI*22+s*8}}
    // ensuite : retombe dans le but en rebondissant (petite simulation)
    if(bal.phase===0){bal.phase=1;bal.vd=2.4}
    bal.vy-=9.8*dt;bal.Y+=bal.vy*dt;if(bal.Y<RB){bal.Y=RB;bal.vy=-bal.vy*.45;if(Math.abs(bal.vy)<.4)bal.vy=0}
    bal.vd*=Math.pow(.45,dt);bal.d=Math.min(4.3,bal.d+bal.vd*dt);bal.rot+=bal.vd*dt*6;return{X:X0,Y:bal.Y,d:bal.d,rot:TI*22+1.4+bal.rot}};
  const ecartFilet=t=>{const s=t-TI;if(s<0)return 0;if(s<.18)return .6*Math.sin(Math.PI*s/.18);return -.2*Math.exp(-4*(s-.18))*Math.sin(12*(s-.18))};

  // ---- Filet : maillage de 12 cm, déformé autour du point d'impact ----
  const filet=(t)=>{const a=ecartFilet(t),sig2=2*.35*.35,Xm=(W/2)*NET/K+.3,Ya=HC+yH*NET/K+.3,Yb=HC-(H-yH)*NET/K-.3,
      pt=(X,Y)=>{const w=Math.sin(t*1.3+Y*2)*.004,dd=NET-a*Math.exp(-((X-X0)**2+(Y-Y0)**2)/sig2);return P(X+w,Y,dd)};
    g.strokeStyle='rgba(232,238,244,.34)';g.lineWidth=1.3;
    const ligne=(n,f2)=>{g.beginPath();for(let k=0;k<=n;k++){const p=f2(k/n);k?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])}g.stroke()};
    for(let X=Math.floor(-Xm/.12)*.12;X<=Xm;X+=.12)ligne(40,u=>pt(X,Yb+(Ya-Yb)*u));
    for(let Y=Math.floor(Yb/.12)*.12;Y<=Ya;Y+=.12)ligne(24,u=>pt(-Xm+2*Xm*u,Y))};

  let t0=performance.now(),dern=t0,raf=0,etatEcran='';
  // ---- Son (Web Audio), refait le 16/12/2026 : l'ancien public (bruit filtré qui « respire ») sonnait comme du vent.
  // Maintenant : des dizaines de voix (son de gorge + voyelles a, o, è, eu), un écho de stade, des applaudissements,
  // des sifflets de supporters, puis le coup de sifflet de l'arbitre. Tout est calculé (aucun enregistrement). ----
  let ac=null,maitre=null,sonActif=false;
  const bruit=ac=>{const b=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return b};
  // écho d'un stade : bruit qui s'éteint en ~2,5 s, adouci (les aigus s'éteignent plus vite)
  const echoStade=ac=>{const sr=ac.sampleRate,n=Math.round(sr*2.6),b=ac.createBuffer(2,n,sr);
    for(let c=0;c<2;c++){const d=b.getChannelData(c);let lp=0;for(let i=0;i<n;i++){const t=i/sr,k=.25+.7*Math.exp(-t*1.2);lp+=k*((Math.random()*2-1)-lp);d[i]=lp*Math.exp(-t*2.4)*(t<.02?t/.02:1)}}
    return b};
  // applaudissements : des centaines de petits claquements au hasard (calculés une fois)
  const claps=(ac,dur,par)=>{const sr=ac.sampleRate,n=Math.round(sr*dur),b=ac.createBuffer(2,n,sr);
    for(let c=0;c<2;c++){const d=b.getChannelData(c),nb=Math.round(dur*par);for(let k=0;k<nb;k++){const a=Math.floor(Math.random()*(n-800)),v=.3+Math.random()*.7,tau=sr*(.004+Math.random()*.006);
      for(let i=0;i<700;i++)d[a+i]+=(Math.random()*2-1)*v*Math.exp(-i/tau)}}
    return b};
  const planifier=(ac,maitre)=>{const T=ac.currentTime+.05,B=bruit(ac),FIN=T+DUREE+1;
    const sortie=ac.createGain(),sec=ac.createGain(),rev=ac.createConvolver(),hum=ac.createGain(),doux=ac.createBiquadFilter();
    doux.type='lowpass';doux.frequency.value=5200;sortie.gain.value=1.5;sortie.connect(doux);doux.connect(maitre);
    rev.buffer=echoStade(ac);sec.gain.value=.55;hum.gain.value=.75;sec.connect(sortie);hum.connect(rev);rev.connect(sortie);
    const vers=(nd,pan,s,h)=>{const p=ac.createStereoPanner?ac.createStereoPanner():null;if(p){p.pan.value=pan;nd.connect(p);nd=p}const a=ac.createGain(),b=ac.createGain();a.gain.value=s;b.gain.value=h;nd.connect(a);nd.connect(b);a.connect(sec);b.connect(hum)};
    // son de gorge : harmoniques qui baissent comme une vraie voix
    const re=new Float32Array(48),im=new Float32Array(48);for(let k=1;k<48;k++)im[k]=1/Math.pow(k,1.25);const gorge=ac.createPeriodicWave(re,im);
    // voyelles (formants F1 F2 F3, valeurs moyennes d'une voix d'homme)
    const VOY=[[730,1090,2440],[570,840,2410],[530,1840,2480],[500,1400,2400]];
    const bus=[];VOY.forEach(F=>[-.7,0,.7].forEach(pan=>{const e=ac.createGain(),o=ac.createGain();e.gain.value=1;
      F.forEach((f,j)=>{const bp=ac.createBiquadFilter();bp.type='bandpass';bp.frequency.value=f*rnd(.95,1.05);bp.Q.value=[6,9,12][j];const g2=ac.createGain();g2.gain.value=[1.6,.9,.45][j];e.connect(bp);bp.connect(g2);g2.connect(o)});
      vers(o,pan,.5,1);bus.push(e)}));
    // le public : 42 voix. Avant le but : on parle (syllabes au hasard) ; au tir : « ooooh » qui monte ; au but : tout le monde crie, la voix monte.
    for(let v=0;v<42;v++){const o=ac.createOscillator(),gv=ac.createGain(),vib=ac.createOscillator(),vg=ac.createGain();
      o.setPeriodicWave(gorge);const f0=v%5===0?rnd(190,260):rnd(100,165);
      o.frequency.setValueAtTime(f0,T);o.frequency.setValueAtTime(f0,T+TK+.15);o.frequency.linearRampToValueAtTime(f0*rnd(1.12,1.3),T+TI-.05);
      o.frequency.linearRampToValueAtTime(f0*rnd(1.6,2),T+TI+rnd(.12,.3));o.frequency.linearRampToValueAtTime(f0*rnd(1.45,1.75),T+3.6);o.frequency.linearRampToValueAtTime(f0*rnd(1.2,1.4),T+DUREE);
      vib.frequency.value=rnd(4.5,7);vg.gain.value=f0*rnd(.012,.03);vib.connect(vg);vg.connect(o.frequency);
      const p=gv.gain;p.setValueAtTime(0,T);let t=rnd(0,.4);
      while(t<TK+.2){const d=rnd(.1,.28),a=rnd(.05,.1);p.setValueAtTime(0,T+t);p.linearRampToValueAtTime(a,T+t+.03);p.linearRampToValueAtTime(a*.6,T+t+d);p.linearRampToValueAtTime(0,T+t+d+.04);t+=d+.04+rnd(.08,.6)}
      const dep=TK+.2+rnd(0,.35);p.setValueAtTime(0,T+Math.max(t,dep));p.linearRampToValueAtTime(rnd(.1,.16),T+TI-.03);
      const cri=TI+rnd(.03,.22),fort=rnd(.18,.3);p.linearRampToValueAtTime(fort,T+cri+.08);
      for(let u=cri+.3;u<DUREE-.2;u+=rnd(.25,.6)){const dec=u<3.4?1:Math.max(.25,1-(u-3.4)/2.2);p.linearRampToValueAtTime(fort*dec*rnd(.55,1),T+u);
        if(u>2.6&&Math.random()<.18){p.linearRampToValueAtTime(0,T+u+.05);u+=rnd(.1,.3);p.linearRampToValueAtTime(0,T+u)}}
      p.linearRampToValueAtTime(fort*.2,T+DUREE+.3);
      o.connect(gv);gv.connect(bus[v%bus.length]);o.start(T);vib.start(T);o.stop(FIN);vib.stop(FIN)}
    // souffle des voix (rend les cris moins « électroniques »)
    bus.forEach((e,i)=>{const s=ac.createBufferSource(),g2=ac.createGain();s.buffer=B;s.loop=true;g2.gain.setValueAtTime(.004,T);g2.gain.linearRampToValueAtTime(.006,T+TI);g2.gain.linearRampToValueAtTime(.035,T+TI+.25);g2.gain.linearRampToValueAtTime(.02,T+DUREE);
      s.connect(g2);g2.connect(e);s.start(T,rnd(0,1.9));s.stop(FIN)});
    // rumeur lointaine (très basse : c'était elle qui faisait « vent »)
    {const s=ac.createBufferSource(),lp=ac.createBiquadFilter(),g2=ac.createGain();s.buffer=B;s.loop=true;lp.type='lowpass';lp.frequency.value=700;
      g2.gain.setValueAtTime(0,T);g2.gain.linearRampToValueAtTime(.05,T+.5);g2.gain.linearRampToValueAtTime(.07,T+TI);g2.gain.linearRampToValueAtTime(.12,T+TI+.3);g2.gain.linearRampToValueAtTime(.07,T+DUREE);
      s.connect(lp);lp.connect(g2);vers(g2,0,.2,1);s.start(T);s.stop(FIN)}
    // applaudissements après le but
    {const s=ac.createBufferSource(),bp=ac.createBiquadFilter(),g2=ac.createGain();s.buffer=claps(ac,DUREE-TI,260);bp.type='bandpass';bp.frequency.value=1600;bp.Q.value=.7;
      g2.gain.setValueAtTime(0,T+TI);g2.gain.linearRampToValueAtTime(.3,T+TI+.6);g2.gain.linearRampToValueAtTime(.4,T+3.4);g2.gain.linearRampToValueAtTime(.18,T+DUREE);
      s.connect(bp);bp.connect(g2);g2.connect(sec);g2.connect(hum);s.start(T+TI);s.stop(FIN)}
    // sifflets de supporters (doigts dans la bouche) : quelques-uns, à droite et à gauche
    for(let k=0;k<7;k++){const t=TI+rnd(.4,2.8),d=rnd(.35,.8),o=ac.createOscillator(),g2=ac.createGain(),f=rnd(1900,3200);
      o.frequency.setValueAtTime(f*.85,T+t);o.frequency.linearRampToValueAtTime(f,T+t+.08);o.frequency.linearRampToValueAtTime(f*rnd(.9,1.08),T+t+d);
      g2.gain.setValueAtTime(0,T+t);g2.gain.linearRampToValueAtTime(rnd(.012,.025),T+t+.05);g2.gain.linearRampToValueAtTime(0,T+t+d);o.connect(g2);vers(g2,rnd(-.9,.9),.3,1);o.start(T+t);o.stop(T+t+d+.05)}
    // frappe du ballon, puis ballon dans le filet
    const choc=(t,f1,f2,dur,vol,brut)=>{const o=ac.createOscillator(),gn=ac.createGain();o.frequency.setValueAtTime(f1,T+t);o.frequency.exponentialRampToValueAtTime(f2,T+t+dur);
      gn.gain.setValueAtTime(0,T+t);gn.gain.linearRampToValueAtTime(vol,T+t+.005);gn.gain.exponentialRampToValueAtTime(.001,T+t+dur);o.connect(gn);gn.connect(sec);o.start(T+t);o.stop(T+t+dur+.05);
      if(brut){const s=ac.createBufferSource(),hp=ac.createBiquadFilter(),gb=ac.createGain();s.buffer=B;hp.type='highpass';hp.frequency.value=brut[0];
        gb.gain.setValueAtTime(0,T+t);gb.gain.linearRampToValueAtTime(brut[1],T+t+.01);gb.gain.exponentialRampToValueAtTime(.001,T+t+brut[2]);s.connect(hp);hp.connect(gb);gb.connect(sec);s.start(T+t,rnd(0,1));s.stop(T+t+brut[2]+.05)}};
    choc(TK-.03,110,50,.16,.35,[1200,.08,.04]);
    choc(TI,150,65,.14,.6,[1800,.5,.4]);
    // coup de sifflet de l'arbitre (sifflet à bille : note aiguë qui « roule » ~ 30 fois par seconde), bien au-dessus du public
    const sif=(t,dur,vol)=>{const gn=ac.createGain(),v=ac.createOscillator(),vg=ac.createGain(),am=ac.createGain(),ag=ac.createGain();
      gn.gain.setValueAtTime(0,T+t);gn.gain.linearRampToValueAtTime(vol,T+t+.015);gn.gain.setValueAtTime(vol,T+t+dur-.05);gn.gain.linearRampToValueAtTime(0,T+t+dur);
      v.frequency.value=rnd(28,34);vg.gain.value=110;ag.gain.value=.3;am.gain.value=.7;v.connect(vg);v.connect(ag);ag.connect(am.gain);v.start(T+t);v.stop(T+t+dur+.05);
      [[3050,1],[6100,.12]].forEach(([fq,a])=>{const o=ac.createOscillator(),oa=ac.createGain();o.frequency.setValueAtTime(fq*.94,T+t);o.frequency.linearRampToValueAtTime(fq,T+t+.05);vg.connect(o.frequency);oa.gain.value=a;o.connect(oa);oa.connect(am);o.start(T+t);o.stop(T+t+dur+.05)});
      const s=ac.createBufferSource(),bp=ac.createBiquadFilter(),sg=ac.createGain();s.buffer=B;bp.type='bandpass';bp.frequency.value=3000;bp.Q.value=3;sg.gain.value=.15;s.connect(bp);bp.connect(sg);sg.connect(am);s.start(T+t,rnd(0,1));s.stop(T+t+dur+.05);
      am.connect(gn);vers(gn,.15,1,.35)};
    sif(TI+.75,.6,.2)};
  const demarrerSon=()=>{if(sonActif||!ac)return;sonActif=true;el.dataset.son='on';const p=el.querySelector('.in-bas p');if(p)p.textContent='Touche l’écran pour passer';t0=performance.now();balRaz();flashs=[];planifier(ac,maitre)};
  window.__sonStade=planifier; // pour les tests : rendu hors ligne du son
  // Son mis d'office (demande de l'utilisateur, 16/12/2026) : il part tout seul quand le navigateur l'accepte (Chrome : appli
  // installée ou site souvent ouvert). Sinon (iPhone : toujours), la PREMIÈRE touche sur l'écran lance le son et reprend
  // l'animation au début ; la touche suivante la passe. Aucun bouton.
  if(sonOk){try{ac=o.ac||new AC();maitre=ac.createGain();const comp=ac.createDynamicsCompressor();maitre.gain.value=.85;maitre.connect(comp);comp.connect(ac.destination);
    if(ac.state==='running')setTimeout(demarrerSon,0);else{const p=ac.resume();if(p&&p.then)p.then(()=>{if(ac&&ac.state==='running'&&performance.now()-t0<400)demarrerSon()}).catch(()=>{})}}catch(e){ac=null}}
  if(ac)setTimeout(()=>{if(!sonActif&&ac&&el.isConnected){const p=el.querySelector('.in-bas p');if(p)p.textContent='Touche l’écran pour le son'}},450);

  // ---- Image par image ----
  balRaz();
  const image=now=>{const t=(now-t0)/1000,dt=Math.min(.05,(now-dern)/1000);dern=now;
    if(t>=DUREE){fin();return}
    const s=t-TI,secousse=s>0&&s<.35?(1-s/.35)*5:0,z=1+.05*(t/DUREE)+(s>0&&s<.5?.012*Math.sin(Math.PI*s/.5):0);
    g.setTransform(dpr*z,0,0,dpr*z,dpr*(W/2*(1-z)+rnd(-1,1)*secousse),dpr*(H*.45*(1-z)+rnd(-1,1)*secousse));
    g.globalCompositeOperation='source-over';g.globalAlpha=1;g.drawImage(fond,0,0,W,H);
    g.drawImage(s>.05&&Math.floor(s/.11)%2?fouleB:fouleA,0,0,W,H);
    // projecteurs : s'allument un par un (petits clignotements), puis lumière forte
    g.globalCompositeOperation='lighter';
    lampes.forEach(l=>{const a=t<l.on?0:t<l.on+.12?(Math.random()<.5?.3:1):1;if(!a)return;g.globalAlpha=a;g.drawImage(LAMPE,l.x-13,l.y-9,26,18);g.globalAlpha=a*.35;g.drawImage(LAMPE,l.x-45,l.y-2,90,4)});
    // flashs des téléphones dans les tribunes après le but
    if(s>.1&&t<DUREE-.4){const n=Math.random()*3|0;for(let i=0;i<n;i++)flashs.push({x:rnd(0,W),y:rnd(yToit+(yBase-yToit)*.05,yBase-2),v:rnd(.07,.14),r:rnd(3,7),n:t})}
    flashs=flashs.filter(f2=>t-f2.n<f2.v);flashs.forEach(f2=>{g.globalAlpha=1-(t-f2.n)/f2.v;g.drawImage(FLASH,f2.x-f2.r,f2.y-f2.r,f2.r*2,f2.r*2)});
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    // ballon (traînée quand il va vite), avec son ombre sur la pelouse
    const b=posBallon(t,dt);
    if(b){const p=P(b.X,b.Y,b.d),rad=K*RB/b.d,o=P(b.X,0,b.d);
      g.globalAlpha=cl(.5-b.Y*.08,.08,.5);g.fillStyle='#000';g.beginPath();g.ellipse(o[0],o[1],rad*1.1,rad*.28,0,0,7);g.fill();g.globalAlpha=1;
      if(t<TI&&t>TK+.05){for(let k=3;k>0;k--){const q=posBallon(t-k*.012,0),pq=P(q.X,q.Y,q.d);ballon(pq[0],pq[1],K*RB/q.d,q.rot,.12)}}
      ballon(p[0],p[1],rad,b.rot,1)}
    filet(t);
    // fondu d'ouverture
    if(t<.5){g.fillStyle=`rgba(0,0,0,${1-t/.5})`;g.setTransform(dpr,0,0,dpr,0,0);g.fillRect(0,0,W,H)}
    // écran géant : horloge, puis « BUT ! », puis « LOTO FOOT »
    const e2=t<.45?'':t<TI+.06?'horloge':t<2.95?'but':'titre';if(e2!==etatEcran){etatEcran=e2;ecran.className='in-ecran '+e2}
    if(e2==='horloge')horloge.textContent='89:'+(47+Math.floor(t));
    barre.style.transform=`scaleX(${cl(t/DUREE,0,1)})`;
    raf=requestAnimationFrame(image)};
  const fin=()=>{if(el.classList.contains('out'))return;el.classList.add('out');cancelAnimationFrame(raf);
    if(ac){try{maitre.gain.cancelScheduledValues(ac.currentTime);maitre.gain.setValueAtTime(maitre.gain.value,ac.currentTime);maitre.gain.linearRampToValueAtTime(0,ac.currentTime+.5)}catch(e){}setTimeout(()=>{try{ac.close()}catch(e){}ac=null},700)}
    setTimeout(()=>{el.remove();const b=document.querySelector('.brand .ballon');if(b){b.style.animation='none';void b.offsetWidth;b.style.animation=''}},600)}; // le ballon de l'en-tête rebondit ensuite
  el.addEventListener('click',()=>{if(ac&&!sonActif){const p=ac.resume();(p&&p.then?p:Promise.resolve()).then(demarrerSon).catch(fin);return}fin()});
  setTimeout(()=>{if(performance.now()-t0>(DUREE+3)*1000)fin()},(DUREE+8)*1000); // filet de sécurité si l'image s'arrête (appli en arrière-plan)
  window.__introTemps=()=>(performance.now()-t0)/1000; // pour les captures des tests
  raf=requestAnimationFrame(image);
}
/* Carte de Noël pour Julien (23/12/2026), demande : « un QR code comme une carte de visite, sans mettre ce que c'est ;
   il le scanne et il y a une belle animation de Noël, puis l'animation de l'appli ». Le QR code imprimé ouvre l'adresse
   avec « ?noel ». Nuit d'hiver dessinée dans un <canvas> : neige, étoiles, sapin illuminé, un cadeau qui sautille,
   « Joyeux Noël Julien ». Une touche ouvre le cadeau (couvercle qui s'envole, lumière, étincelles, un ballon sort), avec
   une boîte à musique (« Vive le vent », air traditionnel du domaine public) et des grelots fabriqués par le téléphone ;
   puis l'animation du stade. La touche sert aussi à autoriser le son (iPhone : jamais de son sans une touche) : le même
   « AudioContext » est passé au stade, qui a donc le son tout de suite. Sans touche, le cadeau s'ouvre seul après 15 s.
   Toujours jouée (même si l'animation de lancement est coupée dans les Paramètres : c'est un cadeau, une fois). */
function noel(){
  if(window.__PRONO_NOINTRO){intro();return}
  const AC=window.AudioContext||window.webkitAudioContext,sonOk=!!AC&&ld('son')!=='non';
  const el=document.createElement('div');el.id='noel';el.setAttribute('aria-hidden','true');
  const lettres=s=>[...s].map((c,i)=>`<span style="--i:${i}">${c===' '?'&nbsp;':c}</span>`).join('');
  el.innerHTML=`<canvas class="no-cv"></canvas><div class="no-haut"><b class="no-titre">${lettres('Joyeux Noël')}</b><span class="no-nom">Julien</span></div>
  <div class="no-bas"><p class="no-aide">Touche le cadeau</p><p class="no-de">De la part de Tani</p></div><div class="no-blanc"></div>`;
  document.body.appendChild(el);
  const cv=el.querySelector('canvas'),g=cv.getContext('2d');
  const W=Math.max(1,innerWidth),H=Math.max(1,innerHeight),dpr=Math.min(2,window.devicePixelRatio||1);
  cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
  const rnd=(a,b)=>a+Math.random()*(b-a),cl=(v,a,b)=>Math.max(a,Math.min(b,v)),U=Math.min(W,H*.6);
  const toile=(w,h)=>{const c=document.createElement('canvas');c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);return[c,x]};
  const yNeige=H*.7,cx=W/2;

  // ---- Décor fixe : ciel de nuit, lune, collines enneigées, petits sapins au loin ----
  const [fond,f]=toile(W,H);
  let gr=f.createLinearGradient(0,0,0,yNeige);gr.addColorStop(0,'#050b1f');gr.addColorStop(.6,'#0d1f45');gr.addColorStop(1,'#24406f');f.fillStyle=gr;f.fillRect(0,0,W,H);
  const lx=W*.84,ly=H*.25,lr=U*.05;gr=f.createRadialGradient(lx,ly,lr*.5,lx,ly,lr*5);gr.addColorStop(0,'rgba(220,230,255,.35)');gr.addColorStop(1,'rgba(220,230,255,0)');f.fillStyle=gr;f.fillRect(0,0,W,H*.5);
  f.fillStyle='#f3f1e4';f.beginPath();f.arc(lx,ly,lr,0,7);f.fill();f.fillStyle='rgba(180,175,160,.35)';[[-.3,-.2,.22],[.25,.2,.16],[-.1,.35,.12]].forEach(([a,b,c])=>{f.beginPath();f.arc(lx+a*lr,ly+b*lr,c*lr,0,7);f.fill()});
  const colline=(y0,amp,ph,c1,c2)=>{f.beginPath();f.moveTo(0,H);for(let x=0;x<=W;x+=4)f.lineTo(x,y0-amp*Math.sin(x/W*Math.PI*1.3+ph)-amp*.4*Math.sin(x/W*Math.PI*3.1+ph*2));f.lineTo(W,H);f.closePath();
    const q=f.createLinearGradient(0,y0-amp,0,H);q.addColorStop(0,c1);q.addColorStop(1,c2);f.fillStyle=q;f.fill()};
  colline(H*.6,H*.04,.6,'#4b6593','#2a3f66');
  // petits sapins sombres au loin
  for(let i=0;i<26;i++){const x=rnd(0,W),y=H*.6-H*.04*Math.sin(x/W*Math.PI*1.3+.6)+rnd(-2,8),h=rnd(.03,.07)*H;f.fillStyle='#16284a';f.beginPath();f.moveTo(x,y-h);f.lineTo(x-h*.32,y);f.lineTo(x+h*.32,y);f.closePath();f.fill();
    f.fillStyle='rgba(230,240,255,.55)';f.beginPath();f.moveTo(x,y-h);f.lineTo(x-h*.1,y-h*.7);f.lineTo(x+h*.1,y-h*.7);f.closePath();f.fill()}
  colline(yNeige,H*.025,2.1,'#dfe9f7','#9fb4d4');
  // fenêtre éclairée d'une petite maison au loin
  {const mx=W*.14,my=H*.6-H*.012,s=U*.07;f.fillStyle='#1b2d52';f.fillRect(mx-s*.5,my-s*.6,s,s*.6);f.beginPath();f.moveTo(mx-s*.62,my-s*.58);f.lineTo(mx,my-s);f.lineTo(mx+s*.62,my-s*.58);f.closePath();f.fillStyle='#e8eef8';f.fill();
    f.fillStyle='#ffc861';f.fillRect(mx-s*.3,my-s*.42,s*.2,s*.18);f.fillRect(mx+s*.1,my-s*.42,s*.2,s*.18);
    gr=f.createRadialGradient(mx,my-s*.33,1,mx,my-s*.33,s*1.4);gr.addColorStop(0,'rgba(255,200,97,.35)');gr.addColorStop(1,'rgba(255,200,97,0)');f.fillStyle=gr;f.fillRect(mx-s*1.5,my-s*1.8,s*3,s*3)}
  // étoiles (scintillent : dessinées à chaque image)
  const etoiles=[];for(let i=0;i<Math.round(W*H/5000);i++)etoiles.push({x:rnd(0,W),y:rnd(0,H*.55),r:rnd(.4,1.3),p:rnd(0,6),v:rnd(1,3)});

  // ---- Sapin (dessiné une fois), guirlandes et boules (scintillent) ----
  const tTop=H*.27,tBas=H*.69,th=tBas-tTop,tW=U*.78;
  const [sapin,s]=toile(W,H);
  s.fillStyle='#4a2c17';s.fillRect(cx-U*.04,tBas-th*.04,U*.08,th*.09);
  const etages=[[0,.34,.42],[.16,.56,.62],[.34,.79,.82],[.52,1,1]];
  for(let k=3;k>=0;k--){const [a,b,w]=etages[k],ya=tTop+th*a,yb=tTop+th*b,hw=tW/2*w,q=s.createLinearGradient(cx-hw,0,cx+hw,0);
    q.addColorStop(0,'#0d3b22');q.addColorStop(.45,'#1d6b3a');q.addColorStop(1,'#0a2e1a');s.fillStyle=q;
    s.beginPath();s.moveTo(cx,ya);s.quadraticCurveTo(cx-hw*.4,ya+(yb-ya)*.55,cx-hw,yb);
    const n=7;for(let i=0;i<n;i++){const x1=cx-hw+2*hw*(i+1)/n,xm=x1-hw/n;s.quadraticCurveTo(xm,yb+th*.035,x1,yb)}
    s.quadraticCurveTo(cx+hw*.4,ya+(yb-ya)*.55,cx,ya);s.fill();
    // neige sur le bord de l'étage
    s.fillStyle='rgba(245,250,255,.92)';s.beginPath();s.moveTo(cx-hw,yb);for(let i=0;i<7;i++){const x1=cx-hw+2*hw*(i+1)/7,xm=x1-hw/7;s.quadraticCurveTo(xm,yb+th*.035,x1,yb)}
    for(let i=7;i>0;i--){const x1=cx-hw+2*hw*(i-1)/7,xm=x1+hw/7;s.quadraticCurveTo(xm,yb+th*.012,x1,yb-th*.018)}s.closePath();s.fill()}
  const lumieres=[],COUL=['#ff4d4d','#ffd34d','#5db8ff','#7dff8a','#ff8af0'],boules=[];
  for(let j=0;j<5;j++){const y=tTop+th*(.2+.16*j),hw=tW/2*(.2+.16*j)*1.02,n=6+j*3;
    for(let i=0;i<=n;i++){const u=i/n,x=cx-hw+2*hw*u,yy=y+th*.05*(1-(2*u-1)**2)*(j%2?1:-.4)+th*.03*u;lumieres.push({x,y:yy,c:COUL[(i+j)%5],p:rnd(0,6),v:rnd(2,5)})}}
  [[.3,.0],[.48,-.18],[.5,.2],[.66,-.3],[.7,.08],[.68,.32],[.86,-.4],[.88,-.12],[.9,.18],[.85,.42]].forEach(([a,b],i)=>{const y=tTop+th*a,hw=tW/2*a;boules.push({x:cx+b*hw*1.5,y,c:['#c8102e','#f5c542','#2f6fd6','#c8102e','#e6e6e6'][i%5],r:U*.022})});
  const lueurs={};COUL.concat(['rgba(255,225,140']).forEach(c=>{const [l,x]=toile(40,40),q=x.createRadialGradient(20,20,0,20,20,20);q.addColorStop(0,c.startsWith('#')?c:'#ffe18c');q.addColorStop(.25,(c.startsWith('#')?c:'#ffe18c')+'88');q.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=q;x.fillRect(0,0,40,40);lueurs[c]=l});
  const etoileSapin=(x,y,r,rot)=>{g.beginPath();for(let k=0;k<10;k++){const a=rot-Math.PI/2+k*Math.PI/5,rr=k%2?r*.42:r;g.lineTo(x+rr*Math.cos(a),y+rr*Math.sin(a))}g.closePath()};

  // ---- Neige qui tombe ----
  const flocons=[];for(let i=0;i<Math.round(W*H/2600);i++){const z=Math.random();flocons.push({x:rnd(0,W),y:rnd(-H,H),z,r:.6+z*2.6,v:H*(.03+z*.09),p:rnd(0,6)})}

  // ---- Ballon (même dessin que le stade) ----
  const PHI=(1+Math.sqrt(5))/2,ICO=[[0,1,PHI],[0,-1,PHI],[0,1,-PHI],[0,-1,-PHI],[1,PHI,0],[-1,PHI,0],[1,-PHI,0],[-1,-PHI,0],[PHI,0,1],[-PHI,0,1],[PHI,0,-1],[-PHI,0,-1]].map(v=>{const n=Math.hypot(...v);return v.map(a=>a/n)});
  const ballon=(x,y,rad,rot)=>{g.save();g.beginPath();g.arc(x,y,rad,0,7);g.fillStyle='#f4f5f6';g.fill();g.clip();
    const ca=Math.cos(rot),sa=Math.sin(rot),cb=Math.cos(rot*.37),sb=Math.sin(rot*.37);g.fillStyle='#14171b';
    ICO.forEach(([a,b,c])=>{let X=a*ca+c*sa,Z=-a*sa+c*ca,Y=b*cb-Z*sb;Z=b*sb+Z*cb;if(Z<.05)return;const ux=X,uy=-Y,n=Math.hypot(ux,uy)||1,sz=rad*.36;
      g.beginPath();for(let k=0;k<5;k++){const t=k/5*2*Math.PI+rot*.2,la=Math.cos(t)*sz*Z,lb=Math.sin(t)*sz;const px=x+X*rad+(ux/n)*la-(uy/n)*lb,py=y-Y*rad+(uy/n)*la+(ux/n)*lb;k?g.lineTo(px,py):g.moveTo(px,py)}g.closePath();g.fill()});
    const q=g.createRadialGradient(x-rad*.35,y-rad*.4,rad*.1,x,y,rad*1.05);q.addColorStop(0,'rgba(255,255,255,.55)');q.addColorStop(.5,'rgba(0,0,0,0)');q.addColorStop(1,'rgba(0,0,0,.5)');g.fillStyle=q;g.fillRect(x-rad,y-rad,rad*2,rad*2);g.restore()};

  // ---- Cadeau ----
  const bw=U*.4,bh=U*.27,bx=cx,bBas=H*.86,lidH=bh*.24,lidW=bw*1.08;
  const ruban=(x,y,w,h)=>{const q=g.createLinearGradient(x,0,x+w,0);q.addColorStop(0,'#b8860b');q.addColorStop(.5,'#ffe08a');q.addColorStop(1,'#b8860b');g.fillStyle=q;g.fillRect(x,y,w,h)};
  const boite=(dy,sq)=>{const w=bw*(1+sq),h=bh*(1-sq),x=bx-w/2,y=bBas-h+dy;
    let q=g.createLinearGradient(x,0,x+w,0);q.addColorStop(0,'#8f0b1f');q.addColorStop(.4,'#d4142f');q.addColorStop(1,'#7a0919');g.fillStyle=q;g.fillRect(x,y,w,h);
    g.fillStyle='rgba(255,255,255,.08)';for(let i=0;i<6;i++)for(let j=0;j<4;j++){g.beginPath();g.arc(x+w*(i+.5+(j%2)*.5)/6.5,y+h*(j+.5)/4,U*.006,0,7);g.fill()}
    ruban(bx-w*.07,y,w*.14,h);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(x,y,w,h*.06);return y};
  const couvercle=(x,y,rot)=>{g.save();g.translate(x,y);g.rotate(rot);
    let q=g.createLinearGradient(-lidW/2,0,lidW/2,0);q.addColorStop(0,'#9c0c22');q.addColorStop(.4,'#e01834');q.addColorStop(1,'#850a1c');g.fillStyle=q;g.fillRect(-lidW/2,-lidH,lidW,lidH);
    ruban(-lidW*.065,-lidH,lidW*.13,lidH);
    // nœud : deux boucles, deux pans
    const nb=U*.085;g.fillStyle='#f2c230';g.strokeStyle='#a87808';g.lineWidth=U*.006;
    [[-1],[1]].forEach(([sg])=>{g.beginPath();g.ellipse(sg*nb*.62,-lidH-nb*.42,nb*.62,nb*.36,sg*-.45,0,7);g.fill();g.stroke();
      g.beginPath();g.moveTo(0,-lidH);g.quadraticCurveTo(sg*nb*.4,-lidH+nb*.3,sg*nb*.55,-lidH+nb*.6);g.lineTo(sg*nb*.35,-lidH+nb*.62);g.closePath();g.fill()});
    g.beginPath();g.arc(0,-lidH-nb*.12,nb*.2,0,7);g.fillStyle='#ffd24a';g.fill();g.stroke();g.restore()};

  // ---- Particules (étincelles à l'ouverture) ----
  let parts=[];
  const [eti]=toile(24,24);{const x=eti.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);const q=x.createRadialGradient(12,12,0,12,12,12);q.addColorStop(0,'#fff');q.addColorStop(.3,'rgba(255,220,120,.8)');q.addColorStop(1,'rgba(255,200,80,0)');x.fillStyle=q;x.fillRect(0,0,24,24)}

  // ---- Son (Web Audio, rien à télécharger) : boîte à musique « Vive le vent », grelots, carillon à l'ouverture ----
  let ac=null,sortie=null;
  const sonNoel=(ac,dest)=>{const T=ac.currentTime+.03,hz=m=>440*Math.pow(2,(m-69)/12);
    const B=ac.createBuffer(1,ac.sampleRate,ac.sampleRate),d=B.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const notee=(t,m,dur,vol)=>{[[1,1],[2,.3],[4.2,.12],[6.1,.05]].forEach(([k,a])=>{const o=ac.createOscillator(),gn=ac.createGain();o.frequency.value=hz(m)*k;
      gn.gain.setValueAtTime(0,T+t);gn.gain.linearRampToValueAtTime(vol*a,T+t+.004);gn.gain.exponentialRampToValueAtTime(.0005,T+t+dur*(k>1?.35:1));o.connect(gn);gn.connect(dest);o.start(T+t);o.stop(T+t+dur+.05)})};
    const grelot=(t,vol)=>{[5200,7100,9300,11800].forEach(fq=>{const o=ac.createOscillator(),gn=ac.createGain();o.frequency.value=fq*rnd(.97,1.03);gn.gain.setValueAtTime(0,T+t);gn.gain.linearRampToValueAtTime(vol*.25,T+t+.002);gn.gain.exponentialRampToValueAtTime(.0005,T+t+.12);o.connect(gn);gn.connect(dest);o.start(T+t);o.stop(T+t+.15)});
      const sb=ac.createBufferSource(),hp=ac.createBiquadFilter(),gb=ac.createGain();sb.buffer=B;hp.type='highpass';hp.frequency.value=6000;gb.gain.setValueAtTime(vol*.5,T+t);gb.gain.exponentialRampToValueAtTime(.0005,T+t+.08);sb.connect(hp);hp.connect(gb);gb.connect(dest);sb.start(T+t,rnd(0,.8));sb.stop(T+t+.1)};
    // secousse du cadeau : grelots ; ouverture : petit « pop » et carillon qui monte
    for(let k=0;k<5;k++)grelot(k*.085,.18);
    {const o=ac.createOscillator(),gn=ac.createGain();o.frequency.setValueAtTime(320,T+.45);o.frequency.exponentialRampToValueAtTime(90,T+.6);gn.gain.setValueAtTime(.35,T+.45);gn.gain.exponentialRampToValueAtTime(.001,T+.62);o.connect(gn);gn.connect(dest);o.start(T+.45);o.stop(T+.7)}
    [84,88,91,96,100].forEach((m,i)=>notee(.47+i*.045,m,.9,.09));
    // « Vive le vent » (refrain, première moitié), boîte à musique, avec basse et grelots en rythme
    const b=.19,t0=.62,mel=[[64,1],[64,1],[64,2],[64,1],[64,1],[64,2],[64,1],[67,1],[60,1.5],[62,.5],[64,4]];
    let t=t0;mel.forEach(([m,n])=>{notee(t,m+12,Math.max(.5,n*b*1.6),.2);notee(t,m,Math.max(.4,n*b*1.4),.07);t+=n*b});
    for(let k=0;k<16;k+=2){notee(t0+k*b,k%4?43:36,.5,.12);notee(t0+k*b+b,k%4?55:52,.3,.05)}
    for(let k=0;k<32;k++)grelot(t0+k*b/2,k%2?.07:.12);
    // souffle qui monte vers le blanc (passage au stade)
    {const sb=ac.createBufferSource(),bp=ac.createBiquadFilter(),gb=ac.createGain();sb.buffer=B;sb.loop=true;bp.type='bandpass';bp.Q.value=2;bp.frequency.setValueAtTime(400,T+2.7);bp.frequency.exponentialRampToValueAtTime(5000,T+3.55);
      gb.gain.setValueAtTime(0,T+2.7);gb.gain.linearRampToValueAtTime(.18,T+3.5);gb.gain.linearRampToValueAtTime(0,T+3.75);sb.connect(bp);bp.connect(gb);gb.connect(dest);sb.start(T+2.7);sb.stop(T+3.8)}};
  window.__sonNoel=sonNoel; // pour les tests : rendu hors ligne

  // ---- Image par image ----
  const t0=performance.now();let dern=t0,raf=0,ouvert=0,parti=false;
  const OUV=3.6; // durée de l'ouverture (s), puis le stade
  const image=now=>{const t=(now-t0)/1000,dt=Math.min(.05,(now-dern)/1000);dern=now;const s=ouvert?(now-ouvert)/1000:-1;
    if(s>=OUV){versStade();return}
    g.setTransform(dpr,0,0,dpr,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;g.drawImage(fond,0,0,W,H);
    etoiles.forEach(e=>{g.globalAlpha=.35+.65*Math.abs(Math.sin(t*e.v+e.p));g.fillStyle='#fff';g.fillRect(e.x,e.y,e.r,e.r)});g.globalAlpha=1;
    // étoile filante (une fois)
    if(t>1.2&&t<2){const u=(t-1.2)/.8,x=W*(.15+.5*u),y=H*(.06+.1*u);const q=g.createLinearGradient(x-W*.12,y-H*.024,x,y);q.addColorStop(0,'rgba(255,255,255,0)');q.addColorStop(1,`rgba(255,255,255,${1-u})`);g.strokeStyle=q;g.lineWidth=1.6;g.beginPath();g.moveTo(x-W*.12,y-H*.024);g.lineTo(x,y);g.stroke()}
    // sapin + guirlande + boules + étoile
    const app=cl(t/.8,0,1);g.globalAlpha=app;g.drawImage(sapin,0,0,W,H);
    g.strokeStyle='rgba(30,20,10,.5)';g.lineWidth=1;
    boules.forEach(b=>{g.globalAlpha=app;g.fillStyle=b.c;g.beginPath();g.arc(b.x,b.y,b.r,0,7);g.fill();g.fillStyle='rgba(255,255,255,.6)';g.beginPath();g.arc(b.x-b.r*.35,b.y-b.r*.35,b.r*.28,0,7);g.fill()});
    g.globalCompositeOperation='lighter';
    lumieres.forEach((l,i)=>{const on=t>.4+i*.012;if(!on)return;const a=.45+.55*Math.abs(Math.sin(t*l.v+l.p))+(s>0&&s<1.5?.5:0);g.globalAlpha=cl(a,0,1);g.drawImage(lueurs[l.c],l.x-U*.03,l.y-U*.03,U*.06,U*.06)});
    const er=U*.055*(1+.06*Math.sin(t*3)),ey=tTop-er*.35;g.globalAlpha=.55+.25*Math.sin(t*2.2);g.drawImage(lueurs['rgba(255,225,140'],cx-er*3.2,ey-er*3.2,er*6.4,er*6.4);
    g.globalCompositeOperation='source-over';g.globalAlpha=app;etoileSapin(cx,ey,er,Math.sin(t*.8)*.12);const q=g.createRadialGradient(cx-er*.3,ey-er*.3,0,cx,ey,er);q.addColorStop(0,'#fff6c9');q.addColorStop(1,'#f0b70f');g.fillStyle=q;g.fill();g.globalAlpha=1;
    // halo sous le cadeau (appelle la touche)
    if(!ouvert){const p=.5+.5*Math.sin(t*3);const hq=g.createRadialGradient(bx,bBas,0,bx,bBas,bw*.95);hq.addColorStop(0,`rgba(255,215,120,${.25+.2*p})`);hq.addColorStop(1,'rgba(255,215,120,0)');g.fillStyle=hq;g.fillRect(bx-bw,bBas-bw,bw*2,bw*2)}
    // cadeau : sautille avant ; secousse, puis couvercle qui s'envole
    let dy=0,sq=0,rot=0;
    if(!ouvert){const c=t%2.2;if(t>1.2&&c<.42){const u=c/.42;dy=-U*.05*Math.sin(Math.PI*u);sq=u<.15?.06*Math.sin(Math.PI*u/.15):0}}
    else if(s<.45)rot=.07*Math.sin(s*42)*(1-s/.45*.3);
    // lumière qui sort de la boîte
    const yb=bBas-bh;
    if(ouvert&&s>.45){const a=cl((s-.45)/.35,0,1)*(s>OUV-.6?1:1);g.save();g.globalCompositeOperation='lighter';g.translate(bx,yb);
      for(let k=0;k<14;k++){const an=-Math.PI/2+(k-6.5)*.13+.05*Math.sin(s*2+k),L=H*(.55+.15*Math.sin(k*3.7+s*3));g.rotate(0);const qq=g.createLinearGradient(0,0,L*Math.cos(an),L*Math.sin(an));
        qq.addColorStop(0,`rgba(255,240,190,${.22*a})`);qq.addColorStop(1,'rgba(255,240,190,0)');g.fillStyle=qq;g.beginPath();g.moveTo(-bw*.3,0);g.lineTo(L*Math.cos(an-.05),L*Math.sin(an-.05));g.lineTo(L*Math.cos(an+.05),L*Math.sin(an+.05));g.lineTo(bw*.3,0);g.closePath();g.fill()}
      g.restore()}
    g.save();g.translate(bx,bBas);g.rotate(rot);g.translate(-bx,-bBas);
    const yTop=boite(dy,sq);
    if(!ouvert||s<.45)couvercle(bx,yTop+lidH*.15,0);
    g.restore();
    if(ouvert&&s>=.45){const u=s-.45;couvercle(bx+W*.45*u,yTop+lidH*.15-H*1.5*u+H*1.4*u*u,u*4.2)}
    // étincelles
    if(ouvert&&s>.45&&s<2.2){const n=s<.6?16:3;for(let i=0;i<n;i++){const an=-Math.PI/2+rnd(-1.1,1.1),v=rnd(.25,.9)*H;parts.push({x:bx+rnd(-bw*.3,bw*.3),y:yb,vx:Math.cos(an)*v*.6,vy:Math.sin(an)*v,n:s,v:rnd(.8,1.6),r:rnd(3,9)})}}
    g.globalCompositeOperation='lighter';parts=parts.filter(p=>s-p.n<p.v);parts.forEach(p=>{p.vy+=H*.9*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;g.globalAlpha=cl(1-(s-p.n)/p.v,0,1);g.drawImage(eti,p.x-p.r,p.y-p.r,p.r*2,p.r*2)});
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    // le ballon sort du cadeau, flotte, puis grossit jusqu'à remplir l'écran
    if(ouvert&&s>.7){const u=cl((s-.7)/1.1,0,1),e=1-Math.pow(1-u,3),yf=H*.42+Math.sin(s*2.4)*U*.012;let rad=U*(.05+.11*e),y=yb+(yf-yb)*e;
      if(s>2.9){const v=cl((s-2.9)/(OUV-.15-2.9),0,1);rad*=1+v*v*14;y+=(H*.5-y)*v}
      const hq=g.createRadialGradient(cx,y,rad*.8,cx,y,rad*2.4);hq.addColorStop(0,'rgba(255,230,150,.45)');hq.addColorStop(1,'rgba(255,230,150,0)');g.fillStyle=hq;g.fillRect(cx-rad*2.4,y-rad*2.4,rad*4.8,rad*4.8);
      ballon(cx,y,rad,s*5)}
    // neige (devant tout)
    g.fillStyle='#fff';flocons.forEach(fl=>{fl.y+=fl.v*dt;fl.x+=Math.sin(t*1.2+fl.p)*(.2+fl.z)*.6;if(fl.y>H+5){fl.y=-5;fl.x=rnd(0,W)}g.globalAlpha=.35+.6*fl.z;g.beginPath();g.arc(fl.x,fl.y,fl.r,0,7);g.fill()});g.globalAlpha=1;
    // fondu d'ouverture
    if(t<.6){g.fillStyle=`rgba(5,11,31,${1-t/.6})`;g.fillRect(0,0,W,H)}
    raf=requestAnimationFrame(image)};

  const ouvrir=()=>{if(ouvert)return;ouvert=performance.now();el.classList.add('ouvert');
    if(sonOk&&!ac){try{ac=new AC();const p=ac.resume&&ac.resume();if(p&&p.catch)p.catch(()=>{});
      const muet=ac.createBufferSource();muet.buffer=ac.createBuffer(1,1,22050);muet.connect(ac.destination);muet.start(0); // débloque le son (anciens iPhone)
      sortie=ac.createGain();sortie.gain.value=.8;const comp=ac.createDynamicsCompressor();sortie.connect(comp);comp.connect(ac.destination);sonNoel(ac,sortie)}catch(e){ac=null}}};
  const versStade=()=>{if(parti)return;parti=true;cancelAnimationFrame(raf);el.classList.add('blanc');
    intro({ac:ac&&ac.state!=='closed'?ac:null,deNoel:true});
    if(document.getElementById('intro'))setTimeout(()=>el.remove(),150);
    else{el.classList.add('out');setTimeout(()=>el.remove(),600);if(ac)setTimeout(()=>{try{ac.close()}catch(e){}},800)}}; // stade coupé dans les Paramètres
  el.addEventListener('click',()=>{if(!ouvert)ouvrir();else if((performance.now()-ouvert)/1000>1.2)versStade()});
  const auto=setTimeout(()=>{if(!ouvert&&el.isConnected)ouvrir()},15000); // personne ne touche : le cadeau s'ouvre seul
  setTimeout(()=>{if(ouvert&&!parti&&(performance.now()-ouvert)/1000>OUV+2)versStade()},30000); // filet de sécurité (appli en arrière-plan)
  window.__noelTemps=()=>({t:(performance.now()-t0)/1000,ouvert:ouvert?(performance.now()-ouvert)/1000:-1});
  raf=requestAnimationFrame(image);
  void auto;
}
// « ?noel » : carte de Noël (QR code offert à Julien), puis le stade ; « ?qr » : le stade seulement. Retirés de l'adresse aussitôt.
if(/[?&]noel\b/.test(location.search))noel();else intro();
if(/[?&](qr|noel)\b/.test(location.search)){try{const u=new URL(location.href);u.searchParams.delete('qr');u.searchParams.delete('noel');history.replaceState(null,'',u.toString())}catch(e){}}
// Mise à jour : vérifiée à l'ouverture, au retour dans l'appli et toutes les 10 minutes (jamais installée sans le bouton)
if(location.protocol!=='file:'&&!window.__PRONO_NOMAJ){setTimeout(()=>chercherMaj(false),2500);setInterval(()=>chercherMaj(false),600000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')chercherMaj(false)})}
// enlève « maj=… » de l'adresse après une mise à jour (pour que l'icône de l'écran d'accueil garde la bonne adresse)
if(/[?&]maj=/.test(location.search)){try{const u=new URL(location.href);u.searchParams.delete('maj');history.replaceState(null,'',u.toString())}catch(e){}}
const APERCU=!CFG.FIREBASE||/[?&]apercu\b/.test(location.search);
render();
if(APERCU){local=true;db=memoireDB();moi=ME.some(p=>p.k===ld('moi'))?ld('moi'):'TANI';db.setUser(moi);startData()}
else fbStart();
window.__prono={get S(){return S},get moi(){return moi},get phase(){return phase},calc,legal,FORM,estL2,probas,lireTicket,lignesTexte,grillesTicket,get scan(){return scan},VERSION,grillesPerso,grillesHasard,regrouper,filtreOk,setCompteur:c=>{compteur=c;render()},ppCommun,ppNorm,typesGrille,saisonDe,equilibre,rappels,compteGrille,flashOf,G};
if(window.__PRONO_EMU)window.__prono.connexionTest=email=>auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(JSON.stringify({sub:'g-'+email,email,email_verified:true})));
})();
