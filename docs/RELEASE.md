# DoIT — GitHub Release (za korisnike)

Kako se pravi javni release:

```
git tag vX.Y.Z && git push origin vX.Y.Z
        │
        ▼
GitHub Actions „Release Android APK" (na tag v*)
  lint → testovi → web build (bez .env) → cap sync
  → dekodira google-services.json + release keystore iz GitHub secrets
  → assembleRelease potpisan iz GitHub secrets
  → gh release create sa asset-om `doit.apk`
        │
        ▼
https://github.com/Puzderliski01/doit-app/releases/latest
  → landing „Preuzmi app" skida APK direktno:
    https://github.com/Puzderliski01/doit-app/releases/latest/download/doit.apk
```

Repozitorijum je javan, pa je objavljeni release (koji nije draft/prerelease) odmah dostupan svima.

## 1. Release keystore (jednom, zauvek)

APK za korisnike mora biti potpisan **release** ključem (debug potpis nije za javnost). Keystore se pravi lokalno i **nikada se ne commituje** (`*.jks`, `*.keystore` i `android/app/release.keystore` su u `.gitignore`).

Na Windows PowerShell-u (Java 21 iz Android Studia):

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v `
  -keystore "$env:USERPROFILE\doit-release-key.jks" `
  -alias doit -keyalg RSA -keysize 2048 -validity 10000 `
  -storepass "TVOJA_JAKA_LOZINKA" -keypass "TVOJA_JAKA_LOZINKA" `
  -dname "CN=DoIT, OU=DoIT, O=DoIT, L=Beograd, C=RS"
```

- Sačuvaj **`.jks` fajl i lozinku** na sigurno mesto (password manager / privatni backup). Ako se keystore izgubi, više se ne mogu izdavati update-i za već instaliranu aplikaciju (morala bi nova instalacija pod drugim potpisom, tj. brisanje stare).
- Ako ikada želiš na Google Play, isti ključ može biti upload key (ili napravi odvojen Play upload key).

## 2. GitHub secrets

Na GitHub-u: **Settings → Secrets and variables → Actions → New repository secret**. Dodaj pet secreta:

| Secret | Vrednost |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | keystore fajl kodiran u base64 (jedna linija) |
| `ANDROID_KEYSTORE_PASSWORD` | lozinka keystore-a |
| `ANDROID_KEY_ALIAS` | `doit` |
| `ANDROID_KEY_PASSWORD` | lozinka ključa (ista kao storepass u gornjoj komandi) |
| `GOOGLE_SERVICES_JSON` | `android/app/google-services.json` kodiran u base64 (jedna linija) |

Base64 u PowerShell-u:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\doit-release-key.jks"))
[Convert]::ToBase64String([IO.File]::ReadAllBytes("android\app\google-services.json"))
```

Prvi izlaz (jedna duga linija) kopiraj u `ANDROID_KEYSTORE_BASE64`, drugi u `GOOGLE_SERVICES_JSON`.

### Firebase / Google Sign-In podešavanje

- U Firebase konzoli: projekat sa Android aplikacijom `doit.app`, u **Project settings → Your apps** dodati **release** i **debug** SHA-1 otisak (release: `keytool -list -v -keystore ... -alias doit`; debug: `gradlew signingReport`), uključiti **Authentication → Sign-in method → Google**, pa preuzeti `google-services.json`.
- `android/app/google-services.json` se **ne commituje** (u `.gitignore` je); lokalno stoji u `android/app/`, a CI ga dekodira iz secreta `GOOGLE_SERVICES_JSON` pre Gradle build-a.
- Native Google Sign-In koristi `@capacitor-firebase/authentication` (u `capacitor.config.ts` je `skipNativeAuth: true` i `providers: ['google.com']`; u `android/variables.gradle` je `rgcfaIncludeGoogle = true`). Web i dalje koristi Firebase popup/redirect.
- Ako promeniš keystore ili dodaš novi potpisni ključ, moraš dodati njegov SHA-1 u Firebase i ponovo preuzeti `google-services.json` (i ažurirati secret).

Workflow koristi `secrets.GITHUB_TOKEN` za kreiranje release-a; dozvola `contents: write` je već u `.github/workflows/release.yml`, ništa dodatno ne treba uključivati.

## 3. Verzija pre svakog release-a

Tri mesta moraju biti usklađena:

- `package.json` → `"version": "X.Y.Z"`
- `android/app/build.gradle` → `versionName "X.Y.Z"`
- `android/app/build.gradle` → `versionCode` — **povećava se za svaki release** (trenutno `311` za `3.1.1`; npr. `312` za `3.1.2`)

Test `tests/release.test.ts` proverava da su `package.json` i `versionName` usklađeni i da je `versionCode` broj.

## 4. Objavljivanje

```bash
git add -A
git commit -m "Release vX.Y.Z"
git push origin main
git tag vX.Y.Z
git push origin vX.Y.Z
```

- Tag mora biti `v` + verzija (npr. `v3.0.0`) — workflow se pokreće samo na `v*` tagove.
- Prati **Actions → Release Android APK**. Ako nešto padne (npr. `Nedostaje GitHub secret ...`), ispravi pa obriši i ponovo pošalji tag:
  ```bash
  git tag -d vX.Y.Z
  git push origin :refs/tags/vX.Y.Z
  git tag vX.Y.Z && git push origin vX.Y.Z
  ```
- Rezultat: https://github.com/Puzderliski01/doit-app/releases — naslov „DoIT vX.Y.Z", asset **`doit.apk`** (potpisan release APK) i napomena iz `.github/release-notes.md`.
- Landing „Preuzmi app" vodi na `releases/latest/download/doit.apk`, tj. uvek na poslednji release.

## 5. Provera pre objave javnosti

- [ ] Tag `vX.Y.Z` i zelen workflow; release nije draft/prerelease.
- [ ] `doit.apk` se skida na telefon, instalira bez upozorenja o debug potpisu i otvara se.
- [ ] Guest ulaz radi (zadaci, Kuća, Fitnes, Učenje), Settings → Plan i privatnost.
- [ ] Cloud sync sa Firebase nalogom radi (login + kuća na drugom uređaju).
- [ ] Google dugme u release APK-u otvara native Google birač naloga i prijavljuje korisnika.
- [ ] Ne postoji način da se iz APK-a izvuče Gemini ključ (vidi napomene ispod).

## Važne napomene

- **Gemini ključ se NE stavlja u javni build.** Vite ubacuje `VITE_GEMINI_API_KEY` u JS bundle, a on je u APK-u — svako može da ga izvuče. Zato release workflow nema `.env` i ne koristi taj secret: AI je u javnom APK-u lokalni (deterministički predlozi rade bez ključa). Za pravi Gemini u javnoj aplikaciji napravi backend proxy (npr. Vercel function) koji čuva ključ na serveru, i u app-i zameni direktan poziv na `generativelanguage.googleapis.com` pozivom ka tom proxy-ju.
- **Lokalni build sa `.env`-om** ume da ubaci tvoj `VITE_GEMINI_API_KEY` u `dist/` i u APK. Za lokalnu proveru release potpisa:
  ```powershell
  $env:ANDROID_KEYSTORE_PATH = "$env:USERPROFILE\doit-release-key.jks"
  $env:ANDROID_KEYSTORE_PASSWORD = "TVOJA_JAKA_LOZINKA"
  $env:ANDROID_KEY_ALIAS = "doit"
  $env:ANDROID_KEY_PASSWORD = "TVOJA_JAKA_LOZINKA"
  cd android
  $env:JAVA_HOME = "C:/Program Files/Android/Android Studio/jbr"
  .\gradlew.bat assembleRelease --console=plain
  ```
  Bez `ANDROID_KEYSTORE_PATH` Gradle pravi `app-release-unsigned.apk` (ne može da se instalira).
- **Google Play (opciono):** Play traži AAB (`bundleRelease`), privacy policy URL, popunjenu Data safety formu i za nove lične naloge testiranje sa 12 testera 14 dana. GitHub release je direktna distribucija APK-a (sideload) i ne zavisi od Play-a.
- **iOS:** za sada ostaje na macOS/Xcode buildu (`docs/IOS-BUILD.md`), nije deo GitHub release-a.
