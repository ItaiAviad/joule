package app.joule.tracker;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Passes a launcher shortcut on to the app. Android clears the task of the activity that a shortcut
 * names, which would close the page that is already loaded: here it clears only this empty one.
 */
public class ShortcutActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (!MainActivity.openInLoadedPage(getIntent())) {
            startActivity(new Intent(this, MainActivity.class)
                .setAction(Intent.ACTION_VIEW)
                .setData(getIntent().getData())
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION));
        }
        finish();
        overridePendingTransition(0, 0);
    }
}
