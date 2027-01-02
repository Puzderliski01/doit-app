/**
 * DoIT — Features/Auth (screens)
 *
 * Auth ekrani izdvojeni iz App.tsx:
 *  - AuthLoadingScreen — sleek obsidian loader dok se restaurira sesija uređaja
 *  - LoginGate — LoginPage sa device session upisom (Google/email login ili guest)
 */
import React from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { AuthUser } from '../../types';
import type { User } from 'firebase/auth';
import { LoginPage } from '../../components/LoginPage';
import { BrandMark } from '../../components/BrandMark';
import { getLoginCopy } from './loginCopy';
import { getLanguage } from '../../i18n';
import { saveLocalAuthSession } from '../../firebase';

export function AuthLoadingScreen() {
  const copy = getLoginCopy(getLanguage());
  return (
    <div className="min-h-screen bg-[#0b0a09] text-white flex flex-col items-center justify-center p-6">
      <BrandMark size={64} className="mb-5" />
      <div className="text-sm font-heading font-medium tracking-wide text-white/80">{copy.loadingTitle}</div>
      <div className="text-[11px] text-white/30 mt-1.5">{copy.loadingSubtitle}</div>
    </div>
  );
}

export interface LoginGateProps {
  setCurrentUser: Dispatch<SetStateAction<AuthUser | User | null>>;
  setUserEmail: Dispatch<SetStateAction<string>>;
}

export function LoginGate({ setCurrentUser, setUserEmail }: LoginGateProps) {
  return (
    <LoginPage
      onAuthSuccess={(user) => {
        saveLocalAuthSession(user);
        setCurrentUser(user);
        if (user.email) setUserEmail(user.email);
      }}
      onContinueGuest={() => {
        const guestUser: AuthUser = {
          uid: 'guest_user',
          email: null,
          displayName: getLoginCopy(getLanguage()).guestName,
          photoURL: null,
          isLocal: true,
          isGuest: true
        };
        saveLocalAuthSession(guestUser);
        setCurrentUser(guestUser);
      }}
    />
  );
}
