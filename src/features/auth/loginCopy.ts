/**
 * DoIT — Welcome / Login copy (čista logika, bez React-a).
 *
 * Podržava srpski (podrazumevano za javni beta) i engleski; ostali jezici
 * aplikacije na login ekranu padaju na engleski.
 */

export type LoginLanguage = 'sr' | 'en';

export interface LoginCopy {
  heroTagline: string;
  features: string[];
  googleButton: string;
  orDivider: string;
  emailButton: string;
  signInTab: string;
  signUpTab: string;
  namePlaceholder: string;
  emailPlaceholder: string;
  passwordPlaceholder: string;
  submitSignIn: string;
  submitSignUp: string;
  noAccount: string;
  hasAccount: string;
  signUpLink: string;
  signInLink: string;
  guestTitle: string;
  guestBadge: string;
  guestDesc: string;
  guestButton: string;
  guestName: string;
  whatIs: string;
  download: string;
  privacy: string;
  loadingTitle: string;
  loadingSubtitle: string;
  welcomeBack: (name: string) => string;
  accountCreated: (name: string) => string;
  errors: {
    invalidCredentials: string;
    invalidEmail: string;
    emailInUse: string;
    weakPassword: string;
    operationNotAllowed: string;
    network: string;
    tooManyRequests: string;
    popup: string;
    missingFields: string;
    passwordMin: string;
    generic: string;
  };
}

export const LOGIN_COPY: Record<LoginLanguage, LoginCopy> = {
  sr: {
    heroTagline: 'Zadaci. Kuća. Trening. Učenje.',
    features: ['Pametni zadaci', 'Kuća i smene', 'Trening i ishrana', 'Učenje i fokus'],
    googleButton: 'Nastavi sa Google',
    orDivider: 'ili',
    emailButton: 'Nastavi sa email-om',
    signInTab: 'Prijava',
    signUpTab: 'Registracija',
    namePlaceholder: 'Tvoje ime',
    emailPlaceholder: 'Email adresa',
    passwordPlaceholder: 'Lozinka',
    submitSignIn: 'Prijavi se',
    submitSignUp: 'Napravi nalog',
    noAccount: 'Nemaš nalog?',
    hasAccount: 'Već imaš nalog?',
    signUpLink: 'Registruj se',
    signInLink: 'Prijavi se',
    guestTitle: 'Gost režim',
    guestBadge: 'Lokalno',
    guestDesc: 'Isprobaj sve bez naloga. Podaci ostaju samo na ovom uređaju.',
    guestButton: 'Nastavi kao gost',
    guestName: 'Gost',
    whatIs: 'Šta je DoIT?',
    download: 'Preuzmi app',
    privacy: 'Politika privatnosti',
    loadingTitle: 'Učitavanje',
    loadingSubtitle: 'Pripremamo tvoj prostor',
    welcomeBack: (name) => `Dobrodošli nazad, ${name}!`,
    accountCreated: (name) => `Nalog je napravljen — dobrodošli, ${name}!`,
    errors: {
      invalidCredentials: 'Pogrešan email ili lozinka.',
      invalidEmail: 'Neispravna email adresa.',
      emailInUse: 'Ovaj email je već registrovan. Probaj prijavu.',
      weakPassword: 'Lozinka mora imati najmanje 6 znakova.',
      operationNotAllowed: 'Ova metoda prijave trenutno nije omogućena.',
      network: 'Nema veze sa mrežom. Proveri internet i pokušaj ponovo.',
      tooManyRequests: 'Previše pokušaja. Sačekaj malo i pokušaj ponovo.',
      popup: 'Prijava je prekinuta. Pokušaj ponovo.',
      missingFields: 'Unesi email i lozinku.',
      passwordMin: 'Lozinka mora imati najmanje 6 znakova.',
      generic: 'Nešto je pošlo naopako. Pokušaj ponovo.',
    },
  },
  en: {
    heroTagline: 'Tasks. Home. Fitness. Study.',
    features: ['Smart tasks', 'Home & shifts', 'Fitness & nutrition', 'Study & focus'],
    googleButton: 'Continue with Google',
    orDivider: 'or',
    emailButton: 'Continue with Email',
    signInTab: 'Sign In',
    signUpTab: 'Sign Up',
    namePlaceholder: 'Your name',
    emailPlaceholder: 'Email address',
    passwordPlaceholder: 'Password',
    submitSignIn: 'Sign In',
    submitSignUp: 'Create Account',
    noAccount: "Don't have an account?",
    hasAccount: 'Already have an account?',
    signUpLink: 'Sign Up',
    signInLink: 'Sign In',
    guestTitle: 'Guest Mode',
    guestBadge: 'Local',
    guestDesc: 'Try everything offline. Data stays on this device only.',
    guestButton: 'Continue as Guest',
    guestName: 'Guest',
    whatIs: 'What is DoIT?',
    download: 'Download app',
    privacy: 'Privacy Policy',
    loadingTitle: 'Loading',
    loadingSubtitle: 'Preparing your workspace',
    welcomeBack: (name) => `Welcome back, ${name}!`,
    accountCreated: (name) => `Account created! Welcome, ${name}!`,
    errors: {
      invalidCredentials: 'Invalid email or password.',
      invalidEmail: 'That email address is not valid.',
      emailInUse: 'This email is already registered. Try signing in.',
      weakPassword: 'Password should be at least 6 characters.',
      operationNotAllowed: 'This sign-in method is currently disabled.',
      network: 'No network connection. Check your internet and try again.',
      tooManyRequests: 'Too many attempts. Wait a moment and try again.',
      popup: 'Sign-in was cancelled. Please try again.',
      missingFields: 'Please enter both email and password.',
      passwordMin: 'Password should be at least 6 characters.',
      generic: 'Something went wrong. Please try again.',
    },
  },
};

export function pickLoginLanguage(language?: string | null): LoginLanguage {
  return language === 'sr' ? 'sr' : 'en';
}

export function getLoginCopy(language?: string | null): LoginCopy {
  return LOGIN_COPY[pickLoginLanguage(language)];
}

export interface AuthErrorLike {
  code?: string | null;
  message?: string | null;
}

/** Mapira Firebase auth kodove na lokalizovane poruke (bez engleskih ostataka). */
export function mapAuthError(error: AuthErrorLike | null | undefined, language?: string | null): string {
  const { errors } = getLoginCopy(language);
  switch (error?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return errors.invalidCredentials;
    case 'auth/invalid-email':
      return errors.invalidEmail;
    case 'auth/email-already-in-use':
      return errors.emailInUse;
    case 'auth/weak-password':
      return errors.weakPassword;
    case 'auth/operation-not-allowed':
      return errors.operationNotAllowed;
    case 'auth/network-request-failed':
      return errors.network;
    case 'auth/too-many-requests':
      return errors.tooManyRequests;
    case 'auth/popup-blocked':
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return errors.popup;
    default:
      break;
  }
  // Native plugin (Credential Manager / Google Sign-In) često vraća greške samo sa
  // message-om (bez code) — npr. "Authorization canceled." ili network greške.
  const detail = `${error?.code ?? ''} ${error?.message ?? ''}`;
  if (/cancel/i.test(detail)) return errors.popup;
  if (/network|offline|internet|unable to resolve host|timeout|timed out/i.test(detail)) {
    return errors.network;
  }
  return errors.generic;
}

export interface AuthCapabilities {
  /** Capacitor native (Android/iOS) — Google ide preko native plugin-a (Credential Manager). */
  isNative: boolean;
}

/** Koje metode prijave prikazujemo na uređaju. */
export function authMethodsFor({ isNative }: AuthCapabilities): { google: boolean; email: boolean; guest: boolean } {
  // Native Google Sign-In (@capacitor-firebase/authentication) radi i u aplikaciji,
  // pa su Google, email i gost dostupni svuda (parametar ostaje zbog API-ja).
  void isNative;
  return { google: true, email: true, guest: true };
}
