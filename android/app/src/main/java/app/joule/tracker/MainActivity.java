package app.joule.tracker;

import android.Manifest;
import android.app.ActivityManager;
import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.util.Log;
import android.view.ActionMode;
import android.view.Display;
import android.view.KeyEvent;
import android.view.Menu;
import android.view.MenuInflater;
import android.view.MenuItem;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebView;
import android.widget.PopupMenu;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {
    private static final int CAMERA_PERMISSION_REQUEST_CODE = 1001;
    private PermissionRequest pendingWebPermissionRequest;
    private volatile String pendingShortcutAction;
    private volatile boolean appReady = false;
    /** The activity whose page is loaded; null while there is none. Main thread only. */
    private static MainActivity loaded;
    private int lastKeyboardInsetCssPx = -1;
    private volatile int safeBottomCssPx = 0;
    private volatile long suppressActionModeUntilMs = 0L;
    private long createdMs = 0L;
    private long touchDownMs = 0L;
    private long lastTouchUpMs = 0L;
    private long lastTapDurationMs = 9999L;
    private volatile boolean pendingShowKeyboard = false;
    private volatile long pendingShowKeyboardExpiresMs = 0L;

    private static void mark(String name) {
        long start = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N ? Process.getStartElapsedRealtime() : 0;
        Log.i("JoulePerf", name + " +" + (SystemClock.elapsedRealtime() - start));
    }

    private class NoOpActionMode extends ActionMode {
        private final Menu emptyMenu;

        NoOpActionMode() {
            View anchor = getWindow() != null ? getWindow().getDecorView() : null;
            this.emptyMenu = new PopupMenu(MainActivity.this, anchor).getMenu();
        }

        @Override public void setTitle(CharSequence title) {}
        @Override public void setTitle(int resId) {}
        @Override public void setSubtitle(CharSequence subtitle) {}
        @Override public void setSubtitle(int resId) {}
        @Override public void setCustomView(View view) {}
        @Override public void invalidate() {}
        @Override public void finish() {}
        @Override public Menu getMenu() { return emptyMenu; }
        @Override public CharSequence getTitle() { return ""; }
        @Override public CharSequence getSubtitle() { return ""; }
        @Override public View getCustomView() { return null; }
        @Override public MenuInflater getMenuInflater() { return MainActivity.this.getMenuInflater(); }
    }

    private class JouleBridge {
        /** Start-up times: `adb logcat -s JoulePerf` */
        @JavascriptInterface
        public void mark(String name) {
            MainActivity.mark(name);
        }

        @JavascriptInterface
        public String consumePendingShortcut() {
            String action = pendingShortcutAction;
            pendingShortcutAction = null;
            return action;
        }

        @JavascriptInterface
        public void notifyReady() {
            appReady = true;
            mark("ready");
            runOnUiThread(() -> {
                if (!isDestroyed()) loaded = MainActivity.this;
                View decor = getWindow().getDecorView();
                if (decor != null) {
                    decor.invalidate();
                }
            });
        }

        @JavascriptInterface
        public boolean canFastStart() {
            return WarmService.exists(MainActivity.this);
        }

        @JavascriptInterface
        public boolean fastStart() {
            return WarmService.enabled(MainActivity.this);
        }

        @JavascriptInterface
        public void setFastStart(boolean on) {
            WarmService.setEnabled(getApplicationContext(), on);
        }

        /** Writes a file to Downloads. Returns its address, or null. */
        @JavascriptInterface
        public String saveFile(String name, String mime, String text) {
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    values.put(MediaStore.Downloads.MIME_TYPE, mime);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return null;
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        out.write(bytes);
                    }
                    return uri.toString();
                }
                // Older phones need a permission for Downloads; the app's own folder needs none
                File file = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name);
                try (OutputStream out = new FileOutputStream(file)) {
                    out.write(bytes);
                }
                return FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", file).toString();
            } catch (Exception e) {
                Log.w("Joule", "saveFile failed", e);
                return null;
            }
        }

        /** Opens a saved file; if no app can show it, opens the Downloads list. */
        @JavascriptInterface
        public void openFile(String address, String mime) {
            runOnUiThread(() -> {
                Intent view = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(Uri.parse(address), mime)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivity(view);
                } catch (Exception noApp) {
                    try {
                        startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS));
                    } catch (Exception ignored) {
                        Log.w("Joule", "openFile failed", ignored);
                    }
                }
            });
        }

        @JavascriptInterface
        public void suppressActionMode(int durationMs) {
            long clamped = Math.max(0, Math.min(durationMs, 2000));
            suppressActionModeUntilMs = SystemClock.elapsedRealtime() + clamped;
        }

        /** Tuned effects from the phone maker; `navigator.vibrate` only offers a crude buzz. */
        @JavascriptInterface
        public void haptic(String kind) {
            Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator == null || !vibrator.hasVibrator() || kind == null) return;
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                vibrator.vibrate("tick".equals(kind) ? 8 : 20);
                return;
            }
            int effect;
            switch (kind) {
                case "tick": effect = VibrationEffect.EFFECT_TICK; break;
                case "pick": effect = VibrationEffect.EFFECT_HEAVY_CLICK; break;
                case "delete":
                case "scan": effect = VibrationEffect.EFFECT_DOUBLE_CLICK; break;
                default: effect = VibrationEffect.EFFECT_CLICK;
            }
            vibrator.vibrate(VibrationEffect.createPredefined(effect));
        }

        /** Reads the text in a picture. Answers with the event `joule-text`. */
        @JavascriptInterface
        public void readText(int id, String jpegBase64) {
            PhoneReader.read(MainActivity.this, jpegBase64, lines -> runOnUiThread(() -> {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) return;
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('joule-text',{detail:{id:" + id + ",lines:" + lines + "}}));", null);
            }));
        }

        @JavascriptInterface
        public void warmReader() {
            PhoneReader.warm(MainActivity.this);
        }

        @JavascriptInterface
        public void closeReader() {
            PhoneReader.close();
        }

        @JavascriptInterface
        public int safeBottom() {
            return safeBottomCssPx;
        }

        @JavascriptInterface
        public void showKeyboard() {
            MainActivity.mark("focus");
            pendingShowKeyboard = true;
            pendingShowKeyboardExpiresMs = SystemClock.elapsedRealtime() + 2500L;
            runOnUiThread(() -> attemptShowKeyboard(5));
        }

        @JavascriptInterface
        public void hideKeyboard() {
            pendingShowKeyboard = false;
            runOnUiThread(() -> {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    webView.clearFocus();
                }
                InputMethodManager imm =
                    (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null) {
                    View decor = getWindow().getDecorView();
                    if (decor != null) {
                        imm.hideSoftInputFromWindow(decor.getWindowToken(), 0);
                    }
                    if (webView != null) {
                        imm.hideSoftInputFromWindow(webView.getWindowToken(), 0);
                    }
                }
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        mark("create");
        createdMs = SystemClock.elapsedRealtime();
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> !appReady);
        splashScreen.setOnExitAnimationListener(splashScreenView -> {
            // The page is loaded from before: nothing to wait for
            if (loaded == this && SystemClock.elapsedRealtime() - createdMs > 3000L) {
                splashScreenView.remove();
                return;
            }
            final boolean[] removed = { false };
            final Runnable dismissSplash = () -> {
                if (removed[0]) return;
                removed[0] = true;
                View v = splashScreenView.getView();
                v.animate()
                    .alpha(0f)
                    .setDuration(90)
                    .withEndAction(splashScreenView::remove)
                    .start();
            };
            WebView wv = getBridge() != null ? getBridge().getWebView() : null;
            if (wv != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                wv.postVisualStateCallback(1L, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long requestId) {
                        dismissSplash.run();
                    }
                });
                new Handler(Looper.getMainLooper()).postDelayed(dismissSplash, 350);
            } else {
                dismissSplash.run();
            }
        });
        new Handler(Looper.getMainLooper()).postDelayed(() -> appReady = true, 2500);

        // The page can ask for both as soon as it loads
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            android.view.WindowInsets now = getWindowManager().getCurrentWindowMetrics().getWindowInsets();
            setSafeBottom(now.getInsets(android.view.WindowInsets.Type.systemBars()).bottom);
        }
        pendingShortcutAction = shortcutOf(getIntent());
        super.onCreate(savedInstanceState);
        mark("bridge");
        useHighestRefreshRate();

        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        int bg = Color.parseColor("#161A25");
        window.getDecorView().setBackgroundColor(bg);
        window.setStatusBarColor(bg);
        // The page lies behind this bar, so its own background shows there
        window.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
        }

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setBackgroundColor(bg);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.addJavascriptInterface(new JouleBridge(), "JouleAndroid");

            webView.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                /** No grey play button before the first camera picture */
                @Override
                public Bitmap getDefaultVideoPoster() {
                    return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
                }

                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        boolean needsCamera = false;
                        for (String res : request.getResources()) {
                            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                                needsCamera = true;
                                break;
                            }
                        }
                        if (!needsCamera) {
                            request.grant(request.getResources());
                            return;
                        }
                        if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                            == PackageManager.PERMISSION_GRANTED) {
                            mark("camera grant");
                            request.grant(request.getResources());
                            tellCameraAllowed();
                        } else {
                            if (pendingWebPermissionRequest != null) {
                                pendingWebPermissionRequest.deny();
                            }
                            pendingWebPermissionRequest = request;
                            ActivityCompat.requestPermissions(
                                MainActivity.this,
                                new String[] { Manifest.permission.CAMERA },
                                CAMERA_PERMISSION_REQUEST_CODE
                            );
                        }
                    });
                }
            });
        }

        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
            Insets bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            v.setPadding(bars.left, bars.top, bars.right, 0);
            setSafeBottom(bars.bottom);

            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            int imeBottomPx = Math.max(0, ime.bottom - bars.bottom);
            float density = getResources().getDisplayMetrics().density;
            int imeCssPx = Math.round(imeBottomPx / (density > 0f ? density : 1f));
            if (imeCssPx > 0) {
                mark("keyboard");
                pendingShowKeyboard = false;
            }
            if (imeCssPx != lastKeyboardInsetCssPx) {
                lastKeyboardInsetCssPx = imeCssPx;
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    String js =
                        "document.documentElement.style.setProperty('--keyboard-inset','" + imeCssPx + "px');"
                        + "window.dispatchEvent(new CustomEvent('joule-keyboard',{detail:" + imeCssPx + "}));";
                    webView.evaluateJavascript(js, null);
                }
            }
            return insets;
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                triggerWebBack();
            }
        });

        new Handler(Looper.getMainLooper()).postDelayed(() -> WarmService.sync(getApplicationContext()), 3000);
    }

    /** The page can read the names of the cameras from now on */
    private void tellCameraAllowed() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        webView.evaluateJavascript("window.dispatchEvent(new Event('joule-camera-allowed'));", null);
    }

    private void setSafeBottom(int px) {
        float density = getResources().getDisplayMetrics().density;
        int cssPx = Math.round(px / (density > 0f ? density : 1f));
        if (cssPx == safeBottomCssPx) return;
        safeBottomCssPx = cssPx;
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        webView.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('joule-safe-bottom',{detail:" + cssPx + "}));", null);
    }

    /** Many phones keep apps at 60 Hz unless they ask for more. */
    private void useHighestRefreshRate() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        Display display = getWindowManager().getDefaultDisplay();
        Display.Mode current = display.getMode();
        Display.Mode best = current;
        for (Display.Mode mode : display.getSupportedModes()) {
            if (mode.getPhysicalWidth() == current.getPhysicalWidth()
                && mode.getPhysicalHeight() == current.getPhysicalHeight()
                && mode.getRefreshRate() > best.getRefreshRate()) {
                best = mode;
            }
        }
        WindowManager.LayoutParams params = getWindow().getAttributes();
        params.preferredDisplayModeId = best.getModeId();
        getWindow().setAttributes(params);
    }

    private void triggerWebBack() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) {
            moveTaskToBack(true);
            return;
        }
        webView.evaluateJavascript(
            "window.__jouleHandleBack ? window.__jouleHandleBack() : false",
            value -> {
                if (!"true".equals(value)) {
                    moveTaskToBack(true);
                }
            }
        );
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (event.getAction() == KeyEvent.ACTION_DOWN) {
                return true;
            }
            if (event.getAction() == KeyEvent.ACTION_UP) {
                if (!event.isCanceled()) {
                    triggerWebBack();
                }
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        int action = ev.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            touchDownMs = SystemClock.elapsedRealtime();
        } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
            long now = SystemClock.elapsedRealtime();
            lastTapDurationMs = now - touchDownMs;
            lastTouchUpMs = now;
        }
        return super.dispatchTouchEvent(ev);
    }

    private boolean shouldSuppressActionMode(int type) {
        long now = SystemClock.elapsedRealtime();
        if (now < suppressActionModeUntilMs) return true;
        // Suppress floating Cut/Copy/Paste toolbar on regular short taps (< 350ms),
        // while still allowing genuine long-presses (>= 350ms) to show the menu.
        if (type == ActionMode.TYPE_FLOATING
            && (now - lastTouchUpMs) < 1000L
            && lastTapDurationMs < 350L) {
            return true;
        }
        return false;
    }

    @Override
    public ActionMode onWindowStartingActionMode(ActionMode.Callback callback, int type) {
        if (shouldSuppressActionMode(type)) {
            return new NoOpActionMode();
        }
        return super.onWindowStartingActionMode(callback, type);
    }

    @Override
    public ActionMode onWindowStartingActionMode(ActionMode.Callback callback) {
        if (shouldSuppressActionMode(ActionMode.TYPE_PRIMARY)) {
            return new NoOpActionMode();
        }
        return super.onWindowStartingActionMode(callback);
    }

    private boolean isActiveInput(View v) {
        InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        return imm != null && imm.isActive(v);
    }

    private void attemptShowKeyboard(int retriesLeft) {
        if (!pendingShowKeyboard || SystemClock.elapsedRealtime() > pendingShowKeyboardExpiresMs) {
            return;
        }
        if (lastKeyboardInsetCssPx > 0) {
            pendingShowKeyboard = false;
            return;
        }
        if (!hasWindowFocus()) {
            // onWindowFocusChanged(true) will trigger attemptShowKeyboard once focus arrives
            return;
        }
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        webView.requestFocus();
        boolean active = isActiveInput(webView);
        mark("ask " + retriesLeft + " active " + active);
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), webView);
        if (controller != null) {
            controller.show(WindowInsetsCompat.Type.ime());
        }
        InputMethodManager imm =
            (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null) {
            imm.showSoftInput(webView, InputMethodManager.SHOW_IMPLICIT);
        }
        if (retriesLeft > 0) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (pendingShowKeyboard && lastKeyboardInsetCssPx <= 0) {
                    attemptShowKeyboard(retriesLeft - 1);
                }
            }, active ? 130 : 30);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        mark("window " + hasFocus);
        if (hasFocus && pendingShowKeyboard && SystemClock.elapsedRealtime() < pendingShowKeyboardExpiresMs) {
            new Handler(Looper.getMainLooper()).post(() -> attemptShowKeyboard(8));
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShortcutIntent(intent);
    }

    /**
     * Opens a shortcut in the page that is already loaded and brings it to the front. A new intent
     * would make Android cover the page with the start logo first. False: no page is loaded.
     */
    static boolean openInLoadedPage(Intent shortcut) {
        MainActivity app = loaded;
        if (app == null || app.isFinishing() || app.isDestroyed() || shortcutOf(shortcut) == null) return false;
        ActivityManager manager = (ActivityManager) app.getSystemService(Context.ACTIVITY_SERVICE);
        for (ActivityManager.AppTask task : manager.getAppTasks()) {
            ActivityManager.RecentTaskInfo info = task.getTaskInfo();
            if (info == null || info.id != app.getTaskId()) continue;
            try {
                task.moveToFront();
            } catch (Exception e) {
                Log.w("Joule", "moveToFront failed", e);
                return false;
            }
            app.handleShortcutIntent(shortcut);
            return true;
        }
        return false;
    }

    @Override
    public void onDestroy() {
        if (loaded == this) loaded = null;
        super.onDestroy();
    }

    /** "add-food", "barcode" or "weigh-in"; null for a normal start */
    private static String shortcutOf(Intent intent) {
        Uri data = intent != null ? intent.getData() : null;
        if (data == null || !"joule".equals(data.getScheme()) || !"shortcut".equals(data.getHost())) return null;
        String path = data.getPath();
        // The name goes into a script: letters and dashes only
        return path != null && path.matches("/[a-z-]+") ? path.substring(1) : null;
    }

    private void handleShortcutIntent(Intent intent) {
        String action = shortcutOf(intent);
        if (action == null) return;
        pendingShortcutAction = action;
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        String js = "window.__jouleShortcut ? (window.__jouleShortcut('" + action + "'), true) : false";
        webView.post(() -> webView.evaluateJavascript(js, value -> {
            if ("true".equals(value)) {
                pendingShortcutAction = null;
            }
        }));
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        @NonNull String[] permissions,
        @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == CAMERA_PERMISSION_REQUEST_CODE && pendingWebPermissionRequest != null) {
            PermissionRequest req = pendingWebPermissionRequest;
            pendingWebPermissionRequest = null;
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                req.grant(req.getResources());
                tellCameraAllowed();
            } else {
                req.deny();
            }
        }
    }
}
