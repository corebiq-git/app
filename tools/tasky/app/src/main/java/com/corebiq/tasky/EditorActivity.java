package com.corebiq.tasky;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.app.TimePickerDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.media.MediaPlayer;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.window.OnBackInvokedDispatcher;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import static com.corebiq.tasky.Ui.*;

public final class EditorActivity extends Activity {
    private static final int PICK_IMAGE = 31, CAMERA = 32, MIC_PERMISSION = 33, NOTIFY_PERMISSION = 34;
    private static final ExecutorService PHOTO_WORKER = Executors.newSingleThreadExecutor();
    private Ui ui;
    private TaskStore store;
    private TaskStore.Item item;
    private String mode = "";
    private String originalTitle = "", originalBody = "", originalDate = "";
    private String originalPhoto = "", originalVoice = "";
    private long originalReminder;
    private int originalPriority;
    private String capture = "";
    private Uri loadingPhoto;
    private boolean loading;
    private boolean saved;
    private MediaRecorder recorder;
    private MediaPlayer player;
    private String recording = "";
    private EditText title;
    private EditText body;
    private LinearLayout attachments;
    private LinearLayout scheduling;
    private LinearLayout priorities;
    private TextView saveButton;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ui = new Ui(this);
        store = new TaskStore(this);
        long id = getIntent().getLongExtra("id", 0);
        mode = getIntent().getStringExtra("mode");
        if (mode == null) mode = "";
        item = id == 0 ? new TaskStore.Item() : store.find(id);
        if (item == null) {
            finish();
            return;
        }

        if (id == 0) {
            item.kind = mode.equals("task") ? TaskStore.TASK : TaskStore.NOTE;
            String day = getIntent().getStringExtra("day");
            if (day != null && item.kind == TaskStore.TASK) item.date = day;
        }
        originalTitle = item.title;
        originalBody = item.body;
        originalDate = item.date;
        originalPriority = item.priority;
        originalReminder = item.reminder;
        originalPhoto = item.photo;
        originalVoice = item.voice;

        if (state != null) {
            saved = state.getBoolean("saved");
            if (saved) {
                finish();
                return;
            }
            item.title = state.getString("title", "");
            item.body = state.getString("body", "");
            item.date = state.getString("date", "");
            item.priority = state.getInt("priority");
            item.reminder = state.getLong("reminder");
            item.photo = state.getString("photo", "");
            item.voice = state.getString("voice", "");
            capture = state.getString("capture", "");
            String pending = state.getString("loading");
            if (pending != null) loadingPhoto = Uri.parse(pending);
        }
        build();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::confirmExit);
        }
        if (loadingPhoto != null) importPhoto(loadingPhoto);
        if (state == null && id == 0 && mode.equals("photo")) {
            title.post(this::photoOptions);
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (title == null) return;
        if (recorder != null) stopRecording();
        state.putBoolean("saved", saved);
        state.putString("title", title.getText().toString());
        state.putString("body", body.getText().toString());
        state.putString("date", item.date);
        state.putInt("priority", item.priority);
        state.putLong("reminder", item.reminder);
        state.putString("photo", item.photo);
        state.putString("voice", item.voice);
        state.putString("capture", capture);
        if (loadingPhoto != null) state.putString("loading", loadingPhoto.toString());
    }

    @Override protected void onPause() {
        super.onPause();
        if (recorder != null) stopRecording();
        stopPlayback();
        if (attachments != null) renderAttachments();
    }

    @Override protected void onDestroy() {
        super.onDestroy();
        if (item != null && isFinishing() && !saved) {
            dropDraft(item.photo, originalPhoto);
            dropDraft(item.voice, originalVoice);
            clearCapture();
        }
        store.close();
    }

    // Android 13+ uses the callback registered in onCreate.
    @SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() {
        confirmExit();
    }

    private void confirmExit() {
        if (item == null || saved) {
            finish();
            return;
        }
        if (recorder != null) stopRecording();
        boolean changed = !title.getText().toString().equals(originalTitle) ||
                !body.getText().toString().equals(originalBody) || !item.date.equals(originalDate) ||
                item.priority != originalPriority || item.reminder != originalReminder ||
                !item.photo.equals(originalPhoto) || !item.voice.equals(originalVoice) || loading;
        if (!changed) {
            finish();
            return;
        }
        new AlertDialog.Builder(this).setTitle("Discard changes?")
                .setMessage("Changes made in this editor will be lost.")
                .setNegativeButton("Keep editing", null)
                .setPositiveButton("Discard", (dialog, which) -> finish()).show();
    }

    private void build() {
        LinearLayout root = ui.vertical();
        root.setFocusableInTouchMode(true);
        LinearLayout header = ui.row();
        ui.pad(header, 17, 7, 17, 5);
        ui.add(header, ui.iconButton("back", "Back", INK, WHITE, this::confirmExit), 48, 48);
        ui.gap(header, 11);
        ui.weight(header, ui.text(editorTitle(), 22, INK, "bold"), WRAP);
        if (item.id > 0) {
            ui.add(header, ui.iconButton("trash", "Delete", RED, RED_TINT, this::confirmDelete), 48, 48);
        }
        ui.add(root, ui.wrapCentered(header), MATCH, WRAP);

        ScrollView scroll = ui.scroll();
        root.addView(scroll, new LinearLayout.LayoutParams(MATCH, 0, 1));
        LinearLayout content = ui.vertical();
        ui.pad(content, 22, 16, 22, 20);
        scroll.addView(ui.wrapCentered(content));

        addLabel(content, "Title", R.id.editor_title);
        title = field(R.id.editor_title, item.kind == TaskStore.TASK ? "What needs to be done?" : "Give this note a title",
                item.title, 100, true);
        ui.add(content, title, MATCH, WRAP);
        ui.space(content, 17);
        boolean mediaFirst = mode.equals("voice") || mode.equals("photo");
        if (mediaFirst) addAttachments(content);

        addLabel(content, "Details", R.id.editor_details);
        body = field(R.id.editor_details, item.kind == TaskStore.TASK ? "Add details (optional)" : "Write your note (optional)",
                item.body, 8000, false);
        ui.add(content, body, MATCH, WRAP);
        ui.space(content, 17);

        if (item.kind == TaskStore.TASK) {
            addLabel(content, "Priority", View.NO_ID);
            priorities = ui.row();
            priorities.setBaselineAligned(false);
            ui.add(content, priorities, MATCH, WRAP);
            renderPriority();
            ui.space(content, 17);
        }
        addLabel(content, "Schedule", View.NO_ID);
        scheduling = ui.vertical();
        ui.add(content, scheduling, MATCH, WRAP);
        renderSchedule();
        ui.space(content, 17);
        if (!mediaFirst) addAttachments(content);

        LinearLayout footer = ui.vertical();
        footer.setBackgroundColor(WHITE);
        ui.pad(footer, 22, 10, 22, 10);
        saveButton = ui.button(item.kind == TaskStore.TASK ? "Save task" : "Save note", GOLD, INK, 0, this::save);
        ui.add(footer, saveButton, MATCH, 53);
        ui.add(root, ui.wrapCentered(footer), MATCH, WRAP);
        ui.setContent(root);
        root.requestFocus();
    }

    private String editorTitle() {
        if (item.id != 0) return item.kind == TaskStore.TASK ? "Edit task" : "Edit note";
        return switch (mode) {
            case "voice" -> "New voice note";
            case "photo" -> "New photo note";
            case "note" -> "New note";
            default -> "New task";
        };
    }

    private void addLabel(LinearLayout content, String label, int fieldId) {
        TextView text = ui.text(label, 15, INK, "bold");
        if (fieldId != View.NO_ID) text.setLabelFor(fieldId);
        ui.add(content, text, MATCH, WRAP);
        ui.space(content, 6);
    }

    private EditText field(int id, String hint, String value, int limit, boolean single) {
        EditText field = new EditText(this);
        field.setId(id);
        field.setTextSize(16);
        field.setTextColor(INK);
        field.setHintTextColor(MUTED);
        field.setBackground(ui.shape(WHITE, 15, LINE));
        field.setHint(hint);
        field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES |
                (single ? 0 : InputType.TYPE_TEXT_FLAG_MULTI_LINE));
        field.setSingleLine(single);
        if (single) {
            field.setMinHeight(ui.dp(54));
        } else {
            field.setMinLines(3);
            field.setGravity(Gravity.TOP | Gravity.START);
        }
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(limit)});
        field.setText(value);
        ui.pad(field, 14, 12, 14, 12);
        return field;
    }

    private void renderPriority() {
        priorities.removeAllViews();
        for (int index = 0; index < TaskStore.PRIORITIES.length; index++) {
            int priority = index;
            boolean active = priority == item.priority;
            TextView option = ui.button(TaskStore.PRIORITIES[index], active ? TINT : WHITE,
                    active ? AMBER : INK, active ? 0 : LINE, () -> {
                        item.priority = priority;
                        renderPriority();
                    });
            option.setSelected(active);
            ui.weight(priorities, option, WRAP);
            if (index < TaskStore.PRIORITIES.length - 1) ui.gap(priorities, 6);
        }
    }

    private void renderSchedule() {
        scheduling.removeAllViews();
        String due = item.date.isEmpty() ? "Add due date" :
                MainActivity.format(LocalDate.parse(item.date), "EEE, d MMM yyyy");
        addAction(scheduling, "calendar", due, "Remove due date", this::chooseDue,
                item.date.isEmpty() ? null : () -> {
                    item.date = "";
                    renderSchedule();
                });
        ui.space(scheduling, 7);
        String reminder = item.reminder == 0 ? "Set a reminder" : formatReminder(item.reminder);
        addAction(scheduling, "clock", reminder, "Remove reminder", this::chooseReminder,
                item.reminder == 0 ? null : () -> {
                    item.reminder = 0;
                    renderSchedule();
                });
    }

    private void addAction(LinearLayout list, String icon, String label, String removeLabel,
            Runnable selection, Runnable remove) {
        LinearLayout row = ui.row();
        ui.pad(row, 7, 2, 4, 2);
        row.setMinimumHeight(ui.dp(53));
        row.setBackground(ui.shape(WHITE, 15, LINE));
        LinearLayout action = ui.row();
        action.setMinimumHeight(ui.dp(48));
        ui.pad(action, 6, 5, 6, 5);
        ui.add(action, ui.glyph(icon, INK, 0xffd69b17), 22, 22);
        ui.gap(action, 10);
        ui.weight(action, ui.text(label, 14, INK, "medium"), WRAP);
        ui.press(action, WHITE, 13, 0, selection);
        action.setContentDescription(label);
        ui.weight(row, action, WRAP);
        if (remove != null) {
            ui.add(row, ui.iconButton("close", removeLabel, MUTED, WHITE, remove), 48, 48);
        }
        ui.add(list, row, MATCH, WRAP);
    }

    private void chooseDue() {
        LocalDate initial = item.date.isEmpty() ? LocalDate.now() : LocalDate.parse(item.date);
        chooseDate(initial, date -> {
            item.date = date.toString();
            renderSchedule();
        });
    }

    private interface DaySelected { void select(LocalDate date); }

    private void chooseDate(LocalDate initial, DaySelected event) {
        new DatePickerDialog(this, (view, y, m, d) -> event.select(LocalDate.of(y, m + 1, d)),
                initial.getYear(), initial.getMonthValue() - 1, initial.getDayOfMonth()).show();
    }

    private void chooseReminder() {
        ZoneId zone = ZoneId.systemDefault();
        ZonedDateTime now = ZonedDateTime.now(zone);
        ZonedDateTime initial = item.reminder > now.toInstant().toEpochMilli() ?
                Instant.ofEpochMilli(item.reminder).atZone(zone) : now.plusHours(1);
        LocalDate initialDay = initial.toLocalDate();
        if (item.reminder == 0 && !item.date.isEmpty() && !LocalDate.parse(item.date).isBefore(now.toLocalDate())) {
            initialDay = LocalDate.parse(item.date);
        }
        chooseDate(initialDay, date -> new TimePickerDialog(this, (view, hour, minute) -> {
            long milliseconds = date.atTime(LocalTime.of(hour, minute)).atZone(zone).toInstant().toEpochMilli();
            if (milliseconds <= System.currentTimeMillis()) {
                message("Choose a reminder time in the future.");
                return;
            }
            item.reminder = milliseconds;
            if (item.date.isEmpty() && item.kind == TaskStore.TASK) item.date = date.toString();
            renderSchedule();
        }, initial.getHour(), initial.getMinute(), android.text.format.DateFormat.is24HourFormat(this)).show());
    }

    private String formatReminder(long time) {
        String pattern = android.text.format.DateFormat.is24HourFormat(this) ? "EEE, d MMM · HH:mm" :
                "EEE, d MMM · h:mm a";
        return Instant.ofEpochMilli(time).atZone(ZoneId.systemDefault())
                .format(DateTimeFormatter.ofPattern(pattern, Locale.getDefault()));
    }

    private void addAttachments(LinearLayout content) {
        addLabel(content, "Attachments", View.NO_ID);
        attachments = ui.vertical();
        ui.add(content, attachments, MATCH, WRAP);
        renderAttachments();
        ui.space(content, 17);
    }

    private void renderAttachments() {
        attachments.removeAllViews();
        if (!item.photo.isEmpty()) {
            ImageView preview = new ImageView(this);
            preview.setContentDescription("Attached photo");
            preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
            preview.setBackground(ui.shape(0xfff0eee8, 14, 0));
            preview.setClipToOutline(true);
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = 2;
            preview.setImageBitmap(BitmapFactory.decodeFile(store.media(item.photo).getAbsolutePath(), options));
            ui.add(attachments, preview, MATCH, 159);
            ui.space(attachments, 7);
        }
        addAction(attachments, "photo", loading ? "Adding photo…" : item.photo.isEmpty() ? "Add photo" : "Replace photo",
                "Remove photo", this::photoOptions, item.photo.isEmpty() || loading ? null : () -> {
                    dropDraft(item.photo, originalPhoto);
                    item.photo = "";
                    renderAttachments();
                });
        ui.space(attachments, 7);
        if (recorder != null) {
            addAction(attachments, "stop", "Stop recording", "", this::stopRecording, null);
        } else if (item.voice.isEmpty()) {
            addAction(attachments, "voice", "Record voice", "", this::requestRecord, null);
        } else {
            addAction(attachments, player == null ? "play" : "stop",
                    player == null ? "Play recording" : "Stop playback", "Remove recording", this::togglePlayback,
                    () -> {
                        stopPlayback();
                        dropDraft(item.voice, originalVoice);
                        item.voice = "";
                        renderAttachments();
                    });
            ui.space(attachments, 7);
            addAction(attachments, "voice", "Record again", "", this::requestRecord, null);
        }
    }

    private void photoOptions() {
        if (isFinishing() || loading || saved) return;
        new AlertDialog.Builder(this).setTitle("Add a photo")
                .setItems(new String[]{"Take a photo", "Choose an image"}, (dialog, which) -> {
                    if (which == 0) takePhoto();
                    else chooseImage();
                }).setNegativeButton("Cancel", null).show();
    }

    private void chooseImage() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*")
                .addCategory(Intent.CATEGORY_OPENABLE);
        try {
            startActivityForResult(intent, PICK_IMAGE);
        } catch (ActivityNotFoundException error) {
            message("No image picker is available.");
        }
    }

    private void takePhoto() {
        clearCapture();
        capture = UUID.randomUUID() + ".jpg";
        try {
            try (FileOutputStream ignored = new FileOutputStream(CameraProvider.file(this, capture))) {}
            Uri output = CameraProvider.uri(this, capture);
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, output)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.setClipData(ClipData.newRawUri("TASKY photo", output));
            startActivityForResult(intent, CAMERA);
        } catch (Exception error) {
            clearCapture();
            message("Unable to open the camera. You can choose an image instead.");
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_IMAGE && result == RESULT_OK && data != null && data.getData() != null) {
            importPhoto(data.getData());
        } else if (request == CAMERA) {
            if (result == RESULT_OK && !capture.isEmpty()) importPhoto(CameraProvider.uri(this, capture));
            else clearCapture();
        }
    }

    private void importPhoto(Uri source) {
        loading = true;
        loadingPhoto = source;
        renderAttachments();
        String output = UUID.randomUUID() + ".jpg";
        File target = store.media(output);
        PHOTO_WORKER.execute(() -> {
            boolean success = false;
            try {
                if (Build.VERSION.SDK_INT >= 28) {
                    Bitmap bitmap = ImageDecoder.decodeBitmap(
                            ImageDecoder.createSource(getContentResolver(), source), (decoder, info, src) -> {
                                int width = info.getSize().getWidth();
                                int height = info.getSize().getHeight();
                                double ratio = Math.min(1.0, 1600.0 / Math.max(width, height));
                                decoder.setTargetSize(Math.max(1, (int) (width * ratio)),
                                        Math.max(1, (int) (height * ratio)));
                                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                            });
                    success = writePhoto(bitmap, target);
                } else {
                    BitmapFactory.Options options = new BitmapFactory.Options();
                    options.inJustDecodeBounds = true;
                    try (var stream = getContentResolver().openInputStream(source)) {
                        BitmapFactory.decodeStream(stream, null, options);
                    }
                    options.inJustDecodeBounds = false;
                    options.inSampleSize = 1;
                    while (Math.max(options.outWidth, options.outHeight) / options.inSampleSize > 1600) {
                        options.inSampleSize *= 2;
                    }
                    try (var stream = getContentResolver().openInputStream(source)) {
                        Bitmap bitmap = BitmapFactory.decodeStream(stream, null, options);
                        if (bitmap != null) success = writePhoto(bitmap, target);
                    }
                }
            } catch (Exception ignored) {
                success = false;
            }
            boolean ready = success;
            runOnUiThread(() -> photoResult(output, target, ready));
        });
    }

    private static boolean writePhoto(Bitmap bitmap, File target) throws java.io.IOException {
        try (FileOutputStream stream = new FileOutputStream(target)) {
            return bitmap.compress(Bitmap.CompressFormat.JPEG, 88, stream);
        } finally {
            bitmap.recycle();
        }
    }

    private void photoResult(String output, File target, boolean ready) {
        if (isDestroyed() || isFinishing()) {
            target.delete();
            return;
        }
        loading = false;
        loadingPhoto = null;
        clearCapture();
        if (ready) {
            dropDraft(item.photo, originalPhoto);
            item.photo = output;
        } else {
            target.delete();
            message("Unable to read that image.");
        }
        renderAttachments();
    }

    private void clearCapture() {
        if (capture.isEmpty()) return;
        revokeUriPermission(CameraProvider.uri(this, capture),
                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        CameraProvider.file(this, capture).delete();
        capture = "";
    }

    private void requestRecord() {
        if (saved) return;
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            startRecording();
        } else {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC_PERMISSION);
        }
    }

    private void startRecording() {
        if (recorder != null || isFinishing()) return;
        stopPlayback();
        recording = UUID.randomUUID() + ".m4a";
        try {
            recorder = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(this) : new MediaRecorder();
            recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setAudioEncodingBitRate(64000);
            recorder.setAudioSamplingRate(44100);
            recorder.setOutputFile(store.media(recording).getAbsolutePath());
            recorder.setMaxDuration(600_000);
            recorder.setOnInfoListener((source, what, extra) -> {
                if (recorder == source && what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) {
                    stopRecording();
                }
            });
            recorder.prepare();
            recorder.start();
        } catch (Exception error) {
            if (recorder != null) recorder.release();
            recorder = null;
            store.deleteMedia(recording);
            recording = "";
            message("Unable to start the microphone.");
        }
        renderAttachments();
    }

    private void stopRecording() {
        if (recorder == null) return;
        boolean valid = false;
        try {
            recorder.stop();
            valid = store.media(recording).length() > 0;
        } catch (RuntimeException ignored) {
            message("Recording was too short or unavailable.");
        } finally {
            recorder.release();
            recorder = null;
        }
        if (valid) {
            dropDraft(item.voice, originalVoice);
            item.voice = recording;
        } else {
            store.deleteMedia(recording);
        }
        recording = "";
        renderAttachments();
    }

    private void togglePlayback() {
        if (player != null) {
            stopPlayback();
        } else {
            try {
                player = new MediaPlayer();
                player.setDataSource(store.media(item.voice).getAbsolutePath());
                player.setOnCompletionListener(media -> {
                    stopPlayback();
                    renderAttachments();
                });
                player.setOnErrorListener((media, what, extra) -> {
                    stopPlayback();
                    renderAttachments();
                    message("Unable to play this recording.");
                    return true;
                });
                player.prepare();
                player.start();
            } catch (Exception error) {
                stopPlayback();
                message("Unable to play this recording.");
            }
        }
        renderAttachments();
    }

    private void stopPlayback() {
        if (player == null) return;
        player.release();
        player = null;
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        boolean allowed = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (request == MIC_PERMISSION) {
            if (allowed) startRecording();
            else message("Allow microphone access in Android settings to record.");
        } else if (request == NOTIFY_PERMISSION) {
            if (!allowed) message("Reminder saved. Enable notifications to receive it.");
            finish();
        }
    }

    private void save() {
        if (saved) return;
        if (loading) {
            message("Wait for the photo to finish loading.");
            return;
        }
        if (recorder != null) stopRecording();
        String value = title.getText().toString().trim();
        if (value.isEmpty()) {
            title.setError("Enter a title");
            title.requestFocus();
            return;
        }
        item.title = value;
        item.body = body.getText().toString().trim();
        try {
            store.save(item);
        } catch (RuntimeException error) {
            message("Unable to save. Please try again.");
            return;
        }
        saved = true;
        saveButton.setEnabled(false);
        try {
            dropReplaced(originalPhoto, item.photo);
            dropReplaced(originalVoice, item.voice);
            Reminders.update(this, item);
        } catch (RuntimeException error) {
            message("Saved. Unable to update the reminder.");
            finish();
            return;
        }
        if (!item.done && item.reminder > System.currentTimeMillis() && !Reminders.enabled(this)) {
            if (Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFY_PERMISSION);
                return;
            }
            message("Reminder saved. Enable notifications to receive it.");
        } else {
            message(item.kind == TaskStore.TASK ? "Task saved" : "Note saved");
        }
        finish();
    }

    private void confirmDelete() {
        String category = item.kind == TaskStore.TASK ? "task" : "note";
        new AlertDialog.Builder(this).setTitle("Delete " + category + "?")
                .setMessage("This will also delete its attachments.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Delete", (dialog, which) -> {
                    TaskStore.Item current = store.find(item.id);
                    if (current != null) {
                        try {
                            store.delete(current);
                            Reminders.cancel(this, item.id);
                        } catch (RuntimeException error) {
                            message("Unable to finish deleting the " + category + ".");
                        }
                    }
                    finish();
                }).show();
    }

    private void dropDraft(String current, String original) {
        if (!current.equals(original)) store.deleteMedia(current);
    }

    private void dropReplaced(String oldFile, String current) {
        if (!oldFile.equals(current)) store.deleteMedia(oldFile);
    }

    private void message(String text) {
        Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
    }
}
