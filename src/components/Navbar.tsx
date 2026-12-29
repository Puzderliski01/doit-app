import React, { useState } from 'react';
import { Home, ListTodo, Dumbbell, Plus, Bell, FileText, Moon, Sun, Flame, LogOut, User, GraduationCap, Settings as SettingsIcon } from 'lucide-react';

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

  const tabs = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'tasks', label: 'Tasks', icon: <ListTodo className="w-4 h-4" /> },
    { id: 'study', label: 'Study', icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'fitness', label: 'Fitness', icon: <Dumbbell className="w-4 h-4" /> },
  ];

  const isGuest = currentUser?.isGuest || currentUser?.isLocal;

  return (
    <header
      className={`sticky top-[var(--statusbar-total)] z-40 ${
        isLight ? 'bg-white/80' : 'bg-[#0b0a09]/80'
      } backdrop-blur-2xl`}
      style={{
        boxShadow: isLight
          ? '0 1px 0 rgba(0,0,0,0.04)'
          : '0 1px 0 rgba(255,255,255,0.04)',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 py-2 min-h-14">
          {/* Logo */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#c6a667] flex items-center justify-center">
              <span className="text-[15px] font-heading font-semibold text-[#14120e] leading-none">D</span>
            </div>
            <span className={`text-sm font-heading font-medium tracking-wide ${isLight ? 'text-gray-900' : 'text-white'}`}>
              DoIT
            </span>
          </div>

          {/* Center Nav — na uskom desktop prozoru prelazi u drugi red i skroluje */}
          <nav className={`order-last w-full md:order-none md:w-auto max-w-full overflow-x-auto scrollbar-none flex gap-0.5 p-1 rounded-xl ${isLight ? 'bg-black/[0.04]' : 'bg-white/[0.03]'}`}>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => onViewChange(tab.id)}
                className={`shrink-0 flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                  currentView === tab.id
                    ? isLight
                      ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                      : 'bg-white/[0.08] text-white'
                    : isLight
                      ? 'text-gray-400 hover:text-gray-600'
                      : 'text-white/35 hover:text-white/55'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Notifications */}
            <button
              onClick={onOpenNotifications}
              className={`relative w-8 h-8 rounded-xl flex items-center justify-center transition-all ${
                isLight
                  ? 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                  : 'bg-white/5 text-white/40 hover:bg-white/10'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadNotifsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#c6a667] text-[#0b0a09] text-[9px] font-bold flex items-center justify-center">
                  {unreadNotifsCount > 9 ? '9+' : unreadNotifsCount}
                </span>
              )}
            </button>

            {/* Docs */}
            <button
              onClick={onOpenDocs}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all ${
                isLight
                  ? 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                  : 'bg-white/5 text-white/40 hover:bg-white/10'
              }`}
            >
              <FileText className="w-4 h-4" />
            </button>

            {/* Settings */}
            <button
              onClick={() => onViewChange('settings')}
              aria-label="Settings"
              title="Settings"
              aria-current={currentView === 'settings' ? 'page' : undefined}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all ${
                currentView === 'settings'
                  ? isLight
                    ? 'bg-[#c6a667]/15 text-[#7a6233]'
                    : 'bg-[#c6a667]/15 text-[#c6a667]'
                  : isLight
                    ? 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                    : 'bg-white/5 text-white/40 hover:bg-white/10'
              }`}
            >
              <SettingsIcon className="w-4 h-4" />
            </button>

            {/* FAB */}
            <div className="relative">
              <button
                onClick={() => setShowActions(!showActions)}
                className="w-8 h-8 rounded-lg bg-[#c6a667] hover:bg-[#d0b078] flex items-center justify-center transition-all active:scale-95"
              >
                <Plus className={`w-4 h-4 text-[#14120e] transition-transform ${showActions ? 'rotate-45' : ''}`} />
              </button>

              {/* Dropdown */}
              {showActions && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowActions(false)} />
                  <div className={`absolute right-0 top-12 z-50 w-48 py-2 rounded-xl border ${
                    isLight ? 'bg-white shadow-lg shadow-black/8 border-gray-100' : 'bg-[#191817] border-white/5'
                  }`}>
                    <button
                      onClick={() => { onOpenNewTask(); setShowActions(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium ${
                        isLight ? 'text-gray-700 hover:bg-gray-50' : 'text-white/80 hover:bg-white/5'
                      }`}
                    >
                      <ListTodo className="w-4 h-4 text-[#c6a667]" />
                      New Task
                    </button>
                    <button
                      onClick={() => { onLogWorkout(); setShowActions(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium ${
                        isLight ? 'text-gray-700 hover:bg-gray-50' : 'text-white/80 hover:bg-white/5'
                      }`}
                    >
                      <Flame className="w-4 h-4 text-[#c6a667]" />
                      Workout Mode
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              onClick={onToggleTheme}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all ${
                isLight
                  ? 'bg-[#c6a667]/12 text-[#7a6233] hover:bg-[#c6a667]/20'
                  : 'bg-white/5 text-white/50 hover:bg-white/10 hover:text-white/70'
              }`}
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* User */}
            {currentUser && !isGuest ? (
              <div className="relative">
                <button
                  onClick={() => setShowUserMenu(!showUserMenu)}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold ${
                    isLight ? 'bg-gray-100 text-gray-700' : 'bg-white/10 text-white/70'
                  }`}
                >
                  {currentUser.displayName?.[0]?.toUpperCase() || 'U'}
                </button>

                {showUserMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
                    <div className={`absolute right-0 top-12 z-50 w-56 py-2 rounded-xl border ${
                      isLight ? 'bg-white shadow-lg shadow-black/8 border-gray-100' : 'bg-[#191817] border-white/5'
                    }`}>
                      <div className={`px-4 py-2 border-b ${isLight ? 'border-gray-100' : 'border-white/5'}`}>
                        <p className={`text-xs font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{currentUser.displayName || 'User'}</p>
                        <p className={`text-[10px] mt-0.5 ${isLight ? 'text-gray-400' : 'text-white/30'}`}>{currentUser.email}</p>
                      </div>
                      {isGuest && (
                        <button
                          onClick={() => { onOpenAuth(); setShowUserMenu(false); }}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium ${
                            isLight ? 'text-gray-700 hover:bg-gray-50' : 'text-white/80 hover:bg-white/5'
                          }`}
                        >
                          <User className="w-4 h-4 text-[#c6a667]" />
                          Sign In / Sign Up
                        </button>
                      )}
                      <div className={`px-4 py-1.5 flex items-center gap-2 ${isLight ? 'text-gray-400' : 'text-white/20'}`}>
                        <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-[#7f9c78]' : 'bg-[#c24b3e]'}`}></span>
                        <span className="text-[10px]">{isOnline ? 'Online' : 'Offline'}</span>
                        {lastSyncTime && <span className="text-[10px] ml-auto">Synced {lastSyncTime}</span>}
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#c6a667]/30 text-[#c6a667] text-xs font-medium hover:bg-[#c6a667]/10 transition-all"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
