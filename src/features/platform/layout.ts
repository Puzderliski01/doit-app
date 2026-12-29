/**
 * DoIT — Platforma: izbor layout-a po uređaju (čista logika, bez React-a).
 *
 * Desktop uvek dobija gornji Navbar (sa Settings gear-om) i nikad donji MobileNav,
 * bez obzira na širinu prozora. Telefoni (native Android/iOS ili web sa mobilnim
 * user agentom) dobijaju donji MobileNav. Tableti i desktop pregledači su desktop.
 */

export type LayoutMode = 'desktop' | 'phone';

/** Mobilni telefonski UA; Android tableti nemaju „Mobile" token pa padaju u desktop. */
export const PHONE_UA_PATTERN =
  /Android.+Mobile|iPhone|iPod|Windows Phone|IEMobile|Opera Mini|BlackBerry/i;

export function isPhoneUserAgent(userAgent: string): boolean {
  if (!userAgent) return false;
  return PHONE_UA_PATTERN.test(userAgent);
}

export interface LayoutModeInput {
  isNative: boolean;
  nativePlatform: string;
  userAgent: string;
}

/** Određuje layout: native telefon → phone; native web → po UA; sve ostalo desktop. */
export function resolveLayoutMode({ isNative, nativePlatform, userAgent }: LayoutModeInput): LayoutMode {
  if (isNative) {
    return nativePlatform === 'android' || nativePlatform === 'ios' ? 'phone' : 'desktop';
  }
  return isPhoneUserAgent(userAgent) ? 'phone' : 'desktop';
}
