import type { ExpoConfig } from 'expo/config';
import release from './release.json';

const test = process.env.APP_VARIANT === 'test';
const url = process.env.EXPO_PUBLIC_API_URL ?? '';
const server = URL.canParse(url) ? new URL(url) : null;
if (test) {
  if (
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) ||
    !server ||
    server.port === '0'
  ) {
    throw new Error(
      'Set EXPO_PUBLIC_API_URL to http://127.0.0.1:<port> for the test APK.'
    );
  }
} else if (server?.protocol !== 'https:' || server.origin !== url) {
  throw new Error(
    'Set EXPO_PUBLIC_API_URL to the HTTPS server origin without a trailing slash for the release APK.'
  );
}

const updateUrl = process.env.EXPO_PUBLIC_UPDATE_URL;
if (
  updateUrl &&
  (!test ||
    !/^http:\/\/127\.0\.0\.1:\d+\/version\.json$/.test(updateUrl) ||
    !URL.canParse(updateUrl))
) {
  throw new Error(
    'Only test builds accept EXPO_PUBLIC_UPDATE_URL. Use http://127.0.0.1:<port>/version.json.'
  );
}

const config: ExpoConfig = {
  name: test ? 'SRD Test' : 'SRD Billing',
  slug: 'srd',
  scheme: test ? 'srd-test' : 'srd',
  version: release.versionName,
  platforms: ['android'],
  orientation: 'portrait',
  // No userInterfaceStyle: it needs expo-system-ui, which sets the phone's theme again on each new activity.
  icon: './assets/icon.png',
  android: {
    package: test ? 'in.srd.billing.test' : 'in.srd.billing',
    versionCode: release.versionCode,
    permissions: !test || updateUrl ? ['android.permission.REQUEST_INSTALL_PACKAGES'] : [],
    allowBackup: false,
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-foreground.png',
      monochromeImage: './assets/adaptive-monochrome.png',
      backgroundColor: '#FFD84A',
    },
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: test,
          buildArchs: test ? ['x86_64'] : ['arm64-v8a', 'x86_64'],
          // Android 11+ hides other apps unless listed; the WhatsApp send checks which ones are installed.
          manifestQueries: { package: ['com.whatsapp', 'com.whatsapp.w4b'] },
        },
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 180,
        backgroundColor: '#F4F4F0',
        dark: {
          image: './assets/splash-icon-dark.png',
          backgroundColor: '#101418',
        },
      },
    ],
    [
      'expo-font',
      {
        fonts: [
          'node_modules/@expo-google-fonts/archivo/400Regular/Archivo_400Regular.ttf',
          'node_modules/@expo-google-fonts/archivo/600SemiBold/Archivo_600SemiBold.ttf',
          'node_modules/@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf',
        ],
      },
    ],
    './plugins/with-prepared-text-layout.js',
    './plugins/with-dead-connection-recovery.js',
    './plugins/with-display-config-changes.js',
    './plugins/with-night-mode-navigation-bar.js',
  ],
};

export default config;
