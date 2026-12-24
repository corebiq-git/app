package com.corebiq.tasky;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Paint;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.Editable;
import android.text.InputType;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

import static com.corebiq.tasky.Ui.*;

public final class MainActivity extends Activity {
    private static final int HOME = 0, PLANNER = 1, NOTES = 2;
    private static final String[] FILTERS = {"All", "Open", "Done"};
    private static final Uri COREBIQ_WEBSITE = Uri.parse("https://corebiq.com");
    private Ui ui;
    private TaskStore store;
    private LocalDate day;
    private LocalDate week;
    private int tab;
    private int filter;
    private String query = "";
    private List<TaskStore.Item> items = Collections.emptyList();
    private ScrollView scroll;
    private LinearLayout listArea;
    private boolean searching;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ui = new Ui(this);
        store = new TaskStore(this);
        week = startOfWeek(LocalDate.now());
        Reminders.createChannel(this);
        if (state != null) {
            tab = state.getInt("tab");
            filter = state.getInt("filter");
            query = state.getString("query", "");
            searching = state.getBoolean("searching");
            String savedDay = state.getString("day");
            if (savedDay != null) day = LocalDate.parse(savedDay);
            week = LocalDate.parse(state.getString("week", week.toString()));
        }
        openItemFrom(getIntent());
    }

    @Override protected void onResume() {
        super.onResume();
        refresh(true);
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("tab", tab);
        out.putInt("filter", filter);
        out.putString("query", query);
        out.putBoolean("searching", searching);
        out.putString("day", day == null ? null : day.toString());
        out.putString("week", week.toString());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openItemFrom(intent);
    }

    @Override protected void onDestroy() {
        super.onDestroy();
        store.close();
    }

    private void openItemFrom(Intent intent) {
        long id = intent.getLongExtra(Reminders.OPEN_ITEM, 0);
        if (id == 0) return;
        intent.removeExtra(Reminders.OPEN_ITEM);
        if (store.find(id) != null) edit(id, "");
    }

    private void edit(long id, String mode) {
        Intent intent = new Intent(this, EditorActivity.class).putExtra("id", id).putExtra("mode", mode);
        LocalDate due = day != null ? day : tab == HOME ? LocalDate.now() : null;
        if (due != null) intent.putExtra("day", due.toString());
        startActivity(intent);
    }

    private void refresh(boolean keepScroll) {
        int position = keepScroll && scroll != null ? scroll.getScrollY() : 0;
        items = store.list();
        LinearLayout root = ui.vertical();
        LinearLayout topBar = ui.vertical();
        ui.pad(topBar, 22, 10, 22, 0);
        ui.add(topBar, header(), MATCH, WRAP);
        if (searching) addSearch(topBar);
        ui.add(root, ui.wrapCentered(topBar), MATCH, WRAP);

        scroll = ui.scroll();
        scroll.setId(R.id.dashboard_scroll);
        root.addView(scroll, new LinearLayout.LayoutParams(MATCH, 0, 1));
        LinearLayout content = ui.vertical();
        ui.pad(content, 22, 0, 22, 22);
        scroll.addView(ui.wrapCentered(content), new ScrollView.LayoutParams(MATCH, WRAP));

        if (searching) {
            ui.space(content, 19);
        } else if (tab == HOME) {
            ui.space(content, 17);
            ui.add(content, hero(), MATCH, WRAP);
            ui.space(content, 17);
            addWeek(content);
            ui.space(content, 19);
            addCapture(content);
            ui.space(content, 21);
        } else {
            ui.space(content, 21);
            ui.add(content, ui.text(tab == PLANNER ? "Planner" : "Notes", 35, INK, "display"), MATCH, WRAP);
            ui.space(content, 4);
            String subtitle = tab == PLANNER ? "See every task or plan a specific day." :
                    "Your ideas, voice recordings and photos.";
            ui.add(content, ui.text(subtitle, 14, MUTED, "normal"), MATCH, WRAP);
            ui.space(content, 20);
            if (tab == PLANNER) {
                addWeek(content);
                ui.space(content, 20);
            }
        }
        listArea = ui.vertical();
        ui.add(content, listArea, MATCH, WRAP);
        renderList();
        ui.add(root, navigation(), MATCH, WRAP);
        ui.setContent(root);
        if (position > 0) scroll.post(() -> scroll.scrollTo(0, position));
    }

    private View header() {
        LinearLayout row = ui.row();
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.brand);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        logo.setBackground(ui.shape(NIGHT, 12, 0));
        logo.setClipToOutline(true);
        logo.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        ui.add(row, logo, 48, 48);
        ui.gap(row, 11);
        LinearLayout labels = ui.vertical();
        TextView wordmark = ui.text("TASKY", 23, INK, "bold");
        wordmark.setIncludeFontPadding(false);
        wordmark.setLetterSpacing(.045f);
        ui.add(labels, wordmark, MATCH, WRAP);
        var attribution = ui.text("Powered by COREBIQ", 11, MUTED, "medium");
        attribution.setIncludeFontPadding(false);
        ui.space(labels, 4);
        ui.add(labels, attribution, MATCH, WRAP);
        ui.weight(row, labels, WRAP);
        ui.add(row, ui.iconButton(searching ? "close" : "search",
                searching ? "Close search" : "Search", INK, WHITE, () -> {
                    searching = !searching;
                    query = "";
                    hideKeyboard();
                    refresh(false);
                    if (searching) {
                        EditText field = findViewById(R.id.search_input);
                        field.requestFocus();
                        field.post(() -> getSystemService(InputMethodManager.class)
                                .showSoftInput(field, InputMethodManager.SHOW_IMPLICIT));
                    }
                }), 48, 48);
        ui.gap(row, 8);
        ui.add(row, ui.iconButton("more", "About and settings", INK, WHITE, this::about), 48, 48);
        return row;
    }

    private void addSearch(LinearLayout content) {
        ui.space(content, 14);
        EditText search = new EditText(this);
        search.setId(R.id.search_input);
        search.setSingleLine(true);
        search.setInputType(InputType.TYPE_CLASS_TEXT);
        search.setTextSize(15);
        search.setTextColor(INK);
        search.setHintTextColor(MUTED);
        search.setHint("Search by title or details");
        search.setContentDescription("Search by title or details");
        search.setText(query);
        search.setSelection(query.length());
        search.setBackground(ui.shape(WHITE, 14, LINE));
        ui.pad(search, 15, 10, 15, 10);
        search.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                query = s.toString();
                renderList();
            }
            @Override public void afterTextChanged(Editable s) {}
        });
        ui.add(content, search, MATCH, 50);
    }

    private View hero() {
        LocalDate today = LocalDate.now();
        LocalDate focus = day == null ? today : day;
        int complete = 0;
        int total = 0;
        for (TaskStore.Item item : items) {
            if (item.kind != TaskStore.TASK || !focus.toString().equals(item.date)) continue;
            total++;
            if (item.done) complete++;
        }
        LinearLayout card = ui.vertical();
        GradientDrawable gradient = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{0xff1c2020, 0xff292a26});
        gradient.setCornerRadius(ui.dp(23));
        card.setBackground(gradient);
        ui.pad(card, 19, 16, 19, 17);
        LinearLayout top = ui.row();
        LinearLayout words = ui.vertical();
        TextView date = ui.text(format(focus, "EEEE, d MMMM"), 13, GOLD, "medium");
        ui.add(words, date, MATCH, WRAP);
        ui.space(words, 3);
        ui.add(words, ui.text(focus.equals(today) ? "My day" : format(focus, "EEEE"), 32, WHITE, "display"),
                MATCH, WRAP);
        ui.weight(top, words, WRAP);
        FrameLayout calendar = new FrameLayout(this);
        calendar.setBackground(ui.shape(0xff39382d, 15, 0));
        calendar.addView(ui.glyph("calendar", GOLD, 0),
                new FrameLayout.LayoutParams(ui.dp(25), ui.dp(25), Gravity.CENTER));
        ui.add(top, calendar, 49, 49);
        ui.add(card, top, MATCH, WRAP);
        ui.space(card, 14);
        LinearLayout stats = ui.row();
        ui.weight(stats, ui.text("Tasks completed", 12, LIGHT, "medium"), WRAP);
        ui.add(stats, ui.text(complete + " / " + total, 13, WHITE, "bold"), WRAP, WRAP);
        ui.add(card, stats, MATCH, WRAP);
        ui.space(card, 8);
        FrameLayout progress = new FrameLayout(this);
        progress.setBackground(ui.shape(0xff484b44, 8, 0));
        if (complete > 0) {
            View fill = new View(this);
            fill.setBackground(ui.shape(GOLD, 8, 0));
            progress.addView(fill, new FrameLayout.LayoutParams(1, MATCH, Gravity.START | Gravity.TOP));
            int numerator = complete;
            int denominator = total;
            progress.addOnLayoutChangeListener((view, l, t, r, b, ol, ot, or, ob) -> {
                int width = Math.round((r - l) * ((float) numerator / denominator));
                if (fill.getLayoutParams().width != width) {
                    fill.getLayoutParams().width = width;
                    fill.requestLayout();
                }
            });
        }
        ui.add(card, progress, MATCH, 6);
        return card;
    }

    private void addWeek(LinearLayout content) {
        LocalDate today = LocalDate.now();
        LinearLayout heading = ui.row();
        String month = format(week, "MMMM yyyy");
        if (week.getMonth() != week.plusDays(6).getMonth()) {
            month = format(week, "MMM") + " – " + format(week.plusDays(6), "MMM yyyy");
        }
        ui.weight(heading, ui.text(month, 15, INK, "bold"), WRAP);
        if (day != null || !week.equals(startOfWeek(today))) {
            ui.add(heading, ui.button("All days", BG, AMBER, 0, () -> {
                day = null;
                week = startOfWeek(LocalDate.now());
                refresh(true);
            }), WRAP, WRAP);
        }
        ui.add(heading, ui.iconButton("calendar", "Choose a date", MUTED, BG, this::pickDay), 48, 48);
        ui.add(content, heading, MATCH, WRAP);
        LinearLayout days = ui.row();
        days.setBaselineAligned(false);
        for (int index = 0; index < 7; index++) {
            LocalDate date = week.plusDays(index);
            boolean active = date.equals(day == null ? today : day);
            LinearLayout cell = ui.vertical();
            cell.setGravity(Gravity.CENTER);
            cell.setMinimumHeight(ui.dp(59));
            ui.pad(cell, 2, 5, 2, 5);
            ui.press(cell, active ? GOLD : WHITE, 13, active ? 0 : LINE, () -> {
                day = date.equals(day) ? null : date;
                refresh(true);
            });
            cell.setSelected(active);
            cell.setContentDescription(format(date, "EEEE, d MMMM") + (today.equals(date) ? ", today" : ""));
            String shortDay = format(date, "EEE");
            if (shortDay.length() > 3) shortDay = shortDay.substring(0, 2);
            ui.add(cell, ui.text(shortDay, 10, active ? INK : MUTED, "medium"), WRAP, WRAP);
            ui.space(cell, 1);
            ui.add(cell, ui.text(Integer.toString(date.getDayOfMonth()), 16, INK, "bold"), WRAP, WRAP);
            ui.weight(days, cell, WRAP);
            if (index < 6) ui.gap(days, 5);
        }
        ui.add(content, days, MATCH, WRAP);
    }

    private void pickDay() {
        LocalDate initial = day != null ? day : LocalDate.now();
        new DatePickerDialog(this, (picker, year, month, date) -> {
            day = LocalDate.of(year, month + 1, date);
            week = startOfWeek(day);
            refresh(true);
        }, initial.getYear(), initial.getMonthValue() - 1, initial.getDayOfMonth()).show();
    }

    private void addCapture(LinearLayout content) {
        ui.add(content, ui.text("Quick capture", 19, INK, "bold"), MATCH, WRAP);
        ui.space(content, 9);
        LinearLayout tiles = ui.row();
        tiles.setBaselineAligned(false);
        String[] labels = {"Task", "Voice", "Note", "Photo"};
        for (int index = 0; index < labels.length; index++) {
            String label = labels[index];
            String kind = label.toLowerCase(Locale.ROOT);
            LinearLayout tile = ui.vertical();
            tile.setGravity(Gravity.CENTER);
            tile.setMinimumHeight(ui.dp(74));
            ui.pad(tile, 2, 8, 2, 8);
            ui.press(tile, WHITE, 16, LINE, () -> edit(0, kind));
            tile.setContentDescription("New " + kind);
            ui.add(tile, ui.glyph(kind, INK, 0xffe4a51e), 28, 28);
            ui.space(tile, 5);
            ui.add(tile, ui.text(label, 12, INK, "medium"), WRAP, WRAP);
            ui.weight(tiles, tile, WRAP);
            if (index < labels.length - 1) ui.gap(tiles, 7);
        }
        ui.add(content, tiles, MATCH, WRAP);
    }

    private void renderList() {
        if (listArea == null) return;
        listArea.removeAllViews();
        LinearLayout heading = ui.row();
        String title = tab == NOTES ? "All notes" : day == null ? "All tasks" : format(day, "d MMM") + " tasks";
        ui.weight(heading, ui.text(title, 21, INK, "bold"), WRAP);
        List<TaskStore.Item> visible = matchingItems();
        TextView count = ui.text(Integer.toString(visible.size()), 12, MUTED, "bold");
        count.setGravity(Gravity.CENTER);
        count.setBackground(ui.shape(0xffefede7, 8, 0));
        ui.pad(count, 8, 4, 8, 4);
        count.setContentDescription(visible.size() + " items");
        ui.add(heading, count, WRAP, WRAP);
        ui.add(listArea, heading, MATCH, WRAP);
        ui.space(listArea, 8);
        if (tab != NOTES) {
            LinearLayout filters = ui.row();
            filters.setBaselineAligned(false);
            for (int index = 0; index < FILTERS.length; index++) {
                int selected = index;
                TextView chip = ui.button(FILTERS[index], filter == index ? TINT : WHITE,
                        filter == index ? AMBER : MUTED, filter == index ? 0 : LINE, () -> {
                            filter = selected;
                            renderList();
                        });
                chip.setSelected(filter == index);
                ui.add(filters, chip, WRAP, WRAP);
                ui.gap(filters, 7);
            }
            ui.add(listArea, filters, MATCH, WRAP);
            ui.space(listArea, 9);
        }
        if (visible.isEmpty()) {
            ui.add(listArea, empty(), MATCH, WRAP);
            return;
        }
        for (TaskStore.Item item : visible) {
            ui.add(listArea, itemCard(item), MATCH, WRAP);
            ui.space(listArea, 8);
        }
    }

    private List<TaskStore.Item> matchingItems() {
        String needle = query.trim().toLowerCase(Locale.ROOT);
        List<TaskStore.Item> results = new ArrayList<>();
        for (TaskStore.Item item : items) {
            if (tab == NOTES && item.kind != TaskStore.NOTE) continue;
            if (tab != NOTES && (item.kind != TaskStore.TASK ||
                    (day != null && !day.toString().equals(item.date)))) continue;
            if (tab != NOTES && ((filter == 1 && item.done) || (filter == 2 && !item.done))) continue;
            if (!needle.isEmpty() && !item.title.toLowerCase(Locale.ROOT).contains(needle) &&
                    !item.body.toLowerCase(Locale.ROOT).contains(needle)) continue;
            results.add(item);
        }
        return results;
    }

    private View empty() {
        LinearLayout card = ui.vertical();
        card.setGravity(Gravity.CENTER);
        ui.pad(card, 14, 17, 14, 16);
        card.setBackground(ui.shape(WHITE, 18, LINE));
        String icon = tab == NOTES ? "note" : "task";
        FrameLayout mark = new FrameLayout(this);
        mark.setBackground(ui.shape(TINT, 13, 0));
        mark.addView(ui.glyph(icon, INK, 0xffd69b17),
                new FrameLayout.LayoutParams(ui.dp(23), ui.dp(23), Gravity.CENTER));
        ui.add(card, mark, 40, 40);
        ui.space(card, 8);
        String emptyTitle = !query.trim().isEmpty() ? "No matches" : tab == NOTES ? "No notes yet" :
                filter == 2 ? "No completed tasks" : "No tasks here yet";
        TextView heading = ui.text(emptyTitle, 15, INK, "bold");
        heading.setGravity(Gravity.CENTER);
        ui.add(card, heading, MATCH, WRAP);
        if (query.trim().isEmpty() && (tab == NOTES || filter != 2)) {
            TextView button = ui.button(tab == NOTES ? "Create a note" : "Create a task",
                    WHITE, AMBER, 0, () -> edit(0, icon));
            ui.add(card, button, WRAP, WRAP);
        }
        return card;
    }

    private View itemCard(TaskStore.Item item) {
        LinearLayout card = ui.row();
        card.setMinimumHeight(ui.dp(69));
        ui.pad(card, 8, 7, 12, 7);
        ui.press(card, WHITE, 15, LINE, () -> edit(item.id, ""));
        if (item.kind == TaskStore.TASK) {
            FrameLayout toggle = new FrameLayout(this);
            toggle.setContentDescription((item.done ? "Reopen " : "Complete ") + item.title);
            FrameLayout check = new FrameLayout(this);
            check.setBackground(ui.shape(item.done ? GOLD : WHITE, 7, item.done ? 0 : 0xffbcb7a9));
            if (item.done) check.addView(ui.glyph("check", INK, 0),
                    new FrameLayout.LayoutParams(ui.dp(17), ui.dp(17), Gravity.CENTER));
            toggle.addView(check, new FrameLayout.LayoutParams(ui.dp(24), ui.dp(24), Gravity.CENTER));
            ui.press(toggle, WHITE, 13, 0, () -> toggle(item));
            ui.add(card, toggle, 48, 48);
        } else {
            FrameLayout mark = new FrameLayout(this);
            mark.addView(ui.glyph(!item.voice.isEmpty() ? "voice" : !item.photo.isEmpty() ? "photo" : "note",
                    INK, 0xffd69b17), new FrameLayout.LayoutParams(ui.dp(24), ui.dp(24), Gravity.CENTER));
            ui.add(card, mark, 48, 48);
        }
        LinearLayout text = ui.vertical();
        TextView name = ui.text(item.title, 15, item.done ? MUTED : INK, "bold");
        name.setMaxLines(2);
        name.setEllipsize(TextUtils.TruncateAt.END);
        if (item.done) name.setPaintFlags(name.getPaintFlags() | Paint.STRIKE_THRU_TEXT_FLAG);
        ui.add(text, name, MATCH, WRAP);
        List<String> detail = new ArrayList<>();
        if (!item.date.isEmpty()) {
            LocalDate due = LocalDate.parse(item.date);
            String label = due.equals(LocalDate.now()) ? "Today" : format(due, "d MMM");
            detail.add(due.isBefore(LocalDate.now()) && !item.done && item.kind == TaskStore.TASK ?
                    "Overdue · " + label : label);
        }
        if (item.priority > 0 && item.kind == TaskStore.TASK) detail.add(TaskStore.PRIORITIES[item.priority]);
        if (!item.voice.isEmpty()) detail.add("Voice");
        if (!item.photo.isEmpty()) detail.add("Photo");
        if (detail.isEmpty() && !item.body.isEmpty()) detail.add(item.body);
        if (!detail.isEmpty()) {
            TextView subtitle = ui.text(String.join("  ·  ", detail), 12, MUTED, "normal");
            subtitle.setSingleLine();
            subtitle.setEllipsize(TextUtils.TruncateAt.END);
            ui.add(text, subtitle, MATCH, WRAP);
        }
        ui.weight(card, text, WRAP);
        ui.gap(card, 8);
        ui.add(card, ui.glyph("forward", MUTED, 0), 17, 17);
        return card;
    }

    private void toggle(TaskStore.Item item) {
        item.done = !item.done;
        try {
            store.save(item);
            Reminders.update(this, item);
        } catch (RuntimeException exception) {
            Toast.makeText(this, "Unable to update the task.", Toast.LENGTH_LONG).show();
        }
        refresh(true);
    }

    private View navigation() {
        LinearLayout outer = ui.vertical();
        outer.setBackgroundColor(WHITE);
        View divider = new View(this);
        divider.setBackgroundColor(LINE);
        ui.add(outer, divider, MATCH, 1);
        LinearLayout nav = ui.row();
        ui.pad(nav, 14, 5, 14, 5);
        String[] icons = {"home", "calendar", "note"};
        String[] labels = {"Home", "Planner", "Notes"};
        for (int index = 0; index < labels.length; index++) {
            int next = index;
            boolean selected = index == tab;
            LinearLayout button = ui.vertical();
            button.setGravity(Gravity.CENTER);
            button.setMinimumHeight(ui.dp(57));
            ui.pad(button, 1, 4, 1, 4);
            ui.press(button, WHITE, 14, 0, () -> {
                if (tab == next) return;
                tab = next;
                filter = 0;
                hideKeyboard();
                refresh(false);
            });
            button.setSelected(selected);
            button.setContentDescription(labels[index]);
            FrameLayout indicator = new FrameLayout(this);
            if (selected) indicator.setBackground(ui.shape(TINT, 15, 0));
            indicator.addView(ui.glyph(icons[index], selected ? INK : MUTED, 0),
                    new FrameLayout.LayoutParams(ui.dp(20), ui.dp(20), Gravity.CENTER));
            ui.add(button, indicator, 50, 27);
            ui.space(button, 1);
            ui.add(button, ui.text(labels[index], 11, selected ? INK : MUTED, "bold"), WRAP, WRAP);
            ui.weight(nav, button, WRAP);
        }
        ui.gap(nav, 8);
        ui.add(nav, ui.iconButton("plus", tab == NOTES ? "Add note" : "Add task",
                INK, GOLD, () -> edit(0, tab == NOTES ? "note" : "task")), 51, 50);
        ui.add(outer, ui.wrapCentered(nav), MATCH, WRAP);
        return outer;
    }

    private void about() {
        new AlertDialog.Builder(this).setTitle("TASKY")
                .setMessage("Powered by COREBIQ\n\nYour tasks, notes and attachments stay on this device.")
                .setView(corebiqLink())
                .setPositiveButton("Done", null)
                .setNegativeButton("Privacy policy", (dialog, which) ->
                        new AlertDialog.Builder(this).setTitle("TASKY privacy policy")
                                .setMessage(R.string.privacy_policy)
                                .setPositiveButton("Done", null)
                                .show())
                .setNeutralButton("Notifications", (dialog, which) -> startActivity(
                        new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName())))
                .show();
    }

    private View corebiqLink() {
        LinearLayout section = ui.vertical();
        ui.pad(section, 24, 4, 24, 12);

        LinearLayout link = ui.row();
        link.setMinimumHeight(ui.dp(64));
        ui.pad(link, 12, 8, 12, 8);
        ui.press(link, TINT, 14, 0, this::visitCorebiq);
        link.setContentDescription(getString(R.string.corebiq_visit_accessibility));
        ui.add(link, ui.glyph("globe", INK, AMBER), 24, 24);
        ui.gap(link, 12);

        LinearLayout labels = ui.vertical();
        ui.add(labels, ui.text(getText(R.string.corebiq_more_tools), 15, INK, "bold"), MATCH, WRAP);
        ui.add(labels, ui.text(getText(R.string.corebiq_visit), 13, AMBER, "medium"), MATCH, WRAP);
        ui.weight(link, labels, WRAP);
        ui.gap(link, 8);
        ui.add(link, ui.glyph("external", AMBER, 0), 19, 19);

        ui.add(section, link, MATCH, WRAP);
        return section;
    }

    private void visitCorebiq() {
        Intent intent = new Intent(Intent.ACTION_VIEW, COREBIQ_WEBSITE)
                .addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException exception) {
            Toast.makeText(this, R.string.corebiq_visit_unavailable, Toast.LENGTH_LONG).show();
        }
    }

    private void hideKeyboard() {
        View focused = getCurrentFocus();
        if (focused != null) getSystemService(InputMethodManager.class)
                .hideSoftInputFromWindow(focused.getWindowToken(), 0);
    }

    static String format(LocalDate date, String pattern) {
        return date.format(DateTimeFormatter.ofPattern(pattern, Locale.getDefault()));
    }

    private static LocalDate startOfWeek(LocalDate day) {
        return day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }
}
