/**
 * DoIT — Features/Auth (hook)
 *
 * Auth sesija izdvojena iz App.tsx: uređaj (getLocalAuthSession) kao početno stanje,
 * Firebase `onAuthStateChanged` sa retencijom lokalne sesije (gost / lokalni režim),
 * Google redirect resolve, `syncUserProfile` na login, `authLoading`/`authReady` flagovi.
 */
import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { AuthUser } from '../../types';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  syncUserProfile,
  getLocalAuthSession,
  resolveGoogleRedirectResult,
  saveLocalAuthSession,
} from '../../firebase';

export interface UseAuthSessionOptions {
  setUserEmail: Dispatch<SetStateAction<string>>;
}

export function useAuthSession({ setUserEmail }: UseAuthSessionOptions) {
  const [currentUser, setCurrentUser] = useState<AuthUser | User | null>(() => getLocalAuthSession());
  const [authLoading, setAuthLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);

  // Firebase Auth State Listener with device session retention
  useEffect(() => {
    // Resolve any pending Google Sign-In redirect (started when a popup was blocked).
    // This must run before/alongside onAuthStateChanged so the redirect flow completes.
    resolveGoogleRedirectResult().catch(() => {});
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        const authUser: AuthUser = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          isLocal: false,
          isGuest: false
        };
        saveLocalAuthSession(authUser);
        setCurrentUser(authUser);
        if (user.email) {
          setUserEmail(user.email);
        }
        syncUserProfile(authUser).catch(console.error);
      } else {
        const localSession = getLocalAuthSession();
        if (localSession) {
          setCurrentUser(localSession);
          if (localSession.email) setUserEmail(localSession.email);
        } else {
          setCurrentUser(null);
        }
      }
      setAuthLoading(false);
      setAuthReady(true);
    });
    return () => unsubscribeAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { currentUser, setCurrentUser, authLoading, authReady };
}
