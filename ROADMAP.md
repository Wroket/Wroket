# Wroket — Roadmap

> **Suivi unique** : ce fichier seul. Les plans Cursor (`.cursor/plans/`) sont jetables après exécution — ne pas les traiter comme backlog. Règle agent : `.cursor/rules/roadmap.mdc`.  
> Tri 2026-11-15 : OAuth Google Agenda **approuvé** ; **0 plan Cursor actif** utile ; archives dans `.cursor/plans/_archive/` (hors dépôt Git).

## Priorités produit (ordre recommandé)

**Objectif** : rendre Wroket **fiable en prod**, **agréable au quotidien** (mobile, rappels, vues focus), **crédible pour les équipes** (2FA, écosystème Microsoft), puis **monétisable** — avec une montée en profondeur par étapes : **Slack+** (webhook+, OAuth, actions) puis **IA agentique connectable** avant une IA intégrée minimale.

| Phase | Focus | Pistes principales (détail dans les sections ci-dessous) |
|-------|--------|---------------------------------------------------------|
| **P0** | Confiance & stabilité | **Déploiement & Infrastructure** — Monitoring ; **Tests & Qualité** — E2E sur parcours critiques puis unitaires ciblés ; **Sécurité & Auth** — 2FA TOTP |
| **P1** | Revenus & adoption pro | **Monétisation & Plan System** — plans Free/Pro/Team + Stripe + page `/pricing` ; **Sécurité & Auth** + **À l’étude** — OAuth Microsoft / SSO ; **Outlook / Microsoft 365** (Graph) dans les calendriers externes |
| **P2** | Usage quotidien & différenciation | **Expérience utilisateur** — Ma semaine ✓, templates tâches ✓, alertes navigateur ✓, PWA ✓, Web Push ✓ (Android + desktop §I-bis Windows/Mac validé 2026-11-13) ; reste liens partageables, a11y ; **Acquisition Notion** — import ZIP gratuit (capacité = statut compte) |
| **P3** | Intégrations & profondeur | **Slack+** Lots 1–4 + ops E2E ; **Teams+ / Chat+ / Discord+** ops validés (stores différés) ; **MCP** gate **go** (2026-11-13) ; Features Notion/Monday MVP acquisition aboutis |
| **P4** | Business / scale | **Fonctionnalités Premium** — time tracking ✓, custom fields ✓, automation ✓, client portal ✓, OKR ✓, analytics ✓ ; **IA intégrée Phase 2 ✓** ; **timesheet équipe + rollup = sprint** ; reste API OpenAPI / Gryzzly-like / Phase 3 orchestrateur |

**P0 — terminé** : monitoring, 2FA TOTP, **E2E prod validé (2026-06-07)** — voir section Retour E2E. **P1 ~95 %** : billing/gating/pricing + polish Abonnement livrés ; Microsoft Outlook + Teams quasi terminés ; **Error UX Standard** livré ; **Todo Persistence pack validé E2E** ; **Stripe Checkout en pause** (prérequis ops/MCP **levés** 2026-11-13 — reprise = décision produit). **P2 largement livré** : PWA + Web Push ; Gantt interactif ; UI V2 permanente ; Path-to-9 first-slot / projets / données / transversal **9/10**. **P3 Slack+** : Lots 1–4 + ops E2E ; **Teams+ / Google Chat+ / Discord+** ops validés propriétaire (**2026-11-13**, stores publics différés). **IA agentique** : MCP **gate go** (**2026-11-13**) + Assist Phase 2 **livrée** (**2026-11-14**) + guides utilisateur MCP. **Sécu 2026-11-14** : audit npm 0 high/critical + ACL cross-user Assist/share/MCP.

**Arbitrage 2026-06-15** : prérequis ops canaux + gate MCP **satisfaits** (2026-11-13). Stripe Checkout reste en pause jusqu’à **décision explicite** de reprise P1. **Sprint 2026-11-14** : Secu → E2E Path-to-9+Assist → docs utilisateurs **fait**.

### Trois priorités produit (arbitrage 2026-06-15)

Exécution priorisée : ~~finaliser Slack+ / canaux~~ + ~~gate MCP~~ + ~~Path-to-9 cold paths~~ + ~~Assist Phase 2~~ + ~~Secu/docs~~ + ~~OAuth Google Agenda~~ → **Timesheet équipe + rollup (MVP)** → Stripe Checkout (décision, toujours en pause) + Phase 3 IA / Gryzzly si traction.

| Priorité | Focus | Statut | Prochain livrable |
|----------|--------|--------|-------------------|
| **A — Slack+ & canaux** | Webhook+ → OAuth → actions → PMO digests | **Ops validés** (Slack/Teams/Chat/Discord) 2026-11-13 | Stores publics = différé ; bot time MVP **livré** ; Gryzzly-like = Later |
| **B — IA agentique** | Wroket connectable + Assist in-app | MCP **go** + Assist **livré** 2026-11-14 | Phase 3 orchestrateur (Later) ; usage MCP terrain |
| **C — PMO** | Consolidation Mes projets | Lots 1–4 + Path-to-9 **9/10** + Assist comité | **Timesheet équipe + rollup (sprint)** ; Collab notes CRDT (Later) |

**Décisions produit associées :**
- **Slack+ / Teams+ / Google Chat+** : connexions **SaaS multi-clients** — chaque client Small teams+ connecte **son** workspace / org M365 / Google Workspace ; ops Wroket = une app partagée par canal ([`docs/chat-integrations-clients.md`](docs/chat-integrations-clients.md)). **Priorité 2026-11-08** : Slack → Teams sideload/deep link → Chat privé → Discord P3 ; bot Teams Azure = **Client unique** (contrainte) + Entra multilocataire ; stores publics différés ([`docs/chat-channel-priority.md`](docs/chat-channel-priority.md)).
- **Bot time tracking** : **MVP + boutons Slack livrés** (2026-11-13/14) — [`docs/time-tracking-bot.md`](docs/time-tracking-bot.md). **Timesheet équipe + rollup sites** = **sprint actuel** (MVP reporting multi-personnes / client-sites, sans TJM) — prioritaire vs Stripe / Chrome ops. **Gryzzly-like** (budgets / CIR / rappels 1:1) = **Later**, pas dans le MVP bot ni le MVP timesheet.
- **Notion-Like** et **Monday-Like** sont considérés **aboutis en MVP acquisition** pour le besoin actuel.
- **Import Notion ZIP** et imports **CSV** supplémentaires Notion/Monday sont **dépriorisés**.
- **E2E Gantt §G.12** est considéré validé.
- **Dual UI V1+V2** : **sunset V1 fait** (2026-08-09) — interface V2 permanente.

### Prochaine priorité (sprint)

1. ~~**Stabiliser le lot local**~~ — **Fait** (2026-08-07) : UI V2 + créneaux intelligents + colonnes TaskList sur `main` (via `feat/ui-v2-lot` + polish tags méta pleine largeur taille V1 dans `882c6ca`).
2. ~~**Sprint A — Qualité UI V2**~~ — **Fait** (2026-08-07) : E2E Playwright `tasklist.v2.spec.ts` ; unit `taskListVisibleActions` ; ESLint clean.
3. ~~**Sprint B — Extraire TaskEditModal**~~ — **Fait** (2026-08-07) : zones sous `frontend/src/components/taskEdit/` ; API publique inchangée.
4. ~~**Dual UI V1+V2**~~ — **Sunset V1 fait** (2026-08-09) : V2 permanente, toggle retiré.
5. ~~**Slack+ Lots 1–3**~~ — **Code livré** (2026-08-07, `882c6ca`, doc [`docs/slack-plus.md`](docs/slack-plus.md)) : Webhook+ PMO, OAuth `chat.postMessage`, HMAC interactions + slash `/wroket`. **Reste ops** : secrets `SLACK_*` Cloud Run, URLs Slack App, reconnect OAuth, E2E boutons/slash dans un vrai workspace.
6. ~~**Slack+ Lot 4**~~ — **Livré** : `/wroket my-week|overdue|team-risk` via [`pmoDigestService`](backend/src/services/pmoDigestService.ts) + smoke workspace / digests MCP **2026-11-13**.
7. ~~**Teams+ / Google Chat+ / Discord+**~~ — **Ops validés propriétaire 2026-11-13** (code parité 1A + consoles/smokes ; Discord déjà 2026-11-09). Stores publics = différé. Docs : [`docs/ops-chat-integrations.md`](docs/ops-chat-integrations.md).
8. ~~**IA agentique — MCP**~~ — **Gate go 2026-11-13** (code PR #6 + smoke agents + digests MCP). Doc : [`docs/mcp-agents.md`](docs/mcp-agents.md) · guide in-app `/docs/integrations/mcp` · how-to [`docs/user-guides/mcp-agent.md`](docs/user-guides/mcp-agent.md).
9. ~~**PMO Mes projets — audit + hardening**~~ — **Fait** (2026-11-09) + Path-to-9 Projets terrain **9/10** + digests PMO (**2026-11-13**). Archive : [`docs/pmo-audit-mes-projets.md`](docs/pmo-audit-mes-projets.md) ; checklist [`docs/cold-path-projects.md`](docs/cold-path-projects.md).
10. ~~**IA intégrée Phase 2 (Assist PMO)**~~ — **Livré 2026-11-14** : `AssistPmoPanel` + `/assist/*` + slash ; doc [`docs/assist-pmo-commands.md`](docs/assist-pmo-commands.md).
11. ~~**Secu → E2E → Doc utilisateurs**~~ — **Livré 2026-11-14** : audit npm ([`docs/npm-audit-triage.md`](docs/npm-audit-triage.md)), ACL vitest cross-user, Path-to-9 + `assist.smoke` verts, index [`docs/user-guides/`](docs/user-guides/README.md) + PageHelp.
12. ~~**OAuth Google Agenda — review**~~ — **Approuvé Google 2026-11-15** (`calendar.readonly` + `calendar.events`, projet `846885741813`). Pack [`docs/google-oauth-verification.md`](docs/google-oauth-verification.md). Residual : smoke reconnect Agenda sans bandeau unverified.
13. **Timesheet équipe + rollup sites (MVP)** — **Sprint actuel** (décision 2026-12-03) : prioritaire vs Stripe. Voir item **Next** détaillé (personnes + période + rollup sous-projets ; hors TJM/CA). *Plan d’exécution à ouvrir au kickoff.*
14. **P1 reprise (pause)** : Stripe Checkout self-service — prérequis ops/MCP **OK** ; ouvrir **après** le MVP timesheet (ou décision produit explicite). *Pas de plan Cursor actif.*
15. **Extension Chrome (ops)** — Code MVP prêt ; listing CWS unlisted + smoke = **après** timesheet sauf opportunité distribution urgente.

Les cases `[ ]` des sections thématiques restent la **source de vérité**.

## Audit complétude (passe 2)

**Date** : 2026-05-30  
**Règle appliquée** : `feature-completeness-gate` (UI -> API -> persistance -> observabilité -> UX d'erreur -> non-régression).

### Statut global des features `[x]`

- **Complet** : socle auth/sécurité v1-v5, CRUD tâches/projets/équipes, vues principales, i18n, CI/CD, monitoring, 2FA, imports/exports majeurs.
- **Partiel acceptable** : blocs riches fonctionnellement mais avec validation réelle limitée (notifications multicanal, partage notes/mentions, certains flux agenda multi-comptes).
- **E2E prod** : parcours critiques validés (2026-06-07, **GO**) — [docs/checklist-e2e-prod.md](docs/checklist-e2e-prod.md) §K/L ; correctifs P0/P1/P2/P3 du run 2026-05-30 re-testés (RGPD, Meet PATCH, compte prioritaire, Microsoft OAuth, conflit créneau, sync Archives).

### Triage complétude (Critique / Important / Nice-to-have)

- **Critique**
  - Fiabilité meeting Google (création/édition/suppression/invitations externes) avec validation réelle post-deploy — *E2E 2026-06-07 OK*.
  - ~~Cohérence persistance tâches (legacy/shards/v2) et surveillance continue des dérives~~ — *monitor drift + E2E §A/C validés ; mode `v2` en prod*.
  - ~~Normalisation des erreurs actionnables sur parcours critiques (agenda, collaboration, import)~~ — *livré 2026-06-07 (`apiErrors.ts` + codes backend)*.
- **Important**
  - Cohérence UX cross-écrans (même état meeting/tâche/projet/archives partout).
  - Observabilité métier transverse (pas seulement logs techniques).
  - ~~Renforcement de couverture tests ciblés des flux multi-comptes et droits~~ — *ACL Assist/share/MCP cross-user 2026-11-14 ; élargir multi-comptes calendrier si besoin.*
  - ~~Clôture **vérification OAuth Google Agenda**~~ — **approuvée 2026-11-15** ; residual smoke reconnect.
- **Nice-to-have**
  - Uniformisation fine des micro-copies et états vides.
  - Polissage interactions secondaires (hover, tooltips, badges) hors parcours critiques.

## Priorisation exécutable (Now / Next / Later)

### Now (0-6 semaines)

0y. ~~**UX — fond Données, vides, Notes attachments, liens**~~ — **Livré 2026-12-12** : `.app-wash` (vert→clair + dark, halos desktop) sur AppShell / login / share ; EmptyState compact Teams « Par membre » ; PJ Notes fiables (MIME zip Windows, 422 taille, SoftLock Free, multi séquentiel, cap 10/5 si note liée, trombone toolbar, `isOwnNote`) ; TipTap Link StarterKit + CSS `.note-doc-body a` (TextZone : sanitize href seulement, pas d’autolink).

0y2. ~~**UX — InfoHint + Navigateurs Connect**~~ — **Livré 2026-12-12** : composant `InfoHint` (i + popover + `docsHref`) ; passe app des microcopies parasites (Settings / projets / notes / filtres / partage / agents…) ; SoftLock / EmptyState / toasts inchangés ; Settings Navigateurs : empty en étapes (install ≠ Connect) + bouton Actualiser ; `OAUTH_STATE_SECRET` confirmé sur `wroket-api`.

0z. **Persistance zéro-perte (data-safety)** — **Lot A+B livrés 2026-11-14** : stop delete-by-diff `todos_v2` (`syncOwnerTodosV2` upsert-only + `deleteTodosV2ByIds`) ; reloaders multi-instance + dirty guard ; doc [`docs/persistence-invariants.md`](docs/persistence-invariants.md). **Lot C** (doc-par-entité sessions/users/…) = Next. **Timesheet équipe** passe devant Chrome / Gryzzly ; Lot C reste hors sprint timesheet sauf risque data bloquant.
0. ~~**Lot local à stabiliser (2026-08)**~~ — **Fait** (2026-08-07) : UI V2 + créneaux intelligents + colonnes TaskList + polish tags méta sur `main`.
0b. ~~**UX Path to 9**~~ — **9/10 e2e 2026-11-13** (5/5 cold paths Free `first-slot.path-to-9` : TaskList / Radar / `?schedule=` desktop + mobile). SoftLock/Early Bird CTAs en place. Checklist : [`docs/cold-path-first-slot.md`](docs/cold-path-first-slot.md).
0c. ~~**UX Projets Path to 9**~~ — **9/10 terrain 2026-11-13** (Board/Kanban/Gantt SlotPicker+book ; move owner). Residual : collab notes CRDT (Later). Checklist : [`docs/cold-path-projects.md`](docs/cold-path-projects.md).
0d. ~~**UX Données Path to 9**~~ — **9/10 e2e 2026-11-13** (3/3 : note export, import hub, compte export + cancel delete). SoftLock quota notes. Checklist : [`docs/cold-path-donnees.md`](docs/cold-path-donnees.md) ; revue : [`docs/funnel-donnees-monthly.md`](docs/funnel-donnees-monthly.md).
0e. ~~**UX Path to 9 transversal**~~ — **9/10 2026-11-13** : collab/share/CI e2e verts + **§I-bis Push PWA Windows/Mac validé terrain**. Checklist : [`docs/checklist-e2e-prod.md`](docs/checklist-e2e-prod.md).
1. ~~**Slack+ — golden path (priorité n°1)**~~ — Code + secrets + smoke E2E **faits** (2026-11-08). **Consolidation UX/docs 2026-11-15** : guide in-app Slack (timer/Assist), user-guides, garde-fou marketing (pas App Directory), re-smoke checklist ops. Residual terrain : smoke boutons timer Start/+15. Doc : [`docs/slack-plus.md`](docs/slack-plus.md), Directory optionnel [`docs/slack-app-directory.md`](docs/slack-app-directory.md).
2. ~~**Teams+ pragmatique → Chat privé → Discord niche (ops)**~~ — **Validé propriétaire 2026-11-13** (+ Discord 2026-11-09). Stores publics toujours différés. Voir [`docs/ops-chat-integrations.md`](docs/ops-chat-integrations.md).
2b. ~~**Bot time tracking**~~ — **MVP livré 2026-11-13** : `/wroket start|stop|log|timer` (+ SoftLock pricing CTA, tests slash). Spec : [`docs/time-tracking-bot.md`](docs/time-tracking-bot.md).
3. ~~**MCP / IA agentique — validation usage**~~ — **Gate go 2026-11-13**. Doc : [`docs/mcp-agents.md`](docs/mcp-agents.md) · in-app `/docs/integrations/mcp`.
3a. ~~**Assist PMO + guides utilisateurs**~~ — **Livré 2026-11-14** ([`docs/assist-pmo-commands.md`](docs/assist-pmo-commands.md), [`docs/user-guides/`](docs/user-guides/README.md)).
3b. ~~**OAuth Google Agenda — vérification**~~ — **Approuvé 2026-11-15** (mail Google : scopes `calendar.readonly` + `calendar.events`). Branding verified 2026-11-13. Pack [`docs/google-oauth-verification.md`](docs/google-oauth-verification.md). Residual : smoke reconnect Agenda sans bandeau unverified.
3c. ~~**Secu deps + ACL**~~ — **Livré 2026-11-14** : 0 high/critical ([`docs/npm-audit-triage.md`](docs/npm-audit-triage.md)) ; vitest `aclCrossUser` ; CI type-check nodemailer 10 OK.
4. ~~**Dual UI V1+V2 — observation**~~ — **Sunset V1** (2026-08-09) : V2 permanent ; toggle Settings retiré ; opt-out localStorage ignoré/effacé.
5. **Plan & Billing Core (P1)** — *Stripe Checkout en pause*
   - **Fait** : gating, webhooks Stripe, portail, `/pricing`, billing équipe, admin invitations.
   - **Reste (reprise ultérieure)** : Stripe Checkout bout-en-bout (upgrade self-service) — décision produit (prérequis ops/MCP OK).
5. **Microsoft path (SSO + Outlook MVP)** — **Terminé** : Outlook + Teams + invités externes OK ; **SSO login Microsoft** validé terrain (checklist §B items 5–7).
6. ~~**Reliability / Error UX / PWA / Web Push / Gantt**~~ — **Fait** (juin 2026) ; Web Push desktop §I-bis **validé** Windows/Mac PWA (2026-11-13).
7. ~~**E2E smoke CI + Path-to-9**~~ — **Stable 2026-11-14** : `workers: 1`, rate-limit local/CI, suite Path-to-9 + `assist.smoke` **11/11** verts ; workflow E2E smoke `main` OK.

### Next (6-12 semaines)

- [x] **Workspace admin hors siège (Small/Large)** — Livré (spec [`docs/workspace-admin.md`](docs/workspace-admin.md)).
- [x] **Slack+ Lot 4 — Workflows PMO managers** — `/wroket my-week`, `team-risk`, `overdue` via `pmoDigestService` ; smoke workspace + digests MCP **2026-11-13**.
- [x] **Priorité canaux chat (étude 2026-11-08)** — Slack first ; Teams pragmatique ; Chat privé ; Discord optionnel ; stores publics différés — [`docs/chat-channel-priority.md`](docs/chat-channel-priority.md).
- [x] **Teams+ pragmatique E2E** — deep link + sideload zip + smoke canal org — **validé propriétaire 2026-11-13** (Store différé).
- [x] **Google Chat+ scope create + reconnect** — `chat.messages.create` — **validé propriétaire 2026-11-13** ; Marketplace public différé.
- [x] **Discord+ (ops)** — Portal + secrets Cloud Run + slash `/wroket` + smoke E2E (Test, help, complete) **2026-11-09** ; niche, pas substitut Teams/Chat — [`docs/discord-plus.md`](docs/discord-plus.md), [`docs/ops-chat-integrations.md`](docs/ops-chat-integrations.md) §5.
- [x] **Bot time tracking (P3bis)** — **MVP 2026-11-13** + boutons Slack Start/+15 (2026-11-14) — [`docs/time-tracking-bot.md`](docs/time-tracking-bot.md). Gryzzly-like → Later.
- [x] **Gate IA agentique** — **go 2026-11-13** (smoke agents + digests MCP ; 0 incident auth critique). IA intégrée minimale Phase 2 **livrée** 2026-11-14.
- [x] **Docs utilisateurs MCP + how-to** — Index [`docs/user-guides/`](docs/user-guides/README.md) ; guide in-app `/docs/integrations/mcp` (FR/EN) ; PageHelp Paramètres/Dashboard (2026-11-14).
- [x] **PMO ciblé** : liens partageables lecture seule (projet) + portfolio équipe (`/teams/portfolio`) — livrés. Client Portal = Later (déjà [x]). Voir [docs/pmo-audit-mes-projets.md](docs/pmo-audit-mes-projets.md).
- [x] **PMO Mes projets — consolidation + hardening (2026-11-09)** — Audit live A–C ; Lots 1–4. **Path-to-9 Projets 9/10** + digests PMO (**2026-11-13**) — [`docs/cold-path-projects.md`](docs/cold-path-projects.md).
- [x] **Secu npm + ACL Assist/share/MCP** — Passe 2026-11-14 ([`docs/npm-audit-triage.md`](docs/npm-audit-triage.md), `aclCrossUser.test.ts`).
- [ ] **P1 (reprise, en pause)** : Stripe Checkout self-service — prérequis ops/MCP OK ; **après** MVP timesheet (sauf décision produit contraire).
- [x] **OAuth Google Agenda — vérification** — **Approuvé Google 2026-11-15** (`calendar.readonly` + `calendar.events`). Residual : smoke reconnect sans bandeau unverified — [`docs/google-oauth-verification.md`](docs/google-oauth-verification.md).
- [ ] **Extension Chrome MVP — clipper** — Code MVP 2026-11-14 ; CWS **Published - unlisted** (ID `cigdjngllkldkiphojdcpbpdmjkkadnl`, [install](https://chromewebstore.google.com/detail/cigdjngllkldkiphojdcpbpdmjkkadnl)) ; Settings Connect UX (empty étapes + Actualiser) **2026-12-12**. **Reste** : smoke 5 profils + éventuellement listing public. Doc : [`docs/chrome-extension.md`](docs/chrome-extension.md).
- [x] **Sunset UI V1** — V2 permanente (2026-08-09) ; toggle Settings retiré.
- [x] **Auth recovery — marque Wroket** — forgot / reset / verify-email alignés sur `WroketMark` (2026-11-14).
- [x] **Bases — collab multi-user** — Livré 2026-11-15 : ACL RO|RW calquée notes, présence cellule `{ rowId, columnId }` + highlight, LWW PATCH + modale conflit (`ROW_CONFLICT`). **Pas** de CRDT grille. Spec : [`docs/donnees-notion-v1.md`](docs/donnees-notion-v1.md).
- [x] **Notifs partage notes/bases + historique 5 versions** — Livré 2026-11-15 : `note_shared` / `database_shared` ; anneau 5 snapshots horodatés (save contenu) + restore ; soft-delete archive inchangé.
- [ ] **Timesheet équipe + rollup sites (MVP)** — **Sprint actuel** (priorité 2026-12-03). Besoin user test consulting (Excel / Mistral) : voir **ses** temps et ceux du **collègue**, cumuler par **client / site**. SoftLock Small+ (même entitlement time tracking). Spec courte ci-dessous ; **pas** Gryzzly / TJM / CA.
  - **Setup attendu** : équipe Wroket (2+ membres) ; 1 projet parent « client / groupe » + sous-projets = sites (ex. Almaviva → Arago / Turin / Evry) ; saisie via chrono / manuel / bot déjà livrés.
  - **MVP in** :
    1. Timesheet projet : affichage **par personne** (nom/email) + filtre membre + total période ; période **semaine / mois** (pas seulement −7 j UTC) ; export CSV enrichi (`user`, `project`, minutes ; jours affichés en dérivé `minutes/480` côté UI uniquement).
    2. **Rollup parent** : sur un projet racine, option « Inclure sous-projets » → somme des sessions des enfants (ACL : `canAccessProject` sur parent + enfants accessibles).
    3. Découvrabilité légère : empty-state / hint « créez des sous-projets pour les sites » + copy i18n (groupe / sites) sans nouveau type « dossier ».
  - **MVP out** : TJM, jours facturés ≠ travaillés, CA, budgets CIR, grille Excel empilée, saisie directe sans todo, dossiers, nesting > 1 niveau, rappels 1:1 (→ Gryzzly-like Later).
  - **Critère done** : 2 users sur 2–3 sites sous un parent → totaux personne × site + total client + CSV exploitable ; E2E smoke ACL (membre hors projet ne voit pas les sessions).
  - **Fichiers d’ancrage** : [`ProjectTimesheetPanel.tsx`](frontend/src/components/ProjectTimesheetPanel.tsx), [`timeSessionService.ts`](backend/src/services/timeSessionService.ts) (`buildTimesheetForTodos`, `memberUserId`), [`getProjectTimesheet`](backend/src/controllers/projectController.ts).

### Later (12+ semaines)

- [x] **Bot time tracking (slash)** — MVP livré 2026-11-13 + boutons sélection Slack 2026-11-14 — [`docs/time-tracking-bot.md`](docs/time-tracking-bot.md)
- [ ] **Gryzzly-like (time tracking chat avancé)** — Au-delà du MVP bot **et** du MVP timesheet équipe : rappels quotidiens 1:1 « as-tu loggé ? », éventuellement budgets / CIR / rentabilité / TJM. **Prérequis** : traction timesheet équipe + bot (`start`/`stop`/`log`). **Pas** un clone produit Gryzzly tant que le cœur Wroket reste tâches+agenda+projets. Spec de cadrage : [`docs/time-tracking-bot.md`](docs/time-tracking-bot.md).
- [x] **Client Portal** — Vue externe structurée pour parties prenantes (clients, managers) : espace multi-projets, progression / jalons / commentaires filtrés, invité read-only optionnel, au-delà du lien token `/share/project/:token`. Spec PMO : [`docs/project-roadmap-pmo.md`](docs/project-roadmap-pmo.md) §6.1.
- ~~IA intégrée minimale (Phase 2)~~ — **Livré 2026-11-14** ([`docs/assist-pmo-commands.md`](docs/assist-pmo-commands.md)).
- Notes collaboratives — Awareness/WS sub-200ms ; diagrammes CRDT ; multi-writer équipe.
- Premium business tier (analytics, capacity, automation, API publique, OKR) — Client Portal listé ci-dessus.
- OAuth GitHub SSO ; CalDAV / multi-calendriers slots approfondi.

## Retour E2E prod

### Run initial 2026-05-30 (`f233fa73`) — GO partiel

Bugs identifiés ; correctifs livrés en code (P0 RGPD, P1 Meet/PATCH/priorité/Microsoft, P2 conflit dédup, P3 sync Archives).

### Re-test complet 2026-06-07 — **GO**

Checklist exécutée — parcours §A–I validés. Détail : [docs/checklist-e2e-prod.md](docs/checklist-e2e-prod.md) §K/L.

- [x] **P0 — RGPD suppression compte** — Re-test prod OK
- [x] **P1 — Meet PATCH heure → Google** — Re-test E2E D3.3 OK
- [x] **P1 — Calendrier compte prioritaire** — Re-test E2E D4.1 OK
- [x] **P1 — Microsoft OAuth calendrier secondaire** — Re-test E2E OK
- [x] **P2 — Conflit créneau dédup** — Re-test E2E D1.3 OK
- [x] **P3 — Archives sync cross-onglet** — Re-test E2E C6 OK
- [x] **P2 — Dashboard Ma semaine + bilan hebdo** — §F OK
- [x] **P2 — Templates tâches + alertes navigateur** — §I OK
- [x] **Projets — DnD move + modales contraintes + Gantt** — §G OK ; **Gantt interactif enrichi** E2E prod validé 2026-06-08 (`d4d2aaa`) — items 10–11 checklist
- [x] **P2 — PWA installable** — manifest + SW shell livrés 2026-06-07 ; validation install prod à faire post-deploy (`/manifest.webmanifest`, `/sw.js`)
- [x] **P2 — Web Push (Android)** — Assignation, deep-link, redirect login ; VAPID + SW `push`/`notificationclick` (`ec1080b`, `dedd046`)
- [x] **P2 — Web Push (desktop / multi-appareil)** — Statut par appareil, hints PWA desktop, CTA cloche → Paramètres, icône opaque, actions notif → app (`a9d0c1e` + correctifs) ; **§I-bis validé** Windows/Mac PWA (2026-11-13)

### Audit qualité complet 2026-12-13 — **GO conditionnel**

Passe clic + API (admin inclus) : socle tâches/agenda/projets/notes/équipes/paramètres OK. Rapport : [`docs/audit-e2e-prod-2026-12-13.md`](docs/audit-e2e-prod-2026-12-13.md). Collab 2 comptes et DnD contraintes = non croisés UI dans ce run.

Rémédiation code **2026-12-13** (Playwright `e2e/tests/audit-remediation.spec.ts` + unitaires admin/share/assist) :

- [x] **P0** — `sw.js` / `manifest.webmanifest` publics ; 404 authentique (`/about`) ; portail `publicUrl` `/share/portal/` + 301 `/portal` ; Admin `googleSso` / `invitesSent` ; bannière chrono orphelin (stop explicite, pas d’auto-stop).
- [x] **P1** — libellés plans unifiés (Pricing) ; badges landing palier ; Outlook empty actionnable ; Assist filtre `expiresAt` ; compteur tâches liste = todos actifs.
- [x] **P2** — Eisenhower i18n ; `/privacy` FR-first ; Tarifs mobile ; archives overdue seulement `active` ; notes « Détails » ; dashboard sans `Invalid Date`.
- [x] **Hotfix 2026-12-14** — clic tâche → popup : hooks Drive/Dropbox après `if (!todo)` dans `TaskEditModal` (crash Rules of Hooks + ErrorBoundary collant) ; notes `?id=` : deep-link appliqué une fois + clear URL au select (plus de snap-back) ; reloader multi-instance `notes`/`archivedNotes` ; E2E `core-modals-notes.spec.ts` (3) + suite critique **17/17** verts local.
- [x] **Re-test prod ciblé 2026-12-14** — après `9111d73`/`939cd22` + purge SW : clic tâche → modal ; notes `?id=` + switch ; dashboard/agenda/projets/settings/archive/teams/admin/share OK ; PWA `sw.js` v6 ; Playwright critique **15/15** (re-run) + suite large 26/31 (échecs = JSON mid-write local-store, durci dans `localAuth`). PDF comité Chrome non rejoué ici.

## Plan exécutable d'équipe (Q2 2026)

### Cadence et gouvernance

- **Sprints**: 1 semaine, revue priorités chaque lundi.
- **Capacité cible**: 35 à 44 jours ouvrés (hors aléas externes Google/Stripe/Microsoft).
- **Règle de livraison**: aucune feature marquée terminée sans validation `feature-completeness-gate`.
- **Rituel**: go/no-go par lot sur Definition of Done (DoD) et checklist E2E.

### Backlog exécutable (charge + deadlines)

1. **Reliability Pack — Calendar & Meeting**  
   - Charge: **7-9 jours** (partiellement absorbé : Meet édition + compte prioritaire + `sendUpdates` sur patch)  
   - Deadline cible: **2026-05-16**  
   - Livrables: E2E prod multi-comptes/timezone/invités externes, runbook incident, tableau d'erreurs actionnables.
2. **Reliability Pack — Todo Persistence** — **Fait** (E2E 2026-06-07)  
   - Livrables: drift monitor horaire, `/health/ready`, runbook rollback, `TODOS_STORAGE_MODE=v2`, invalidation cross-replica, canary manuel prod GO.
3. **Plan & Billing Core**  
   - Charge: **12-15 jours**  
   - Deadline cible: **2026-06-13**  
   - Livrables: plans Free/Pro/Team, webhooks + portail + page `/pricing` ; Stripe Checkout mis en pause (reprise ultérieure).
4. **Microsoft path (SSO + Outlook MVP)**  
   - Charge: **8-10 jours**  
   - Deadline cible: **2026-06-27**  
   - Livrables: OAuth Microsoft, connecteur Outlook MVP, erreurs UX harmonisées.
5. ~~**Error UX Standard transverse**~~ — **Fait** (2026-06-07) : taxonomie `code` → i18n sur auth, agenda, meeting, import CSV, collaboration ; tests `apiErrors.test.ts`.

## Refonte UX (plan solide)

Documents complémentaires (produit / hors cases `[ ]`) : [Charte couleurs & transparence](docs/design-template.md) (tokens, pastilles, vitrine) · [Idées et pistes UI](docs/refonte-ui-ideas.md) (refonte liste de tâches) · [Session produit utilisateur](docs/product-user-session.md) (onboarding, friction, plan d’action) · [Plan partie projet / PMO léger](docs/project-roadmap-pmo.md) (visibilité projet, jalons, lien avec les todos ; **§6** partage lecture seule, exports steering pour client / managers).

### Objectif UX

Rendre l'app plus lisible, cohérente et rapide à utiliser, en priorisant les parcours à forte valeur (tâches, agenda, collaboration), sans dégrader la stabilité produit.

### Prérequis obligatoires

- Inventaire des incohérences UI actuelles (composants, micro-copies, états vides, toasts).
- Baseline de métriques UX (temps pour créer/planifier une tâche, taux d'erreurs user-facing, abandon sur flux meeting).
- DoD UX commun: cohérence visuelle + accessibilité de base + messages actionnables + non-régression mobile/dark mode.

### Lots UX (pré-requis, livrables, charge, deadlines)

1. **UX-1 — Design system léger et cohérence cross-écrans**  
   - Prérequis: inventaire des composants et tokens existants  
   - Livrables: conventions boutons/formulaires/modales/tables, guide de micro-copies, check dark mode/mobiles  
   - Charge: **4-5 jours**  
   - Deadline: **2026-05-30**

2. **UX-2 — Refonte parcours Tâches (création -> édition -> actions)**  
   - Prérequis: UX-1 validé  
   - Livrables: simplification TaskEditModal, feedback immédiat sur actions critiques, réduction friction assignation/projet/tags  
   - Charge: **6-8 jours**  
   - Deadline: **2026-06-13**

3. **UX-3 — Refonte parcours Agenda & Meeting**  
   - Prérequis: Reliability Pack Calendar & Meeting validé  
   - Livrables: parcours meeting clarifié (création/**édition**/rejoindre/état), lisibilité événements Wroket vs Google, erreurs guidées — *une première passe UX existe déjà (modal unique création/édition, bouton depuis la popup tâche)*  
   - Charge: **6-7 jours**  
   - Deadline: **2026-06-20**

4. **UX-4 — Refonte Collaboration (équipes, assignations, notifications)** — **Livré Path to 9 transversal (2026-08-09)**  
   - Prérequis: Error UX Standard  
   - Livrables: notifications Accept/Decline (`task_assigned`), badges pending/accepted/declined hors modal, deep-links unifiés, empty CTAs équipes, cold-path [`docs/cold-path-collab.md`](docs/cold-path-collab.md)  
   - Charge: **5-6 jours**  
   - Deadline: **2026-07-04** — *code + E2E smoke ; cold paths terrain = gate 9/10*

### Definition of Done UX

- Parcours nominal validé desktop + mobile.
- Cas d'erreur clés avec message actionnable.
- Accessibilité ciblée (focus, contrastes, labels) validée sur les écrans touchés.
- Aucun écart majeur visuel entre pages partageant les mêmes composants.

## Checklist E2E restante (features partiellement validées localement)

- Indexation GSC post-deploy : `/pricing`, `/terms`, `/agenda-taches`, `/gestion-taches-equipe`, `/matrice-eisenhower` (demande manuelle + vérif canonical/OG).
- Meeting avec invités externes (comptes Google Workspace différents, politiques variées).
- Multi-comptes calendriers avec timezone utilisateur différente du navigateur.
- Microsoft/Outlook : bascule priorité Google ↔ Outlook, booking Teams, reconnexion sans perte de priorité FCFS (post-fix 2026-06-07).
- Flux restauration/suppression archives en scénarios projet + sous-tâches.
- Notifications multicanal (email/Slack/Teams/Chat) avec vérification de délivrabilité.
- ~~Web Push desktop Mac/Windows PWA~~ — §I-bis **validé 2026-11-13** ([docs/checklist-e2e-prod.md](docs/checklist-e2e-prod.md)) : icône Wroket, deep-link, actions Accepter/Refuser, pas de doublon AppShell.

## Implémenté

- [x] **Authentification** — Register, login, logout, sessions cookie, hachage bcrypt
- [x] **Profil utilisateur** — Prénom, nom, email ; affiché dans le header
- [x] **CRUD Tâches** — Créer, lister, modifier, supprimer (soft delete)
- [x] **Priorité & Effort** — 3 niveaux chacun (haute/moyenne/basse, lourd/moyen/léger)
- [x] **Deadline & classification** — Classification dynamique (vue Radar : date + importance + effort)
- [x] **Sous-tâches** — Tâches imbriquées (1 niveau), gestion via modal et inline
- [x] **Vue Radar (Cards)** — Vue visuelle en 4 quadrants avec cartes, limite 5 + expand
- [x] **Vue Radar (Gartner)** — Scatter plot + liste priorités (12 max), tooltips
- [x] **Vue Liste** — Tableau triable, filtres quadrant/statut, multi-select quadrants, exclusivité statuts
- [x] **Filtres catégories** — Prioriser, Planifier, Faire, Différer, Accomplies, Annulées, Supprimées
- [x] **Undo** — Bouton "Annuler dernière action"
- [x] **Édition inline** — Double-clic → modal d'édition complète
- [x] **Dark mode** — Toggle light/dark, palette slate/bleu foncé
- [x] **Dashboard** — Statistiques, résumé vue Radar, tâches urgentes, bilan hebdomadaire, notifications récentes
- [x] **Navigation sidebar** — Accueil, Tâches (sous-menu Mes tâches / Déléguées), Projets, Équipes, Paramètres
- [x] **i18n** — Français / Anglais, persistance locale, sélecteur dans Paramètres
- [x] **Paramètres** — Mon profil (prénom, nom), Langues
- [x] **Teams (backend + frontend)** — CRUD équipes, invitation collaborateurs, gestion membres
- [x] **Assignation de tâches** — Attribuer à un membre, statut pending/accepted/declined
- [x] **Accepter / Refuser** — Boutons accepter/refuser une tâche assignée, badges visuels (vert/orange)
- [x] **Notifications in-app** — Cloche + dropdown, notifications assignation/refus/acceptation/complétion
- [x] **Page Déléguées** — `/todos/delegated` : tâches assignées à d'autres avec statut
- [x] **Toggle scope** — Toutes / Personnelles / Attribuées sur la page Tâches
- [x] **Projets** — CRUD projets, lier à une team, vue détaillée avec tâches, lier/délier tâches existantes, badge projet dans la liste
- [x] **Phases de projet** — Étapes ordonnées (Conception, Dev, Tests…) avec dates, couleurs auto-attribuées, CRUD complet
- [x] **Vue Board** — Tâches groupées par phase, assignation de tâche à une phase, actions inline (compléter, supprimer, délier)
- [x] **Vue Gantt** — Diagramme de Gantt CSS Grid : timeline par phases et tâches, barres colorées, marqueur "Aujourd'hui"
- [x] **Dates de début** — Champ `startDate` sur les tâches pour positionnement Gantt
- [x] **Persistance hybride** — Cache in-memory + Firestore (prod) ou `local-store.json` (dev local)
- [x] **Sécurité** — Helmet, CORS, rate limiting, validation inputs, bcrypt, cookies httpOnly
- [x] **Hardening sécurité (v1)** — OAuth state cryptographique, échappement HTML emails, autorisation commentaires, redaction tokens logs, guard admin middleware, restriction réassignation, CSRF verify-email (GET→POST), arrêt gracieux (flushNow), traçabilité requêtes (X-Request-Id), logging structuré
- [x] **Hardening sécurité (v2)** — Google SSO CSRF (state cookie + token single-use), SSRF webhook (résolution DNS anti-rebinding), persistence Firestore (dirty set post-commit), RGPD export (strip tokens/salt), graceful shutdown complet (server.close + interval cleanup), CSP/HSTS/X-Frame-Options, cap inviteLog, validation commentaires (400 vs 404), res.ok sur tous les fetch frontend
- [x] **Hardening sécurité (v3)** — Recherche globale avec contrôle d'accès projets (listProjects), partage notes avec vérification membership équipe, validation récurrence (interval 1-365, endDate), protection CSV formula injection (neutralisation =+@-), reorder batch unique persist (cap 200), rate limit /auth/search et /auth/my-export, attachments : MIME allowlist + path traversal guard (resolveAndGuard) + sanitisation filename + Content-Disposition RFC 5987 + nosniff, query search type safety + cap 200 chars
- [x] **Harmonisation UI** — Couleurs boutons slate-700 (light), responsive amélioré, formulaire 2 lignes
- [x] **Nettoyage code** — Suppression dead code (countComments, loadStore/saveStore deprecated, getActivityForUser, void stats), suppression requireAdminCheck dupliqué (déjà en middleware), fusion boucles admin, import statique au lieu de require()
- [x] **Kanban Board** — Vue Kanban dans la partie Projets (tâches par phase, drag & drop entre colonnes @dnd-kit), bouton "Ajouter une phase" visible dans toutes les vues (Board, Kanban, Gantt)
- [x] **Archives** — Archivage automatique des tâches terminées (>7j), page dédiée `/todos/archives`, restauration
- [x] **Calendrier & Slots** — Working hours dans paramètres, calcul de créneaux (3 propositions), booking sur une tâche
- [x] **Planification intelligente des slots** — Les créneaux proposés tiennent compte de la priorité et de la deadline de la tâche
  - Ratio de report : high=0%, medium=30%, low=50% du temps restant avant deadline
  - Fenêtre de recherche bornée à deadline - 1 jour (marge de sécurité)
  - Respect du champ `startDate` comme borne inférieure
  - Les tâches haute priorité/deadline proche réservent les premiers créneaux, les basse priorité sont reportées
- [x] **Intégration Google Calendar** — OAuth2 natif (fetch), lecture/écriture agenda Google, token auto-refresh
- [x] **Agenda** — Vue calendrier semaine, fusion événements Wroket (code couleur quadrants Radar) + Google Calendar, double-clic sur tâche Wroket pour édition directe (modale TaskEditModal + refresh automatique)
- [x] **Responsive mobile** — Viewport meta, sidebar hamburger, tableaux scrollables, badges wrap, bouton edit tactile
- [x] **Branding Wroket** — Identité visuelle (fusée + checkmark), palette Slate + Emerald, icône app, logo bicolore
- [x] **Page Notifications** — Page dédiée `/notifications` avec filtres (tous/lus/non-lus), actions par type
- [x] **Collaboration (accept/decline)** — Flux complet invitation collaborateur : accept/decline, réciprocité, notifications
- [x] **Page Équipes (cards)** — Vue d'ensemble avec 2 cards résumées (Collaborateurs + Teams), drill-down vers vue détaillée, badges de notification
- [x] **Webhooks sortants** — Intégrations Slack/Discord/Teams dans Paramètres, payloads formatés par plateforme, dispatch auto via notifications, bouton tester
- [x] **Google SSO** — Connexion via Google OAuth2 (openid + email + profile), création automatique de compte
- [x] **Vérification d'email** — Lien de confirmation par email à l'inscription (Nodemailer/Gmail SMTP)
- [x] **Réinitialisation de mot de passe** — Flux "mot de passe oublié" par email avec token sécurisé
- [x] **Emails d'invitation** — "Faites découvrir Wroket" : envoi d'email d'invitation avec logo, template HTML
- [x] **Administration** — Dashboard admin : stats users/tâches/projets/équipes, liste utilisateurs, historique invitations
- [x] **Admin — invitations « Faites découvrir Wroket »** — Statut par ligne : inscrit après invitation / en attente / compte déjà existant ; relance email unique possible à partir de J+7 si toujours en attente (`POST /admin/invites/remind`, `reminderSentAt`, id UUID sur nouvelles entrées du `inviteLog`)
- [x] **Rôles dans les équipes** — Owner (propriétaire implicite) / Admin (gestion team, rôles, invitations + r/w projet) / Super-user (r/w tâches, phases, sous-projets) / User (lecture seule)
- [x] **Validation deadline** — Interdiction de créer une tâche avec échéance passée (backend + frontend)
- [x] **SlotPicker amélioré** — Auto-ouverture après création de tâche + mode manuel (date/heure libre)
- [x] **Tuto Google Calendar** — Étape dédiée dans le tutoriel d'onboarding
- [x] **DNS www.wroket.com** — Domain mapping Cloud Run + CORS pour www
- [x] **Templates de projet** — Création de projet avec template de phases standard (Cadrage → Clôture)
- [x] **Commentaires sur tâches** — Fil de discussion par tâche (ajout, suppression, affichage chronologique dans la modale d'édition)
- [x] **Tags / labels** — Tags personnalisés sur les tâches (ajout libre, badges indigo, filtre par tag)
- [x] **Dashboard équipe** — Vue consolidée `/teams/dashboard` : stats, répartition par membre, tâches en retard
- [x] **Rappels deadline** — Job horaire créant des notifications in-app (échéance aujourd'hui / dans 24h)
- [x] **Bloc-notes** — Éditeur de notes en ligne et hors ligne (localStorage + sync auto), épinglage, recherche
- [x] **Commandes slash** — `/task`, `/assign`, `/deadline`, `/project`, `/date`, `/time`, `/datetime`, `/code`, `/warning` dans l’éditeur de notes (contenteditable) ; conflit Tab résolu (menu slash ouvert vs indentation)
- [x] **Aide contextuelle notes** — Bouton ampoule avec liste des commandes et info hors ligne
- [x] **Timezone utilisateur** — Détection automatique du fuseau horaire navigateur, auto-correction des profils UTC, dropdown dans les paramètres avec alerte de désynchronisation
- [x] **Page d'accueil** — Landing marketing bilingue FR/EN : badge hero « Wroket travaille pour vous », copy « Wroket priorise pour vous » (priorisation + agenda + collaboration), section « Comment Wroket vous aide », dark mode par défaut (toggle conservé), navbar responsive mobile, footer structuré en colonnes (`LandingFooter`), mini-visuel interactif, flip cards, CTA
- [x] **Tutoriel mis à jour** — 7 étapes exhaustives (tâches, vues, projets/Kanban, agenda, notes, équipes, démarrage)
- [x] **Aide contextuelle par page** — Bouton ampoule (PageHelpButton) avec popup portal sur chaque page (Dashboard, Tâches, Projets, Agenda, Notes, Paramètres), puces des features disponibles
- [x] **Favicon Wroket** — Logo Wroket (fond blanc) dans les onglets navigateur (icon.png + apple-icon.png)
- [x] **Responsive bloc-notes** — Pattern master-detail mobile (liste ou éditeur plein écran) avec bouton retour
- [x] **Dark mode boutons** — Harmonisation couleurs boutons en dark mode (slate-600 au lieu de slate-100), correction tabs illisibles dark mode (archives, projets, SlotPicker)
- [x] **Import CSV → Projet** — Upload CSV pour créer un projet complet (phases + tâches), prévisualisation avant import, validation
- [x] **Import de tâches dans un projet existant** — Upload (ex. CSV) sur la fiche projet : création automatique des phases manquantes si besoin (`phaseConversionService`), route `POST /projects/:id/import`
- [x] **Commentaires avancés** — Édition de commentaires, réactions emoji (👍 ✅ ❤️), @mentions avec autocomplétion des collaborateurs ; **mentions différées** : file d'attente `pendingCommentMentions` si le mentionné n'est pas encore collaborateur, notifications livrées après acceptation de la collaboration
- [x] **Popup commentaires** — Icône commentaire sur les tâches (Cards, Liste, Radar) avec popup hover via `createPortal`, chargement lazy des commentaires
- [x] **Administration complète (RGPD)** — Dashboard admin : stats globales (users, tâches, projets, notes, commentaires, uptime), liste utilisateurs (dernière connexion, notes, taux de complétion), journal d'activité, sessions actives, intégrations, registre RGPD, export/suppression conformes

## Fonctionnel — consolidé

- [x] **Sessions persistantes** — Sessions persistées dans le store Firestore/JSON, hydratées au démarrage, survient aux redémarrages
- [x] **Changement de mot de passe** — Route `PUT /auth/password` avec vérification ancien mot de passe, invalidation des autres sessions, formulaire dans Paramètres > Profil
- [x] **Paramètres > Historique** — Historique des actions récentes de l'utilisateur avec pagination, icônes par type d'entité, formatage date/heure
- [x] **Paramètres > Administration** — Export JSON complet de ses données (tâches, projets, notes, commentaires), suppression de compte avec confirmation SUPPRIMER, nettoyage cookie

## Nouvellement implémenté

- [x] **Slack+ Lots 1–3 (2026-08-07)** — Webhook+ PMO (events, filtres, delivery health), OAuth Slack + `chat.postMessage`, interactions HMAC + slash `/wroket` ; Settings Slack ; doc [`docs/slack-plus.md`](docs/slack-plus.md) (`882c6ca`). **Ops secrets + smoke workspace OK 2026-11-08/13.**
- [x] **MCP agent connect (2026-08-07)** — Serveur MCP distant + clés API + tools PMO ; doc [`docs/mcp-agents.md`](docs/mcp-agents.md) (PR #6). **Gate go 2026-11-13.** Guide utilisateur 2026-11-14.
- [x] **Assist PMO Phase 2 (2026-11-14)** — Orchestration déterministe comité / plan-week / risks ; UI + API + slash ; smoke E2E `assist.smoke.spec.ts`.
- [x] **UI V2 TaskList + SoftLock + extract TaskEdit (2026-08)** — Dual V1/V2 opt-in puis **sunset V1** ; polish tags méta pleine largeur taille V1 (`882c6ca`).
- [x] **P1 — Pricing, billing équipe, admin invitations (2026-05)** — `/pricing` : modal contact (prénom, nom, email) + `POST /marketing/pricing-contact` (SMTP, accusé réception, dédup 7 j), cartes alignées, sous-titre sans mention « tarifs indicatifs » ; landing + pricing : navbar responsive mobile, footer `LandingFooter`, logo `rounded-md` ; **billing workspace** : sièges, collaborateurs externes, entitlements effectifs, sync Stripe subscription → `Team` ; **admin** : journal invitations avec statut (conversion / en attente / compte existant) et relance unique à partir de J+7 (`POST /admin/invites/remind`).
- [x] **Repositionnement marketing & SEO (2026-05)** — Metadata recentrée (tagline, agenda, collaboration) ; 3 pages satellites indexables (`/agenda-taches`, `/gestion-taches-equipe`, `/matrice-eisenhower`) avec `MarketingPageShell`, `buildPageMetadata`, JSON-LD BreadcrumbList ; sitemap `lastModified` stable, `robots.ts`, maillage interne footer/pricing ; redirect canonique `www`→`wroket.com` (301) ; CTA « Voir les tarifs » sur toutes les pages SEO ; post-deploy : demandes indexation GSC à lancer manuellement pour `/pricing`, `/terms` et les 3 nouvelles pages
- [x] **Agenda — drag-and-drop créneaux Wroket** — Glisser-déposer des blocs Wroket (jour/semaine), snap 15 min, validation bornes phase (client + serveur UTC), modal conflit 409 avec forçage, sync `/todos` via broadcast ; helper partagé `phaseSlotBounds`
- [x] **Recherche globale** — Barre de recherche dans le header (debounced 300ms), recherche textuelle dans tâches (titre + tags), projets (nom + description + tags), notes (titre + contenu), résultats groupés par type
- [x] **Tâches récurrentes** — Récurrence quotidienne/hebdomadaire/mensuelle avec intervalle configurable, date de fin optionnelle, clonage automatique à la complétion avec deadline recalculée, badge 🔄 sur les tâches récurrentes
- [x] **Pièces jointes** — Upload de fichiers sur les tâches (max 5 Mo, max 5 par tâche), stockage local (UPLOAD_DIR), téléchargement, suppression, API REST avec multer
- [x] **Pièces jointes sur GCS** — Migration du stockage de `backend/uploads/` (disque éphémère Cloud Run) vers un bucket GCS dédié (`wroket-attachments`), clés dérivées côté serveur `attachments/<ownerUid>/<todoId>/<attachmentId><ext>`, téléchargement en streaming authentifié, tests d'isolation entre utilisateurs (`backend/src/services/attachmentService.test.ts`), script `cleanup:orphan-attachments` pour purger les métadonnées legacy (voir `docs/gcs-attachments.md`)
- [x] **Fiabilisation des archives** — Les tâches du propriétaire restent visibles même si leur projet est supprimé/inaccessible, les sous-tâches archivées orphelines (parent actif ou purgé) apparaissent au niveau racine avec un badge dédié, rétention par défaut portée de 30 à 90 jours, script de diagnostic `backend/src/scripts/findTodoByTitle.ts` pour retrouver une tâche "manquante"
- [x] **Drag & drop tâches** — Réordonnancement des tâches en vue liste avec @dnd-kit, drag handle (⋮⋮), persistance de l'ordre via `sortOrder`, endpoint batch `PUT /todos/reorder`
- [x] **Export CSV** — Export de toutes les tâches au format CSV (id, titre, statut, priorité, effort, deadline, tags, projet, date)
- [x] **Audit log par tâche** — Historique des actions par tâche (GET /:id/activity), filtrage par entityId+entityType, limité à 50 entrées
- [x] **Notes — dossiers / tags** — Champs `folder` et `tags` sur les notes, acceptés en création et mise à jour
- [x] **Notes — export Markdown & import** — Export GET /notes/export (Markdown avec métadonnées) ; import JSON ou CSV via POST /notes/import (upload fichier)
- [x] **Notes partagées** — Partage de notes avec une équipe via `shared` + `teamId`, endpoint GET /notes/shared pour lister les notes partagées par les membres des équipes de l'utilisateur
- [x] **Sous-projets** — Arborescence hiérarchique : créer des sous-projets dans un projet (`parentProjectId`), affichage en arbre dans la vue card, promotion en projet racine
- [x] **Tags projets** — Tags personnalisés sur les projets et sous-projets (ajout libre, badges, recherche globale incluse)
- [x] **Assignation tâche → projet (post-création)** — Attribuer une tâche à un projet même si le projet a été créé après la tâche, via dropdown dans la modale d'édition
- [x] **Temps attribué par phase/projet** — Calcul et affichage du temps total attribué pour chaque phase et pour le projet, visible dans la vue détaillée et les cards
- [x] **Vue card projets** — Affichage des projets en grille de cards (au lieu de liste), avec sous-projets imbriqués et indicateurs visuels
- [x] **Drag & drop projets** — Réorganisation des projets par drag & drop (@dnd-kit), persistance via `sortOrder`, endpoint `PUT /projects/reorder`
- [x] **Drag & drop imbrication** — Glisser un projet sur un autre pour en faire un sous-projet (timer 800ms), protection contre l'imbrication de projets ayant déjà des enfants
- [x] **Drag & drop dés-imbrication** — Extraire un sous-projet en le glissant vers la zone racine pour le promouvoir en projet indépendant
- [x] **Indicateurs de progression** — Health badges sur les cards projets (En cours / Attention / En retard / Terminé) calculés à partir des deadlines et du statut des tâches, barre de progression visuelle
- [x] **Undo projets** — Bouton "Annuler" avec timer 10s pour annuler la dernière action (archiver, imbriquer, dés-imbriquer, réorganiser)
- [x] **Agenda — vues jour/semaine/mois** — Toggle entre les vues jour, semaine et mois avec navigation adaptée et affichage des événements
- [x] **Agenda — création rapide** — Double-clic sur un créneau horaire pour créer une tâche rapidement (pré-rempli avec date/heure)
- [x] **Refactoring page projets** — Découpage de `projects/page.tsx` (2400 → 104 lignes) en 5 sous-composants (`ProjectDetailView`, `ProjectListView`, `GanttChart`, `DndWrappers`, `types`) pour stabiliser Turbopack et éliminer les fuites mémoire
- [x] **Agenda — heure de début & durée** — Champs éditables "heure de début" et "durée" dans la création rapide de tâche depuis l'agenda, pré-remplis avec l'heure cliquée et la durée par défaut selon l'effort
- [x] **Drag & drop tâches Board/Gantt** — Réorganisation des tâches et déplacement entre phases dans les vues Board et Gantt (@dnd-kit, SortablePhaseContainer, SortableBoardTaskRow)
- [x] **DnD projet — endpoint move + modales contraintes (MVP)** — `POST /todos/:id/move`, codes 422/409, parité Kanban/Board, `TaskMoveConstraintModal`, sync broadcast ; règle Cursor `constraint-solutions-ux`
- [x] **Gantt timeline interactif** — Clic tâche/phase → édition ; poignées resize début/fin ; drag centre avec preview live ; sous-tâches datées interactives ; phases drag/resize via `updatePhaseApi` ; contraintes dates via `moveTodo` + modales ; E2E prod §G validé (2026-06-08) ; **quadrillage** jour/semaine + en-tête lundis (2026-06-08)
- [x] **Limite sous-projets 1 niveau** — Interdiction de créer un sous-projet dans un sous-projet (validation backend + frontend), masquage dynamique du bouton "Ajouter un sous-projet", drag out restaure le statut projet racine
- [x] **Suppression phase avec options** — Popup demandant de supprimer les tâches contenues ou de les placer hors phase
- [x] **Suppression tâche avec sous-tâches** — Composant réutilisable `DeleteTaskDialog` : supprimer tout ou conserver les sous-tâches (promotion en tâches autonomes), appliqué sur My Tasks, Projets et Déléguées
- [x] **Réordonnancement sous-tâches** — Boutons haut/bas pour réordonner les sous-tâches dans la vue liste My Tasks, drag & drop dans la SubtaskModal
- [x] **Tâches récurrentes dans l'agenda** — Expansion des occurrences récurrentes dans l'agenda (backend génère les événements virtuels dans la plage demandée, indicateur ↻, double-clic ouvre la tâche parente)
- [x] **Notes simplifiées** — Suppression du sélecteur projet sur les notes ; une note est soit autonome, soit liée en lecture seule à une tâche/sous-tâche (créée depuis celle-ci)
- [x] **Renommage navigation** — "Collaboration > Collaboration" renommé en "Mes équipes", "Dashboard équipe" renommé en "Tableau de bord"
- [x] **Export / import tâches (JSON & CSV)** — Export JSON enrichi côté API ; import avec prévisualisation (`POST /todos/import/preview`) et confirmation (`POST /todos/import/confirm`), service `taskImportService` ; menu `ExportImportDropdown` + flux sur la page Tâches ; erreurs import `IMPORT_CSV_INVALID` + toasts i18n (2026-06-07)
- [x] **Error UX Standard transverse** — `apiErrors.ts` : résolution `code` API → messages FR/EN actionnables ; couverture auth, agenda/manage, meet, import, collaboration ; 8 tests unitaires (2026-06-07)
- [x] **Archives notes (soft delete)** — Supprimer une note l’archive côté serveur (`store/archivedNotes` / domaine `archivedNotes`), plus suppression définitive immédiate ; API `GET /notes/archived`, `POST /notes/archived/:id/restore`, `DELETE /notes/archived/:id` ; page `/archive/notes` (liste, restaurer, supprimer définitivement)
- [x] **Projets — archivage depuis la liste** — L’action de suppression archive le projet (`status: archived`) pour qu’il apparaisse dans Archives › Projets ; confirmation « Archiver » ; corbeille liste / détail alignées sur l’archive plutôt que `DELETE` projet
- [x] **UX — projets, équipes, bloc-notes** — Annuler fiable sur la modal de création projet ; sélecteur d’équipe plus visible sur `/teams/dashboard` ; en-tête notes : titre sur une ligne avec Aide + lien « Annulé » (archives) + nouvelle note, retrait du menu Données du header (import/export CSV/JSON rappelé dans l’aide / paramètres)
- [x] **Notes › Bases (V1)** — Bases tabulaires personnelles (`/user-databases`) : CRUD bases/colonnes/lignes, section **Bases** dans **Données**, vues tableau/board/calendrier, colonnes relation entre bases ; online-only ; export RGPD ; doc [docs/donnees-notion-v1.md](docs/donnees-notion-v1.md)
- [x] **Import Notion — 3 destinations** — Routage Projet / Contacts (mapping manuel + `Contact.notes` local) / Bases (`preview-data-sync`, `confirm-data-sync`) ; wizard `/migrate/notion` avec `?mode=contacts|data` ; liens Paramètres › Intégrations
- [x] **Qualité ESLint (règles React)** — Passage `eslint --max-warnings 0` : effets sans `setState` synchrone problématique, refs (`SlashCommandMenu`, `useUserLookup` → `cacheRef`), pureté radar, deps hooks ajustées
- [x] **Google Meet — hardening V2 (idempotence + lifecycle)** — Anti-doublon sur `POST /calendar/meet/:todoId` (verrou in-flight), création/patch/suppression alignés sur le calendrier réellement lié (`bookingCalendarId`, `bookingAccountId`), suppression des événements fantômes
- [x] **Google Meet — erreurs actionnables** — Mapping backend des erreurs Google (permissions, politique invités externes, calendrier invalide, invités rejetés) + toasts frontend guidant la correction
- [x] **Google Meet — visibilité UI consolidée** — État explicite « réunion vidéo prévue » dans `TaskEditModal`, lien Meet visible/ouvrable dans l’agenda Wroket (jour/semaine/mois), cohérence d’affichage avec l’icône meeting de la liste tâches
- [x] **Calendriers Google — défaut de booking global** — Sélection d’un unique calendrier par défaut inter-comptes (writable only), guardrails UI « lecture seule », fallback déterministe robuste en multi-comptes
- [x] **Meet options — correction fuseau horaire** — Alignement des créneaux suggérés, des champs de la modale et de la création Google sur la timezone utilisateur Paramètres (évite les décalages UTC/local)
- [x] **Observabilité meeting** — Logs structurés create/patch/delete Meet + tests backend ciblés (`googleCalendarService.test.ts`) pour fiabiliser le diagnostic production
- [x] **Google — compte prioritaire & agendas secondaires** — Premier compte connecté traité comme **prioritaire** (écriture/booking par défaut) ; pour les comptes suivants, les calendriers ne sont plus tous pré-cochés côté chargement API ; page **Mes agendas** : badge Prioritaire / Secondaire, bouton **Rendre prioritaire**, désactivation des cases « afficher » et du radio défaut booking tant que le compte n’est pas prioritaire (secondaires en lecture seule jusqu’à promotion)
- [x] **Calendriers — priorité FCFS Google + Outlook (2026-06-07)** — **Premier arrivé, premier servi** : le 1ᵉʳ fournisseur connecté (Google ou Microsoft) conserve la priorité ; le 2ᵉ ne reçoit plus de `defaultForBooking` à la connexion ni lors d’une sauvegarde secondaire ; refresh live `canWriteBooking` depuis l’API Google/Graph (liste Mes agendas + avant « Rendre prioritaire » + reconnexion OAuth) ; promotion auto du compte le plus ancien si déconnexion du prioritaire ; tests `authService.priority.test.ts`
- [x] **Outlook / Microsoft 365 — calendrier externe (MVP)** — OAuth Graph (`/calendar/microsoft/*`), page Mes agendas (connexion, calendriers, priorité), booking créneaux + **Teams** sur calendrier par défaut ; SSO Microsoft (`/auth/microsoft/*`) ; secrets Cloud Run + redirect URIs Entra ID — guide [docs/microsoft-azure.md](docs/microsoft-azure.md)
- [x] **Google Meet — édition d’une réunion existante** — Endpoint `PATCH /calendar/meet/:todoId` : reschedule (start/end), titre, description, liste d’invités ; patch Google avec `sendUpdates=all` ; champ `meetingInvitees` persisté sur `scheduledSlot` ; annulation toujours via suppression de réunion existante ; même modal Tâches pour créer ou modifier ; bouton **Modifier la réunion** dans `TaskEditModal` ; icône meeting ouvre l’édition lorsqu’un lien existe déjà
- [x] **SlotPicker — fermeture optimiste + feedback de chargement** — Même pattern pour **réservation**, **retirer le créneau** et **replanifier** : fermeture immédiate du panneau, spinner sur l’icône pendant l’appel API ; en cas d’erreur, réouverture en modal avec toast ; en cas de replanification réussie, réouverture automatique en modal sur la sélection de créneaux après chargement des slots ; réouverture également si conflit ou erreur lors du booking
- [x] **Vue Liste — sélection multiple & suppression groupée** — Colonne « Sél. », barre d’actions (statuts / suppression groupée avec `ConfirmDialog`) ; API `DELETE /todos/bulk` + pièces jointes associées
- [x] **Archives — actions groupées** — Sélection multiple (barre émeraude) sur tâches / projets / notes archivées et équipes dont l’utilisateur est owner : restaurer, supprimer définitivement ou purger selon le contexte ; barre visible seulement lorsque la liste n’est pas vide ; libellés boutons `whitespace-nowrap`
- [x] **Notes — détabulation & commandes slash (éditeur riche)** — Toolbar **outdent** + raccourcis Tab / Shift+Tab (`indent` / `outdent`) dans le corps de la note ; module `noteSlashRange` pour détecter `/…` et insérer du texte dans le contenteditable ; `SlashCommandMenu` branché sur `editorRef` (position du menu au curseur, `bindingNoteId` au changement de note) ; `/task` appelle `createTodo` et enregistre `todoId` sur la note

## Expérience utilisateur & attractivité

- [x] **Refonte UI V2** — Sur `main` / prod (2026-08, `feat/ui-v2-lot` + polish) puis **sunset V1 (2026-08-09)** : design system léger + AppShell + menu ⋯ + TaskList V2 + extract TaskEdit ; doc [`docs/refonte-ui-ideas.md`](docs/refonte-ui-ideas.md). Tags méta Priorité/Effort/Focus/Échéance : pleine largeur colonne (`6rem`).
  - **Reste** : a11y / dark-mobile revue continue ; polish micro-copies hors parcours critiques.
- [x] **Vue Liste — colonnes réordonnables (sync profil)** — Drag des en-têtes ; persistance `taskListColumnOrder` via `PUT /auth/me` (multi-appareils).
- [x] **Vue Liste + Bases — resize colonnes (2026-12-12)** — Poignée bord droit des en-têtes (desktop) ; largeurs en localStorage (`wroket-task-list-column-widths` / `wroket-db-column-widths:{id}`) ; DnD réordonnancement inchangé.
- [x] **Notes — chips liens + PJ Drive/Dropbox (2026-12-12)** — Chips favicon+hostname (TipTap + TextZone) ; import pièces jointes Notes/tâches via Picker Drive (`drive.file`) et Chooser Dropbox (allowlist MIME 5 Mo) ; Docs natifs Google refusés avec message.
- [x] **InfoHint — dépollution microcopies (2026-12-12)** — `InfoHint` (i + popover) pour limites / how-to / smoke share / MCP ; empty Navigateurs actionnable (install ≠ Connect) + Actualiser.
- [x] **Créneaux intelligents V2** — Suggestions deadline-aware ; SlotPicker modal centré.
- [x] **PWA (Progressive Web App)** — Installable sur l’écran d’accueil, manifest + service worker pour assets / shell ; complète le responsive existant pour un usage « app-like » sur mobile et tablette — livré 2026-06-07 (`11d77f2`).
- [x] **Notifications push (Web Push)** — Service worker + abonnement push **par appareil** pour assignations et événements clés **hors onglet / app fermée** ; actions Accepter/Refuser (`task_assigned` → deep-link app + mutation) ; icône 512×512 opaque ; complète in-app + email + webhooks — E2E Android 2026-06-07 ; desktop §I-bis Windows/Mac **validé** 2026-11-13.
- [x] **Alertes navigateur (onglet ouvert)** — Permission `Notification` + cloche ; alerte desktop détaillée avec deep-link si push locale inactive ; lien « Notifications système » → Paramètres ; skip doublon si Web Push locale active ; E2E §I validé.
- [x] **Vue « Ma semaine » / focus (MVP Dashboard)** — Panneau Dashboard : priorités retard/échéance/créneau, quadrant Radar, liens Agenda/Tâches, bilan hebdo (complétées / à l’heure / en retard) ; E2E §F validé ; *évolution* : charge `estimatedMinutes` agrégée, page dédiée optionnelle.
- [x] **Templates & checklists de tâches** — `TaskTemplatePicker` + templates système + CRUD perso (`/templates`) ; application priorité/effort/tags/sous-tâches à la création ; E2E §I validé.
- [x] **Liens partageables en lecture seule** — URL token projet (`/share/project/:token`) + **par tâche** (`/share/task/:token`, expiration / révocation). **Ensuite** : Client Portal (livré).
- [x] **Accessibilité (a11y) ciblée** — Focus trap sur `Modal` + dialogs Agenda/move ; contraste empty/hints Archives/Settings/Notifs ; labels boutons critiques. Pas d’audit WCAG exhaustif.
- [x] **TaskEditModal — onglets Schedule / Meet + lisibilité (2026-11-21)** — Zones `schedule` (SlotPicker) et `meet` (formulaire partagé `MeetOptionsForm` / modal ligne) séparées de Planning ; récurrence remontée ; shell V2 agrandi (`max-w-2xl`, ~46rem) ; barre d’actions liste **inchangée**. *E2E manuel* : book créneau onglet Schedule ; récurrence visible Planning sans scroll ; create/edit Meet depuis onglet + icône ligne ; non-régression pins Actions visibles.

## Intégrations & Connecteurs

*Niveau 1 livré ; **Slack+ Lots 1–4** + **Teams+/Chat+/Discord+** ops validés **2026-11-13** (stores publics différés). Docs : [`docs/ops-chat-integrations.md`](docs/ops-chat-integrations.md).*

- [x] **Webhooks sortants (Niveau 1)** — Notifications Wroket vers Slack, Discord, Microsoft Teams
  - Configuration par utilisateur dans Paramètres > Intégrations
  - Choix des événements : tâche assignée, complétée, refusée, deadline proche, invitation reçue
  - Support multi-webhooks (un par channel/plateforme)
  - Bouton "Tester" pour valider la configuration
  - Payloads formatés par plateforme (Slack Block Kit, Discord Embeds, Teams Adaptive Cards)
- [x] **Slack+ Lot 1 — Webhook+ PMO** — events `project_at_risk`, `milestone_due_soon`, `dependency_blocked` ; filtres projet/équipe ; delivery health + backoff 429/5xx (`882c6ca`)
- [x] **Slack+ Lot 2 — Connexion native OAuth** — connect/disconnect Slack (Paramètres), `chat.postMessage` préféré si OAuth+channel, scopes notifications + actions (`882c6ca`)
- [x] **Slack+ Lot 3 — Actions bidirectionnelles** — HMAC, boutons, slash `/wroket` ; E2E workspace prod OK (voir ops-chat-integrations).
- [x] **Slack+ Lot 4 — Workflows PMO managers** — `/wroket my-week`, `team-risk`, `overdue` + digests MCP **2026-11-13**.
- [x] **Teams+ / Google Chat+ / Discord+** — parité 1A + ops validés **2026-11-13** (stores différés).
- [ ] **Autres connecteurs** — commentaires/threads unifiés multi-canaux (Later)

## Acquisition & migration (Notion / Monday)

*Décision produit 2026-06-15 : Notion-Like et Monday-Like sont considérés **aboutis en MVP acquisition** pour le besoin actuel. Les chantiers d’imports ZIP/CSV supplémentaires sont **dépriorisés** ; ne les rouvrir qu’en cas de besoin client fort.*

### Notion-Like (MVP acquisition abouti)

- [x] **MVP Notion-Like livré** — sync Projet/Contacts/Bases via `/migrate/notion`, points d’entrée Paramètres/Dashboard, docs intégration.
- [x] **Contacts + import Notion People (V1)** — Répertoire Contacts sous Collaborations ; sync pull API + mapping manuel ; suggest `/contacts/suggest` ; recherche globale ; doc [docs/contacts-notion-v1.md](docs/contacts-notion-v1.md)
- [x] ~~**Import Notion ZIP**~~ — non retenu pour l’instant (dépriorisé).
- [ ] **Backlog optionnel Notion-Like** — wiki projet avancé, marketing migration complémentaire.

### Monday-Like (MVP acquisition abouti)

- [x] **MVP Monday-Like livré** — sync board/data/docs via `/migrate/monday`, connecteur OAuth, docs intégration.
- [x] ~~**Imports CSV/XLSX additionnels Monday**~~ — non retenus pour l’instant (dépriorisés).
- [ ] **Backlog optionnel Monday-Like** — automations avancées, dashboard équipe renforcé, templates portfolio.

*Non-objectifs : clone éditeur Notion, moteur de formules Notion, Monday Work OS (CRM, dev, mirror/formule boards, automations illimitées).*

## À l'étude (R&D)

*Prioriser Outlook/Graph avant CalDAV pour l’alignement P1 ; notes collaboratives = chantier lourd (P3+).*

- [x] **IA agentique connectable — MCP (Phase 1 validée produit)** — Serveur MCP distant `POST /mcp`, clés API, tools PMO (PR #6) ; **gate go 2026-11-13** (smoke agents + digests `get_my_week` / overdue / team_risk). Doc [`docs/mcp-agents.md`](docs/mcp-agents.md).
- [x] **IA intégrée minimale (Phase 2)** — **Livré 2026-11-14** : orchestration déterministe (sans LLM) — `AssistPmoPanel` + `/assist/*` + slash `committee` / `plan-week` / `risks`. Doc : [`docs/assist-pmo-commands.md`](docs/assist-pmo-commands.md). OCR / « Proposer une liste » restent des lectures étroites séparées.
- [ ] **IA orchestrateur (Phase 3)** — workflows multi-outils Notion/Monday/Calendar/Webhooks, différenciation \"orchestrateur fiable\" (après validation usage phase 1/2)
- [x] **Cadre décisionnel IA / gate go-no-go** — **go 2026-11-13** (smoke prod, revoke 401, digests MCP OK, 0 incident auth critique). Traces / RGPD = politique existante clés API (hash SHA-256).
- [x] **Paramètres — panneau Abonnement (lisibilité)** — Cards (palier marketing Pro/Team, code technique, entitlements, Stripe) + mapping terminologie + lien `/pricing` (2026-06-07).
- [x] **OCR photo → note (POC)** — Google Cloud Vision UE, auto-langue, aperçu éditable ; sources appareil / Drive / Dropbox / PJ ; prétraitement (recadrage + contraste + marge) ; reconstruction géométrique des lignes + correcteur FR léger ; flag `OCR_ENABLED` + allowlist. **Validé** (2026-11-05). Étude : [`docs/ocr-feasibility.md`](docs/ocr-feasibility.md). **Plus tard** : lot 2 OneDrive, PDF, recherche, MCP
- [x] **Notes — UX document-first** — Éditeur type traitement de texte léger (titre dominant, corps ~17px, détails repliés, toolbar listes/titres, OCR « Importer depuis une photo ») ; sans TipTap / clone Notion
- [x] **Photo → schéma, tâches, journée (2026-11-06)** — Numériser : texte (Vision, UE) et schéma éditable (Gemini, point d’accès mondial), blocs dans la note, tâches confirmées et dépendances. Canvas maison, pas Mermaid. « Proposer une liste » depuis le texte, repli sur le parseur local. Si un rendez-vous Google ou Outlook chevauche un créneau du jour : proposition, Appliquer ou Ignorer, rien ne bouge seul. Flags `DIAGRAM_ENABLED` et `TASK_SUGGEST_ENABLED`. **Plus tard** : lot 2 OCR (OneDrive, PDF).
- [x] **Notes — édition collaborative (MVP 2026-11-15)** — TipTap + Yjs (texte), sync HTTP `/notes/:id/collab/sync` (pas de WS sticky), presence/cursors cluster-safe (`note_collab`), garde `isDirty` + bandeau conflit LWW, bandeau pairs, slash/OCR TipTap. Doc [`docs/notes-collab.md`](docs/notes-collab.md). Tests unit merge 2 clients. **E2E terrain 2026-11-15** : 2 Chrome (`francois@broudeur.com` + `team@wroket.com`) — co-édit bidirectionnelle + presence OK ; correctifs RO pull, seed Yjs post-sync, bandeau LWW sticky. **Curseurs Docs-like 2026-11-15** : décorations ProseMirror (caret + label + sélection) via poll presence (~1.8s). **Hors MVP** : diagrammes CRDT, co-édition équipe multi-writer, offline multi-writer, Awareness/WS sub-200ms.
- [x] **Multi-comptes & multi-calendriers Google** — Connexion de plusieurs comptes Google (ex: perso + pro), sélection des calendriers par compte
  - Modèle `googleAccounts[]` avec tokens + email par compte, migration automatique de l'ancien format single-account
  - OAuth callback : détection de l'email du compte via CalendarList API, ajout au tableau (ou mise à jour si déjà connecté)
  - Endpoints per-account : `GET/PUT /calendar/google/accounts/:accountId/calendars`, `DELETE /calendar/google/disconnect/:accountId`
  - Page dédiée Agenda > Gérer les agendas : liste des comptes connectés avec calendriers par compte, bouton "Ajouter un compte Google", déconnexion individuelle
  - **Compte prioritaire** : le **premier fournisseur connecté** (Google ou Outlook) est celui par défaut pour l’écriture et le booking ; les comptes suivants sont secondaires (affichage read-only dans l’UI) jusqu’à promotion explicite via **Rendre prioritaire**
  - Dropdown multi-comptes dans l'Agenda avec toggle de visibilité par compte, couleurs distinctes par compte
  - Navigation sidebar "Agenda" en dossier déployable (Mon agenda / Gérer les agendas)
  - RGPD : `googleAccounts` strippé de l'export utilisateur
- [x] **Outlook / Microsoft 365 (Graph)** — OAuth calendrier + SSO MVP livré (voir *Nouvellement implémenté*) ; config prod Azure/GCP documentée
- [ ] **Multi-calendriers externes — suite** — Fournisseurs et profondeur supplémentaires
  - CalDAV générique (Nextcloud, iCloud, Fastmail…)
  - Prise en compte de tous les calendriers actifs (Google + Outlook) dans le calcul des créneaux disponibles (SlotPicker) — *partiel : événements fusionnés en agenda ; slots à valider multi-fournisseur*

## Sécurité & Auth

- [x] **Réinitialisation de mot de passe** — Flux "mot de passe oublié" par email
- [x] **Vérification d'email** — Confirmer l'adresse email à l'inscription
- [x] **Google SSO** — Connexion via Google OAuth2
- [x] **OAuth state validation** — Tokens cryptographiques aléatoires (CSPRNG) remplaçant les UID bruts comme paramètre `state` OAuth
- [x] **Protection injection HTML** — Échappement des contenus utilisateur dans les templates email (`escapeHtml`)
- [x] **Autorisation commentaires** — Vérification `canAccessTodo()` avant ajout/suppression de commentaires
- [x] **Redaction tokens** — Les tokens de vérification/reset ne sont plus loggés en clair (dry-run)
- [x] **Guard admin (middleware)** — `requireAdmin` au niveau routeur pour les routes `/admin`
- [x] **Restriction réassignation** — Les assignés ne peuvent plus modifier le champ `assignedTo`
- [x] **CSRF verify-email** — Migration GET→POST avec rétrocompatibilité (body + query)
- [x] **Arrêt gracieux** — `flushNow()` sur SIGTERM/SIGINT pour éviter la perte de données (debounce 500ms), `server.close()` + cleanup intervals
- [x] **Traçabilité requêtes** — Header `X-Request-Id` + logging structuré JSON (prod) / lisible (dev)
- [x] **Google SSO CSRF** — Token `state` cryptographique (CSPRNG 32 bytes), stocké en cookie httpOnly, validé single-use au callback
- [x] **SSRF webhook** — Résolution DNS avant dispatch pour bloquer les attaques DNS rebinding (nip.io, localtest.me), validation IPv4/IPv6 privées
- [x] **CSP / HSTS** — Content-Security-Policy, Strict-Transport-Security (2 ans + preload), X-Frame-Options DENY, Referrer-Policy, Permissions-Policy
- [x] **Persistence Firestore safe** — Dirty domains retirés uniquement après commit réussi (évite perte silencieuse de données)
- [x] **RGPD export sécurisé** — Strip de tous les champs sensibles (salt, tokens OAuth/reset/verify) dans l'export utilisateur
- [x] **Memory leak fix** — Purge quotidienne du set de déduplication des rappels deadline (notifiedSet)
- [x] **Recherche sécurisée** — Contrôle d'accès projets via `listProjects`, type safety `req.query.q`, cap longueur 200 chars, rate limit `lookupLimiter`
- [x] **Partage notes sécurisé** — Vérification membership équipe (`getTeamRole`) avant partage, rejet si utilisateur non membre, cap tags à 10
- [x] **Validation récurrence** — Intervalle entier fini 1–365, fréquence whitelistée, date de fin validée, guard `isNaN` dans `calculateNextDueDate`
- [x] **CSV export sécurisé** — Neutralisation formula injection (=, +, -, @, tab, CR) via préfixe `'` dans les cellules
- [x] **Reorder sécurisé** — Batch unique persist (1 seul `scheduleSave`), cap 200 items, vérification propriété (`isOwner`)
- [x] **Attachments sécurisés** — MIME allowlist (images, PDF, docs, CSV, ZIP, JSON), `resolveAndGuard` anti path-traversal, `sanitizeFilename`, Content-Disposition RFC 5987, `X-Content-Type-Options: nosniff`
- [x] **Hardening sécurité (v4)** — Préservation refresh_token Google lors de re-auth, suppression fuite body Google dans erreurs, validation dates ISO (format + start<end + range max 90j), fan-out Google Calendar plafonné (20 requêtes parallèles max), max 5 comptes Google par user, calendarId length-bound (200), clearSlot/disconnectGoogle 404 si introuvable, protection open redirect auth URL Google, handleTest try/catch, correction bug logique deleteMyAccount
- [x] **Hardening sécurité (v5)** — `trust proxy` pour détection IP derrière Cloud Run, limite longueur mot de passe (MAX_PASSWORD_BYTES 1024, anti CPU DoS), `crypto.timingSafeEqual` avec length guard dans `changePassword`, centralisation logique `cookieSecure` (NODE_ENV + FRONTEND_URL), suppression `req.query.token` dans `verifyEmail` (token body only), validation inputs projets (types, valeurs vides, statut), CORS `callback(null, false)` au lieu d'erreur
- [x] **Contenu utilisateur sans chiffrement KEK (prod)** — Titres/tags des tâches et textes des commentaires en clair côté application ; plus d'injection `CRYPTO_KEK_BASE64` sur Cloud Run pour le runtime API ; script optionnel `npm run migrate:strip-encryption` pour migrer d'éventuelles données legacy (`encV1` / `wrappedDekB64`)
- [x] **Audit npm / Next.js** — Passe 2026-11-14 : Next `16.4.6`, nodemailer `^10.5`, adm-zip `0.6.1` ; **0 high/critical** ouvert (résiduels moderate documentés) — [`docs/npm-audit-triage.md`](docs/npm-audit-triage.md)
- [x] **ACL Assist / share / MCP (passe 2026-11-14)** — `canAccessProject` / `canEditProject` sur Assist comité ; share revoke+token ; scopes MCP + clé révoquée ; test vitest cross-user
- [x] **RGPD export (doc code)** — Commentaires dans `exportUserData` : export self-service via modèles en mémoire vs lignes brutes admin avec retrait du champ legacy `encV1` (pas de chiffrement applicatif en prod)
- [x] **Optimisation performance** — Compression Gzip/Brotli (`compression` middleware), fix N+1 queries team membership (`teamMembershipCache` dans `listProjects`), batch `Promise.all` pour suppression de phase, memoisation `ProjectListView` (`useMemo` sur projets actifs/archivés/enfants/health)
- [x] **OAuth Microsoft (SSO)** — Connexion compte Microsoft via Entra ID (`microsoftSsoService`, callback `/auth/microsoft/callback`) — *GitHub reste à faire*
- [ ] **OAuth GitHub** — SSO supplémentaire
- [x] **2FA** — Authentification à deux facteurs (TOTP) — *P0*

## Monétisation & Plan System

*Bloc P1 : rendre l’offre lisible et facturable avant d’empiler les features « Business ».*

- [x] **Paliers & entitlements (code)** — `billingPlan` + `entitlements` sur l’utilisateur (`free` / `first` / `small` / `large`) ; pack **intégrations** (Small+) = webhooks, livraison externe des notifications, OAuth Google/Outlook agenda + Meet/Teams ; **teamReporting** (Large) pour le reporting équipe.
- [x] **Billing équipe (workspace)** — `Team.billingPlan`, `seatCount`, collaborateurs externes (`collaborators` / routes `ext-collaborators`), quota sièges à l’ajout membre (`PaymentRequiredError`), **entitlements effectifs** (union perso + plan équipe) pour intégrations / reporting équipe ; webhooks Stripe mettent à jour plan + quantité sur l’équipe ; UI `/teams/dashboard` (bannière plan/sièges, gestion collaborateurs externes).
- [x] **Stripe — persistance & portail** — Webhooks enrichis (`checkout.session.completed`, `customer.subscription.updated|deleted`), champs `stripeCustomerId`, `stripeSubscriptionId`, `stripeSubscriptionStatus`, `billingCurrentPeriodEnd` exposés dans `GET /auth/me` ; `POST /billing/create-portal-session` (Customer Portal à activer dans le dashboard Stripe).
- [x] **Page `/pricing` publique** — Comparatif marketing 4 paliers, FAQ, CTA inscription + **modal contact** (prénom, nom, email) avec envoi serveur SMTP (`/marketing/pricing-contact`, rate limit, dédup) ; alignement cartes (CTA, prix) ; liée depuis la landing, pages SEO et Paramètres → Abonnement ; navbar + footer alignés landing (`LandingFooter`)
- [ ] **Plan system (Free / Pro / Team)** — *Roadmap historique / doc produit* — alignement terminologie et limites chiffrées (quotas) avec les paliers code ; middleware de feature gating fin, prompts d’upgrade homogènes
  - Free : 25 tâches actives, pas d'archives (purge auto 7j), 3 notes, pas de récurrence, pas de pièces jointes, Google Calendar en lecture seule, planification manuelle uniquement
  - Pro ($9/mois ou $89/an) : tâches illimitées, archives complètes, planification intelligente + détection de conflits, récurrence + jours ouvrés, notes et pièces jointes illimitées, Google Calendar lecture/écriture (multi-comptes), import/export CSV, webhooks
  - Team ($12/utilisateur/mois ou $119/utilisateur/an, min 2 sièges) : tout Pro + équipes, assignation de tâches, projets/phases/Kanban/Gantt, notes partagées, dashboard équipe, rôles RBAC
- [ ] **Stripe Checkout (en pause)** — Intégration paiement self-service ; prérequis ops canaux + gate MCP **OK (2026-11-13)** — reprise sur **décision produit** ; complète les webhooks + portail déjà en place

## Fonctionnalités Premium (Business tier — $20-25/utilisateur/mois)

*À traiter après monétisation de base (P1) et traction sur Pro/Team — cf. priorités P4.*

- [x] **Time tracking** — Chronomètre intégré par tâche, timesheet projet (semaine) + export CSV, SoftLock Small+
- [x] **Time tracking via bot chat (MVP)** — slash + boutons Slack Start/+15 — [`docs/time-tracking-bot.md`](docs/time-tracking-bot.md)
- [ ] **Timesheet équipe + rollup sites (MVP)** — Multi-personnes + cumul parent/sous-projets (sites) ; période semaine/mois ; **sans** TJM/CA — détail **Next** ci-dessus
- [ ] **Gryzzly-like** — rappels 1:1, budgets/CIR/rentabilité/TJM (Later, si traction timesheet équipe + bot) — voir Later ci-dessus
- [x] **Analytics & Reporting** — Dashboard équipe : KPIs + 3 charts (vélocité, membres, complétion projets) SoftLock Large+
- [x] **Capacity planning** — Vue charge estimée / trackée par membre (`/teams/capacity`), alerte surcharge
- [x] **Automation rules** — Builder if/then (create/complete → tag/priority/assign) + recettes overdue existantes
- [x] **Custom fields** — CRUD par projet + édition tâche (filtre/tri TaskList = enrichissement progressif)
- [ ] **AI scheduling** — Planification automatique de la semaine — **différé** (couvert par MCP / clés API)
- [x] **Client Portal** — Vue externe multi-projets (Epic 1)
- [ ] **API publique** — REST OpenAPI — **différé** (couvert par MCP / clés API)
- [x] **OKR & objectifs** — Page `/okr`, KR + progression %


## Tests & Qualité

*P0 livré : E2E (smoke + parcours critiques) et unitaires ciblés backend / frontend ; extension possible selon besoins.*

- [x] **Tests E2E** — Playwright pour les parcours utilisateur (login, tâche, projet/agenda, export)
- [x] **Tests unitaires backend** — Jest/Vitest pour services et controllers
- [x] **Tests unitaires frontend** — Tests des composants React critiques
- [x] **Tests E2E cross-device** — Specs Playwright notes/todos/projects : purge fantômes, refetch visibilitychange, broadcast mutations
- [x] **ESLint frontend — 0 warning** — `npm run lint` sans avertissements sur les règles React/hooks ciblées

## Déploiement & Infrastructure

- [x] **Cloud Run (europe-west1)** — Backend + Frontend serverless sur Google Cloud Run
  - Backend : `wroket-api` → `api.wroket.com` (Express/Node 20, Firestore)
  - Frontend : `wroket-web` → `wroket.com` (Next.js standalone)
  - Service account dédié `wroket-run`, 256 Mi RAM, 0-2 instances
  - HTTPS automatique (Google-managed certificates)
  - Zero-cost au repos (scale-to-zero)
- [x] **Firestore** — Base de données NoSQL en production
  - Cache in-memory + écriture Firestore asynchrone (debounce 500ms)
  - **Invalidation cross-replica via Firestore `onSnapshot`** : chaque instance Cloud Run se réabonne aux documents Firestore au démarrage ; une écriture sur un replica est propagée aux autres en < 2 s sans redémarrage (voir `docs/cloud-run-ops.md`)
  - **`noStoreCache` global** : en-têtes `Cache-Control: private, no-store` appliqués à tous les endpoints business (plus aucun risque de staleness CDN/proxy)
  - **Revalidation frontend unifiée** (`useResourceSync`) : visibilitychange + online + BroadcastChannel sur tous les écrans (notes, projets, équipes, dashboard, agenda)
  - Fallback `USE_LOCAL_STORE=true` pour dev local (`local-store.json`)
  - Free Tier : 50k lectures/jour, 20k écritures/jour
- [x] **Cloud Build** — CI/CD sur push `main`
  - Build Docker backend + frontend → Artifact Registry (`europe-west1`)
  - Deploy automatique vers Cloud Run
  - Secret injecté sur `wroket-api` : `OAUTH_STATE_SECRET` (OAuth Google / SSO) — pas de `CRYPTO_KEK_BASE64` pour le contenu utilisateur en prod
- [x] **CI GitHub Actions** — Lint & type check sur push/PR
- [x] **DNS & Domaines** — `wroket.com` + `www.wroket.com` + `api.wroket.com` (CNAME `ghs.googlehosted.com`)
- [x] **Monitoring** — Cloud Monitoring alertes (latence, erreurs 5xx, usage Firestore) — *P0*
