import React, { useEffect, useState } from 'react';
import { Home, ListTodo, Dumbbell, Plus, Bell, FileText, Moon, Sun, Flame, LogOut, User, GraduationCap, Settings as SettingsIcon } from 'lucide-react';
import { pickText, t } from '../i18n';

interface NavbarProps {
  currentView: string;
  onViewChange: (view: string) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenNewTask: () => void;
  onLogWorkout: () => void;
  onOpenNotifications: () => void;
  onOpenDocs: () => void;
  unreadNotifsCount: number;
  lastSyncTime: string | null;
  isOnline: boolean;
  currentUser: any;
  onOpenAuth: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onViewChange,
  theme,
  onToggleTheme,
  onOpenNewTask,
  onLogWorkout,
  onOpenNotifications,
  onOpenDocs,
  unreadNotifsCount,
  lastSyncTime,
  isOnline,
  currentUser,
  onOpenAuth,
}) => {
  const isLight = theme === 'light';
  const [showActions, setShowActions] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  useEffect(() => {
    if (!showActions && !showUserMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowActions(false);
        setShowUserMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showActions, showUserMenu]);

  const tabs = [
    { id: 'home', label: t('nav.home'), icon: <Home className="w-4 h-4" /> },
    { id: 'tasks', label: t('nav.tasks'), icon: <ListTodo className="w-4 h-4" /> },
    { id: 'study', label: pickText('Učenje', 'Study'), icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'fitness', label: t('nav.fitness'), icon: <Dumbbell className="w-4 h-4" /> },
  ];

  const isGuest = currentUser?.isGuest || currentUser?.isLocal;
  const iconButton = isLight
    ? 'bg-black/[0.04] text-stone-600 hover:bg-black/[0.07] hover:text-stone-800'
    : 'bg-white/[0.05] text-white/55 hover:bg-white/[0.09] hover:text-white/80';
  const menuSurface = isLight
    ? 'bg-white shadow-[0_12px_32px_rgba(26,25,23,0.12)] border-black/[0.06]'
    : 'bg-[#191817] border-white/[0.07]';
  const menuItem = isLight
    ? 'text-stone-700 hover:bg-black/[0.04]'
    : 'text-white/80 hover:bg-white/[0.05]';

  return (
    <header
      className={`sticky top-[var(--statusbar-total)] z-40 ${
        isLight ? 'bg-[#faf9f6]/85' : 'bg-[#0b0a09]/85'
      } backdrop-blur-2xl`}
      style={{
        boxShadow: isLight
          ? '0 1px 0 rgba(26,25,23,0.06)'
          : '0 1px 0 rgba(255,255,255,0.05)',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 py-2 min-h-14">
          {/* Logo */}
          <button
            type="button"
            onClick={() => onViewChange('home')}
            className="flex items-center gap-2.5 shrink-0 rounded-lg focus-brand"
            aria-label={pickText('DoIT — početna', 'DoIT — home')}
          >
            <span className="w-8 h-8 rounded-lg bg-[#c6a667] flex items-center justify-center">
              <span className="text-[15px] font-heading font-semibold text-[#14120e] leading-none">D</span>
            </span>
            <span className={`text-sm font-heading font-medium tracking-wide ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>
              DoIT
            </span>
          </button>

          {/* Center Nav — na uskom desktop prozoru prelazi u drugi red i skroluje */}
          <nav
            aria-label={pickText('Glavna navigacija', 'Main navigation')}
            className={`order-last w-full md:order-none md:w-auto max-w-full overflow-x-auto scrollbar-none flex gap-0.5 p-1 rounded-xl ${
              isLight ? 'bg-black/[0.04]' : 'bg-white/[0.035]'
            }`}
          >
            {tabs.map((tab) => {
              const active = currentView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onViewChange(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`shrink-0 flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs whitespace-nowrap transition-all ${
                    active
                      ? isLight
                        ? 'bg-white text-[#1a1917] font-semibold shadow-[0_1px_2px_rgba(26,25,23,0.07)]'
                        : 'bg-white/[0.09] text-[#f5f2ec] font-semibold'
                      : isLight
                        ? 'text-stone-500 font-medium hover:text-stone-800 hover:bg-black/[0.03]'
                        : 'text-white/55 font-medium hover:text-white/85 hover:bg-white/[0.04]'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Notifications */}
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={pickText('Obaveštenja', 'Notifications')}
              className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all ${iconButton}`}
            >
              <Bell className="w-[17px] h-[17px]" />
              {unreadNotifsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#c6a667] text-[#14120e] text-[9px] font-bold flex items-center justify-center">
                  {unreadNotifsCount > 9 ? '9+' : unreadNotifsCount}
                </span>
              )}
            </button>

            {/* Docs */}
            <button
              type="button"
              onClick={onOpenDocs}
              aria-label={pickText('Dokumentacija', 'Docs')}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${iconButton}`}
            >
              <FileText className="w-[17px] h-[17px]" />
            </button>

            {/* Settings — zadržan literalni aria-label zbog testova i pristupačnosti */}
            <button
              type="button"
              onClick={() => onViewChange('settings')}
              aria-label="Settings"
              title={t('settings.title')}
              aria-current={currentView === 'settings' ? 'page' : undefined}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                currentView === 'settings'
                  ? isLight
                    ? 'bg-[#c6a667]/15 text-[#7a6233]'
                    : 'bg-[#c6a667]/15 text-[#c6a667]'
                  : iconButton
              }`}
            >
              <SettingsIcon className="w-[17px] h-[17px]" />
            </button>

            {/* FAB */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowActions(!showActions)}
                aria-label={pickText('Brze akcije', 'Quick actions')}
                aria-expanded={showActions}
                className="w-9 h-9 rounded-lg bg-[#c6a667] hover:bg-[#d0b078] flex items-center justify-center transition-all active:scale-95"
              >
                <Plus className={`w-4 h-4 text-[#14120e] transition-transform ${showActions ? 'rotate-45' : ''}`} />
              </button>

              {/* Dropdown */}
              {showActions && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowActions(false)} />
                  <div className={`absolute right-0 top-11 z-50 w-52 py-2 rounded-xl border ${menuSurface}`}>
                    <button
                      type="button"
                      onClick={() => { onOpenNewTask(); setShowActions(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium ${menuItem}`}
                    >
                      <ListTodo className="w-4 h-4 text-[#c6a667]" />
                      {pickText('Novi zadatak', 'New Task')}
                    </button>
                    <button
                      type="button"
                      onClick={() => { onLogWorkout(); setShowActions(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium ${menuItem}`}
                    >
                      <Flame className="w-4 h-4 text-[#c6a667]" />
                      {pickText('Trening', 'Workout Mode')}
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isLight ? pickText('Tamna tema', 'Dark theme') : pickText('Svetla tema', 'Light theme')}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                isLight
                  ? 'bg-[#c6a667]/12 text-[#7a6233] hover:bg-[#c6a667]/20'
                  : 'bg-white/[0.05] text-white/55 hover:bg-white/[0.09] hover:text-white/80'
              }`}
            >
              {isLight ? <Moon className="w-[17px] h-[17px]" /> : <Sun className="w-[17px] h-[17px]" />}
            </button>

            {/* User */}
            {currentUser && !isGuest ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowUserMenu(!showUserMenu)}
                  aria-label={pickText('Korisnički meni', 'User menu')}
                  aria-expanded={showUserMenu}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold ${
                    isLight ? 'bg-black/[0.05] text-stone-700 hover:bg-black/[0.08]' : 'bg-white/[0.08] text-white/75 hover:bg-white/[0.12]'
                  }`}
                >
                  {currentUser.displayName?.[0]?.toUpperCase() || 'U'}
                </button>

                {showUserMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
                    <div className={`absolute right-0 top-11 z-50 w-60 py-2 rounded-xl border ${menuSurface}`}>
                      <div className={`px-4 py-2 border-b ${isLight ? 'border-black/[0.05]' : 'border-white/[0.06]'}`}>
                        <p className={`text-xs font-semibold ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>
                          {currentUser.displayName || pickText('Korisnik', 'User')}
                        </p>
                        <p className={`text-[10px] mt-0.5 truncate ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                          {currentUser.email}
                        </p>
                      </div>
                      {isGuest && (
                        <button
                          type="button"
                          onClick={() => { onOpenAuth(); setShowUserMenu(false); }}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium ${menuItem}`}
                        >
                          <User className="w-4 h-4 text-[#c6a667]" />
                          {pickText('Prijavi se / Registruj se', 'Sign In / Sign Up')}
                        </button>
                      )}
                      <div className={`px-4 py-1.5 flex items-center gap-2 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                        <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-[#7f9c78]' : 'bg-[#c24b3e]'}`}></span>
                        <span className="text-[10px]">{isOnline ? pickText('Na mreži', 'Online') : pickText('Bez mreže', 'Offline')}</span>
                        {lastSyncTime && (
                          <span className="text-[10px] ml-auto">
                            {pickText('Sinhronizovano', 'Synced')} {lastSyncTime}
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                  isLight
                    ? 'border-[#c6a667]/45 text-[#7a6233] hover:bg-[#c6a667]/10'
                    : 'border-[#c6a667]/35 text-[#c6a667] hover:bg-[#c6a667]/10'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                {pickText('Prijavi se', 'Sign In')}
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
