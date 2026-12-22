const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

// Font size and display size changes would recreate MainActivity, which blanks the open screen.
const keptConfigChanges = ['fontScale', 'density'];

/** @type {import('expo/config-plugins').ConfigPlugin} */
module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(
      mod.modResults
    );
    const listed = (mainActivity.$['android:configChanges'] ?? '')
      .split('|')
      .filter(Boolean);
    const missing = keptConfigChanges.filter(
      (change) => !listed.includes(change)
    );
    mainActivity.$['android:configChanges'] = [...listed, ...missing].join('|');
    return mod;
  });
