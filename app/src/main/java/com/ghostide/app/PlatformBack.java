package com.ghostide.app;

import android.app.Activity;
import android.os.Build;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

/**
 * v3.35.0: predictive back, framework-only (no AndroidX).
 *
 * Android 13 (API 33) added the framework's own
 * OnBackInvokedDispatcher on Activity; with the manifest's
 * android:enableOnBackInvokedCallback="true" opt-in, a
 * registered callback receives the back gesture (with the
 * system's predictive animation) instead of the deprecated
 * Activity.onBackPressed(). The callback runs the SAME
 * decision as the legacy path (MainActivity.handleBackPressed:
 * in-app steps first, exit only at the root) and finishes
 * the activity when that decision says "nothing to go
 * back to" - which is what the platform default would do.
 *
 * This class is deliberately separate: it references
 * android.window classes that only exist on API 33+, so
 * it is loaded only behind MainActivity's SDK_INT >= 33
 * gate. Older devices keep the onBackPressed() path.
 */
final class PlatformBack {

    private PlatformBack() {}

    static void register(final Activity activity,
            final Runnable onBack) {
        if (Build.VERSION.SDK_INT < 33) return;
        OnBackInvokedDispatcher dispatcher =
            activity.getOnBackInvokedDispatcher();
        if (dispatcher == null) return;
        dispatcher.registerOnBackInvokedCallback(
            OnBackInvokedDispatcher.PRIORITY_DEFAULT,
            new OnBackInvokedCallback() {
                @Override
                public void onBackInvoked() {
                    onBack.run();
                }
            });
    }
}
