# Audit E2E produit — Wroket (prod)

**Date** : 2026-12-13  
**Cible** : https://wroket.com · https://api.wroket.com  
**Comptes** : `francois@broudeur.com` (admin, Early Bird) · `team@wroket.com` (Chrome CDP **9223**, collab + bases partagées vérifiés)  
**Verdict global** : **GO conditionnel** — socle métier fluide ; qualité High Quality bloquée par PWA cassée, soft-404, métriques admin incohérentes, nommage de plan flou, et plusieurs promesses landing / gating.

Objets `[AUDIT]` créés puis nettoyés (tâches, note, projet).

---

## Synthèse exécutive

### Bloquants / NE_TIENT_PAS

| # | Zone | Problème |
|---|------|----------|
| 1 | PWA | `/manifest.webmanifest` et `/sw.js` redirigent 307 vers `/login` → install PWA / service worker cassés (erreur console « script behind a redirect »). |
| 2 | Routing | Chemins inconnus (`/about`, `/blog`…) → **200 + redirect login** (soft-404), pas de page 404 claire. |
| 3 | Portail client | `publicUrl` API = `https://wroket.com/portal/:token` alors que la route réelle est `/share/portal/:token` ; `/portal/...` renvoie vers login. |
| 4 | Admin stats | « Google SSO : **0** » alors que le compte admin et d’autres utilisent Google SSO. |
| 5 | Admin invitations | Compteur « Invitations envoyées : **8** » vs tableau « Aucune invitation envoyée ». |
| 6 | Time tracking | Chrono **actif depuis 2026-07-03** (~235k minutes) sans fin visible — dette UX / données. |

### À améliorer (friction / flou)

- Landing promet Notion/Monday/Slack/Teams/calendriers sans condition de palier ; docs/pricing réservent Small teams+ / Early Bird.
- Nommage plans : Settings affiche **« Pro »** ; Admin liste **« 1st in »** ; Pricing = Free / 1st in / Small / Large — vocabulaire incohérent.
- Outlook connecté mais « Aucun calendrier disponible » alors que MCP listait un calendrier Microsoft bookable.
- Radar Eisenhower : axes / libellés (PRIORISER vs FAIRE) et mini-démo landing (« Planifier » vs « Différer ») divergents.
- Privacy bilingue cassée (`/privacy` en anglais) ; doublon `/privacy` vs `/privacy-policy.html`.
- Mobile marketing : pas de lien Tarifs dans le header ; zones tactiles petites.
- Archives : tâches **complétées** encore taguées « En retard ».
- Notes : bouton « Paramètres » là où l’utilisateur attend « détails » (déjà noté dans une note produit).
- Timesheet projet : empty + CSV seulement — pas de filtre personne / période / rollup (sprint roadmap, OK si non vendu).
- Accueil « À traiter » : libellé **Invalid Date** sur tâche sans échéance (`[AUDIT-FULL]` puis reproduit sur tâches projet).

### Tient (parcours cliqués)

- Santé API OK (Firestore, flush OK, drift `skipped_lazy_boot`).
- Auth SSO Google → dashboard (session François).
- Coque nav : Accueil, Tâches, Agenda, Données, Projets, Collaboration, Archive, Feedback, Paramètres, **Administration**.
- Accueil : stats, Radar, Ma semaine, Assist PMO, CTA import.
- Tâches : création UI + modale « Planifier maintenant ? », Liste/Cards/Radar, persistance.
- Agenda Jour/Semaine/Mois ; Gérer agendas Google (défaut ★) + Outlook compte.
- Projets : liste, détail Pilotage / Liste / Kanban / Gantt / Docs, réglages (sous-projets, portail, timesheet, custom fields), lien partage RO.
- Notes : éditeur, PJ, historique, bases.
- Équipes : 3 équipes, 2 collabs ; dashboard → portefeuille / capacité / OKR.
- Admin : 8 onglets chargent (stats, users, engagement, activité, sessions, intégrations, ops, RGPD).
- Paramètres : profil, abonnement, hub intégrations (Slack/Discord/Google Chat connectés).
- Archives tâches utilisables.

### Non vérifié (impossible ou hors périmètre session — pas « oublié »)

- Compte **Free** (gating intégrations) — seul Early Bird / admin testé ici.
- **DnD** Kanban/Gantt + modales contrainte 422/409 (pas de drag automatisé sur cette passe).
- **Meet / Teams** création + invité externe réel ; **Stripe Checkout** ; **install PWA** (manifest cassé) ; **Web Push** sur cet appareil ; **extension CWS** publique.
- Envoi réel **Slack / Discord / webhook test** ; import **Notion/Monday** bout-en-bout (pages `/migrate/*` **ouvertes** — TIENT).
- **Suppression de compte / erase RGPD** (arrêt avant confirmation destructive).
- **Export PDF pilotage** dans navigateur agent (CSV OK).
- **Palette ⌘K**, modale **Feedback**, **templates** tâches, **création portail client** (formulaire vu, pas de token créé).
- **Partage note** document (base partagée team@ **OK** — voir **D**).

---

## D. Inventaire exhaustif features (passe « tout créer » — 2026-12-13 ~18h32)

Création bout-en-bout **`[AUDIT-FULL]`** (API + vérif UI François), puis **nettoyage** (DELETE/204). Balayage **24 routes** connectées sur profil **team@** (Chrome 9223) — toutes chargent sans écran d’erreur.

| Domaine | Feature / route | Action | Verdict |
|---------|-----------------|--------|---------|
| API | `POST` projet, phase, tâche liée | 201 / 200 | TIENT |
| API | `POST` note + contenu | 201 ; éditeur affiche corps | TIENT |
| API | `POST` base + ligne | 201 ; tableau + vues Tableau/Board/Calendrier | TIENT |
| API | `POST` contact | 201 ; `/teams?section=contacts` liste **Audit Full** | TIENT |
| API | `POST` équipe | 201 ; visible dans sélecteurs équipe | TIENT |
| UI | Menu **Créer** | Tâche / Projet / Note / Palette ⌘K listés | TIENT |
| UI | Projet audit liste + board | Phase + tâche visibles, Gantt miniature | TIENT |
| UI | Bases `?section=databases&db=…` | Ligne « Ligne audit », + Relation, import Notion | TIENT |
| Collab | Partage base **RW** → team@ | `sharedAuditDbs` côté team ; page bases partagées | TIENT |
| Accueil | Assist **Planifie ma semaine** | Modale + créneau proposé + Annuler | TIENT |
| Accueil | Assist **Résume les risques** | Modale retards structurés | TIENT |
| Accueil | Radar 4 modes | Eisenhower / Pression / ROI / Charge×urgence cliquables | TIENT |
| Routes | `/okr`, `/teams/capacity`, `/notifications`, `/extension/connect` | Chargent (team sweep) | TIENT |
| Routes | `/projects/import`, `/migrate/notion`, `/migrate/monday` | Formulaires visibles | TIENT |
| Routes | Archives `tasks/projects/teams/data/notes` + sous-routes data | Chargent | TIENT |
| Routes | `/settings`, `/admin` (8 onglets) | Chargent ; métriques admin déjà signalées P0 | TIENT / métriques P0 |
| Équipes | Collaborateurs + créer équipe (écran `/teams`) | Présent ; pas de nouvelle invite envoyée | TIENT (lecture) |

Objets `[AUDIT-FULL]` supprimés après tests (projet, tâche, note, base, contact, équipe).

---

## C ter. Collab deux comptes (François → team@, 2026-12-13 ~18h27)

| Étape | Compte / outil | Résultat | Verdict |
|-------|----------------|----------|---------|
| Session team | Chrome CDP 9223 | `email: team@wroket.com`, Early Bird, calendrier Google OK | TIENT |
| Création + délégation | François (navigateur agent) `POST /todos` → `assignedTo` team@ | `assignmentStatus: pending` | TIENT (API) |
| Vue délégant | `/todos/delegated` | Ligne « [AUDIT-COLLAB]… », statut **En attente** puis **Acceptée** après accept team | TIENT |
| Vue assigné | team `GET /todos/assigned` | 2 entrées (double création accidentelle) ; badge UI **Attribuées 2** | TIENT |
| Liste team « Attribuées » | Playwright sur Chrome 9223 | Titre visible dans le DOM | TIENT |
| Acceptation assigné | team `PUT /todos/:id` `{ assignmentStatus: "accepted" }` | 200 | TIENT |
| Bouton **Accepter** en UI | Playwright (scope Attribuées) | **Non visible** (acceptation faite via API ; CTA à localiser manuellement si écart UX) | partiel |
| Nettoyage | DELETE les 2 tâches `[AUDIT-COLLAB]` | 200 | OK |

**Note** : `GET /todos` seul ne contient pas les tâches reçues — il faut `GET /todos/assigned` (comportement attendu, à garder en tête pour scripts d’audit).

---

## C bis. PMO projet (complément — projet « J<>F », 2026-12-13 ~18h23–18h26)

Parcours dédié **pilotage / comité / partage / portefeuille**, au-delà du smoke rapide sur `[AUDIT]` lors du premier passage.

| Contrôle | Résultat | Verdict |
|----------|----------|---------|
| Onglet **Pilotage** — KPI (actives, retard, risque, sans échéance), santé `undated`, % complétion | Cohérent avec 2 tâches (1 complétée) | TIENT |
| **Pack comité** | CSV `wroket-committee-J-F-2026-12-13.csv` + toast « Snapshot pilotage mémorisé » + ligne « Dernier snapshot » | TIENT (CSV) |
| **Export → CSV pilotage** | `wroket-steering-J-F-2026-12-13.csv` (356 o, KPI + phases) | TIENT |
| **Export → PDF** | Aucun fichier `wroket-steering-*.pdf` téléchargé dans la session navigateur agent ; pas de message d’erreur visible | NON_VERIFIE |
| **Assist PMO — Prépare mon comité** | Modale avec synthèse + **lien partage** ; texte exploitable | TIENT (preview) |
| Lien dans Assist (token « Portal ») | `expiresAt` 2026-11-07 dépassé → page partagée « Lien expiré ou révoqué » alors que le lien n’est pas révoqué | A_AMELIORER |
| **Partage lecture seule** — création (libellé, 30j, 3 onglets) | Lien créé, copie, révocation OK | TIENT |
| Vue `/share/project/:token` (lien valide, sans login) | Pilotage + onglets Kanban/Gantt, expiration affichée | TIENT |
| Onglets **Liste / Kanban / Gantt / Docs** | Liste (assignation, planifier), Kanban colonnes, Gantt visible, Docs empty + « Nouvelle note » | TIENT |
| **Réglages projet** (déplié) | Sous-projets, accès RACI (francois + julie), portail client, timesheet vide + export CSV, champs perso | TIENT |
| **Portefeuille** `/teams/portfolio` | Vide en périmètre « Personnel » ; ligne **J<>F** visible quand périmètre = équipe **J<>F** (santé, 50%, retards 0) | TIENT (avec nuance périmètre) |
| Filtre **À risque seulement** (liste projets) | Présent ; non testé avec tâche tag `risk` | partiel |
| **Jalons** — formulaire | Bouton Ajouter désactivé sans date/libellé (attendu) | TIENT |
| Carte liste « J<>F » affiche **0 tâches** | Détail projet affiche **2 tâches** | A_AMELIORER (compteur liste) |
| Temps attribué (pilotage) | 1h30m sur phase + total projet | TIENT |

---

## A. Santé & public

| Contrôle | Résultat | Verdict |
|----------|----------|---------|
| `GET /health` | `status: ok` | TIENT |
| `GET /health/ready` | 200, Firestore ok, flush ok | TIENT |
| Landing + flip cards + i18n + thème | OK | TIENT |
| SEO `/agenda-taches`, `/matrice-eisenhower`, `/gestion-taches-equipe` | OK | TIENT |
| `/pricing` 4 paliers + modal contact Annuler | OK ; pas de Checkout (assumable) | TIENT |
| Login / register / forgot | OK | TIENT |
| Soft-404 URLs inventées | Redirect login 200 | NE_TIENT_PAS |
| PWA manifest/SW | Redirect login | NE_TIENT_PAS |
| `/privacy` | Anglais sur site FR | A_AMELIORER |
| Docs 12 guides | OK | TIENT |

---

## B. Coque, Accueil, Tâches

| Contrôle | Résultat | Verdict |
|----------|----------|---------|
| Nav complète + Admin visible | OK Early Bird | TIENT |
| Accueil Radar + Ma semaine + Assist | OK ; tâches audit visibles | TIENT |
| Création tâche UI | Compteur 5→6 + dialog planifier | TIENT |
| Déléguées | Empty state clair + lien | TIENT |
| Filtres Toutes/Perso/Attribuées/Déléguées | OK | TIENT |

---

## C. Agenda & projets

| Contrôle | Résultat | Verdict |
|----------|----------|---------|
| Agenda + 2 calendriers externes | Affiché | TIENT |
| Google bookable + ★ défaut | OK | TIENT |
| Outlook « aucun calendrier » | Compte connecté, calendriers absents UI | A_AMELIORER / NE_TIENT_PAS |
| API book+clear créneau Google | OK (smoke MCP) | TIENT |
| Projet `[AUDIT]` onglets | Pilotage, Liste, Kanban, Gantt, Docs | TIENT |
| PMO projet réel « J<>F » | Voir section **C bis** (pack/export, partage, portefeuille équipe) | TIENT / partiel |
| Réglages : portail, timesheet, champs | Présents ; timesheet vide (attendu sans sessions) | TIENT / partiel |
| `publicUrl` portail `/portal/` | Mauvaise URL | NE_TIENT_PAS |

---

## D. Données, équipes, paramètres

| Contrôle | Résultat | Verdict |
|----------|----------|---------|
| Notes éditeur + sync | OK | TIENT |
| Bases listées | OK | TIENT |
| Contacts | Répertoire vide | TIENT (vide) |
| Équipes / dashboard / liens PMO | OK | TIENT |
| Settings Abonnement « Pro » vs Admin « 1st in » vs Pricing | Vocabulaire divergents | A_AMELIORER |
| Intégrations Slack/Discord/Chat | Connectés ; test non envoyé | TIENT |
| Notion/Monday/Teams | Non connectés + CTA | TIENT |

---

## E. Admin (8 onglets)

| Onglet | Résultat | Verdict |
|--------|----------|---------|
| Statistiques | Chiffres ; SSO Google=0 ; invites 8 vs table vide | NE_TIENT_PAS (métriques) |
| Utilisateurs | 12 users, plans, Early bird | TIENT |
| Engagement | DAU/WAU/MAU + adoption | TIENT |
| Activité | Journal + filtres + CSV | TIENT |
| Sessions | François multi + team@ aujourd’hui | TIENT |
| Intégrations | Webhooks/Slack/calendriers | TIENT |
| Ops | Plateforme OK, Firestore, leads pricing | TIENT |
| RGPD | Registre + pointers export/delete | TIENT |

Aucune écriture billing / relance / suppression effectuée.

---

## F. Promesses vs produit

| Promesse | Statut |
|----------|--------|
| Radar / Eisenhower | Tenue et visible ; libellés/axes à harmoniser |
| Agenda + sync Google/Outlook | Tenue (Google) ; Outlook calendriers UI flou |
| Kanban / Gantt / phases | Tenues et visibles |
| Collaboration équipes | Tenue ; **délégation François → team@** vérifiée (section C ter) |
| Imports Notion/Monday | Tenus derrière gating ; landing trop large |
| Slack / Discord / Teams / Chat | Slack/Discord/Chat connectés ; Teams OAuth seul insuffisant (copy OK) |
| Notifications & rappels | Hub présent ; push OS NON_VERIFIE |
| Checkout self-service | Non vendu comme dispo ; FAQ « bientôt » — OK |
| Timesheet équipe + rollup | Roadmap Next — panneau minimal, pas de survente forte |
| MCP / Assist PMO | Assist visible Accueil + Projet ; MCP dans Settings |

---

## Axes de fix (priorisés)

### P0 — confiance / qualité perçue

1. Servir `manifest.webmanifest` + `sw.js` **sans** auth redirect.
2. Vraie 404 pour routes inconnues (pas login soft-404).
3. Corriger `publicUrl` portail → `/share/portal/:token`.
4. Corriger métriques Admin Google SSO + journal invitations.

### P1 — clarté produit

5. Unifier noms de plans (Pricing ↔ Settings ↔ Admin) ; éviter « Pro » orphelin.
6. Landing : badges « Small teams+ / Early Bird » sur intégrations.
7. Outlook : afficher calendriers bookables ou message d’erreur actionnable.
8. Stop / UX chrono orphelin (session timer depuis juillet).
9. Assist comité : ne pas proposer des liens partage **expirés** (filtrer `expiresAt` / révoqués).
10. Liste projets : aligner le compteur de tâches avec le détail projet.

### P2 — polish High Quality

11. Harmoniser Eisenhower (axes + labels landing / Radar / page SEO).
12. `/privacy` FR + fusionner privacy-policy.html.
13. Mobile marketing : Tarifs accessible ; touch targets.
14. Archives : ne plus afficher « En retard » sur complétées.
15. Notes : renommer « Paramètres » → détails note.

### Features manquantes / à développer (hors dette UI)

- Timesheet équipe + rollup sites (sprint actuel roadmap).
- Stripe Checkout self-service (pause produit).
- Stores publics Slack/Teams/Discord.
- Collab notes CRDT.
- Extension Chrome listing public + smoke profils.

---

## Preuves / captures

- Public : `/opt/cursor/artifacts/` (landing, pricing, docs, mobile, 404).
- Connecté : `C:\Users\franc\AppData\Local\Temp\cursor\screenshots\audit-dashboard.png`, `audit-agenda-manage.png`.

---

## Checklist E2E restante

- [x] Assigner une tâche François → team@ et accepter côté team (Chrome profil `%LOCALAPPDATA%\\WroketAuditChrome\\team`, port **9223**) — 2026-12-13.
- [x] Créer projet / base / contact / équipe / note `[AUDIT-FULL]` + partage base RW team@ — 2026-12-13.
- [ ] Export PDF pilotage / pack comité dans Chrome desktop (hors navigateur agent).
- [ ] DnD projet + modales contrainte ; Meet/Teams invité ; compte Free ; PWA/push ; Stripe.
- [ ] Partager note/base RW et vérifier présence.
- [ ] DnD Kanban/Gantt avec contrainte 422/409 + modale.
- [ ] Smoke Meet + invité externe.
- [ ] Install PWA + Web Push après fix manifest.
- [ ] Re-test Admin SSO + invites après fix métriques.
