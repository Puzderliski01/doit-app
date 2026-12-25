/**
 * DoIT — hash router + back-interceptor (uzor: LifeOS `core/router.js`).
 *
 * Ideja: svaki prelaz view-a (tab, shortcuts, duboke prečice) upisuje hash ruti
 * (`#/tasks`, `#/study`, `#/fitness/…`), pa Android back / sistemski back dugme
 * radi kroz `popstate` umesto da app "umre" u pozadini.
 *
 * Ne importuje React i ne dira `currentView` — poziva se iz App-a kroz `navigate()`;
 * view u App-u ostaje jedini izvor istine, hash ga samo prać/odrađuje.
 */

/** Sve poznate view rute (prefiks `#/`). */
export const VIEW_ROUTES = [
  'home',
  'tasks',
  'fitness',
  'settings',
  'house',
  'study',
  'browse',
  'groups',
  'matrix',
  'calendar',
  'meal',
  'rewards',
] as const;

export type ViewRoute = (typeof VIEW_ROUTES)[number];

/** Iz view-a u hash ruti: `tasks` → `#/tasks`. */
export function viewToRoute(view: ViewRoute): string {
  return `#/${view}`;
}

/** Iz hash-a u view: `#/tasks` → `tasks`. Query se ignoriše; nepoznato → `null`. */
export function routeToView(hash: string): ViewRoute | null {
  const path = hash.split('?')[0];
  const m = path.match(/^#\/([a-z-]+)$/i);
  if (!m) return null;
  const candidate = m[1] as ViewRoute;
  return VIEW_ROUTES.includes(candidate) ? candidate : null;
}

/** Trenutni hash bez query dela (npr. `#/tasks?filter=all` → `#/tasks`). */
export function hashPath(hash: string): string {
  const clean = hash.split('?')[0];
  if (!clean || clean === '#' || clean === '#/') return '#/home';
  return clean;
}

/** Da li se hash i dalje referiše na poznati view. */
export function isKnownHash(hash: string): boolean {
  return routeToView(hashPath(hash)) !== null;
}

/**
 * Upisaje novu ruti u adresni bar.
 * `replace = true` (default) — ne dodaje istorijsko stanje, pa back ne "odmotava"
 * kroz sve view-ove (za tabove je to poželjno). `replace = false` — duboki prelaz.
 */
export function navigate(hash: string, replace = true): void {
  if (typeof window === 'undefined') return;
  const target = hash.startsWith('#') ? hash : `#${hash}`;
  if (window.location.hash === target) return;
  if (replace) {
    window.history.replaceState(window.history.state, '', target);
  } else {
    window.history.pushState(window.history.state, '', target);
  }
}

/** Upisuje view ruti. */
export function navigateView(view: ViewRoute, replace = true): void {
  navigate(viewToRoute(view), replace);
}

/**
 * Back-interceptor za Android sistemski back.
 *
 * `@capacitor/app` **nije** dodat u dependencies (DoIT je na Capacitor 8, android plugin
 * dodaje ga tek sa Fazom 4b), pa se ovde radi bez njega:
 *  - WebView generiše `popstate` pri back/strelom dugmetu, pa `popstate` listener +
 *    `history.pushState` na startu daje ispravan stack;
 *  - Ako `@capacitor/app` ikad dodje, bridge je moguće upisati u istom formatu.
 *
 * Vraća funkciju za odjavu listener-a.
 */
export function listenPopstate(onPop: (event: PopStateEvent) => void): () => void {
  const handler = (event: PopStateEvent) => onPop(event);
  window.addEventListener('popstate', handler);
  return () => window.removeEventListener('popstate', handler);
}

/**
 * Osigura da se u istorijskom stanju na startu nalazi barem jedan entry, tako da
 * sistemski back (na WebView-u: `popstate`) može da "ode" unazad umesto da app
 * zatvori prozor.
 */
export function ensureHistoryEntry(): void {
  if (typeof window === 'undefined') return;
  if (window.history.state?.doit === true) return;
  window.history.pushState({ doit: true }, '', window.location.hash || '#/home');
}