# Loto Foot (anciennement « Prono à deux ») — récap pour Claude Code

Appli web de **Tani** et **Julien** pour leurs Loto Foot de la FDJ : **toutes les formules** (LF7, LF8, LF12, LF15 ; demande du 05/12/2026, au départ LF8 à dominante Ligue 2 seulement).
Un robot GitHub récupère **toutes les grilles à venir** sur le site FDJ ; ils **choisissent** celles qu'ils jouent (« comme sur Pronosoft »).
Chacun fait sa grille perso en secret, puis ils décident d'une **grille commune** (celle qui est jouée) ; chacun joue aussi des **Loto Flash** au PMU.
L'appli suit pronos, résultats, dépenses, gains et stats. Tout en **français**, pensée **téléphone d'abord**.
Projet **indépendant** des applis Budget et factures (dépôts `OutilsMalins/Budget` et `OutilsMalins/factures` : ne pas les toucher ni les relier).

## Règles demandées par l'utilisateur

- **Objectif et transparent. Ne rien inventer** : une info introuvable reste vide ; dire quand on ne sait pas.
- **L'utilisateur est débutant** : expliquer chaque manipulation (console Firebase, GitHub) bouton par bouton, en français, une petite étape à la fois.
- **Rien de payant** : Firebase en formule **Spark** (jamais Blaze), GitHub Pages et Actions gratuits (dépôt public). Pas de Cloud Functions.
- **Dépôt public** : aucune adresse e-mail, aucune clé secrète dans le dépôt. Les vraies adresses ne vont que dans les règles collées dans la console Firebase.
- Pas de copie de la FDJ : les flash « prudent / audacieux / malin » de l'appli seront **nos propres tirages** (méthode à nous).
- L'utilisateur autorise les envois directs sur `main` de ce dépôt (05/12/2026).
- **Récupération automatique sur le site FDJ : choix de l'utilisateur en connaissance de cause** (05/12/2026, « option 3 »). On lui a dit que les conditions d'utilisation FDJ (et Pronosoft) interdisent la reproduction / l'exploitation de leurs contenus, et que le site peut bloquer le robot (protection anti-robots DataDome). On ne contourne pas cette protection (pas de faux navigateur) : si c'est bloqué, on le dit, et la saisie à la main reste possible. Pronosoft n'est pas utilisé.
- Ne pas committer de contenu FDJ / Pronosoft (pas de pages enregistrées) : les tests fabriquent leurs propres pages avec des équipes fictives.

## Hébergement et comptes

- Dépôt : `OutilsMalins/Pronos-Loto-Foot` (public). Adresse prévue : https://outilsmalins.github.io/Pronos-Loto-Foot/ (GitHub Pages, branche `main`, dossier racine — à activer par l'utilisateur).
- Firebase : projet « Loto Foot » (id `loto-foot-171b8`, formule Spark), connexion Google, Firestore `(default)`. Config web dans `config.js` (`FIREBASE`), elle n'est pas secrète.
- Comptes autorisés : Tani et Julien (adresses Gmail, **jamais dans le dépôt**).

## Fichiers

```
index.html      la page (en-tête pelouse, onglets Bulletin / Grilles à venir / Rapports)
style.css       style de la maquette (Barlow / Barlow Condensed, clair/sombre, cases 34 px, cartes < 760 px)
config.js       réglages : clubs de Ligue 2, prix, FORMULES (matchs, rangs, grilles autorisées), ROBOT_RESULTATS, config Firebase
app.js          toute l'appli (rendu innerHTML + délégation d'événements, comme la maquette)
firestore.rules COPIE DE RÉFÉRENCE des règles (adresses FACTICES ; les vraies se collent dans la console)
robot/recup.js  robot de récupération FDJ (firebase-admin) ; robot/package.json + package-lock.json
.github/workflows/grilles.yml   lance le robot toutes les 3 heures (à h23 UTC, depuis le 08/12/2026) + à la demande (case « essai »)
tests/smoke.js       Playwright, mode aperçu (?apercu) : calculs (LF8, LF15, LF12, LF7), secret, commune, flash, rapports, grilles à venir, flash automatiques, lecture d'un ticket (texte fabriqué), grilles selon mes pourcentages, saison, équilibre, copie de secours, rappels (66)
tests/rules.test.js  règles dans l'émulateur Firestore (64 cas)
tests/web.test.js    page réelle + émulateur (auth + base) + deux navigateurs Tani/Julien, grilles à venir (30 vérifications)
tests/robot.test.js  robot : pages FDJ fabriquées (équipes fictives), planification, écriture dans l'émulateur (38)
tests/scan.test.js   scan de bout en bout : photo fabriquée d'un faux ticket (droite et tournée), Tesseract.js servi en local, vérification, enregistrement (12)
tests/package.json, tests/firebase.json   outils de test (firebase-tools, rules-unit-testing, SDK servi en local)
```

Commandes :
```bash
node tests/smoke.js                 # Playwright déjà installé dans l'environnement cloud
cd tests && npm install             # une fois (Java requis pour l'émulateur)
npm run test:rules
npm run test:web
npm run test:robot                  # après : cd robot && npm install
npm run test:scan                   # lecteur de ticket (Tesseract.js en local, sans Internet)
cd robot && node recup.js --essai   # lit le vrai site FDJ sans rien écrire (hôte autorisé dans l'environnement cloud)
```
Captures dans `tests/captures/` (ignorées par git).

## Architecture de `app.js`

- **Adaptateur de données `db`** : `listenCol(col, cb, err)`, `listenDoc(chemin, cb, err)`, `set(chemin, données, {merge})`, `del(chemin)`.
  - `memoireDB()` = mode **aperçu** (config `FIREBASE: null`) : en mémoire, et il **imite les règles Firestore** (grille de l'autre illisible avant les deux validations, écriture interdite après sa validation, commune seulement après le dévoilement). Le bouton « Aperçu, je suis Tani / Julien » simule l'autre téléphone (`setUser` + `startData()`).
  - `firebaseDB(fs)` : Firestore, SDK « compat » 10.14.1 chargé depuis gstatic **seulement** en mode Firebase (`fbStart`). `window.__PRONO_EMU` / `__PRONO_SDK` (tests) : émulateur et SDK local ; `__prono.connexionTest(email)` connecte un faux compte Google dans l'émulateur.
- **Mode** : `config.FIREBASE` rempli → Firebase ; `?apercu` dans l'adresse (ou `FIREBASE: null`) → aperçu en mémoire.
- **Connexion** (`phase` : load | login | refus | erreur | gate | ok) : Google par popup (`signInWithPopup`, repli `signInWithRedirect` si popup bloquée). `identifier()` lit `users/{uid}.nom` et vérifie `joueurs/{nom}.uid` ; sinon écran « Qui es-tu ? » (`claim`). « Changer » (`quitter`) libère `joueurs/{nom}` et `users/{uid}`. Compte hors liste → refus des règles → écran « Compte non autorisé ».
- **Dévoilement** : la validation de l'autre arrive du serveur → réécoute. Sa propre validation apparaît localement avant d'être enregistrée : la lecture est refusée un instant → nouvel essai (`essais`, jusqu'à 6 fois).
- **Pronos écoutés document par document** (`syncPronos`) : une écoute de toute la collection `pronos` serait refusée par Firestore. Un refus = `HID` (« cachée ») ; quand les deux validations existent, l'écoute est relancée.
- **Enregistrements regroupés** (`save`, 400 ms ; `PEND` = pas encore envoyé, `flushAll()` avant de valider). Les modifications `merge` d'une même grille s'additionnent dans `PEND`.
- Suppression d'une grille : **la grille d'abord**, puis pronos / validations / flash (les règles n'autoriseront ce ménage que si la grille n'existe plus).

## Données (Firestore)

- `grilles/{id}` : `{formule: lf7|lf8|lf12|lf15, numero ('' = pré-liste), date (jour de clôture à Paris), heure ('19h55'), cloture? (ISO), matchs:[{d,e,debut?}]×n, res:[''|'1'|'N'|'2'|'A']×n, prix, rapports:{'8':€,'7':€…}, payeur: ''|TANI|JULIEN|PARTAGE, choisie (false = dans « Grilles à venir » seulement), source? ('fdj'), fdj? (numéro FDJ), alerte?, exemple?}`
  - identifiants : à la main `lf{N}-AAAA-MM-JJ` ; robot `lf{N}-AAAA-MM-JJ-{numéro}` (le jour, au cas où la FDJ réutiliserait un numéro une autre saison : pas vérifié).
  - **Anciennes grilles** (avant le 05/12) : pas de `formule` (lue dans l'identifiant, sinon lf8), `r8`/`r7` au lieu de `rapports` (`rapOf` lit les deux ; à la modification d'un rapport, tous les rangs sont réécrits dans `rapports`), pas de `choisie` (= choisie).
- `pronos/{gid}_{TANI|JULIEN|COMMUNE}` : `{g, j, c:[n chaînes '1','N2','1N2'…]}`
- `valid/{gid}_{NOM}` : `{at}`
- `flash/{gid}_{NOM}` : `{g, j, prix, lignes:[{c:[n chaînes]}]}` — une ligne flash peut avoir des doubles/triples (flash « malin » FDJ)
- `joueurs/{NOM}` → `{uid}` et `users/{uid}` → `{nom}` (étape 2)
- `meta/robot` : compte rendu du robot `{at, ok, message, nouvelles, majs, retirees, matchs}` (lecture seule pour les deux ; affiché dans « Grilles à venir »)
- Grilles : `proba: [{'1','N','2' (chances 0–1, 3 décimales), nd, ne (matchs connus de chaque équipe)}]×n` et `probaInfo: {n (matchs lus), deb (1er jour), maj}`, écrits par le robot pour les grilles pas encore clôturées, seulement si les chances changent.
- **Pas d'historique gardé** (demande de l'utilisateur le 05/12/2026 : peur de payer ; on lui a dit que 555 matchs ≈ 40 Ko pour 1 Go gratuit, il a maintenu). L'ancien `meta/stats` est effacé par le robot.
- `reglages/commun` : `{limite}` (€ par saison, 0 = aucune), lu et modifié par les deux (règle ajoutée le 06/12/2026 : **à recoller dans la console** ; sinon l'appli affiche « règles à mettre à jour »).
- `flash/{gid}_{NOM}.pp` : pourcentages perso `[{'1','N','2'}]×n` (« Grilles selon mes pourcentages »), gardés par `setFlash`.
- Lignes flash : `{c, mode?: prudent|malin|audacieux|pmu|perso, pr?: chance estimée d'avoir tout bon au moment du tirage}` (`pmu` = ligne venue d'un ticket scanné)

## Règlement FDJ (lu le 05/12/2026)

Source : règlement « Loto Sports », https://cdn-media.fdj.fr/static/contrib/files/pdf/reglement-loto-sports-31-juillet-2026.pdf (dernière modification 8 juin 2026).
- Combinaison simple **1 €** ; double ×2, triple ×3. **Grilles autorisées** (nombre de triples → doubles maximum, art. 7.1 à 7.4 ; mêmes limites `maxDouble`/`maxTriple` dans les données de la page FDJ) → `config.js FORMULES[…].maxDoubles`, avertissement « refusée par la FDJ » :
  LF7 {0:4,1:3,2:1,3:0} · LF8 {0:5,1:3,2:2,3:0} (36 € max) · LF12 {0:8,1:6,2:5,3:3,4:2,5:0} · LF15 {0:9,1:8,2:6,3:4,4:3,5:1,6:0}.
- **Rangs payés** (page des résultats FDJ) : LF7 7/6 ; LF8 8/7 ; LF12 12/11/10/9 ; LF15 15/14/13/12.
- **Match annulé/reporté = réputé gagnant pour tous** (art. 6.1) → résultat « A ». Événement annulé à partir de `annuleSi` matchs annulés (LF7 et LF8 : 3 ; LF12 : 5 ; LF15 : 7 ; art. 6.3) : seulement un avertissement ; ce que devient la mise n'a pas été vérifié.
- Exceptionnellement un match de moins : ligne neutralisée (art. 4.2) — pas géré (saisir « A » donne le même calcul).
- Flash FDJ : « malin » (terminal PMU et appli, simples/doubles/triples selon les choix des autres joueurs), « prudent » et « audacieux » (appli ParionsSport seulement, grilles simples, cotes les plus faibles / les plus fortes).

## Calculs (`calc`)

Combinaisons = produit du nombre de signes ; mise = combinaisons × prix. Polynôme match par match (bons·x + mauvais) : coefficient de xᵏ = lignes à k bons, pour chaque rang de la formule (`rg[k]`). Gains seulement quand les n résultats sont saisis. Rapports perso : taux de bons (bons / matchs), car les formules n'ont pas le même nombre de matchs. Dépenses : commune pour le payeur (moitié chacun si PARTAGE, rien si non jouée) ; flash pour leur joueur.

## Avancement

1. ✅ Page tirée de la maquette, aperçu en mémoire, tests (05/12/2026).
2. ✅ Firebase : connexion Google, « Qui es-tu ? », adaptateur Firestore (05/12/2026). Testé avec l'émulateur, **pas encore avec le vrai projet ni sur un vrai téléphone** (popup Google dans l'appli posée sur l'écran d'accueil d'un iPhone : non vérifié).
3. ✅ Règles strictes écrites et testées (émulateur). Règles complètes (avec formules et `meta`) collées dans la console par l'utilisateur le 05/12/2026 (d'après lui).
4. ✅ GitHub Pages activé (https://outilsmalins.github.io/Pronos-Loto-Foot/ ; nom exact du dépôt : `OutilsMalins/Pronos-Loto-Foot`). L'utilisateur voit les grilles dans l'appli (05/12/2026).
5. ✅ Toutes les formules + onglet « Grilles à venir » + robot FDJ (05/12/2026). Secret `FIREBASE_SERVICE_ACCOUNT` créé par l'utilisateur ; premier passage réel lancé par Claude (`gh api … /dispatches`) : 9 grilles écrites. Le site FDJ a laissé passer les serveurs GitHub ce jour-là (pas garanti ensuite). Claude ne peut pas lire la liste des secrets GitHub (refusé par le proxy), mais peut lancer le robot et lire ses journaux.
   - Source : JSON intégré aux pages `https://www.pointdevente.parionssport.fdj.fr/grilles/prochaines` et `/grilles/resultats` (`<script id="serverApp-state">`, `&q;`=`"`…). `gridsResolver.grids[]` : `gridNumber`, `endValidationDate` (ISO UTC), `product.deeplink` (`lotofoot7|8|12|15` ; la page contient aussi Loto Basket/Rugby, ignorés), `events[] {opponents:[dom,ext], startDate, result: null|firstOpponentWinner|draw|secondOpponentWinner}`, `winranks[] {rankNumberMarket (nb de bons), rankNumberGrid (nb de gagnants), rankAmount (CENTIMES : vérifié 2424000 = « 24 240,00 € » affiché)}`, `drawCancelled`. Match annulé : `result: canceled` (vu dans les données) → « A ».
   - Pas de pré-listes : la FDJ ne publie que les grilles officielles.
   - Résultats et rapports : remplis **seulement dans les cases vides** (`ROBOT_RESULTATS` dans config.js, false = jamais). Le cahier des charges disait « ne jamais toucher aux résultats/rapports » : changement annoncé à l'utilisateur, désactivable.
   - Ne touche jamais : pronos, validations, flash, prix, payeur, `choisie` d'une grille existante. Grille FDJ jamais choisie et clôturée → supprimée (sauf pronos/flash).
   - Grilles FDJ jamais choisies : gardées **14 jours** après la clôture (`GARDE_JOURS`, robot et app.js), et créées depuis les pages de résultats si clôturées depuis moins de 14 jours, pour ajouter un ticket déjà joué (« Déjà clôturées » dans Grilles à venir, bouton « Ajouter (déjà jouée) »). Ensuite supprimées (sauf pronos/flash).
   - GitHub désactive les tâches planifiées d'un dépôt public après 60 jours sans activité sur le dépôt (à réactiver dans l'onglet Actions).
6. ✅ Scan d'un ticket du PMU (05/12/2026, demande : « scanner et retransférer les tirages faits au PMU pour enregistrer les pronos, les mises, voir les rapports, et pour les stats »). Bouton « Scanner un ticket du PMU » dans la carte Loto Flash d'une grille ; les lignes deviennent des lignes flash du joueur (`mode:'pmu'`), donc mises, rapports et stats comme les autres flash.
   - **Format du ticket** (une seule vraie photo vue : Loto Foot 8, 8 grilles simples ; la photo de l'utilisateur n'est **jamais** mise dans le dépôt : QR code et numéros d'encaissement) : une ligne par match « 1 Équipe A / Équipe B --2|--2|1--|… », **une colonne par grille jouée**, chaque case = 3 positions `1--` / `-N-` / `--2` : **c'est la position qui donne le signe**. Doubles/triples supposés `1N-`, `1-2`, `-N2`, `1N2` (**jamais vus sur un vrai ticket**). Le titre « Loto Foot 8 N° … » et le « MONTANT TOTAL » sont imprimés de travers : pas lus ; l'appli affiche la mise calculée et demande de la comparer au ticket.
   - Lecture : Tesseract.js 7.0.0 (logiciel libre, gratuit) **dans le téléphone**, rien n'est envoyé ailleurs ; chargé depuis jsDelivr au premier scan seulement (script, worker, cœur `tesseract.js-core@7.0.0`, langue `@tesseract.js-data/eng@1.0.0/4.0.0_best_int` ; adresses dans `OCR`, remplaçables par `window.__PRONO_OCR` pour les tests). **jsDelivr bloqué depuis l'environnement cloud : le chargement réel n'a pas été vérifié ici.** Mode de lecture 6 (`tessedit_pageseg_mode`).
   - `scanner(file)` : sens de la photo cherché (0°, 90°, 270°, 180° sur la version grise, garde le premier avec ≥ 3 lignes), puis 4 lectures (`variante` : gris contrasté, couleur, agrandie ×1,5, noir et blanc seuil 140) ; `lignesTexte` (dernier « numéro + nom » de chaque ligne, nom de l'extérieur coupé au premier tiret), `casesTicket` (morceaux de 3 positions), `lireTicket` (nombre de colonnes le plus fréquent, **vote case par case**, case douteuse si pas d'accord ou moins de 2 lectures), `grillesTicket` (grille de l'appli reconnue par les noms des équipes, présélectionnée si au moins la moitié des noms correspondent). Sur la vraie photo : **64/64 cases justes** avec les 4 lectures (une lecture seule en ratait).
   - Écran « Vérifie le ticket » (`viewScan`) : grille, noms lus, une liste par case (cases douteuses en orange), mise, avertissement si les lignes sont déjà dans les flash ; « Enregistrer dans mes flash » passe la grille en `choisie:true` si besoin. **Toujours vérifier** : la lecture n'est pas garantie (photo floue, pliée, mal éclairée).
   - Pas vérifié : vrai téléphone, ticket avec doubles/triples, autres formules (LF7, LF12, LF15 : même format supposé).
7. ✅ Flash automatiques (05/12/2026, demande : « je choisis prudent, malin ou audacieux et l'appli met les résultats au hasard selon les stats »). Boutons dans la carte Loto Flash (`genFlash`, `probas`, `forme`), désactivés après la clôture.
   - Données : le robot relit à chaque passage toutes les pages de résultats FDJ (`?page=2…8`, jusqu'à une page vide ; le 05/12 : 7 pages, 555 matchs depuis le 06/10/2026, 4 à 12 matchs par équipe — peu, dit à l'utilisateur), calcule (`forme`, `probasMatchs`, `ajouterProbas` dans robot/recup.js) et range les chances dans les grilles. L'appli (`probas`) ne fait que les lire. Le navigateur ne peut pas lire le site FDJ lui-même (autre site : lecture bloquée). `percentagePlayed` (répartition des joueurs) est à 0 partout, même 2 jours avant la clôture : inutilisable. Pas de cotes (aucune source gratuite autorisée).
   - Estimation d'un match : taux victoires/nuls/défaites des 10 derniers matchs de chaque équipe, lissés vers la moyenne (poids 4), moyenne des deux équipes, × avantage du terrain observé (1 vs 2), normalisé. Sans données : 1/3 chacun.
   - Prudent : poids p³, grille simple. Audacieux : poids √p, favori ×0,4, grille simple. Malin : poids p + doubles (2 signes les plus probables) sur les 2 (LF7/8) ou 3 (LF12/15) matchs les plus serrés.
   - Affiché : « chance estimée d'avoir tout bon : 1 sur N ». Jamais présenté comme une prédiction. L'appli ne joue pas : il faut recopier la ligne au PMU ou dans l'appli FDJ.

## Environnement cloud

Environnement « prono-a-deux » : hôtes autorisés www.fdj.fr, media.fdj.fr, cdn-media.fdj.fr, anj.fr, www.anj.fr, www.pronosoft.com, www.pointdevente.parionssport.fdj.fr. Pas testable sur un vrai téléphone ; on ne voit pas les consoles Firebase/GitHub de l'utilisateur.
8. ✅ Demandes du 06/12/2026 :
   - **Gains et pertes communs** (« peu importe qui joue ») ; **équilibre des mises** : `compteGrille` (mise, gains, `paye` de chacun : commune selon le payeur, moitié chacun si PARTAGE, ses flash), `equilibre()` → « X a misé N € de moins : à lui de payer les prochains N € » (Rapports et carte « Mise et rapports »).
   - **Limite par saison** (saison = 1er juillet → 30 juin, jour de clôture, `saisonDe`) : carte « Saison » dans Rapports (misé, gagné, bilan, limite, saisons précédentes), alerte dans le Bulletin à partir de 80 %. Ne bloque rien.
   - **Copie de secours** (Rapports) : JSON `{app:'loto-foot', grilles, pronos visibles, valid, flash, reglages}` ; partage sur téléphone, téléchargement sur ordinateur. Pas d'import (pas demandé).
   - **Rappels** (`rappels`) : grilles choisies qui ferment dans les 48 h (validations manquantes, commune pas jouée), lien vers la grille ; rien n'est bloqué après la clôture (lignes à la main et scan toujours possibles ; seul le tirage au sort est fermé).
   - **Grilles selon mes pourcentages** (`viewPerso`, `grillesPerso`, `typesGrille`, `ppNorm`) : % 1/N/2 par match (pré-remplis avec l'estimation du robot), budget, type (simples, x doubles, y triples, seulement les combinaisons autorisées par la FDJ) ; méthode gloutonne : chaque grille part de la combinaison la plus probable pas encore couverte, puis triples et doubles là où ils ajoutent le plus ; chance « tout bon » = somme exacte des combinaisons couvertes (testé par force brute en LF7 ; en simples = les N plus probables). Pas prouvé optimal avec doubles/triples. Au plus 200 grilles.
9. ✅ 06/12/2026, demande : « dans les Loto Flash, enlève audacieux, prudent, malin ; je veux choisir ma mise, le nombre de grilles, le nombre de doubles et de triples ».
   - Boutons Prudent / Malin / Audacieux et `genFlash` **retirés** (les anciennes lignes gardent leur étiquette via `LIB`).
   - Carte Loto Flash : `viewGen` = nombre de grilles (`ppN`), triples par grille (`ppTr`, 0 → max de la formule), doubles par grille (`ppDb`, 0 → `maxDoubles[triples]`), mise totale (`ppB` : changer la mise recalcule le nombre de grilles, au plus 200) ; « Générer » → aperçu + chance → « Ajouter à mes flash » (`mode:'perso'`, étiquette « générée »).
   - Remplissage : `grillesPerso` (combinaisons les plus probables, voir point 8) avec les pourcentages des matchs : estimation du robot par défaut, modifiables dans « Pourcentages des matchs » (`.ppd`, enregistrés dans `flash.pp`, « Revenir à l’estimation de l’appli » = `ppreset`). Le bouton « Grilles selon mes pourcentages » n'existe plus (fondu dans cette carte).
10. ✅ Design (06/12/2026, demande : « du design avec des onglets, joli ; logo = ballon de foot noir et blanc »).
   - Logo : l'**émoji ⚽** (l'utilisateur trouvait le ballon dessiné « moche ») : texte dans l'en-tête (`.brand .ballon`, donc l'émoji du téléphone : Apple sur iPhone), `logo.svg` = émoji en texte (onglet du navigateur). Icônes `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png` : ⚽ de la police libre **Noto Color Emoji** (Google, licence OFL) sur pelouse rayée, car une image PNG ne peut pas utiliser l'émoji d'Apple (dessin un peu différent), liées dans `index.html` (pas de manifeste : pour ne pas changer la façon dont l'iPhone ouvre l'appli posée sur l'écran d'accueil). L'icône déjà posée sur un iPhone ne change pas : il faut la reposer.
   - Onglets principaux avec icônes ; sur téléphone (≤ 700 px) **barre d'onglets fixée en bas** (même élément `.tabs`, `#tb #tg #tr`).
   - **Onglets d'une grille** (`VUES`, `vue` gardé dans `localStorage vue`) : Pronos (matchs, résultats, validation) · Loto Flash (avec le nombre de lignes) · Mise et résultats (payeur, numéro, prix, rapports, suppression, résultat de la grille). L'en-tête de la grille (alertes, titre, puces) reste au-dessus. Après un scan validé → onglet Loto Flash. **Les tests cliquent `[data-vue=…]` avant d'agir.**
   - Couleur par formule dans le rail (LF7 violet, LF8 vert, LF12 bleu, LF15 rose), en-tête dégradé, rebond du ballon à l'ouverture (coupé si « réduire les animations »).
11. ✅ 06/12/2026, précision de l'utilisateur : « je veux que ce soit complètement aléatoire quand on génère une grille, sauf quand on met les pourcentages ; juste pas les mêmes grilles ».
   - Pourcentages **vides par défaut** (`ppDepart`) ; `ppSaisis(ppD)` = au moins une case remplie.
   - Aucun pourcentage → `grillesHasard(n, nb, doubles, triples, déjà)` : chaque signe 1 chance sur 3, triples et doubles sur des matchs tirés au sort (paire du double au sort), **jamais deux fois la même grille ni une grille déjà dans les flash** (`mode:'hasard'`, étiquette « au hasard », pas de chance affichée). « Générer » à nouveau = autre tirage.
   - Au moins un pourcentage → `grillesPerso` (les plus probables, point 8 ; match vide = 1/3 chacun ; combinaisons déjà dans les flash pas refaites), `mode:'perso'` « selon tes pourcentages ».
   - Boutons « Remplir avec l’estimation de l’appli » (`ppestim`, chances du robot) et « Tout effacer (retour au hasard) » (`ppreset`).
12. ✅ 06/12/2026, demande : « quand on met en commun nos grilles, mettre aussi en commun nos pourcentages et recalculer les grilles avec les pourcentages cumulés des deux ».
   - Onglet Pronos, une fois les deux grilles dévoilées : carte « Grille commune selon vos pourcentages » (`viewCommunPct`). `ppCommun(g)` : pourcentages de Tani et de Julien (`flash.pp`, saisis dans Loto Flash), chacun ramené à 100 %, **moyenne** match par match ; un seul a rempli → ses chiffres ; personne → 1/3 (à égalité, l'ordre 1, N, 2 décide : le 1 est pris, ce n'est pas du hasard).
   - Triples / doubles (limites FDJ) → « Calculer la grille commune » (`grillesPerso(ppCommun, 1, …)`) → aperçu, chance, mise → « Mettre dans la grille commune » (`setPick('COMMUNE')`, remplace l'actuelle, prévenu).
   - Limite connue : les pourcentages sont dans `flash/…` (lisibles par l'autre avant le dévoilement, règles inchangées).

13. ✅ 08/12/2026, l'utilisateur : « dans grilles à venir, Ligue 2, le Loto Foot n°100 a Saint-Étienne – Nancy, ils ne sont pas en Ligue 2 ; je n'ai pas la grille de vendredi ».
   - Vérifié : le robot tourne ; la grille de vendredi (LF8 n°172, 11/12) est bien lue chez la FDJ et passe le filtre Ligue 2 (5 matchs sur 8). Saint-Étienne et Nancy **sont** en Ligue 2 en 2026-27 (classement public). Le « n°100 Saint-Étienne – Nancy » est un **exemple fictif du mode aperçu** (`exemplesCat`) : l'utilisateur était en `?apercu` (cause non connue, peut-être l'icône de l'écran d'accueil).
   - Correction : bandeau rouge `bandeauApercu()` en haut du bulletin, du catalogue et des résultats (« rien n'est enregistré, grilles d'exemple fictives ») + lien « Ouvrir la vraie appli » (`vraieAdresse()` = même adresse sans `apercu`) ; chaque grille d'exemple porte « Exemple fictif » (`.fictif`).
14. ✅ 08/12/2026, demande : « un onglet paramètres pour mettre à jour manuellement si ça ne marche pas, et des réglages d'apparence ».
   - 4ᵉ onglet **Paramètres** (`#parametres`, `#tp`, `viewParam`), visible même avant la connexion (sauf la copie de secours).
   - **Mise à jour de l'appli** : `VERSION` dans app.js (**à changer à chaque modification, avec les trois `?v=` d'index.html** : app.js, config.js, style.css — le test smoke vérifie qu'ils sont égaux). `chercherMaj()` relit `app.js?verif=` sans cache à l'ouverture (2,5 s), au retour dans l'appli et toutes les 10 min → bandeau « Nouvelle version / Mettre à jour » (`bandeauMaj`, `.majb`) ; **jamais de rechargement sans le bouton**. `majApp()` : envoie les modifications en attente, recharge les fichiers (`cache:'reload'`), rouvre l'appli avec `?maj=` (retiré ensuite de l'adresse). Boutons « Rechercher une mise à jour » et « Recharger l'appli ».
   - **Grilles de la FDJ** : dernière récupération du robot, « Relire les grilles maintenant » (`startData()`). L'appli ne peut pas lancer le robot (il faudrait une clé secrète dans la page publique) : lien vers la page du robot sur GitHub (Run workflow).
   - **Apparence** (par téléphone, `localStorage theme | taille | anim`, appliquée tôt par un petit script dans index.html et par `appliquerApparence`) : thème Automatique/Clair/Sombre (`data-theme`), taille du texte Normale/Grande/Très grande (`data-taille`, `zoom` sur `main`), animations Oui/Non (`data-anim`).
   - **Compte** (connecté, changer de joueur, se déconnecter) et **copie de secours** (déplacée depuis Rapports).
15. ⏳ 08/12/2026, l'utilisateur : « la grille la plus loin dans Grilles à venir, c'est celle d'aujourd'hui, je n'ai pas celle de vendredi ».
   - Vérifié côté robot : les grilles du 10 au 13/12 (dont LF8 n°172 de vendredi) sont **déjà en base** (passage lancé à la main à 14h31 : 0 nouvelle, 0 mise à jour). Les « 14 jours » ne concernent que les grilles déjà clôturées gardées pour un ticket PMU ; la FDJ ne publie les grilles à venir que quelques jours avant.
   - Compte rendu du robot (nouvelle ligne « En base ») : la LF8 n°172 est en base mais **pas** parmi les grilles à venir non choisies → elle est **déjà choisie** (donc dans le Bulletin, et retirée de « Grilles à venir »), ou rapprochée d'une grille ajoutée à la main pour ce jour. Avec le filtre « Ligue 2 », il ne restait que la grille du jour : c'est très probablement ce que l'utilisateur a vu. Pas confirmé sur son téléphone.
   - Correction : « Grilles à venir » montre désormais **toutes** les grilles pas encore clôturées ; celles déjà choisies sont marquées « ✓ Dans le Bulletin · ouvrir » (`.cat.choisie`, bouton `data-sel`). Le robot écrit le **nombre** de grilles à venir déjà choisies (pas lesquelles : compte rendu public).
   - Ajouté : `listenCol` avec `includeMetadataChanges` → `gCache` (grilles venues seulement de la mémoire du téléphone) : alerte « Grilles pas à jour » en haut de Grilles à venir (`etatGrilles`) ; Paramètres → Grilles de la FDJ : « Sur ce téléphone : N grilles à venir, la plus lointaine : …, reçues à HH:MM depuis la base / la mémoire du téléphone » (`resumeGrilles`). Le robot écrit dans son compte rendu la liste des grilles à venir en base.
   - Robot désormais **toutes les 3 heures** (`23 */3 * * *`), pour qu'une grille publiée dans la journée arrive plus vite. Dépôt public : minutes GitHub Actions gratuites.
16. ✅ 10/12/2026, demande : « un QR code à imprimer qui ouvre l'appli avec des animations ».
   - `imprimer/qr-loto-foot.pdf` (A4) et `.png` : carte verte « Loto Foot / Tani & Julien », QR code de `https://outilsmalins.github.io/Pronos-Loto-Foot/?qr` (correction d'erreur H, ⚽ au centre), « Scanne-moi, on joue ! ». Fabriqué hors du dépôt (paquet npm `qrcode`, rendu Chromium) ; relu par `jsqr` sur l'image (adresse exacte retrouvée). Pas essayé avec un vrai appareil photo.
   - `?qr` dans l'adresse → `intro()` : écran vert (terrain), ballon qui roule puis rebondit, « Loto Foot » lettre par lettre, confettis, ~3,3 s, une touche pour passer ; `qr` retiré aussitôt de l'adresse (l'icône posée depuis cette page ne rejoue pas l'animation). Rien si « Animations : Non » ou « réduire les animations » du téléphone.
   - Limite : sur iPhone, l'appareil photo ouvre le lien dans **Safari**, pas dans l'appli posée sur l'écran d'accueil (Safari peut demander de se reconnecter).
17. ✅ 11/12/2026, demandes : « valider mes Loto Flash (je ne sais pas si c'est compté) », « chacun fait ses flash de son côté (8 € chacun), mais ça va ensemble », « remettre à zéro les rapports (je fais des essais) », « animation d'environ 5 s au lancement, sympa, stylé ».
   - **Validation des flash** : `flash.etat` = `'brouillon'` (pas validés, **pas comptés** dans Rapports, saison, équilibre, limite) ou `'joue'` (+ `joueLe`). Toute modification (`setFlash` : génération, ligne à la main, scan, prix, case) remet en brouillon. Anciens flash sans `etat` : comptés comme avant (`flashJoue`, `fstats().joue`). Carte `valFlash` sous « Flash de <moi> » : « Valider mes flash (X €) » (refusé si ligne incomplète ou refusée par la FDJ) / « ✓ Tes flash sont validés … Modifier mes flash ». Validés = plus de génération ni de modification (les pourcentages restent modifiables : `viewGen(g, src, seulPct)`). En-tête de chaque colonne : « ✓ validés » / « pas validés ». Rappel 48 h : « tes flash ne sont pas validés ». Règles Firestore inchangées (champs libres dans `flash`).
   - Chacun valide **ses** flash : mise au nom de celui qui les joue (équilibre), gains communs. « Qui a payé » (onglet Mise) = grille commune seulement (dit à l'écran) ; récapitulatif `mises(g)` (commune, flash de chacun, total compté).
   - **Remise à zéro des rapports** (Paramètres, `viewRaz`) : liste cochée des grilles comptées (décocher une vraie grille), « Oui, ne plus compter N grilles » → `grilles.horsRapports` = date ISO de la remise à zéro ; **rien n'est effacé** (Bulletin inchangé) ; « Annuler la dernière remise à zéro » (`derniereRaz`). Par grille : onglet Mise → « Compter cette grille dans les Rapports ? Oui / Non (essai) » (`horsRapports:'manuel'`). `enRapports()` remplace `mesGrilles()` dans les Rapports, la saison et l'équilibre. Aussi « Remettre l'apparence par défaut ».
   - **Animation de lancement** (`intro()`, **à chaque ouverture**, ~5 s puis fondu, touche = passer) : stade la nuit, projecteurs qui balaient, pelouse en perspective, ballon qui roule, jongle, frappé (onde, éclair, confettis), « LOTO FOOT » lettre par lettre qui s'illumine, flashs des photographes, barre de chargement. Réglage Paramètres → Apparence → « Animation au lancement » (`localStorage intro`) ; rien si « Animations : Non » ou réduction des animations du téléphone. Le QR code (`?qr`) joue la même. Les tests posent `window.__PRONO_NOINTRO = true` (sinon l'animation cache l'appli 5 s).
18. ✅ 12/12/2026, demandes : « un onglet Mes jeux, un onglet Bilans, un onglet Préparer, et un À jouer pour valider si je l'ai joué ou non », « je ne comprends pas le meilleur score du rapport personnel ».
   - **5 onglets** (`route()`, `ONG`) : **Préparer** (`#preparer`, `viewBul` : « Mes grilles » / « Grilles FDJ à venir » `prepTop`, vues Pronos · Loto Flash · Infos ; grilles pas jouées, ou fermées depuis moins de 14 j sans rien de joué), **À jouer** (`#ajouer`, `viewAJouer` : grilles choisies à venir ; affichage « à recopier » ; commune : « Je l'ai jouée, payée par Tani / Julien / Moitié chacun » (`payeur`) ou « On ne la joue pas » (`nonJouee:true`) ; mes flash : « ✓ Je les ai joués » (`etat:'joue'`) ou « Je ne les joue pas » (`etat:'nonjoue'`, pas comptés) ; Annuler ; pastille rouge `#ajNb` = nombre de choses à marquer), **Mes jeux** (`#jeux`, `viewJeux` : grilles jouées, vues Résultats · Loto Flash · Gains), **Bilans** (`#bilans`, ancien Rapports), **Paramètres**. Les anciennes adresses `#bulletin`, `#rapports`, `#grilles` marchent toujours. Le bouton « Valider mes flash » de Préparer est remplacé par l'onglet À jouer. QR code FDJ scannable : **pas fait** (format FDJ non public, refusé de l'inventer).
   - **Meilleur score** du Bilan personnel : « Meilleur résultat de ses pronos : X bons sur N » (grille perso, jouée ou non, sur les grilles terminées) + nom de la grille ; idem « Meilleure ligne flash » ; phrase d'explication sous le tableau.
   - Test `web.test.js` : la date de la grille ajoutée à la main = demain (elle était écrite en dur).
19. ✅ 12/12/2026, demande (avec une capture d'une autre appli de pronostics, non gardée dans le dépôt) : « dans Préparer, un peu comme sur la photo, avec le petit bouton Préparer pour sélectionner la grille », « un mode manuel si tu ne peux pas récupérer les grilles », « rien de plus ».
   - **Préparer = la liste des grilles** (`viewCat`, routes `#preparer`, `#grilles`, `#bulletin`) : grilles pas clôturées, la plus proche d'abord ; chaque carte : titre « Loto Foot 12 n°109 » sur fond de la couleur de la formule, « Validation avant dimanche 13 décembre 14h55 » (`fvalid`), matchs numérotés domicile (à droite) | extérieur (`.pm`), gros bouton **« Préparer LF 12 »** (`data-jouer` : choisit la grille pour les deux, l'ouvre sur Pronos). Déjà choisie : « ✓ Continuer LF 12 · <état> » (`data-sel`). Filtres gardés. Rappels en haut. Carte **« Grille pas dans la liste ? → + Ajouter une grille à la main »** (mode manuel, toujours là). « Déjà clôturées » (14 j, rien de joué) : « Ajouter un ticket joué ».
   - **Une grille ouverte** = `#grille` (`viewBul`) : « ← Toutes les grilles » + la grille (Pronos · Loto Flash · Infos). Le défilé (`.rail`) et le bouton « Mes grilles / Grilles FDJ à venir » sont retirés de Préparer (le défilé reste dans Mes jeux). Changement d'onglet = retour en haut de l'écran.
20. ✅ 12/12/2026, demande : « en haut, Connecté : il doit être impossible de passer d'un nom à un autre ; Tani est associé à mon mail et Julien au sien ».
   - **Règles** : `nomDuCompte()` = 'TANI' pour l'adresse de Tani, 'JULIEN' pour celle de Julien (adresses factices dans le dépôt, à remplacer **aussi** dans cette fonction en collant les règles) ; `estJoueur(nom)` = `nomDuCompte() == nom` (plus le document `joueurs`). `joueurs/{nom}` et `users/{uid}` : seulement son propre nom, jamais effacés. Nouveau `qui/{nom}` : lecture permise seulement pour son propre nom.
   - **Appli** : `quiSuisJe()` lit `qui/TANI` puis `qui/JULIEN` sur le serveur ; celui qui est permis = le nom (puis `joueurs`/`users` mis à jour). Plus d'écran « Qui es-tu ? » ni de bouton « Changer » (en-tête) / « Changer de joueur » (Paramètres), `quitter()` retiré. Si les anciennes règles sont encore en place (ou pas de réseau) : ancien chemin (`users/{uid}.nom`), sans bouton « Changer ».
   - Demande suivante : « enlève le truc en haut de l'appli pour changer » → `#me` vide dans la vraie appli (le choix Tani/Julien reste seulement en mode aperçu). Changer de compte = Paramètres → « Se déconnecter » (retour à l'écran « Se connecter avec Google »), puis se reconnecter avec l'autre compte Google. Bouton « Se déconnecter » aussi sur l'écran « Qui es-tu ? » (anciennes règles).
21. 15/12/2026, demande : « tu ne peux pas faire les modifications toi sur Firebase ? » → Claude n'a pas accès à la console. Tâche GitHub **« Règles Firebase »** (`.github/workflows/regles.yml`, `robot/regles.js`) : avec la clé du robot (`FIREBASE_SERVICE_ACCOUNT`), retrouve les adresses des comptes reliés à `joueurs/TANI` et `joueurs/JULIEN` (Auth), vérifie qu'elles sont **déjà** dans les règles en place (sinon rien), remplace les adresses factices de `firestore.rules`, publie (`releaseFirestoreRulesetFromSource`) puis relit. **Aucune adresse dans le journal** (public ; messages nettoyés par `nettoyer`). Se lance quand `firestore.rules`, `robot/regles.js` ou le workflow changent sur main, ou à la main (case « essai »). Test sans réseau : `node tests/regles.test.js` (13 cas). **Pas vérifié au moment de l'écrire** : que la clé du robot a le droit de lire/publier les règles et de lire les comptes (Auth).
