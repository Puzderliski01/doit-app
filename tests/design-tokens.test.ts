import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const tokensCss = readFileSync(join(root, 'src/styles/tokens.css'), 'utf8');
const indexCss = readFileSync(join(root, 'src/index.css'), 'utf8');

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectSourceFiles(full));
    else if (/\.(tsx?|css)$/.test(entry.name)) files.push(full);
  }
  return files;
}

const sourceFiles = collectSourceFiles(join(root, 'src')).map((file) => ({
  rel: relative(root, file).replaceAll('\\', '/'),
  text: readFileSync(file, 'utf8'),
}));

describe('design tokens — tokens.css', () => {
  test('paleta, površine, tekst i akcent postoje', () => {
    const required = [
      '--champagne-400',
      '--surface-0', '--surface-1', '--surface-2', '--surface-3', '--surface-4',
      '--surface-0-light', '--surface-4-light',
      '--text-primary', '--text-secondary', '--text-tertiary',
      '--text-primary-light', '--text-secondary-light', '--text-tertiary-light',
      '--accent', '--accent-dim', '--accent-glow',
    ];
    for (const token of required) {
      assert.match(tokensCss, new RegExp(`${token}\\s*:`), `nedostaje token ${token}`);
    }
  });

  test('radius, spacing, type scale i z-index postoje', () => {
    for (const token of ['--radius-lg', '--space-4', '--type-base', '--leading-normal', '--motion-base', '--z-modal']) {
      assert.match(tokensCss, new RegExp(`${token}\\s*:`), `nedostaje token ${token}`);
    }
  });

  test('touch target je 48px i safe-area tokeni koriste env()', () => {
    assert.match(tokensCss, /--touch-min:\s*48px;/);
    assert.match(tokensCss, /--statusbar-height:\s*36px;/);
    assert.match(tokensCss, /--safe-top:\s*env\(safe-area-inset-top/);
    assert.match(tokensCss, /--safe-bottom:\s*env\(safe-area-inset-bottom/);
  });
});

describe('design tokens — index.css', () => {
  test('index.css uvozi tokens kao jedini izvor vrednosti', () => {
    assert.match(indexCss, /@import\s+["']\.\/styles\/tokens\.css["'];?/);
    assert.doesNotMatch(indexCss, /--surface-0:\s*#/, 'duplirana definicija površine u index.css');
    assert.match(indexCss, /--color-champagne-400:\s*var\(--champagne-400\)/);
  });

  test('globalni :focus-visible, reduced-motion i 48px touch su primenjeni', () => {
    assert.match(indexCss, /:focus-visible\s*\{/);
    assert.match(indexCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    assert.match(indexCss, /min-height:\s*var\(--touch-min\)/);
  });

  test('in-app status bar (native fullscreen) stilovi postoje', () => {
    assert.match(indexCss, /--statusbar-total:\s*0px;/);
    assert.match(indexCss, /html\.native-status-bar\s*\{/);
    assert.match(indexCss, /\.app-status-bar\s*\{/);
    assert.match(indexCss, /html\.native-status-bar\s+\.fixed\.inset-0\s*\{/);
  });
});

describe('design tokens — Quiet Luxury čistoća', () => {
  test('nema legacy orange/amber Tailwind klasa ni orange hex akcenata u src', () => {
    const legacyClass = /\b(?:bg|text|border|from|via|to|ring|shadow|fill|stroke|decoration|outline|divide|placeholder|accent|caret)-(?:orange|amber)(?:-\d{2,3})?(?:\/\d+)?\b/g;
    const legacyHex = /#(?:c67a2e|a5621f|f97316|f59e0b|fb923c|ea580c|b45309|d97706|fbbf24)\b/gi;
    const violations: string[] = [];
    for (const { rel, text } of sourceFiles) {
      // U storage.ts su '#f59e0b' i '#f97316' samo ulazni ključevi migracije starih kategorija.
      const scanned = rel === 'src/utils/storage.ts'
        ? text.replace(/'(?:#f59e0b|#f97316)':/g, "'<legacy>':")
        : text;
      for (const pattern of [legacyClass, legacyHex]) {
        for (const match of scanned.matchAll(pattern)) {
          violations.push(`${rel}: ${match[0]}`);
        }
      }
    }
    assert.deepEqual(violations, [], `legacy orange/amber ostaci:\n${violations.join('\n')}`);
  });

  test('akcenat je champagne #c6a667, bez glow gradijenta na primarnim dugmadima', () => {
    const css = sourceFiles.find((f) => f.rel === 'src/index.css')!.text;
    assert.match(css, /\.priority-high\s*\{\s*color:\s*#c6a667;/);
    assert.match(css, /body\.light\s+\.priority-high\s*\{\s*color:\s*#7a6233;/);
    const primaryButtonGradient = /\bbg-gradient-to-[a-z]+\s+from-\[#c6a667\][^"'`]*to-\[/;
    const violations: string[] = [];
    for (const { rel, text } of sourceFiles) {
      if (rel.endsWith('.css')) continue;
      if (primaryButtonGradient.test(text)) violations.push(rel);
    }
    assert.deepEqual(violations, [], 'gradijent na champagne primarnom akcentu');
  });
});
