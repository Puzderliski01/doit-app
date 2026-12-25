import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const tokensCss = readFileSync(join(root, 'src/styles/tokens.css'), 'utf8');
const indexCss = readFileSync(join(root, 'src/index.css'), 'utf8');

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
