package com.corebiq.calciq;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String CALCULATOR_PATH = "/tools/calculator/";
    private static final String START_PAGE = "https://" + HOST + CALCULATOR_PATH + "index.html";
    private static final Uri COREBIQ_HOME = Uri.parse("https://corebiq.com/");
    private static final int PAGE_COLOR = Color.rgb(240, 244, 249);

    private static final Map<String, String> ASSET_TYPES = assetTypes();
    private static final Pattern CALCULATOR_NUMBER = Pattern.compile("-?[0-9]+(?:\\.[0-9]*)?");

    private static Map<String, String> assetTypes() {
        Map<String, String> types = new HashMap<>();
        types.put(CALCULATOR_PATH + "index.html", "text/html");
        types.put(CALCULATOR_PATH + "vendor/jsbi-umd.js", "application/javascript");
        types.put(CALCULATOR_PATH + "engine.js", "application/javascript");
        types.put(CALCULATOR_PATH + "calculator.js", "application/javascript");
        types.put(CALCULATOR_PATH + "fonts/inter.woff2", "font/woff2");
        types.put(CALCULATOR_PATH + "fonts/outfit.woff2", "font/woff2");
        types.put(CALCULATOR_PATH + "fonts/roboto-mono.woff2", "font/woff2");
        types.put("/css/app.css", "text/css");
        types.put("/css/index.css", "text/css");
        types.put("/assets/favicon.png", "image/png");
        types.put("/assets/app-icon.png", "image/png");
        types.put("/assets/logo-header.png", "image/png");
        types.put("/assets/poweredby.png", "image/png");
        return Collections.unmodifiableMap(types);
    }

    private WebView calculator;
    private FrameLayout viewport;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        calculator = createCalculator();
        viewport = new FrameLayout(this);
        viewport.setBackgroundColor(PAGE_COLOR);
        viewport.addView(calculator, new FrameLayout.LayoutParams(-1, -1));
        configureWindow();
        setContentView(viewport);
        calculator.loadUrl(START_PAGE);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack
            );
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView createCalculator() {
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        WebView view = new WebView(this);
        view.setBackgroundColor(PAGE_COLOR);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings options = view.getSettings();
        options.setJavaScriptEnabled(true);
        options.setDomStorageEnabled(true);
        options.setAllowFileAccess(false);
        options.setAllowContentAccess(false);
        options.setBlockNetworkLoads(true);
        options.setSaveFormData(false);
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView webView, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture()
                    && "https".equals(url.getScheme()) && "/".equals(url.getPath())
                    && (HOST.equals(url.getHost()) || COREBIQ_HOME.getHost().equals(url.getHost()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, COREBIQ_HOME));
                    } catch (ActivityNotFoundException ignored) {
                        android.widget.Toast.makeText(MainActivity.this,
                            R.string.browser_unavailable, android.widget.Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView webView, WebResourceRequest request) {
                Uri url = request.getUrl();
                String path = url.getPath();
                if ("https".equals(url.getScheme()) && HOST.equals(url.getHost()) && path != null) {
                    String mimeType = ASSET_TYPES.get(path);
                    if (mimeType != null) {
                        try {
                            String encoding = mimeType.startsWith("font/") || mimeType.startsWith("image/")
                                ? null : "UTF-8";
                            return new WebResourceResponse(mimeType, encoding, getAssets().open(path.substring(1)));
                        } catch (IOException ignored) {
                            // Return the same local error response as for an unknown asset.
                        }
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        // The WebView serves only the bundled, allowlisted app assets.
        view.addJavascriptInterface(new ResultClipboard(), "CalcIqClipboard");
        view.addJavascriptInterface(new CalculatorDevice(), "CalcIqDevice");
        return view;
    }

    public final class ResultClipboard {
        @JavascriptInterface
        public boolean copyNumber(String value) {
            if (value == null || value.length() > 64 || !CALCULATOR_NUMBER.matcher(value).matches()) {
                return false;
            }
            ClipboardManager clipboard = getSystemService(ClipboardManager.class);
            if (clipboard == null) {
                return false;
            }
            clipboard.setPrimaryClip(ClipData.newPlainText(getString(R.string.app_name), value));
            return true;
        }
    }

    public final class CalculatorDevice {
        @JavascriptInterface
        public void tap() {
            runOnUiThread(() -> calculator.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP));
        }

        @JavascriptInterface
        public void setDarkTheme(boolean dark) {
            runOnUiThread(() -> applyWindowTheme(dark));
        }
    }

    private void configureWindow() {
        Window window = getWindow();
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
            viewport.setOnApplyWindowInsetsListener((view, insets) -> {
                var safe = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }
        applyWindowTheme(false);
    }

    private void applyWindowTheme(boolean dark) {
        int background = dark ? Color.rgb(19, 19, 20) : PAGE_COLOR;
        viewport.setBackgroundColor(background);
        calculator.setBackgroundColor(background);
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = window.getInsetsController();
            if (bars != null) {
                int lightBars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                bars.setSystemBarsAppearance(dark ? 0 : lightBars, lightBars);
            }
        }
        if (Build.VERSION.SDK_INT < 35) {
            window.setStatusBarColor(background);
            window.setNavigationBarColor(Build.VERSION.SDK_INT == 26 && !dark
                ? Color.rgb(4, 30, 73) : background);
        }
        if (Build.VERSION.SDK_INT < 30) {
            int flags = dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (!dark && Build.VERSION.SDK_INT >= 27) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            window.getDecorView().setSystemUiVisibility(flags);
        }
    }

    // Android 13 and newer use the window's OnBackInvokedDispatcher.
    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        goBack();
    }

    private void goBack() {
        calculator.evaluateJavascript("typeof calcIqBack === 'function' && calcIqBack()", handled -> {
            if (!"true".equals(handled) && !isFinishing()) {
                finish();
            }
        });
    }
}
