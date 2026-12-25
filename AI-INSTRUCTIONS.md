# AI-INSTRUCTIONS.md — DoIT (React/Vite/Capacitor task+fitness app)

Ovaj fajl je uputstvo za AI asistenta koji nastavlja rad na projektu. **Ne radi sam posao** — samo cita ovaj md i vrši zadatke opisanih u odeljku "OTVORENE STAVKE".

---

## 1. Kontekst

- **Projekt:** DoIT — LifeOS-inklusivna task + fitness mobilna aplikacija (React + Vite + Capacitor, Android).
- **Korisnik:** Stefan Puzderliski, 20 godina, Kragujevac, FIN Kragujevac 1. godina (faks je prioritet #1). Komunikacija: srpski, direktno, bez birokracije.
- **Hibridni model rada:** cloud free modeli su primarni; lokalni Ollama (`ollama/qwen3:8b`, `ollama/gemma4:e4b`) za lagane podzadatke (offline, nula cloud limita); Gemini (`google/gemini-3.5-flash`) za dugi kontekst/slike i kao rezervu pri rate limitu (429).
- **Dnevnik:** globalni (`C:\Users\spuzd\OneDrive\Documents\Default Project\asistent\dnevnik.md`) + lokalni u folderu zadatka (`DoIT - main\dnevnik.md`), noviji unesi na vrhu.
- **Dosije:** `C:\Users\spuzd\OneDrive\Documents\Default Project\asistent\dosije.md` — ažuriraj ako Stefan promeni ciljeve/preferencije.

---

## 2. Radna okolina i komande

Root projekta:
```
C:\Users\spuzd\OneDrive\Documents\Programming\DoIT - main
```

Obavezne komande (pokretanje iz roota):

```powershell
# TypeScript provera (mora biti čista)
npx tsc --noEmit

# Testovi (node --test + tsx). Full run:
node --import tsx --test "tests/**/*.test.ts"

# Samo hud.test.ts (izolovan run):
node --import tsx --test tests/hud.test.ts

# Build (mora proći)
npm run build

# Android APK (debug) putem gradlew.bat u android/ folderu
# APK izlaz: android\app\build\outputs\apk\debug\app-debug.apk
```

Git:
- Branch: `main`
- Origin: `github.com/Puzderliski01/doit-app.git`
- Poslednji commit: `58b2941`
- Repo je dirty (~50 modified + untracked `.github/`, `.idea/`, `dnevnik.md`, `docs/LIFEOS-PLAN.md`, `src/components/AppStatusBar.tsx`, `src/core/`, `src/features/`, `src/styles/`, `tests/`)

---

## 3. Šta je već urađeno (kontekst, ne raditi ponovo)

- Status bar v1 ✅ (`MainActivity.java` immersive, `AppStatusBar.tsx` vreme/baterija, Battery API, tokeni, APK na A71)
- `src/core/hud.ts` ✅ — `TaskPulse`/`summarizeTaskPulse`, `FocusSnapshot`/`summarizeFocus`, HUD store (shallow `Object.is` diff)
- App.tsx ✅ — HUD/statusbar importi, `taskSubView` + `'house'`, statusbar event listeneri + HUD publish efekti, Kuća legacy mapping effect (`currentView==='house'` → tasks+house), popstate mapping house
- AppWorkspace.tsx ✅ — HouseView lazy import obrisan; house legacy blok renderuje `<TasksView ... subView="house">`; `TaskSubView` + `'house'`
- AppShell.tsx ✅ + TasksView.tsx ✅ — `TaskSubView` + `'house'`; TasksView tab-group ima house tab (`{ id: 'house', label: 'Kuća', icon: <Home/> }`), `HouseView` lazy import i render blok `subView === 'house'`
- Navbar.tsx ✅ + MobileNav.tsx ✅ — house tab uklonjen (Mojibake "KuÄ‡a" rešeno), `House` import očišćen
- AppStatusBar v2 ✅ — `useSyncExternalStore(subscribeHud, getHud)`, 1Hz polling za focus tick, eventBus listeneri (`study:session-completed`, `study:focus-completed`), prikaz due/overdue + unread (9+) + offline + fokus countdown/baterija
- `tests/hud.test.ts` ✅ napisano (8 testa) — 6 prolaze, **2 padaju u full run-u** (linije 53 i 63); u izolovanom runu svi prolaze
- `tsc --noEmit` čisto; `npm test` 124/126 pass, 2 fail; `npm run build` prolazi
- `router.ts` ima `'house'` u `VIEW_ROUTES`
- Kuća tab skinut iz Navbar-a i MobileNav-a

---

## 4. OTVORENE STAVKE (prioritetno)

### 4.1. ~~Razrešiti 2 padajuća testa u `tests/hud.test.ts`~~ ✅ (25.12.2026)
- Uzrok: `summarizeTaskPulse` je zvao `isDueToday`/`isOverdue` bez `now`, a helperi su interno koristili `new Date()`.
- Fix: `dateHelpers` (`isOverdue`/`isDueToday`/`isDueThisWeek`) dobili opcioni `now: Date = new Date()`; `summarizeTaskPulse` im prosleđuje `now`; overdue je kalendarski (rok danas nije overdue), `doneToday` gleda `completedAt` kad postoji uz `dueDate` fallback.
- Rezultat: `tests/hud.test.ts` 7/7; full run **126/126**.

### 4.2. Nastavak plana (docs/LIFEOS-PLAN.md) — ✅ urađeno (25.12.2026)

**Gde:** `C:\Users\spuzd\OneDrive\Documents\Programming\DoIT - main\docs\LIFEOS-PLAN.md`

Stavke:
1. **IndexedDB za fitnes/ishranu** ✅ — `src/core/idb.ts` + `src/core/localData.ts`; fitness/meals/target u IDB pod istim `doit*` ključevima, legacy migracija iz localStorage; `useFirestoreSync`/`useNutrition` hidriraju iz IDB-a; `storage.ts` API nepromenjen (deprecated fitness metode).
2. **Backup round-trip u UI** ✅ — `exportBackupPayloadAsync`/`restoreBackupPayloadAsync` uključuju IDB; Settings export/import ih koristi; Clear Data briše i IDB (`data:cleared` event).
3. **Opcionalno: fitness back stack** — još nije (nije obavezno).

### 4.3. Baseline commit

Kada su sva gore navedena urađena i zelena (`tsc`, `test`, `build`):
- Proveri `git status` i `git diff`
- Napravi commit svih relevantnih promena
- **Ne gradi commit bez potvrde od Stefana ako je neka promena nepovratna** (brisanje foldera, slanje mejla, plaćanje) — ovde je to samo commit koda, može se, ali dobro pregledaj diff pre commit-a.

### 4.4. Dnevnici (na kraju celine)

Upiši u oba dnevnika (noviji unesi na vrhu):
- Globalni: `C:\Users\spuzd\OneDrive\Documents\Default Project\asistent\dnevnik.md`
- Lokalni: `C:\Users\spuzd\OneDrive\Documents\Programming\DoIT - main\dnevnik.md`

Sadržaj unosa: šta je urađeno, šta je otkriveno, komande koje su prosle/neuspele, sledeći korak.

---

## 5. Relevantni fajlovi (putanje apne)

```
src/core/hud.ts
tests/hud.test.ts
src/utils/dateHelpers.ts          # isDueToday / isOverdue (koriste new Date() unutra)
src/components/AppStatusBar.tsx   # v2 status bar, HUD store, fokus countdown
src/App.tsx                        # HUD publish, statusbar listeneri, Kuća legacy mapping
src/features/tasks/TasksView.tsx   # TaskSubView + 'house', tab-group + render blok
src/features/workspace/AppWorkspace.tsx # house legacy blok, TaskSubView + 'house'
src/components/Navbar.tsx
src/components/MobileNav.tsx       # house tab uklonjen
src/house/HouseView.tsx
src/core/router.ts                 # VIEW_ROUTES (12 ruta inkl. 'house'), routeToView, navigateView
src/core/eventBus.ts               # DoitEventMap
src/features/study/service.ts      # createStudyStore(), phaseRemainingSeconds, formatClock, toLocalDateKey
src/features/study/types.ts        # StudyState / PomodoroState
docs/LIFEOS-PLAN.md                # plan za nastavak
```

---

## 6. Pravila rada (obavezno)

- **Prvi put u sesiji:** pročitaj `dosije.md` i `dnevnik.md` (globalni + lokalni) pre početka radnog toka.
- **Svaka znatna promena:** pokreni `npx tsc --noEmit` + `node --import tsx --test "tests/**/*.test.ts"` + `npm run build`. Sve moraju proći pre sljedećeg koraka.
- **Testovi:** `node --import tsx --test` (nije vitest).
- **Nemaj dirati:** Firebase Auth/Firestore, Kuća modul (osim slaganja u novu strukturu), Gemini (osim kao backup).
- **.env fajlovi:** čitanje traje odobrenje (tajni podaci).
- **Pažljivo brisanje/prepisivanje:** pitaj pre nepovratnih radnji (brisanje celih foldera, slanje mejla, plaćanja).
- **Predlaži sledeći korak sam** — ne čekaj uvek instrukcije.
- **Rate limit 429:** ne ponavljaj isti poziv u krug; promjeni izvor (cloud free → Gemini → Ollama) ili pošalji podzadatak subagentu (`hybrido-gemini` / `hybrido-local`).
- **Nikad ne troši cloud kredite za posao koji lokalni model može** (sažeci, transformacije, pretraga po fajlovima).
- **Jazik:** fajlovi, kod, dnevnik, dosije ostaju na **srpskom**. Stefan govori engleski od 22.12.2026, ali dokumentacija je na srpskom.

---

## 7. Važne napomene iz prethodnog rada

- Fokus snapshot iz `studyStore` sa **1Hz pollingom** u `AppStatusBar` (jer `start/pause/skipPomodoro` ne emituju evente; samo `finishPomodoroPhase`/`stopTimer` emituju `study:focus-completed`).
- Live countdown iz `phaseStartedAt` preko `phaseRemainingSeconds`.
- `createStudyStore()` nema argumenata; `studyStore.load(uid)` čita per-user localStorage (`STORAGE_KEYS.STUDY`); `StudyState` ima `pomodoroState` + `activeTimer` (nema `focus` polja).
- Navigacija: `navigateView(view)` piše hash bez `popstate` → status bar akcija ide preko window CustomEvent-ova (`doit:statusbar-navigate`, `doit:statusbar-action`) koje App sluša.
- Kuća legacy mapping: ako `currentView === 'house'` (hash ili localStorage) → App effect radi `setTaskSubView('house')` + `setCurrentView('tasks')`; popstate listener isto mapira `house` → tasks+house subview.
- A71 (SM-S901E): cutout centriran na vrhu (`Rect(0, 91 - 0, 0)` ~34.7 CSS px), `--statusbar-height: 36px`; centar statusne trake rezervisan za notch.

---

## 8. Predloženi redosled kada nastaviš

1. Pročitaj ovaj md + `dosije.md` + `dnevnik.md`.
2. Razreši 2 padajuća testa u `tests/hud.test.ts` (4.1).
3. Potvrda: `tsc --noEmit`, full `npm test`, `npm run build` — svi zeleni.
4. Nastavak plana: IndexedDB za fitnes/ishranu + backup round-trip u UI (+ opcionalno fitness back stack).
5. Baseline commit (samo ako je diff pregledan i odobren).
6. Upisi u oba dnevnika.

---

Kraj instrukcija.