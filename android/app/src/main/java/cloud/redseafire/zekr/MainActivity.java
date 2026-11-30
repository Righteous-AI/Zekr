package cloud.redseafire.zekr;

import android.os.Bundle;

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

        // The controller is built from THIS window's decor view; the order below is the androidx
        // recommendation: declare the behavior, then hide, so the first hide is already sticky.
        WindowInsetsControllerCompat controller =
                new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }
}
