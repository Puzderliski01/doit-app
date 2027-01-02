import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_DOWNLOAD_URL } from '../src/features/platform/landing.ts';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const pkg = JSON.parse(read('package.json')) as { version: string };
const gradle = read('android/app/build.gradle');
const workflow = read('.github/workflows/release.yml');
const gitignore = read('.gitignore');

describe('release: GitHub Release za korisnike', () => {
  test('landing skida APK direktno sa najnovijeg release-a', () => {
    assert.equal(
      APP_DOWNLOAD_URL,
      'https://github.com/Puzderliski01/doit-app/releases/latest/download/doit.apk',
    );
  });

  test('release workflow se pokreće na v* tag i ima pravo da objavi release', () => {
    assert.match(workflow, /tags:\s*\n\s*-\s*'v\*'/);
    assert.match(workflow, /permissions:\s*\n\s*contents:\s*write/);
  });

  test('workflow potpisuje release APK iz secrets i objavljuje ga kao doit.apk', () => {
    for (const secret of [
      'ANDROID_KEYSTORE_BASE64',
      'ANDROID_KEYSTORE_PASSWORD',
      'ANDROID_KEY_ALIAS',
      'ANDROID_KEY_PASSWORD',
      'GOOGLE_SERVICES_JSON',
    ]) {
      assert.match(workflow, new RegExp(`secrets\\.${secret}`), `nedostaje secret ${secret}`);
    }
    assert.match(workflow, /base64 -d > android\/app\/google-services\.json/);
    assert.match(workflow, /assembleRelease/);
    assert.match(workflow, /app-release\.apk/);
    assert.match(workflow, /cp .*doit\.apk/);
    assert.match(workflow, /gh release create/);
    assert.match(workflow, /--notes-file \.github\/release-notes\.md/);
    assert.ok(existsSync(resolve(root, '.github/release-notes.md')));
  });

  test('workflow ne učitava .env (Gemini ključ ne sme u javni APK)', () => {
    assert.doesNotMatch(workflow, /VITE_GEMINI_API_KEY/);
  });

  test('Gradle release potpisuje iz env varijabli, a bez njih je unsigned', () => {
    assert.match(gradle, /System\.getenv\('ANDROID_KEYSTORE_PATH'\)/);
    assert.match(gradle, /storeFile file\(releaseKeystorePath\)/);
    assert.match(gradle, /storePassword System\.getenv\('ANDROID_KEYSTORE_PASSWORD'\)/);
    assert.match(gradle, /keyAlias System\.getenv\('ANDROID_KEY_ALIAS'\)/);
    assert.match(gradle, /keyPassword System\.getenv\('ANDROID_KEY_PASSWORD'\)/);
    assert.match(gradle, /if \(releaseKeystorePath\) \{\s*signingConfig signingConfigs\.release/);
  });

  test('verzija je usklađena: package.json = versionName, versionCode je broj', () => {
    const versionName = gradle.match(/versionName\s+"([^"]+)"/)?.[1];
    const versionCode = gradle.match(/versionCode\s+(\d+)/)?.[1];
    assert.equal(versionName, pkg.version);
    assert.ok(versionCode && Number(versionCode) > 0);
  });

  test('keystore fajlovi se ne commituju', () => {
    assert.match(gitignore, /android\/app\/release\.keystore/);
    assert.match(gitignore, /^\*\.jks$/m);
    assert.match(gitignore, /^\*\.keystore$/m);
  });

  test('google-services.json se ne commituje (CI ga dekodira iz secreta)', () => {
    assert.match(gitignore, /^android\/app\/google-services\.json$/m);
  });
});
