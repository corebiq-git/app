package com.corebiq.tasky;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

final class TaskStore extends SQLiteOpenHelper {
    static final int TASK = 0;
    static final int NOTE = 1;
    static final String[] PRIORITIES = {"Normal", "High", "Urgent"};
    private final Context context;

    static final class Item {
        long id;
        String title = "";
        String body = "";
        int kind;
        int priority;
        String date = "";
        long reminder;
        boolean done;
        String photo = "";
        String voice = "";
    }

    TaskStore(Context context) {
        super(context, "tasky.db", null, 1);
        this.context = context.getApplicationContext();
    }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE items (" +
            "id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT NOT NULL, " +
            "kind INTEGER NOT NULL, priority INTEGER NOT NULL, day TEXT NOT NULL, " +
            "reminder INTEGER NOT NULL, done INTEGER NOT NULL, photo TEXT NOT NULL, voice TEXT NOT NULL)");
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        throw new IllegalStateException("No migration from database version " + oldVersion);
    }

    Item find(long id) {
        try (Cursor cursor = getReadableDatabase().query("items", null, "id=?",
                new String[]{Long.toString(id)}, null, null, null)) {
            return cursor.moveToFirst() ? fromCursor(cursor) : null;
        }
    }

    List<Item> list() {
        List<Item> items = new ArrayList<>();
        try (Cursor cursor = getReadableDatabase().query("items", null, null, null,
                null, null, "done ASC, priority DESC, day DESC, id DESC")) {
            while (cursor.moveToNext()) items.add(fromCursor(cursor));
        }
        return items;
    }

    void save(Item item) {
        ContentValues values = new ContentValues();
        values.put("title", item.title);
        values.put("body", item.body);
        values.put("kind", item.kind);
        values.put("priority", item.priority);
        values.put("day", item.date);
        values.put("reminder", item.reminder);
        values.put("done", item.done ? 1 : 0);
        values.put("photo", item.photo);
        values.put("voice", item.voice);
        if (item.id == 0) {
            item.id = getWritableDatabase().insertOrThrow("items", null, values);
        } else if (getWritableDatabase().update("items", values, "id=?",
                new String[]{Long.toString(item.id)}) != 1) {
            throw new IllegalStateException("Item was deleted");
        }
    }

    void delete(Item item) {
        getWritableDatabase().delete("items", "id=?", new String[]{Long.toString(item.id)});
        deleteMedia(item.photo);
        deleteMedia(item.voice);
    }

    File media(String name) {
        if (name.isEmpty() || !name.matches("[a-f0-9-]{36}\\.(jpg|m4a)")) {
            throw new IllegalArgumentException("Invalid attachment");
        }
        File folder = new File(context.getFilesDir(), "attachments");
        if (!folder.isDirectory() && !folder.mkdirs() && !folder.isDirectory()) {
            throw new IllegalStateException("Unable to create attachments directory");
        }
        return new File(folder, name);
    }

    void deleteMedia(String name) {
        if (!name.isEmpty()) media(name).delete();
    }

    private static Item fromCursor(Cursor cursor) {
        Item item = new Item();
        item.id = cursor.getLong(cursor.getColumnIndexOrThrow("id"));
        item.title = cursor.getString(cursor.getColumnIndexOrThrow("title"));
        item.body = cursor.getString(cursor.getColumnIndexOrThrow("body"));
        item.kind = cursor.getInt(cursor.getColumnIndexOrThrow("kind"));
        item.priority = cursor.getInt(cursor.getColumnIndexOrThrow("priority"));
        item.date = cursor.getString(cursor.getColumnIndexOrThrow("day"));
        item.reminder = cursor.getLong(cursor.getColumnIndexOrThrow("reminder"));
        item.done = cursor.getInt(cursor.getColumnIndexOrThrow("done")) != 0;
        item.photo = cursor.getString(cursor.getColumnIndexOrThrow("photo"));
        item.voice = cursor.getString(cursor.getColumnIndexOrThrow("voice"));
        return item;
    }
}
