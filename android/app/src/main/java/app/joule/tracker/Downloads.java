package app.joule.tracker;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import androidx.annotation.RequiresApi;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;

/**
 * Files in the Downloads folder: they stay when the app is removed. Older phones need a permission
 * for it, so there the files go to the app's own folder.
 */
final class Downloads {
    private static final int BACKUPS = 7;
    private static final String FOLDER = "Joule";
    private static final String BACKUP_NAME = "joule-\\d{4}-\\d{2}-\\d{2}( \\(\\d+\\))?\\.json";

    private Downloads() {}

    static Uri save(Context context, String name, String mime, String text) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return insert(context, null, name, mime, text);
        File file = new File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name);
        write(new FileOutputStream(file), text);
        return FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
    }

    /** One file for each day, in a folder of its own. Only the newest ones stay. */
    static void saveBackup(Context context, String day, String text) throws IOException {
        String name = "joule-" + day + ".json";
        if (!name.matches(BACKUP_NAME)) throw new IOException("Not a day: " + day);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            backUpToStore(context, name, text);
            return;
        }
        File folder = new File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), FOLDER);
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("No folder");
        write(new FileOutputStream(new File(folder, name)), text);
        File[] files = folder.listFiles((dir, file) -> file.matches(BACKUP_NAME));
        if (files == null) return;
        Arrays.sort(files, Collections.reverseOrder());
        for (int i = BACKUPS; i < files.length; i++) files[i].delete();
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private static void backUpToStore(Context context, String name, String text) throws IOException {
        ContentResolver store = context.getContentResolver();
        insert(context, FOLDER, name, "application/json", text);
        int kept = 0;
        String newest = "";
        // The store lists only files that this app wrote
        try (Cursor files = store.query(
            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
            new String[] { MediaStore.Downloads._ID, MediaStore.Downloads.DISPLAY_NAME },
            MediaStore.Downloads.RELATIVE_PATH + "=?",
            new String[] { Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER + "/" },
            MediaStore.Downloads._ID + " DESC"
        )) {
            while (files != null && files.moveToNext()) {
                String file = files.getString(1);
                if (file == null || !file.matches(BACKUP_NAME)) continue;
                String day = file.substring(0, name.length() - 5);
                // A second file of the same day replaces the first
                if (!day.equals(newest) && ++kept <= BACKUPS) {
                    newest = day;
                    continue;
                }
                store.delete(ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, files.getLong(0)), null, null);
            }
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private static Uri insert(Context context, String folder, String name, String mime, String text) throws IOException {
        ContentResolver store = context.getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, mime);
        if (folder != null) values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + folder);
        // Hidden until it is complete
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri uri = store.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("No file");
        try {
            write(store.openOutputStream(uri), text);
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            store.update(uri, values, null, null);
            return uri;
        } catch (IOException | RuntimeException e) {
            store.delete(uri, null, null);
            throw e;
        }
    }

    private static void write(OutputStream stream, String text) throws IOException {
        try (OutputStream out = stream) {
            if (out == null) throw new IOException("No file");
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }
    }
}
