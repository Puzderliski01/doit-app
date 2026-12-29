import React, { useState } from 'react';
import { Group, AuthUser } from '../types';
import { createGroup, joinGroup, leaveGroup, deleteGroup, refreshGroupJoinCode } from '../firebase';
import { Users, Plus, LogOut, Copy, RefreshCw, Trash2, Crown, UserPlus, X, Check, ChevronRight, Home } from 'lucide-react';
import { haptic } from '../utils/haptics';
import { t } from '../i18n';
import { isHouseGroup } from '../groups/houseGroup';
import { usePlan } from '../features/billing/usePlan';
import { canCreateGroup, canCreateHouse, planLimitMessage } from '../features/billing/plan';

interface GroupsManagerProps {
  theme: 'dark' | 'light';
  currentUser: AuthUser;
  groups: Group[];
  onSelectGroup: (group: Group) => void;
  /** Kuća (type: 'house') → prebaci na tab Kuća */
  onOpenHouse?: (group: Group) => void;
  /** Napravi cloud kuću (kuća + ogledalo u groups) */
  onCreateHouse?: (name: string) => Promise<boolean>;
  /** Pokušaj pridruživanja kući po kodu (pre fallback-a na običnu grupu) */
  onJoinHouse?: (code: string) => Promise<'joined' | 'not-found' | 'error'>;
  /** Napusti kuću (briše i ogledalo u groups) */
  onLeaveHouse?: () => Promise<void>;
  /** Korisnik već ima cloud kuću — ne nudi pravljenje druge */
  hasHouse?: boolean;
}

export const GroupsManager: React.FC<GroupsManagerProps> = ({
  theme,
  currentUser,
  groups,
  onSelectGroup,
  onOpenHouse,
  onCreateHouse,
  onJoinHouse,
  onLeaveHouse,
  hasHouse,
}) => {
  const isLight = theme === 'light';
  const { tier } = usePlan();
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [createType, setCreateType] = useState<'group' | 'house'>('group');
  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    if (!newGroupName.trim()) return;
    setLoading(true);
    setError('');
    try {
      if (createType === 'house' && onCreateHouse) {
        if (!canCreateHouse(hasHouse ? 1 : 0, tier)) {
          setError(planLimitMessage('houses', tier));
          setLoading(false);
          return;
        }
        const ok = await onCreateHouse(newGroupName.trim());
        if (!ok) {
          setError('Kreiranje kuće nije uspelo — proveri vezu i pokušaj ponovo.');
          setLoading(false);
          return;
        }
      } else {
        const groupCount = groups.filter((g) => !isHouseGroup(g)).length;
        if (!canCreateGroup(groupCount, tier)) {
          setError(planLimitMessage('groups', tier));
          setLoading(false);
          return;
        }
        await createGroup(newGroupName.trim(), newGroupDesc.trim(), currentUser);
      }
      setNewGroupName('');
      setNewGroupDesc('');
      setCreateType('group');
      setShowCreate(false);
    } catch {
      setError('Failed to create group');
    }
    setLoading(false);
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) return;
    setLoading(true);
    setError('');
    const code = joinCode.trim().toUpperCase();
    try {
      if (onJoinHouse) {
        const houseResult = await onJoinHouse(code);
        if (houseResult === 'joined') {
          setJoinCode('');
          setShowJoin(false);
          setLoading(false);
          return;
        }
        if (houseResult === 'error') {
          setError('Failed to join group');
          setLoading(false);
          return;
        }
      }
      const result = await joinGroup(code, currentUser);
      if (result) {
        setJoinCode('');
        setShowJoin(false);
      } else {
        setError('Invalid join code');
      }
    } catch {
      setError('Failed to join group');
    }
    setLoading(false);
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(code);
    haptic.lightTap();
    setTimeout(() => setCopied(null), 2000);
  };

  const handleRefreshCode = async (groupId: string) => {
    haptic.mediumClick();
    await refreshGroupJoinCode(groupId);
  };

  const handleLeave = async (groupId: string) => {
    haptic.deleteAction();
    await leaveGroup(groupId, currentUser.uid);
  };

  const handleDelete = async (groupId: string) => {
    haptic.deleteAction();
    await deleteGroup(groupId);
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className={`text-2xl font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
            {t('groups.title')}
          </h1>
          <p className={`text-sm mt-1 ${isLight ? 'text-stone-500' : 'text-white/60'}`}>
            {t('groups.subtitle')}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => { haptic.lightTap(); setShowJoin(!showJoin); setShowCreate(false); }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
              showJoin
                ? 'bg-[#c6a667] text-[#14120e] border-[#c6a667]'
                : isLight ? 'bg-white border-stone-200 text-stone-700' : 'bg-white/5 border-white/10 text-white/70'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            {t('groups.join')}
          </button>
          <button
            onClick={() => { haptic.lightTap(); setShowCreate(!showCreate); setShowJoin(false); }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
              showCreate
                ? 'bg-[#c6a667] text-[#14120e] border-[#c6a667]'
                : isLight ? 'bg-white border-stone-200 text-stone-700' : 'bg-white/5 border-white/10 text-white/70'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            {t('groups.create')}
          </button>
        </div>
      </div>

      {/* Join Form */}
      {showJoin && (
        <div className={`rounded-2xl p-4 border liquid-glass-card ${isLight ? 'border-stone-200' : 'border-white/10'}`}>
          <p className={`text-xs font-semibold mb-3 ${isLight ? 'text-stone-600' : 'text-white/60'}`}>
            {t('groups.joinCode')}
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder={t('groups.joinCodePlaceholder')}
              maxLength={6}
              className={`flex-1 px-4 py-3 rounded-xl border text-center text-lg font-mono font-bold tracking-[0.3em] ${
                isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
              }`}
            />
            <button
              onClick={handleJoin}
              disabled={loading || joinCode.length < 6}
              className="px-5 py-3 rounded-xl bg-[#c6a667] text-[#14120e] font-semibold text-sm disabled:opacity-40 cursor-pointer"
            >
              {loading ? '...' : t('groups.join')}
            </button>
          </div>
          {error && <p className="text-xs text-[#c24b3e] mt-2">{error}</p>}
        </div>
      )}

      {/* Create Form */}
      {showCreate && (
        <div className={`rounded-2xl p-4 border liquid-glass-card ${isLight ? 'border-stone-200' : 'border-white/10'}`}>
          <p className={`text-xs font-semibold mb-3 ${isLight ? 'text-stone-600' : 'text-white/60'}`}>
            {t('groups.createGroup')}
          </p>
          {onCreateHouse && (
            <div className="flex gap-2 mb-3">
              {(['group', 'house'] as const).map((type) => {
                const active = createType === type;
                const disabled = type === 'house' && !!hasHouse;
                return (
                  <button
                    key={type}
                    type="button"
                    disabled={disabled}
                    onClick={() => { setCreateType(type); setError(''); }}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      active
                        ? type === 'house'
                          ? 'bg-[#7f9c78] text-white border-[#7f9c78]'
                          : 'bg-[#c6a667] text-[#14120e] border-[#c6a667]'
                        : isLight
                          ? 'border-stone-200 text-stone-600'
                          : 'border-white/10 text-white/60'
                    } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                    {type === 'house' ? <Home className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
                    {type === 'house' ? 'Kuća' : 'Grupa'}
                  </button>
                );
              })}
            </div>
          )}
          {onCreateHouse && createType === 'house' && hasHouse && (
            <p className={`text-[11px] mb-2 ${isLight ? 'text-stone-500' : 'text-white/50'}`}>
              Već imaš kuću — napusti je u tabu Kuća da bi napravio/la novu.
            </p>
          )}
          <input
            type="text"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder={createType === 'house' ? 'Ime kuće (npr. Stan na Vračaru)' : t('groups.groupName')}
            className={`w-full px-4 py-3 rounded-xl border text-sm ${createType === 'house' ? 'mb-3' : 'mb-2'} ${
              isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
            }`}
          />
          {createType === 'group' && (
            <input
              type="text"
              value={newGroupDesc}
              onChange={(e) => setNewGroupDesc(e.target.value)}
              placeholder={t('groups.description')}
              className={`w-full px-4 py-3 rounded-xl border text-sm mb-3 ${
                isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
              }`}
            />
          )}
          <div className="flex gap-2">
            <button
              onClick={() => setShowCreate(false)}
              className={`flex-1 px-4 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                isLight ? 'border-stone-200 text-stone-600' : 'border-white/10 text-white/60'
              }`}
            >
              {t('groups.cancel')}
            </button>
            <button
              onClick={handleCreate}
              disabled={loading || !newGroupName.trim() || (createType === 'house' && !!hasHouse)}
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#c6a667] hover:bg-[#d0b078] text-[#14120e] text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              {loading ? '...' : createType === 'house' ? 'Napravi kuću' : t('groups.createGroup')}
            </button>
          </div>
          {error && <p className="text-xs text-[#c24b3e] mt-2">{error}</p>}
        </div>
      )}

      {/* Groups List */}
      {groups.length === 0 ? (
        <div className={`text-center py-16 rounded-2xl border ${isLight ? 'bg-white border-stone-200' : 'bg-white/5 border-white/10'}`}>
          <Users className={`w-12 h-12 mx-auto mb-3 ${isLight ? 'text-stone-300' : 'text-white/20'}`} />
          <p className={`text-sm font-semibold mb-1 ${isLight ? 'text-stone-700' : 'text-white/80'}`}>
            {t('groups.noGroupsYet')}
          </p>
          <p className={`text-xs ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
            {t('groups.noGroupsDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((group) => {
            const isAdmin = group.members.find((m) => m.uid === currentUser.uid)?.role === 'admin';
            const house = isHouseGroup(group);
            return (
              <div
                key={group.id}
                className={`rounded-2xl border overflow-hidden liquid-glass-card ${
                  isLight ? 'border-stone-200' : 'border-white/10'
                }`}
              >
                {/* Group Header */}
                <div
                  className={`px-4 py-3 flex items-center gap-3 cursor-pointer transition-colors ${
                    isLight ? 'hover:bg-stone-50' : 'hover:bg-white/5'
                  }`}
                  onClick={() => { haptic.lightTap(); onSelectGroup(group); }}
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold text-white shrink-0"
                    style={{ background: group.color || '#c6a667' }}
                  >
                    {house ? <Home className="w-5 h-5" /> : group.name[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className={`text-sm font-bold truncate ${isLight ? 'text-stone-900' : 'text-white'}`}>
                        {group.name}
                      </p>
                      {house && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#7f9c78]/15 text-[#7f9c78] text-[9px] font-bold uppercase tracking-wider shrink-0">
                          <Home className="w-2.5 h-2.5" /> Kuća
                        </span>
                      )}
                    </div>
                    <p className={`text-[10px] truncate ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
                      {group.members.length} member{group.members.length !== 1 ? 's' : ''} · {group.description || 'No description'}
                    </p>
                  </div>
                  <ChevronRight className={`w-4 h-4 shrink-0 ${isLight ? 'text-stone-300' : 'text-white/30'}`} />
                </div>

                {/* Join Code + Members */}
                <div className={`px-4 py-3 border-t ${isLight ? 'border-stone-100' : 'border-white/5'}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[10px] font-semibold uppercase tracking-wider ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
                      {t('groups.joinCodeLabel')}
                    </span>
                    {isAdmin && !house && (
                      <button
                        onClick={() => handleRefreshCode(group.id)}
                        className={`text-[10px] flex items-center gap-1 cursor-pointer ${isLight ? 'text-stone-400 hover:text-stone-600' : 'text-white/40 hover:text-white/60'}`}
                      >
                        <RefreshCw className="w-3 h-3" /> {t('groups.refresh')}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    <code className={`flex-1 text-center py-2 rounded-lg text-lg font-mono font-bold tracking-[0.2em] ${
                      isLight ? 'bg-stone-100 text-stone-800' : 'bg-white/5 text-white'
                    }`}>
                      {group.joinCode}
                    </code>
                    <button
                      onClick={() => handleCopyCode(group.joinCode)}
                      className="p-2 rounded-lg bg-[#c6a667]/10 text-[#c6a667] cursor-pointer"
                    >
                      {copied === group.joinCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Members */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {group.members.map((m) => (
                      <div
                        key={m.uid}
                        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium ${
                          isLight ? 'bg-stone-100 text-stone-600' : 'bg-white/5 text-white/60'
                        }`}
                        title={m.email}
                      >
                        {m.photoURL ? (
                          <img src={m.photoURL} alt="" className="w-4 h-4 rounded-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <span className="w-4 h-4 rounded-full bg-stone-300 dark:bg-white/20 flex items-center justify-center text-[8px]">
                            {m.emoji || m.displayName[0]?.toUpperCase()}
                          </span>
                        )}
                        {m.displayName}
                        {m.role === 'admin' && <Crown className="w-3 h-3 text-[#c6a667]" />}
                      </div>
                    ))}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 mt-3">
                    {house && onOpenHouse ? (
                      <button
                        onClick={() => { haptic.lightTap(); onOpenHouse(group); }}
                        className="flex-1 py-2 rounded-xl bg-[#7f9c78] text-white text-xs font-bold cursor-pointer"
                      >
                        Otvori kuću
                      </button>
                    ) : (
                      <button
                        onClick={() => onSelectGroup(group)}
                        className="flex-1 py-2 rounded-xl bg-[#c6a667] hover:bg-[#d0b078] text-[#14120e] text-xs font-bold cursor-pointer"
                      >
                        {t('groups.openTasks')}
                      </button>
                    )}
                    {house && onOpenHouse && (
                      <button
                        onClick={() => { haptic.lightTap(); onSelectGroup(group); }}
                        className="px-3 py-2 rounded-xl bg-[#7f9c78]/10 text-[#7f9c78] text-xs font-bold cursor-pointer"
                      >
                        Zadaci
                      </button>
                    )}
                    {house ? (
                      <button
                        onClick={() => {
                          haptic.deleteAction();
                          if (onLeaveHouse) onLeaveHouse();
                          else handleLeave(group.id);
                        }}
                        className="p-2 rounded-xl bg-[#c24b3e]/10 text-[#c24b3e] cursor-pointer"
                        title="Napusti kuću"
                      >
                        <LogOut className="w-4 h-4" />
                      </button>
                    ) : isAdmin ? (
                      <button
                        onClick={() => handleDelete(group.id)}
                        className="p-2 rounded-xl bg-[#c24b3e]/10 text-[#c24b3e] cursor-pointer"
                        title={t('groups.deleteGroup')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        onClick={() => handleLeave(group.id)}
                        className="p-2 rounded-xl bg-[#c24b3e]/10 text-[#c24b3e] cursor-pointer"
                        title={t('groups.leaveGroup')}
                      >
                        <LogOut className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
