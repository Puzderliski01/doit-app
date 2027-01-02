import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  NativeGoogleTokenError,
  extractNativeGoogleTokens,
} from '../src/features/auth/nativeGoogle.ts';
import { LOGIN_COPY, authMethodsFor, mapAuthError } from '../src/features/auth/loginCopy.ts';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('native Google Sign-In — token helper', () => {
  test('izvlači idToken i accessToken iz SignInResult-a', () => {
    assert.deepEqual(
      extractNativeGoogleTokens({
        credential: { idToken: ' id-token ', accessToken: ' access-token ' },
      }),
      { idToken: 'id-token', accessToken: 'access-token' },
    );
  });

  test('radi i bez accessToken-a (Credential Manager često vraća samo idToken)', () => {
    assert.deepEqual(
      extractNativeGoogleTokens({ credential: { idToken: 'id-token' } }),
      { idToken: 'id-token' },
    );
    assert.deepEqual(
      extractNativeGoogleTokens({ credential: { idToken: 'id-token', accessToken: '   ' } }),
      { idToken: 'id-token' },
    );
  });

  test('baca NativeGoogleTokenError kada nema ID tokena', () => {
    for (const result of [
      null,
      undefined,
      {},
      { credential: null },
      { credential: {} },
      { credential: { idToken: '' } },
      { credential: { idToken: '   ' } },
      { credential: { idToken: 123 } },
    ]) {
      assert.throws(
        () => extractNativeGoogleTokens(result),
        (err: unknown) =>
          err instanceof NativeGoogleTokenError &&
          err.code === 'auth/native-google-missing-token',
      );
    }
  });
});

describe('native Google Sign-In — mapiranje grešaka i dostupnost', () => {
  test('plugin greške bez code-a (samo message) mapiraju se na lokalizovane poruke', () => {
    assert.equal(mapAuthError({ message: 'Authorization canceled.' }, 'sr'), LOGIN_COPY.sr.errors.popup);
    assert.equal(mapAuthError({ message: 'User cancelled the sign-in flow' }, 'en'), LOGIN_COPY.en.errors.popup);
    assert.equal(mapAuthError({ message: 'No network connection' }, 'sr'), LOGIN_COPY.sr.errors.network);
    assert.equal(
      mapAuthError({ message: 'Unable to resolve host "accounts.google.com"' }, 'en'),
      LOGIN_COPY.en.errors.network,
    );
    assert.equal(
      mapAuthError(
        { code: 'auth/native-google-missing-token', message: 'Native Google Sign-In nije vratio ID token.' },
        'sr',
      ),
      LOGIN_COPY.sr.errors.generic,
    );
    assert.equal(mapAuthError({ message: 'Something odd happened' }, 'en'), LOGIN_COPY.en.errors.generic);
  });

  test('Google, email i gost su dostupni i na webu i u native aplikaciji', () => {
    assert.deepEqual(authMethodsFor({ isNative: false }), { google: true, email: true, guest: true });
    assert.deepEqual(authMethodsFor({ isNative: true }), { google: true, email: true, guest: true });
    assert.ok(!('nativeGoogleNote' in LOGIN_COPY.sr));
    assert.ok(!('nativeGoogleNote' in LOGIN_COPY.en));
  });
});

describe('native Google Sign-In — konfiguracija i integracija', () => {
  test('package.json ima @capacitor-firebase/authentication', () => {
    const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
    assert.ok(pkg.dependencies['@capacitor-firebase/authentication']);
  });

  test('capacitor.config.ts uključuje FirebaseAuthentication plugin sa google.com i skipNativeAuth', () => {
    const config = read('capacitor.config.ts');
    assert.match(config, /FirebaseAuthentication:\s*\{[\s\S]*skipNativeAuth:\s*true/);
    assert.match(config, /providers:\s*\['google\.com'\]/);
  });

  test('android/variables.gradle uključuje rgcfaIncludeGoogle', () => {
    assert.match(read('android/variables.gradle'), /^\s*rgcfaIncludeGoogle\s*=\s*true\s*$/m);
  });

  test('firebase.ts: native grana koristi plugin + signInWithCredential, web ostaje popup, logout čisti native sesiju', () => {
    const firebase = read('src/firebase.ts');
    assert.match(firebase, /import \{ Capacitor \} from '@capacitor\/core'/);
    assert.match(firebase, /import \{ FirebaseAuthentication \} from '@capacitor-firebase\/authentication'/);
    assert.match(firebase, /import \{ extractNativeGoogleTokens \} from '\.\/features\/auth\/nativeGoogle'/);
    assert.match(firebase, /Capacitor\.isNativePlatform\(\)/);
    assert.match(firebase, /FirebaseAuthentication\.signInWithGoogle\(\{ skipNativeAuth: true \}\)/);
    assert.match(firebase, /extractNativeGoogleTokens\(result\)/);
    assert.match(firebase, /GoogleAuthProvider\.credential\(idToken, accessToken\)/);
    assert.match(firebase, /signInWithCredential\(auth, credential\)/);
    assert.match(firebase, /FirebaseAuthentication\.signOut\(\)/);
    assert.match(firebase, /signInWithPopup\(auth, googleProvider\)/);
  });

  test('LoginPage više nema nativeGoogleNote/Globe, Google dugme je dostupno i na native', () => {
    const login = read('src/components/LoginPage.tsx');
    assert.doesNotMatch(login, /nativeGoogleNote/);
    assert.doesNotMatch(login, /\bGlobe\b/);
    assert.match(login, /signInWithGoogle/);
    assert.match(login, /copy\.googleButton/);
    assert.match(login, /authMethodsFor\(\{ isNative \}\)/);
    assert.match(login, /methods\.google/);
  });

  test('workflow-i dekodiraju GOOGLE_SERVICES_JSON u android/app/google-services.json pre Gradle build-a', () => {
    for (const file of ['.github/workflows/release.yml', '.github/workflows/android-debug.yml']) {
      const workflow = read(file);
      assert.match(workflow, /secrets\.GOOGLE_SERVICES_JSON/, file);
      assert.match(workflow, /base64 -d > android\/app\/google-services\.json/, file);
    }
    const release = read('.github/workflows/release.yml');
    assert.ok(release.indexOf('Decode Firebase config') < release.indexOf('Build signed release APK'));
    const debug = read('.github/workflows/android-debug.yml');
    assert.ok(debug.indexOf('Decode Firebase config') < debug.indexOf('Build Debug APK'));
    assert.match(read('.gitignore'), /^android\/app\/google-services\.json$/m);
  });
});
