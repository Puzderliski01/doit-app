import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BRAND, privacyUrl } from '../src/features/brand/brand.ts';
import {
  LOGIN_COPY,
  authMethodsFor,
  getLoginCopy,
  mapAuthError,
  pickLoginLanguage,
  type LoginCopy,
} from '../src/features/auth/loginCopy.ts';
import { LANDING_TEXT } from '../src/features/platform/landing.ts';
import { DEFAULT_USER_PROFILE } from '../src/utils/fitness.ts';
import {
  DEMO_HOUSE_MEMBER_IDS,
  DEMO_HOUSE_NAME,
  DEMO_HOUSE_NOTICE,
  isDemoHouse,
} from '../src/house/demo.ts';
import { seedHouseState } from '../src/house/seed.ts';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('welcome/brand — identitet i linkovi', () => {
  test('BRAND konstante su champagne / Quiet Luxury', () => {
    assert.equal(BRAND.name, 'DoIT');
    assert.equal(BRAND.initial, 'D');
    assert.equal(BRAND.tagline, 'Zadaci, kuća i trening — na jednom mestu.');
    assert.equal(BRAND.palette.accent, '#c6a667');
    assert.equal(BRAND.palette.ink, '#14120e');
    assert.equal(BRAND.palette.bg, '#0b0a09');
    assert.equal(BRAND.palette.cream, '#e8d7ae');
    assert.equal(BRAND.privacyPath, '/privacy.html');
    assert.equal(BRAND.privacyTitle, 'Politika privatnosti');
    assert.equal(BRAND.siteUrl, 'https://doit-app.vercel.app');
    assert.equal(privacyUrl(false), '/privacy.html');
    assert.equal(privacyUrl(true), 'https://doit-app.vercel.app/privacy.html');
  });

  test('landing ima srpski privacy link i tagline', () => {
    assert.equal(LANDING_TEXT.privacyLink, 'Politika privatnosti');
    assert.equal(LANDING_TEXT.title, BRAND.tagline);
  });
});

describe('welcome/login copy — srpski prvi, engleski fallback', () => {
  test('srpski i engleski imaju iste ključeve i popunjene stringove', () => {
    assert.deepEqual(Object.keys(LOGIN_COPY.sr).sort(), Object.keys(LOGIN_COPY.en).sort());
    assert.deepEqual(
      Object.keys(LOGIN_COPY.sr.errors).sort(),
      Object.keys(LOGIN_COPY.en.errors).sort(),
    );
    for (const lang of ['sr', 'en'] as const) {
      const copy: LoginCopy = LOGIN_COPY[lang];
      for (const [key, value] of Object.entries(copy)) {
        if (typeof value === 'string') assert.ok(value.trim().length > 0, `${lang}.${key}`);
      }
      assert.equal(copy.features.length, 4);
      for (const feature of copy.features) assert.ok(feature.trim().length > 0);
      for (const [key, value] of Object.entries(copy.errors)) {
        assert.ok(value.trim().length > 0, `${lang}.errors.${key}`);
      }
    }
  });

  test('srpski copy je lokalizovan (bez engleskih ostataka)', () => {
    const sr = LOGIN_COPY.sr;
    assert.equal(sr.heroTagline, 'Zadaci. Kuća. Trening. Učenje.');
    assert.equal(sr.submitSignIn, 'Prijavi se');
    assert.equal(sr.submitSignUp, 'Napravi nalog');
    assert.equal(sr.guestTitle, 'Gost režim');
    assert.equal(sr.guestName, 'Gost');
    assert.equal(sr.guestButton, 'Nastavi kao gost');
    assert.equal(sr.privacy, 'Politika privatnosti');
    assert.equal(sr.whatIs, 'Šta je DoIT?');
    assert.match(sr.welcomeBack('Ana'), /^Dobrodošli nazad, Ana!$/);
    assert.match(sr.accountCreated('Ana'), /Ana/);
    assert.ok(sr.features.includes('Kuća i smene'));

    const allSr = [
      sr.heroTagline,
      ...sr.features,
      sr.googleButton,
      sr.emailButton,
      sr.signInTab,
      sr.signUpTab,
      sr.submitSignIn,
      sr.submitSignUp,
      sr.guestTitle,
      sr.guestDesc,
      sr.guestButton,
      sr.whatIs,
      sr.download,
      sr.privacy,
      sr.loadingTitle,
      sr.loadingSubtitle,
      ...Object.values(sr.errors),
    ].join('\n');
    for (const english of [
      'Continue with Google',
      'Continue with Email',
      'Guest Mode',
      'Continue as Guest',
      'Invalid email',
      'Password should be',
      'Something went wrong',
      'Too many attempts',
      'network connection',
      'Sign In',
      'Sign Up',
    ]) {
      assert.ok(!allSr.includes(english), `engleski ostatak u sr copy: ${english}`);
    }
  });

  test('pickLoginLanguage / getLoginCopy: sr se čuva, ostali padaju na en', () => {
    assert.equal(pickLoginLanguage('sr'), 'sr');
    assert.equal(pickLoginLanguage('en'), 'en');
    assert.equal(pickLoginLanguage('de'), 'en');
    assert.equal(pickLoginLanguage('fr'), 'en');
    assert.equal(pickLoginLanguage(undefined), 'en');
    assert.equal(pickLoginLanguage(null), 'en');
    assert.equal(getLoginCopy('sr'), LOGIN_COPY.sr);
    assert.equal(getLoginCopy('tr'), LOGIN_COPY.en);
    assert.equal(getLoginCopy().guestName, 'Guest');
  });

  test('mapAuthError prevodi Firebase kodove u oba jezika', () => {
    const cases: Array<[string, keyof LoginCopy['errors']]> = [
      ['auth/invalid-credential', 'invalidCredentials'],
      ['auth/wrong-password', 'invalidCredentials'],
      ['auth/user-not-found', 'invalidCredentials'],
      ['auth/invalid-email', 'invalidEmail'],
      ['auth/email-already-in-use', 'emailInUse'],
      ['auth/weak-password', 'weakPassword'],
      ['auth/operation-not-allowed', 'operationNotAllowed'],
      ['auth/network-request-failed', 'network'],
      ['auth/too-many-requests', 'tooManyRequests'],
      ['auth/popup-blocked', 'popup'],
      ['auth/popup-closed-by-user', 'popup'],
      ['auth/cancelled-popup-request', 'popup'],
    ];
    for (const [code, key] of cases) {
      assert.equal(mapAuthError({ code }, 'sr'), LOGIN_COPY.sr.errors[key], code);
      assert.equal(mapAuthError({ code }, 'en'), LOGIN_COPY.en.errors[key], code);
    }
    assert.equal(mapAuthError({ code: 'auth/unknown-thing' }, 'sr'), LOGIN_COPY.sr.errors.generic);
    assert.equal(mapAuthError(null, 'sr'), LOGIN_COPY.sr.errors.generic);
    assert.equal(mapAuthError(undefined, 'en'), LOGIN_COPY.en.errors.generic);
    // Poruka iz Firebase-a se ne prikazuje sirova (engleski) korisniku.
    assert.equal(
      mapAuthError({ message: 'Firebase: Error (auth/internal-error).' }, 'sr'),
      LOGIN_COPY.sr.errors.generic,
    );
  });

  test('authMethodsFor: Google, email i gost uvek dostupni (native Google preko plugin-a)', () => {
    assert.deepEqual(authMethodsFor({ isNative: false }), { google: true, email: true, guest: true });
    assert.deepEqual(authMethodsFor({ isNative: true }), { google: true, email: true, guest: true });
  });
});

describe('welcome/podrazumevani jezik — srpski', () => {
  test('DEFAULT_USER_PROFILE je na srpskom', () => {
    assert.equal(DEFAULT_USER_PROFILE.language, 'sr');
  });

  test('i18n, Settings i DailyBriefing imaju srpski fallback', () => {
    assert.match(read('src/i18n.ts'), /currentLanguage: Language = \(localStorage\.getItem\('doit_language'\) as Language\) \|\| 'sr'/);
    assert.match(read('src/components/Settings.tsx'), /userProfile\.language \|\| 'sr'/);
    assert.match(read('src/components/DailyBriefing.tsx'), /userProfile\.language \|\| 'sr'/);
  });
});

describe('welcome/UI štitnici — brand i lokalizacija', () => {
  test('LoginPage koristi BrandMark, prevode i privacy link (bez starog loga)', () => {
    const login = read('src/components/LoginPage.tsx');
    assert.match(login, /<BrandMark size=\{88\} \/>/);
    assert.match(login, /from '\.\.\/features\/auth\/loginCopy'/);
    assert.match(login, /mapAuthError/);
    assert.match(login, /authMethodsFor\(\{ isNative \}\)/);
    assert.match(login, /privacyUrl\(isNative\)/);
    assert.match(login, /const FEATURE_ICONS = \[ListChecks, Home, Dumbbell, Target\]/);
    assert.doesNotMatch(login, /logo1\.jpg/);
    assert.doesNotMatch(login, /Continue with Google/);
    assert.doesNotMatch(login, /Preparing your workspace/);
    assert.match(login, /\['sr', 'en'\] as const/);
    assert.doesNotMatch(login, /nativeGoogleNote/);
    assert.match(login, /signInWithGoogle/);
    assert.match(login, /copy\.googleButton/);
  });

  test('AuthScreens koristi BrandMark i lokalizovani loading/gost ime', () => {
    const screens = read('src/features/auth/AuthScreens.tsx');
    assert.match(screens, /<BrandMark size=\{64\}/);
    assert.match(screens, /getLoginCopy\(getLanguage\(\)\)/);
    assert.match(screens, /copy\.loadingTitle/);
    assert.match(screens, /copy\.loadingSubtitle/);
    assert.doesNotMatch(screens, /Preparing your workspace/);
    assert.doesNotMatch(screens, /displayName: 'Guest'/);
  });

  test('LandingPage, HomeScreen i Settings koriste novi brand i srpski tekst', () => {
    const landing = read('src/components/LandingPage.tsx');
    assert.match(landing, /<BrandMark size=\{36\} showWordmark/);
    assert.match(landing, /privacyUrl\(native\)/);
    assert.match(landing, /LANDING_TEXT\.privacyLink/);

    const home = read('src/components/HomeScreen.tsx');
    assert.match(home, /<BrandMark size=\{44\} \/>/);
    assert.match(home, /<BrandMark size=\{56\} \/>/);
    assert.ok(home.includes('Dobrodošli u DoIT'));
    assert.ok(home.includes('Tvoj prostor za zadatke, kuću i trening. Počni prvim zadatkom.'));
    assert.doesNotMatch(home, /logo1\.jpg/);
    assert.doesNotMatch(home, /Welcome to DoIT/);

    const settings = read('src/components/Settings.tsx');
    assert.match(settings, /privacyUrl\(Capacitor\.isNativePlatform\(\)\)/);
    assert.match(settings, /BRAND\.privacyTitle/);
  });

  test('nijedan izvor više ne pominje stari logo', () => {
    for (const file of [
      'src/components/LoginPage.tsx',
      'src/components/HomeScreen.tsx',
      'src/components/LandingPage.tsx',
      'src/features/auth/AuthScreens.tsx',
      'index.html',
      'public/manifest.json',
      'public/sw.js',
    ]) {
      assert.doesNotMatch(read(file), /logo1\.jpg/, file);
    }
  });
});

describe('demo kuća — „Probna kuća" banner i CTA', () => {
  test('seed kuća je demo bez cloud houseId, a prava čim postoji houseId', () => {
    const seed = seedHouseState();
    assert.equal(seed.house.name, DEMO_HOUSE_NAME);
    assert.equal(DEMO_HOUSE_NAME, 'Stan na Vračaru');
    assert.deepEqual(
      seed.members.map((m) => m.id).sort(),
      [...DEMO_HOUSE_MEMBER_IDS].sort(),
    );
    assert.equal(isDemoHouse(seed, null), true);
    assert.equal(isDemoHouse(seed, undefined), true);
    assert.equal(isDemoHouse(seed, 'cloud-house-123'), false);
  });

  test('druga kuća ili drugačiji članovi nisu demo', () => {
    const seed = seedHouseState();
    assert.equal(isDemoHouse({ ...seed, house: { ...seed.house, name: 'Moja kuća' } }, null), false);
    assert.equal(
      isDemoHouse({ ...seed, members: seed.members.filter((m) => m.id !== 'jelena') }, null),
      false,
    );
    assert.equal(isDemoHouse({ house: { name: DEMO_HOUSE_NAME, inviteCode: 'X' } }, null), true);
    assert.equal(
      isDemoHouse({ house: { name: DEMO_HOUSE_NAME, inviteCode: 'X' }, members: [] }, null),
      true,
    );
  });

  test('notice ima jasan srpski tekst i CTA ka Grupama', () => {
    assert.equal(DEMO_HOUSE_NOTICE.badge, 'Probna kuća');
    assert.equal(DEMO_HOUSE_NOTICE.cta, 'Otvori Grupe');
    assert.ok(DEMO_HOUSE_NOTICE.title.length > 5);
    assert.ok(DEMO_HOUSE_NOTICE.description.includes('Grupama'));
    assert.match(DEMO_HOUSE_NOTICE.description, /Napravi pravu kuću/);
  });

  test('HouseView prikazuje banner i prosleđuje CTA, TasksView vodi na Grupe', () => {
    const view = read('src/house/HouseView.tsx');
    assert.match(view, /onOpenGroups\?: \(\) => void/);
    assert.match(view, /const demo = isDemoHouse\(s, houseId\)/);
    assert.match(view, /data-testid="demo-house-banner"/);
    assert.match(view, /DEMO_HOUSE_NOTICE\.badge/);
    assert.match(view, /DEMO_HOUSE_NOTICE\.cta/);
    assert.match(view, /onOpenGroups\(\)/);

    const tasks = read('src/features/tasks/TasksView.tsx');
    assert.match(tasks, /<HouseView theme=\{theme\} onNotify=\{onHouseNotify\} onOpenGroups=\{\(\) => setSubView\('groups'\)\} \/>/);
  });

  test('guest Groups prazno stanje je na srpskom', () => {
    const tasks = read('src/features/tasks/TasksView.tsx');
    assert.ok(tasks.includes('>Grupe</h2>'));
    assert.ok(tasks.includes('Prijavi se da napraviš i pridružiš se grupama.'));
    assert.ok(tasks.includes('Prijavi se\n              </button>'));
    assert.ok(!tasks.includes('Sign in to create and join groups'));
  });
});
