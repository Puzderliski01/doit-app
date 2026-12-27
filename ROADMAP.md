# DoIT — Vizija i Roadmap

> **Vizija:** DoIT = lični operativni sistem za život. Zadaci, fitnes, ishrana i kuća — jedna aplikacija, jedan nalog, sve sinhronizovano.

## Gde smo danas (v3.0)

- **Zadaci** — kategorije, prioritetni matriks, kanban, kalendar, ponavljajući zadaci, grupe sa join kodom
- **Study (novo)** — predmeti, sesije učenja sa tajmerom (timestamp-based, preživljava reload),
  dnevni/nedeljni ciljevi, istorija po danu + **Fokus/Pomodoro** (faze, ciklusi, pauze)
- **Fitnes** — rutine, log vežbi, XP/rangovi, dostignuća, leaderboard
- **Ishrana** — meal plan, makroi
- **AI** — Gemini integracija (breakdown, uvidi)
- **Kuća (novo)** — zadaci po smeni sa rotacijom, pasus, deljena lista za kupovinu, deljeni troškovi (pairwise dugovanja), bodovi i "šef kuće"; **cloud sync gotov** (Firestore `houses`, realtime, pozivni kod)
- **Platforma** — Android (Capacitor) kao primarna app + laki web build (Vercel) kao dostupna varijanta
- **Sync** — Firebase Auth + Firestore, guest mode, 10 jezika, dark/light

---

## Faza 1 — Kuća v1.5: pravi cloud (2–3 nedelje)

1. ~~**Firestore kolekcija `houses`**~~ ✅ — ceo `HouseState` kao dokument, realtime `onSnapshot` (`src/house/cloud.ts` + `store.tsx`), debounce upis, LWW po dokumentu
2. ~~**Pravi članovi**~~ ✅ — pozivni kod (6 znakova, bez zamenjivih), pridruživanje sa DoIT naloga, ime/emoji iz profila; kuća se otkriva po `memberUids` nakon login-a na drugom uređaju; "napusti kuću" (poslednji član briše dokument). E2E testirano: 2 naloga, realtime sync kroz server.
3. ~~**Notifikacije**~~ ✅ (27.12.2026) — „tvoj red za iznošenje smeća", „Ana je na pasusu", „Marko je u marketu": `src/house/notify.ts` (čista logika + per-user dedupe), `useHouseNotifications` hook (state + 30s tick + visibilitychange), `NotificationType 'house'` + toast akcija `open_house` (vodi u Kuću), `Home` ikona + filter u Notification Center-u.
4. ~~**Sklapanje sa grupama**~~ ✅ (27.12.2026) — "kuća" = grupa sa tipom `house`; cloud kuća (`houses/{houseId}`) ostaje izvor istine, a `groups/{houseId}` je ogledalo (`type: 'house'`, `houseId`) koje čuva postojeća `Group`/`GroupTask` infrastruktura. Čista logika u `src/groups/houseGroup.ts` (mapiranje host→admin, članovi + emoji, `buildHouseGroupDoc`, `houseGroupNeedsSync`, `groupMemberToHouseMember`); `src/house/cloud.ts` sinhronizuje ogledalo na create/join/leave/push/discovery (i prvi snapshot za stare kuće preko `store.tsx`), `src/firebase.ts` čuva `houses/{houseId}` kroz `joinGroup`/`leaveGroup` i ne menja kod kuće u `refreshGroupJoinCode`. UI: `GroupsManager` (Kuća badge, „Otvori kuću" → tab Kuća, „Zadaci" → `GroupTasksView`, napuštanje ide kroz `leaveHouse`, tip Grupa/Kuća u formi, Kuća onemogućena ako već ima kuću, join kod prvo pokušava kuću); `GroupTasksView` za kuću prikazuje današnju rotaciju iz `useHouse()` (complete/uncomplete smene, pasus) + obične group taskove + dugme „Kuća". Testovi: `tests/house-group.test.ts` (+13) → **166/166**; `tsc --noEmit` ✅, `npm run build` ✅ (9.56s), browser smoke ✅ (badge, dugmad, toggle, join-first, create-as-house).
5. ~~**Izveštaj troškova**~~ ✅ (27.12.2026) — mesečni pregled „ko je koliko platio": `src/house/report.ts` (čista logika: `expenseMonths`, `reportMonths`, `defaultReportMonth`, `monthlyExpenseReport` — platio / deo / saldo po članu, zaokruživanje kao u `pairwiseDebts`), `exportHouseExpensesPDF` u `src/utils/pdfExport.ts` (tabela po članu, troškovi, raskusuravanja, footer; transliteracija za standardni PDF font), kartica „Izveštaj troškova" u `HouseView` (izbor meseca + pregled + PDF). Usput popravljen `pdfExport` na `jspdf-autotable` v5 API (`autoTable(doc, ...)`) — i Tasks/Fitness PDF izvoz je ranije pucao na `doc.autoTable is not a function`.

**Kriterijum uspeha:** dva telefona, ista kuća, lista se menja u realnom vremenu. ✅ (ispunjeno — E2E test sa 2 naloga)

## Faza 2 — Povezivanje modula (2 nedelje)

DoIT moduli su sada ostrva. Vrednost dolazi iz spajanja.

- ~~**Zadaci ↔ Kuća**~~ ✅ (27.12.2026) — kućne smene se pojavljuju u glavnoj listi kao virtualni zadaci (`src/house/taskBridge.ts`: `houseTasksForDay`, `isHouseTask`, `houseTaskId`; `house:<taskId>:<key>`), badge „Kuća" u `TaskCard` (bez edit/delete/priority/star akcija, swipe-delete onemogućen), čekiranje rutuje u `completeShift`/`uncompleteShift` preko `useTasks.onToggleHouseTask`, bulk complete radi za kućne a bulk delete ih preskače, chip „Kućne" u `TasksView` (profil `showHouseTasksInList`, default `true`). Testovi: `tests/house-task-bridge.test.ts` (+10) → **176/176**; `tsc --noEmit` ✅ · `npm run build` ✅ (12.19s) · browser smoke ✅ (toggle, checkbox → shift done/open, reload perzistencija, bez console grešaka).
- ~~**Zadaci ↔ Fitnes**~~ ✅ (27.12.2026) — svaka završena kućna smena donosi **10 fitnes XP** (izvedeno deterministički iz `HouseState.shifts`, bez mutacije profila — undo/reload/cloud sync tačni sami po sebi): `src/house/xpBridge.ts` (`HOUSE_SHIFT_XP`, `houseXPFor`, `houseXPSummary`, `withHouseXP`, `unifiedProfile`); `App.tsx` računa `houseSummary` memo i šalje kroz `AppShell → AppWorkspace` do `HomeScreen`/`FitnessView`/`Leaderboard`; `FitnessDashboard` — hero kartica `ukupan XP = trening + kuća`, nova „Unified Profile" kartica (Total XP, House points, Shifts done, breakdown), rang/progres/achievements/rank-ladder iz zbirnog XP-a; `HomeScreen` rank pill i `Leaderboard` (ukupan XP, rang, progres, `+XP iz kuće`) iz zbirnog XP-a; `HouseView` napomena „10 bodova + 10 fitnes XP"; toast „🏠 Kućna smena završena · +10 XP" pri čekiranju kućnog zadatka iz liste. Testovi: `tests/house-xp-bridge.test.ts` (+11) → **187/187**; `tsc --noEmit` ✅ · `npm run build` ✅ (8.96s) · browser smoke ✅ (guest: 4 smene = 40 XP / 30 bodova meseca, checkbox → 50 XP / 40 bodova + toast, uncheck → 40/30, rank threshold 490+40=530 → Weak Rookie I, Home pill tooltip `40 XP (0 trening + 40 kuća)`, bez console grešaka).
- ~~**Ishrana ↔ Lista**~~ ✅ (27.12.2026) — nedeljni plan ishrane (namirnice po danima, PON–NED, IDB `doit_meal_week_plan`) automatski pravi stavke kućne liste za kupovinu: `src/house/shoppingBridge.ts` (`WeekPlan`, `toggleFoodOnDay`, `planShoppingItems` spaja iste namirnice kroz dane → „Jaja (pon, sre)", `dayPreviewLines` — „Za ponedeljak treba: …" u akuzativu, `nextShoppingListNames` preskače već `needed` a ignoriše `bought`, `shoppingBaseName`, `shoppingNamesForAIPlan`, `makeCustomPlannedFood`, `currentDayIndex`); `HouseCtx.addListItems(names)` u `src/house/store.tsx` (jedan batch update + cloud push, dedupe provera pri upisu); `MealPlanView` — kartica „Nedeljni plan ishrane" (tabovi PON–NED sa brojem, chips izabranog dana, custom unos, 15 `COMMON_FOODS` toggle chips, preview po danima, „Dodaj u listu za kupovinu (N)" sa inline potvrdom) + „Dodaj sastojke u listu za kupovinu (N)" u AI plan panelu; wiring `App.tsx` `handleAddShoppingItems` (toast `house` → `open_house`) → `AppShell` → `AppWorkspace` → `FitnessView`/`NutritionView` → `MealPlanView`; `STORAGE_KEYS.WEEK_PLAN`/`loadWeekPlan`/`saveWeekPlan` + `isIdbDataKey`/`clearLocalData`. Testovi: `tests/house-shopping-bridge.test.ts` (+15) i `tests/localData.test.ts` (+1) → **203/203**; `tsc --noEmit` ✅ · `npm run build` ✅ (20.45s) · browser smoke ✅ (plan PON/SRE → preview, push 3 stavke bez duplikata „Jaja", toast, Kuća → Lista 7 stavki, reload čuva plan, bez console grešaka).
- ~~**Kalendar**~~ ✅ (27.12.2026) — jedinstvena vremenska linija za sva tri izvora: `src/house/calendarBridge.ts` (`CALENDAR_SOURCES` task/house/workout, labele i boje `#c6a667`/`#7f9c78`/`#6e8ca0`, `CalendarEvent`, `dayKeyOf` — prvih 10 znakova ISO datuma kao ostatak app-a, `timeOf`, `taskEvents`, `houseEventsForRange` — dan po dan `assignmentsOn`, preskače `skipped`/nedodeljene, cap 400 dana, emoji/ime člana, `workoutEvents`, `workoutSummary` → „3 sets · 1760 kg", `buildCalendarEvents` spaja i sortira dan → vreme (bez vremena na kraju) → izvor (task, house, workout) → naslov, `eventsByDay`, `sourceCounts`, `filterBySources`); `FullCalendar` prepisan — source filter chips („All · N", „Tasks · N", „House · N", „Workouts · N" sa bojom i mesečnim brojem), tačkice u mreži obojene po izvoru (do 4, završeni 40% opacity), panel izabranog dana sa redovima: zadatak (checkbox `onToggleComplete`, prioritet, vreme, pill Task, klik → edit), kućna smena (checkbox → `completeShift`/`uncompleteShift`, emoji + ime, vreme, pill House), trening (Dumbbell, `workoutSummary`, pill Workout), header „N event(s)" i „No events scheduled"; `TasksView` dobio `workouts` prop i `useHouse()` complete/uncomplete, `AppWorkspace` prosleđuje `fitnessEntries` na oba `<TasksView>` mesta. Testovi: `tests/house-calendar-bridge.test.ts` (+17) → **220/220**; `tsc --noEmit` ✅ · `npm run build` ✅ (28.66s) · browser smoke ✅ (guest: chips All 45 / Tasks 2 / House 42 / Workouts 1, tačkice zlatna/zelena/plava, panel 27.12. — „Pregledati izveštaj" 15:30 TASK, „Pranje sudova" 🦩 Ana 20:00 HOUSE, „Bench Press" 3 sets · 1760 kg WORKOUT; house checkbox → shift open→done u `doit_house_v1`, task checkbox → completed; filter chips sklanjaju izvore i brojeve, All vraća sve; dan 29.12. → „Pozvati majstora" 11:00 TASK + „Pranje sudova" 🐱 Jelena 20:00 HOUSE; bez console grešaka).
- ~~**Jedinstveni achievement-i**~~ ✅ (27.12.2026) — jedan katalog za sve module: `src/house/achievementBridge.ts` (čista logika) — fitness `ACHIEVEMENTS` (22) + `HOUSE_ACHIEVEMENTS` (6: Helping Hand 🧹 1 smena, Good Housemate 🏡 10, House Keeper 🧽 50, House Legend 🏆 100, Clean Week 📅 7 dana bez izgubljene smene, House Chief 👑 šef meseca) + `TASK_ACHIEVEMENTS` (4: First Check ✅ 1, Task Tackler 📝 10, Task Master 🗂️ 50, Task Centurion 🎯 100), `UNIFIED_ACHIEVEMENTS` (32), `ACHIEVEMENT_SOURCES`/`_LABEL`/`_COLOR` (`fitness #c6a667`, `house #7f9c78`, `tasks #6e8ca0`), `houseShiftsDoneBy` (done + completedBy + completedAt), `houseMonthScores` (10 bodova po smeni u tekućem mesecu), `houseChiefMonths` (meseci u kojima je član jedini lider sa >0 bodova), `bestHouseShiftStreak` (čist dan = bar jedna njegova smena i sve njegove smene `done`; sken od najranije done smene do danas, cap `MAX_STREAK_LOOKBACK_DAYS = 400`), `houseAchievements`, `completedTasksCount`, `evaluateUnifiedAchievements({ stats, house?, tasks?, now?, memberId? })` → `items`/`unlocked`/`locked`/`unlockedCount`/`totalCount`/`bySource`; fitness progres iz `FitnessStats` (consistency/streak/volume/strength/milestone, „100 treninga" = `workouts-100` Centurion). `FitnessDashboard` — Awards tab: ukupan `unlockedCount/totalCount`, source filter chips („All · N", „Fitness · N", „House · N", „Tasks · N" sa bojom), otključani grid sa labelom izvora, zaključani redovi sa progres barom u boji izvora i `progress/requirement`; `useHouse()` za `HouseState` + `tasks` prop. `FitnessView`/`AppWorkspace` prosleđuju `tasks`. `HouseView` — kartica „Dostignuća kuće" (6 house achievement-a za aktivnog člana: ✓ ili progres + zeleni bar). Testovi: `tests/house-achievements.test.ts` (+24) → **244/244**; `tsc --noEmit` ✅ · `npm run build` ✅ (12.38s) · browser smoke ✅ (guest: Awards — All 3/32, Fitness 0/22, House 2/6, Tasks 1/4; chips filtriraju listu i brojeve, house barovi 50%/10%/5%/14.29%, tasks 10%/2%/1%; HouseView „Dostignuća kuće" 2/6 — Helping Hand ✓, House Chief ✓, Good Housemate 5/10, House Keeper 5/50, House Legend 5/100, Clean Week 1/7; bez console grešaka osim `navigator.vibrate` upozorenja).

## Faza 3 — Mobilni experience (2–3 nedelje)

Primarna app zaslužuje primarni tretman:

- ~~**Push notifikacije**~~ ✅ (28.12.2026) — native **Capacitor Local Notifications** (`@capacitor/local-notifications@8.3.2`) — sistemski podsetnici za rokove zadataka i kućne smene koji stižu i kad app nije otvoren, bez FCM/`google-services.json` zavisnosti. Čista logika: `src/features/notifications/nativeSchedule.ts` — `notificationId(key)` (FNV-1a 31-bit, stabilan ID), `formatDateTime`/`formatDay`, `parseHouseTime`, `taskReminders` (`dueDate - reminderMinutesBefore`, default 30 min, 0 validan; preskače `completed`/`reminderSent`/`houseTaskId`/nevalidan `dueDate`/`at <= now`), `houseReminders` (dan po dan od danas do `HOUSE_LOOKAHEAD_DAYS = 7`, samo `assigneeId === memberId`, `status === 'open'`, `time - HOUSE_REMINDER_LEAD_MINUTES = 15 min`), `buildNativeReminders` (spaja, sortira po vremenu pa ključu, dedupe po ID-u, cap `MAX_NATIVE_REMINDERS = 40`), `planNativeSync` (`toCancel` stale / `toSchedule` novi / `toUpdate` postojeći po ID-u), `parseReminderExtra`. Bridge: `src/utils/nativeNotifications.ts` — `isNativeRemindersSupported` (samo android/ios, web no-op), preferenca `doit_native_reminders_enabled` (default uključeno), permission `check`/`request` (`doit_native_notifications_asked`), channel `doit-reminders` (`importance: 4`, `lightColor: '#c6a667'`, `vibration`), `syncNativeReminders` (inexact alarm `isExactNotification: false` + `allowWhileIdle` — bez „Alarms & reminders" sistemskog prompta; cancel/schedule/update po planu; summary u `doit_native_sync_v1` + event `doit-native-sync`), `enableNativeReminders`/`disableNativeReminders` (disable otkazuje sve pending), `sendTestNativeReminder` (~5s), `onNativeNotificationTap` (`localNotificationActionPerformed` → validiran `extra`). Hook: `src/features/notifications/useNativeReminders.ts` — App-level: debounced sync 1.2s na promenu `tasks`/kuće, jednokratni permission prompt, tap → otvori zadatak (edit modal) ili Kuću, resync na `visibilitychange`/`online`/Settings toggle. UI: `src/components/NativeReminderSettings.tsx` — kartica u Settings → Notifications (toggle, permission badge, broj zakazanih + vreme sync-a, „Pošalji test (~5s)"), renderuje se samo na native. Wiring: `App.tsx` (`useNativeReminders` sa `onOpenTask`/`onOpenHouse`), `Settings.tsx`. Testovi: `tests/native-reminders.test.ts` (+27) → **271/271**; `tsc --noEmit` ✅ · `npm run build` ✅ (13.55s) · `npx cap sync android` ✅ (pronađen 1 plugin) · `gradlew assembleDebug` ✅ (BUILD SUCCESSFUL 1m 57s, APK 8.6 MB, merged manifest sadrži `POST_NOTIFICATIONS`/`RECEIVE_BOOT_COMPLETED`/`WAKE_LOCK`/`SCHEDULE_EXACT_ALARM` + plugin receptore) · browser smoke ✅ (web: app i Settings se učitavaju, Notifications sekcija se otvara, web push toggle prisutan, native kartica odsutna na web-u, bez console grešaka). APK install na telefon čeka priključen `adb` uređaj.
- **Home screen widget** — današnji zadaci + "u kupovini sam" dugme
- **Brze akcije** — dugme na duže pritiskanje → novi zadatak / skeniranje liste
- **Offline-first** — trenutno guest mode čuva lokalno; formalizovati queue pa se sinhronizuje po povratku online
- **iOS build** (Capacitor) — isti codebase

## Faza 4 — AI koji zaista pomaže (3 nedelje)

Gemini je već integrisan — ovo je dublja upotreba:

- **Nedeljni plan** — AI predlaže raspored zadataka (lični + kućni) na osnovu istorije
- **Pametni prioriteti** — matrics se popunjava sam na osnovu rokova i navika
- **Kuća coach** — "Ove nedelje Marko nije završio ništa — pošalji podsetnik?"
- **Fitnes plan** — prilagođen napretku, ne generički
- **Chatty uvidi** — "Kako mi je prošla nedelja?" → odgovor sa brojkama

## Faza 5 — Rast i platforma (tekuće)

- **Web kao laka varijanta** — trenutni pristup zadržati (Vercel build, bez teškog PWA-a); landing stranica sa "Preuzmi app" + "Otvori na webu"
- **Beta krug** — 10–20 porodica/cimeristva koji aktivno koriste Kuću; njihov feedback diktira Fazu 1
- **Freemium** — besplatno: zadaci + fitnes + 1 kuća; Pro: AI, više kuća/grupa, napredni izveštaji, widget paket
- **Analytics** — privatno, bez oglasa: šta se koristi, gde se napušta

---

## Kvalitet i infrastruktura (paralelno, nikad gotovo)

- Testovi — bar `house/dates.ts` (rotacija je čista logika, idealna za unit testove)
- CI — GitHub Actions: `tsc --noEmit` + build na svaki push
- Error tracking (Sentry) — da znaš kad nešto pukne na tuđem telefonu
- Čišćenje `App.tsx` (~2900 linija) — izvući view-ove u zasebne komponente

## Metrike uspeha

| Metrika | Cilj |
|---|---|
| Dnevni aktivni korisnici (WAU/MAU) | > 30% |
| Kuća: članovi po kući | ≥ 3 |
| Zadržavanje posle 30 dana | > 50% |
| Crash-free sessions | > 99.5% |

## Čega se NE držati

- Ne praviti još jedan To-Do app — diferencijacija je **kuća + fitnes u jednom**
- Ne dodavati nove module dok Faza 1 (notifikacije/sklapanje) i Faza 2 (povezivanje) ne budu gotove
- Ne graditi iOS/Android paralelno — Android prvi, iOS kad web bude stabilan
