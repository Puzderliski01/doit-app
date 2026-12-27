/**
 * DoIT — Settings kartica za native podsetnike (Faza 3, tačka 1).
 *
 * Samostalna komponenta (čita/piše kroz `utils/nativeNotifications` i sluša
 * sync evente iz `useNativeReminders`). Renderuje se samo na native platformi.
 */
import React, { useEffect, useState } from 'react';
import { BellRing, Send } from 'lucide-react';
import { haptic } from '../utils/haptics';
import {
  NATIVE_REMINDERS_EVENT,
  NATIVE_SYNC_EVENT,
  disableNativeReminders,
  enableNativeReminders,
  getNativeReminderPermission,
  isNativeRemindersEnabled,
  readLastNativeSync,
  sendTestNativeReminder,
  type NativePermission,
  type NativeSyncSummary,
} from '../utils/nativeNotifications';

const PERMISSION_LABEL: Record<NativePermission, string> = {
  granted: 'Dozvola: omogućena',
  denied: 'Dozvola: blokirana u sistemskim podešavanjima',
  prompt: 'Dozvola: još nije tražena',
  unavailable: 'Nije dostupno na ovoj platformi',
};

export const NativeReminderSettings: React.FC<{ isLight: boolean }> = ({ isLight }) => {
  const [permission, setPermission] = useState<NativePermission>('unavailable');
  const [enabled, setEnabled] = useState<boolean>(() => isNativeRemindersEnabled());
  const [lastSync, setLastSync] = useState<NativeSyncSummary | null>(() => readLastNativeSync());
  const [busy, setBusy] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refreshPermission = () => {
      getNativeReminderPermission().then((p) => {
        if (!cancelled) setPermission(p);
      });
    };
    refreshPermission();

    const onSync = (ev: Event) => {
      const detail = (ev as CustomEvent<NativeSyncSummary>).detail;
      if (detail) {
        setLastSync(detail);
        setPermission(detail.permission);
      }
      setEnabled(isNativeRemindersEnabled());
    };
    const onChanged = () => {
      setEnabled(isNativeRemindersEnabled());
      refreshPermission();
    };
    window.addEventListener(NATIVE_SYNC_EVENT, onSync);
    window.addEventListener(NATIVE_REMINDERS_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(NATIVE_SYNC_EVENT, onSync);
      window.removeEventListener(NATIVE_REMINDERS_EVENT, onChanged);
    };
  }, []);

  const toggle = async () => {
    haptic.lightTap();
    if (busy) return;
    setBusy(true);
    setTestMsg(null);
    try {
      if (enabled) {
        await disableNativeReminders();
        setEnabled(false);
      } else {
        const p = await enableNativeReminders();
        setPermission(p);
        setEnabled(true);
      }
      setLastSync(readLastNativeSync());
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    haptic.lightTap();
    if (busy) return;
    setBusy(true);
    setTestMsg(null);
    try {
      const res = await sendTestNativeReminder();
      setPermission(res.permission);
      if (res.ok) {
        setTestMsg('Testna notifikacija stiže za ~5 sekundi.');
      } else if (res.permission === 'denied') {
        setTestMsg('Notifikacije su blokirane u sistemskim podešavanjima aplikacije.');
      } else if (res.permission === 'unavailable') {
        setTestMsg('Native notifikacije nisu dostupne na ovoj platformi.');
      } else {
        setTestMsg('Slanje testa nije uspelo.');
      }
    } finally {
      setBusy(false);
    }
  };

  const scheduledCount = enabled && permission === 'granted' ? lastSync?.scheduled ?? 0 : 0;

  return (
    <div className={`p-3 rounded-xl border liquid-glass-subtle space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BellRing className="w-4 h-4 text-[#c6a667]" />
          <p className={`text-xs font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
            Podsetnici na uređaju
          </p>
        </div>
        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
          permission === 'granted'
            ? isLight ? 'bg-emerald-500/10 text-emerald-700' : 'bg-emerald-500/15 text-emerald-300'
            : permission === 'denied'
              ? isLight ? 'bg-red-500/10 text-red-600' : 'bg-red-500/15 text-red-300'
              : isLight ? 'bg-stone-200/70 text-stone-500' : 'bg-white/10 text-white/50'
        }`}>
          {PERMISSION_LABEL[permission]}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <p className={`text-xs font-semibold ${isLight ? 'text-stone-800' : 'text-white/90'}`}>
            Sistemske notifikacije za rokove i smene
          </p>
          <p className={`text-[10px] ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
            Stižu i kad je aplikacija zatvorena. Zakazano: {scheduledCount}
            {lastSync ? ` · sync ${new Date(lastSync.at).toLocaleTimeString('sr-RS', { hour: '2-digit', minute: '2-digit' })}` : ''}
            {lastSync?.error ? ` · greška: ${lastSync.error}` : ''}
          </p>
        </div>
        <button
          onClick={toggle}
          disabled={busy}
          className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
            enabled ? 'bg-orange-500' : isLight ? 'bg-stone-300' : 'bg-white/20'
          }`}
        >
          <div className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
            enabled ? 'translate-x-5.5' : 'translate-x-0.5'
          }`} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={sendTest}
          disabled={busy}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer disabled:opacity-50 ${
            isLight
              ? 'border-black/10 text-stone-700 hover:bg-stone-100'
              : 'border-white/10 text-white/80 hover:bg-white/10'
          }`}
        >
          <Send className="w-3 h-3" />
          Pošalji test (~5s)
        </button>
        {testMsg && (
          <span className={`text-[10px] ${isLight ? 'text-stone-500' : 'text-white/50'}`}>{testMsg}</span>
        )}
      </div>
    </div>
  );
};
