/**
 * DoIT — brand konstante (Quiet Luxury / champagne).
 * Koristi ih BrandMark, login/welcome ekrani i testovi.
 */
export const BRAND = {
  name: 'DoIT',
  initial: 'D',
  tagline: 'Zadaci, kuća i trening — na jednom mestu.',
  palette: {
    accent: '#c6a667',
    accentHover: '#d0b078',
    accentDeep: '#7a6233',
    ink: '#14120e',
    bg: '#0b0a09',
    cream: '#e8d7ae',
  },
  privacyPath: '/privacy.html',
  privacyTitle: 'Politika privatnosti',
  siteUrl: 'https://doit-app.vercel.app',
} as const;

/**
 * Link politike privatnosti: na webu relativan (isti domen), u native
 * aplikaciji apsolutan ka sajtu (Capacitor WebView nema hostovan /privacy.html).
 */
export function privacyUrl(isNative: boolean): string {
  return isNative ? `${BRAND.siteUrl}${BRAND.privacyPath}` : BRAND.privacyPath;
}
