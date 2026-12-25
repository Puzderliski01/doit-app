/**
 * DoIT — in-app status bar za native Android fullscreen.
 *
 * Na Androidu je sistemski status bar sakriven (MainActivity.java), pa app
 * sama crta tanku traku na vrhu: vreme levo, baterija desno. Traka je sticky,
 * zauzima mesto u layoutu (sadržaj nikad nije ispod kamere/cutout-a) i poštuje
 * `--statusbar-total` token. Na webu se ne renderuje.
 *
 * HUD v2: status bar se pretplaćuje na HUD store (getHud/subscribeHud) i prikazuje
 * task pulse, notifikacije, fokus countdown i online stanje + proširivi "control center" panel.
 */
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bell,
  BookOpen,
  Calendar,
  Clock,
  Home,
  Users,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { getHud, subscribeHud, type HudState } from '../core/hud';
import { formatClock } from '../features/study/service';
import { eventBus } from '../core/eventBus';
import type { Task } from '../types';

interface BatteryLike {
  level: number;
  charging: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

const isNativeAndroid = () =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

function formatTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const AppStatusBar: React.FC = () => {
  const [native] = useState(isNativeAndroid);
  const [time, setTime] = useState(() => formatTime(new Date()));
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [focusTick, setFocusTick] = useState(0);

  const hud = useSyncExternalStore(subscribeHud, getHud);

  useEffect(() => {
    if (!native) return;

    const tick = () => setTime(formatTime(new Date()));
    const timer = window.setInterval(tick, 15000);
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisibility);

    let batteryObj: BatteryLike | null = null;
    let onBattery: (() => void) | null = null;
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
    if (typeof nav.getBattery === 'function') {
      nav
        .getBattery()
        .then((b) => {
          batteryObj = b;
          onBattery = () => setBattery({ level: b.level, charging: b.charging });
          onBattery();
          b.addEventListener?.('levelchange', onBattery);
          b.addEventListener?.('chargingchange', onBattery);
        })
        .catch(() => { /* Battery API nije dostupan — desna strana ostaje prazna */ });
    }

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      if (batteryObj && onBattery) {
        batteryObj.removeEventListener?.('levelchange', onBattery);
        batteryObj.removeEventListener?.('chargingchange', onBattery);
      }
    };
  }, [native]);

  // 1Hz polling za fokus countdown (jer study akcije ne emituju eventove)
  useEffect(() => {
    if (!hud.focus) return;
    const interval = window.setInterval(() => setFocusTick(t => t + 1), 1000);
    return () => window.clearInterval(interval);
  }, [hud.focus]);

  // Event listeners za study promene
  useEffect(() => {
    const off1 = eventBus.on('study:session-completed', () => setFocusTick(t => t + 1));
    const off2 = eventBus.on('study:focus-completed', () => setFocusTick(t => t + 1));
    return () => {
      off1();
      off2();
    };
  }, []);

  if (!native) return null;

  const pct = battery ? Math.round(battery.level * 100) : null;
  const BatteryIcon = battery
    ? battery.charging
      ? BatteryCharging
      : battery.level >= 0.85
        ? BatteryFull
        : battery.level >= 0.4
          ? BatteryMedium
          : BatteryLow
    : null;

  return (
    <div className="app-status-bar" role="presentation">
      {/* Leva strana: vreme + ikone */}
      <div className="flex items-center gap-2">
        <span>{time}</span>
        {hud.tasks && hud.tasks.overdue > 0 && (
          <span className="flex items-center gap-1 text-red-400">
            <Calendar className="w-3 h-3" />
            <span>{hud.tasks.overdue}</span>
          </span>
        )}
        {hud.unread > 0 && (
          <span className="flex items-center gap-1 text-[#c6a667]">
            <Bell className="w-3 h-3" />
            <span>{hud.unread > 9 ? '9+' : hud.unread}</span>
          </span>
        )}
        {!hud.online && (
          <span className="text-xs opacity-50">offline</span>
        )}
      </div>

      {/* Desna strana: fokus/tajmer ili baterija */}
      <div className="flex items-center gap-2">
        {hud.focus ? (
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{formatClock(hud.focus.seconds)}</span>
          </span>
        ) : (
          battery && BatteryIcon && pct !== null ? (
            <span className="app-status-bar-battery">
              <BatteryIcon className="w-3.5 h-3.5" />
              <span>{pct}%</span>
            </span>
          ) : (
            <span />
          )
        )}
      </div>
    </div>
  );
};