package com.corebiq.tasky;

import android.app.Activity;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

final class Ui {
    static final int BG = 0xfffbfaf7, WHITE = Color.WHITE, INK = 0xff1e2426;
    static final int MUTED = 0xff5d6261, LINE = 0xffe9e5db, GOLD = 0xffffcb50,
            AMBER = 0xff876100, TINT = 0xfffff3d3, NIGHT = 0xff1a1d1d,
            LIGHT = 0xffd8d5c9, RED = 0xffa33129, RED_TINT = 0xffffebe6;
    static final int MATCH = -1, WRAP = -2;
    final Activity activity;

    Ui(Activity activity) { this.activity = activity; }

    int dp(float value) { return Math.round(value * activity.getResources().getDisplayMetrics().density); }

    LinearLayout column() { return new LinearLayout(activity); }

    LinearLayout vertical() {
        LinearLayout layout = column();
        layout.setOrientation(LinearLayout.VERTICAL);
        return layout;
    }

    LinearLayout row() {
        LinearLayout layout = column();
        layout.setGravity(Gravity.CENTER_VERTICAL);
        return layout;
    }

    TextView text(CharSequence value, float size, int color, String weight) {
        TextView view = new TextView(activity);
        view.setText(value);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
        view.setTextColor(color);
        view.setFontFeatureSettings("kern");
        view.setTypeface(font(weight));
        return view;
    }

    static Typeface font(String weight) {
        return switch (weight) {
            case "medium" -> Typeface.create("sans-serif-medium", Typeface.NORMAL);
            case "bold" -> Typeface.create("sans-serif", Typeface.BOLD);
            case "display" -> Typeface.create("sans-serif", Typeface.BOLD);
            default -> Typeface.create("sans-serif", Typeface.NORMAL);
        };
    }

    GradientDrawable shape(int fill, int radius, int stroke) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(fill);
        drawable.setCornerRadius(dp(radius));
        if (stroke != 0) drawable.setStroke(dp(1), stroke);
        return drawable;
    }

    void press(View view, int fill, int radius, int border, Runnable action) {
        view.setBackground(new RippleDrawable(ColorStateList.valueOf(0x24000000),
                shape(fill, radius, border), shape(Color.WHITE, radius, 0)));
        view.setFocusable(true);
        view.setOnClickListener(ignored -> action.run());
    }

    TextView button(String label, int fill, int color, int border, Runnable action) {
        TextView button = text(label, 14, color, "bold");
        button.setGravity(Gravity.CENTER);
        button.setMinHeight(dp(48));
        pad(button, 14, 8, 14, 8);
        press(button, fill, 14, border, action);
        return button;
    }

    void pad(View view, int left, int top, int right, int bottom) {
        view.setPaddingRelative(dp(left), dp(top), dp(right), dp(bottom));
    }

    FrameLayout iconButton(String icon, String label, int color, int fill, Runnable action) {
        FrameLayout frame = new FrameLayout(activity);
        Glyph glyph = glyph(icon, color, 0);
        frame.addView(glyph, new FrameLayout.LayoutParams(dp(23), dp(23), Gravity.CENTER));
        frame.setContentDescription(label);
        frame.setMinimumWidth(dp(48));
        frame.setMinimumHeight(dp(48));
        press(frame, fill, 15, 0, action);
        return frame;
    }

    Glyph glyph(String icon, int main, int accent) {
        return new Glyph(activity, icon, main, accent);
    }

    void space(LinearLayout layout, int height) {
        View view = new View(activity);
        layout.addView(view, new LinearLayout.LayoutParams(1, dp(height)));
    }

    void gap(LinearLayout row, int width) {
        row.addView(new View(activity), new LinearLayout.LayoutParams(dp(width), 1));
    }

    void add(LinearLayout layout, View view, int width, int height) {
        layout.addView(view, new LinearLayout.LayoutParams(width < 0 ? width : dp(width),
                height < 0 ? height : dp(height)));
    }

    void weight(LinearLayout layout, View view, int height) {
        layout.addView(view, new LinearLayout.LayoutParams(0, height < 0 ? height : dp(height), 1));
    }

    ScrollView scroll() {
        ScrollView scroll = new ScrollView(activity);
        scroll.setClipToPadding(false);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setFillViewport(true);
        return scroll;
    }

    void setContent(View root) {
        root.setBackgroundColor(BG);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                var bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                var keyboard = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
                return insets;
            });
        }
        activity.setContentView(root);
        root.requestApplyInsets();
    }

    FrameLayout wrapCentered(View view) {
        FrameLayout frame = new FrameLayout(activity);
        int screenWidth = activity.getResources().getConfiguration().screenWidthDp;
        frame.addView(view, new FrameLayout.LayoutParams(screenWidth > 620 ? dp(620) : MATCH,
                WRAP, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        return frame;
    }
}
