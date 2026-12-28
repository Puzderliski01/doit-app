# DoIT — iOS build (Capacitor)

Isti web codebase kao Android (`dist/`), umotan u Capacitor 8 iOS shell.
Scaffold `ios/` je generisan sa `npx cap add ios` i **commituje se u git** (kao `android/`);
na macOS-u se samo otvori u Xcode-u, potpiše i pokrene. Na Windows-u nema Xcode build-a —
zato je provera na Windows-u ograničena na `tsc`, testove, web build i `npx cap sync ios`.

## Zahtevi (macOS)

- macOS 14+ sa **Xcode 16+** (Capacitor 8 Swift Package Manager build — nema CocoaPods koraka)
- Node 20+ i `npm install` u root-u
- Apple ID / Development Team u Xcode-u (Simulator ne traži potpis; uređaj traži)

## Koraci

```bash
npm install                 # instalira @capacitor/ios + @capacitor/local-notifications
npm run build               # Vite build → dist/
npx cap sync ios            # kopira dist u ios/App/App/public + osveži CapApp-SPM/Package.swift
npm run ios:open            # otvara ios/App/App.xcworkspace u Xcode-u
```

1. U Xcode-u izaberi target **App** → tab **Signing & Capabilities** → izaberi svoj Team
   (Bundle Identifier je `doit.app`; za lični build promeni npr. u `doit.app.<ime>`).
2. Izaberi Simulator (npr. iPhone 16) ili povezan iPhone → **Run** (`⌘R`).
3. CLI varijanta (bez Xcode GUI):

```bash
xcodebuild -workspace ios/App/App.xcworkspace -scheme App \
  -configuration Debug -destination 'generic/platform=iOS Simulator' build
```

Ako iz nekog razloga `ios/` ne postoji (npr. obrisan), regeneriši ga sa `npm run ios:add`.
Ne commit-uj `ios/App/App/public`, `ios/App/App/capacitor.config.json` i `config.xml` —
generiše ih `cap sync` i već su u `ios/.gitignore`.

## Šta radi na iOS-u

| Funkcija | iOS |
|---|---|
| Web app (zadaci, fitnes, ishrana, kuća, study, kalendar, AI) | ✅ isti `dist/`, WKWebView |
| Native podsetnici (rokovi + kućne smene) | ✅ `@capacitor/local-notifications` (isti bridge; `channelId`/`iconColor` se ignorišu, permission prompt je iOS standardni) |
| Offline-first queue | ✅ `localStorage` u WKWebView (`doit_offline_queue_v1_<uid>`) — perzistira između pokretanja |
| Guest mode / lokalni podaci | ✅ `localStorage` + IndexedDB |
| Home screen widget | ❌ Android-only (`DoitWidget` plugin + `AppWidgetProvider`); JS bridge je no-op (`getPlatform() === 'android'` guard) |
| App shortcuts (dugi pritisak) | ❌ Android-only (`res/xml/shortcuts.xml`); iOS ekvivalent su Quick Actions preko `UIApplicationShortcutItems` (nije u ovom krugu) |
| In-app status bar | iOS prikazuje sistemski status bar; `html.native-safe-area` pomera layout ispod notch-a/Dynamic Island-a (`--statusbar-total = env(safe-area-inset-top)`) |
| Firebase Auth | ⚠️ WKWebView origin je `capacitor://localhost` — Google popup/redirect zna da bude blokiran u ugrađenom WebView-u; email/lozinka radi; za Google prijavu na iOS-u treba native Google Sign-In plugin ili Safari ASWebAuthenticationSession (ručna provera na uređaju) |
| Service Worker (`/sw.js`) | WKWebView ga ne registruje na custom scheme-u; registracija je u `try/catch`, app radi bez njega |

## Ručna provera na macOS-u (kad bude pri ruci)

1. `npm run ios:sync && npm run ios:open`, potpiši, pokreni na Simulatoru.
2. Login ekran → „Continue as Guest" → Home se renderuje ispod status bara (bez preklapanja).
3. Settings → Notifications → uključi podsetnike → iOS permission prompt → „Send test" → notifikacija stiže za ~5 s.
4. Offline queue: Settings → Cloud Sync → „Queued Changes 0"; sa pravim nalogom isključi mrežu, napravi zadatak, uključi mrežu → queue se isprazni i stigne „Offline Queue Synced" toast.
5. Rotacija / dark-light tema / donja navigacija iznad home indicator-a (`safe-area-bottom`).
