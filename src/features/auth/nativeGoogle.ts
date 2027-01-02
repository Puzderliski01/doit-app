/**
 * DoIT — Native Google Sign-In pomoćnici (čista logika, bez React/Capacitor importa).
 *
 * `@capacitor-firebase/authentication` na Androidu sa `skipNativeAuth: true` vraća
 * `SignInResult` sa `credential.idToken` (i opcionim `accessToken`). Firebase JS SDK
 * od tih tokena pravi `GoogleAuthProvider.credential(idToken, accessToken)` i završava
 * prijavu preko `signInWithCredential(auth, cred)`.
 */

export interface NativeGoogleTokens {
  idToken: string;
  accessToken?: string;
}

export class NativeGoogleTokenError extends Error {
  readonly code = 'auth/native-google-missing-token';

  constructor() {
    super('Native Google Sign-In nije vratio ID token.');
    this.name = 'NativeGoogleTokenError';
  }
}

interface NativeSignInResultLike {
  credential?: {
    idToken?: unknown;
    accessToken?: unknown;
  } | null;
}

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Izvlači `idToken` (+ opcioni `accessToken`) iz rezultata native Google prijave. */
export function extractNativeGoogleTokens(result: unknown): NativeGoogleTokens {
  const credential = (result as NativeSignInResultLike | null | undefined)?.credential;
  const idToken = nonEmptyString(credential?.idToken);
  if (!idToken) {
    throw new NativeGoogleTokenError();
  }
  const accessToken = nonEmptyString(credential?.accessToken);
  return accessToken ? { idToken, accessToken } : { idToken };
}
