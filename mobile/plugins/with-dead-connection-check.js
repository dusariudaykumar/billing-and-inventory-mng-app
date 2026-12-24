const { withMainApplication } = require('expo/config-plugins');

const loadCall = '    loadReactNative(this)\n';
const packageImport = 'import com.facebook.react.ReactPackage\n';
const imports = [
  'import com.facebook.react.modules.network.OkHttpClientProvider',
  'import java.util.concurrent.TimeUnit',
  'import okhttp3.Interceptor',
  'import okhttp3.RequestBody',
  'import okhttp3.RequestBody.Companion.toRequestBody',
  'import okio.BufferedSink',
];
// React Native turns every OkHttp timeout off, so a connection that died silently stays in use until the app restarts.
// The ping closes it, and the connect timeout moves on from an address that does not answer.
const clientFactory = `    OkHttpClientProvider.setOkHttpClientFactory {
      OkHttpClientProvider.createClientBuilder(this)
        .pingInterval(5, TimeUnit.SECONDS)
        .connectTimeout(5, TimeUnit.SECONDS)
        .addInterceptor(sendWritesOnce)
        .build()
    }
`;
const writeGuard = `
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
        'MainApplication.kt has no "loadReactNative(this)" call or ReactPackage import, so the app cannot notice a dead connection. Read the generated MainApplication.kt and update this plugin.'
      );
    }
    if (source.includes('setOkHttpClientFactory')) {
      return mod;
    }
    const withImports = source.replace(
      packageImport,
      `${packageImport}${imports.join('\n')}\n`
    );
    mod.modResults.contents =
      withImports.replace(loadCall, clientFactory + loadCall) + writeGuard;
    return mod;
  });
