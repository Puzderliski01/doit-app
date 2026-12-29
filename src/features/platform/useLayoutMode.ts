import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { resolveLayoutMode, type LayoutMode } from './layout';

function detectLayoutMode(): LayoutMode {
  const isNative = Capacitor.isNativePlatform();
  return resolveLayoutMode({
    isNative,
    nativePlatform: isNative ? Capacitor.getPlatform() : 'web',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  });
}

/** Layout mode se određuje po uređaju, ne po širini prozora. */
export function useLayoutMode(): LayoutMode {
  const [mode] = useState<LayoutMode>(detectLayoutMode);
  return mode;
}
