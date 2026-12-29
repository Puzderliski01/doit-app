import React from 'react';
import { WifiOff, Wifi } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface OfflineIndicatorProps {
  isOnline: boolean;
  theme: 'dark' | 'light';
  /** Broj promena koje čekaju sync u offline queue-u. */
  pendingCount?: number;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ isOnline, theme, pendingCount = 0 }) => {
  const isLight = theme === 'light';
  const visible = !isOnline || pendingCount > 0;
  const syncing = isOnline && pendingCount > 0;
  const countLabel = `${pendingCount} queued ${pendingCount === 1 ? 'change' : 'changes'}`;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="fixed top-[calc(var(--statusbar-total)_+_1rem)] left-1/2 -translate-x-1/2 z-50"
        >
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-2 px-4 py-2.5 rounded-full border backdrop-blur-xl shadow-2xl ${
              syncing
                ? isLight
                  ? 'bg-sky-50 border-sky-200 text-sky-900'
                  : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                : isLight
                  ? 'bg-[#faf6ee] border-[#c6a667]/30 text-stone-900'
                  : 'bg-[#c6a667]/10 border-[#c6a667]/30 text-[#c6a667]'
            }`}
          >
            {syncing ? (
              <Wifi className="w-4 h-4 animate-pulse" />
            ) : (
              <WifiOff className="w-4 h-4 animate-pulse" />
            )}
            <span className="text-xs font-semibold">
              {syncing
                ? `Syncing ${countLabel}…`
                : pendingCount > 0
                  ? `Offline Mode • ${countLabel} • will sync when reconnected`
                  : 'Offline Mode • Changes will sync when reconnected'}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
