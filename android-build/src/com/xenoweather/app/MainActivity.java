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
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.OutputStream;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.view.Window;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebResourceRequest;
import android.webkit.WebViewClient;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class MainActivity extends Activity {
    private static final int BACKGROUND = Color.rgb(18, 12, 8);
    private static final int REQ_LOCATION = 41;

    private WebView webView;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;
    private boolean pendingJsLocation;
    private boolean dialogOpen;
    private boolean locationSent;
    private ImageView snapshotView;
    private Bitmap cachedSnapshot;
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(BACKGROUND);
        window.setNavigationBarColor(BACKGROUND);
        window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);

        webView = new WebView(this);
        webView.setBackgroundColor(BACKGROUND);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setGeolocationEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.clearCache(true);

        webView.addJavascriptInterface(new Bridge(), "xenoAndroid");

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
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String target = request.getUrl().toString();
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

        webView.loadUrl("file:///android_asset/index.html");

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
                sendLocationError("没有定位权限");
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
            sendLocationError("手机定位服务未开启，请在系统设置中打开定位");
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
            sendLocationError("没有定位权限");
        } catch (Exception error) {
            sendLocationError("暂时无法获取位置");
        }
    }

    public class Bridge {
        /* Native HTTP bridge.

           The WebView is bound by CORS, and Caiyun (彩云天气) does not send the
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
    public void onBackPressed() {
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
        super.onDestroy();
    }
}
