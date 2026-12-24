package com.corebiq.tasky;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.view.View;

// Glyphs are created programmatically with an icon and colors.
@SuppressLint("ViewConstructor")
final class Glyph extends View {
    private final String icon;
    private final int main;
    private final int accent;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();

    Glyph(Context context, String icon, int main, int accent) {
        super(context);
        this.icon = icon;
        this.main = main;
        this.accent = accent == 0 ? main : accent;
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float scale = Math.min(getWidth(), getHeight()) / 24f;
        canvas.save();
        canvas.translate((getWidth() - 24 * scale) / 2, (getHeight() - 24 * scale) / 2);
        canvas.scale(scale, scale);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        stroke(main, 1.8f);
        switch (icon) {
            case "task" -> {
                stroke(accent, 2.1f);
                canvas.drawRoundRect(4, 2.5f, 17.5f, 20.5f, 2.9f, 2.9f, paint);
                stroke(main, 1.9f);
                line(canvas, 7.7f, 7, 13.7f, 7);
                line(canvas, 7.7f, 10.8f, 11.5f, 10.8f);
                fill(main);
                canvas.drawCircle(17.7f, 17.8f, 5.2f, paint);
                stroke(Ui.WHITE, 1.45f);
                path(canvas, 17.7f, 15.1f, 17.7f, 17.8f, 20f, 17.8f);
            }
            case "voice" -> {
                stroke(main, 2.3f);
                canvas.drawRoundRect(9, 2.4f, 15, 14, 3, 3, paint);
                stroke(accent, 2.2f);
                canvas.drawArc(4.6f, 6.8f, 19.4f, 19.5f, 2, 176, false, paint);
                line(canvas, 12, 19.5f, 12, 22);
            }
            case "note" -> {
                stroke(main, 2.4f);
                path(canvas, 4.5f, 17, 16.9f, 4.6f, 19.4f, 7.1f, 7, 19.5f, 4.5f, 20, 4.5f, 17);
                stroke(accent, 2.1f);
                line(canvas, 4.5f, 22, 20, 22);
            }
            case "photo" -> {
                stroke(accent, 2.0f);
                canvas.drawRoundRect(2.5f, 5.5f, 21.5f, 19.5f, 3.2f, 3.2f, paint);
                stroke(main, 2.0f);
                canvas.drawCircle(12, 12.5f, 3.6f, paint);
            }
            case "calendar" -> {
                canvas.drawRoundRect(3.5f, 5.5f, 20.5f, 21, 3, 3, paint);
                line(canvas, 4, 10, 20, 10);
                line(canvas, 8, 3, 8, 7);
                line(canvas, 16, 3, 16, 7);
            }
            case "clock" -> {
                canvas.drawCircle(12, 12, 8.5f, paint);
                path(canvas, 12, 7, 12, 12, 15.5f, 13.8f);
            }
            case "home" -> {
                path(canvas, 3, 10.5f, 12, 3, 21, 10.5f, 21, 20.5f, 15, 20.5f,
                        15, 14.5f, 9, 14.5f, 9, 20.5f, 3, 20.5f, 3, 10.5f);
            }
            case "list" -> {
                line(canvas, 8, 6, 20, 6);
                line(canvas, 8, 12, 20, 12);
                line(canvas, 8, 18, 20, 18);
                fill(main);
                for (int y = 6; y <= 18; y += 6) canvas.drawCircle(4, y, 1.2f, paint);
            }
            case "check" -> path(canvas, 5, 12, 10, 17, 20, 7);
            case "search" -> {
                canvas.drawCircle(10.4f, 10.4f, 5.9f, paint);
                line(canvas, 14.6f, 14.6f, 20.3f, 20.3f);
            }
            case "globe" -> {
                canvas.drawCircle(12, 12, 9, paint);
                stroke(accent, 1.6f);
                canvas.drawOval(8, 3, 16, 21, paint);
                line(canvas, 3, 12, 21, 12);
            }
            case "external" -> {
                path(canvas, 13, 4, 20, 4, 20, 11);
                line(canvas, 20, 4, 11, 13);
                path(canvas, 9, 5, 4, 5, 4, 20, 19, 20, 19, 15);
            }
            case "plus" -> {
                stroke(main, 2.05f);
                line(canvas, 12, 5, 12, 19);
                line(canvas, 5, 12, 19, 12);
            }
            case "forward" -> path(canvas, 9, 5.5f, 15.5f, 12, 9, 18.5f);
            case "back" -> {
                path(canvas, 11, 5, 4, 12, 11, 19);
                line(canvas, 4, 12, 20, 12);
            }
            case "close" -> {
                line(canvas, 6, 6, 18, 18);
                line(canvas, 18, 6, 6, 18);
            }
            case "more" -> {
                fill(main);
                for (int x = 5; x <= 19; x += 7) canvas.drawCircle(x, 12, 1.55f, paint);
            }
            case "play" -> {
                fill(main);
                path(canvas, 8, 5, 19, 12, 8, 19, 8, 5);
            }
            case "stop" -> {
                fill(main);
                canvas.drawRoundRect(6, 6, 18, 18, 2, 2, paint);
            }
            case "trash" -> {
                line(canvas, 4.5f, 6, 19.5f, 6);
                path(canvas, 9, 5.5f, 9, 3, 15, 3, 15, 5.5f);
                path(canvas, 6.5f, 7, 7.8f, 21, 16.2f, 21, 17.5f, 7);
                line(canvas, 10, 10, 10.5f, 17.5f);
                line(canvas, 14, 10, 13.5f, 17.5f);
            }
        }
        canvas.restore();
    }

    private void line(Canvas canvas, float x, float y, float endX, float endY) {
        canvas.drawLine(x, y, endX, endY, paint);
    }

    private void path(Canvas canvas, float... coordinates) {
        path.rewind();
        path.moveTo(coordinates[0], coordinates[1]);
        for (int index = 2; index < coordinates.length; index += 2) {
            path.lineTo(coordinates[index], coordinates[index + 1]);
        }
        canvas.drawPath(path, paint);
    }

    private void stroke(int color, float width) {
        paint.setStyle(Paint.Style.STROKE);
        paint.setColor(color);
        paint.setStrokeWidth(width);
    }

    private void fill(int color) {
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(color);
    }
}
