# DoIT — Task, Fitness & Home Suite

Jedna aplikacija za sve obaveze: **lični zadaci, fitnes, ishrana — i kuća** (zadaci po smeni, lista za kupovinu, deljeni troškovi, bodovi).

> Primarno: **prava aplikacija** (Android preko Capacitora). Web build postoji kao laka dostupna varijanta (vercel.json), ne kao pun PWA poduhvat.

## Release za korisnike (Android)

- **Preuzimanje:** [github.com/Puzderliski01/doit-app/releases/latest](https://github.com/Puzderliski01/doit-app/releases/latest) → `doit.apk` (direktan link: <https://github.com/Puzderliski01/doit-app/releases/latest/download/doit.apk>)
- **Objavljivanje:** `git tag vX.Y.Z && git push origin vX.Y.Z` → GitHub Actions „Release Android APK" potpiše release APK iz GitHub secrets i napravi release
- **Priprema (keystore, secrets, verzija, napomene):** [`docs/RELEASE.md`](docs/RELEASE.md)

## Pokretanje

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # produkcijski build (web)
npm run lint       # TypeScript provera
```

### Android (prava app)

```bash
npm run android:apk    # build + Cap sync + gradlew assembleDebug
```

- Zahteva **Java 21+** (Capacitor 8). Ako sistemski `JAVA_HOME` kaže na stariju verziju, reši u `~\.gradle\gradle.properties`: `org.gradle.java.home=C:/Program Files/Android/Android Studio/jbr`
- Rezultat: `android\app\build\outputs\apk\debug\app-debug.apk` — prebaci na telefon i instaliraj (debug varijanta, ne treba Google Play)

### iOS (macOS + Xcode)

```bash
npm run ios:sync    # build + cap sync ios (osveži ios/App/App/public + Package.swift)
npm run ios:open    # otvara Xcode workspace (potpis → Run)
```

- Scaffold `ios/` je u git-u (Capacitor 8, Swift Package Manager — nema CocoaPods koraka)
- Widget i app shortcuts su Android-only; native podsetnici i offline queue rade i na iOS-u
- Detalji, ograničenja i checklist za ručnu proveru: [`docs/IOS-BUILD.md`](docs/IOS-BUILD.md)

## Struktura

```
src/
  App.tsx           — glavni pogledi (home, tasks, house, fitness, settings...)
  main.tsx          — tačka ulaska (ErrorBoundary → HouseProvider → App)
  types.ts          — glavni tipovi aplikacije
  i18n.ts           — 10 jezika
  firebase.ts       — auth + Firestore sinhronizacija
  house/            — NOVO: "Kuća" modul (deljeni dom)
    types.ts        — kuća, članovi, zadaci (rotacija), smene, pasus, lista, troškovi
    dates.ts        — nedelje, rotacije, dodeljivanje smena, formatiranje (sr-Latn-RS)
    seed.ts         — demo kuća "Stan na Vračaru"
    store.tsx       — HouseProvider (localStorage per-user + cloud sync, "u kupovini sam" istek 2h)
    cloud.ts        — Firestore sync: `houses` kolekcija, realtime pretplata, pozivni kod
    HouseView.tsx   — 4 pod-tab: Danas · Zadaci · Lista · Kuća
  components/       — UI komponente (Navbar, MobileNav, TaskCard, FitnessDashboard...)
  utils/            — pomoćne funkcije (storage, notifikacije, AI, PDF...)
```

## Kuća modul (porodica, cimeri, stan)

Deljena kuća za 3–5 ljudi: **zadaci po smeni, lista za kupovinu, deljeni troškovi i bodovi** — bez haosa u grupnom četu.

- **Danas** — tvoji zadaci za danas, šta rade ostali, brzo dodavanje na listu
- **Zadaci** — nedeljna rotacija (nedeljno / dvonedeljno / svaki dan), završavanje, **pasus** (odmor preskače smene), pregled rotacije
- **Lista** — deljena lista za kupovinu, "U kupovini sam" (traje 2h), kupljeno/vrati
- **Kuća** — pozivni kod, deljeni troškovi sa pairwise dugovanjima, bodovi i "šef kuće"

### Sinhronizacija (cloud)

Kao prijavljeni korisnik kuća živi u Firestore-u (`houses` kolekcija) — sve promene stižu u **realnom vremenu** svim članovima. U Kuća pod-tabu:

- **Napravi novu kuću** — dobijaš pozivni kod (6 znakova) koji pošalješ ukućanima
- **Pridruži se** — upiši njihov kod i automatski postaješ član
- **Napusti kuću** — poslednji član koji izađe briše kuću iz clouda

Bez naloga (guest mode) kuća radi lokalno (demo "Stan na Vračaru": Ana 🦩, Marko 🐻, Jelena 🐱) — localStorage samo na tom uređaju.

> Detaljan spec: `docs/HOUSE-SPEC.md` (izvornik: `archive/Project BetterMe/SPEC-MVP.md`)

## Napomene

- Iznosi se čuvaju kao **ceo broj dinara** (nikad float), formatiraju sa `Intl.NumberFormat('sr-Latn-RS')`
- Kuća modul: lokal je `sr-Latn-RS` (latinica)
- Git repo: ovaj projekat (ranije u podfolderu `DoIT/`) — remote: `github.com/Puzderliski01/doit-app`
- Stari Next.js prototip "Naša kuća" sačuvan je u `archive/` (ne kompajlija se, ne ulazi u build)

## Licenca

Sva prava zadržana — vidi [`LICENSE`](LICENSE). Izvorni kod je javan radi uvida; korišćenje, kopiranje, izmena i distribucija van GitHub Terms of Service nisu dozvoljeni bez pisane dozvole autora.
