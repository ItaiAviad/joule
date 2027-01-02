package app.joule.tracker;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Point;
import android.util.Base64;
import com.google.mlkit.common.MlKit;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Reads Latin text and numbers in a picture, on the phone itself. It does not know Hebrew. */
final class PhoneReader {

    private static boolean started;
    private static TextRecognizer reader;

    private PhoneReader() {}

    /** `MlKit` starts here and not with the app, where it would cost time: see the manifest */
    private static synchronized TextRecognizer reader(Context context) {
        if (!started) MlKit.initialize(context.getApplicationContext());
        started = true;
        if (reader == null) reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        return reader;
    }

    /** Loads the model, so that the first picture does not wait for it */
    static void warm(Context context) {
        TextRecognizer ready = reader(context);
        ready.process(InputImage.fromBitmap(Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888), 0));
    }

    static synchronized void close() {
        if (reader != null) reader.close();
        reader = null;
    }

    /** `done` gets the lines as JSON, or null when the picture was not read */
    static void read(Context context, String jpegBase64, Consumer<String> done) {
        try {
            TextRecognizer ready = reader(context);
            byte[] bytes = Base64.decode(jpegBase64, Base64.DEFAULT);
            Bitmap picture = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            ready.process(InputImage.fromBitmap(picture, 0))
                .addOnCompleteListener(Runnable::run, task -> {
                    String lines = null;
                    try {
                        if (task.isSuccessful()) lines = toJson(task.getResult());
                    } catch (JSONException ignored) {
                        // No answer
                    }
                    done.accept(lines);
                });
        } catch (RuntimeException e) {
            done.accept(null);
        }
    }

    /** [{ text, words: [{ text, c: confidence, p: [x, y of the four corners] }] }] */
    private static String toJson(Text text) throws JSONException {
        JSONArray lines = new JSONArray();
        for (Text.TextBlock block : text.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                JSONArray words = new JSONArray();
                for (Text.Element word : line.getElements()) {
                    Point[] corners = word.getCornerPoints();
                    if (corners == null) continue;
                    JSONArray points = new JSONArray();
                    for (Point corner : corners) points.put(corner.x).put(corner.y);
                    words.put(new JSONObject().put("text", word.getText()).put("c", word.getConfidence()).put("p", points));
                }
                lines.put(new JSONObject().put("text", line.getText()).put("words", words));
            }
        }
        return lines.toString();
    }
}
