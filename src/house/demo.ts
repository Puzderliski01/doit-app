/**
 * DoIT — House demo („Probna kuća") — čista logika bez React-a.
 *
 * HouseProvider seeduje primer kuće („Stan na Vračaru", Ana/Marko/Jelena) kada
 * korisnik još nema pravu cloud kuću. To je korisno za upoznavanje, ali ne sme
 * da se predstavi kao stvarna kuća: HouseView prikazuje jasan baner sa CTA ka
 * Grupama gde se kuća pravi ili joj se pridružuje.
 */
import type { HouseState } from './types';

/** Seed članovi iz `seed.ts` — koriste se za prepoznavanje demo kuće. */
export const DEMO_HOUSE_MEMBER_IDS = ['ana', 'marko', 'jelena'] as const;

/** Ime seed kuće (vidi `seed.ts`). */
export const DEMO_HOUSE_NAME = 'Stan na Vračaru';

export const DEMO_HOUSE_NOTICE = {
  badge: 'Probna kuća',
  title: 'Ovo je demo kuća sa izmišljenim članovima',
  description:
    'Smene, lista i troškovi su primeri da vidiš kako Kuća radi. Napravi pravu kuću ili se pridruži postojećoj u Grupama.',
  cta: 'Otvori Grupe',
} as const;

type DemoHouseCheck = Pick<HouseState, 'house'> & Partial<Pick<HouseState, 'members'>>;

/**
 * Da li je prikazana kuća samo lokalni demo seed?
 * - čim postoji cloud `houseId`, kuća je prava;
 * - inače mora da se poklapa i naziv i seed članovi (da ne bismo lažno
 *   označili neku drugu lokalnu kuću).
 */
export function isDemoHouse(state: DemoHouseCheck, houseId: string | null | undefined): boolean {
  if (houseId) return false;
  if (state.house?.name !== DEMO_HOUSE_NAME) return false;
  const members = state.members;
  if (!members || members.length === 0) return true;
  return DEMO_HOUSE_MEMBER_IDS.every((id) => members.some((m) => m.id === id));
}
