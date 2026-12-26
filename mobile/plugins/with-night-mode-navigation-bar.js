const { withMainActivity } = require('expo/config-plugins');

const anchor = '    super.onCreate(null)\n  }\n';
const imports = [
  'import android.content.res.Configuration',
  'import android.graphics.Color',
  'import android.view.View',
  'import android.view.ViewGroup',
  'import android.view.Window',
  'import android.view.WindowInsetsController',
  'import androidx.appcompat.app.AppCompatDelegate',
  'import androidx.core.view.WindowInsetsControllerCompat',
  'import com.facebook.react.views.modal.ReactModalHostView',
];
// React Native sets the navigation bar look once per window and uiMode does not recreate the activity, so it went stale.
// On Android 11+ the compat setter only flips a legacy flag the window ignores after StatusBar used the controller.
const navigationBarFollowsNightMode = `
  // A theme switch while the app was closed reaches a new activity, never onConfigurationChanged, and
  // React Native first read the stale app configuration; the resumed activity's scheme corrects it.
  override fun onResume() {
    super.onResume()
    restoreChosenNightMode()
    reactHost?.onConfigurationChanged(this)
  }

  // The invoice PDF can also be drawn while the app stays in front; a touch comes before any sheet opens.
  override fun onUserInteraction() {
    super.onUserInteraction()
    restoreChosenNightMode()
  }

  // The first WebView, which draws the invoice PDF, resets these resources to the phone's scheme.
  // AppCompat compares with its own cached copy, so it does not repair them.
  private fun restoreChosenNightMode() {
    val chosenNightMode =
        when (AppCompatDelegate.getDefaultNightMode()) {
          AppCompatDelegate.MODE_NIGHT_YES -> Configuration.UI_MODE_NIGHT_YES
          AppCompatDelegate.MODE_NIGHT_NO -> Configuration.UI_MODE_NIGHT_NO
          else -> return
        }
    val currentUiMode = resources.configuration.uiMode
    if ((currentUiMode and Configuration.UI_MODE_NIGHT_MASK) == chosenNightMode) return
    val configuration = Configuration(resources.configuration)
    configuration.uiMode = (currentUiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or chosenNightMode
    @Suppress("DEPRECATION")
    resources.updateConfiguration(configuration, resources.displayMetrics)
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    // newConfig holds the phone's scheme; only the resources hold the scheme chosen in the app.
    val isNightMode =
        (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    applySystemBarsLook(window, isNightMode, includeStatusBar = false)
    // The app's StatusBar style reaches only the activity window, so an open sheet's window is set here.
    forEachModalWindow(window.decorView) { modalWindow ->
      applySystemBarsLook(modalWindow, isNightMode, includeStatusBar = true)
    }
  }

  private fun applySystemBarsLook(target: Window, isNightMode: Boolean, includeStatusBar: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val mask =
          WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS or
              (if (includeStatusBar) WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS else 0)
      target.insetsController?.setSystemBarsAppearance(if (isNightMode) 0 else mask, mask)
      return
    }
    val controller = WindowInsetsControllerCompat(target, target.decorView)
    controller.isAppearanceLightNavigationBars = !isNightMode
    if (includeStatusBar) controller.isAppearanceLightStatusBars = !isNightMode
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      // The scrim colors React Native's WindowUtil uses before Android 10.
      @Suppress("DEPRECATION")
      target.navigationBarColor =
          if (isNightMode) Color.argb(0x80, 0x1b, 0x1b, 0x1b) else Color.argb(0xe6, 0xff, 0xff, 0xff)
    }
  }

  // Each open Modal (the sheets) draws in its own dialog window, which can hold further Modals.
  private fun forEachModalWindow(view: View, action: (Window) -> Unit) {
    if (view is ReactModalHostView) {
      view.dialog?.window?.let { modalWindow ->
        action(modalWindow)
        forEachModalWindow(modalWindow.decorView, action)
      }
    }
    if (view is ViewGroup) {
      for (index in 0 until view.childCount) {
        forEachModalWindow(view.getChildAt(index), action)
      }
    }
  }
`;

/** @type {import('expo/config-plugins').ConfigPlugin} */
module.exports = (config) =>
  withMainActivity(config, (mod) => {
    const source = mod.modResults.contents;
    if (
      mod.modResults.language !== 'kt' ||
      !source.includes(anchor) ||
      !source.includes('import android.os.Build\n')
    ) {
      throw new Error(
        'MainActivity.kt has no onCreate ending in super.onCreate(null) or no android.os.Build import, so the navigation bar cannot follow night mode. Read the generated MainActivity.kt and update this plugin.'
      );
    }
    if (source.includes('APPEARANCE_LIGHT_NAVIGATION_BARS')) {
      return mod;
    }
    const withImports = source.replace(
      'import android.os.Build\n',
      `import android.os.Build\n${imports.join('\n')}\n`
    );
    mod.modResults.contents = withImports.replace(
      anchor,
      anchor + navigationBarFollowsNightMode
    );
    return mod;
  });
