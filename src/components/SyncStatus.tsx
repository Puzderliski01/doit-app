import { useState, useEffect } from 'react';
import { RefreshCw, Cloud, CloudOff, CheckCircle, AlertTriangle, Dumbbell } from 'lucide-react';
import { Task, FitnessEntry, Category, UserProfile } from '../types';
import { saveUserTaskToFirestore, saveFitnessEntryToFirestore, saveUserCategoryToFirestore, saveUserProfileToFirestore } from '../firebase';
import { haptic } from '../utils/haptics';
import { getLocale, pickText, t } from '../i18n';

interface SyncCurrentUser {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  isGuest?: boolean;
  isLocal?: boolean;
}

interface SyncStatusProps {
  theme: 'light' | 'dark';
  currentUser: SyncCurrentUser | null;
  tasks: Task[];
  fitnessEntries: FitnessEntry[];
  categories: Category[];
  userProfile: UserProfile | null;
  canSync: boolean;
  lastSyncTime: string | null;
  isLight: boolean;
  /** Broj promena u offline queue-u koje čekaju cloud sync. */
  pendingQueueCount?: number;
}

export function SyncStatus({
  currentUser,
  tasks,
  fitnessEntries,
  categories,
  userProfile,
  canSync,
  lastSyncTime,
  isLight,
  pendingQueueCount = 0,
}: SyncStatusProps) {
  const [isPushing, setIsPushing] = useState(false);
  const [pushResult, setPushResult] = useState<string | null>(null);
  const [pushFailed, setPushFailed] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleForceSync = async () => {
    if (!currentUser || !canSync) return;
    haptic.mediumClick();
    setIsPushing(true);
    setPushResult(null);
    setPushFailed(false);

    let taskSuccess = 0;
    let taskFail = 0;
    let fitnessSuccess = 0;
    let fitnessFail = 0;
    let catSuccess = 0;
    let catFail = 0;
    let profileOk = false;

    for (const task of tasks) {
      try {
        await saveUserTaskToFirestore(currentUser.uid, task);
        taskSuccess++;
      } catch (err) {
        console.error('[ForcePush] Task failed:', task.id, err);
        taskFail++;
      }
    }

    for (const entry of fitnessEntries) {
      try {
        await saveFitnessEntryToFirestore(currentUser.uid, entry);
        fitnessSuccess++;
      } catch (err) {
        console.error('[ForcePush] Fitness entry failed:', entry.id, err);
        fitnessFail++;
      }
    }

    for (const cat of categories) {
      try {
        await saveUserCategoryToFirestore(currentUser.uid, cat);
        catSuccess++;
      } catch (err) {
        console.error('[ForcePush] Category failed:', cat.id, err);
        catFail++;
      }
    }

    if (userProfile) {
      try {
        await saveUserProfileToFirestore(currentUser.uid, userProfile);
        profileOk = true;
      } catch (err) {
        console.error('[ForcePush] Profile failed:', err);
      }
    }

    setIsPushing(false);
    const parts: string[] = [];
    if (tasks.length > 0) parts.push(pickText(`${taskSuccess}/${tasks.length} zadataka`, `${taskSuccess}/${tasks.length} tasks`));
    if (fitnessEntries.length > 0) parts.push(pickText(`${fitnessSuccess}/${fitnessEntries.length} treninga`, `${fitnessSuccess}/${fitnessEntries.length} workouts`));
    if (categories.length > 0) parts.push(pickText(`${catSuccess}/${categories.length} kategorija`, `${catSuccess}/${categories.length} categories`));
    if (userProfile) parts.push(profileOk ? pickText('profil OK', 'profile OK') : pickText('profil nije prošao', 'profile failed'));
    const totalFail = taskFail + fitnessFail + catFail + (!profileOk && userProfile ? 1 : 0);
    setPushFailed(totalFail > 0);
    setPushResult(
      totalFail > 0
        ? pickText(`Sinhronizovano: ${parts.join(' + ')} (${totalFail} grešaka)`, `Synced ${parts.join(' + ')} (${totalFail} failed)`)
        : pickText(`Sinhronizovano: ${parts.join(' + ')}`, `Synced ${parts.join(' + ')}`),
    );

    setTimeout(() => setPushResult(null), 5000);
  };

  const isGuest = !!currentUser?.isGuest;
  const lastSyncLabel = lastSyncTime
    ? new Date(lastSyncTime).toLocaleString(getLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : pickText('Nikad', 'Never');

  const metrics = [
    { label: pickText('Zadaci', 'Tasks'), value: tasks.length },
    { label: pickText('Treninzi', 'Workouts'), value: fitnessEntries.length },
    { label: pickText('Kategorije', 'Categories'), value: categories.length },
    {
      label: pickText('Na čekanju', 'Queued'),
      value: pendingQueueCount,
      accent: pendingQueueCount > 0,
    },
  ];

  const syncedItems = [
    t('settings.tasks'),
    t('settings.categories'),
    t('settings.fitnessEntries'),
    t('settings.profile'),
    t('settings.notifications2'),
  ];

  return (
    <div className="space-y-3">
      {/* Status row */}
      <div
        className={`flex items-center gap-3 p-3 rounded-xl border ${
          isLight
            ? 'bg-black/[0.02] border-black/[0.05]'
            : 'bg-white/[0.02] border-white/[0.06]'
        }`}
      >
        <span
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            isGuest || !isOnline
              ? isLight
                ? 'bg-[#c6a667]/15 text-[#7a6233]'
                : 'bg-[#c6a667]/12 text-[#c6a667]'
              : 'bg-emerald-500/10 text-emerald-500'
          }`}
        >
          {isGuest || !isOnline ? <CloudOff className="w-4 h-4" /> : <Cloud className="w-4 h-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-xs font-semibold ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>
            {isGuest
              ? t('settings.guestMode')
              : isOnline
                ? t('settings.connected')
                : t('settings.offlineMode')}
          </p>
          <p className={`text-[10px] mt-0.5 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
            {isGuest
              ? t('settings.signInToSync')
              : `${t('settings.lastSync')} ${lastSyncLabel}`}
          </p>
        </div>
        {canSync ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 shrink-0">
            <CheckCircle className="w-3 h-3" />
            {pickText('Aktivno', 'Active')}
          </span>
        ) : (
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
              isLight ? 'bg-[#c6a667]/15 text-[#7a6233]' : 'bg-[#c6a667]/12 text-[#c6a667]'
            }`}
          >
            <AlertTriangle className="w-3 h-3" />
            {isGuest ? pickText('Gost', 'Guest') : pickText('Lokalno', 'Local')}
          </span>
        )}
      </div>

      {/* Counts */}
      <div className="grid grid-cols-4 gap-2">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className={`rounded-xl px-2 py-2 text-center ${
              isLight ? 'bg-black/[0.025]' : 'bg-white/[0.025]'
            }`}
          >
            <p
              className={`text-base leading-none font-heading ${
                metric.accent
                  ? isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'
                  : isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'
              }`}
            >
              {metric.value}
            </p>
            <p className={`text-[9px] font-semibold uppercase tracking-[0.08em] mt-1 truncate ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
              {metric.label}
            </p>
          </div>
        ))}
      </div>

      {/* Synced data types */}
      {!isGuest && (
        <div className={`text-[10px] space-y-1.5 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
          <p className="font-semibold flex items-center gap-1.5">
            <Dumbbell className="w-3 h-3" />
            {t('settings.syncedData')}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {syncedItems.map((item) => (
              <span
                key={item}
                className={`px-2 py-0.5 rounded-full ${
                  isLight ? 'bg-black/[0.035] text-stone-600' : 'bg-white/[0.04] text-white/50'
                }`}
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Force Sync Button */}
      {canSync && (tasks.length > 0 || fitnessEntries.length > 0 || categories.length > 0 || !!userProfile) && (
        <button
          type="button"
          onClick={handleForceSync}
          disabled={isPushing}
          className={`w-full min-h-10 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            isPushing
              ? 'bg-[#c6a667]/20 text-[#c6a667] cursor-wait'
              : 'bg-[#c6a667] text-[#14120e] hover:bg-[#d0b078] active:scale-[0.99]'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isPushing ? 'animate-spin' : ''}`} />
          {isPushing
            ? pickText('Sinhronizacija…', 'Syncing…')
            : pickText('Pošalji sve u cloud', 'Force Push to Cloud')}
        </button>
      )}

      {/* Push Result */}
      {pushResult && (
        <div
          className={`text-[11px] text-center font-medium py-2 px-3 rounded-lg ${
            pushFailed
              ? isLight
                ? 'bg-[#c24b3e]/8 text-[#a83a2e]'
                : 'bg-[#c24b3e]/12 text-[#e07a6c]'
              : isLight
                ? 'bg-emerald-500/10 text-emerald-700'
                : 'bg-emerald-500/10 text-emerald-400'
          }`}
        >
          {pushResult}
        </div>
      )}

      {!canSync && isGuest && (
        <div
          className={`text-[10px] leading-relaxed text-center py-2 px-3 rounded-lg ${
            isLight ? 'bg-[#c6a667]/10 text-[#7a6233]' : 'bg-[#c6a667]/10 text-[#c6a667]'
          }`}
        >
          {pickText(
            'Prijavi se da uključiš sinhronizaciju u cloudu. Zadaci se za sada čuvaju samo na ovom uređaju.',
            'Sign in to enable cloud sync. Tasks are stored on this device only for now.',
          )}
        </div>
      )}
    </div>
  );
}
