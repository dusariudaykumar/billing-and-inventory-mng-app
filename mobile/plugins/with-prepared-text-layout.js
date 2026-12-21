const { withMainApplication } = require('expo/config-plugins');

const loadCall = '    loadReactNative(this)\n';
const packageImport = 'import com.facebook.react.ReactPackage\n';
const flagImports = [
  'import com.facebook.proguard.annotations.DoNotStrip',
  'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags',
  'import com.facebook.react.internal.featureflags.ReactNativeNewArchitectureFeatureFlagsDefaults',
];
// ReactTextView ellipsizes with the system font but draws Archivo, which cuts the third dot of "…"
// (facebook/react-native#58819); the prepared layout draws exactly the line Fabric measured.
const flagOverride = `    ReactNativeFeatureFlags.dangerouslyForceOverride(
      object : ReactNativeNewArchitectureFeatureFlagsDefaults() {
        @DoNotStrip override fun enablePreparedTextLayout(): Boolean = true
      }
    )
`;

/** @type {import('expo/config-plugins').ConfigPlugin} */
module.exports = (config) =>
  withMainApplication(config, (mod) => {
    const source = mod.modResults.contents;
    if (
      mod.modResults.language !== 'kt' ||
      !source.includes(loadCall) ||
      !source.includes(packageImport)
    ) {
      throw new Error(
        'MainApplication.kt has no "loadReactNative(this)" call or ReactPackage import, so the prepared text layout flag cannot be turned on. Read the generated MainApplication.kt and update this plugin.'
      );
    }
    if (source.includes('enablePreparedTextLayout')) {
      return mod;
    }
    const withImports = source.replace(
      packageImport,
      `${packageImport}${flagImports.join('\n')}\n`
    );
    mod.modResults.contents = withImports.replace(
      loadCall,
      loadCall + flagOverride
    );
    return mod;
  });
