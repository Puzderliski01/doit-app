/**
 * DoIT — Features/Notifications: House događaji → app notifikacije.
 *
 * Sluša `HouseState` (lokalni ili realtime cloud snapshot) i emituje:
 *  - "tvoj red za ..." (danas otvorena smena dodeljena meni),
 *  - "<član> je na pasusu",
 *  - "<član> je u marketu".
 *
 * Deduplikacija je per-user (localStorage), pa se ista notifikacija ne
 * ponavlja kroz reload. Tajmer (30s) + visibilitychange pokrivaju prelazak
 * preko ponoći za "tvoj red" i povratak app-a iz pozadine.
 */
import { useEffect, useRef } from 'react';
import type { AppNotification } from '../../types';
import { useHouse } from '../../house/store';
import {
  deriveHouseNotifications,
  loadSeenHouseKeys,
  saveSeenHouseKeys,
} from '../../house/notify';
import type { HouseState } from '../../house/types';

const TURN_TICK_MS = 30 * 1000;

export function useHouseNotifications(
  triggerAppNotification: (notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => void,
): void {
  const { s, identity } = useHouse();
  const uid = identity?.uid ?? null;

  const triggerRef = useRef(triggerAppNotification);
  triggerRef.current = triggerAppNotification;
  const stateRef = useRef(s);
  stateRef.current = s;
  const uidRef = useRef(uid);
  uidRef.current = uid;

  /** `bucket.uid` prati čijoj se notifikaciji ključevi odnose; `null` = menjalo se */
  const seenRef = useRef<{ uid: string | null; keys: Set<string> } | null>(null);
  const prevRef = useRef<HouseState | null>(null);

  const run = (next: HouseState) => {
    const curUid = uidRef.current;
    let bucket = seenRef.current;
    if (!bucket || bucket.uid !== curUid) {
      bucket = { uid: curUid, keys: loadSeenHouseKeys(curUid) };
      seenRef.current = bucket;
      prevRef.current = null;
    }
    const prev = prevRef.current;
    const notifs = deriveHouseNotifications(prev, next, new Date(), bucket.keys);
    prevRef.current = next;
    if (notifs.length === 0) return;
    saveSeenHouseKeys(curUid, bucket.keys);
    for (const n of notifs) {
      triggerRef.current({
        type: 'house',
        title: n.title,
        message: n.message,
        actionLabel: n.actionLabel,
        actionType: 'open_house',
      });
    }
  };

  // Promena stanja kuće (lokalna akcija ili cloud snapshot).
  useEffect(() => {
    run(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, uid]);

  // Periodični tick: prelazak preko ponoći + povratak iz pozadine.
  useEffect(() => {
    const tick = () => run(stateRef.current);
    const id = window.setInterval(tick, TURN_TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
