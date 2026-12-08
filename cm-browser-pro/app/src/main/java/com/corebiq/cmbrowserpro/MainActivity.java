package com.corebiq.cmbrowserpro;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.speech.RecognizerIntent;
import android.text.InputType;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.SafeBrowsingResponse;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import android.webkit.SslErrorHandler;
import android.net.http.SslError;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final int REQ_SPEECH = 501;
    private static final int REQ_FILE = 502;
    private static final int REQ_STORAGE = 503;
    private static final int MENU_NEW_TAB = 1;
    private static final int MENU_PRIVATE_TAB = 2;
    private static final int MENU_BOOKMARK = 3;
    private static final int MENU_READING = 4;
    private static final int MENU_BOOKMARKS = 5;
    private static final int MENU_HISTORY = 6;
    private static final int MENU_READING_LIST = 7;
    private static final int MENU_FIND = 8;
    private static final int MENU_READER = 9;
    private static final int MENU_SHARE = 10;
    private static final int MENU_DOWNLOADS = 11;
    private static final int MENU_SEARCH_ENGINE = 12;
    private static final int MENU_DESKTOP = 13;
    private static final int MENU_CLEAR_DATA = 14;
    private static final int MENU_HELP = 15;

    private final ArrayList<BrowserTab> tabs = new ArrayList<>();
    private SharedPreferences prefs;
    private LinearLayout root;
    private FrameLayout pageHost;
    private EditText addressField;
    private ProgressBar progress;
    private TextView tabCountView;
    private TextView backButton;
    private TextView forwardButton;
    private BrowserTab activeTab;
    private int nextTabId = 1;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingDownloadUrl;
    private String pendingDownloadMime;
    private String pendingDownloadName;
    private boolean desktopMode;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("cm_browser_pro", MODE_PRIVATE);
        desktopMode = prefs.getBoolean("desktop_mode", false);
        setupSystemBars();
        createLayout();
        createTab(false, true);
    }

    private void setupSystemBars() {
        Window window = getWindow();
        window.setStatusBarColor(Color.WHITE);
        window.setNavigationBarColor(Color.WHITE);
        int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        window.getDecorView().setSystemUiVisibility(flags);
    }

    private void createLayout() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.WHITE);
        root.setFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            int top = insets.getSystemWindowInsetTop();
            int bottom = insets.getSystemWindowInsetBottom();
            view.setPadding(0, top, 0, bottom);
            return insets;
        });

        LinearLayout brandRow = new LinearLayout(this);
        brandRow.setGravity(Gravity.CENTER_VERTICAL);
        brandRow.setPadding(dp(15), dp(7), dp(10), dp(7));
        brandRow.setBackgroundColor(Color.WHITE);
        ImageView logo = new ImageView(this);
        try (InputStream in = getAssets().open("cm-logo.png")) {
            Bitmap bitmap = BitmapFactory.decodeStream(in);
            logo.setImageBitmap(bitmap);
        } catch (Exception ignored) { }
        brandRow.addView(logo, new LinearLayout.LayoutParams(dp(36), dp(36)));
        TextView brand = new TextView(this);
        brand.setText("CM Browser Pro");
        brand.setTextColor(Color.rgb(38, 42, 49));
        brand.setTextSize(15);
        brand.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        brand.setPadding(dp(10), 0, 0, 0);
        brandRow.addView(brand, new LinearLayout.LayoutParams(0, dp(40), 1));
        TextView statusLabel = new TextView(this);
        statusLabel.setText("COREBIQ");
        statusLabel.setTextColor(Color.rgb(93, 110, 132));
        statusLabel.setTextSize(10);
        statusLabel.setLetterSpacing(.08f);
        statusLabel.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        statusLabel.setPadding(dp(9), dp(6), dp(9), dp(6));
        statusLabel.setBackground(roundRect(Color.rgb(246, 248, 251), dp(14), Color.TRANSPARENT, 0));
        brandRow.addView(statusLabel, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        brandRow.setOnClickListener(v -> goHome(activeTab));
        root.addView(brandRow, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));

        LinearLayout addressRow = new LinearLayout(this);
        addressRow.setGravity(Gravity.CENTER_VERTICAL);
        addressRow.setPadding(dp(13), dp(2), dp(13), dp(8));
        addressField = new EditText(this);
        addressField.setSingleLine(true);
        addressField.setTextSize(14);
        addressField.setTextColor(Color.rgb(43, 47, 54));
        addressField.setHintTextColor(Color.rgb(125, 130, 137));
        addressField.setHint("Search or enter address");
        addressField.setPadding(dp(14), 0, dp(10), 0);
        addressField.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        addressField.setImeOptions(EditorInfo.IME_ACTION_GO);
        addressField.setBackground(roundRect(Color.rgb(246, 247, 248), dp(24), Color.TRANSPARENT, 0));
        addressField.setSelectAllOnFocus(true);
        addressField.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_SEARCH || (event != null && event.getKeyCode() == android.view.KeyEvent.KEYCODE_ENTER)) {
                navigateFromAddress();
                return true;
            }
            return false;
        });
        LinearLayout.LayoutParams addressParams = new LinearLayout.LayoutParams(0, dp(44), 1);
        addressRow.addView(addressField, addressParams);
        TextView mic = toolbarButton("🎙", "Voice search");
        mic.setTextSize(19);
        mic.setOnClickListener(v -> startVoiceSearch());
        LinearLayout.LayoutParams micParams = new LinearLayout.LayoutParams(dp(42), dp(44));
        micParams.leftMargin = dp(4);
        addressRow.addView(mic, micParams);
        root.addView(addressRow, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(Color.rgb(22, 131, 255)));
        progress.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(238, 243, 250)));
        root.addView(progress, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));
        progress.setVisibility(View.INVISIBLE);

        pageHost = new FrameLayout(this);
        pageHost.setBackgroundColor(Color.WHITE);
        root.addView(pageHost, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        root.addView(createBottomBar(), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(62)));
        setContentView(root);
        root.requestApplyInsets();
    }

    private View createBottomBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(Color.WHITE);
        bar.setPadding(dp(5), 0, dp(5), 0);
        View divider = new View(this);
        divider.setBackgroundColor(Color.rgb(239, 240, 242));
        LinearLayout outer = new LinearLayout(this);
        outer.setOrientation(LinearLayout.VERTICAL);
        outer.addView(divider, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(1)));

        backButton = toolbarButton("‹", "Back");
        backButton.setTextSize(29);
        backButton.setOnClickListener(v -> goBack());
        bar.addView(backButton, new LinearLayout.LayoutParams(0, dp(55), 1));
        forwardButton = toolbarButton("›", "Forward");
        forwardButton.setTextSize(29);
        forwardButton.setOnClickListener(v -> goForward());
        bar.addView(forwardButton, new LinearLayout.LayoutParams(0, dp(55), 1));
        TextView search = toolbarButton("⌕", "Search");
        search.setTextSize(27);
        search.setOnClickListener(v -> {
            addressField.requestFocus();
            addressField.setSelection(addressField.getText().length());
            ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(addressField, InputMethodManager.SHOW_IMPLICIT);
        });
        bar.addView(search, new LinearLayout.LayoutParams(0, dp(55), 1));
        LinearLayout tabButton = new LinearLayout(this);
        tabButton.setGravity(Gravity.CENTER);
        TextView tabIcon = new TextView(this);
        tabIcon.setText("▢");
        tabIcon.setTextSize(21);
        tabIcon.setTextColor(Color.rgb(85, 91, 98));
        tabCountView = new TextView(this);
        tabCountView.setText("1");
        tabCountView.setTextSize(10);
        tabCountView.setTextColor(Color.rgb(85, 91, 98));
        tabCountView.setGravity(Gravity.CENTER);
        tabCountView.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        tabCountView.setBackground(roundRect(Color.TRANSPARENT, dp(5), Color.rgb(136, 142, 149), dp(1)));
        LinearLayout.LayoutParams countParams = new LinearLayout.LayoutParams(dp(17), dp(17));
        tabButton.addView(tabCountView, countParams);
        tabButton.setContentDescription("Tabs");
        tabButton.setOnClickListener(v -> showTabs());
        bar.addView(tabButton, new LinearLayout.LayoutParams(0, dp(55), 1));
        TextView menuButton = toolbarButton("⋮", "Menu");
        menuButton.setTextSize(25);
        menuButton.setOnClickListener(this::showMenu);
        bar.addView(menuButton, new LinearLayout.LayoutParams(0, dp(55), 1));
        outer.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(61)));
        return outer;
    }

    private TextView toolbarButton(String text, String description) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextColor(Color.rgb(90, 96, 104));
        view.setTextSize(23);
        view.setGravity(Gravity.CENTER);
        view.setContentDescription(description);
        view.setBackground(roundRect(Color.TRANSPARENT, dp(18), Color.TRANSPARENT, 0));
        view.setClickable(true);
        view.setFocusable(true);
        return view;
    }

    private BrowserTab createTab(boolean privateMode, boolean makeActive) {
        return createTab(privateMode, makeActive, null);
    }

    private BrowserTab createTab(boolean privateMode, boolean makeActive, String initialUrl) {
        BrowserTab tab = new BrowserTab(nextTabId++, privateMode);
        WebView web = new WebView(this);
        tab.web = web;
        web.setBackgroundColor(Color.WHITE);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(!privateMode);
        settings.setDatabaseEnabled(!privateMode);
        settings.setLoadsImagesAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(privateMode ? WebSettings.LOAD_NO_CACHE : WebSettings.LOAD_DEFAULT);
        settings.setUserAgentString(desktopMode ? desktopUserAgent() : WebSettings.getDefaultUserAgent(this));
        if (Build.VERSION.SDK_INT >= 26) settings.setSafeBrowsingEnabled(true);
        if (Build.VERSION.SDK_INT >= 21) CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        attachHomeBridge(tab);
        web.setWebViewClient(new BrowserClient(tab));
        web.setWebChromeClient(new BrowserChrome(tab));
        web.setDownloadListener(new BrowserDownloadListener(tab));
        tabs.add(tab);
        pageHost.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (makeActive) setActiveTab(tab);
        if (initialUrl == null || initialUrl.trim().isEmpty()) web.loadUrl("file:///android_asset/home.html");
        else loadInput(tab, initialUrl);
        return tab;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getDataString() != null) createTab(false, true, intent.getDataString());
    }

    private void setActiveTab(BrowserTab tab) {
        if (tab == null || !tabs.contains(tab)) return;
        activeTab = tab;
        for (BrowserTab entry : tabs) entry.web.setVisibility(entry == tab ? View.VISIBLE : View.GONE);
        updateTabCount();
        updateNavigationButtons();
        if (tab.currentUrl == null || tab.currentUrl.startsWith("file:///android_asset/home.html")) {
            addressField.setText("");
        } else if (tab.reader && tab.readerOriginalUrl != null) {
            addressField.setText(tab.readerOriginalUrl);
        } else {
            addressField.setText(tab.currentUrl);
        }
        tab.web.requestFocus();
    }

    private void attachHomeBridge(BrowserTab tab) {
        if (tab == null || tab.bridgeAttached) return;
        tab.web.addJavascriptInterface(new BrowserBridge(tab), "CMBridge");
        tab.bridgeAttached = true;
    }

    private void detachHomeBridge(BrowserTab tab) {
        if (tab == null || !tab.bridgeAttached) return;
        tab.web.removeJavascriptInterface("CMBridge");
        tab.bridgeAttached = false;
    }

    private void updateTabCount() {
        if (tabCountView != null) tabCountView.setText(String.valueOf(tabs.size()));
    }

    private void updateNavigationButtons() {
        if (activeTab == null) return;
        backButton.setAlpha(activeTab.web.canGoBack() ? 1f : .45f);
        forwardButton.setAlpha(activeTab.web.canGoForward() ? 1f : .45f);
    }

    private void goBack() {
        if (activeTab != null && activeTab.web.canGoBack()) activeTab.web.goBack();
        else goHome(activeTab);
    }

    private void goForward() {
        if (activeTab != null && activeTab.web.canGoForward()) activeTab.web.goForward();
    }

    private void goHome(BrowserTab tab) {
        if (tab == null) return;
        tab.reader = false;
        tab.readerOriginalUrl = null;
        tab.web.loadUrl("file:///android_asset/home.html");
    }

    private void navigateFromAddress() {
        String value = addressField.getText().toString().trim();
        if (value.isEmpty() || activeTab == null) return;
        ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(addressField.getWindowToken(), 0);
        addressField.clearFocus();
        loadInput(activeTab, value);
    }

    private void loadInput(BrowserTab tab, String input) {
        if (tab == null || input == null) return;
        String value = input.trim();
        if (value.isEmpty()) return;
        tab.reader = false;
        tab.readerOriginalUrl = null;
        String lower = value.toLowerCase(Locale.ROOT);
        if (lower.startsWith("javascript:") || lower.startsWith("file:") || lower.startsWith("content:")) {
            Toast.makeText(this, "That address type is not available", Toast.LENGTH_SHORT).show();
            return;
        }
        String target;
        if (lower.startsWith("https://") || lower.startsWith("http://")) {
            target = value;
        } else if (!value.contains(" ") && (lower.startsWith("www.") || lower.contains(".") || lower.startsWith("localhost"))) {
            target = "https://" + value;
        } else {
            target = searchUrl(value);
        }
        tab.web.loadUrl(target);
    }

    private String searchUrl(String query) {
        String engine = prefs.getString("search_engine", "Google");
        String base = "https://www.google.com/search?q=";
        if ("Bing".equals(engine)) base = "https://www.bing.com/search?q=";
        if ("DuckDuckGo".equals(engine)) base = "https://duckduckgo.com/?q=";
        try { return base + URLEncoder.encode(query, "UTF-8"); }
        catch (Exception ignored) { return base + Uri.encode(query); }
    }

    private void startVoiceSearch() {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak a search or website address");
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault());
        try { startActivityForResult(intent, REQ_SPEECH); }
        catch (ActivityNotFoundException e) { Toast.makeText(this, "Voice search is not available on this device", Toast.LENGTH_LONG).show(); }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_SPEECH && resultCode == RESULT_OK && data != null) {
            ArrayList<String> results = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (results != null && !results.isEmpty()) loadInput(activeTab, results.get(0));
        } else if (requestCode == REQ_FILE) {
            if (fileCallback != null) {
                Uri[] result = null;
                if (resultCode == RESULT_OK && data != null) {
                    Uri uri = data.getData();
                    if (uri != null) result = new Uri[]{uri};
                }
                fileCallback.onReceiveValue(result);
                fileCallback = null;
            }
        }
    }

    private void showMenu(View anchor) {
        PopupMenu popup = new PopupMenu(this, anchor);
        popup.getMenu().add(Menu.NONE, MENU_NEW_TAB, 0, "New tab");
        popup.getMenu().add(Menu.NONE, MENU_PRIVATE_TAB, 1, "New private tab");
        popup.getMenu().add(Menu.NONE, MENU_BOOKMARK, 2, "Add bookmark");
        popup.getMenu().add(Menu.NONE, MENU_READING, 3, "Save to reading list");
        popup.getMenu().add(Menu.NONE, MENU_BOOKMARKS, 4, "Bookmarks");
        popup.getMenu().add(Menu.NONE, MENU_HISTORY, 5, "History");
        popup.getMenu().add(Menu.NONE, MENU_READING_LIST, 6, "Reading list");
        popup.getMenu().add(Menu.NONE, MENU_FIND, 7, "Find in page");
        popup.getMenu().add(Menu.NONE, MENU_READER, 8, activeTab != null && activeTab.reader ? "Exit reader view" : "Reader view");
        popup.getMenu().add(Menu.NONE, MENU_SHARE, 9, "Share page");
        popup.getMenu().add(Menu.NONE, MENU_DOWNLOADS, 10, "Downloads");
        popup.getMenu().add(Menu.NONE, MENU_SEARCH_ENGINE, 11, "Search engine");
        popup.getMenu().add(Menu.NONE, MENU_DESKTOP, 12, desktopMode ? "Use mobile site" : "Desktop site");
        popup.getMenu().add(Menu.NONE, MENU_CLEAR_DATA, 13, "Clear browsing data");
        popup.getMenu().add(Menu.NONE, MENU_HELP, 14, "Privacy and browser info");
        popup.setOnMenuItemClickListener(this::handleMenuItem);
        popup.show();
    }

    private boolean handleMenuItem(MenuItem item) {
        switch (item.getItemId()) {
            case MENU_NEW_TAB: createTab(false, true); return true;
            case MENU_PRIVATE_TAB: createTab(true, true); return true;
            case MENU_BOOKMARK: addCurrentTo("bookmarks"); return true;
            case MENU_READING: addCurrentTo("reading"); return true;
            case MENU_BOOKMARKS: showSaved("bookmarks"); return true;
            case MENU_HISTORY: showSaved("history"); return true;
            case MENU_READING_LIST: showSaved("reading"); return true;
            case MENU_FIND: showFindDialog(); return true;
            case MENU_READER: if (activeTab != null && activeTab.reader) exitReader(activeTab); else enterReader(activeTab); return true;
            case MENU_SHARE: shareCurrentPage(); return true;
            case MENU_DOWNLOADS: openDownloads(); return true;
            case MENU_SEARCH_ENGINE: chooseSearchEngine(); return true;
            case MENU_DESKTOP: toggleDesktopMode(); return true;
            case MENU_CLEAR_DATA: confirmClearData(); return true;
            case MENU_HELP: showBrowserInfo(); return true;
            default: return false;
        }
    }

    private void showTabs() {
        String[] labels = new String[tabs.size() + 2];
        for (int i = 0; i < tabs.size(); i++) {
            BrowserTab tab = tabs.get(i);
            String title = tab.title == null || tab.title.trim().isEmpty() ? "New tab" : tab.title;
            labels[i] = (tab == activeTab ? "✓  " : "    ") + (tab.privateMode ? "Private · " : "") + title;
        }
        labels[tabs.size()] = "+  New tab";
        labels[tabs.size() + 1] = "◉  New private tab";
        new AlertDialog.Builder(this).setTitle("Tabs · " + tabs.size()).setItems(labels, (dialog, which) -> {
            if (which < tabs.size()) setActiveTab(tabs.get(which));
            else if (which == tabs.size()) createTab(false, true);
            else createTab(true, true);
        }).setNeutralButton("Close current", (dialog, which) -> closeCurrentTab()).setNegativeButton("Cancel", null).show();
    }

    private void closeCurrentTab() {
        if (activeTab == null) return;
        BrowserTab closing = activeTab;
        tabs.remove(closing);
        pageHost.removeView(closing.web);
        closing.web.stopLoading();
        detachHomeBridge(closing);
        closing.web.destroy();
        if (tabs.isEmpty()) createTab(false, true);
        else setActiveTab(tabs.get(tabs.size() - 1));
    }

    private void addCurrentTo(String kind) {
        if (activeTab == null || activeTab.currentUrl == null || activeTab.currentUrl.startsWith("file:")) {
            Toast.makeText(this, "Open a web page first", Toast.LENGTH_SHORT).show();
            return;
        }
        String key = "bookmarks".equals(kind) ? "bookmarks" : "reading";
        addRecord(key, activeTab.title, activeTab.currentUrl, false);
        Toast.makeText(this, "Saved to " + ("bookmarks".equals(kind) ? "bookmarks" : "reading list"), Toast.LENGTH_SHORT).show();
    }

    private void showSaved(String kind) {
        String key = "bookmarks".equals(kind) ? "bookmarks" : "history".equals(kind) ? "history" : "reading";
        JSONArray items = readArray(key);
        String title = "bookmarks".equals(key) ? "Bookmarks" : "history".equals(key) ? "History" : "Reading list";
        if (items.length() == 0) {
            new AlertDialog.Builder(this).setTitle(title).setMessage("Nothing saved here yet.").setPositiveButton("OK", null).show();
            return;
        }
        String[] labels = new String[items.length()];
        for (int i = 0; i < items.length(); i++) {
            JSONObject obj = items.optJSONObject(i);
            labels[i] = (obj == null ? "Saved page" : obj.optString("title", obj.optString("url", "Saved page")))
                    + "\n" + (obj == null ? "" : obj.optString("url", ""));
        }
        new AlertDialog.Builder(this).setTitle(title).setItems(labels, (dialog, which) -> {
            JSONObject obj = items.optJSONObject(which);
            if (obj != null) loadInput(activeTab, obj.optString("url", ""));
        }).setNegativeButton("Close", null).show();
    }

    private JSONArray readArray(String key) {
        try { return new JSONArray(prefs.getString(key, "[]")); }
        catch (JSONException e) { return new JSONArray(); }
    }

    private String readArrayString(String key) {
        if ("shortcuts".equals(key) || "bookmarks".equals(key) || "history".equals(key) || "reading".equals(key)) return readArray(key).toString();
        return "[]";
    }

    private void addRecord(String key, String title, String url, boolean keepOrder) {
        if (url == null || url.trim().isEmpty()) return;
        JSONArray old = readArray(key);
        JSONArray next = new JSONArray();
        JSONObject item = new JSONObject();
        try {
            item.put("title", title == null || title.trim().isEmpty() ? url : title);
            item.put("url", url);
            item.put("time", System.currentTimeMillis());
            next.put(item);
            for (int i = 0; i < old.length() && next.length() < ("history".equals(key) ? 100 : 200); i++) {
                JSONObject existing = old.optJSONObject(i);
                if (existing != null && !url.equals(existing.optString("url"))) next.put(existing);
            }
        } catch (JSONException ignored) { }
        if (keepOrder) {
            JSONArray reversed = new JSONArray();
            for (int i = next.length() - 1; i >= 0; i--) reversed.put(next.opt(i));
            next = reversed;
        }
        prefs.edit().putString(key, next.toString()).apply();
    }

    private void showFindDialog() {
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setHint("Find text on this page");
        input.setPadding(dp(16), dp(9), dp(16), dp(9));
        new AlertDialog.Builder(this).setTitle("Find in page").setView(input).setPositiveButton("Find", (dialog, which) -> {
            String text = input.getText().toString();
            if (activeTab != null && !text.isEmpty()) {
                activeTab.web.setFindListener((activeMatchOrdinal, numberOfMatches, isDoneCounting) -> {
                    if (isDoneCounting) Toast.makeText(this, numberOfMatches + (numberOfMatches == 1 ? " match" : " matches"), Toast.LENGTH_SHORT).show();
                });
                activeTab.web.findAllAsync(text);
            }
        }).setNegativeButton("Cancel", null).show();
    }

    private void enterReader(BrowserTab tab) {
        if (tab == null || tab.currentUrl == null || tab.currentUrl.startsWith("file:")) {
            Toast.makeText(this, "Open an article first", Toast.LENGTH_SHORT).show();
            return;
        }
        String script = "(function(){var e=document.querySelector('article')||document.querySelector('main')||document.body;var t=(document.querySelector('h1')||document.querySelector('title'));return JSON.stringify({title:t?(t.innerText||t.textContent):document.title,text:e.innerText||e.textContent||''})})()";
        tab.web.evaluateJavascript(script, value -> {
            try {
                String jsonText = new JSONArray("[" + value + "]").getString(0);
                JSONObject data = new JSONObject(jsonText);
                String title = data.optString("title", "Reader view");
                String text = data.optString("text", "");
                if (text.trim().isEmpty()) {
                    Toast.makeText(this, "Could not find readable page text", Toast.LENGTH_SHORT).show();
                    return;
                }
                tab.readerOriginalUrl = tab.currentUrl;
                tab.reader = true;
                tab.readerLoading = true;
                String body = android.text.Html.escapeHtml(text).replace("\n", "<br>");
                String safeTitle = android.text.Html.escapeHtml(title);
                String html = "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'><style>body{margin:0;background:#fff;color:#252932;font:18px/1.8 Georgia,serif}.reader{max-width:700px;margin:auto;padding:32px 24px 70px}.reader h1{font:700 29px/1.25 Arial,sans-serif;letter-spacing:-.5px;margin:0 0 23px}.reader .label{font:600 11px Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#1683ff;margin-bottom:12px}.reader .text{overflow-wrap:anywhere}</style></head><body><main class='reader'><div class='label'>CM Browser Pro · Reader view</div><h1>" + safeTitle + "</h1><div class='text'>" + body + "</div></main></body></html>";
                tab.web.loadDataWithBaseURL(tab.readerOriginalUrl, html, "text/html", "UTF-8", null);
            } catch (Exception e) {
                Toast.makeText(this, "Could not prepare reader view", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void exitReader(BrowserTab tab) {
        if (tab == null || tab.readerOriginalUrl == null) return;
        String url = tab.readerOriginalUrl;
        tab.reader = false;
        tab.readerOriginalUrl = null;
        tab.web.loadUrl(url);
    }

    private void shareCurrentPage() {
        if (activeTab == null || activeTab.currentUrl == null || activeTab.currentUrl.startsWith("file:")) {
            Toast.makeText(this, "Open a web page first", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType("text/plain");
        intent.putExtra(Intent.EXTRA_SUBJECT, activeTab.title == null ? "Web page" : activeTab.title);
        intent.putExtra(Intent.EXTRA_TEXT, activeTab.currentUrl);
        startActivity(Intent.createChooser(intent, "Share page"));
    }

    private void openDownloads() {
        try { startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS)); }
        catch (Exception e) { Toast.makeText(this, "Downloads are managed by Android", Toast.LENGTH_SHORT).show(); }
    }

    private void chooseSearchEngine() {
        String[] engines = {"Google", "Bing", "DuckDuckGo"};
        new AlertDialog.Builder(this).setTitle("Search engine").setSingleChoiceItems(engines, engineIndex(), (dialog, which) -> {
            prefs.edit().putString("search_engine", engines[which]).apply();
            dialog.dismiss();
            Toast.makeText(this, engines[which] + " is your search engine", Toast.LENGTH_SHORT).show();
        }).setNegativeButton("Cancel", null).show();
    }

    private int engineIndex() {
        String engine = prefs.getString("search_engine", "Google");
        if ("Bing".equals(engine)) return 1;
        if ("DuckDuckGo".equals(engine)) return 2;
        return 0;
    }

    private void toggleDesktopMode() {
        desktopMode = !desktopMode;
        prefs.edit().putBoolean("desktop_mode", desktopMode).apply();
        for (BrowserTab tab : tabs) {
            tab.web.getSettings().setUserAgentString(desktopMode ? desktopUserAgent() : WebSettings.getDefaultUserAgent(this));
            if (tab.currentUrl != null && !tab.currentUrl.startsWith("file:")) tab.web.reload();
        }
        Toast.makeText(this, desktopMode ? "Desktop mode on" : "Mobile mode on", Toast.LENGTH_SHORT).show();
    }

    private String desktopUserAgent() {
        return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
    }

    private void confirmClearData() {
        new AlertDialog.Builder(this).setTitle("Clear browsing data?")
                .setMessage("This clears saved history, browser cache, and site storage. Bookmarks and your reading list stay saved.")
                .setNegativeButton("Cancel", null).setPositiveButton("Clear data", (dialog, which) -> clearBrowsingData()).show();
    }

    private void clearBrowsingData() {
        prefs.edit().remove("history").apply();
        WebStorage.getInstance().deleteAllData();
        CookieManager.getInstance().removeAllCookies(null);
        CookieManager.getInstance().flush();
        for (BrowserTab tab : tabs) tab.web.clearCache(true);
        Toast.makeText(this, "Browsing data cleared", Toast.LENGTH_SHORT).show();
        goHome(activeTab);
    }

    private void showBrowserInfo() {
        new AlertDialog.Builder(this).setTitle("CM Browser Pro")
                .setMessage("Google search is the default. Bookmarks and the reading list are stored on this device. Private tabs are not added to browser history; websites may still use cookies and identify a visit.\n\nDownloads are saved through Android Downloads. Browser engine: Android System WebView.")
                .setPositiveButton("OK", null).show();
    }

    private void addShortcutDialog() {
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(20), dp(5), dp(20), 0);
        EditText name = new EditText(this);
        name.setSingleLine(true);
        name.setHint("Shortcut name");
        EditText url = new EditText(this);
        url.setSingleLine(true);
        url.setHint("Website address");
        url.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        form.addView(name);
        form.addView(url);
        new AlertDialog.Builder(this).setTitle("Add quick access")
                .setView(form).setNegativeButton("Cancel", null)
                .setPositiveButton("Save", (dialog, which) -> {
                    String title = name.getText().toString().trim();
                    String address = url.getText().toString().trim();
                    if (title.isEmpty() || address.isEmpty()) {
                        Toast.makeText(this, "Enter a name and website", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    String finalUrl = address.startsWith("http://") || address.startsWith("https://") ? address : "https://" + address;
                    JSONArray shortcuts = readArray("shortcuts");
                    JSONObject item = new JSONObject();
                    try { item.put("title", title); item.put("url", finalUrl); shortcuts.put(item); } catch (JSONException ignored) { }
                    prefs.edit().putString("shortcuts", shortcuts.toString()).apply();
                    if (activeTab != null && activeTab.currentUrl != null && activeTab.currentUrl.startsWith("file:")) activeTab.web.reload();
                }).show();
    }

    private void queueDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        if (url == null || url.startsWith("blob:")) {
            Toast.makeText(this, "This download link is not supported", Toast.LENGTH_SHORT).show();
            return;
        }
        if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            pendingDownloadUrl = url;
            pendingDownloadMime = mimeType;
            pendingDownloadName = contentDisposition;
            requestPermissions(new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
            return;
        }
        startDownload(url, userAgent, contentDisposition, mimeType);
    }

    private void startDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle(downloadName(url, contentDisposition));
            request.setDescription("Downloading with CM Browser Pro");
            request.setMimeType(mimeType);
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setAllowedOverMetered(true);
            request.setAllowedOverRoaming(false);
            if (userAgent != null) request.addRequestHeader("User-Agent", userAgent);
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) request.addRequestHeader("Cookie", cookie);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, downloadName(url, contentDisposition));
            DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            manager.enqueue(request);
            Toast.makeText(this, "Download started", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "Could not start download", Toast.LENGTH_LONG).show();
        }
    }

    private String downloadName(String url, String disposition) {
        String name = android.webkit.URLUtil.guessFileName(url, disposition, null);
        return name == null || name.trim().isEmpty() ? "download" : name.replaceAll("[\\\\/:*?\"<>|]", "_");
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_STORAGE) {
            if (grantResults.length > 0 && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                startDownload(pendingDownloadUrl, null, pendingDownloadName, pendingDownloadMime);
            } else Toast.makeText(this, "Storage permission is needed for this download", Toast.LENGTH_LONG).show();
            pendingDownloadUrl = null;
        }
    }

    private void openFilePicker(ValueCallback<Uri[]> callback) {
        fileCallback = callback;
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        try { startActivityForResult(Intent.createChooser(intent, "Choose a file"), REQ_FILE); }
        catch (ActivityNotFoundException e) {
            fileCallback = null;
            callback.onReceiveValue(null);
            Toast.makeText(this, "No file picker is available", Toast.LENGTH_SHORT).show();
        }
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + .5f);
    }

    private GradientDrawable roundRect(int fill, int radius, int stroke, int strokeWidth) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(fill);
        drawable.setCornerRadius(radius);
        if (strokeWidth > 0) drawable.setStroke(strokeWidth, stroke);
        return drawable;
    }

    @Override
    public void onBackPressed() {
        if (activeTab != null && activeTab.web.canGoBack()) {
            activeTab.web.goBack();
            return;
        }
        if (activeTab != null && activeTab.currentUrl != null && !activeTab.currentUrl.startsWith("file:")) {
            goHome(activeTab);
            return;
        }
        new AlertDialog.Builder(this).setTitle("Exit CM Browser Pro?")
                .setMessage("Your saved bookmarks and reading list will stay on this device.")
                .setPositiveButton("Exit", (dialog, which) -> finish())
                .setNegativeButton("Continue browsing", null).show();
    }

    @Override
    protected void onDestroy() {
        for (BrowserTab tab : new ArrayList<>(tabs)) {
            try { tab.web.stopLoading(); detachHomeBridge(tab); tab.web.destroy(); }
            catch (Exception ignored) { }
        }
        tabs.clear();
        super.onDestroy();
    }

    private class BrowserTab {
        final int id;
        final boolean privateMode;
        WebView web;
        String currentUrl;
        String title = "New tab";
        String readerOriginalUrl;
        boolean reader;
        boolean readerLoading;
        boolean bridgeAttached;
        BrowserTab(int id, boolean privateMode) { this.id = id; this.privateMode = privateMode; }
    }

    private class BrowserBridge {
        private final BrowserTab tab;
        BrowserBridge(BrowserTab tab) { this.tab = tab; }

        @JavascriptInterface public void navigate(String value) { runOnUiThread(() -> loadInput(tab, value)); }
        @JavascriptInterface public void voiceSearch() { runOnUiThread(MainActivity.this::startVoiceSearch); }
        @JavascriptInterface public void openSaved(String kind) { runOnUiThread(() -> showSaved(kind)); }
        @JavascriptInterface public void newPrivateTab() { runOnUiThread(() -> createTab(true, true)); }
        @JavascriptInterface public void addShortcutDialog() { runOnUiThread(MainActivity.this::addShortcutDialog); }
        @JavascriptInterface public String getSaved(String kind) { return readArrayString(kind); }
        @JavascriptInterface public boolean isPrivateTab() { return tab.privateMode; }
        @JavascriptInterface public void exitReader() { runOnUiThread(() -> MainActivity.this.exitReader(tab)); }
    }

    private class BrowserClient extends WebViewClient {
        private final BrowserTab tab;
        BrowserClient(BrowserTab tab) { this.tab = tab; }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return handleNavigation(request.getUrl().toString());
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return handleNavigation(url);
        }

        private boolean handleNavigation(String url) {
            if (url == null) return true;
            String lower = url.toLowerCase(Locale.ROOT);
            if (lower.startsWith("http://") || lower.startsWith("https://")) {
                detachHomeBridge(tab);
                return false;
            }
            if (lower.startsWith("file:///android_asset/")) return false;
            if (lower.startsWith("about:")) return false;
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                startActivity(intent);
            } catch (Exception ignored) {
                Toast.makeText(MainActivity.this, "This link cannot be opened", Toast.LENGTH_SHORT).show();
            }
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            if (url != null && url.startsWith("file:///android_asset/home.html")) attachHomeBridge(tab);
            else detachHomeBridge(tab);
            if (tab.readerLoading) {
                tab.readerLoading = false;
                tab.reader = true;
            } else {
                tab.currentUrl = url;
                tab.reader = false;
                tab.readerOriginalUrl = null;
            }
            if (tab == activeTab) {
                progress.setVisibility(View.VISIBLE);
                addressField.setText(url.startsWith("file:") ? "" : url);
                updateNavigationButtons();
            }
            super.onPageStarted(view, url, favicon);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            tab.currentUrl = url;
            if (!url.startsWith("file:") && !url.startsWith("data:")) {
                if (!tab.privateMode && !tab.reader) addRecord("history", tab.title, url, false);
            } else if (url.startsWith("file:")) {
                view.evaluateJavascript("(function(){var e=document.getElementById('privacyLabel');if(e)e.textContent=window.CMBridge&&window.CMBridge.isPrivateTab()?'Private tab · history off':'Privacy tools ready'})()", null);
                view.evaluateJavascript("if(window.refreshHome)window.refreshHome()", null);
            }
            if (tab == activeTab) {
                progress.setVisibility(View.INVISIBLE);
                addressField.setText(url.startsWith("file:") ? "" : tab.reader && tab.readerOriginalUrl != null ? tab.readerOriginalUrl : url);
                updateNavigationButtons();
            }
            super.onPageFinished(view, url);
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel();
            if (tab == activeTab) Toast.makeText(MainActivity.this, "Secure connection could not be verified", Toast.LENGTH_LONG).show();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            if (request.isForMainFrame() && tab == activeTab) {
                progress.setVisibility(View.INVISIBLE);
                Toast.makeText(MainActivity.this, "Page could not be loaded", Toast.LENGTH_SHORT).show();
            }
        }

        @Override
        public void onSafeBrowsingHit(WebView view, WebResourceRequest request, int threatType, SafeBrowsingResponse callback) {
            if (Build.VERSION.SDK_INT >= 27) callback.backToSafety(true);
            else super.onSafeBrowsingHit(view, request, threatType, callback);
        }
    }

    private class BrowserChrome extends WebChromeClient {
        private final BrowserTab tab;
        BrowserChrome(BrowserTab tab) { this.tab = tab; }

        @Override
        public void onProgressChanged(WebView view, int newProgress) {
            if (tab == activeTab) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.INVISIBLE : View.VISIBLE);
            }
        }

        @Override
        public void onReceivedTitle(WebView view, String title) {
            if (title != null && !title.trim().isEmpty()) tab.title = title;
        }

        @Override
        public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            openFilePicker(filePathCallback);
            return true;
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
            if (!isUserGesture) return false;
            BrowserTab tab = createTab(false, true);
            WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
            transport.setWebView(tab.web);
            resultMsg.sendToTarget();
            return true;
        }

        @Override
        public boolean onJsAlert(WebView view, String url, String message, android.webkit.JsResult result) {
            new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("OK", (dialog, which) -> result.confirm())
                    .setOnCancelListener(dialog -> result.cancel()).show();
            return true;
        }
    }

    private class BrowserDownloadListener implements DownloadListener {
        private final BrowserTab tab;
        BrowserDownloadListener(BrowserTab tab) { this.tab = tab; }
        @Override
        public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
            runOnUiThread(() -> queueDownload(url, userAgent, contentDisposition, mimetype));
        }
    }
}
