import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {MotionConfig} from 'motion/react';
import {Capacitor} from '@capacitor/core';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppStatusBar } from './components/AppStatusBar';
import { HouseProvider } from './house/store';
import './index.css';

// Native Android fullscreen: sistemski status bar je sakriven (MainActivity.java),
// app crta svoju status traku. Klasa se stavlja pre prvog rendera da nema skoka layouta.
// Native iOS (Faza 3 / 5): WKWebView ide edge-to-edge ispod notch-a/status bara;
// `native-safe-area` pomera layout za env(safe-area-inset-top) bez crtanja trake.
if (Capacitor.isNativePlatform()) {
  const platform = Capacitor.getPlatform();
  if (platform === 'android') {
    document.documentElement.classList.add('native-status-bar');
  } else if (platform === 'ios') {
    document.documentElement.classList.add('native-safe-area');
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <HouseProvider>
        {/* Poštuj sistemsku postavku smanjene animacije (prefers-reduced-motion) */}
        <MotionConfig reducedMotion="user">
          <AppStatusBar />
          <App />
        </MotionConfig>
      </HouseProvider>
    </ErrorBoundary>
  </StrictMode>,
);

// Registracija Service Worker-a — premešteno iz index.html da bi CSP mogao `script-src 'self'`
// (bez inline skripti u produkcijskoj stranici).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .then((reg) => console.log('SW registered:', reg.scope))
      .catch((err) => console.error('SW registration failed:', err));
  });
}
