import React, { useEffect, useState } from 'react';
import { Home, ListTodo, Dumbbell, Settings, Plus, X, Flame, GraduationCap } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { pickText, t } from '../i18n';

interface MobileNavProps {
  currentView: string;
  onViewChange: (view: string) => void;
  onNewTask: () => void;
  onLogWorkout: () => void;
  theme: 'dark' | 'light';
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentView,
  onViewChange,
  onNewTask,
  onLogWorkout,
  theme,
}) => {
  const isLight = theme === 'light';
  const [showActions, setShowActions] = useState(false);

  useEffect(() => {
    if (!showActions) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowActions(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showActions]);

  const tabs = [
    { id: 'home', label: t('nav.home'), icon: <Home className="w-[21px] h-[21px]" /> },
    { id: 'tasks', label: t('nav.tasks'), icon: <ListTodo className="w-[21px] h-[21px]" /> },
    { id: 'fab', label: '', icon: <Plus className="w-6 h-6" /> },
    { id: 'fitness', label: t('nav.fitness'), icon: <Dumbbell className="w-[21px] h-[21px]" /> },
    { id: 'settings', label: t('nav.settings'), icon: <Settings className="w-[21px] h-[21px]" /> },
  ];

  const actions = [
    {
      label: pickText('Novi zadatak', 'New task'),
      hint: pickText('Brzo dodaj obavezu', 'Quickly add a to-do'),
      icon: <ListTodo className="w-5 h-5" />,
      iconClass: isLight
        ? 'bg-[#c6a667]/15 text-[#7a6233]'
        : 'bg-[#c6a667]/15 text-[#c6a667]',
      onClick: () => { onNewTask(); setShowActions(false); },
    },
    {
      label: pickText('Trening', 'Workout'),
      hint: pickText('Zapiši trening', 'Log a workout'),
      icon: <Flame className="w-5 h-5" />,
      iconClass: isLight
        ? 'bg-[#c6a667]/15 text-[#7a6233]'
        : 'bg-[#c6a667]/15 text-[#c6a667]',
      onClick: () => { onLogWorkout(); setShowActions(false); },
    },
    {
      label: pickText('Učenje / Fokus', 'Study / Focus'),
      hint: pickText('Otvori učenje', 'Open study mode'),
      icon: <GraduationCap className="w-5 h-5" />,
      iconClass: isLight
        ? 'bg-[#c6a667]/15 text-[#7a6233]'
        : 'bg-[#c6a667]/15 text-[#c6a667]',
      onClick: () => { onViewChange('study'); setShowActions(false); },
    },
  ];

  return (
    <>
      {/* Bottom action sheet iznad navigacije */}
      <AnimatePresence>
        {showActions && (
          <>
            <motion.div
              key="mobile-actions-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px]"
              onClick={() => setShowActions(false)}
            />
            <motion.div
              key="mobile-actions-sheet"
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              role="menu"
              aria-label={pickText('Brze akcije', 'Quick actions')}
              className={`fixed left-3 right-3 bottom-[calc(5rem+var(--safe-bottom,0px)+0.5rem)] z-50 rounded-2xl border p-2 ${
                isLight
                  ? 'bg-white border-black/[0.07] shadow-[0_18px_50px_rgba(26,25,23,0.16)]'
                  : 'bg-[#171614] border-white/[0.08] shadow-[0_18px_50px_rgba(0,0,0,0.55)]'
              }`}
            >
              {actions.map((action, i) => (
                <button
                  key={i}
                  type="button"
                  role="menuitem"
                  onClick={action.onClick}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors active:scale-[0.99] ${
                    isLight ? 'hover:bg-black/[0.035]' : 'hover:bg-white/[0.045]'
                  }`}
                >
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${action.iconClass}`}>
                    {action.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-semibold ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>
                      {action.label}
                    </span>
                    <span className={`block text-[11px] mt-0.5 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                      {action.hint}
                    </span>
                  </span>
                </button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Bottom Nav — 5 kolona */}
      <nav
        aria-label={pickText('Glavna navigacija', 'Main navigation')}
        className={`fixed bottom-0 left-0 right-0 z-50 safe-area-bottom ${
          isLight ? 'bg-white/95' : 'bg-[#121110]/95'
        } backdrop-blur-xl`}
        style={{
          boxShadow: isLight
            ? '0 -1px 0 rgba(26,25,23,0.06)'
            : '0 -1px 0 rgba(255,255,255,0.05)',
        }}
      >
        <div className="grid grid-cols-5 items-end px-2 pt-1.5 pb-1.5">
          {tabs.map((tab) => {
            if (tab.id === 'fab') {
              return (
                <div key={tab.id} className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowActions(!showActions)}
                    aria-label={pickText('Brze akcije', 'Quick actions')}
                    aria-expanded={showActions}
                    className="-mt-6 w-14 h-14 rounded-2xl bg-[#c6a667] hover:bg-[#d0b078] flex items-center justify-center shadow-[0_8px_22px_rgba(198,166,103,0.32)] active:scale-95 transition-all"
                  >
                    <span className={`transition-transform duration-200 ${showActions ? 'rotate-45' : ''}`}>
                      {showActions ? <X className="w-6 h-6 text-[#14120e]" /> : <span className="text-[#14120e]">{tab.icon}</span>}
                    </span>
                  </button>
                </div>
              );
            }

            const isActive = currentView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onViewChange(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-12 px-1 py-1 rounded-xl transition-colors ${
                  isActive
                    ? isLight
                      ? 'text-[#7a6233] bg-[#c6a667]/12'
                      : 'text-[#c6a667] bg-[#c6a667]/10'
                    : isLight
                      ? 'text-stone-500 hover:text-stone-700'
                      : 'text-white/45 hover:text-white/70'
                }`}
              >
                {tab.icon}
                <span className={`text-[10px] leading-tight ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
