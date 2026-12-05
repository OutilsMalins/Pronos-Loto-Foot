# Prono à deux — récap pour Claude Code

Appli web de **Tani** et **Julien** pour leur Loto Foot 8 de la FDJ (grilles **à dominante Ligue 2** uniquement).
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

## Hébergement et comptes

- Dépôt : `OutilsMalins/Pronos-Loto-Foot` (public). Adresse prévue : https://outilsmalins.github.io/Pronos-Loto-Foot/ (GitHub Pages, branche `main`, dossier racine — à activer par l'utilisateur).
- Firebase : projet « Loto Foot » (id `loto-foot-171b8`, formule Spark), connexion Google, Firestore `(default)`. Config web dans `config.js` (`FIREBASE`), elle n'est pas secrète.
- Comptes autorisés : Tani et Julien (adresses Gmail, **jamais dans le dépôt**).

## Fichiers

```
index.html      la page (en-tête pelouse, onglets Bulletin / Rapports)
style.css       style de la maquette (Barlow / Barlow Condensed, clair/sombre, cases 34 px, cartes < 760 px)
config.js       réglages : clubs de Ligue 2 de la saison, prix d'une combinaison, grilles autorisées, config Firebase
app.js          toute l'appli (rendu innerHTML + délégation d'événements, comme la maquette)
firestore.rules COPIE DE RÉFÉRENCE des règles (adresses FACTICES ; les vraies se collent dans la console)
tests/smoke.js       Playwright, mode aperçu (?apercu) : calculs, secret des grilles, commune, flash, rapports, captures 390/1280 px
tests/rules.test.js  règles dans l'émulateur Firestore (48 cas)
tests/web.test.js    page réelle + émulateur (auth + base) + deux navigateurs Tani/Julien (24 vérifications)
tests/package.json, tests/firebase.json   outils de test (firebase-tools, rules-unit-testing, SDK servi en local)
```

Commandes :
```bash
node tests/smoke.js                 # Playwright déjà installé dans l'environnement cloud
cd tests && npm install             # une fois (Java requis pour l'émulateur)
npm run test:rules
npm run test:web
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

- `grilles/lf8-AAAA-MM-JJ` (date de clôture) : `{numero ('' = pré-liste), date, heure, matchs:[{d,e}]×8, res:[''|'1'|'N'|'2'|'A']×8, prix, r8, r7, payeur: ''|TANI|JULIEN|PARTAGE, alerte?, exemple?}`
- `pronos/{gid}_{TANI|JULIEN|COMMUNE}` : `{g, j, c:[8 chaînes '1','N2','1N2'…]}`
- `valid/{gid}_{NOM}` : `{at}`
- `flash/{gid}_{NOM}` : `{g, j, prix, lignes:[{c:[8 chaînes]}]}` — une ligne flash peut avoir des doubles/triples (flash « malin » FDJ)
- `joueurs/{NOM}` → `{uid}` et `users/{uid}` → `{nom}` (étape 2)

## Règlement FDJ (lu le 05/12/2026)

Source : règlement « Loto Sports », https://cdn-media.fdj.fr/static/contrib/files/pdf/reglement-loto-sports-31-juillet-2026.pdf (dernière modification 8 juin 2026).
- Grille simple Loto Foot 8 : **1 €** ; double ×2, triple ×3 (art. 7.2). **Grilles autorisées** (art. 5.2.7) : 0 triple → 5 doubles max ; 1 → 3 ; 2 → 2 ; 3 → 0. Maximum **36 €** par grille (2 doubles + 2 triples). Un bulletin a 2 grilles LF8 ; un flash peut générer jusqu'à 10 jeux. → `config.js LF8_MAX_DOUBLES`, avertissement « refusée par la FDJ ».
- **2 rangs** : 8/8 et 7/8 (art. 10.1.2).
- **Match annulé/reporté = réputé gagnant pour tous** (art. 6.1) → résultat « A ». 3 annulés ou plus (5 matchs restants) → événement annulé (art. 6.3) : seulement un avertissement ; ce que devient la mise n'a pas été vérifié.
- Exceptionnellement 7 matchs : 8ᵉ ligne neutralisée (art. 4.2) — pas géré (saisir « A » sur le 8ᵉ donne le même calcul).
- Flash FDJ : « malin » (terminal PMU et appli, simples/doubles/triples selon les choix des autres joueurs), « prudent » et « audacieux » (appli ParionsSport seulement, grilles simples, cotes les plus faibles / les plus fortes).

## Calculs (`calc`)

Combinaisons = produit du nombre de signes ; mise = combinaisons × prix. Polynôme match par match (bons·x + mauvais) : x⁸ = lignes à 8 bons, x⁷ = à 7 bons. Gains seulement quand les 8 résultats sont saisis. Dépenses : commune pour le payeur (moitié chacun si PARTAGE, rien si non jouée) ; flash pour leur joueur.

## Avancement

1. ✅ Page tirée de la maquette, aperçu en mémoire, tests (05/12/2026).
2. ✅ Firebase : connexion Google, « Qui es-tu ? », adaptateur Firestore (05/12/2026). Testé avec l'émulateur, **pas encore avec le vrai projet ni sur un vrai téléphone** (popup Google dans l'appli posée sur l'écran d'accueil d'un iPhone : non vérifié).
3. ✅ Règles strictes écrites et testées (émulateur). L'utilisateur avait collé des règles provisoires (seulement les deux e-mails) le 05/12 ; les règles complètes sont à coller dans la console (avec les vraies adresses).
4. GitHub Pages (Settings → Pages → Deploy from a branch → main / root) : à faire par l'utilisateur (l'API Pages est refusée depuis l'environnement cloud). Domaine `outilsmalins.github.io` à autoriser dans Firebase Auth (demandé à l'utilisateur, pas vérifié).
5. Workflow de récupération des grilles (lundi et jeudi ~10h12 Paris + manuel) : Pronosoft (vérifier ses conditions d'utilisation avant) + numéro FDJ ; compte de service en secret GitHub ; ne touche jamais résultats/rapports/prix/pronos/validations/flash ; matchs changés avec pronos existants → champ `alerte`.
6. Scan de ticket **gratuit** : Tesseract.js dans le navigateur, testé sur une vraie photo ; sinon IA à offre gratuite derrière un relais gratuit (à vérifier). Toujours une vérification avant d'enregistrer.
7. Flash « prudent / audacieux / malin » à nous (source gratuite de cotes ou de classement à trouver).

## Environnement cloud

Environnement « prono-a-deux » : hôtes autorisés www.fdj.fr, media.fdj.fr, cdn-media.fdj.fr, anj.fr, www.anj.fr, www.pronosoft.com, www.pointdevente.parionssport.fdj.fr. Pas testable sur un vrai téléphone ; on ne voit pas les consoles Firebase/GitHub de l'utilisateur.
