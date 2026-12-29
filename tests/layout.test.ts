import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PHONE_UA_PATTERN,
  isPhoneUserAgent,
  resolveLayoutMode,
} from '../src/features/platform/layout.ts';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID_PHONE_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';
const ANDROID_TABLET_UA =
  'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
const WINDOWS_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
const MAC_SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const IPAD_DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';

describe('platform/layout — uređaj, ne širina prozora', () => {
  test('telefonski UA je phone', () => {
    assert.equal(isPhoneUserAgent(IPHONE_UA), true);
    assert.equal(isPhoneUserAgent(ANDROID_PHONE_UA), true);
    assert.equal(isPhoneUserAgent('Mozilla/5.0 (Windows Phone 10.0; Lumia 950) IEMobile/11.0'), true);
    assert.equal(isPhoneUserAgent('Opera/9.80 (J2ME/MIDP; Opera Mini/9.80) Presto/2.5.25'), true);
  });

  test('desktop i tablet UA nisu phone', () => {
    assert.equal(isPhoneUserAgent(WINDOWS_CHROME_UA), false);
    assert.equal(isPhoneUserAgent(MAC_SAFARI_UA), false);
    assert.equal(isPhoneUserAgent(ANDROID_TABLET_UA), false);
    assert.equal(isPhoneUserAgent(IPAD_DESKTOP_UA), false);
    assert.equal(isPhoneUserAgent(''), false);
    assert.equal(PHONE_UA_PATTERN.test('Mozilla/5.0 (X11; Linux x86_64) Firefox/126.0'), false);
  });

  test('resolveLayoutMode: native telefon uvek phone', () => {
    assert.equal(
      resolveLayoutMode({ isNative: true, nativePlatform: 'android', userAgent: WINDOWS_CHROME_UA }),
      'phone',
    );
    assert.equal(
      resolveLayoutMode({ isNative: true, nativePlatform: 'ios', userAgent: MAC_SAFARI_UA }),
      'phone',
    );
    // Nepoznata native platforma ne pravi telefon layout.
    assert.equal(
      resolveLayoutMode({ isNative: true, nativePlatform: 'electron', userAgent: ANDROID_PHONE_UA }),
      'desktop',
    );
  });

  test('resolveLayoutMode: web zavisi od UA, sužavanje desktop prozora ne menja ništa', () => {
    assert.equal(
      resolveLayoutMode({ isNative: false, nativePlatform: 'web', userAgent: WINDOWS_CHROME_UA }),
      'desktop',
    );
    assert.equal(
      resolveLayoutMode({ isNative: false, nativePlatform: 'web', userAgent: IPHONE_UA }),
      'phone',
    );
    assert.equal(
      resolveLayoutMode({ isNative: false, nativePlatform: 'web', userAgent: ANDROID_PHONE_UA }),
      'phone',
    );
  });
});

describe('platform/layout — shell i navigacija', () => {
  test('AppShell bira Navbar/MobileNav po layout mode-u, ne po CSS breakpointu', () => {
    const shell = read('src/features/workspace/AppShell.tsx');
    assert.match(shell, /useLayoutMode\(\)/);
    assert.match(shell, /layoutMode === 'phone'/);
    assert.match(shell, /!isPhoneLayout && \(/);
    assert.match(shell, /<Navbar/);
    assert.match(shell, /<MobileNav/);
  });

  test('Navbar i MobileNav nisu sakriveni CSS media upitima', () => {
    const navbar = read('src/components/Navbar.tsx');
    const mobileNav = read('src/components/MobileNav.tsx');
    assert.doesNotMatch(navbar, /hidden\s+sm:block/);
    assert.doesNotMatch(mobileNav, /sm:hidden/);
    // Settings gear u desktop Navbar-u.
    assert.match(navbar, /id:\s*'settings'|aria-label="Settings"/);
  });
});
