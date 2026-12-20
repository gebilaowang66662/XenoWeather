package com.xenoweather.app;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import android.content.res.AssetManager;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.Toast;
import android.widget.VideoView;
import android.view.Window;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebViewClient;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class MainActivity extends Activity {
    /* A range answer must stop exactly at the requested byte: returning the
       whole remaining file makes Chromium's demuxer read past the segment and
       fail with a decode error. */
    static final class BoundedInputStream extends java.io.FilterInputStream {
        private long remaining;

        BoundedInputStream(java.io.InputStream in, long limit) {
            super(in);
            this.remaining = limit;
        }

        @Override
        public int read() throws java.io.IOException {
            if (remaining <= 0) return -1;
            int value = super.read();
            if (value >= 0) remaining -= 1;
            return value;
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws java.io.IOException {
            if (remaining <= 0) return -1;
            int wanted = (int) Math.min(length, remaining);
            int read = super.read(buffer, offset, wanted);
            if (read > 0) remaining -= read;
            return read;
        }

        @Override
        public long skip(long count) throws java.io.IOException {
            long skipped = super.skip(Math.min(count, remaining));
            remaining -= skipped;
            return skipped;
        }
    }
    private static final int BACKGROUND = Color.rgb(18, 12, 8);
    private static final int REQ_LOCATION = 41;
    private static final int REQ_FILE = 42;

    private WebView webView;
    private int lastImeBottom = -1;
    private VideoView fallbackVideo;
    private ServerSocket assetServer;
    private int assetServerPort;
    private ValueCallback<Uri[]> pendingFileCallback;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;
    private boolean pendingJsLocation;
    private boolean dialogOpen;
    private boolean locationSent;
    private ImageView snapshotView;
    private Bitmap cachedSnapshot;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private static String mimeFor(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".mp4")) return "video/mp4";
        if (lower.endsWith(".webm")) return "video/webm";
        if (lower.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private static byte[] readAll(InputStream input) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        int read;
        while ((read = input.read(buffer)) != -1) {
            out.write(buffer, 0, read);
        }
        return out.toByteArray();
    }

    /* Local http:// origin: a file:// WebView rejects network video URLs with
       its "URL safety check", and also cannot read pixels back from local
       assets. Serving the exact same assets from 127.0.0.1 fixes both without
       changing the web app. */
    private void startAssetServer() {
        try {
            assetServer = new ServerSocket(0, 24, InetAddress.getByName("127.0.0.1"));
            assetServerPort = assetServer.getLocalPort();
            Thread thread = new Thread(new Runnable() {
                @Override
                public void run() {
                    while (!assetServer.isClosed()) {
                        try {
                            final Socket socket = assetServer.accept();
                            new Thread(new Runnable() {
                                @Override
                                public void run() {
                                    handleAssetClient(socket);
                                }
                            }).start();
                        } catch (IOException error) {
                            if (assetServer.isClosed()) break;
                        }
                    }
                }
            }, "xeno-assets");
            thread.setDaemon(true);
            thread.start();
        } catch (Exception error) {
            assetServer = null;
        }
    }

    private void handleAssetClient(Socket socket) {
        try (Socket client = socket) {
            BufferedReader reader = new BufferedReader(
                new InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8)
            );
            String request = reader.readLine();
            if (request == null) return;
            String header;
            while ((header = reader.readLine()) != null && !header.isEmpty()) {
                // drain request headers
            }
            String[] parts = request.split(" ");
            if (parts.length < 2) return;
            String path = parts[1];
            int query = path.indexOf('?');
            if (query >= 0) path = path.substring(0, query);
            path = URLDecoder.decode(path, "UTF-8");
            if (path.equals("/")) path = "/index.html";
            if (path.contains("..")) {
                path = "/index.html";
            }
            byte[] body = new byte[0];
            String status = "200 OK";
            try (InputStream input = getAssets().open(path.substring(1))) {
                body = readAll(input);
            } catch (IOException error) {
                status = "404 Not Found";
                body = "Not found".getBytes(StandardCharsets.UTF_8);
            }
            String head =
                "HTTP/1.1 " + status + "\r\n" +
                "Content-Type: " + mimeFor(path) + "\r\n" +
                "Content-Length: " + body.length + "\r\n" +
                "Cache-Control: no-cache\r\n" +
                "Connection: close\r\n\r\n";
            OutputStream output = client.getOutputStream();
            output.write(head.getBytes(StandardCharsets.UTF_8));
            output.write(body);
            output.flush();
        } catch (Exception ignored) {
            // A missing subresource must not take the app down.
        }
    }

    private void reportKeyboardHeight(int heightPx) {
        if (webView == null) return;
        String script =
            "(function(){"
                + "window.__xenoIme=" + heightPx + ";"
                + "if(window.XenoViewport&&window.XenoViewport.sync){window.XenoViewport.sync();}"
                + "else{var h=Math.max(240,window.innerHeight-" + heightPx + ");"
                + "document.documentElement.style.setProperty('--vvh',h+'px');"
                + "document.documentElement.classList.toggle('kb-open'," + heightPx + ">120);}"
                + "})();";
        webView.evaluateJavascript(script, null);
    }
    @Override

    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(BACKGROUND);
        window.setNavigationBarColor(BACKGROUND);
        window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);

        // Keep release builds closed to remote debugging; tests can launch the
        // activity with `--ez xenoDebug true` to inspect the WebView over adb.
        if (getIntent().getBooleanExtra("xenoDebug", false)) {
        }

        webView = new WebView(this);
        webView.setBackgroundColor(BACKGROUND);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        // OVER_SCROLL_IF_CONTENT_SCROLLS keeps the Android 12+ stretch / older
        // glow, which is what makes a fling end with a rubber band instead of a
        // dead stop.
        webView.setOverScrollMode(View.OVER_SCROLL_IF_CONTENT_SCROLLS);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        // Let <video> load network/blob sources from the file:// UI; without
        // these the WebView rejects media with its URL safety check.
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setGeolocationEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.clearCache(true);

        // Android 15 draws edge-to-edge and ignores adjustResize, so the IME
        // would cover the page without shrinking it. Feed the keyboard height to
        // the page instead: --vvh becomes the visible area and the dialog CSS
        // keeps the last fields above the keyboard.
        webView.addJavascriptInterface(new Bridge(), "xenoAndroid");

        getWindow().getDecorView().setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                if (android.os.Build.VERSION.SDK_INT >= 30) {
                    int ime = insets.getInsets(WindowInsets.Type.ime()).bottom;
                    int nav = insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
                    final int bottom = Math.max(ime, nav);
                    float density = getResources().getDisplayMetrics().density;
                    final int cssHeight = Math.round(bottom / (density <= 0f ? 1f : density));
                    if (bottom != lastImeBottom) {
                        lastImeBottom = bottom;
                        view.post(new Runnable() {
                            @Override
                            public void run() {
                                reportKeyboardHeight(cssHeight);
                            }
                        });
                    }
                }
                return insets;
            }
        });

        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            android.webkit.WebView.setWebContentsDebuggingEnabled(true);
        }
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                    return;
                }
                pendingGeoCallback = callback;
                pendingGeoOrigin = origin;
                requestLocationPermission();
            }

            // The portrait picker is a plain <input type="file" accept="image/*">.
            // Without this hook a WebView ignores it, so "娣诲姞鍥剧墖" did nothing on
            // Android. The system picker's result is handed back to the page.
            @Override
            public boolean onShowFileChooser(
                WebView view,
                ValueCallback<Uri[]> filePathCallback,
                FileChooserParams fileChooserParams
            ) {
                if (pendingFileCallback != null) {
                    pendingFileCallback.onReceiveValue(null);
                }
                pendingFileCallback = filePathCallback;

                Intent intent = null;
                try {
                    if (fileChooserParams != null) {
                        intent = fileChooserParams.createIntent();
                    }
                } catch (Exception ignored) {
                    intent = null;
                }
                if (intent == null) {
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                }
                // The page only ever asks for an image; keep the chooser to that.
                intent.setType("image/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, "閫夋嫨鍥剧墖"), REQ_FILE);
                    return true;
                } catch (Exception error) {
                    pendingFileCallback = null;
                    filePathCallback.onReceiveValue(null);
                    return false;
                }
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(
                WebView view,
                WebResourceRequest request
            ) {
                Uri uri = request.getUrl();
                // Cached media: a real file, so byte ranges work and the
                // demuxer can seek. Range support is what a socket cannot give.
                if ("https".equals(uri.getScheme())
                    && "appassets.androidplatform.net".equals(uri.getHost())
                    && uri.getPath() != null
                    && uri.getPath().startsWith("/__video-cache/")) {
                    String name = uri.getPath().substring("/__video-cache/".length());
                    if (name.contains("/") || name.contains("..")) {
                        return new WebResourceResponse(
                            "text/plain",
                            "utf-8",
                            new ByteArrayInputStream("Bad name".getBytes(StandardCharsets.UTF_8))
                        );
                    }
                    File cached = videoCacheFile(name);
                    if (!cached.exists()) {
                        return new WebResourceResponse(
                            "text/plain",
                            "utf-8",
                            404,
                            "Not Found",
                            new HashMap<String, String>(),
                            new ByteArrayInputStream("Missing".getBytes(StandardCharsets.UTF_8))
                        );
                    }
                    try {
                        long length = cached.length();
                        String range = request.getRequestHeaders().get("Range");
                        if (range == null) range = request.getRequestHeaders().get("range");
                        long start = 0;
                        long end = length - 1;
                        boolean partial = false;
                        if (range != null && range.startsWith("bytes=")) {
                            String spec = range.substring(6).split(",")[0].trim();
                            int dash = spec.indexOf('-');
                            partial = true;
                            if (dash == 0) {
                                // Suffix range ("bytes=-N"): the last N bytes. Chromium
                                // asks for this to read the tail of a media file.
                                long suffix = 0;
                                try { suffix = Long.parseLong(spec.substring(1)); } catch (Throwable ignored) {}
                                if (suffix <= 0) suffix = length;
                                start = Math.max(0, length - suffix);
                                end = length - 1;
                            } else {
                                try { start = Long.parseLong(spec.substring(0, dash)); } catch (Throwable ignored) {}
                                if (dash < spec.length() - 1) {
                                    try { end = Long.parseLong(spec.substring(dash + 1)); } catch (Throwable ignored) {}
                                }
                                if (end >= length) end = length - 1;
                                if (start >= length) {
                                    Map<String, String> unsat = new HashMap<String, String>();
                                    unsat.put("Content-Range", "bytes */" + length);
                                    return new WebResourceResponse(
                                        "text/plain",
                                        "utf-8",
                                        416,
                                        "Range Not Satisfiable",
                                        unsat,
                                        new ByteArrayInputStream(new byte[0])
                                    );
                                }
                            }
                        }
                        String mime = name.endsWith(".webm") ? "video/webm" : "video/mp4";
                        long chunk = end - start + 1;
                        FileInputStream stream = new FileInputStream(cached);
                        long skipped = 0;
                        while (skipped < start) {
                            long step = stream.skip(start - skipped);
                            if (step <= 0) break;
                            skipped += step;
                        }
                        Map<String, String> headers = new HashMap<String, String>();
                        headers.put("Accept-Ranges", "bytes");
                        if (partial) {
                            headers.put("Content-Range", "bytes " + start + "-" + end + "/" + length);
                            return new WebResourceResponse(mime, null, 206, "Partial Content", headers, new BoundedInputStream(stream, chunk));
                        }
                        return new WebResourceResponse(mime, null, 200, "OK", headers, stream);
                    } catch (Throwable error) {
                        return new WebResourceResponse(
                            "text/plain",
                            "utf-8",
                            new ByteArrayInputStream("Read failed".getBytes(StandardCharsets.UTF_8))
                        );
                    }
                }
                if ("https".equals(uri.getScheme())
                    && "appassets.androidplatform.net".equals(uri.getHost())
                    && "/__video".equals(uri.getPath())) {
                    String remote = uri.getQueryParameter("url");
                    if (remote == null || !(remote.startsWith("http://") || remote.startsWith("https://"))) {
                        return new WebResourceResponse(
                            "text/plain",
                            "utf-8",
                            new ByteArrayInputStream("Bad video URL".getBytes(StandardCharsets.UTF_8))
                        );
                    }
                    try {
                        HttpURLConnection connection =
                            (HttpURLConnection) new URL(remote).openConnection();
                        connection.setConnectTimeout(15000);
                        connection.setReadTimeout(30000);
                        connection.setInstanceFollowRedirects(true);
                        connection.setRequestProperty("User-Agent", "XenoWeather/1.0 (desktop)");
                        connection.setRequestProperty("Accept", "*/*");
                        int status = connection.getResponseCode();
                        InputStream body = status >= 400
                            ? connection.getErrorStream()
                            : connection.getInputStream();
                        if (body == null) {
                            body = new ByteArrayInputStream(new byte[0]);
                        }
                        String mime = connection.getContentType();
                        if (mime == null || mime.isEmpty()) mime = "video/mp4";
                        int semicolon = mime.indexOf(';');
                        if (semicolon >= 0) mime = mime.substring(0, semicolon);
                        Map<String, String> headers = new HashMap<>();
                        headers.put("Access-Control-Allow-Origin", "*");
                        headers.put("Accept-Ranges", "bytes");
                        int contentLength = connection.getContentLength();
                        if (contentLength > 0) {
                            headers.put("Content-Length", String.valueOf(contentLength));
                        }
                        return new WebResourceResponse(
                            mime,
                            null,
                            status,
                            connection.getResponseMessage(),
                            headers,
                            body
                        );
                    } catch (Exception error) {
                        return new WebResourceResponse(
                            "text/plain",
                            "utf-8",
                            new ByteArrayInputStream("Video proxy failed".getBytes(StandardCharsets.UTF_8))
                        );
                    }
                }
                if (!"https".equals(uri.getScheme()) || !"appassets.androidplatform.net".equals(uri.getHost())) {
                    return null;
                }
                String path = uri.getPath();
                if (path == null || path.isEmpty() || path.equals("/")) {
                    path = "/index.html";
                }
                try {
                    InputStream input = getAssets().open(path.substring(1));
                    String mime = mimeFor(path);
                    String encoding = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg")
                        ? "utf-8"
                        : null;
                    return new WebResourceResponse(mime, encoding, input);
                } catch (IOException error) {
                    return new WebResourceResponse(
                        "text/plain",
                        "utf-8",
                        new ByteArrayInputStream("Not found".getBytes(StandardCharsets.UTF_8))
                    );
                }
            }

            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String target = request.getUrl().toString();
                if (target.startsWith("https://appassets.androidplatform.net/")) return false;
                if (target.startsWith("http://127.0.0.1:")) return false;
                if (target.startsWith("http://") || target.startsWith("https://")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(target)));
                        return true;
                    } catch (Exception error) {
                        return false;
                    }
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // Expose the status-bar height so dialogs never slide under it.
                int resId = getResources().getIdentifier("status_bar_height", "dimen", "android");
                int px = resId > 0 ? getResources().getDimensionPixelSize(resId) : 0;
                float density = getResources().getDisplayMetrics().density;
                int css = Math.round(px / density);
                view.evaluateJavascript(
                    "document.documentElement.style.setProperty('--safe-top','" + css + "px');",
                    null
                );
                handler.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        new Bridge().refreshCachedSnapshot();
                    }
                }, 900);
            }
        });

        // A synthetic HTTPS origin keeps media URL checks happy; the WebView
        // client serves every request straight out of android_asset.
        webView.loadUrl("https://appassets.androidplatform.net/index.html");

        FrameLayout root = new FrameLayout(this);
        root.addView(webView);
        snapshotView = new ImageView(this);
        snapshotView.setVisibility(View.GONE);
        snapshotView.setScaleType(ImageView.ScaleType.FIT_XY);
        snapshotView.setClickable(false);
        snapshotView.setFocusable(false);
        root.addView(snapshotView);
        setContentView(root);
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestLocationPermission() {
        requestPermissions(
            new String[] {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            },
            REQ_LOCATION
        );
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_LOCATION) return;
        boolean granted = hasLocationPermission();
        if (pendingGeoCallback != null) {
            pendingGeoCallback.invoke(pendingGeoOrigin, granted, false);
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
        }
        if (pendingJsLocation) {
            pendingJsLocation = false;
            if (granted) {
                requestNativeLocation();
            } else {
                sendLocationError("娌℃湁瀹氫綅鏉冮檺");
            }
        }
    }

    private void sendLocationError(String reason) {
        if (webView == null) return;
        String js = "window.__xenoLocationError && window.__xenoLocationError('" + reason + "');";
        webView.evaluateJavascript(js, null);
    }

    private void sendLocation(double lat, double lon) {
        if (webView == null) return;
        String js = "window.__xenoLocation && window.__xenoLocation(" + lat + "," + lon + ");";
        webView.evaluateJavascript(js, null);
    }

    private void requestNativeLocation() {
        final LocationManager manager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (manager == null) {
            sendLocationError("系统定位服务不可用");
            return;
        }
        boolean networkOn = manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
        boolean gpsOn = manager.isProviderEnabled(LocationManager.GPS_PROVIDER);
        if (!networkOn && !gpsOn) {
            sendLocationError("鎵嬫満瀹氫綅鏈嶅姟鏈紑鍚紝璇峰湪绯荤粺璁剧疆涓墦寮€瀹氫綅");
            return;
        }
        locationSent = false;
        Location last = null;
        try {
            last = manager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
            if (last == null) last = manager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
        } catch (SecurityException ignored) {
            // permission checked earlier, fall through to a live fix
        }
        if (last != null) {
            locationSent = true;
            sendLocation(last.getLatitude(), last.getLongitude());
            return;
        }
        final LocationListener listener = new LocationListener() {
            @Override
            public void onLocationChanged(Location location) {
                manager.removeUpdates(this);
                locationSent = true;
                sendLocation(location.getLatitude(), location.getLongitude());
            }

            @Override
            public void onStatusChanged(String provider, int status, Bundle extras) {}

            @Override
            public void onProviderEnabled(String provider) {}

            @Override
            public void onProviderDisabled(String provider) {}
        };
        try {
            String provider = manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
                ? LocationManager.NETWORK_PROVIDER
                : LocationManager.GPS_PROVIDER;
            manager.requestLocationUpdates(provider, 0, 0, listener, Looper.getMainLooper());
            handler.postDelayed(new Runnable() {
                @Override
                public void run() {
                    try {
                        manager.removeUpdates(listener);
                    } catch (Exception ignored) {
                        // nothing to do
                    }
                    if (!locationSent) {
                        sendLocationError("定位超时，请开启网络定位或到室外重试");
                    }
                }
            }, 12000);
        } catch (SecurityException error) {
            sendLocationError("娌℃湁瀹氫綅鏉冮檺");
        } catch (Exception error) {
            sendLocationError("鏆傛椂鏃犳硶鑾峰彇浣嶇疆");
        }
    }

    /* Progress-aware video cache jobs: owned by the activity so the bridge can
       start one and poll its counters while the file downloads. */
    private static final java.util.Map<String, VideoJob> videoJobs =
        new java.util.concurrent.ConcurrentHashMap<String, VideoJob>();

    private static final class VideoJob {
        volatile String state = "running";
        volatile long received = 0;
        volatile long total = -1;
        volatile String name = "";
        volatile String error = "";
        volatile boolean cancelled = false;
    }

        // Cached videos live in the app's private files dir, so the system does
        // not wipe them when storage is low. Files from earlier builds in
        // getCacheDir() are still served.
        private File videoCacheDir() {
            File dir = new File(getFilesDir(), "video-cache");
            if (!dir.exists()) dir.mkdirs();
            return dir;
        }

        private File videoCacheFile(String name) {
            File current = new File(videoCacheDir(), name);
            if (current.exists()) return current;
            File legacy = new File(getCacheDir(), name);
            return legacy.exists() ? legacy : current;
        }
    public class Bridge {
        /* Native HTTP bridge.

           The WebView is bound by CORS, and Caiyun (褰╀簯澶╂皵) does not send the
           headers, so the page cannot read it directly. Requests made here are
           ordinary app requests, so they are not restricted and the Caiyun
           proxy field can stay empty on Android. */

        private String jsonString(String value) {
            if (value == null) return "null";
            StringBuilder out = new StringBuilder(value.length() + 16);
            out.append('"');
            for (int i = 0; i < value.length(); i++) {
                char c = value.charAt(i);
                switch (c) {
                    case '"': out.append("\\\""); break;
                    case '\\': out.append("\\\\"); break;
                    case '\n': out.append("\\n"); break;
                    case '\r': out.append("\\r"); break;
                    case '\t': out.append("\\t"); break;
                    default:
                        if (c < 0x20) {
                            out.append(String.format("\\u%04x", (int) c));
                        } else {
                            out.append(c);
                        }
                }
            }
            out.append('"');
            return out.toString();
        }

        private String fetchSync(String url, int timeoutMs) {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(timeoutMs);
                connection.setReadTimeout(timeoutMs);
                connection.setRequestMethod("GET");
                connection.setRequestProperty("Accept", "application/json");
                connection.setRequestProperty(
                    "User-Agent",
                    "XenoWeather/1.0 (Android)"
                );
                connection.setInstanceFollowRedirects(true);
                int status = connection.getResponseCode();
                InputStream stream =
                    status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                String body = "";
                if (stream != null) {
                    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                    byte[] chunk = new byte[8192];
                    int read;
                    while ((read = stream.read(chunk)) != -1) {
                        buffer.write(chunk, 0, read);
                    }
                    stream.close();
                    body = buffer.toString("UTF-8");
                }
                boolean ok = status >= 200 && status < 400;
                return "{\"ok\":" + ok + ",\"status\":" + status + ",\"body\":" + jsonString(body) + "}";
            } catch (Throwable error) {
                String message = String.valueOf(error.getMessage());
                return "{\"ok\":false,\"status\":0,\"error\":" + jsonString(message) + "}";
            } finally {
                if (connection != null) connection.disconnect();
            }
        }

        /* Media cannot be streamed through shouldInterceptRequest reliably:
           Chromium's media stack issues Range requests, and a live socket is
           neither seekable nor length-aware. Downloading once into the app
           cache and serving a real file keeps playback smooth and seekable. */

        @JavascriptInterface
        public String cacheVideo(final String url, final int timeoutMs) {
            if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) {
                return "{\"ok\":false,\"error\":\"Bad video URL\"}";
            }
            final String[] result = new String[] {
                "{\"ok\":false,\"error\":\"timeout\"}"
            };
            final CountDownLatch latch = new CountDownLatch(1);
            new Thread(new Runnable() {
                @Override
                public void run() {
                    HttpURLConnection connection = null;
                    java.io.InputStream input = null;
                    java.io.FileOutputStream output = null;
                    try {
                        connection = (HttpURLConnection) new URL(url).openConnection();
                        connection.setConnectTimeout(Math.max(8000, timeoutMs));
                        connection.setReadTimeout(Math.max(8000, timeoutMs));
                        connection.setInstanceFollowRedirects(true);
                        connection.setRequestProperty("User-Agent", "XenoWeather/1.0 (Android)");
                        connection.setRequestProperty("Accept", "*/*");
                        int status = connection.getResponseCode();
                        if (status < 200 || status >= 400) {
                            result[0] = "{\"ok\":false,\"error\":\"HTTP " + status + "\"}";
                            latch.countDown();
                            return;
                        }
                        String extension = url.toLowerCase().endsWith(".webm") ? ".webm" : ".mp4";
                        String name = "v-" + Long.toHexString(System.currentTimeMillis()) + extension;
                        File target = videoCacheFile(name);
                        input = connection.getInputStream();
                        output = new java.io.FileOutputStream(target);
                        byte[] chunk = new byte[65536];
                        int read;
                        long total = 0;
                        while ((read = input.read(chunk)) != -1) {
                            output.write(chunk, 0, read);
                            total += read;
                        }
                        output.flush();
                        result[0] = "{\"ok\":true,\"name\":\"" + name + "\",\"bytes\":" + total + "}";
                    } catch (Throwable error) {
                        result[0] = "{\"ok\":false,\"error\":" + jsonString(String.valueOf(error.getMessage())) + "}";
                    } finally {
                        try { if (output != null) output.close(); } catch (Throwable ignored) {}
                        try { if (input != null) input.close(); } catch (Throwable ignored) {}
                        if (connection != null) connection.disconnect();
                        latch.countDown();
                    }
                }
            }).start();
            try {
                latch.await(Math.max(30000, timeoutMs), TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {
                // fall through with the timeout payload
            }
            return result[0];
        }

        /* Progress-aware download: start returns a job id immediately and the
           page polls the counters, so the "add link" button can show a real
           percentage instead of freezing until the file is complete. */
        @JavascriptInterface
        public String startVideoCache(final String url) {
            if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) {
                return "{\"ok\":false,\"error\":\"Bad video URL\"}";
            }
            final String id = "j" + Long.toHexString(System.currentTimeMillis());
            final VideoJob job = new VideoJob();
            videoJobs.put(id, job);
            new Thread(new Runnable() {
                @Override
                public void run() {
                    HttpURLConnection connection = null;
                    java.io.InputStream input = null;
                    java.io.FileOutputStream output = null;
                    try {
                        connection = (HttpURLConnection) new URL(url).openConnection();
                        connection.setConnectTimeout(20000);
                        connection.setReadTimeout(60000);
                        connection.setInstanceFollowRedirects(true);
                        connection.setRequestProperty("User-Agent", "XenoWeather/1.0 (Android)");
                        connection.setRequestProperty("Accept", "*/*");
                        int status = connection.getResponseCode();
                        if (status < 200 || status >= 400) {
                            job.state = "error";
                            job.error = "HTTP " + status;
                            return;
                        }
                        job.total = connection.getContentLength();
                        String extension = url.toLowerCase().endsWith(".webm") ? ".webm" : ".mp4";
                        job.name = "v-" + Long.toHexString(System.currentTimeMillis()) + extension;
                        File target = videoCacheFile(job.name);
                        input = connection.getInputStream();
                        output = new java.io.FileOutputStream(target);
                        byte[] chunk = new byte[65536];
                        int read;
                        long total = 0;
                        while ((read = input.read(chunk)) != -1) {
                            if (job.cancelled) {
                                job.state = "cancelled";
                                output.close();
                                output = null;
                                target.delete();
                                return;
                            }
                            output.write(chunk, 0, read);
                            total += read;
                            job.received = total;
                        }
                        output.flush();
                        job.state = "done";
                        job.received = total;
                    } catch (Throwable error) {
                        job.state = "error";
                        job.error = String.valueOf(error.getMessage());
                    } finally {
                        try { if (output != null) output.close(); } catch (Throwable ignored) {}
                        try { if (input != null) input.close(); } catch (Throwable ignored) {}
                        if (connection != null) connection.disconnect();
                    }
                }
            }).start();
            return "{\"ok\":true,\"id\":\"" + id + "\"}";
        }


        @JavascriptInterface
        public boolean deleteVideoCache(String name) {
            if (name == null) return false;
            String clean = name.replace("\\", "").trim();
            if (clean.isEmpty() || clean.contains("..") || clean.contains("/")) return false;
            boolean ok = false;
            File fresh = new File(videoCacheDir(), clean);
            if (fresh.exists()) ok = fresh.delete();
            File legacy = new File(getCacheDir(), clean);
            if (legacy.exists()) ok = legacy.delete() || ok;
            return ok;
        }

        @JavascriptInterface
        public String videoCacheStats() {
            long bytes = 0;
            int count = 0;
            File[] dirs = new File[] { videoCacheDir(), getCacheDir() };
            for (int i = 0; i < dirs.length; i += 1) {
                File[] files = dirs[i].listFiles();
                if (files == null) continue;
                for (int j = 0; j < files.length; j += 1) {
                    File file = files[j];
                    if (file.isFile() && file.getName().startsWith("v-")) {
                        bytes += file.length();
                        count += 1;
                    }
                }
            }
            return "{\"count\":" + count + ",\"bytes\":" + bytes + "}";
        }

        @JavascriptInterface
        public String pruneVideoCache(String keepCsv) {
            java.util.Set<String> keep = new java.util.HashSet<>();
            if (keepCsv != null && !keepCsv.isEmpty()) {
                String[] parts = keepCsv.split(",");
                for (int i = 0; i < parts.length; i += 1) {
                    if (!parts[i].isEmpty()) keep.add(parts[i]);
                }
            }
            long freed = 0;
            int removed = 0;
            File[] dirs = new File[] { videoCacheDir(), getCacheDir() };
            for (int i = 0; i < dirs.length; i += 1) {
                File[] files = dirs[i].listFiles();
                if (files == null) continue;
                for (int j = 0; j < files.length; j += 1) {
                    File file = files[j];
                    String name = file.getName();
                    if (!file.isFile() || !name.startsWith("v-") || keep.contains(name)) continue;
                    long size = file.length();
                    if (file.delete()) {
                        freed += size;
                        removed += 1;
                    }
                }
            }
            return "{\"removed\":" + removed + ",\"freed\":" + freed + "}";
        }

        @JavascriptInterface
        public void cancelVideoCache(final String id) {
            VideoJob job = videoJobs.get(id);
            if (job != null) job.cancelled = true;
        }

        @JavascriptInterface
        public String videoCacheProgress(final String id) {
            VideoJob job = videoJobs.get(id);
            if (job == null) return "{\"state\":\"missing\"}";
            String json = "{\"state\":\"" + job.state + "\",\"received\":" + job.received
                + ",\"total\":" + job.total + ",\"name\":\"" + job.name + "\"";
            if (!job.error.isEmpty()) {
                json += ",\"error\":" + jsonString(job.error);
            }
            return json + "}";
        }

        // Non-blocking variant: the JS thread keeps running while the request
        // is in flight, so typing in the search box is no longer frozen.
        @JavascriptInterface
        public void fetchJsonAsync(final String url, final int timeoutMs, final String requestId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    final String payload = fetchSync(url, timeoutMs > 0 ? timeoutMs : 12000);
                    final String script =
                        "window.__xenoHttp && window.__xenoHttp(" +
                        org.json.JSONObject.quote(String.valueOf(requestId)) + "," +
                        org.json.JSONObject.quote(payload) + ");";
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                webView.evaluateJavascript(script, null);
                            } catch (Throwable ignored) {
                                // page may have gone away
                            }
                        }
                    });
                }
            }).start();
        }

        @JavascriptInterface
        public String fetchJson(final String url, final int timeoutMs) {
            final String[] result = new String[] {
                "{\"ok\":false,\"status\":0,\"error\":\"timeout\"}"
            };
            final CountDownLatch latch = new CountDownLatch(1);
            new Thread(new Runnable() {
                @Override
                public void run() {
                    result[0] = fetchSync(url, timeoutMs > 0 ? timeoutMs : 12000);
                    latch.countDown();
                }
            }).start();
            try {
                latch.await(timeoutMs > 0 ? timeoutMs + 2000 : 14000, TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {
                // fall through with the timeout payload
            }
            return result[0];
        }

        @JavascriptInterface
        public void requestLocation() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (hasLocationPermission()) {
                        requestNativeLocation();
                    } else {
                        pendingJsLocation = true;
                        requestLocationPermission();
                    }
                }
            });
        }



        @JavascriptInterface
        public void snapshot() {
            final CountDownLatch latch = new CountDownLatch(1);
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (snapshotView == null) {
                            latch.countDown();
                            return;
                        }
                        if (cachedSnapshot != null && !cachedSnapshot.isRecycled()) {
                            // A fresh frame is already cached, so the switch can
                            // start immediately without waiting for a capture.
                            showSnapshot(cachedSnapshot);
                            latch.countDown();
                            return;
                        }
                        Bitmap bitmap = captureFrame();
                        if (bitmap != null) {
                            cachedSnapshot = bitmap;
                            showSnapshot(bitmap);
                        }
                    } catch (Throwable ignored) {
                        // Never break the page if the capture fails.
                    }
                    latch.countDown();
                }
            });
            try {
                latch.await(70, TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {
                // continue anyway
            }
        }

        private void showSnapshot(Bitmap bitmap) {
            snapshotView.setImageBitmap(bitmap);
            snapshotView.setAlpha(1f);
            snapshotView.setVisibility(View.VISIBLE);
            snapshotView.animate().cancel();
        }

        @JavascriptInterface
        public void fadeOut() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (snapshotView == null || snapshotView.getVisibility() != View.VISIBLE) return;
                    snapshotView.animate().cancel();
                    snapshotView
                        .animate()
                        .alpha(0f)
                        .setDuration(120)
                        .withEndAction(new Runnable() {
                            @Override
                            public void run() {
                                snapshotView.setVisibility(View.GONE);
                                refreshCachedSnapshot();
                            }
                        })
                        .start();
                }
            });
        }

        private void refreshCachedSnapshot() {
            handler.postDelayed(new Runnable() {
                @Override
                public void run() {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                Bitmap next = captureFrame();
                                if (next != null) {
                                    cachedSnapshot = next;
                                }
                            } catch (Throwable ignored) {
                                // optional cache
                            }
                        }
                    });
                }
            }, 200);
        }

        private Bitmap captureFrame() {
            try {
                if (webView == null || webView.getWidth() <= 0) return null;
                int width = Math.max(1, webView.getWidth() / 2);
                int height = Math.max(1, webView.getHeight() / 2);
                Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.RGB_565);
                Canvas canvas = new Canvas(bitmap);
                canvas.scale(width / (float) webView.getWidth(), height / (float) webView.getHeight());
                webView.draw(canvas);
                return bitmap;
            } catch (Throwable error) {
                return null;
            }
        }

        /* Export a JSON (or any text) file into Downloads; blob downloads do
           not work inside a WebView. */
        @JavascriptInterface
        public String saveTextFile(String name, String content) {
            String safeName = name == null || name.length() == 0
                ? "xenoweather.json"
                : name.replaceAll("[^A-Za-z0-9._-]", "_");
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                    values.put(
                        MediaStore.Downloads.RELATIVE_PATH,
                        Environment.DIRECTORY_DOWNLOADS + "/XenoWeather"
                    );
                    Uri uri = getContentResolver().insert(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                        values
                    );
                    if (uri == null) return "error:cannot-create";
                    java.io.OutputStream out = getContentResolver().openOutputStream(uri);
                    if (out == null) return "error:cannot-open";
                    out.write(content.getBytes("UTF-8"));
                    out.close();
                    return "Download/XenoWeather/" + safeName;
                }
                java.io.File dir = new java.io.File(
                    Environment.getExternalStoragePublicDirectory(
                        Environment.DIRECTORY_DOWNLOADS
                    ),
                    "XenoWeather"
                );
                if (!dir.exists() && !dir.mkdirs()) return "error:cannot-create-dir";
                java.io.File target = new java.io.File(dir, safeName);
                java.io.FileOutputStream out = new java.io.FileOutputStream(target);
                out.write(content.getBytes("UTF-8"));
                out.close();
                return "Download/XenoWeather/" + safeName;
            } catch (Exception error) {
                return "error:" + error.getMessage();
            }
        }

        /* Open the media cache folder in the system picker. */
        @JavascriptInterface
        public boolean openCacheFolder() {
            try {
                java.io.File dir = getExternalFilesDir(null);
                if (dir == null) return false;
                java.io.File cache = new java.io.File(dir, "media-cache");
                if (!cache.exists()) cache = dir;
                String path = "primary:" + cache.getAbsolutePath()
                    .replace("/storage/emulated/0/", "");
                Uri uri = android.provider.DocumentsContract.buildDocumentUri(
                    "com.android.externalstorage.documents",
                    path
                );
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "vnd.android.document/directory");
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(intent);
                return true;
            } catch (Exception error) {
                return false;
            }
        }
        @JavascriptInterface
        public boolean saveQrToGallery(String which) {
            String key = "alipay".equals(which) ? "alipay" : "wechat";
            String name = "XenoWeather-" + key + ".png";
            String assetPath = "assets/sponsor/" + key + ".png";
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    values.put(
                        MediaStore.Images.Media.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + "/XenoWeather"
                    );
                    Uri uri = getContentResolver().insert(
                        MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                        values
                    );
                    if (uri == null) return false;
                    InputStream in = getAssets().open(assetPath);
                    OutputStream out = getContentResolver().openOutputStream(uri);
                    if (out == null) {
                        in.close();
                        return false;
                    }
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = in.read(buffer)) > 0) {
                        out.write(buffer, 0, read);
                    }
                    in.close();
                    out.close();
                    return true;
                }
                return false;
            } catch (Exception error) {
                return false;
            }
        }

        /* Last-resort player for codecs the WebView refuses (some ROMs report
           "hardware encoding not supported"). It cannot drive the CSS
           ambilight, but it keeps the chosen network video playable. */
        // The WebView plays through the media stream, so the page volume slider
        // has to move the system music volume on Android.
        @JavascriptInterface
        public void setMediaVolume(int percent) {
            try {
                android.media.AudioManager audio =
                    (android.media.AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (audio == null) return;
                int max = audio.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
                int value = Math.max(0, Math.min(100, percent));
                int level = Math.round(max * value / 100f);
                audio.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, level, 0);
            } catch (Throwable ignored) {
            }
        }

        @JavascriptInterface
        public int getMediaVolume() {
            try {
                android.media.AudioManager audio =
                    (android.media.AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (audio == null) return 100;
                int max = audio.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
                int level = audio.getStreamVolume(android.media.AudioManager.STREAM_MUSIC);
                return max > 0 ? Math.round(level * 100f / max) : 100;
            } catch (Throwable ignored) {
                return 100;
            }
        }

        @JavascriptInterface
        public void playVideo(final String src, final boolean sound) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (fallbackVideo == null) {
                            fallbackVideo = new VideoView(MainActivity.this);
                            fallbackVideo.setBackgroundColor(Color.BLACK);
                            FrameLayout content = findViewById(android.R.id.content);
                            content.addView(
                                fallbackVideo,
                                new FrameLayout.LayoutParams(
                                    FrameLayout.LayoutParams.MATCH_PARENT,
                                    FrameLayout.LayoutParams.MATCH_PARENT
                                )
                            );
                        }
                        fallbackVideo.setVideoURI(Uri.parse(src));
                        fallbackVideo.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                            @Override
                            public void onPrepared(MediaPlayer player) {
                                player.setLooping(true);
                                if (!sound) player.setVolume(0f, 0f);
                                fallbackVideo.start();
                            }
                        });
                        fallbackVideo.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                            @Override
                            public boolean onError(MediaPlayer player, int what, int extra) {
                                Toast.makeText(
                                    MainActivity.this,
                                    "视频编码不受支持，请换 H.264 MP4",
                                    Toast.LENGTH_LONG
                                ).show();
                                hideFallbackVideo();
                                return true;
                            }
                        });
                        fallbackVideo.setVisibility(View.VISIBLE);
                        fallbackVideo.start();
                    } catch (Exception error) {
                        hideFallbackVideo();
                    }
                }
            });
        }

        @JavascriptInterface
        public boolean openScheme(String url) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception error) {
                return false;
            }
        }

        @JavascriptInterface
        public void setDialogOpen(boolean open) {
            dialogOpen = open;
        }

        @JavascriptInterface
        public boolean hasDialog() {
            return dialogOpen;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[] { data.getData() };
                }
            }
            if (pendingFileCallback != null) {
                pendingFileCallback.onReceiveValue(results);
                pendingFileCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void hideFallbackVideo() {
        if (fallbackVideo == null) return;
        try {
            fallbackVideo.stopPlayback();
        } catch (Exception ignored) {
            // already stopped
        }
        fallbackVideo.setVisibility(View.GONE);
    }

    @Override
    public void onBackPressed() {
        if (fallbackVideo != null && fallbackVideo.getVisibility() == View.VISIBLE) {
            hideFallbackVideo();
            return;
        }
        if (webView != null) {
            if (dialogOpen) {
                // Let the page close its top-most dialog instead of leaving the app.
                webView.evaluateJavascript(
                    "window.__xenoCloseTopDialog && window.__xenoCloseTopDialog();",
                    null
                );
                return;
            }
            if (webView.canGoBack()) {
                webView.goBack();
                return;
            }
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        if (assetServer != null) {
            try {
                assetServer.close();
            } catch (IOException ignored) {
                // already closed
            }
            assetServer = null;
        }
        super.onDestroy();
    }
}
