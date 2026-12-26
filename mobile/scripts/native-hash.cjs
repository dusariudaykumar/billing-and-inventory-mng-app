const { createProjectHashAsync } = require('expo/fingerprint');

createProjectHashAsync(process.cwd(), {
  platforms: ['android'],
  preset: 'strict',
  nativeModuleSourceType: 'package',
  ignorePaths: ['android', 'android/**'],
  // Expo's fingerprint leaves out the monochrome icon.
  extraSources: [
    'assets/adaptive-monochrome.png',
    'scripts/signing.gradle',
    'scripts/bundle.gradle',
  ].map((filePath) => ({ type: 'file', filePath, reasons: ['APK build'] })),
}).then((hash) => process.stdout.write(hash));
