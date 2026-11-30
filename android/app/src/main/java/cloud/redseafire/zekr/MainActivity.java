package cloud.redseafire.zekr;

import android.os.Bundle;

import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * The one native surface this lane owns (B54, ORDERS-2026-11-30 §1: immersive Android).
 *
 * Three laws, in the order the platform wants them:
 *
 *  - <b>Edge-to-edge first.</b> The window draws behind the system bars from the first frame, so
 *    the reel fills the device without waiting on a JavaScript round trip. The CSS half of the
 *    inset question is ruled to B56 (the settings screen is where padding matters); the feed runs
 *    true full-bleed and pads nothing.
 *  - <b>Sticky immersive.</b> The bars are hidden, and they return only as transient bars under an
 *    edge swipe, then hide themselves again. The operator's word "sticky" IS that behavior constant
 *    and it is said exactly once in this file -- it is not a boolean, and no second spelling is
 *    lawful, which is why the instrument counts the sayings instead of trusting the presence.
 *  - <b>Nothing here ends the activity.</b> What the back button means is a ruling this lane has
 *    not made yet; the naive answers (kill the process, close the activity, send the task away) are
 *    absent by law, and the instrument greps this file for all four of those spellings.
 *
 * The device-side truth -- bars actually gone, cutout actually honoured -- belongs to the E12
 * screenshots. What is provable at a seat is that the mechanism is the ruled one and that it
 * compiles, which is what the two new gradle legs of this card do and do not say.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Draw behind the bars. Called after super so the content view the bridge installs exists.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        hideSystemBars();

        // Back: ask the page first. On the settings screen the page answers true and returns to the
        // reels screen; otherwise the callback steps aside and the bridge's own back handling runs.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    passBackToDefault();
                    return;
                }
                getBridge().getWebView().evaluateJavascript(
                        "(function(){return !!(window.__zekrBack && window.__zekrBack());})()",
                        value -> {
                            if (!"true".equals(value)) passBackToDefault();
                        });
            }

            private void passBackToDefault() {
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // The first hide in onCreate can run before the window is attached or be undone by the
        // bridge's own inset handling; hiding again whenever the window gains focus (launch, return
        // from another app, after a transient swipe) is what keeps the bars gone.
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat controller =
                new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }
}
