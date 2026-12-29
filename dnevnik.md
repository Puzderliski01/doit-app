# DoIT — dnevnik

## 29.12.2026 — Desktop navigacija + Quiet Luxury theme sweep ✅
- **Pristup:** desktop i telefon se sada razlikuju po uređaju (Capacitor platforma + phone UA), ne po širini prozora — usko desktop prozorče drži gornji Navbar sa Settings gear-om i nikad ne prikazuje donju navigaciju; telefon dobija `MobileNav`. Usput očišćena cela tema: svi preostali narandžasti/amber akcenti prevedeni u champagne paletu i primarni gradijenti/glow-ovi spljošteni.
- **Layout mode:** `src/features/platform/layout.ts` — `LayoutMode = 'phone' | 'desktop'`, `PHONE_UA_PATTERN = /Android.+Mobile|iPhone|iPod|Windows Phone|IEMobile|Opera Mini|BlackBerry/i`, `resolveLayoutMode({ isNative, nativePlatform, userAgent })` (native android/ios → phone; nepoznat native → desktop; web phone UA → phone; sve ostalo, uključujući tablete i iPad desktop UA → desktop). `src/features/platform/useLayoutMode.ts` — `Capacitor.isNativePlatform()`/`getPlatform()` + `navigator.userAgent`, memoizovano. `tests/layout.test.ts` — pure logika + source regression čuvari (AppShell uslovno renderuje Navbar/MobileNav i phone-only spacer, Navbar ima Settings gear, Navbar/MobileNav bez `hidden`/`sm:hidden`).
- **AppShell:** `AppShell.tsx` — `const isPhoneLayout = layoutMode === 'phone'`; `<Navbar>` samo `!isPhoneLayout`, `<MobileNav>` samo `isPhoneLayout`, `mobile-nav-spacer` klasa na `<main>` samo na telefonu.
- **Navbar:** `Navbar.tsx` — uklonjeno `hidden sm:block` sa headera (desktop header se lomi na uskim širinama: brand/status gore, nav dole), dodat Settings gear dugme (`Settings` ikona, `aria-label="Settings"`, `title="Settings"`, `aria-current="page"`, champagne aktivno stanje, `onViewChange('settings')`), tab dugmad `shrink-0 whitespace-nowrap`, nav `order-last w-full md:order-none md:w-auto max-w-full overflow-x-auto scrollbar-none`; Flame akcenat `#c6a667`.
- **MobileNav:** `MobileNav.tsx` — uklonjeni svi `sm:hidden` (telefon-only sada odlučuje `useLayoutMode`).
- **Theme sweep:** `src/index.css` (`.priority-high` `#c6a667`, light `#7a6233`, `.priority-dot-high` `#c6a667`); `src/utils/fitness.ts` (Apex `#96793f`, glutes `#c6a667`); `StudyView.tsx`; `useTaskFilters.ts`; `TasksView.tsx`; `study/types.ts`; `taskHelpers.ts` (in_progress `#c6a667`, tag paleta); `storage.ts` (default work kategorija `#c6a667`, legacy mapa vrednosti `#c6a667`); `notificationEngine.ts` (flat header, flat CTA `#c6a667`/`#14120e`, badge `#2a2418`/`#e8d7ae`/`#c6a667`); `firebase.ts`; `FullCalendar`, `QuickAddBar`, `TaskFormModal`, `TaskCard`, `WeeklyPlanCard`, `MealPlanView`, `TimeTracker` (legacy orange hex → champagne / `#7a6233` / `#7f9c78`); `DeadlinePredictor`, `DailyBriefing`, `KanbanBoard`, `TaskStats`, `HomeScreen`, `OfflineIndicator`, `MobileDeviceFrame`, `NativeReminderSettings`, `HouseView`, `HouseCoachCard`, `GroupTasksView`, `GroupsManager` (klase/hex → champagne, flat zlatna dugmad `bg-[#c6a667] hover:bg-[#d0b078] text-[#14120e]`, svetli tekst `#7a6233`); `RadialProgressRing.tsx` (gradient stopovi `#c6a667`/`#d0b078` i `#96793f`/`#c6a667`, bez glow-a); `ExerciseInProgress`, `FitnessDashboard`, `WorkoutMode` (champagne gradient overlayi → low-alpha solid), `AnalyticsDashboard` banner spljošten; preostali fajlovi (`AuthModal`, `LoginPage`, `CalendarTimeline`, `DeploymentDocsModal`, `NotificationCenterModal`, `NotificationToastContainer`, `QuickCaptureBar`, `Settings`, `SyncStatus`) — Tailwind orange/amber klase prevedene u champagne.
- **Testovi:** `tests/design-tokens.test.ts` — dodati guardovi: rekurzivni sken `src` zabranjuje orange/amber Tailwind klase i legacy orange hexove (osim ključeva u `storage.ts` migration mapi), proverava priority CSS i zabranjuje `bg-gradient-to-* from-[#c6a667] ... to-[` na primarnim akcentima. Ukupno **396/396**.
- **Provera:** `tsc --noEmit` ✅ · testovi **396/396** ✅ (110 suite) · `npm run build` ✅ (14.29s, samo postojeći chunk-size warning) · `npx cap sync android` ✅ (`dist` copy, 1 plugin `@capacitor/local-notifications@8.3.2`) · `gradlew.bat assembleDebug` ✅ (`BUILD SUCCESSFUL in 16s`, APK 9,458,853 B = 9.0 MB) · browser smoke ✅ (desktop guest `http://localhost:3000/#/home`: header prisutan, Settings gear prisutan, donja navigacija 0 elemenata, `main` bez `mobile-nav-spacer`; klik na gear → `#/settings`, Settings view sa sekcijama appearance/content, gear aktivan champagne; screenshot potvrđuje desktop Navbar bez MobileNav).
- **Napomene:** APK install čeka `adb` uređaj; Android native widget/shortcut/notification runtime i dalje traže uređaj; iOS Xcode build/signing i Firebase Google popup u WKWebView čekaju macOS (`docs/IOS-BUILD.md`); Gemini `gemini-1.5-flash` i dalje vraća 404 (fallback radi); beta krug i store billing su spoljne odluke.

## 28.12.2026 — Faza 5: Rast i platforma (web/landing, freemium beta, privatna analytics) ✅ (beta krug ručno)
- **Pristup:** kod-buildable deo Faze 5 odrađen u celini — landing kao laka web varijanta, freemium entitlements sa beta prekidačem i lokalna privatna analytics. Preostaje samo spoljni beta krug (10–20 porodica/cimera) i prava naplata van koda.
- **5 / 1 — Web kao laka varijanta:** `src/features/platform/landing.ts` (`LANDING_HASH = '#/landing'`, `WEB_APP_HASH = '#/home'`, `APP_DOWNLOAD_URL = https://github.com/Puzderliski01/doit-app/releases/latest`, `LANDING_FEATURES`, `LANDING_TEXT`, `isLandingHash`, `isDownloadUrl`, `landingActions`); `src/components/LandingPage.tsx` (hero, 4 kartice, „Preuzmi app\" → spoljni link, „Otvori na webu\" → `#/home`); `App.tsx` landing pre auth gate-a (`showLanding`, hash sync, ne prepisuje rutu dok je landing otvoren); `LoginPage.tsx` link „Šta je DoIT?\" + „Preuzmi app\". Testovi: `tests/platform.test.ts` (+3).
- **5 / 2 — Beta krug:** ručni korak (regrutacija 10–20 porodica/cimera + feedback); app je spremna, u ROADMAP-u ostaje oznaka da čeka spoljni korak.
- **5 / 3 — Freemium (beta):** `src/features/billing/plan.ts` (`PlanTier`, `PlanFeature`, `PLAN_STORAGE_KEY = 'doit_plan_v1'`, `FREE_LIMITS = { houses: 1, groups: 1 }`, `PRO_LIMITS = { houses: 10, groups: 10 }`, `PLAN_FEATURES`, `normalizePlanTier` fail-closed, `planLimits`, `hasFeature`, `canUseAI`, `canCreateHouse`, `canCreateGroup`, `planLimitMessage`, `planTierLabel`, `togglePlanTier`, `AI_PRO_NOTICE`); `src/features/billing/usePlan.ts` (`useSyncExternalStore`, cross-tab sync); `src/components/PlanCard.tsx` u Settings sekciji „Plan i privatnost\"; AI gejt u `utils/ai.ts` (`callGemini`), `WeeklyPlanCard`/`WeeklyInsightsCard`/`TrainerDashboard` (Free → lokalni rezultat + napomena), `GroupsManager` limiti za kuće/grupe. Testovi: `tests/platform.test.ts` (+4).
- **5 / 4 — Analytics:** `src/features/analytics/analytics.ts` (`AnalyticsState`, `createEmptyAnalytics`, `normalizeAnalytics`, `recordScreen`, `recordAction`, `setAnalyticsEnabled`, `summarizeAnalytics`, `ANALYTICS_MAX_DAYS = 60`, `ANALYTICS_MAX_KEYS = 24`, srpske labele); `src/features/analytics/useAnalytics.ts` (`doit_analytics_v1`, `doit_analytics_opt_out`, `trackScreen`, `trackAction`, `useAnalytics`, `resetAnalytics`); `src/components/AnalyticsCard.tsx` (prekidač, sažetak, top ekrani/akcije, brisanje); `App.tsx` beleжи ekrane + `house_shift_done`/`shopping_item_added`, kartice `ai_used`, landing klikove. Testovi: `tests/analytics.test.ts` (+6).
- **Provera:** `tsc --noEmit` ✅ · testovi **388/388** ✅ (+13) · `npm run build` ✅ (11.06s) · `npx cap sync android`/`ios` ✅ (1 plugin) · `gradlew.bat assembleDebug` ✅ (5s, APK 9,458,853 B) · browser smoke ✅ (landing `#/landing` → 4 kartice i oba dugmeta; „Otvori na webu\" → `#/home` guest; Free plan: „Predloži plan\" → lokalni plan + „AI je deo Pro plana\"; Settings → „Plan i privatnost\" → PlanCard Free + AnalyticsCard 14 događaja; „Uključi Pro (beta)\" → `pro`, AI ide na Gemini pa 404 fallback; opt-out → „Analitika je isključena\", brojači zamrznuti).
- **Napomene:** naplata nije povezana (beta lokalni prekidač); Gemini ključ u `.env` i dalje vraća 404 na `gemini-1.5-flash`. APK install čeka `adb` uređaj. Sledeće: beta krug i odluka o naplati; paralelno kvalitet (CI, Sentry, testovi za kuću/date).

## 28.12.2026 — Faza 4: AI koji zaista pomaže (1–5) ✅
- **Pristup:** svih 5 stavki Faze 4 — čista logika (deterministički lokalni odgovori bez ključa) + Gemini kao nadgradnja koja nikad nije uslov; svaki predlog se može primeniti u app-u. AI poziv ima fallback na lokalni rezultat, a testovi pokrivaju logiku i prompt/parser.
- **4 / 1 — Nedeljni plan:** `src/features/ai/weeklyPlan.ts` (čista logika) — `WEEK_PLAN_DAYS = 7`, `WEEK_PLAN_DAY_CAPACITY = 180`, `HOUSE_SHIFT_MINUTES = 15`; `planHorizon`, `dayLabel`/`dueDayKey`, `analyzeTaskHistory` (poslednjih 28 dana → `preferredWeekdays`, `avgEstimateMinutes`), `myHouseItemsForDay` (samo moje smene kroz `occursOn`/`assigneeOn`/`periodKey`, preskače `done`/`skipped`), `buildLocalWeeklyPlan` (prekoračeni danas; rok u horizontu najkasnije na dan roka + bonus za slobodne/preferirane dane; daleki ravnomerno; srpski `summary`), `buildWeeklyPlanPrompt`/`parseWeeklyPlanProposal` (odbacuje nepoznate id-jeve, datume van horizonta, raspored posle roka; `null` bez validne stavke), `buildWeeklyPlanDueUpdates` (čuva vreme roka, default 18:00, samo promene). AI: `aiGenerateWeeklyPlan` u `src/utils/ai.ts`. UI: `WeeklyPlanCard.tsx` na Home-u („Predloži plan" → 7 dana, danas istaknut, kućne smene 🏠, „Slobodan dan"; „Primeni plan (N)" + „Plan je usklađen"). Wiring: `handleApplyWeeklyPlan` u `useTasks.ts` (`dueDate`, reset `reminderSent`, `offlineQueue.saveTask`) → `AppWorkspace` → `HomeScreen`. Testovi: `tests/weekly-plan.test.ts` (+9).
- **4 / 2 — Pametni prioriteti:** `src/features/ai/smartPriorities.ts` — `computeCategoryHabits` (≥3 zadatka i ≥70% → bonus), `suggestTaskQuadrant` (hitnost/važnost iz rokova, prioriteta, `isImportant`/`isUrgent`, podzadataka, ponavljanja, kategorije; prekoračenje diže važnost na min 50; pragovi 58/45), `quadrantOf`, `QUADRANT_LABELS`, `buildSmartPrioritySuggestions` (pending lični, bez kućnih, samo promene, sortirano po kvadrantu/skoru, srpski `reason`), `applySmartPrioritySuggestion`. UI: `EisenhowerMatrix.tsx` — „Pametni prioriteti" → pregled (do 8) + „Primeni sve (N)" kroz `onMoveQuadrant`; prazno stanje „Matrica je već usklađena sa rokovima i navikama." Testovi: `tests/smart-priorities.test.ts` (+10).
- **4 / 3 — Kuća coach:** `src/house/coach.ts` — `srPlural`, `memberWeeklyStats(state, now)` (pon–ned, dedupe `${task.id}@${key}`, `assigneeOn` poštuje pasus; assigned/done/missed/open/doneToday/completionRate), `buildCoachReminder` („Podsetnik za kuću · ime", „N otvorenih smena ove nedelje (M propuštenih)."), `buildCoachInsights` (`member_behind` sa podsetnikom, `shopping` sa stavkama i ko je na redu/u marketu, `all_done`, `on_track`, `empty`). UI: `HouseCoachCard.tsx` u `HouseView` Danas tabu iznad „Moji zadaci"; „Pošalji podsetnik" → „Podsetnik poslat"; `onNotify` provučen kroz `TasksView` → `HouseView` → `DanasTab`; `AppWorkspace` oba `<TasksView>` prosleđuju `triggerAppNotification({ type: 'house', actionType: 'open_house', ... })`. Testovi: `tests/house-coach.test.ts` (+7).
- **4 / 4 — Adaptivni fitnes plan:** `src/features/ai/adaptiveFitness.ts` — `goalFromProfileGoals`, `suggestWeightProgression` (+2.5 kg / +5 lbs kad su sve serije završene, inače zadrži težinu), `buildAdaptiveFitnessPlan` (`generateWeeklyPlan` + `detectWeakPoints`/`getRecoveryStatus`; 3 dana za početnika / 4 od 12 treninga; `push_pull_legs`; high weak point +1 serija (cap 6) + „Weak point priority (+1 set)"; deload kad `totalWorkouts > 10` i volumen skoči >30% → −1 serija (min 2) + „Deload week — lighter volume"; težine iz progresije + „Progression: X unit"; recompute `targetMuscles`/`estimatedMinutes`; `Adaptivni plan · cilj`; srpski summary/razlozi), `buildAdaptiveFitnessPrompt`/`parseAdaptiveFitnessNarrative` (markdown strip, cap 400). AI: `aiExplainAdaptiveFitness`. UI: `TrainerDashboard.tsx` — „Adaptivni fitnes plan" kartica u Overview („Napravi adaptivni plan" → plan, summary/razlozi/deload, AI komentar, prelazak na Plan tab; Reset/Generate čiste adaptivno stanje; prikaz težine u listi vežbi). Testovi: `tests/adaptive-fitness.test.ts` (+7).
- **4 / 5 — Chatty uvidi:** `src/features/ai/weeklyInsights.ts` — `WEEKLY_INSIGHTS_DAYS = 7`, `WEEKLY_INSIGHTS_MAX_ANSWER = 500`; `computeWeeklyInsights` (prozor poslednjih 7 dana sa danas; lični zadaci: completed/prevCompleted/delta/created/pending/overdue/byDay/bestDay/completionRate; kuća: moje smene assigned/done/missed/open/completionRate; fitnes: workouts/activeDays/volume/volumeUnit/durationMinutes; `headline`); `WEEKLY_QUESTION_CHIPS`; `answerWeeklyQuestion(question, insights)` — srpski odgovarač sa normalizacijom dijakritika, intenti `summary`/`tasks`/`overdue`/`house`/`fitness`/`best_day`/`comparison`/`rate`, uvek brojke i srpski plurali; `buildWeeklyInsightsPrompt`/`parseWeeklyInsightsAnswer` (markdown strip, cap 500). AI: `aiAnswerWeeklyInsights`. UI: `WeeklyInsightsCard.tsx` na Home-u ispod Nedeljnog plana — mini brojke Zadaci/Kuća/Trening, chips, chat (korisnik/odgovor sa oznakom „AI" ili „lokalno"), input „Pitaj: Kako mi je prošla nedelja?"; AI greška → lokalni odgovor + napomena. Testovi: `tests/weekly-insights.test.ts` (+10).
- **Provera:** `tsc --noEmit` ✅ · testovi **375/375** ✅ (+43) · `npm run build` ✅ (8.16s, samo postojeći chunk-size warning) · `npx cap sync android`/`ios` ✅ (1 plugin) · `gradlew.bat assembleDebug` ✅ (19s, APK 9,458,853 B = 9.0 MB) · browser smoke ✅ (guest: Home → Nedeljni plan „Predloži plan" daje 7 dana + kućne smene kroz lokalni fallback; Nedeljni uvidi 2026-12-22 – 2026-12-28, chip „Kako mi je prošla nedelja?" → odgovor sa brojkama + LOKALNO; Tasks → Kuća → Danas → Kuća coach „Na listi za kupovinu: 4 stavke… Kuća je na dobrom putu — Završeno 0 od 10 smena"; Priority Matrix → „Pametni prioriteti" → „Matrica je već usklađena sa rokovima i navikama.").
- **Napomene:** `VITE_GEMINI_API_KEY` iz lokalnog `.env`-a trenutno vraća 404 za `gemini-1.5-flash`, pa su u smoke-u oba AI poziva pala na lokalni fallback (što je i testirano ponašanje); pravi Gemini odgovor treba proveriti sa ispravnim ključem/modelom. `getRecoveryStatus` u `trainer.ts` koristi `new Date()` interno (ne prima `entryDate`) — testovi izbegavaju sat-zavisne tvrdnje. APK install čeka `adb` uređaj.
- **Sledeće:** Faza 5 — Rast i platforma (web laka varijanta + landing, beta krug, freemium, privatna analytics).

## 28.12.2026 — Faza 3 / 5: iOS build (Capacitor scaffold + sync) ✅
- **Pristup:** Capacitor 8 iOS shell nad istim web buildom. `@capacitor/ios@^8.7.2` dodat i usklađeni `core`/`android`/`cli` na 8.7.2 (ranije 8.5.1 — `cap sync` je upozoravao na mismatch). `npx cap add ios` je prošao i na Windows-u i generisao `ios/` (Capacitor 8 koristi Swift Package Manager — `ios/App/CapApp-SPM/Package.swift`, nema CocoaPods koraka); `ios/` skinut sa root `.gitignore`-e i commituje se kao `android/` (generisano `public/`, `capacitor.config.json`, `config.xml`, `Pods`, `build` u `ios/.gitignore`).
- **Config/skripte:** `capacitor.config.ts` — `ios: { contentInset: 'never', backgroundColor: '#0B0A09', zoomEnabled: false }`; `package.json` — `ios:add` (`npx cap add ios`), `ios:sync` (`npm run build && npx cap sync ios`), `ios:open` (`npx cap open ios`).
- **Safe-area:** `src/main.tsx` — na `Capacitor.isNativePlatform()` + platforma `ios` dodaje `html.native-safe-area` (Android i dalje `native-status-bar`); `src/index.css` — `html.native-safe-area { --statusbar-total: env(safe-area-inset-top, 0px); padding-top: env(safe-area-inset-top, 0px); }`, `.min-h-screen` računa `calc(100vh - var(--statusbar-total))`, `.fixed.inset-0` pomeren za `--statusbar-total` (odvojena pravila da postojeći `design-tokens.test.ts` regex i dalje prolazi). Sistemski iOS status bar ostaje vidljiv; donja navigacija već ima `safe-area-bottom`.
- **Assets:** `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` — 1024×1024 iz `public/icon-512.png` (System.Drawing resize, bez alpha); `Splash.imageset/splash-2732x2732*.png` — tamna `#0B0A09` pozadina + logo 640px centrirano.
- **Bridge ponašanje:** native podsetnici (`@capacitor/local-notifications`) rade na iOS-u kroz isti `nativeNotifications.ts` (`isNativeRemindersSupported` već propušta `ios`; `channelId`/`iconColor` se ignorišu, `ensureNativeChannel` se preskače van Androida); widget (`nativeWidget.ts`) i shortcuts (`nativeShortcuts.ts`) su no-op van Androida (`getPlatform() === 'android'`). Offline queue radi kroz WKWebView `localStorage` (`doit_offline_queue_v1_<uid>`).
- **Docs:** `docs/IOS-BUILD.md` — macOS zahtevi (Xcode 16+, bez CocoaPods), koraci (`npm run ios:sync` → `npm run ios:open` → Signing Team → Run / `xcodebuild`), matrica šta radi na iOS-u (uključujući Firebase Auth napomenu za WKWebView i Google popup, SW se ne registruje na custom scheme-u), ručni checklist za Simulator.
- **Provera (Windows):** `tsc --noEmit` ✅ · testovi **332/332** ✅ · `npm run build` ✅ (7.11s) · `npx cap sync ios` ✅ (1 plugin: `@capacitor/local-notifications@8.3.2`, `Package.swift` osvežen, `ios/App/App/public` popunjen) · `npx cap sync android` ✅ (bez version mismatch warninga) · `gradlew.bat assembleDebug` ✅ (`BUILD SUCCESSFUL`, APK 9,458,914 B = 9.0 MB zbog Capacitor 8.7.2).
- **Napomene:** Xcode build/potpis/Simulator nisu provereni — nema macOS-a; prvi build i Firebase Auth (Google popup u WKWebView) treba proći po checklisti u `docs/IOS-BUILD.md`. `public/` u iOS bundlu i `capacitor.config.json` se generišu na `cap sync`.
- **Sledeće:** Faza 4 — AI koji zaista pomaže (nedeljni plan, pametni prioriteti, Kuća coach, fitnes plan, chatty uvidi).

## 28.12.2026 — Faza 3 / 4: Offline-first queue ✅
- **Pristup:** svi Firestore upisi (zadaci, fitnes, profil) idu kroz perzistentni red po uid-u (`localStorage` ključ `doit_offline_queue_v1_<uid>`) sa koalescencijom po entitetu; red preživljava reload i logout; single-flight FIFO drain uz exponential backoff (3s → 60s) i retry na online prelaz, 15s interval, `visibilitychange`/`focus`, rehydrate na login; guest/lokalni korisnik nikad ne queue-uje. Pending refs ostaju za optimistični Firestore subscription overlay.
- **`src/features/sync/offlineQueue.ts`** (novo, čista logika) — `OFFLINE_QUEUE_VERSION = 1`, `OFFLINE_QUEUE_STORAGE_PREFIX = 'doit_offline_queue_v1'`, `OFFLINE_QUEUE_MAX_ENTRIES = 500`, `OFFLINE_RETRY_BASE_MS = 3000`, `OFFLINE_RETRY_MAX_MS = 60000`, `OFFLINE_ERROR_MAX_LENGTH = 180`; tipovi `OfflineOpKind` (`task_save | task_delete | fitness_save | fitness_delete | profile_save`), `OfflineQueueEntry` (`id` = `<family>:<entityId>`, `kind`, `entityId`, `payload?`, `queuedAt`, `updatedAt`, `attempts`, `nextAttemptAt`, `lastError?`); `offlineQueueStorageKey`, `isOfflineOpKind`, `isOfflineSaveKind`, `offlineOpFamily`, `offlineOpKey`, `createOfflineOp`, `enqueueOfflineOp` (save+save → najnoviji payload, save+delete → delete bez payload-a, delete+save → save, delete+delete → delete; čuva originalnu poziciju i `queuedAt`, resetuje retry; cap 500 → vraća `dropped` najstarije), `removeOfflineOp`, `offlineRetryDelayMs` (2^(attempts-1) × 3s, cap 60s), `truncateOfflineError`, `markOfflineOpFailed` (attempts+1, `nextAttemptAt = now + delay`, `lastError`), `resetOfflineBackoff`, `readyOfflineOps`, `serializeOfflineQueue` (`{ version, entries }`), `parseOfflineQueue` (tolerantno: envelope v1 ili legacy raw array; odbacuje nevalidne stavke; kanonizuje `id`, briše payload delete opovima, dedupe po `id` sa kasnijom vrednošću na prvoj poziciji, seče na poslednjih 500).
- **`src/features/sync/useOfflineQueue.ts`** (novo, hook) — `OfflineQueueController` (`saveTask`, `deleteTask`, `saveFitness`, `deleteFitness`, `saveProfile`, `flush`, `pendingCount`); enqueue odmah postavlja pending ref + persistuje i kickuje drain; single-flight drain (`drainPromiseRef`) FIFO: preskače stavke u backoff-u, staje na prvoj grešci + `markOfflineOpFailed`, na uspeh briše stavku + čisti pending + persistuje; identity check `current === op` da zamenjeni (superseded) op ne obriše noviji; max 500 iteracija; auto re-kick samo kad nije bilo failure-a; uid effect resetuje pending refs + rehydrate + drain (reset backoff); online effect reset backoff + drain; 15s interval + `visibilitychange`/`focus`; `data:cleared` briše red/storage/pending refs; guest/local no-op.
- **Wiring:** `src/firebase.ts` — `deleteUserFitnessEntryFromFirestore` i `saveUserProfileToFirestore` sada `throw err` posle `console.warn` (kao task/fitness save/delete); `useTasks.ts` — svi write putevi (15) kroz `offlineQueue.saveTask/deleteTask` uz `canSyncToFirestore`; `useFitness.ts` — kroz `offlineQueue.saveFitness/deleteFitness` (uklonjen misleading „Cloud Sync Failed" toast); `useFirestoreSync.ts` — subscriptions zadržavaju pending overlay, profil effect (bez guest/local) i migracije (tasks/fitness/profile, bez `isLocal`) kroz `offlineQueue`; `App.tsx` — `useOfflineQueue({ currentUser, isOnline, pendingWritesRef, pendingDeletesRef, pendingFitnessWritesRef, pendingFitnessDeletesRef, onFlushed })`, `onFlushed` → toast „☁️ Offline Queue Synced", prosleđuje `offlineQueue` hook-ovima i `pendingQueueCount` u `AppShell`; `useSettings.ts` — `handleClearData` briše `offlineQueueStorageKey(uid)`; `useAppNotifications.ts` — online toast „Back online. Queued changes will sync automatically."
- **UI:** `OfflineIndicator.tsx` — `pendingCount` prop; offline 0 → „Offline Mode • Changes will sync when reconnected", offline >0 → „Offline Mode • N queued change(s) • will sync when reconnected" (amber), online >0 → „Syncing N queued change(s)…" (sky, `Wifi` pulse), `role="status" aria-live="polite"`; `SyncStatus.tsx` — red „Queued Changes" (amber kad >0); `AppShell.tsx`/`AppWorkspace.tsx` — `pendingQueueCount` prop plumbing.
- **Testovi:** `tests/offline-queue.test.ts` (+33) → **332/332**; `tsc --noEmit` ✅ · `npm run build` ✅ (7.28s, samo postojeći chunk-size warning) · `npx cap sync android` ✅ · `gradlew.bat assembleDebug` ✅ (`BUILD SUCCESSFUL in 20s`, APK 9,036,481 B = 8.6 MB) · browser smoke ✅ (guest: „Continue as Guest" → workspace; `offline` event → status „Offline Mode • Changes will sync when reconnected"; `online` → status nestaje; Settings → Cloud Sync „Queued Changes 0"; Tasks view radi; jedina console greška postojeći `navigator.vibrate` warning).
- **Napomene:** guest mode ne queue-uje (no-op); pravi cloud flush i reconnect sa Firestore nalogom se proveravaju ručno (queue logika pokrivena unit testovima). APK install čeka `adb`.
- **Sledeće:** Faza 3 / 5 — iOS build (Capacitor).

## 28.12.2026 — Faza 3 / 3: Brze akcije (Android app shortcuts) ✅
- **Pristup:** Android static shortcuts na duži pritisak ikonice DoIT-a — „Novi zadatak" i „Lista za kupovinu" („skeniranje liste" = direktan skok na Kuća → Lista; nema nove kamere). Shortcut intent nosi extra `doitShortcutAction` (`new_task` / `open_list`) → custom Capacitor plugin `DoitShortcuts` → JS hook izvrši akciju. Isti obrazac kao widget: native upiše pending akciju, JS je drainuje (event signal bez payload-a da nema dvostruke primene).
- **`src/features/quickactions/quickActions.ts`** (novo, čista logika) — `QUICK_ACTION_IDS = ['new_task', 'open_list']`, `QuickActionId`, `QUICK_ACTION_LABELS` („Novi zadatak", „Lista za kupovinu"), `isQuickActionId`, `quickActionLabel`, `parseQuickAction(raw)` — prihvata string ili `{ action }`, trim, nepoznato / prazno / pogrešan tip → `null` (fail closed).
- **`src/house/tabRequest.ts`** (novo, čista logika) — `HouseTabId` (`'danas' | 'zadaci' | 'lista' | 'kuca'`), `HOUSE_TAB_IDS`, `isHouseTabId`, `requestHouseTab(tab)` (ako je `HouseView` montiran → odmah kroz listener; inače `pending`), `consumePendingHouseTab()` (vraća i briše pending), `onHouseTabRequest(listener)` → cleanup, `resetHouseTabRequests()` (test-only). Rešava lazy `HouseView` (React.lazy u `TasksView`) — zahtev stiže i pre mounta.
- **`src/utils/nativeShortcuts.ts`** (novo) — plugin `DoitShortcuts`: `SHORTCUTS_PLUGIN_NAME`, `isNativeShortcutsSupported()` (samo android + `Capacitor.isPluginAvailable`), `consumeNativeShortcutAction()` → `getPendingAction()` → `parseQuickAction`, `onNativeShortcutAction(handler)` (listener na `shortcutAction`, cleanup handle).
- **`src/features/quickactions/useNativeQuickActions.ts`** (novo, App hook) — refs za callback-ove; `applyAction` (`new_task` → `onNewTask`, `open_list` → `onOpenShoppingList`); drain na mount, `shortcutAction` signal, `visibilitychange` (visible), `focus`, `online`; cleanup. Na web-u no-op.
- **Wiring:** `App.tsx` — `useNativeQuickActions({ onNewTask: setEditingTask(null) + setIsTaskModalOpen(true), onOpenShoppingList: requestHouseTab('lista') + setTaskSubView('house') + setCurrentView('tasks') })` posle `useNativeWidget`; `HouseView.tsx` — `useState<HouseTab>(() => consumePendingHouseTab() ?? 'danas')` + `useEffect(() => onHouseTabRequest(setTab), [])`.
- **Native Android:** `res/xml/shortcuts.xml` — dve static shortcuts (`new_task` → „Novi zadatak" / „Novi zadatak — DoIT", `open_list` → „Lista" / „Lista za kupovinu"), intenti `doit.app.shortcut.ACTION_NEW_TASK` / `ACTION_OPEN_LIST` sa `targetPackage="doit.app"`, `targetClass="doit.app.MainActivity"`, `<extra android:name="doitShortcutAction" android:value="..."/>`; vektor ikone `drawable/ic_shortcut_new_task.xml` (plus) i `drawable/ic_shortcut_list.xml` (tri reda) 108dp `#c6a667`; `DoitShortcutsPlugin.java` (`@CapacitorPlugin(name = "DoitShortcuts")`: `getPendingAction()` → `{ action }` + briše pending iz `doit_shortcut_prefs`/`pending_action_v1`; statički `handleIntent(context, intent)` — čita i briše extra, validira `new_task`/`open_list`, upisuje pending, `notifyListeners("shortcutAction", { available: true })`; `instance` u `load()`/`handleOnDestroy()`); `MainActivity.java` — `registerPlugin(DoitShortcutsPlugin.class)` pre `super.onCreate`, `DoitShortcutsPlugin.handleIntent(this, getIntent())` u onCreate i `handleIntent(this, intent)` u `onNewIntent`; `AndroidManifest.xml` — `<meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts"/>` unutar MainActivity; `values/strings.xml` — shortcut labeli.
- **Testovi:** `tests/quick-actions.test.ts` (+10) → **299/299**; `tsc --noEmit` ✅ · `npm run build` ✅ (22.15s) · `npx cap sync android` ✅ · `gradlew.bat assembleDebug` ✅ (`BUILD SUCCESSFUL in 48s`, APK `android/app/build/outputs/apk/debug/app-debug.apk`, 9,036,481 B = 8.6 MB; merged manifest: `android.app.shortcuts` → `@xml/shortcuts`; APK sadrži `res/xml/shortcuts.xml`, `ic_shortcut_new_task.xml`, `ic_shortcut_list.xml`) · browser smoke ✅ (web guest: Tasks → Kuća prikazuje tabove Danas/Zadaci/Lista/Kuća, Lista tab prikazuje „7 stavki", „U kupovini sam", listu stavki; 0 console grešaka).
- **Napomene:** prvi gradle build je pao (`attribute android:shortLabel not found`) — u `shortcuts.xml` atributi se zovu `android:shortcutShortLabel` i `android:shortcutLongLabel`, ne `shortLabel`/`longLabel`; ispravljeno i build prolazi. Stvarni dugi pritisak na ikonicu i launch iz shortcut-a zahteva Android uređaj/emulator; APK install čeka `adb`.
- **Sledeće:** Faza 3 / 4 — Offline-first queue.

## 28.12.2026 — Faza 3 / 2: Home screen widget ✅
- **Pristup:** custom Capacitor plugin `DoitWidget` (Java) + `AppWidgetProvider` sa `RemoteViews` — widget prikazuje današnje zadatke i dugme „U kupovini sam" / „Završi kupovinu". Snapshot se šalje iz web sloja u native preko `update({ snapshot })`; akcije iz widgeta idu nazad kroz SharedPreferences queue (`toggle_shopping`, `open_task { taskId }`).
- **`src/features/widget/widgetData.ts`** (novo, čista logika) — `WIDGET_MAX_TASKS = 5`, `WIDGET_HARD_ROW_CAP = 8`, `WIDGET_DAY_LABELS`, tipovi `WidgetAction`/`WidgetTaskItem`/`WidgetSnapshot`; `formatWidgetHeader(now)` („pon, 28.12."), `stavkeLabel(n)` (srpski plural: 1 stavka / 2 stavke / 5 stavki / 21 stavka), `widgetDayKeyOfDue`, `widgetTimeOfDue`; `buildWidgetSnapshot({ tasks, house?, now?, maxTasks? })` — lični zadaci sa rokom danas (preskače `houseTaskId`) + samo moje kućne smene (`assignmentsOn` → `assigneeId === house.currentUserId`, bez `skipped`, meta „🏠 HH:mm"/„🏠"), sort: pending pre završenih → vreme → prioritet → izvor (lični pre kuće) → naslov; cap 5 (hard 8); footer „N za danas · M završeno · +K" / „Sve završeno · N" / „Nema zadataka za danas"; kupovina iz `isShoppingActive` (2h TTL) → `shoppingStatus` („Ti si u kupovini · N stavke", „<Ime> je u kupovini", „N stavke za kupovinu", „Lista za kupovinu je prazna"), `shoppingIdleStatus`, `shoppingButton` („U kupovini sam"/„Završi kupovinu"), `shoppingActive`, `shoppingMine`; `parseWidgetActions(raw)` — string/objekat/niz, odbacuje nevalidne (`open_task` bez `taskId`, nepoznat tip), trim, cap 20.
- **`src/utils/nativeWidget.ts`** (novo) — `WIDGET_PLUGIN_NAME = 'DoitWidget'`, `isNativeWidgetSupported()` (samo android + `Capacitor.isPluginAvailable`), `syncNativeWidget(snapshot)` → `DoitWidget.update({ snapshot: JSON.stringify(...) })`, `consumeNativeWidgetActions()` → `getPendingActions()` → `parseWidgetActions`, `onNativeWidgetAction(handler)` — listener na event `widgetAction` (signal bez payload-a, da ne bi duplo primenili akciju; cleanup handle).
- **`src/features/widget/useNativeWidget.ts`** (novo, App hook) — refs za tasks/house/toggleInShopping/onOpenTask; `applyActions` (`toggle_shopping` → `toggleInShopping()`, `open_task` → `onOpenTask(taskId)`); `drainActions`; `syncNow` (gradi snapshot sa `new Date()`); debounce 700ms na promenu `tasks`/`s`; mount: inicijalni sync + drain, `onNativeWidgetAction` listener, `visibilitychange`/`focus`/`online`, 2s poll dok je dokument vidljiv; cleanup. Na web-u potpuni no-op.
- **Wiring:** `App.tsx` — import + `useNativeWidget({ tasks, onOpenTask })` odmah posle `useNativeReminders`: pronađen zadatak → `setEditingTask` + `setIsTaskModalOpen(true)`; `house:` prefiks → `setCurrentView('house')`; inače `setCurrentView('tasks')`.
- **Native Android:** `DoitWidgetProvider.java` (novo) — `ACTION_TOGGLE_SHOPPING`/`ACTION_OPEN_TASK`, `EXTRA_WIDGET_ACTION`/`EXTRA_TASK_ID`, `PREFS = "doit_widget_prefs"`, `KEY_SNAPSHOT`/`KEY_PENDING`; `onUpdate`/`updateAll` renderuju sve widgete; `onReceive` za toggle → `toggleShoppingLocally` (optimistički flip `shoppingMine`/`shoppingActive`/`shoppingButton`/`shoppingStatus` u snapshotu) + `enqueueAction` (`{"type":"toggle_shopping"}`, queue cap 20, najstariji ispadaju) + refresh; `consumePendingActions` vraća JSON niz i prazni queue; `buildViews` — header (datum), redovi zadataka (`MAX_RENDERED_ROWS = 8`, `✓`/`•` mark, boje po completed, meta vidljiva samo ako postoji, tap → PendingIntent requestCode `100+i`), footer, status kupovine bojen po stanju (`active`/`mine`), dugme sa `widget_btn_active`/`widget_btn_idle` pozadinom i PendingIntent broadcast-om (requestCode 2); header/brand/footer tap → MainActivity (requestCode 1). Svi PendingIntent-i `FLAG_UPDATE_CURRENT | FLAG_IMMUTABLE`, MainActivity intent `FLAG_ACTIVITY_NEW_TASK | SINGLE_TOP | CLEAR_TOP`. `DoitWidgetPlugin.java` (novo) — `@CapacitorPlugin(name = "DoitWidget")`, `@PluginMethod update` (validira JSON objekat, `call.reject` ako fali/nevalidan, čuva snapshot + `updateAll`, resolve), `@PluginMethod getPendingActions` → `{ raw }`, statički `handleIntent(context, intent)` (čita i briše extras, `open_task` → enqueue + `notifyListeners("widgetAction", { available: true })`), `instance` u `load()`/`handleOnDestroy()`. `MainActivity.java` — `registerPlugin(DoitWidgetPlugin.class)` pre `super.onCreate`, `handleIntent(this, getIntent())` posle super, `onNewIntent` override (`super` → `setIntent` → `handleIntent`; idempotentno jer `BridgeActivity.load()` zove `onNewIntent` a `removeExtra` sprečava dupli enqueue).
- **Resursi/manifest:** `layout/widget_doit.xml` (LinearLayout `@drawable/widget_bg` padding 14dp, `widget_brand` „DoIT" `#c6a667` + `widget_header`, `widget_tasks`, `widget_empty` gone, `widget_footer`, divider `#2a251d`, `widget_shopping_status` + `widget_shopping_btn` minHeight 34dp), `layout/widget_doit_task_row.xml` (`widget_task_row_root`/`widget_task_mark`/`widget_task_title`/`widget_task_meta`), `drawable/widget_bg.xml` (`#141310`, radius 20dp, stroke 1dp `#3a3327`), `drawable/widget_btn_idle.xml` (`#c6a667`, radius 14dp), `drawable/widget_btn_active.xml` (`#7f9c78`), `xml/doit_widget_info.xml` (minWidth 250dp, minHeight 140dp, minResize 180×110dp, resizeMode horizontal|vertical, updatePeriodMillis 1800000, home_screen), `values/strings.xml` (`widget_name`, `widget_description`, `widget_brand`, `widget_empty`, `widget_not_synced`, `widget_shopping_idle`, `widget_shopping_done`, `widget_shopping_status_default`, `widget_shopping_status_mine`), `AndroidManifest.xml` — `<receiver android:name=".DoitWidgetProvider" android:exported="true" android:label="@string/widget_name">` + `APPWIDGET_UPDATE` filter + `android.appwidget.provider` meta-data.
- **Repo:** root `.gitignore` skinut `android/` — Android shell je sada u gitu (uključujući `MainActivity.java`, `DoitWidgetProvider.java`, `DoitWidgetPlugin.java`, resurse, `build.gradle`, gradle wrapper); `android/.gitignore` dodaje `.kotlin/` uz postojeće izuzetke (`build/`, `.gradle/`, `local.properties`, `assets/public`, `capacitor.config.json`, `capacitor.plugins.json`, `config.xml`, `capacitor-cordova-android-plugins`). `capacitor.settings.gradle` je u gitu (regeneriše ga `cap sync` u CI-ju).
- **Testovi:** `tests/native-widget.test.ts` (+18) → **289/289**; `tsc --noEmit` ✅ · `npm run build` ✅ (24.73s) · `npx cap sync android` ✅ · `gradlew.bat assembleDebug` ✅ (`BUILD SUCCESSFUL in 1m 7s`, APK `android/app/build/outputs/apk/debug/app-debug.apk`, 9,034,212 B = 8.6 MB; merged manifest sadrži `doit.app.DoitWidgetProvider`, `APPWIDGET_UPDATE`, `@xml/doit_widget_info`) · browser smoke ✅ (web guest: app i Tasks view se učitavaju, 0 console grešaka, `DoitWidget` plugin ne postoji na web-u → hook je no-op). Java kompajler javlja samo postojeći deprecation note za `MainActivity` fullscreen API.
- **Napomene:** vizuelna provera widgeta na home screen-u (dodavanje, render, tap na dugme/red) zahteva Android uređaj ili emulator — ovde je provereno da se sve kompajlira, da su resursi u APK-u i da je receiver u merged manifestu. APK install čeka priključen `adb` uređaj: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.

## 28.12.2026 — Faza 3 / 1: Push notifikacije (native podsetnici) ✅
- **Pristup:** `@capacitor/local-notifications@8.3.2` (Capacitor 8 kompatibilan) — lokalno zakazane sistemske notifikacije za rokove zadataka i kućne smene, rade i kad app nije otvoren; bez FCM-a/`google-services.json` (nema serverskog push kanala, ali pokriva podsetnike na uređaju bez dodatne infrastrukture).
- **`src/features/notifications/nativeSchedule.ts`** (novo, čista logika bez Capacitora) — `ANDROID_REMINDER_CHANNEL_ID = 'doit-reminders'`, `NATIVE_REMINDER_GROUP`, `DEFAULT_TASK_REMINDER_MINUTES = 30`, `HOUSE_REMINDER_LEAD_MINUTES = 15`, `HOUSE_LOOKAHEAD_DAYS = 7`, `MAX_NATIVE_REMINDERS = 40`; `notificationId(key)` (FNV-1a 32-bit → pozitivan 31-bit int, nikad 0), `formatDateTime` („28.12. u 18:00"), `formatDay` („28.12."), `parseHouseTime` („HH:mm" 0–23/0–59), `taskReminders(tasks, nowMs)` (preskače `completed`/`reminderSent`/`houseTaskId`/nevalidan `dueDate`/`at <= now`; lead 0 validan → „Rok je sada"), `houseReminders(house, now, memberId?)` (danas..+7 dana, `assignmentsOn`, samo `assigneeId === memberId` default `currentUserId`, `status === 'open'`, `time - 15 min > now`, dedupe), `buildNativeReminders` (spaja, sortira `at` pa `key`, dedupe po ID-u, cap 40), `planNativeSync(pendingIds, desired)` → `{ toCancel, toSchedule, toUpdate }`, `parseReminderExtra` (task/house validacija, sve ostalo `null`).
- **`src/utils/nativeNotifications.ts`** (novo, Capacitor bridge) — `isNativeRemindersSupported()` (samo `android`/`ios`, web no-op), `isNativeRemindersEnabled`/`setNativeRemindersEnabled` (`doit_native_reminders_enabled`, default uključeno), `wasNativePermissionAsked`/`markNativePermissionAsked` (`doit_native_notifications_asked`), `getNativeReminderPermission`/`requestNativeReminderPermission` (`granted`/`denied`/`prompt`/`unavailable`), `ensureNativeChannel` (`doit-reminders`, `importance: 4`, `visibility: 1`, `lights: true`, `lightColor: '#c6a667'`, `vibration: true`), `syncNativeReminders` (permission gate → `getPending` → `planNativeSync` → `cancel`/`schedule`/`update`; `schedule: { at, allowWhileIdle: true }`, `isExactNotification: false` — inexact alarm da se ne otvara „Alarms & reminders" sistemski ekran; upis `doit_native_sync_v1` + event `doit-native-sync`), `enableNativeReminders`/`disableNativeReminders` (disable otkazuje sve pending), `sendTestNativeReminder` (test ID `notificationId('doit-test')`, +5s), `onNativeNotificationTap` (`localNotificationActionPerformed` → `parseReminderExtra` → handler), eventi `doit-native-reminders`/`doit-native-sync`.
- **`src/features/notifications/useNativeReminders.ts`** (novo, App hook) — debounced sync 1200ms na promenu `tasks`/kuće/`me.id`, jednokratni permission prompt na prvom pokretanju, tap → `onOpenTask(taskId)` (edit modal ako zadatak postoji, inače Tasks view) ili `onOpenHouse()` → `house` view, resync na `visibilitychange`/`online`/`doit-native-reminders`; cleanup listener-a i tajmera.
- **`src/components/NativeReminderSettings.tsx`** (novo) — Settings kartica „Podsetnici na uređaju": toggle (`enableNativeReminders`/`disableNativeReminders`), permission badge (srpski labeli), „Zakazano: N · sync HH:mm" (+ greška ako je bilo), dugme „Pošalji test (~5s)" sa porukom; renderuje se samo kad je `isNativeRemindersSupported()`.
- **Wiring:** `App.tsx` — import + `useNativeReminders({ tasks, onOpenTask, onOpenHouse })` odmah posle `useHouseNotifications`; `Settings.tsx` — `{isNativeRemindersSupported() && <NativeReminderSettings isLight={isLight} />}` u Notifications sekciji ispod web push reda.
- **Testovi:** `tests/native-reminders.test.ts` (+27) → **271/271**; `tsc --noEmit` ✅ · `npm run build` ✅ (13.55s) · `npx cap sync android` ✅ (`Found 1 Capacitor plugin for android: @capacitor/local-notifications@8.3.2`) · `gradlew.bat assembleDebug` ✅ (`BUILD SUCCESSFUL in 1m 57s`, APK `android/app/build/outputs/apk/debug/app-debug.apk`, 9,028,719 B = 8.6 MB; merged manifest: `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `SCHEDULE_EXACT_ALARM`, `TimedNotificationPublisher`, `LocalNotificationRestoreReceiver`) · browser smoke ✅ (web guest: app se učitava bez grešaka, `#/settings` prikazuje Settings, „Notifications & Email" se otvara, „Push Notifications" red prisutan, native kartica odsutna na web-u, 0 console error-a).
- **Napomene:** Gradle mora na Android Studio JBR (Java 21) — `JAVA_HOME=C:/Program Files/Android/Android Studio/jbr` (ili `org.gradle.java.home` u `~/.gradle/gradle.properties`); `android/` je gitignored pa `cap sync` izmene (plugin include u `android/capacitor.settings.gradle`, `capacitor.plugins.json`) nisu u commitu. APK nije instaliran na telefon — nema priključenog `adb` uređaja; čim se telefon priključi: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.
- **Sledeće:** Faza 3 / 2 — Home screen widget (današnji zadaci + „u kupovini sam" dugme).

## 27.12.2026 — Faza 2 / 5: Jedinstveni achievement-i (Fitness + House + Tasks) ✅
- **`src/house/achievementBridge.ts`** (novo, čista logika) — `ACHIEVEMENT_SOURCES` (`fitness`/`house`/`tasks`), `ACHIEVEMENT_SOURCE_LABEL`, `ACHIEVEMENT_SOURCE_COLOR` (`#c6a667`/`#7f9c78`/`#6e8ca0`), `AchievementDef`/`UnifiedAchievement`/`AchievementSummary`; `UNIFIED_ACHIEVEMENTS` (32) = 22 fitness (`ACHIEVEMENTS`, uključujući `workouts-100` Centurion), 6 `HOUSE_ACHIEVEMENTS` (`house-first-shift` Helping Hand 🧹 1, `house-shifts-10` Good Housemate 🏡 10, `house-shifts-50` House Keeper 🧽 50, `house-shifts-100` House Legend 🏆 100, `house-streak-7` Clean Week 📅 7, `house-chief-month` House Chief 👑 1) i 4 `TASK_ACHIEVEMENTS` (`tasks-first` First Check ✅ 1, `tasks-10` Task Tackler 📝 10, `tasks-50` Task Master 🗂️ 50, `tasks-100` Task Centurion 🎯 100); `houseShiftsDoneBy` (done + completedBy + completedAt), `houseMonthScores` (10 bodova po smeni, `HOUSE_SHIFT_XP`, tekući mesec), `houseChiefMonths` (meseci u kojima je član jedini lider sa >0 bodova, sortirano), `bestHouseShiftStreak` (čist dan = bar jedna njegova smena i sve njegove smene `done`; sken od najranije done smene do danas, cap `MAX_STREAK_LOOKBACK_DAYS = 400`), `houseAchievements(house, memberId?, now?)`, `completedTasksCount`, `evaluateUnifiedAchievements({ stats, house?, tasks?, now?, memberId? })` (fitness progres po kategorijama + rank mapiranje; house/tasks progres; `bySource` brojevi).
- **UI:** `FitnessDashboard.tsx` — `useHouse()` (`houseState`) + `tasks?: Task[]` prop; Awards tab sada koristi `evaluateUnifiedAchievements` — header `unlockedCount/totalCount`, source filter chips („All · N", „Fitness · N", „House · N", „Tasks · N" sa bojom), UNLOCKED grid (ikonica, naziv, labela izvora sa tačkom), LOCKED redovi sa progres barom u boji izvora i `progress/requirement`, umesto starog `ACHIEVEMENTS`/`getUnlockedAchievements`. `FitnessView.tsx` — `tasks?: Task[]` prop → `FitnessDashboard`; `AppWorkspace.tsx` — `<FitnessView tasks={tasks} />`. `HouseView.tsx` — kartica „Dostignuća kuće" u Kuća tabu (6 house stavki za aktivnog člana: ikonica grayscale kad zaključano, ✓ kad otključano, `progress/requirement` + zeleni `#7f9c78` bar, footer „N/6 otključano za tebe").
- **Testovi:** `tests/house-achievements.test.ts` (+24) → **244/244**; `tsc --noEmit` ✅ · `npm run build` ✅ (12.38s) · browser smoke ✅ (guest: Awards All 3/32, Fitness 0/22, House 2/6 — Helping Hand, House Chief, Tasks 1/4 — First Check; chips filtriraju i brojeve i listu, house barovi 5/10=50%, 5/50=10%, 5/100=5%, 1/7=14.29%, tasks 10%/2%/1%; HouseView „Dostignuća kuće" 2/6 — oba ✓ + 4 reda sa progresom; bez console grešaka osim `navigator.vibrate` upozorenja).
- **Sledeće:** Faza 3 — Mobilni experience (push notifikacije, home screen widget, brze akcije, offline-first queue, iOS build).

## 27.12.2026 — Faza 2 / 4: Kalendar — svi izvori na jednoj vremenskoj liniji ✅
- **`src/house/calendarBridge.ts`** (novo, čista logika) — `CALENDAR_SOURCES = ['task','house','workout']`, `CALENDAR_SOURCE_LABEL`, `CALENDAR_SOURCE_COLOR` (`task: #c6a667`, `house: #7f9c78`, `workout: #6e8ca0`), `CalendarEvent` (`id`, `source`, `title`, `date` yyyy-mm-dd, `time` „HH:mm"|null, `completed`, opciono `task`/`priority`/`houseTaskId`/`houseShiftKey`/`houseAssignee{Id,Name,Emoji}`/`workout`); `dayKeyOf` (prvih 10 znakova ISO datuma — ista konvencija kao `getTasksForDate`, pad na `Date` parse, `null` ako nevalidno), `timeOf` (`/T(\d{2}:\d{2})/`), `taskEvents` (`task:<id>`, preskače bez `dueDate`), `houseEventsForRange(house, from, to)` (dan po dan `assignmentsOn`, inkluzivno, cap `MAX_RANGE_DAYS = 400`, preskače `skipped`/nedodeljene, `house:<taskId>:<key>`, emoji + ime člana, `completed = status === 'done'`), `workoutEvents` (`workout:<id>`, `date` → fallback `createdAt`, `completed: true`, `time: null`), `workoutSummary` → „3 sets · 1760 kg" / „1 set · 300 lbs", `buildCalendarEvents({ tasks, house, workouts, from, to })` (spaja sve, sortira dan → vreme (bez vremena na kraju) → izvor (task 0 / house 1 / workout 2) → naslov → id, `[]` ako je `from > to`), `eventsByDay`, `sourceCounts`, `filterBySources` (niz ili `Set`).
- **`src/components/FullCalendar.tsx`** (prepisan) — `house?`, `workouts?`, `onToggleHouseShift?` props; lokalni `iso()` za ključeve; source filter chips („All · N" resetuje sve, po chipu „Tasks/House/Workouts · N" sa bojom i mesečnim brojem); tačkice u mreži obojene po izvoru (do 4, završeni `opacity-40`); panel izabranog dana — task red (checkbox → `onToggleComplete`, prioritet, vreme, pill Task, klik → `onEditTask`), house red (checkbox → `onToggleHouseShift`, emoji + ime, vreme, pill House), workout red (Dumbbell, `workoutSummary`, pill Workout); header „N event(s)", „No events scheduled"; mesec/Today navigacija zadržana; `events` memo pokriva opseg meseca + izabrani dan van meseca.
- **Wiring:** `TasksView.tsx` — `workouts?: FitnessEntry[]` prop, `useHouse()` razložen na `{ s: houseState, ..., completeShift, uncompleteShift }`, `FullCalendar` dobija `house={houseState}`, `workouts`, `onToggleHouseShift` (shift `done` → `uncompleteShift`, inače `completeShift`); `AppWorkspace.tsx` — oba `<TasksView>` mesta (legacy `house` i tasks view) prosleđuju `workouts={fitnessEntries}`. `CalendarTimeline.tsx` (nekorišćen) netaknut.
- **Testovi:** `tests/house-calendar-bridge.test.ts` (+17) → **220/220**; `tsc --noEmit` ✅ · `npm run build` ✅ (28.66s) · browser smoke ✅ (guest: chips All 45 / Tasks 2 / House 42 / Workouts 1; tačkice zlatna/zelena/plava; panel 27.12. — „Pregledati izveštaj" high 15:30 TASK, „Pranje sudova" 🦩 Ana 20:00 HOUSE, „Bench Press" 3 sets · 1760 kg WORKOUT; house checkbox → shift `open`→`done` u `doit_house_v1`, task checkbox → `completed: true`; filter chips sklanjaju izvore i brojeve, All vraća sve; dan 29.12. → „Pozvati majstora" urgent 11:00 TASK + „Pranje sudova" 🐱 Jelena 20:00 HOUSE; bez console grešaka).
- **Sledeće:** Faza 2 / 5 — Jedinstveni achievement-i („7 dana bez izgubljene smene", „šef kuće meseca", „100 treninga").

## 27.12.2026 — Faza 2 / 3: Ishrana ↔ Lista za kupovinu ✅
- **`src/house/shoppingBridge.ts`** (novo, čista logika) — `WeekPlan` (0 = pon … 6 = ned, isti indeks kao `HouseTask.weekday`), `toggleFoodOnDay`, `removeFoodFromDay`, `clearDay`, `normalizeWeekPlan`, `planFoodsForDay`, `planItemCount`, `planShoppingItems` (spaja istu namirnicu kroz dane → `"Jaja (pon, sre)"`), `dayPreviewLines` („Za ponedeljak treba: …" — akuzativ `DAN_ZA_KUPOVINU`), `nextShoppingListNames` (preskače `needed`, ignoriše `bought` da nova nedelja može ponovo da se kupi), `shoppingBaseName` (skida samo sufiks dana, `"Egg (whole)"` ostaje netaknut), `shoppingListNamesForFoods`/`shoppingNamesForAIPlan`, `makeCustomPlannedFood`, `currentDayIndex`.
- **`src/house/store.tsx`** — `HouseCtx.addListItems(names)` (jedan batch update + jedan cloud push, ponovna dedupe provera `needed` u trenutku upisa). **`src/core/storage.ts`/`src/core/localData.ts`** — `STORAGE_KEYS.WEEK_PLAN = 'doit_meal_week_plan'`, `WEEK_PLAN_KEY`, `loadWeekPlan`/`saveWeekPlan`, `isIdbDataKey`/`clearLocalData` pokrivaju plan. **`useNutrition`** — `weekPlan`/`setWeekPlan` (IDB persist).
- **UI:** `MealPlanView` — kartica „Nedeljni plan ishrane": tabovi PON–NED sa brojem stavki, chips izabranog dana, unos custom namirnice („Jaja", „Spanać"), 15 `COMMON_FOODS` toggle chips, automatski pregled „Za kupovinu po danima", dugme „Dodaj u listu za kupovinu (N)" (disabled kad nema novih / „Sve sa plana je već na kućnoj listi"), inline potvrda; AI plan panel dobio „Dodaj sastojke u listu za kupovinu (N)".
- **Wiring:** `App.tsx` `handleAddShoppingItems` (`addListItems` + toast tipa `house`, akcija `open_house`) → `AppShell` → `AppWorkspace` → `FitnessView`/legacy `NutritionView` → `MealPlanView`; prosleđuju se `houseList`, `weekPlan`/`setWeekPlan`, `onAddShoppingItems`.
- **Testovi:** `tests/house-shopping-bridge.test.ts` (+15), `tests/localData.test.ts` (+1 week plan roundtrip/clear) → **203/203**; `tsc --noEmit` ✅ · `npm run build` ✅ (20.45s) · browser smoke (guest): PON — custom „Spanać" i „Jaja" + Egg (whole) + Oatmeal, SRE — „Spanać" + Egg (whole); preview „Za ponedeljak treba… / Za sredu treba…", dugme „Dodaj u listu za kupovinu (3)" → „Spanać (pon, sre)", „Egg (whole) (pon, sre)", „Oatmeal (pon)" kao `needed` (Marko), „Jaja" nije duplirana, toast; „Sve sa plana je već na kućnoj listi"; Kuća → Lista prikazuje 7 stavki; reload → plan preživljava (IDB, PON 4 / SRE 2), bez console grešaka.
- **Sledeće:** Faza 2 / 4 — Kalendar (svi izvori na jednoj vremenskoj liniji).

## 27.12.2026 — Faza 2 / 2: Zadaci ↔ Fitnes ✅
- **`src/house/xpBridge.ts`** (novo, čista logika) — `HOUSE_SHIFT_XP = 10`, `houseXPFor(shifts, memberId)` (broji samo `status === 'done'`, `completedBy === memberId` i `completedAt != null`), `houseXPSummary(s, memberId = s.currentUserId, now)` → `{ memberId, xp, shifts, monthShifts, monthPoints }` (mesec isti uslov kao `monthlyScores`: `completedAt.slice(0,7) === yyyy-mm`), `withHouseXP(stats, bonus)` (novi objekat, prepisuje `xp` i `rank = calculateRank(xp)`, bonus 0 → isti objekat), `unifiedProfile(stats, house)` → `{ workoutXP, houseXP, totalXP, rank, rankInfo, progress, monthPoints, shifts, monthShifts }`. XP se ne upisuje u `fitnessStats` — izvodi se iz `shifts`, pa su undo/reload/cloud sync tačni bez migracija.
- **Wiring:** `App.tsx` — `houseSummary = useMemo(houseXPSummary(houseState))`, šalje se kroz `AppShell` → `AppWorkspace` do `HomeScreen`, `FitnessView` (→ `FitnessDashboard`) i `Leaderboard`; `handleToggleHouseTask` na complete emituje toast `🏠 Kućna smena završena · +10 XP · <zadatak>`. `FitnessView` proširena za `houseSummary`.
- **UI:** `FitnessDashboard` — hero `Unified total XP`, red `⚡ X trening · 🏠 +Y kuća`, nova „Unified Profile" kartica u Overview (Total XP sa breakdown-om, House points + smene ovog meseca, Shifts done + ukupno XP), rang/progres/achievements/„Rank Progress" ladder iz zbirnog XP-a; `HomeScreen` — rank pill iz `unifiedProfile` + tooltip sa breakdown-om; `Leaderboard` — `stats = withHouseXP(...)`, prikaz ukupnog XP/ranga/progresa + red `🏠 +X XP iz kuće · ukupno Y XP (N smena)`; `HouseView` — napomena „Svaka završena smena = 10 bodova + 10 fitnes XP".
- **Testovi:** `tests/house-xp-bridge.test.ts` (+11) → **187/187**; `tsc --noEmit` ✅ · `npm run build` ✅ (8.96s) · browser smoke (guest): 4 Markove smene = 40 XP / 3 smene u mesecu = 30 bodova, Unified Profile i hero tačni; checkbox „Pranje sudova" → shift `done`, toast, 50 XP / 40 bodova / 5 smena; uncheck → nazad 40 / 30; privremeno `xp=490` → ukupno 530 = Weak Rookie I (progres 30/700), vraćeno na 0; Home pill `40 XP (0 trening + 40 kuća)`; console bez grešaka.
- **Sledeće:** Faza 2 / 3 — Ishrana ↔ Lista za kupovinu.

## 27.12.2026 — Faza 2 / 1: Zadaci ↔ Kuća ✅
- **`src/house/taskBridge.ts`** (novo, čista logika) — `houseTaskId(taskId, key)` → `house:<taskId>:<key>`, `isHouseTask`, `houseTasksForDay(s, date = today())`: današnje smene iz `assignmentsOn` (preskače `skipped` i `assigneeId == null`) → virtualni `Task` (`title` = naziv zadatka, `description` = `<emoji> <ime>` + ` · <time>`, `dueDate` = `yyyy-mm-ddT<time|23:59>`, `completed`/`completedAt` iz `shifts`, `priority: 'medium'`, `tags: ['kuća']`, `isImportant` kad je smena moja, markere `houseTaskId`/`houseShiftKey`/`houseAssignee`). Virtualni zadaci se ne upisuju u `tasks`/Firestore.
- **`src/types.ts`** — `Task` dobio opcione `houseTaskId?`, `houseShiftKey?`, `houseAssignee?`; `UserProfile.showHouseTasksInList?`. **`src/utils/fitness.ts`** — default `true`.
- **`src/features/tasks/useTaskFilters.ts`** — opcija `houseTasks`; `mergedTasks`/`homeTasks` spajaju kućne smene kad `showHouseTasksInList !== false` (nezavisno od group toggle-a); vraća `houseTaskCount`.
- **`src/features/tasks/useTasks.ts`** — opcija `onToggleHouseTask`; `handleToggleComplete` za `houseTaskId` delegira u House store; `handleBulkComplete` traži task i u `filteredTasks`; `handleBulkDelete` preskače virtualne kućne; `Select All` preskače kućne.
- **`src/App.tsx`** — iz `useHouse()` uzima `s`, `completeShift`, `uncompleteShift`; `houseTasks` memo (`houseTasksForDay(s)`), `handleToggleHouseTask` (completed → `uncompleteShift`, inače `completeShift`), prosleđuje `houseTasks` filterima i handler `useTasks`-u.
- **`src/components/TaskCard.tsx`** — za kućne: zeleni `#7f9c78` badge „Kuća" (Home ikona), bez star/menu tastera i inline akcija, prioritet neklikabilan, swipe-delete onemogućen (swipe-complete radi), bulk checkbox sakriven.
- **`src/features/tasks/TasksView.tsx` + `AppWorkspace.tsx`** — chip „Kućne" sa brojem u redu filtera (uključuje/isključuje `showHouseTasksInList` u profilu i čuva se).
- **Testovi:** `tests/house-task-bridge.test.ts` (+10) → **176/176**; `tsc --noEmit` ✅ · `npm run build` ✅ (12.19s) · browser smoke ✅ (guest „Pranje sudova" u listi sa KUĆA badge-om, checkbox → `shifts` status `done`/`completedBy` pa nazad `open`, chip off → kartica nestaje i `showHouseTasksInList: false` u profilu, reload → perzistira, console bez grešaka).
- **Sledeće:** Faza 2 / 2 — Zadaci ↔ Fitnes (XP za kućne smene + jedinstveni profil).

## 27.12.2026 — Kuća ↔ Grupe: kuća kao grupa tipa `house` ✅
- **`src/groups/houseGroup.ts`** (novo, čista logika bez Firestore-a) — `HOUSE_GROUP_TYPE`/`HOUSE_GROUP_COLOR`/`HOUSE_GROUP_DESCRIPTION`, `emojiForUid`, `isHouseGroup`, `houseGroupMatchesHouse`, `houseMemberToGroupMember`/`houseMembersToGroupMembers` (host → admin, member → member, čuva email/photoURL/joinedAt po uid-u), `groupMemberToHouseMember`, `buildHouseGroupDoc`, `houseStateToGroupInput`, `houseGroupNeedsSync`.
- **`src/house/cloud.ts`** — `houses/{houseId}` ostaje izvor istine; ogledalo `groups/{houseId}` (`type: 'house'`, `houseId`) se sinhronizuje kroz `syncHouseGroupDoc`/`mirrorHouseGroup` na create/join/leave/push/discovery; brisanje kuće briše i group dokument + njegove taskove (`writeBatch`); `emojiFor` zamenjen deljenim `emojiForUid`.
- **`src/house/store.tsx`** — prvi snapshot pretplate na kuću jednom osigura ogledalo (`syncHouseGroupDoc`, za kuće nastale pre ove izmene).
- **`src/firebase.ts`** — `createGroup` upisuje `type: 'group'`; `joinGroup` za `type: 'house'` dodaje člana i u `houses/{houseId}`; `leaveGroup` za kuću uklanja člana iz `houses` (poslednji briše i kuću i grupu); `refreshGroupJoinCode` je no-op za kuću (kod živi u kući).
- **`src/types.ts`** — `GroupType = 'group' | 'house'`; `GroupMember.emoji?`, `Group.type?`, `Group.houseId?`.
- **`src/components/GroupsManager.tsx`** — kuća kartica: „Kuća" badge, Home ikona, emoji članova, „Otvori kuću" (→ tab Kuća), „Zadaci" (→ `GroupTasksView`), napuštanje ide kroz `onLeaveHouse`/`leaveHouse`; refresh koda i brisanje sakriveni za kuću; forma za kreiranje ima Grupa/Kuća toggle (Kuća onemogućena ako `hasHouse`); join kod prvo pokušava `onJoinHouse` (kuća), pa fallback na `joinGroup`.
- **`src/components/GroupTasksView.tsx`** — za kuću: „Kuća" badge + dugme u headeru, kartica „Rotacija — danas" iz `useHouse()` (complete/uncomplete smene, assignee emoji/ime, preskočeno/pasus, „Sva rotacija →") + obični group taskovi; rotacija se prikazuje kad `houseGroupMatchesHouse(group, activeHouseId)`.
- **`src/features/tasks/TasksView.tsx`** — `openHouse` (reset selectedGroup + subView 'house'), prosleđuje `onOpenHouse`/`onCreateHouse`/`onJoinHouse`/`onLeaveHouse`/`hasHouse` u Groups views.
- **Testovi:** `tests/house-group.test.ts` (+13) → **166/166**; `tsc --noEmit` ✅ · `npm run build` ✅ (9.56s) · browser smoke ✅ (GroupsManager sa sintetičkom kućom + grupom: badge, emoji, „Otvori kuću" → onOpenHouse, „Zadaci" → select, toggle Kuća disabled kad `hasHouse`, create-as-house poziva `onCreateHouse`, join-first prosleđuje normalizovan kod; `GroupTasksView` renderuje badge/dugme; guest Kuća tab prikazuje izveštaj; console bez grešaka).
- **Napomena:** pravi Firestore E2E (2 naloga, ogledalo + join preko koda kuće) još nije odrađen — guest režim preskače Firestore. Faza 1 (sve 5 stavki) time kompletna.

## 27.12.2026 — Kuća: mesečni izveštaj troškova + PDF ✅
- **`src/house/report.ts`** — čista logika: `monthKeyOf`/`monthLabel`/`currentMonthKey`, `expenseMonths`, `reportMonths`, `defaultReportMonth`, `monthlyExpenseReport(s, monthKey)` → filtrirani troškovi i raskusuravanja meseca (hronološki), `total`, `settlementTotal`, `rows` po članu (`paid`, `share`, `balance = paid - share`). Podela ista kao `pairwiseDebts`: `round(amount/n)` po glavi, ostatak zaokruživanja nosi platiša → zbir delova = iznos, zbir salda = 0.
- **`src/utils/pdfExport.ts`** — `exportHouseExpensesPDF(s, monthKey)`: header sa mesecom i ukupnim, tabela „Per member" (Paid / Share / Balance / Status), tabela troškova, raskusuravanja (ako ih ima), footer sa brojem strana; `doit-kuca-troskovi-<yyyy-mm>.pdf`. `toPdfText` transliteruje č/ć/đ/š/ž i skida emoji (standardni Helvetica font). **Fix:** modul prebačen na `jspdf-autotable` v5 API (`import autoTable from 'jspdf-autotable'`, `autoTable(doc, {...})`) — stari `doc.autoTable` je pucao na `doc.autoTable is not a function` (važilo i za Tasks/Fitness PDF).
- **`src/house/HouseView.tsx`** — kartica „Izveštaj troškova" u tabu Kuća: izbor meseca, ukupno, red po članu (platio / deo / potražuje-duguje), lista troškova meseca, raskusuravanja, dugme PDF.
- **Testovi:** `tests/house-report.test.ts` (+9) → **153/153**; `tsc --noEmit` ✅ · `npm run build` ✅ (9.00s). Browser smoke: izveštaj prikazuje tačne brojeve, PDF se generiše (14.933 B, `doit-kuca-troskovi-2026-12.pdf`, provereni stringovi u PDF-u), Tasks i Fitness PDF takođe rade bez greške.
- **Sledeće iz Faze 1:** sklapanje sa grupama (kuća = grupa tipa `house`).

## 27.12.2026 — Kuća notifikacije: "tvoj red", pasus, "u marketu" ✅
- **`src/house/notify.ts`** — čista logika bez React-a: `assignmentsOn` (ista rotacija/pasus logika kao `store.assignmentsFor`), `deriveHouseNotifications(prev, next, now, seen)` → tri događaja: `turn` („🏠 Tvoj red: <zadatak>" kad je danas otvorena smena dodeljena meni; ključ `turn:taskId:periodKey`), `pasus` („<emoji> <ime> je na pasusu", ključ `pasus:<availabilityId>`; tuđi pasus, nikad sopstveni; na prvom prolazu samo aktivan danas) i `shopping` („🛒 <ime> je u marketu", TTL 2h, ključ `shopping:<id>:<inShoppingAt>`; poruka broji `needed` stavke sa srpskim pluralom). `SHOPPING_STATUS_TTL_MS` premešten ovde (`store.tsx` ga uvozi — jedan izvor). Dedupe ključevi per-user u localStorage (`doit_house_notified_v1[_uid]`, cap 200, preko `core/storage` readJSON/writeJSON).
- **`src/features/notifications/useHouseNotifications.ts`** — hook: sluša `HouseState` iz `useHouse()` + 30s interval + `visibilitychange` (prelazak preko ponoći za „tvoj red"); reset dedupe bucketa na promenu identiteta; emituje `triggerAppNotification({ type: 'house', actionType: 'open_house' })`.
- **Wiring:** `App.tsx` zove `useHouseNotifications(triggerAppNotification)`; `useAppNotifications.handleToastAction` `open_house` → `onNavigate('house')` (App mapira u tasks + house sub-tab); `types.ts` `NotificationType += 'house'`, `actionType += 'open_house'`; `NotificationToastContainer` / `NotificationCenterModal` — `Home` ikona + champagne stil za `house`, filter dugme „house".
- **Testovi:** `tests/house-notify.test.ts` (+14) → **144/144**; `tsc --noEmit` ✅ · `npm run build` ✅ (10.17s).
- **Sledeće iz Faze 1:** sklapanje sa grupama (kuća = grupa tipa `house`), PDF izveštaj troškova (mesečni pregled „ko je koliko platio").

## 25.12.2026 — Fokus (Pomodoro) tajmer: 25:00 → 25:25 → 24:59 + pauza ✅
- **Uzrok 25:25:** `StudyView` je `now` držao u state-u koji se ažurira samo dok nešto teče; `startPomodoro` je upisivao svež `phaseStartedAt`, a render je računao preostalo sa starim `now` (u prošlosti) → negativan elapsed → 25:25; prvi tick je vratio na 24:59.
- **Uzrok pauze:** `pausePomodoro` nije zamrzavao vreme (`phaseRemainingSeconds` je ignorisao `running`), a `startPomodoro` je uvek resetovao `phaseStartedAt` na sada.
- **Fix (`service.ts`, `types.ts`):** `PomodoroState.pausedRemainingSeconds` (zamrznut ostatak na pauzi); `phaseRemainingSeconds` vraća zamrznuti ostatak kad je pauza i klampuje na `totalSeconds` (nikad > trajanja); `startPomodoro` nastavlja od ostatka pomerenim `phaseStartedAt`, a ako već teče ne dira ništa; `skipPomodoro` čisti pauzu; `completePhase` čisti `pausedRemainingSeconds`.
- **Fix (`useStudy.ts`):** `update` računa novo stanje iz `stateRef` van `setState` updatera (više nema `Cannot update AppStatusBar while rendering StudyView` — eventBus emisije više nisu u renderu); `startPomodoro/pausePomodoro/skipPomodoro` primaju opcioni `now`.
- **Fix (`StudyView.tsx`):** klikovi (start/pauza/skip) sinhrono osveže `now`; inputi trajanja faza disabled dok je faza u toku; labela dugmeta na pauzi/nastavku je tačna („Pokreni pauzu").
- **Testovi:** +4 u `tests/study-service.test.ts` (stale `now` clamp, pauza zamrzava + reload + nastavak, start dok teče ne resetuje, skip čisti pauzu) → **130/130**; `tsc --noEmit` ✅ · `npm run build` ✅ (6.63s). Ručno u browseru: 25:00 → 24:52 bez skoka, pauza stoji kroz 3s + reload, nastavak tačno od 24:52, console bez grešaka.
- **Walkthrough (u toku):** pregledane sve glavne funkcije (Home, Tasks/Kanban/Kalendar/Matrica, Kuća, Study, Fitness/Trainer/Nutrition, Settings, Notification Center) — popis ostalih nalaza sledi u izveštaju.

## 25.12.2026 — HUD testovi zeleni + IndexedDB za fitnes/ishranu ✅
- **`hud.test.ts` padovi rešeni:** `summarizeTaskPulse` je zvao `isDueToday`/`isOverdue` bez `now`, a helperi su interno koristili pravi `new Date()`. `dateHelpers`: `isOverdue`/`isDueToday`/`isDueThisWeek` dobili opcioni `now` param; `summarizeTaskPulse` sada deterministički računa (overdue je kalendarski — rok danas nije overdue; `doneToday` gleda `completedAt` kad postoji, `dueDate` je fallback).
- **`src/core/idb.ts`** — promise KV wrapper nad IndexedDB (`doit-db` / `kv`), fail-safe API (`kvGet/kvSet/kvDelete/kvKeys/kvClear`), in-memory fallback kad nema `indexedDB` + `setKvBackend` test hook.
- **`src/core/localData.ts`** — fitnes/ishrana u IDB pod istim `doit*` ključevima kao ranije; automatska migracija legacy localStorage vrednosti (upis u IDB → tek onda brisanje stare kopije); per-user fitness ključevi; `clearLocalData`.
- **Integracija:** `useFirestoreSync` hidrira fitnes iz IDB-a (gost/local + auth cache), čuva kroz IDB uz `fitnessHydratedRef` (prazan početni state ne prepisuje podatke), subskripcije i migracija ka Firestore rade preko IDB-a. `useNutrition` hidrira iz IDB-a i osluškuje `backup:restored` / `data:cleared`. `useSettings`: export/import preko async backup-a, Clear Data briše i IDB. `utils/storage.ts` fitness metode ostaju nepromenjene (deprecated, backward compat).
- **`src/core/backup.ts`** — `exportBackupPayloadAsync` / `restoreBackupPayloadAsync` uključuju IDB ključeve (format `doit.backup` nepromenjen, bez dupliranja, legacy fallback); replace briše i IDB, merge čuva; emituje `backup:restored`; dodat event `data:cleared`.
- **Testovi:** `tests/localData.test.ts` (+9) → **126/126**. `tsc --noEmit` ✅ · `npm run build` ✅ (5.79s).
- Sledeće: opciono fitness back stack; baseline commit kad Stefan pregleda diff.

## 23.12.2026 — In-app status bar + native fullscreen (A71) ✅
- **`MainActivity.java`**: immersive fullscreen — `setDecorFitsSystemWindows(false)`, sakriven `statusBars()`
  (`BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`), `layoutInDisplayCutoutMode = ALWAYS/SHORT_EDGES` (+ legacy
  `SYSTEM_UI_FLAG_*` za < R); ponavlja se u `onWindowFocusChanged`.
- **`src/components/AppStatusBar.tsx`**: native-only traka (web ne renderuje) — vreme levo (15s tick +
  visibilitychange), baterija desno (Battery Status API: level/charging ikonica + %). `aria-hidden`.
- **Tokeni:** `--statusbar-height: 36px`; `index.css`: `--statusbar-total: 0px` (web), `html.native-status-bar`
  → `max(--statusbar-height, env(safe-area-inset-top))`; `.app-status-bar` sticky stilovi (dark/light);
  `html.native-status-bar .min-h-screen` i `.fixed.inset-0` → `top: var(--statusbar-total)`;
  `Navbar`, `ExercisePickerScreen` sticky header i `OfflineIndicator` pomereni za `--statusbar-total`.
- **`main.tsx`**: pre render-a dodaje `native-status-bar` klasu kad je native Android; renderuje `<AppStatusBar />`.
- **Testovi:** +1 (`design-tokens.test.ts` — statusbar tokeni/stilovi) → **110/110**. `tsc` ✅ · build ✅ (5.83s) ·
  `android:apk` ✅ · APK instaliran na A71, screenshot `%TEMP%\opencode\doit_statusbar.png`: sistemski status
  bar sakriven, in-app traka (21:17 · 29% punjenje) na vrhu, sadržaj uredno ispod.
- Napomena: sistemska gesture traka (donji pill) je i dalje vidljiva — po dogovoru može i da se sakrije.

## 23.12.2026 — APK na A71 (Faza 4 + Faza 2)
- Novi APK rebuild-ovan (`npm run build` 6.51s + `gradlew.bat assembleDebug`, 8.33 MB) i instaliran na
  A71 (`R58N34WBKMF`) — `lastUpdateTime=2026-12-23 20:57:56`. Pokrenut i proveren screenshot-om
  (`%TEMP%\opencode\doit_faza2.png`): Home se renderuje, guest banner, MobileNav/FAB, tema — sve OK.
- Usput: `npm run android:apk` je pucao na Windows-u (`./gradlew` u cmd-u) → prebačeno na `gradlew.bat`;
  skript sada prolazi (EXIT=0, incremental 2s).

## 23.12.2026 — Faza 2 (nast): dizajn tokeni + a11y (109 testova)
- **`src/styles/tokens.css`** — jedan izvor istine: champagne 50–900, surfaces dark/light 0–4, text, accent,
  radius, spacing (4px), type scale, z-index, safe-area (`env()`), `--touch-min: 48px`, focus-ring, motion tokeni.
- **`index.css`**: `@import "./styles/tokens.css"`; Tailwind `@theme` mapira `--color-champagne-*`/`--color-neon-*`
  na tokene (iste vrednosti — bez vizuelne promene); uklonjen dupli `:root` blok; `.safe-area-*` i
  `.mobile-nav-spacer` koriste tokene; touch target 44 → **48px** (`var(--touch-min)`); globalni
  `:focus-visible` ring; `@media (prefers-reduced-motion: reduce)` gasi animacije/tranzicije.
- **`main.tsx`**: `<MotionConfig reducedMotion="user">` — Motion poštuje sistemsku reduced-motion postavku.
- **`tests/design-tokens.test.ts`** (5 novih testova) → ukupno **109/109**.
- **Provera:** `tsc` ✅ · test ✅ 109/109 · build ✅ (6.08s); u `dist` CSS-u potvrđeni tokeni i reduced-motion.
- Sledeće: opciono migrirati hardkodovane hex/px na tokene; Faza 3 nast (IndexedDB), back stack za fitness pod-screene.

## 23.12.2026 — Faza 4 ✅ (finale): korak 14 — fitness nav hook + App < 400 (395 linija)
- **`src/features/fitness/useFitnessScreenNav.ts`** — fitnes sub-screen navigacija (workout detail, trainer
  profile, workout mode, get-ready/exercise/congratulation overlay tokovi + `preSelectedExercise`) u jednom
  hooku/vraća `FitnessScreenNav` objekat. App ga prosleđuje kao `fitnessNav` prop, AppShell ga širi
  (`{...fitnessNav}`) u AppWorkspace i čita `fitnessNav.setShowWorkoutMode`/`preSelectedExercise` za modale.
- **App.tsx** (`421 → 395`): −20 state linija zamenjeno hookom + 20+ propova jednim `fitnessNav` propom;
  `Exercise` import prebačen u hook. **Faza 4 (izdvajanje App.tsx u features) kompletna: 2834 → 395 linija.**
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (5.55s).
- Sledeće: Faza 2 — dizajn tokeni (`src/styles/tokens.css`, `:focus-visible`, `prefers-reduced-motion`, 48px touch).

## 23.12.2026 — Faza 4 (nast): korak 13 — AppShell (421 linija)
- **`src/features/workspace/AppShell.tsx`** — signed-in shell izdvojen iz App.tsx: root tema wrapper,
  `OfflineIndicator`, `Navbar`, guest banner, recurring banner (`AnimatePresence`), `<main>` sa
  `<AppWorkspace/>`, `<AppModals/>`, `<NotificationToastContainer/>`, `<MobileNav/>`.
  Props: svi state/hook objekti; koristi `settings.theme/isLight/toggleTheme`, `taskFilters.recurringBanner`,
  `notifications.appNotifications/activeToasts/isOnline/handleDismissToast/handleToastAction`.
- **App.tsx** (`568 → 421`, −147): ceo signed-in JSX zamenjen `<AppShell/>`; App sada čuva samo state,
  efekte i hook wiring. Uklonjeni importi: AppModals, Navbar, MobileNav, NotificationToastContainer,
  OfflineIndicator, Sparkles/LogIn/Lock, AnimatePresence/motion, `t`, `viewToRoute`; uklonjeni mrtvi
  `showExercisePicker` state, `setShowGetReady` (samo readonly `showGetReady`), `theme/isLight/toggleTheme`
  destructure; `setShowExercisePicker` nigde korišćen (ExercisePickerScreen nije renderovan).
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (5.65s).
- Sledeće: korak 14 — izdvojiti modal/fitness nav state u hookove → cilj < 400 linija; zatim Faza 2 (dizajn tokeni).

## 23.12.2026 — Faza 4 (nast): korak 12 — auth ekrani + trim (568 linija)
- **`src/features/auth/AuthScreens.tsx`** — `AuthLoadingScreen` (obsidian loader) i `LoginGate`
  (LoginPage + device session upis: Google/email login i guest sesija).
- **App.tsx** (`606 → 568`, −38): rani return-ovi sada `<AuthLoadingScreen />` / `<LoginGate ... />`;
  uklonjeni `LoginPage` import i `saveLocalAuthSession`; notifications destructure sveden na 7 polja
  koje App stvarno koristi (ostalo ide preko `notifications` objekta u AppModals/AppWorkspace).
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.85s).
- Sledeće: shell (Navbar + banneri + main/AppWorkspace + AppModals + toast + MobileNav) u `AppShell`.

## 23.12.2026 — Faza 4 (nast): korak 11 — workspace view sloj (606 linija)
- **`src/features/workspace/AppWorkspace.tsx`** — svi view blokovi unutar `<main>` izdvojeni iz App-a:
  Home, House, Study, Browse, WorkoutDetail, TrainerProfile, Tasks (sa filterima/akcijama iz
  `taskFilters`/`taskActions`), Fitness, Meal (NutritionView), Rewards, Settings (SyncStatus + Settings)
  + fitness overlay ekrani (GetReady, ExerciseInProgress, Congratulation, WorkoutMode).
  Hook rezultati se prosleđuju kao grupisani objekti (taskFilters, taskActions, notifications, fitness,
  nutrition, settings) umesto pojedinačnih polja.
- **App.tsx** (`909 → 606`, −303): main blok zamenjen `<AppWorkspace .../>`; `useTasks` sada `taskActions`
  objekat; App čuva samo ono što koriste shortcuts/sync/settings/modali; obrisani premešteni importi
  (9 komponenti + 16 lazy const-ova — većina su bili mrtvi importi) i `lazy`/`Suspense` iz React importa.
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.37s).
- Sledeće: auth/loading ekrani + header/banner shell → cilj < ~400.

## 23.12.2026 — Faza 4 (nast): korak 10 — modali (909 linija)
- **`src/features/modals/AppModals.tsx`** — svi modal slojevi iz App-a: TaskFormModal,
  NotificationCenterModal, DeploymentDocsModal, AuthModal (guest task upload pri login-u),
  ExerciseLogModal, FitnessOnboarding, TaskBreakdownModal (AI breakdown apply logika).
  Props grupisani (notifications hook result, setteri, handleri).
- **App.tsx** (`997 → 909`, −88): modal blok (118 linija) zamenjen `<AppModals .../>`; obrisani
  lazy importi 7 modala + `saveUserTaskToFirestore` import.
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.89s).
- Sledeće: workspace view blokovi (home/browse/workout/trainer/rewards/settings) u feature view-ove.

## 23.12.2026 — Faza 4 (nast): korak 9 — task filteri/memo-i (997 linija)
- **`src/features/tasks/useTaskFilters.ts`** — filteri/pretraga/sortiranje i bulk/shortcut stanje
  (`searchQuery`, `statusFilter`, `priorityFilter`, `categoryFilter`, `sortBy`, `sortOrder`,
  `recurringBanner`, `bulkMode`, `selectedTasks`, `groupBy`, `showShortcuts`) + izvedeni memo-i
  (`mergedTasks`, `homeTasks`, `filteredTasks`, `groupedTasks`, `categoriesMap`, brojači
  `pendingCount`/`overdueCount`/`todayCount`) + `groupTaskToTask` helper (uklonjena dupla mapa).
- **App.tsx** (`1107 → 997`, −110): filter state blok i memo blok zamenjeni jednim `useTaskFilters`
  pozivom (pre `useTaskShortcuts`); uklonjeni unused importi (`useMemo`, `Priority`, `FilterStatus`,
  dateHelpers, `groupTasksBySection`) i mrtav `focusTaskId` state.
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.32s).
- Sledeće: auth/login ekrani i modal/overlay render blokovi — cilj < ~400.

## 23.12.2026 — Faza 4 (nast): korak 8 — auth sloj (1107 linija)
- **`src/features/auth/useAuthSession.ts`** — auth sesija iz App-a: `currentUser`/`authLoading`/`authReady`
  state, `onAuthStateChanged` listener sa retencijom lokalne sesije (gost/lokalni), Google redirect resolve,
  `syncUserProfile` na login, `saveLocalAuthSession`. Uređaj (`getLocalAuthSession`) ostaje početno stanje.
- **App.tsx** (`1146 → 1107`): auth state + listener izvučeni; poller i House identitet efekti premešteni
  posle auth hooka (koriste currentUser/authReady); uklonjeni importi (auth, syncUserProfile,
  resolveGoogleRedirectResult, onAuthStateChanged, User tip).
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.23s).
- Sledeće: task filteri/memos (`useTaskFilters`) i render modali — cilj < ~400.

## 23.12.2026 — Faza 4 (nast): korak 7 — sync sloj (1146 linija)
- **`src/features/sync/useFirestoreSync.ts`** — ceo Firestore sync sloj iz App-a: real-time subscriptions
  (tasks/fitness/groups sa pending writes/delete overlay), one-shot non-critical fetch (categories,
  notifications, profile) + 5-min refresh, group tasks subscriptions, one-time migracije (tasks, fitness),
  polling fallback za tasks (5s pa 5 min), localStorage offline cache efekti (tasks/categories/email/profil/fitness).
- **App.tsx** (`1381 → 1146`, −235): sync blok (9 efekata) zamenjen jednim `useFirestoreSync({...})`
  pozivom iza `useAppNotifications`; obrisani unused firebase importi (10 funkcija).
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.37s).
- Sledeće: auth sloj (`useAuthSession`: onAuthStateChanged listener, Google redirect, local session) i
  ostali render blokovi.

## 23.12.2026 — Faza 4 (nast): korak 6 — shortcuts + reminder engine (1381 linija)
- **`src/features/tasks/useTaskShortcuts.ts`** — globalni keyboard listener (N novi task, / search,
  B bulk, D sort, 1–5 sub-view, Esc) izdvojen iz App efekta; deps sada osvežavaju listener kad se
  promeni `currentView`/`bulkMode`/`showShortcuts` (ranije `[]` — shortcut-i za tasks su radili samo
  ako je app startovao na tasks view).
- **`src/features/notifications/useReminderEngine.ts`** — deadline/reminder checker (25s interval,
  `reminderMinutesBefore` prozor, `logReminderEmail` + `reminderSent` markica).
- **App.tsx** (`1436 → 1381`): 2 efekta zamenjena hook pozivima, `haptic` import uklonjen.
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.67s).
- Sledeće: sync sloj (Firestore subscriptions/migracije/polling efekti) u `features/sync`.

## 23.12.2026 — Faza 4 (nast): izdvajanje App.tsx, korak 5 — nutrition (1436 linija)
- **`src/features/nutrition/useNutrition.ts`** — `mealEntries` + `nutritionTarget` (init iz localStorage,
  persist efekti), `addMealEntry` (id + createdAt), `deleteMealEntry`, `DEFAULT_NUTRITION_TARGET`.
- **`src/features/nutrition/NutritionView.tsx`** — legacy `#/meal` ruta (Meal Plan + MealPlanView lazy);
  pravi nutrition tab i dalje u FitnessView, deli isti hook.
- **App.tsx** (`1461 → 1436`): state/efekti/premestani u `useNutrition`, MEAL view → `<NutritionView/>`
  (sada sa pravim add/delete handlerima umesto praznih lambdi), FitnessView props direktno iz hooka;
  obrisani importi (MealEntry, DailyNutritionTarget, MealPlanView lazy).
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.35s).
- Sledeće: dalje izdvajanje App.tsx (efekti/subscriptions sync sloj, home render) ka cilju < ~400.

## 23.12.2026 — Faza 4 (nast): izdvajanje App.tsx, korak 4 — fitness (1461 linija)
- **`src/features/fitness/useFitness.ts`** — fitness sloj: `handleSaveFitnessEntry` (entry + updateFitnessStats
  + notification + Firestore sync sa pending writes tracking), `handleDeleteFitnessEntry` (local + pending
  delete), `handleFitnessOnboardingComplete` (profil + close + prelazak na fitness view), `handleSelectExercise`
  (ALL_EXERCISES lookup + preselect za ExerciseLogModal).
- **`src/features/fitness/FitnessView.tsx`** — pod-tabovi Dashboard · Trainer · Nutrition (FitnessDashboard /
  onboarding CTA, TrainerDashboard sa onLogExercise → preselect ili custom exercise, MealPlanView); lazy
  pod-komponente unutar view-a.
- **App.tsx** (`1578 → 1461`): fitness handleri izvučeni u `useFitness`, fitness render blok zamenjen sa
  `<Suspense><FitnessView .../></Suspense>`; obrisani importi (FitnessDashboard/TrainerDashboard lazy,
  `updateFitnessStats`, `ALL_EXERCISES`, `deleteUserFitnessEntryFromFirestore`, ikone Dumbbell/Apple).
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.51s).
- Sledeći korak: `nutrition` (mealEntries/nutritionTarget + MEAL/REWARDS view). Cilj: App.tsx < ~400.

## 23.12.2026 — Faza 4 (nast): izdvajanje App.tsx, korak 3 — tasks (1578 linija)
- **`src/features/tasks/useTasks.ts`** — hook za task sloj: svih 23 `handle*` funkcije (toggle complete
  + recurring next due, save/delete + Firestore sync + pending queues, clear completed, bulk mode/select/
  complete/delete/priority, toggle important, duplicate, change priority, toggle subtask, move quadrant,
  quick add, move task (Kanban), start/stop timer + time entries, use template).
- **`src/features/tasks/TasksView.tsx`** — view komponenta (sub-tabovi Lista/Kanban/Kalendar/Matrica/Grupe,
  filteri, sortiranje, group-by date/priority/category/none, bulk toolbar, keyboard shortcuts panel,
  stats/templates panel, empty state); lazy pod-komponente unutar view-a (KanbanBoard, FullCalendar,
  TaskStats, TaskTemplates, EisenhowerMatrix, GroupsManager, GroupTasksView).
- **App.tsx** (`2536 → 1578`, −958): task handleri izvučeni u `useTasks` hook, tasks render blok zamenjen
  sa `<Suspense><TasksView .../></Suspense>`; obrisani unused importi (`TaskCard`, `QuickAddBar`,
  `calculateNextDueDate`, `getRecurringLabel`, `deleteUserTaskFromFirestore`, `RecurringType`,
  ~25 lucide ikona, 7 lazy importa koji su prešli u TasksView); mrtav `focusTaskId` uklonjen.
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.25s).
- Sledeći koraci: `fitness` → `nutrition`. Cilj: App.tsx < ~400.

## 23.12.2026 — Faza 4 (nast): izdvajanje App.tsx, korak 2 — settings (2536 linija)
- **`src/features/settings/useSettings.ts`** — hook za settings sloj: **tema** (dark/light init iz
  storage/system + sistemski listener + document-class efekat + `toggleTheme`), **logout** (fbSignOut +
  clearLocalAuthSession + reset stanja), **backup export/import** (novi `doit.backup` format sa
  validacijom + stari format za Firestore), **PDF izvoz** (zadaci/fitnes), **calendar sync**
  (`syncAllTasks` + `calendarSyncing`), **clear data** (localStorage ključevi + reset), **delete account**.
- **App.tsx** (`2718 → 2536`, −182): theme state + 2 efekta + 8 `handle*` funkcije + `calendarSyncing`
  izvučeni; `Settings`/`AuthModal`/`Navbar` props preko `settings.*`; čišćeni importi (pdfExport,
  calendarSync, core/backup, deleteUserAccount, saveUserCategoryToFirestore, clearLocalAuthSession,
  fbSignOut).
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (9.13s).
- Sledeći koraci: `tasks` (CRUD + Firestore sync + TasksView render) → `fitness` → `nutrition`. Cilj: App.tsx < ~400.

## 23.12.2026 — Faza 4 (nast): izdvajanje App.tsx, korak 1 — notifications (2718 linija)
- **`src/features/notifications/useAppNotifications.ts`** — hook za ceo notification sloj: toasts
  (`activeToasts`, auto-dismiss 4.5s), notification center (`appNotifications`), email logovi,
  Firestore sync (`saveUserNotificationToFirestore`/`markAllNotificationsRead`/`clearAll`/`deleteSingle`),
  sistemski push (`initPushNotifications`, `showLocalNotification`, `requestPushToFirestore` za urgent),
  online/offline detekcija sa toast-ovima, `handleToastAction` (open_matrix/open_calendar/view_task).
- **Notification engine:** dodat `logEmailReminder(task, email)` — verzija `dispatchEmailReminder` koja
  ažurira logove **bez** sporednog push-a u notification center (App reminder polling više ne duplira
  notifikacije). App poziva `logReminderEmail(task)` iz polling-a.
- **App.tsx:** ~116 linija skraćenih (`2834 → 2718`): 4 state-a (logs, notifs, toasts, isOnline), 2
  efekta (permission/push init, online/offline), 6 `handle*` funkcije, `handleLogout`/`handleClearData`
  koriste `notifications.clearNotifications()`, `loadNonCritical` koristi `hydrateAppNotifications`.
  Importi očišćeni (pushNotifications/backgroundNotifier/firebase notifs transporteri).
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ **104/104** · `npm run build` ✅ (7.78s).
- **APK na A71:** instaliran preko kabla (`R58N34WBKMF`, SM-S901E) — `adb install -r` ✅; S22 Ultra i dalje čeka wireless ADB.
- **Provera na A71:** `doit.app` pokrenut (Home/Kuća — „Dobro veče, Stefan", 100% dnevni cilj, FAB skratiojevi, tabovi ▲Home/▼Zadaci/Fitness/Settings na dnu); `dumpsys top` → app renderovan (1080×2400); logcat bez crash-ova ni JS grešaka; screenshot potvrđuje UI.
- **Android Studio:** ne treba — ADB (platform-tools) pokriva install/logcat/screenshot/shell; A71 je fizički debug device.
- Sledeći koraci: `settings` (logout/export/clear/PDF/calendar sync), `tasks` (CRUD + Firestore sync), `fitness`, `nutrition`. Cilj: App.tsx < ~400.

## 23.12.2026 — Faza 4 (hash router) + Faza 5 (CSP)
- **Router + back interceptor (Faza 4, prvi deo):** `src/core/router.ts` — `VIEW_ROUTES` (12 view-ova),
  `viewToRoute`/`routeToView` (ignoriše query string), `hashPath`, `isKnownHash`, `navigate`/`navigateView`
  (replaceState za tabove), `listenPopstate`, `ensureHistoryEntry`.
  `App.tsx`: `currentView` init iz hash-a (prioritet nad `doit_current_view`); hash se upisuje na svaku
  promenu view-a; `popstate` (Android back) vraća view iz hash-a umesto da zatvori app.
  Testovi: `tests/router.test.ts` (7) → **104/104**.
- **CSP (Faza 5):** `vite.config.ts` plugin `doit-csp` (`apply: 'build'`, `transformIndexHtml`) ubacuje
  CSP `<meta>` u `dist/index.html` (`head-prepend`). `script-src 'self'` → inline SW registracija
  premeštena iz `index.html` u `src/main.tsx`. `connect-src`: Firebase Auth/Firestore, Calendar
  (www.googleapis.com), Gemini, EmailJS; `img-src`: Unsplash + `*.googleusercontent.com`;
  `style-src`/`font-src`: Google Fonts; `frame-src`: `doit-80b61.firebaseapp.com` + accounts.google.com.
  U dev-u se CSP ne ubacuje (React Refresh preamble je inline).
- **Audit:** `AndroidManifest.xml` — samo `INTERNET` ✅. Eksterni hostovi: generativelanguage.googleapis.com,
  www.googleapis.com, images.unsplash.com, fonts.googleapis.com/gstatic.com, api.emailjs.com.
- **Provera:** `tsc --noEmit` ✅ · `npm test` ✅ 104/104 · `npm run build` ✅ (CSP meta u dist-u, charset
  na 829 B < 1024, 0 inline skripti) · `cap sync` + `assembleDebug` ✅ → APK 8.84 MB
  (telefon nije bio konektovan na ADB, instalacija čeka).
- Sledeće: Faza 4 (nast) — izdvajanje `App.tsx` sekcija u `src/features/*`; Faza 2 (nast) — tokens.css,
  `:focus-visible`, `prefers-reduced-motion`, 48px; opciono self-host fontova.

## 22.12.2026 — Implementirano po ugledu na LifeOS (Faze 1–3 + Study modul)
- **Testovi + CI (Faza 1):** `tests/` pokrenuto preko `node --test` + `tsx` (`npm test`),
  8 test fajlova + `tests/helpers/memory-storage.ts`; **97 testova, 0 padova**.
  Workflow-ovi: `.github/workflows/ci.yml` (lint → test → build → artifact) i
  `.github/workflows/android-debug.yml` (JDK 21, `assembleDebug`, artifact `doit-debug-apk`).
- **Bug popravljen:** `DAN` u `src/house/dates.ts` bio je obrnut u odnosu na `weekday` (0 = ponedeljak)
  → izbor "Nedelja" u formi za kućni zadatak zapravo je značio ponedeljak. Testovi su to uhvatili.
- **`src/core/`** (uzor LifeOS): `eventBus.ts` (tipiziran), `storage.ts` (registry ključeva,
  per-user namespace, verzionisana šema + migracije), `backup.ts` (export/validacija/restore + download).
- **NOVI Study modul** `src/features/study/`: `types.ts`, `service.ts` (čista logika + store + akcije),
  `useStudy.ts`, `StudyView.tsx` — Danas · Fokus (Pomodoro) · Predmeti · Istorija · Ciljevi.
  Tajmer je timestamp-based (preživlava reload i pozadinu).
- **Integracija:** `ViewMode += 'study'`; lazy render u `App.tsx`; Navbar tab (desktop),
  MobileNav FAB akcija, HomeScreen prečica.
- **Backup u app:** `handleExportData` sad izvozi sve `doit*` ključeve (Kuće, Study, fitnes, ishrana);
  `handleImportData` validira pa obnavlja lokalno (radi i za gosta), stari format i dalje podržan;
  `alert()` zamenjen aplikacionim notifikacijama.
- **Provera:** `npm run lint` ✅ · `npm run build` ✅ (StudyView 26 kB lazy chunk) · `npm test` ✅ 97/97.
- Plan i status: `docs/LIFEOS-PLAN.md`. Sledeće: tokens/focus-visible/reduced-motion (Faza 2),
  izdvajanje `App.tsx` u `features/` + Android back interceptor (Faza 4), CSP (Faza 5).

## 22.12.2026 — LifeOS (sahillmeer) kao uzor: analiza repoa
- Stefan poslao `github.com/sahillmeer/LifeOS` kao repo po kome želi da se ugledamo. Kloniran u `%TEMP%\opencode\LifeOS-ref` radi pregleda.
- **Šta je LifeOS:** offline-first Android productivity app, MIT licenca, 4 commita, ~6 zvezdica. Stack: **vanilla HTML/CSS/ES moduli (bez build koraka, bez frameworka)**, IndexedDB, Capacitor 9, service worker/PWA.
- **Topologija:**
  - `www/src/core/` — `db.js` (promise wrapper nad IndexedDB), `migrations.js` (verzionisane migracije, `STORE_NAMES`), `event-bus.js`, `registry.js` (modul deskriptori), `router.js` (hash router + back interceptor stack za Android dugme), `platform.js` (Capacitor plugin bridge + fallback na browser), `backup.js` (validacija/eksport/uvoz JSON bekapa svih storeova).
  - `www/src/shared/` — UI primitivi (`bottom-sheet`, `dialog`, `toast`, `empty-state`, `icon`) i utils (`dom`, `date`, `format`, `id`).
  - `www/src/modules/<feature>/` — `index.js` (route lifecycle + `*ModuleMeta`), `service.js` (čista logika + IndexedDB, bez DOM-a), `view.js` (samo DOM, koristi shared/ui). Moduli: dashboard, tasks, habits, study, goals, notes, analytics, settings.
  - `www/src/shell/` — `app-shell.js` (top bar, FAB, 4 primarna taba + "More" sheet, theme sync sa system bars), `backup-sheet.js`, `placeholder-view.js`.
  - `www/styles/` — `tokens.css` (dark-first token sistem + light tema preko `[data-theme='light']`), `base.css`, `layout.css`, `components.css`.
  - `tests/` — `node --test`, `fake-idb` helper, po jedan test fajl za svaki modul i core.
- **Privremene odlike:** Android manifest **bez ijedne dozvole** (nema INTERNET); CSP u `index.html` strogo `self`; bez CDN-ova, sve lokalno; touch target min 48px; focus trap u sheetovima; `prefers-reduced-motion`; JSDoc svuda; CI `.github/workflows/android-debug.yml` (npm ci → test → node --check → cap sync → JDK 21 → assembleDebug → artifact APK).
- **Pitanje za dalje:** šta od ovoga želi da primenimo na DoIT (arhitektura / dizajn-tokeni / offline + lokalni backup / testovi + CI / sve) — čeka se Stefanov odgovor.
