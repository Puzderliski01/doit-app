import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

interface PngInfo {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  bytes: number;
}

function pngInfo(relativePath: string): PngInfo {
  const full = resolve(root, relativePath);
  assert.ok(existsSync(full), `nedostaje fajl ${relativePath}`);
  const buf = readFileSync(full);
  assert.deepEqual([...buf.subarray(0, 8)], PNG_SIGNATURE, `${relativePath} nije PNG`);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', `${relativePath} nema IHDR`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
    bytes: buf.length,
  };
}

describe('brand assets — web PNG', () => {
  const webIcons: Array<[string, number, number]> = [
    ['public/icon-192.png', 192, 192],
    ['public/icon-512.png', 512, 512],
    ['public/apple-touch-icon.png', 180, 180],
    ['public/favicon-32x32.png', 32, 32],
    ['public/favicon-16x16.png', 16, 16],
    ['public/og-image.png', 1200, 630],
  ];

  for (const [path, width, height] of webIcons) {
    test(`${path} je ${width}x${height} PNG`, () => {
      const info = pngInfo(path);
      assert.equal(info.width, width);
      assert.equal(info.height, height);
      assert.equal(info.bitDepth, 8);
      assert.equal(info.colorType, 2, 'web ikone su neprovidne (RGB)');
      assert.ok(info.bytes > 100, `${path} je previše mali (${info.bytes} B)`);
    });
  }

  test('stari logo, skripta i users.json su uklonjeni', () => {
    assert.equal(existsSync(resolve(root, 'public/logo1.jpg')), false);
    assert.equal(existsSync(resolve(root, 'generate-icons.cjs')), false);
    assert.equal(existsSync(resolve(root, 'users.json')), false);
    assert.ok(existsSync(resolve(root, 'scripts/generate-brand-assets.ps1')));
  });
});

describe('brand assets — Android', () => {
  const densities: Array<[string, number]> = [
    ['mdpi', 48],
    ['hdpi', 72],
    ['xhdpi', 96],
    ['xxhdpi', 144],
    ['xxxhdpi', 192],
  ];

  for (const [density, size] of densities) {
    const base = `android/app/src/main/res/mipmap-${density}`;

    test(`mipmap-${density}: launcher ${size}, round ${size}, foreground ${size * 2.25}`, () => {
      const launcher = pngInfo(`${base}/ic_launcher.png`);
      assert.equal(launcher.width, size);
      assert.equal(launcher.height, size);
      assert.equal(launcher.colorType, 2);

      const round = pngInfo(`${base}/ic_launcher_round.png`);
      assert.equal(round.width, size);
      assert.equal(round.height, size);
      assert.equal(round.colorType, 6, 'round ikona ima providne uglove');

      const foreground = pngInfo(`${base}/ic_launcher_foreground.png`);
      assert.equal(foreground.width, size * 2.25);
      assert.equal(foreground.height, size * 2.25);
      assert.equal(foreground.colorType, 6, 'adaptive foreground je providan');
    });
  }

  const splashes: Array<[string, number, number]> = [
    ['android/app/src/main/res/drawable/splash.png', 480, 320],
    ['android/app/src/main/res/drawable-land-mdpi/splash.png', 480, 320],
    ['android/app/src/main/res/drawable-land-hdpi/splash.png', 800, 480],
    ['android/app/src/main/res/drawable-land-xhdpi/splash.png', 1280, 720],
    ['android/app/src/main/res/drawable-land-xxhdpi/splash.png', 1600, 960],
    ['android/app/src/main/res/drawable-land-xxxhdpi/splash.png', 1920, 1280],
    ['android/app/src/main/res/drawable-port-mdpi/splash.png', 320, 480],
    ['android/app/src/main/res/drawable-port-hdpi/splash.png', 480, 800],
    ['android/app/src/main/res/drawable-port-xhdpi/splash.png', 720, 1280],
    ['android/app/src/main/res/drawable-port-xxhdpi/splash.png', 960, 1600],
    ['android/app/src/main/res/drawable-port-xxxhdpi/splash.png', 1280, 1920],
  ];

  for (const [path, width, height] of splashes) {
    test(`${path} je ${width}x${height}`, () => {
      const info = pngInfo(path);
      assert.equal(info.width, width);
      assert.equal(info.height, height);
      assert.equal(info.colorType, 2);
    });
  }

  test('adaptive icon pozadina je obsidian #0B0A09', () => {
    const values = read('android/app/src/main/res/values/ic_launcher_background.xml');
    assert.match(values, /#0B0A09/i);
    assert.doesNotMatch(values, /#FFFFFF/i);

    const drawable = read('android/app/src/main/res/drawable/ic_launcher_background.xml');
    assert.match(drawable, /#0B0A09/i);
    assert.doesNotMatch(drawable, /#26A69A/i);

    const adaptive = read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml');
    assert.match(adaptive, /@color\/ic_launcher_background/);
    assert.match(adaptive, /@mipmap\/ic_launcher_foreground/);
  });
});

describe('brand assets — iOS', () => {
  test('AppIcon 1024x1024 je neprovidan (bez alpha kanala)', () => {
    const icon = pngInfo('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
    assert.equal(icon.width, 1024);
    assert.equal(icon.height, 1024);
    assert.equal(icon.bitDepth, 8);
    assert.equal(icon.colorType, 2);
  });

  for (const name of [
    'splash-2732x2732.png',
    'splash-2732x2732-1.png',
    'splash-2732x2732-2.png',
  ]) {
    test(`Splash.imageset/${name} je 2732x2732`, () => {
      const info = pngInfo(`ios/App/App/Assets.xcassets/Splash.imageset/${name}`);
      assert.equal(info.width, 2732);
      assert.equal(info.height, 2732);
      assert.equal(info.colorType, 2);
    });
  }

  test('iOS asset katalozi i dalje pominju iste fajlove', () => {
    const splashJson = read('ios/App/App/Assets.xcassets/Splash.imageset/Contents.json');
    assert.match(splashJson, /splash-2732x2732-2\.png/);
    assert.match(splashJson, /splash-2732x2732-1\.png/);
    assert.match(splashJson, /"splash-2732x2732\.png"/);
    const iconJson = read('ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json');
    assert.match(iconJson, /AppIcon-512@2x\.png/);
  });
});

describe('brand metadata — index.html, manifest, privacy, SW', () => {
  test('index.html ima srpske meta podatke, PNG ikone i OG/Twitter', () => {
    const html = read('index.html');
    assert.match(html, /<html lang="sr">/);
    assert.match(html, /<title>DoIT — Zadaci, kuća i trening<\/title>/);
    assert.match(html, /name="theme-color" content="#0B0A09"/);
    assert.match(html, /rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/);
    assert.match(html, /rel="icon"[^>]*sizes="32x32"[^>]*href="\/favicon-32x32\.png"/);
    assert.match(html, /rel="icon"[^>]*sizes="16x16"[^>]*href="\/favicon-16x16\.png"/);
    assert.match(html, /rel="manifest" href="\/manifest\.json"/);
    assert.match(html, /name="description" content="DoIT spaja[^"]*zadatke/);
    assert.match(html, /property="og:locale" content="sr_RS"/);
    assert.match(html, /property="og:url" content="https:\/\/doit-app\.vercel\.app\/"/);
    assert.match(html, /property="og:image" content="https:\/\/doit-app\.vercel\.app\/og-image\.png"/);
    assert.match(html, /property="og:image:width" content="1200"/);
    assert.match(html, /property="og:image:height" content="630"/);
    assert.match(html, /name="twitter:card" content="summary_large_image"/);
    assert.match(html, /name="twitter:image" content="https:\/\/doit-app\.vercel\.app\/og-image\.png"/);
    assert.match(html, /<noscript>[^<]*JavaScript[^<]*<\/noscript>/);
    for (const old of ['logo1', 'Task Management Suite', 'doit-app.web.app', 'image/jpeg']) {
      assert.ok(!html.includes(old), `index.html još sadrži: ${old}`);
    }
  });

  test('manifest.json je srpski, obsidian i koristi PNG ikone any+maskable', () => {
    const manifest = JSON.parse(read('public/manifest.json')) as {
      name: string;
      short_name: string;
      description: string;
      lang: string;
      background_color: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose: string }>;
    };
    assert.equal(manifest.short_name, 'DoIT');
    assert.match(manifest.name, /DoIT/);
    assert.match(manifest.name, /Zadaci/);
    assert.match(manifest.description, /Zadaci/);
    assert.equal(manifest.lang, 'sr');
    assert.equal(manifest.background_color, '#0B0A09');
    assert.equal(manifest.theme_color, '#0B0A09');
    assert.equal(manifest.icons.length, 4);
    for (const icon of manifest.icons) {
      assert.equal(icon.type, 'image/png');
      assert.ok(icon.src === '/icon-192.png' || icon.src === '/icon-512.png', icon.src);
      assert.ok(icon.sizes === '192x192' || icon.sizes === '512x512', icon.sizes);
      assert.ok(icon.purpose === 'any' || icon.purpose === 'maskable', icon.purpose);
    }
    assert.ok(manifest.icons.some((i) => i.purpose === 'any'));
    assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
    assert.doesNotMatch(JSON.stringify(manifest), /logo1|\.jpg/i);
  });

  test('privacy.html je srpski, champagne i pokriva stvarne obrade podataka', () => {
    const html = read('public/privacy.html');
    assert.match(html, /<html lang="sr">/);
    assert.match(html, /<title>DoIT — Politika privatnosti<\/title>/);
    assert.ok(html.includes('2. januar 2027.'));
    assert.ok(html.includes('#c6a667'));
    assert.ok(html.includes('#0b0a09'));
    assert.ok(html.includes('Politika privatnosti'));
    for (const term of [
      'Firebase',
      'Firestore',
      'EmailJS',
      'Gemini',
      'GDPR',
      'Poverenik',
      'Izvoz',
      'Brisanje naloga',
      'Analitika',
      'gost',
      's.puzderliski@gmail.com',
      '13',
    ]) {
      assert.ok(html.includes(term), `privacy.html ne pominje: ${term}`);
    }
    assert.ok(!html.includes('#f59e0b'), 'stari narandžasti akcenat');
    assert.ok(!html.includes('Privacy Policy'), 'engleski naslov');
    assert.ok(!html.includes('Last updated'), 'engleski datum');
  });

  test('service worker je bumpovan na doit-v4 i kešira nove ikone i privacy', () => {
    const sw = read('public/sw.js');
    assert.match(sw, /CACHE_NAME = 'doit-v4'/);
    assert.ok(sw.includes("'/privacy.html'"));
    assert.ok(sw.includes("'/icon-192.png'"));
    assert.ok(sw.includes("'/icon-512.png'"));
  });

  test('generator skripta čuva brand boje i font', () => {
    const script = read('scripts/generate-brand-assets.ps1');
    assert.match(script, /HexAccent = '#C6A667'/);
    assert.match(script, /HexBg = '#0B0A09'/);
    assert.match(script, /Palatino Linotype/);
    assert.match(script, /og-image\.png/);
    assert.match(script, /AppIcon-512@2x\.png/);
  });
});
