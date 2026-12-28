import type {CapacitorConfig} from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'doit.app',
  appName: 'DoIT',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    buildOptions: {
      keystorePath: undefined,
      keystorePassword: undefined,
      keystoreAlias: undefined,
      keystoreAliasPassword: undefined,
      releaseType: 'APK',
    },
  },
  // iOS scaffold (Faza 3 / 5): `ios/` se generiše na macOS-u sa `npm run ios:add`.
  // WebView ide edge-to-edge (contentInset: 'never'); layout poštuje safe-area kroz
  // `html.native-safe-area` (--statusbar-total = env(safe-area-inset-top)).
  ios: {
    contentInset: 'never',
    backgroundColor: '#0B0A09',
    zoomEnabled: false,
  },
};

export default config;
