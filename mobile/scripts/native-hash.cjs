const { createProjectHashAsync } = require('expo/fingerprint');

createProjectHashAsync(process.cwd(), {
  platforms: ['android'],
  preset: 'strict',
  nativeModuleSourceType: 'package',
  ignorePaths: ['android', 'android/**'],
  extraSources: ['scripts/signing.gradle', 'scripts/bundle.gradle'].map(
    (filePath) => ({ type: 'file', filePath, reasons: ['APK build'] })
  ),
}).then((hash) => process.stdout.write(hash));
