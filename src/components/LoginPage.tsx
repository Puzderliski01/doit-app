import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import {
  LogIn,
  UserPlus,
  User as UserIcon,
  Mail,
  Lock,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  CloudOff,
  Dumbbell,
  Home,
  ListChecks,
  Target,
} from 'lucide-react';
import {
  signInWithGoogle,
  loginWithEmail,
  registerWithEmail,
  saveLocalAuthSession,
} from '../firebase';
import { AuthUser } from '../types';
import { haptic } from '../utils/haptics';
import {
  APP_DOWNLOAD_URL,
  LANDING_HASH,
} from '../features/platform/landing';
import { privacyUrl } from '../features/brand/brand';
import { BrandMark } from './BrandMark';
import { getLanguage, setLanguage } from '../i18n';
import {
  LOGIN_COPY,
  authMethodsFor,
  mapAuthError,
  pickLoginLanguage,
  type LoginLanguage,
} from '../features/auth/loginCopy';

interface LoginPageProps {
  onAuthSuccess: (user: AuthUser) => void;
  onContinueGuest: () => void;
}

const FEATURE_ICONS = [ListChecks, Home, Dumbbell, Target];

export const LoginPage: React.FC<LoginPageProps> = ({
  onAuthSuccess,
  onContinueGuest,
}) => {
  const [lang, setLangState] = useState<LoginLanguage>(() => pickLoginLanguage(getLanguage()));
  const copy = LOGIN_COPY[lang];
  const isNative = Capacitor.isNativePlatform();
  const methods = authMethodsFor({ isNative });

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showEmailForm, setShowEmailForm] = useState(false);

  const switchLanguage = (next: LoginLanguage) => {
    haptic.lightTap();
    setLangState(next);
    setLanguage(next);
    setError(null);
  };

  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      setError(null);
      haptic.mediumClick();
      const user = await signInWithGoogle();
      const authUser: AuthUser = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        isLocal: false,
        isGuest: false,
      };
      setSuccessMsg(copy.welcomeBack(user.displayName || user.email || ''));
      saveLocalAuthSession(authUser);
      setTimeout(() => onAuthSuccess(authUser), 500);
    } catch (err) {
      console.error('Google Sign In Error:', err);
      setError(mapAuthError(err as { code?: string; message?: string }, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError(copy.errors.missingFields);
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError(copy.errors.passwordMin);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      haptic.mediumClick();

      let authUser: AuthUser;
      if (mode === 'signin') {
        const user = await loginWithEmail(email, password);
        authUser = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || email.split('@')[0],
          photoURL: user.photoURL,
          isLocal: false,
          isGuest: false,
        };
        setSuccessMsg(copy.welcomeBack(authUser.displayName || ''));
      } else {
        const user = await registerWithEmail(email, password, displayName);
        authUser = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || displayName || email.split('@')[0],
          photoURL: user.photoURL,
          isLocal: false,
          isGuest: false,
        };
        setSuccessMsg(copy.accountCreated(authUser.displayName || ''));
      }

      saveLocalAuthSession(authUser);
      setTimeout(() => onAuthSuccess(authUser), 500);
    } catch (err) {
      console.error('Auth error:', err);
      setError(mapAuthError(err as { code?: string; message?: string }, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleGuestEntry = () => {
    haptic.lightTap();
    const guestUser: AuthUser = {
      uid: 'guest_user',
      email: null,
      displayName: copy.guestName,
      photoURL: null,
      isLocal: true,
      isGuest: true,
    };
    saveLocalAuthSession(guestUser);
    onContinueGuest();
  };

  return (
    <div className="min-h-screen w-full bg-[#0b0a09] text-white flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden selection:bg-[#c6a667]/30 selection:text-[#e8d7ae]">
      {/* Jezik */}
      <div className="absolute right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))] z-20 flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] p-1">
        {(['sr', 'en'] as const).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => switchLanguage(code)}
            aria-pressed={lang === code}
            className={`min-h-7 rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              lang === code ? 'bg-[#c6a667] text-[#14120e]' : 'text-white/45 hover:text-white/80'
            }`}
          >
            {code}
          </button>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[400px] z-10 space-y-4 my-auto"
      >
        {/* Hero */}
        <div className="text-center space-y-4 pt-8">
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, type: 'spring', damping: 18 }}
            className="flex justify-center"
          >
            <BrandMark size={88} />
          </motion.div>

          <div>
            <motion.h1
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="font-heading text-4xl font-semibold tracking-tight"
            >
              Do<span className="text-[#c6a667]">IT</span>
            </motion.h1>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="text-sm text-white/45 mt-1.5 font-medium"
            >
              {copy.heroTagline}
            </motion.p>
          </div>

          {/* Feature pills */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="flex items-center justify-center gap-2 flex-wrap"
          >
            {copy.features.map((label, i) => {
              const Icon = FEATURE_ICONS[i] ?? ListChecks;
              return (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.4 + i * 0.06 }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.06]"
                >
                  <Icon className="w-3 h-3 text-[#c6a667]" />
                  <span className="text-[10px] text-white/55 font-medium">{label}</span>
                </motion.div>
              );
            })}
          </motion.div>
        </div>

        {/* Auth Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="bg-[#121110]/90 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-6 shadow-2xl shadow-black/60 space-y-4"
        >
          {/* Success */}
          <AnimatePresence>
            {successMsg && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-xs text-emerald-300"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                {successMsg}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2.5 text-xs text-red-300"
              >
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Google: web popup/redirect, native preko FirebaseAuthentication plugin-a */}
          {methods.google && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-2xl bg-white hover:bg-white/95 text-black font-semibold text-sm transition-all shadow-md active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                {copy.googleButton}
              </button>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-white/[0.06]" />
                <span className="text-[11px] uppercase tracking-widest text-white/25 font-semibold">
                  {copy.orDivider}
                </span>
                <div className="flex-1 h-px bg-white/[0.06]" />
              </div>
            </>
          )}

          {/* Email toggle */}
          {!showEmailForm ? (
            <button
              type="button"
              onClick={() => { haptic.lightTap(); setShowEmailForm(true); }}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] text-white/60 text-sm font-semibold transition-all cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              {copy.emailButton}
            </button>
          ) : (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              onSubmit={handleEmailAuth}
              className="space-y-3"
            >
              {/* Mode switcher */}
              <div className="grid grid-cols-2 p-1 bg-black/40 rounded-xl border border-white/5">
                <button
                  type="button"
                  onClick={() => { haptic.lightTap(); setMode('signin'); setError(null); }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-[#c6a667] text-[#14120e]'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  {copy.signInTab}
                </button>
                <button
                  type="button"
                  onClick={() => { haptic.lightTap(); setMode('signup'); setError(null); }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-[#c6a667] text-[#14120e]'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  {copy.signUpTab}
                </button>
              </div>

              {mode === 'signup' && (
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-white/30 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={copy.namePlaceholder}
                    autoComplete="name"
                    className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#c6a667]/60 transition-colors"
                  />
                </div>
              )}

              <div className="relative">
                <Mail className="w-4 h-4 text-white/30 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={copy.emailPlaceholder}
                  autoComplete="email"
                  className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#c6a667]/60 transition-colors"
                />
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-white/30 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={copy.passwordPlaceholder}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-[#c6a667]/60 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-[#c6a667] hover:bg-[#d0b078] text-[#14120e] font-bold text-sm active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-[#14120e]/30 border-t-[#14120e] rounded-full animate-spin" />
                ) : (
                  <>
                    {mode === 'signin' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                    {mode === 'signin' ? copy.submitSignIn : copy.submitSignUp}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); }}
                className="w-full text-center text-[11px] text-white/35 hover:text-white/60 transition-colors cursor-pointer"
              >
                {mode === 'signin' ? (
                  <>{copy.noAccount} <span className="text-[#c6a667] font-semibold">{copy.signUpLink}</span></>
                ) : (
                  <>{copy.hasAccount} <span className="text-[#c6a667] font-semibold">{copy.signInLink}</span></>
                )}
              </button>
            </motion.form>
          )}
        </motion.div>

        {/* Guest Mode */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="bg-[#121110]/60 backdrop-blur-md border border-white/[0.06] rounded-3xl p-4 sm:p-5 hover:border-[#c6a667]/25 transition-all"
        >
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
              <CloudOff className="w-4 h-4 text-[#c6a667]/80" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                {copy.guestTitle}
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-white/50 font-mono">
                  {copy.guestBadge}
                </span>
              </h3>
              <p className="text-[11px] text-white/40">
                {copy.guestDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleGuestEntry}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] active:scale-[0.99] text-white/70 font-semibold text-xs transition-all border border-white/[0.06] cursor-pointer"
          >
            {copy.guestButton}
            <ArrowRight className="w-3.5 h-3.5 text-white/40" />
          </button>
        </motion.div>

        {/* Landing + pravni linkovi */}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-0.5 gap-y-0 text-[11px] text-white/35">
          <button
            type="button"
            onClick={() => {
              haptic.lightTap();
              window.location.hash = LANDING_HASH;
            }}
            className="inline-flex items-center min-h-8 rounded-md px-2 py-1.5 font-medium text-white/45 hover:text-white/80 transition-colors cursor-pointer"
          >
            {copy.whatIs}
          </button>
          <span className="text-white/15 select-none" aria-hidden="true">·</span>
          <a
            href={privacyUrl(isNative)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center min-h-8 rounded-md px-2 py-1.5 font-medium text-white/45 hover:text-white/80 transition-colors"
          >
            {copy.privacy}
          </a>
          {!isNative && (
            <>
              <span className="text-white/15 select-none" aria-hidden="true">·</span>
              <a
                href={APP_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-8 rounded-md px-2 py-1.5 font-medium text-white/45 hover:text-white/80 transition-colors"
              >
                {copy.download}
              </a>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
