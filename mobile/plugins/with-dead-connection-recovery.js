const { withMainActivity, withMainApplication } = require('expo/config-plugins');

const loadCall = '    loadReactNative(this)\n';
const packageImport = 'import com.facebook.react.ReactPackage\n';
const applicationImports = [
  'import com.facebook.react.modules.network.OkHttpClientProvider',
  'import java.util.concurrent.TimeUnit',
  'import okhttp3.ConnectionPool',
  'import okhttp3.Interceptor',
  'import okhttp3.RequestBody',
  'import okhttp3.RequestBody.Companion.toRequestBody',
  'import okio.BufferedSink',
];
// React Native turns every OkHttp timeout off, so a connection that died silently stays in use until the app restarts.
// 12 s of silence is past the server's 9 s deadline and before the app's own 15 s limit, which would leave it in use.
const clientFactory = `    OkHttpClientProvider.setOkHttpClientFactory {
      OkHttpClientProvider.createClientBuilder(this)
        .connectionPool(connectionPool)
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .addInterceptor(sendWritesOnce)
        .build()
    }
`;
const poolAndWriteGuard = `
// Mobile carriers silently drop idle connections, so one is kept for 1 minute and not OkHttp's 5.
internal val connectionPool = ConnectionPool(5, 1, TimeUnit.MINUTES)

// OkHttp sends a request again when its connection dies before the reply, which could save an item or customer twice.
// It never does that with a one-shot body.
private val sendWritesOnce = Interceptor { chain ->
  val request = chain.request()
  if (request.method == "GET" || request.method == "HEAD") {
    chain.proceed(request)
  } else {
    val body = OneShotBody(request.body ?: ByteArray(0).toRequestBody())
    chain.proceed(request.newBuilder().method(request.method, body).build())
  }
}

private class OneShotBody(private val body: RequestBody) : RequestBody() {
  override fun contentType() = body.contentType()

  override fun contentLength() = body.contentLength()

  override fun writeTo(sink: BufferedSink) = body.writeTo(sink)

  override fun isOneShot() = true
}
`;

const activityImport = 'import android.os.Bundle\n';
const activityStart = 'class MainActivity : ReactActivity() {\n';
const closeIdleConnections = `  // An idle connection may have died in the background, where its 1 minute does not run while the phone sleeps.
  // Closing a TLS connection writes to the network, which Android forbids on the main thread.
  override fun onStart() {
    super.onStart()
    thread { connectionPool.evictAll() }
  }

`;

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withRecoveringClient = (config) =>
  withMainApplication(config, (mod) => {
    const source = mod.modResults.contents;
    if (
      mod.modResults.language !== 'kt' ||
      !source.includes(loadCall) ||
      !source.includes(packageImport)
    ) {
      throw new Error(
        'MainApplication.kt has no "loadReactNative(this)" call or ReactPackage import, so the app cannot leave a dead connection. Read the generated MainApplication.kt and update this plugin.'
      );
    }
    if (source.includes('setOkHttpClientFactory')) {
      return mod;
    }
    const withImports = source.replace(
      packageImport,
      `${packageImport}${applicationImports.join('\n')}\n`
    );
    mod.modResults.contents =
      withImports.replace(loadCall, clientFactory + loadCall) +
      poolAndWriteGuard;
    return mod;
  });

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withIdleConnectionsClosedOnReturn = (config) =>
  withMainActivity(config, (mod) => {
    const source = mod.modResults.contents;
    if (source.includes('connectionPool.evictAll()')) {
      return mod;
    }
    if (
      mod.modResults.language !== 'kt' ||
      !source.includes(activityStart) ||
      !source.includes(activityImport) ||
      source.includes('fun onStart()')
    ) {
      throw new Error(
        'MainActivity.kt has no "class MainActivity : ReactActivity()" line or Bundle import, or has its own onStart, so the app cannot close idle connections on return. Read the generated MainActivity.kt and update this plugin.'
      );
    }
    mod.modResults.contents = source
      .replace(
        activityImport,
        `${activityImport}import kotlin.concurrent.thread\n`
      )
      .replace(activityStart, activityStart + closeIdleConnections);
    return mod;
  });

/** @type {import('expo/config-plugins').ConfigPlugin} */
module.exports = (config) =>
  withIdleConnectionsClosedOnReturn(withRecoveringClient(config));
