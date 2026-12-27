import React, { useState, useEffect, useMemo } from 'react';
import { UserProfile } from '../types';
import { getRankInfo, RANKS, getProgressToNextRank } from '../utils/fitness';
import { EMPTY_HOUSE_XP_SUMMARY, withHouseXP, type HouseXPSummary } from '../house/xpBridge';
import { fetchPublicLeaderboard, LeaderboardUser } from '../firebase';
import { Trophy, Zap, Target, TrendingUp, Users, Eye, EyeOff, Crown } from 'lucide-react';
import { haptic } from '../utils/haptics';

interface LeaderboardProps {
  theme: 'dark' | 'light';
  userProfile: UserProfile;
  onProfileUpdate?: (updates: Partial<UserProfile>) => void;
  currentUserUid?: string;
  isGuest?: boolean;
  userPhotoURL?: string | null;
  /** Kućni XP/bodovi — ulaze u ukupan XP i rang (Faza 2: Zadaci ↔ Fitnes) */
  houseSummary?: HouseXPSummary;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({
  theme,
  userProfile,
  onProfileUpdate,
  currentUserUid,
  isGuest,
  userPhotoURL,
  houseSummary = EMPTY_HOUSE_XP_SUMMARY,
}) => {
  const isLight = theme === 'light';
  // Ukupan XP = trening + kuća (izvedeno, ne upisuje se u profil)
  const stats = useMemo(
    () => withHouseXP(userProfile.fitnessStats, houseSummary.xp),
    [userProfile.fitnessStats, houseSummary.xp],
  );
  const rankInfo = getRankInfo(stats.rank);
  const progress = getProgressToNextRank(stats.xp);
  const currentRankIndex = RANKS.findIndex((r) => r.rank === stats.rank);

  const [publicUsers, setPublicUsers] = useState<LeaderboardUser[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);
  const isPublic = userProfile.leaderboardPublic ?? true;

  useEffect(() => {
    setLoadingLeaderboard(true);
    fetchPublicLeaderboard().then((users) => {
      setPublicUsers(users);
      setLoadingLeaderboard(false);
    }).catch(() => setLoadingLeaderboard(false));
  }, []);

  // Merge current user (always shown) with public users
  const allUsers = useMemo(() => {
    const currentUserEntry: LeaderboardUser = {
      uid: currentUserUid || 'local',
      displayName: userProfile.displayName || 'You',
      photoURL: userPhotoURL || '',
      xp: stats.xp,
      rank: stats.rank,
      totalWorkouts: stats.totalWorkouts,
      currentStreak: stats.currentStreak,
      isCurrentUser: true,
    };

    // Remove current user from public list if present (avoid duplicates)
    const others = publicUsers.filter((u) => u.uid !== currentUserUid);

    // Merge and sort by XP
    const merged = [...others, currentUserEntry];
    merged.sort((a, b) => b.xp - a.xp);
    return merged;
  }, [publicUsers, currentUserUid, stats, userProfile]);

  const handleTogglePublic = () => {
    haptic.mediumClick();
    onProfileUpdate?.({ leaderboardPublic: !isPublic });
  };

  const formatXp = (xp: number) => {
    if (xp >= 1000000) return `${(xp / 1000000).toFixed(1)}M`;
    if (xp >= 1000) return `${(xp / 1000).toFixed(1)}k`;
    return xp.toString();
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className={`text-2xl font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
            Leaderboard
          </h1>
          <p className={`text-sm mt-1 ${isLight ? 'text-stone-500' : 'text-white/60'}`}>
            Your rank and community standings
          </p>
        </div>
        {!isGuest && (
          <button
            onClick={handleTogglePublic}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
              isPublic
                ? isLight ? 'bg-[#7f9c78]/[0.06] border-[#7f9c78]/25 text-[#5f7c58]' : 'bg-[#7f9c78]/10 border-[#7f9c78]/20 text-[#7f9c78]'
                : isLight ? 'bg-stone-100 border-stone-200 text-stone-600' : 'bg-white/5 border-white/10 text-white/60'
            }`}
          >
            {isPublic ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {isPublic ? 'Public' : 'Private'}
          </button>
        )}
      </div>

      {/* Current Rank Card */}
      <div className={`rounded-2xl p-5 border relative overflow-hidden ${
        isLight
          ? 'bg-[#c6a667]/[0.07] border-[#c6a667]/25'
          : 'bg-[#c6a667]/[0.05] border-[#c6a667]/20'
      }`}>
        <div className="flex items-center gap-4 mb-4">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl"
            style={{ background: `${rankInfo.color}20`, border: `2px solid ${rankInfo.color}40`, boxShadow: `0 0 20px ${rankInfo.color}30` }}>
            {rankInfo.icon}
          </div>
          <div>
            <p className={`text-xs font-medium ${isLight ? 'text-stone-500' : 'text-white/50'}`}>Current Rank</p>
            <p className="text-2xl font-bold" style={{ color: rankInfo.color }}>{stats.rank}</p>
          </div>
        </div>
        <div className={`rounded-xl p-3 ${isLight ? 'bg-white/50' : 'bg-white/5'}`}>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-medium ${isLight ? 'text-stone-600' : 'text-white/60'}`}>
              Progress to next rank
            </span>
            <span className="text-xs font-bold text-[#c6a667]">
              {progress.percent}%
            </span>
          </div>
          <div className={`h-2 rounded-full overflow-hidden ${isLight ? 'bg-stone-200' : 'bg-white/10'}`}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${progress.percent}%`, background: rankInfo.color }}
            />
          </div>
          <p className={`text-[10px] mt-1.5 ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
            {progress.current} / {progress.needed} XP
          </p>
          {houseSummary.xp > 0 && (
            <p className={`text-[10px] mt-0.5 ${isLight ? 'text-stone-500' : 'text-white/50'}`}>
              🏠 +{houseSummary.xp} XP iz kuće · ukupno {stats.xp} XP ({houseSummary.shifts} smena)
            </p>
          )}
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className={`p-4 rounded-2xl border text-center ${
          isLight ? 'bg-white border-stone-200' : 'bg-white/5 border-white/10'
        }`}>
          <Zap className="w-5 h-5 mx-auto mb-1 text-[#c6a667]" />
          <p className={`text-lg font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
            {formatXp(stats.xp)}
          </p>
          <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>Total XP</p>
        </div>
        <div className={`p-4 rounded-2xl border text-center ${
          isLight ? 'bg-white border-stone-200' : 'bg-white/5 border-white/10'
        }`}>
          <Target className="w-5 h-5 mx-auto mb-1 text-[#6e8ca0]" />
          <p className={`text-lg font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
            {stats.totalWorkouts}
          </p>
          <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>Workouts</p>
        </div>
        <div className={`p-4 rounded-2xl border text-center ${
          isLight ? 'bg-white border-stone-200' : 'bg-white/5 border-white/10'
        }`}>
          <TrendingUp className="w-5 h-5 mx-auto mb-1 text-[#7f9c78]" />
          <p className={`text-lg font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
            {stats.currentStreak}
          </p>
          <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>Day Streak</p>
        </div>
      </div>

      {/* Community Leaderboard */}
      <div className={`rounded-2xl border overflow-hidden ${
        isLight ? 'border-stone-200' : 'border-white/10'
      }`}>
        <div className={`px-4 py-3 border-b flex items-center gap-2 ${isLight ? 'border-stone-200 bg-stone-50' : 'border-white/10 bg-white/5'}`}>
          <Users className={`w-4 h-4 ${isLight ? 'text-stone-400' : 'text-white/40'}`} />
          <h3 className={`text-xs font-bold uppercase tracking-widest ${isLight ? 'text-stone-500' : 'text-white/50'}`}>
            Community Leaderboard
          </h3>
        </div>
        <div className="divide-y divide-stone-100 dark:divide-white/5">
          {loadingLeaderboard ? (
            <div className="p-6 text-center">
              <p className={`text-xs ${isLight ? 'text-stone-400' : 'text-white/40'}`}>Loading leaderboard...</p>
            </div>
          ) : allUsers.length === 0 ? (
            <div className="p-6 text-center">
              <Trophy className={`w-8 h-8 mx-auto mb-2 ${isLight ? 'text-stone-300' : 'text-white/20'}`} />
              <p className={`text-xs ${isLight ? 'text-stone-400' : 'text-white/40'}`}>No profiles yet. Be the first!</p>
              {!isPublic && !isGuest && (
                <button
                  onClick={handleTogglePublic}
                  className="mt-2 text-xs font-bold text-[#c6a667] hover:text-[#7a6233] cursor-pointer"
                >
                  Make your profile public →
                </button>
              )}
            </div>
          ) : (
            allUsers.map((user, index) => {
              const isCurrentUser = user.uid === currentUserUid;
              const userRank = RANKS.find((r) => r.rank === user.rank);
              return (
                <div
                  key={user.uid}
                  className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                    isCurrentUser
                      ? isLight
                        ? 'bg-[#c6a667]/[0.06] border-l-4 border-l-[#c6a667]'
                        : 'bg-[#c6a667]/10 border-l-4 border-l-[#c6a667]'
                      : ''
                  }`}
                >
                  <span className={`w-8 text-center text-xs font-bold ${
                    index === 0 ? 'text-[#c6a667]' : index === 1 ? 'text-stone-400' : index === 2 ? 'text-[#c6a667]'
                    : isLight ? 'text-stone-400' : 'text-white/40'
                  }`}>
                    {index < 3 ? ['🥇','🥈','🥉'][index] : `#${index + 1}`}
                  </span>
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden ${
                    isLight ? 'bg-stone-100 text-stone-600' : 'bg-white/10 text-white/60'
                  }`}>
                    {user.photoURL ? (
                      <img src={user.photoURL} alt="" className="w-10 h-10 rounded-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      user.displayName[0]?.toUpperCase()
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold truncate ${
                      isCurrentUser ? 'text-[#c6a667]' : isLight ? 'text-stone-800' : 'text-white/90'
                    }`}>
                      {user.displayName} {isCurrentUser && <span className="text-[10px] opacity-60">(you)</span>}
                    </p>
                    <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
                      {userRank?.icon} {user.rank} · {user.totalWorkouts} workouts · {user.currentStreak}d streak
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
                      {formatXp(user.xp)}
                    </p>
                    <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/40'}`}>XP</p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Full Rank Ladder */}
      <div className={`rounded-2xl border overflow-hidden ${
        isLight ? 'border-stone-200' : 'border-white/10'
      }`}>
        <div className={`px-4 py-3 border-b ${isLight ? 'border-stone-200 bg-stone-50' : 'border-white/10 bg-white/5'}`}>
          <h3 className={`text-xs font-bold uppercase tracking-widest ${isLight ? 'text-stone-500' : 'text-white/50'}`}>
            All Ranks
          </h3>
        </div>
        <div className="divide-y divide-stone-100 dark:divide-white/5">
          {RANKS.map((rank, index) => {
            const isCurrentOrPast = index <= currentRankIndex;
            const isCurrent = rank.rank === stats.rank;
            return (
              <div
                key={rank.rank}
                className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                  isCurrent
                    ? isLight
                      ? 'bg-[#c6a667]/[0.06] border-l-4 border-l-[#c6a667]'
                      : 'bg-[#c6a667]/10 border-l-4 border-l-[#c6a667]'
                    : isCurrentOrPast
                    ? isLight
                      ? 'bg-stone-50/50'
                      : 'bg-white/[0.02]'
                    : ''
                }`}
              >
                <span className={`w-8 text-center text-xs font-bold ${
                  isCurrent
                    ? 'text-[#c6a667]'
                    : isCurrentOrPast
                    ? isLight ? 'text-stone-600' : 'text-white/60'
                    : isLight ? 'text-stone-300' : 'text-white/20'
                }`}>
                  {index + 1}
                </span>
                <span className={`text-xl ${
                  isCurrentOrPast ? '' : 'grayscale opacity-40'
                }`}>
                  {rank.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-bold ${
                    isCurrent
                      ? 'text-[#c6a667]'
                      : isCurrentOrPast
                      ? isLight ? 'text-stone-800' : 'text-white/90'
                      : isLight ? 'text-stone-400' : 'text-white/30'
                  }`}>
                    {rank.label}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`text-xs font-mono ${
                    isCurrentOrPast
                      ? isLight ? 'text-stone-600' : 'text-white/50'
                      : isLight ? 'text-stone-300' : 'text-white/20'
                  }`}>
                    {formatXp(rank.minXP)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
