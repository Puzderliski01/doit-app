/**
 * DoIT — Faza 5 / 1: Web kao laka varijanta (čista logika, bez React-a).
 *
 * Landing stranica za web: „Preuzmi app" vodi na Android build (GitHub release),
 * „Otvori na webu" ulazi u app bez instalacije (hash `#/home`). Isključena je
 * kada je hash `#/landing`; sve ostalo ostaje postojeći hash router.
 */

export const LANDING_HASH = '#/landing';
export const WEB_APP_HASH = '#/home';

/**
 * Android APK izlazi na GitHub release-u kao asset `doit.apk`; link direktno
 * skida APK sa najnovijeg objavljenog release-a (ne vodi na release stranicu).
 */
export const APP_DOWNLOAD_URL = 'https://github.com/Puzderliski01/doit-app/releases/latest/download/doit.apk';
export const WEB_APP_URL = 'https://doit-app.vercel.app';

export const LANDING_ACTION_LABELS = {
  download: 'Preuzmi app',
  openWeb: 'Otvori na webu',
} as const;

export interface LandingFeature {
  id: 'tasks' | 'house' | 'fitness' | 'ai';
  title: string;
  description: string;
}

export const LANDING_FEATURES: LandingFeature[] = [
  {
    id: 'tasks',
    title: 'Zadaci i rokovi',
    description: 'Prioriteti, podzadaci, ponavljanja i Eisenhower matrica — sve na jednom mestu.',
  },
  {
    id: 'house',
    title: 'Kuća za više ljudi',
    description: 'Smene po rotaciji i pasusu, lista za kupovinu, troškovi i ko je na redu.',
  },
  {
    id: 'fitness',
    title: 'Trening i ishrana',
    description: 'Dnevnik vežbi, volumen, lični rekordi i adaptivni nedeljni plan.',
  },
  {
    id: 'ai',
    title: 'AI uvidi',
    description: 'Nedeljni plan, pametni prioriteti i kratak odgovor na „Kako mi je prošla nedelja?“',
  },
];

export const LANDING_TEXT = {
  badge: 'Beta • porodice, cimeri i parovi',
  title: 'Zadaci, kuća i trening — na jednom mestu.',
  subtitle:
    'DoIT spaja lične zadatke, kućne smene i fitnes u jedan miran, brz interfejs. Radi na webu bez instalacije, a kao aplikacija stiže na Android.',
  footnote: 'Android APK · iOS u pripremi · web radi u svakom pretraživaču',
  loginLink: 'Prijavi se',
  privacyLink: 'Politika privatnosti',
} as const;

/** Da li dati hash predstavlja landing rutu. Query se ignoriše. */
export function isLandingHash(hash: string): boolean {
  if (!hash) return false;
  return hash.split('?')[0].replace(/\/+$/, '') === LANDING_HASH;
}

/** Da li je link za preuzimanje bezbedan spoljni HTTPS link. */
export function isDownloadUrl(url: string): boolean {
  return /^https:\/\//i.test(url);
}

/** Labela primarne akcije zavisno od platforme (native nema „Otvori na webu"). */
export function landingActions(isNative: boolean): { download: boolean; openWeb: boolean } {
  return { download: !isNative, openWeb: !isNative };
}
