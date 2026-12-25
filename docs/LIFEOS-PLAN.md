# LifeOS → DoIT: plan ugledanja

> Izvor: `github.com/sahillmeer/LifeOS` (MIT) — offline-first Android productivity app.
> Cilj: **preuzeti obrasce, ne prepisivati stack.** DoIT ostaje React + Vite + Capacitor (+ Firebase),
> ali dobija isti nivo reda, privatnosti i testabilnosti.

## Šta uzimamo, a šta ne

| Uzimamo (obrazac) | Ne uzimamo (LifeOS stack) |
|---|---|
| `service` sloj bez UI-a: čista logika + perzistencija, view samo renderuje | Vanilla JS rewrite DoIT-a (React ostaje) |
| Verzionisani schema + migracije (bez uništavanja podataka) | Ukidanje Firebase-a (Kuća/grupe/AI zavise od njega) |
| Lokalni JSON backup/restore sa **validacijom** pre restora | Capacitor 9 (DoIT je na 8 — odvojeno, kasnije) |
| `tokens.css` kao jedan izvor istine za paletu/tipe/razmake | Nema build koraka / obavezno ručno `node --check` |
| Testovi nad čistom logikom (`node --test`, bez podešavanja) | 4 primarna taba + More (DoIT već ima ▲ Home/Tasks/Fitness/Settings) |
| GitHub Actions: test + build + debug APK artifact | |
| Back-interceptor stack (Android back: modal → view → minimize) | |
| Pristup "local-first, cloud kao sync" — gost radi 100% offline | |
| `prefers-reduced-motion`, 48px touch meta, focus-visible, safe-area | |

## Stanje na startu (22.12.2026)

- `tsc --noEmit` ✅ prolazi; Node v24.19.0, Capacitor 8, Java 21+ (vidi README).
- **Dirty working tree: 51 izmenjenih fajlova (+2235/−2409)** — redesign "Quiet Luxury" (champagne gold),
  nije commitovan. Pre svega: pregledati i komitovati kao baseline (odluka Stefana).
- Nema `tests/`, nema `.github/workflows/`.
- `App.tsx` ~2555 linija, 74 komponente, stanje u `useState` + `localStorage` preko `utils/storage.ts` i
  direktnih `localStorage.getItem(...)` poziva (raštrkano).
- `android/app/src/main/AndroidManifest.xml`: samo `INTERNET` (korektno); CSP ne postoji u `index.html`.

---

## Faze (redom)

### Faza 1 — Testovi + CI (bez diranja aplikativnog koda) ✅ nizak rizik
- `tests/` sa `node --test` + `tsx` (već u devDependencies), bez novih paketa.
  - `dateHelpers.test.ts`, `recurring.test.ts`, `validation.test.ts`, `taskHelpers.test.ts`,
    `fitness.test.ts`, `house-dates.test.ts` (rotacija, pasus, periodKey)
- `package.json`: `"test": "node --import tsx --test \"tests/**/*.test.ts\""`.
- `.github/workflows/ci.yml` — `npm ci` → `npm run lint` → `npm test` → `npm run build`.
- `.github/workflows/android-debug.yml` — model LifeOS: JDK 21 (temurin), `cap sync android`,
  `gradlew assembleDebug`, artifact `doit-debug-apk` (na workflow_dispatch + push na main).
- **Prihvat:** testovi i lint zeleni lokalno i u CI-ju; APK se pravi iz CI-ja.

### Faza 2 — Dizajn tokeni (jedan izvor istine) — nizak rizik
- `src/styles/tokens.css` sa sadašnjom "Quiet Luxury" paletom kao CSS varijablama
  (`--surface-0..4`, `--text-*`, `--accent*`, radius, spacing, type scale, z-index, safe-area, `--touch-min: 48px`).
  `index.css` uvozi tokens; `@theme` Tailwind mapira na iste varijable (bez vizuelne promene).
- Tema preko `[data-theme='light']` na `<html>` (umesto `body.light` klasa razbacane po fajlovima — postepeno).
- Dodatak: `:focus-visible` ring na sve interaktivno, `@media (prefers-reduced-motion: reduce)`,
  podizanje min touch targeta sa 44 na 48px.
- **Prihvat:** `npm run build` + `npm run lint`; vizuelno bez regresije (dark + light).

### Faza 3 — Data sloj: storage servis + lokalni backup/restore — srednji rizik
- `src/core/storage.ts` (ili `src/services/storage/`): svi `localStorage` ključevi na jednom mestu,
  verzionisanje (`doit_schema_version`), migracije (npr. v1→v2 mapa starih ključeva), per-user namespace.
- `src/core/backup.ts` po LifeOS obrascu:
  - `exportBackupPayload()` → `{ format: 'doit.backup', schemaVersion, dbVersion, exportedAt, stores }`
  - `validateBackupPayload(raw)` — odbija tuđe/neispravne fajlove pre ikakvog upisa
  - `restoreBackupPayload(db, raw, { mode: 'replace' | 'merge' })`
  - `downloadBackupJson` / Web Share / Capacitor Share na Androidu (kao LifeOS `shareCacheFile`).
- Tekući "Export/Import" u Settings (ako postoji) zameniti ovim (trenutno `App.tsx` ~1543–1574 ručno radi import/export).
- Kasnije (opciono, Faza 3b): prelazak sa `localStorage` na **IndexedDB** (kao LifeOS `db.js` + `migrations.js`)
  za fitnes/ishranu koji rastu; `storage.ts` API ostaje isti.
- **Prihvat:** roundtrip test (export → validate → restore) u `tests/core/backup.test.ts`;
  gost (bez naloga) radi 100% offline; Firestore sync netaknut.

### Faza 4 — Arhitektura modula (izvući iz `App.tsx`) — veći rizik, raditi u malim koracima
```
src/features/
  tasks/      service.ts (čista logika/filteri/DB) · useTasks.ts · views/
  fitness/    service.ts · useFitness.ts · views/
  nutrition/  service.ts · views/
  house/      (već postoji; samo preimenovati/poravnati sa obrascem)
  settings/   theme, jezik, backup
  auth/       Firebase auth, guest mode
```
- LifeOS pravilo: **service ne importuje React/DOM**; view ne dira storage direktno.
- `src/core/eventBus.ts` (mini, tipiziran) za cross-module događaje (`tasks:changed`, `fitness:logged`).
- `src/core/router.ts`: hash ruta (`#/tasks`, `#/home/...`) + back-interceptor stack preko `@capacitor/app`
  (Android back: zatvori modal → prethodni view → minimize).
- **Prihvat:** `App.tsx` < ~400 linija; `tsc` + testovi zeleni posle svake izdvojene celine;
  ponašanje identično.

### Faza 5 — Privatnost / least privilege — nizak rizik
- CSP `<meta http-equiv="Content-Security-Policy">` u `index.html`:
  `default-src 'self'` + samo ono što Firebase/Gemini/EmailJS zahtevaju (`connect-src`, `script-src`, `img-src`).
- Audit pluginova/dozvola: manifest da ostane samo `INTERNET`; proveriti da nijedan Capacitor plugin ne dodaje više.
- (Kontrolna lista pre izdavanja: nema CDN-ova za fontove/ikonice — sve lokalno, nema analytics SDK-a.)

---

## Redosled izvršavanja

1. **Faza 0 (odluka):** pregledati dirty diff (51 fajl) i komitovati kao baseline.
2. Faza 1 → Faza 2 → Faza 3 → (3b) → Faza 4 → Faza 5.

---

## DoIT — Faza 4 (nast): izdvajanje App.tsx u `src/features/*`
- **Korak 1 — notifications:** `src/features/notifications/useAppNotifications.ts` (toasts, notification center, email logovi, push, online/offline) + `logEmailReminder` u engine-u. App.tsx **2834 → 2718**. Provera: tsc/test 104/build ✅.
- **Koraci 2+:** `settings` → `tasks` → `fitness` → `nutrition`. Cilj: App.tsx < ~400.
- **Debug device:** A71 (SM-S901E) konektovan kablom — instaliran noviji APK (`doit.app`).

## Status implementacije (22.12.2026)

### ✅ Faza 1 — Testovi + CI
- `tests/` (`node --test` + `tsx`): `dateHelpers`, `recurring`, `validation`, `taskHelpers`,
  `fitness`, `house-dates`, `study-service`, `backup` + `tests/helpers/memory-storage.ts`.
- `npm test` → **97 testova, 0 padova**.
- `.github/workflows/ci.yml` (lint → test → build → artifact `dist`) i
  `.github/workflows/android-debug.yml` (JDK 21 + `assembleDebug` → artifact `doit-debug-apk`).
- **Popravljen pravi bug:** `DAN` u `src/house/dates.ts` je bio obrnut u odnosu na
  `weekday`/`occursOn` (0 = ponedeljak), pa je izbor "Nedelja" u formi za kućni zadatak
  zapravo značio ponedeljak. Sada `DAN` i `DAN_KRATKO` odgovaraju logici rotacije.

### ✅ Faza 2 (delimično) — `src/core/`
- `core/eventBus.ts` — tipiziran event bus (`tasks:changed`, `study:session-completed`, …).
- `core/storage.ts` — centralni registry ključeva (`STORAGE_KEYS`), `readJSON/writeJSON`,
  `userKey()` (per-user namespace), `listKeys()`, verzionisana šema + `migrateSchema()`.
- `core/backup.ts` — `exportBackupPayload` (svi `doit*` ključevi), `validateBackupPayload`
  (odbija tuđe formate, ne-DoIT i zaštićene `firebase:*` ključeve), `restoreBackupPayload`
  (`replace`/`merge`), `downloadBackupJson`, `createBackupFilename`.

### ✅ NOVO — Study modul (`src/features/study/`)
- `types.ts` — predmeti, sesije, ciljevi, Pomodoro stanje (timestamp-based).
- `service.ts` — čista logika + akcije + `studyStore` (localStorage, per-user); emituje event-bus događaje.
- `useStudy.ts` — React hook (stanje + akcije), view ostaje tanak.
- `StudyView.tsx` — pod-tabovi **Danas · Fokus · Predmeti · Istorija · Ciljevi**:
  tajmer sesije (preživljava reload/background), Pomodoro (faze, pauze, ciklusi, podešavanje),
  upravljanje predmetima (boje, arhiva, brisanje), dnevni/nedeljni ciljevi sa progresom, istorija po danu.
- Integracija: `ViewMode` += `'study'`; `App.tsx` lazy render; **Navbar** (desktop tab),
  **MobileNav** (FAB akcija "Study / Fokus"), **HomeScreen** (prečica "Study").
- Testovi: `tests/study-service.test.ts` (normalizacija, datumi, minutža, streak, pomodoro, store, akcije).

### ✅ Faza 3 (delimično) — backup u aplikaciji
- `App.tsx`: `handleExportData` sad izvozi **sve** lokalne podatke (uključujući Kuću i Study)
  kroz `core/backup`; `handleImportData` validira payload pa obnavlja lokalno (radi i za gosta),
  uz podršku starog formata. Umesto `alert()` — aplikacione notifikacije.

### ✅ Faza 4 (prvi deo) — hash router + back interceptor (23.12.2026)
- `src/core/router.ts`: `VIEW_ROUTES` (12 view-ova), `viewToRoute`/`routeToView` (ignoriše query),
  `hashPath`, `isKnownHash`, `navigate` (replace/push), `navigateView`, `listenPopstate`, `ensureHistoryEntry`.
- `App.tsx`: `currentView` se inicijalizuje iz hash-a (prioritet nad `doit_current_view`); svaka promena
  view-a upisuje hash (`navigateView` → replaceState); `popstate` listener (Android back) vraća view iz
  hash-a umesto da zatvori app; `ensureHistoryEntry` čuva jedan entry za back.
- Testovi: `tests/router.test.ts` (7) → ukupno **104 testa, 0 padova**.
- **Još nije:** izdvajanje sekcija `App.tsx` u `src/features/*` (App.tsx je i dalje ~2570 linija);
  back stack za pod-screene (WorkoutDetail / ExercisePicker / …) kad zatreba.

### ✅ Faza 5 — CSP + audit dozvola (23.12.2026)
- `vite.config.ts`: `cspPlugin()` (apply: `build`) ubacuje CSP `<meta>` u `dist/index.html` (`head-prepend`):
  `default-src 'self'`; `script-src 'self'`; `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`;
  `font-src 'self' data: https://fonts.gstatic.com`;
  `img-src 'self' data: blob: https://images.unsplash.com https://*.googleusercontent.com`;
  `connect-src` → Firebase Auth/Firestore, Google Calendar, Gemini, EmailJS;
  `frame-src https://doit-80b61.firebaseapp.com https://accounts.google.com`;
  `worker-src`/`manifest-src 'self'`; `object-src 'none'`; `base-uri`/`form-action 'self'`.
  U dev-u se ne ubacuje (Vite inline React Refresh preamble bi bio blokiran).
- Inline SW registracija premeštena iz `index.html` u `src/main.tsx` → `script-src 'self'` bez inline skripti.
- Audit: `AndroidManifest.xml` samo `INTERNET` ✅; eksterni hostovi u kodu: generativelanguage.googleapis.com,
  www.googleapis.com (Calendar), images.unsplash.com, fonts.googleapis.com/gstatic.com, api.emailjs.com.
- **Još nije:** self-host fontova (Google Fonts CDN je i dalje u CSP allowlist-i — opciono skinuti).

### ✅ Faza 4 (nast) — izdvajanje App.tsx u `src/features/*` (23.12.2026, kompletirano)
- **Korak 1 — notifications ✅:** `src/features/notifications/useAppNotifications.ts` — toasts,
  notification center, email logovi, Firestore sync notifikacija, sistemski push, online/offline.
  App.tsx **2834 → 2718** linija; `tsc` ✅ · test ✅ 104/104 · build ✅.
- **Korak 2 — settings ✅:** `src/features/settings/useSettings.ts` — tema (dark/light + sistemski
  listener + document-klasa), logout, backup export/import (novi + stari format), PDF izvoz,
  calendar sync, clear data, delete account. App.tsx **2718 → 2536**. Provera: `tsc` ✅ · test ✅ 104/104 · build ✅.
- **Engine:** dodat `logEmailReminder` (ažurira logove bez duplicate notifikacije) → App reminder polling.
- **Korak 3 — tasks ✅:** `src/features/tasks/useTasks.ts` (23 handlera: CRUD + Firestore sync +
  bulk + timeri + podzadaci + šabloni) + `TasksView.tsx` (sub-tabovi, filteri, group-by, bulk
  toolbar, shortcuts, lazy Kanban/Calendar/Matrix/Groups/Stats/Templates). App.tsx **2536 → 1578**
  (−958). Provera: `tsc` ✅ · test ✅ 104/104 · build ✅ (9.25s).
- **Korak 4 — fitness ✅:** `src/features/fitness/useFitness.ts` (save/delete treninga + Firestore
  sync, onboarding, select exercise) + `FitnessView.tsx` (Dashboard · Trainer · Nutrition; lazy
  FitnessDashboard/TrainerDashboard/MealPlanView). App.tsx **1578 → 1461**. Provera: `tsc` ✅ ·
  test ✅ 104/104 · build ✅ (9.51s).
- **Korak 5 — nutrition ✅:** `src/features/nutrition/useNutrition.ts` (mealEntries + target,
  localStorage persist, add/delete) + `NutritionView.tsx` (legacy `#/meal` ruta; FitnessView
  Nutrition tab deli hook). App.tsx **1461 → 1436** (MEAL view sad sa pravim handlerima). Provera:
  `tsc` ✅ · test ✅ 104/104 · build ✅ (9.35s).
- **Korak 6 — shortcuts + reminder engine ✅:** `src/features/tasks/useTaskShortcuts.ts` (keyboard
  listener; deps popravljene da prate currentView/bulkMode) + `src/features/notifications/useReminderEngine.ts`
  (25s checker). App.tsx **1436 → 1381**. Provera: `tsc` ✅ · test ✅ 104/104 · build ✅ (9.67s).
- **Korak 7 — sync sloj ✅:** `src/features/sync/useFirestoreSync.ts` (real-time subscriptions
  tasks/fitness/groups + pending overlay, non-critical fetch, group tasks, migracije, polling,
  localStorage cache efekti). App.tsx **1381 → 1146** (−235). Provera: `tsc` ✅ · test ✅ 104/104 ·
  build ✅ (9.37s).
- **Korak 8 — auth sloj ✅:** `src/features/auth/useAuthSession.ts` (currentUser/authLoading/authReady
  + Firebase listener sa local session retencijom, Google redirect, syncUserProfile); poller i House
  efekti premešteni posle hooka. App.tsx **1146 → 1107**. Provera: `tsc` ✅ · test ✅ 104/104 · build ✅ (9.23s).
- **Korak 9 — task filteri/memo-i ✅:** `src/features/tasks/useTaskFilters.ts` (filteri, pretraga, sort,
  bulk/shortcuts state + merged/home/filtered/grouped memo-i + brojači). App.tsx **1107 → 997** (−110).
  Provera: `tsc` ✅ · test ✅ 104/104 · build ✅ (9.32s).
- **Korak 10 — modali ✅:** `src/features/modals/AppModals.tsx` (task form, notification center, docs,
  auth + guest upload, exercise log, onboarding, AI breakdown). App.tsx **997 → 909** (−88).
  Provera: `tsc` ✅ · test ✅ 104/104 · build ✅ (9.89s).
- **Korak 11 — workspace view sloj ✅:** `src/features/workspace/AppWorkspace.tsx` (svi view blokovi u main +
  overlay ekrani; hook objekti grupisani). App.tsx **909 → 606** (−303). Provera: `tsc` ✅ · test ✅ 104/104 ·
  build ✅ (9.37s).
- **Korak 12 — auth ekrani ✅:** `src/features/auth/AuthScreens.tsx` (`AuthLoadingScreen` + `LoginGate`);
  notifications destructure sveden na 7 polja. App.tsx **606 → 568** (−38). Provera: `tsc` ✅ · test ✅ 104/104 ·
  build ✅ (9.85s).
- **Korak 13 — AppShell ✅:** `src/features/workspace/AppShell.tsx` (root wrapper, OfflineIndicator, Navbar,
  guest banner, recurring banner, main+AppWorkspace, AppModals, toast, MobileNav). App.tsx **568 → 421**
  (−147); uklonjeni mrtvi importi (`viewToRoute`, Lucide/motion, AppModals...) i `showExercisePicker` state.
  Provera: `tsc` ✅ · test ✅ 104/104 · build ✅ (5.65s).
- **Korak 14 — fitness nav hook + finale Faze 4 ✅:** `src/features/fitness/useFitnessScreenNav.ts`
  (`FitnessScreenNav` objekat → `fitnessNav` prop, spread u AppShell/AppWorkspace). App.tsx **421 → 395**
  (−26) — **Faza 4 kompletna: 2834 → 395 linija**. Provera: `tsc` ✅ · test ✅ 104/104 · build ✅ (5.55s).
- **Sledeće — Faza 2:** dizajn tokeni (`src/styles/tokens.css`, `:focus-visible`, `prefers-reduced-motion`, 48px touch).

### ✅ Faza 2 (nast) — dizajn tokeni (23.12.2026)
- **`src/styles/tokens.css`** — jedan izvor istine: champagne paleta (50–900), surfaces dark/light (0–4),
  text (primary/secondary/tertiary + light), accent/dim/glow, radius (xs–full), spacing (4px skala),
  type scale (xs–3xl + leading/tracking), z-index slojevi, safe-area (`env()` tokeni), `--touch-min: 48px`,
  focus-ring tokeni i motion tokeni.
- **`index.css`**: `@import "./styles/tokens.css"`; `@theme` mapira `--color-champagne-*` i `--color-neon-*`
  na tokens (bez vizuelne promene — iste vrednosti); uklonjen dupli `:root` blok; `.safe-area-*` i
  `.mobile-nav-spacer` koriste safe-area tokene; touch min **44 → 48px** (`min-height: var(--touch-min)`);
  dodat globalni `:focus-visible` ring (champagne, 2px, offset 2px); `@media (prefers-reduced-motion: reduce)`
  gasi animacije/tranzicije; `.focus-brand` ostaje.
- **`main.tsx`**: `<MotionConfig reducedMotion="user">` — Motion animacije poštuju sistemsku postavku.
- **Testovi:** `tests/design-tokens.test.ts` (5) → ukupno **109 testova, 0 padova**.
- **Provera:** `tsc` ✅ · test ✅ 109/109 · build ✅ (6.08s); u `dist` CSS-u potvrđeni tokeni
  (`--champagne-400:#c6a667`, `--color-champagne-400:var(--champagne-400)`, `--touch-min:48px`, reduced-motion).

### ✅ Faza 3 (nast) — IndexedDB za fitnes/ishranu (25.12.2026)
- **`src/core/idb.ts`** — promise KV wrapper nad IndexedDB (`doit-db`/`kv`), fail-safe, in-memory fallback + `setKvBackend` test hook.
- **`src/core/localData.ts`** — fitnes/ishrana pod istim `doit*` ključevima; automatska migracija iz localStorage (upis u IDB → brisanje stare kopije); `clearLocalData`.
- **Integracija:** `useFirestoreSync` hidrira/čuva fitnes kroz IDB (`fitnessHydratedRef`), `useNutrition` hidrira iz IDB + sluša `backup:restored`/`data:cleared`; `useSettings` export/import preko async backup-a i Clear Data briše IDB. `utils/storage.ts` API nepromenjen.
- **`core/backup.ts`:** `exportBackupPayloadAsync` / `restoreBackupPayloadAsync` uključuju IDB (format `doit.backup` isti, legacy fallback); `data:cleared` event.
- **Testovi:** `tests/localData.test.ts` (+9) → **126/126**; `tsc` ✅ · build ✅ (5.79s).

### ✅ HUD testovi (25.12.2026)
- `dateHelpers` `isOverdue`/`isDueToday`/`isDueThisWeek` dobili opcioni `now`; `summarizeTaskPulse` deterministički (kalendarski overdue, `doneToday` → `completedAt` pa `dueDate` fallback) → `tests/hud.test.ts` zelen u izolovanom i full run-u.

### ⏳ Sledeće
- Opciono iz Faze 2: migrirati preostale hardkodovane hex/px vrednosti u komponentama na tokene; self-host Google Fonts.
- Opciono: back stack za fitness pod-screene (WorkoutDetail / TrainerProfile / WorkoutMode).
- Baseline commit celog diff-a (na pregled/odobrenje).

## Napomene
- LifeOS referenca (klonirana samo za pregled): `%TEMP%\opencode\LifeOS-ref` (nije deo projekta).
- Ne diramo Firebase Auth/Firestore, Kuću, Gemini integraciju — samo ih slažemo u novu strukturu.
- Svaka faza: zelen `npm run lint` + `npm test` + `npm run build` pre prelaska dalje.
