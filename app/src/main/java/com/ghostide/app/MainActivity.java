package com.ghostide.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.widget.EditText;
import android.widget.Toast;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.BatteryManager;
import android.os.Build;
import android.provider.Settings;
import android.os.Bundle;
import android.os.Handler;
import android.os.StatFs;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;


import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * GhostIDE - standalone offline AI code editor for Android.
 *
 * Everything runs on the phone: the llama.cpp engine (JNI bridge
 * reused from the MrGhosty on-device build), the Qwen2.5-Coder-1.5B
 * model (one-time download into app-private storage), the IDE web
 * app served by an in-app HTTP server, and the user's files in an
 * app-private workspace. No PC, no account, no cloud.
 */
public class MainActivity extends Activity {

    // Model variants live in Models.java (Phase 3.1 model matrix).
    static final int N_CTX = 4096;

    private static final int MENU_RELOAD = 1;
    private static final int MENU_HELP = 2;
    private static final int MENU_MODEL = 3;
    private static final int MENU_IMPORT = 4;
    private static final int MENU_EXPORT = 5;
    private static final int MENU_SYNC_PULL = 6;
    private static final int MENU_SYNC_PUSH = 7;
    private static final int MENU_SHARE = 8;
    private static final int REQ_IMPORT = 101;
    private static final int REQ_EXPORT = 102;
    private static final int REQ_SPEECH = 103;
    private static final int REQ_MIC_PERM = 104;
    /* v3.48.0: the WebView file chooser (image attach
       in chat, and the page's other file inputs - task
       import, theme file, settings import - which
       silently did nothing without it). The system
       picker grants per-URI read access; the app
       needs and asks for NO storage permission. */
    private static final int REQ_FILE_CHOOSER = 105;
    private android.webkit.ValueCallback<android.net.Uri[]>
        fileChooserCallback;
    private String voiceTarget = "chat";
    /* Mobile Cycle 2 (M7): the composer dictation
       session (in-process SpeechRecognizer). The legacy
       G13 path above it uses the speech activity and
       needs none of this. voicePermForComposer tells
       onRequestPermissionsResult which flow is waiting
       on the RECORD_AUDIO answer. */
    private android.speech.SpeechRecognizer composerRec;
    private boolean composerListening = false;
    private boolean voicePermForComposer = false;
    private File pendingExport;

    private static final int BG = Color.rgb(23, 24, 28);
    private static final int FG = Color.rgb(230, 230, 230);
    private static final int DIM = Color.rgb(154, 159, 176);
    private static final int GREEN = Color.rgb(44, 110, 73);

    private final AiClient brain = new AiClient();
    private IdeServer server;
    private WebView webView;
    private boolean inHelp = false;
    /* Mobile Cycle 3 (M2): supervision state. The
       activity tracks its own foreground state so the
       approval notification is only posted when the
       user is actually away, and a tap on that
       notification leaves a flag the page picks up
       through the bridge (takeApprovalOpen). Static,
       because a notification tap can land on a fresh
       instance while the flag's consumer is the page
       in whichever instance hosts the WebView. */
    private volatile boolean appForeground = false;
    private static volatile boolean approvalOpenRequested =
        false;
    /* v3.37.0: home-screen shortcut target, same
       one-shot pattern as the approval flag: a shortcut
       or widget tap can cold-start the app (or land on
       a fresh instance), so the target waits here until
       the page polls takeShortcutTarget() after boot.
       Values: "ws:<workspace path>" or "newfile";
       empty when nothing is pending. */
    private static volatile String pendingShortcutTarget =
        "";
    /* v3.38.0: background completion alerts. Same
       one-shot pattern again: a completion
       notification's tap (or a model-download
       notification's tap, via DownloadService) leaves
       the finished thing's kind here - "agent",
       "plan", "tests" or "models" - and the page
       polls takeCompletionOpen() to land the user on
       it. Each completion posts under its own id from
       Supervision.DONE_ID_BASE up, grouped, so a
       burst of finishes bundles instead of replacing
       one another. */
    private static volatile String pendingCompletionOpen =
        "";
    private static final AtomicInteger completionIds =
        new AtomicInteger(Supervision.DONE_ID_BASE);
    /* v3.60.0: visual snapshot captures in flight and
       finished. The page starts a capture through the
       bridge (a ticket comes back at once) and polls
       takeSnapshotResult(ticket) - the same pull pattern
       as takeCompletionOpen, so no result string is ever
       pushed through evaluateJavascript. The capture
       WebView itself lives only for one capture and is
       destroyed with its result. */
    private final java.util.Map<Integer, String>
        snapResults = new java.util.HashMap<>();
    private int snapTicketSeq = 0;
    private boolean snapBusy = false;
    private WebView snapView;
    /* v3.64.0: the demo recording session. One live
       session at a time: a hidden WebView of the
       preview, drawn to a PNG frame at the session
       interval. Frames queue here as DemoSupport
       JSON; the page pulls them one at a time with
       takeDemoFrame(ticket) and the terminal done
       JSON once the queue drains. All session state
       is guarded by demoLock. */
    private final Object demoLock = new Object();
    private int demoTicketSeq = 0;
    private int demoGen = 0;
    private int demoTicket = -1;
    private boolean demoBusy = false;
    private boolean demoStopAsked = false;
    private boolean demoFinished = false;
    private String demoDoneJson = null;
    private final java.util.Queue<String> demoFrames =
        new java.util.LinkedList<>();
    private WebView demoView;
    private final Handler uiHandler = new Handler();
    private Runnable downloadPoll;

    private Models.Variant variant() { return Models.selected(this); }
    private File modelFile() { return Models.file(this, variant()); }
    private File partFile() { return Models.part(this, variant()); }
    private boolean modelReady() { return Models.ready(this, variant()); }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        /* v3.35.0 platform pass, part 1: edge-to-edge.
           Android 15 (targetSdk 35+) enforces it; opting
           in explicitly on API 30+ makes every modern
           device behave the same. Content now draws
           behind the system bars, and each surface takes
           responsibility for the insets: the native
           screens get system-bar padding through the
           setContentView override below, and the WebView
           page handles its own through CSS safe-area
           insets (style.css body top; the chat bar
           already carried the bottom one). The IME insets
           are deliberately NOT consumed or padded here:
           the v3.30 keyboard behaviour rides on
           visualViewport and must not double-shrink. */
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        }
        /* v3.35.0 platform pass, part 2: predictive back.
           On API 33+ the framework dispatcher (with the
           manifest opt-in) drives back so the gesture
           animates; the decision itself is the shared
           handleBackPressed() below. Older devices keep
           onBackPressed(). */
        if (Build.VERSION.SDK_INT >= 33) {
            PlatformBack.register(this, new Runnable() {
                @Override public void run() {
                    if (!handleBackPressed()) finish();
                }
            });
        }
        noteApprovalIntent(getIntent());
        noteShortcutIntent(getIntent());
        noteCompletionIntent(getIntent());
        handleShareIntent(getIntent());
        /* v3.37.0: the widget names the model from
           Models' own records; refresh it at boot so a
           model downloaded or deleted last session is
           what the home screen shows now. */
        GhostWidgetProvider.refreshAll(this);
        /* v3.55.0: scheduled backups - account for a
           slot missed while the app was away (a
           reboot clears the alarm; there is no
           BOOT_COMPLETED permission in this build)
           and re-arm the next one. */
        BackupAlarm.onAppOpen(this);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        /* v3.41.0: a Java crash last session left its
           report in files/last_crash.txt (written by
           GhostApp's uncaught-exception handler). Claim
           it BEFORE anything else starts: CrashLog
           .consume() reads the report and deletes the
           file as it loads, so if this screen - or the
           boot behind it - crashes again, the next
           launch shows that NEW crash, never this same
           report twice (the anti-loop rule, documented
           in CrashLog). The IDE is one tap away on the
           screen's Dismiss button. */
        String crashReport = CrashLog.consume(getFilesDir());
        if (crashReport != null) {
            showCrashScreen(crashReport);
            return;
        }
        startAfterCrashCheck();
    }

    /* The normal startup tail, shared by onCreate when
       no crash is waiting and by the crash screen's
       Dismiss button. */
    private void startAfterCrashCheck() {
        seedWorkspace();
        brain.init(this);
        if (!brain.aiLocalProcess()
                && !AiClient.LIBS_LOADED) {
            showMessage("On-device engine failed to load",
                "The bundled llama.cpp libraries could not be loaded on "
                + "this device (arm64-v8a required).\n\n"
                + AiClient.LIBS_ERROR);
            return;
        }
        recoverStuckModelSelection();
        if (!modelReady()) {
            showDownload();
        } else {
            loadModelAndStart();
        }
    }

    /**
     * Self-healing for a bad model selection: loadModelAndStart
     * leaves a "loadMarker" pref naming the variant being loaded,
     * cleared when the load finishes. If the app starts and the
     * marker is still set, the last load never finished (the phone
     * could not hold that model: hang, kill, or crash), so fall
     * back to the 1.5B. The same fallback applies when the selected
     * model was never fully downloaded but the 1.5B is ready.
     */
    private void recoverStuckModelSelection() {
        String stuck = getSharedPreferences("ghostide", MODE_PRIVATE)
            .getString("loadMarker", "");
        boolean changed = false;
        if (!stuck.isEmpty()) {
            getSharedPreferences("ghostide", MODE_PRIVATE)
                .edit().remove("loadMarker").apply();
            if (!"1.5b".equals(stuck)) changed = true;
        }
        Models.Variant sel = variant();
        if (!Models.ready(this, sel) && !"1.5b".equals(sel.id)
                && Models.ready(this, Models.V15)) {
            changed = true;
        }
        if (changed && Models.ready(this, Models.V15)) {
            Models.select(this, "1.5b");
            Toast.makeText(this,
                "Switched back to the 1.5B model (the safe one): the "
                + "other model did not load cleanly on this phone.",
                Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        brain.onTrimMemory(level);
    }

    @Override
    protected void onDestroy() {
        if (composerRec != null) {
            try { composerRec.destroy(); } catch (Exception ignored) {}
            composerRec = null;
            composerListening = false;
        }
        brain.shutdown();
        super.onDestroy();
    }

    /* v3.35.0: every native screen installed through
       setContentView gets system-bar inset padding on
       top of its own padding, so under edge-to-edge the
       download / model / message screens never slide
       under the status or navigation bars. The WebView
       is the one exception: it is skipped on purpose -
       the page applies CSS safe-area insets itself, and
       padding the WebView too would double-apply them
       (and IME insets are never touched here, so the
       v3.30 visualViewport keyboard behaviour is
       unchanged). The insets are returned unconsumed so
       dispatch continues to children as before. On
       pre-edge-to-edge windows the system insets report
       the laid-out values and the listener simply keeps
       the screens clear the same way. */
    @Override
    public void setContentView(View view) {
        super.setContentView(view);
        if (view != null && view != webView) {
            applySystemBarPadding(view);
        }
    }

    private void applySystemBarPadding(final View view) {
        final int baseL = view.getPaddingLeft();
        final int baseT = view.getPaddingTop();
        final int baseR = view.getPaddingRight();
        final int baseB = view.getPaddingBottom();
        view.setOnApplyWindowInsetsListener(
            new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(
                        View v, WindowInsets insets) {
                    v.setPadding(
                        baseL + insets.getSystemWindowInsetLeft(),
                        baseT + insets.getSystemWindowInsetTop(),
                        baseR + insets.getSystemWindowInsetRight(),
                        baseB + insets.getSystemWindowInsetBottom());
                    return insets;
                }
            });
        view.requestApplyInsets();
    }

    // ---------------- screens ----------------

    private LinearLayout screen() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        root.setPadding(48, 64, 48, 48);
        root.setLayoutParams(new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT));
        return root;
    }

    private TextView text(String s, int sp, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        return t;
    }

    private Button button(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextColor(Color.WHITE);
        b.setBackgroundColor(GREEN);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = 32;
        b.setLayoutParams(lp);
        return b;
    }

    private void showMessage(String title, String body) {
        LinearLayout root = screen();
        root.addView(text("👻 GhostIDE", 24, FG));
        root.addView(text(title, 18, FG));
        TextView b = text(body, 14, DIM);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = 24;
        b.setLayoutParams(lp);
        root.addView(b);
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(BG);
        sv.addView(root);
        setContentView(sv);
    }

    /* v3.41.0: the crash screen. Shown before the IDE
       when GhostApp's handler left a report from the
       last session; the report was already claimed by
       CrashLog.consume() in onCreate (the file is
       cleared on display - the anti-loop rule), so this
       screen works on the in-memory copy. The copy is
       explicit about privacy: the report stays on the
       phone unless the user shares or copies it
       somewhere themselves. Nothing is sent anywhere
       automatically. */
    private void showCrashScreen(final String report) {
        LinearLayout root = screen();
        root.addView(text("👻 GhostIDE", 24, FG));
        root.addView(text("GhostIDE crashed last time", 18, FG));
        TextView intro = text(
            "Something went wrong in the app itself last "
            + "session. The report below says what happened. "
            + "It is stored only on this phone - nothing is "
            + "sent anywhere unless you tap Share or Copy "
            + "and choose where it goes yourself. Sharing "
            + "it with the developer is the fastest way to "
            + "get the crash fixed.", 14, DIM);
        LinearLayout.LayoutParams ilp =
            new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        ilp.topMargin = 24;
        intro.setLayoutParams(ilp);
        root.addView(intro);
        TextView body = text(report, 12, DIM);
        LinearLayout.LayoutParams blp =
            new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        blp.topMargin = 24;
        body.setLayoutParams(blp);
        root.addView(body);
        Button share = button("Share report");
        share.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT,
                    "GhostIDE crash report");
                send.putExtra(Intent.EXTRA_TEXT, report);
                startActivity(Intent.createChooser(send,
                    "Share crash report"));
            }
        });
        root.addView(share);
        Button copy = button("Copy report");
        copy.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                ClipboardManager cm = (ClipboardManager)
                    getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText(
                        "GhostIDE crash report", report));
                    Toast.makeText(MainActivity.this,
                        "Crash report copied.",
                        Toast.LENGTH_SHORT).show();
                }
            }
        });
        root.addView(copy);
        Button dismiss = button("Dismiss - continue to GhostIDE");
        dismiss.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                startAfterCrashCheck();
            }
        });
        root.addView(dismiss);
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(BG);
        sv.addView(root);
        setContentView(sv);
    }

    /* Mobile Cycle 2 (M6): the phone guard device reads.
       Thermal comes from the same PowerManager call the
       GhostNative bridge exposes to the bundle; battery
       comes from the sticky battery intent, which needs
       no permission; free storage from StatFs over the
       app's own files dir. A read that fails answers -1
       and the guard claims nothing from it. */
    private int thermalNow() {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                android.os.PowerManager pm =
                    (android.os.PowerManager)
                        getSystemService(POWER_SERVICE);
                if (pm != null)
                    return pm.getCurrentThermalStatus();
            }
        } catch (Exception ignored) {}
        return -1;
    }

    private int batteryPct() {
        try {
            Intent i = registerReceiver(null, new IntentFilter(
                Intent.ACTION_BATTERY_CHANGED));
            if (i == null) return -1;
            int level = i.getIntExtra(
                BatteryManager.EXTRA_LEVEL, -1);
            int scale = i.getIntExtra(
                BatteryManager.EXTRA_SCALE, -1);
            if (level < 0 || scale <= 0) return -1;
            return Math.round(level * 100f / scale);
        } catch (Exception ignored) {}
        return -1;
    }

    private boolean batteryCharging() {
        try {
            Intent i = registerReceiver(null, new IntentFilter(
                Intent.ACTION_BATTERY_CHANGED));
            if (i == null) return false;
            int st = i.getIntExtra(
                BatteryManager.EXTRA_STATUS, -1);
            return st == BatteryManager.BATTERY_STATUS_CHARGING
                || st == BatteryManager.BATTERY_STATUS_FULL;
        } catch (Exception ignored) {}
        return false;
    }

    private long freeStorageBytes() {
        try {
            return new StatFs(getFilesDir().getAbsolutePath())
                .getAvailableBytes();
        } catch (Exception ignored) {}
        return -1;
    }

    private static String gbText(long bytes) {
        if (bytes < 0) return null;
        return String.format(Locale.US, "%.1f",
            bytes / (double) (1024L * 1024L * 1024L));
    }

    /* One readout line for the store screens: this
       phone's real RAM and free storage, each labelled
       honestly when it cannot be read. */
    private String deviceReadout() {
        String ram = gbText(Models.totalRamBytes(this));
        String free = gbText(freeStorageBytes());
        return "This phone: "
            + (ram != null ? "about " + ram + " GB of RAM"
                : "RAM could not be read")
            + (free != null
                ? " · about " + free + " GB of free storage"
                : " · free storage could not be read")
            + ".";
    }

    /* The M6 warning gate: when the device state draws
       a warning, show it with a proceed-anyway choice;
       otherwise run the action at once. Never blocks. */
    private void confirmDeviceWarning(String title,
            String proceedLabel, final Runnable proceed) {
        String warn = PhoneGuard.stateWarning(thermalNow(),
            batteryPct(), batteryCharging());
        if (warn == null) { proceed.run(); return; }
        new AlertDialog.Builder(this)
            .setTitle(title)
            .setMessage(warn + " A big download or a large "
                + "model makes more heat and drains the "
                + "battery faster. You can go ahead anyway, "
                + "or wait until the phone has cooled down "
                + "or is plugged in.")
            .setPositiveButton(proceedLabel,
                new DialogInterface.OnClickListener() {
                    @Override public void onClick(
                            DialogInterface d, int which) {
                        proceed.run();
                    }
                })
            .setNegativeButton("Not now", null)
            .show();
    }

    private void showDownload() {
        stopDownloadPoll();
        deleteIfWrongSize();
        final Models.Variant v = variant();
        LinearLayout root = screen();
        root.addView(text("👻 GhostIDE", 24, FG));
        root.addView(text("One-time model download", 18, FG));
        TextView body = text(
            "GhostIDE runs a real AI model on your phone: "
            + v.label + " (code + chat + autocomplete).\n\n"
            + "It downloads once - " + v.mb() + " MB - into this "
            + "app's private storage, then works fully offline "
            + "forever. The download runs in the background: you "
            + "can leave the app, lock the phone, or use other "
            + "apps and it keeps going, with progress in the "
            + "notification bar. It resumes automatically if "
            + "interrupted, and the file is checksum-verified "
            + "before it is used.",
            14, DIM);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT);
        blp.topMargin = 24;
        body.setLayoutParams(blp);
        root.addView(body);
        /* Mobile Cycle 2 (M6): the real device readout,
           and the plain caution when the selected model
           is the desktop-class 7B. */
        root.addView(text(deviceReadout(), 13, DIM));
        if (PhoneGuard.isLargeModel(v))
            root.addView(text(Models.PHONE_LARGE_CAUTION,
                13, DIM));

        final ProgressBar bar = new ProgressBar(this, null,
            android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT);
        plp.topMargin = 40;
        bar.setLayoutParams(plp);
        root.addView(bar);
        final TextView status = text("Ready when you are.", 13, DIM);
        root.addView(status);

        final Button start = button(
            "Download model (" + v.mb() + " MB)");
        final Button cancel = button("Cancel download");
        cancel.setBackgroundColor(Color.rgb(70, 72, 82));
        root.addView(start);
        root.addView(cancel);
        setContentView(root);

        start.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View vw) {
                /* Mobile Cycle 2 (M6): a hot or nearly
                   empty phone hears about it before the
                   download starts, and decides itself. */
                confirmDeviceWarning("Before you download",
                    "Download anyway", new Runnable() {
                        @Override public void run() {
                            askNotificationPermission();
                            DownloadService.start(
                                MainActivity.this, v);
                        }
                    });
            }
        });
        cancel.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent i = new Intent(MainActivity.this,
                    DownloadService.class);
                i.setAction(DownloadService.ACTION_CANCEL);
                startService(i);
            }
        });

        downloadPoll = new Runnable() {
            @Override public void run() {
                DownloadService.State s = DownloadService.state;
                long done = DownloadService.bytesDone;
                long total = DownloadService.totalBytes > 0
                    ? DownloadService.totalBytes : v.bytes;
                if (s == DownloadService.State.RUNNING) {
                    start.setEnabled(false);
                    start.setText("Downloading in background...");
                    cancel.setVisibility(View.VISIBLE);
                    if (done > 0) {
                        bar.setProgress((int) (done * 1000 / total));
                        status.setText((done / 1048576) + " MB of "
                            + (total / 1048576)
                            + " MB - safe to leave the app");
                    } else {
                        status.setText("Connecting...");
                    }
                } else if (s == DownloadService.State.DONE) {
                    stopDownloadPoll();
                    loadModelAndStart();
                    return;
                } else if (s == DownloadService.State.ERROR) {
                    start.setEnabled(true);
                    start.setText("Resume download");
                    cancel.setVisibility(View.GONE);
                    status.setText(DownloadService.errorText);
                } else {
                    start.setEnabled(true);
                    start.setText("Download model (" + v.mb() + " MB)");
                    cancel.setVisibility(View.GONE);
                    File part = partFile();
                    if (part.exists() && part.length() > 0) {
                        bar.setProgress((int) (
                            part.length() * 1000 / v.bytes));
                        status.setText("Partial download saved: "
                            + (part.length() / 1048576)
                            + " MB - resume whenever you like.");
                    }
                }
                uiHandler.postDelayed(this, 500);
            }
        };
        uiHandler.post(downloadPoll);
    }

    private void stopDownloadPoll() {
        if (downloadPoll != null) {
            uiHandler.removeCallbacks(downloadPoll);
            downloadPoll = null;
        }
    }

    private void askNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(
                    "android.permission.POST_NOTIFICATIONS")
                    != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(
                new String[] {"android.permission.POST_NOTIFICATIONS"},
                7);
        }
    }

    private void deleteIfWrongSize() {
        File f = modelFile();
        if (f.exists() && f.length() != variant().bytes) f.delete();
    }

    private void loadModelAndStart() {
        getSharedPreferences("ghostide", MODE_PRIVATE)
            .edit().putString("loadMarker", variant().id).apply();
        LinearLayout root = screen();
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.addView(text("👻 GhostIDE", 24, FG));
        ProgressBar spin = new ProgressBar(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = 48;
        spin.setLayoutParams(lp);
        root.addView(spin);
        root.addView(text("Loading the model on-device…", 14, DIM));
        setContentView(root);

        new Thread(new Runnable() {
            @Override public void run() {
                final boolean ok = brain.load(
                    modelFile().getAbsolutePath(), N_CTX);
                ui(new Runnable() {
                    @Override public void run() {
                        getSharedPreferences("ghostide", MODE_PRIVATE)
                            .edit().remove("loadMarker").apply();
                        if (ok) {
                            startIde();
                        } else {
                            showMessage("Model failed to load",
                                brain.loadError()
                                + "\n\nThe model file may be corrupt. "
                                + "Use the menu (⋮) -> Model -> delete "
                                + "and download it again.");
                        }
                    }
                });
            }
        }, "ghostide-load").start();
    }

    /* Pair mode (Roadmap G16): the phone joins a desktop
       GhostIDE server on the LAN and works in its workspace;
       presence + conflict protection live in the web UI. */
    private void showPairDialog() {
        final android.widget.EditText input =
            new android.widget.EditText(this);
        input.setHint("192.168.1.20:8765");
        input.setInputType(
            android.text.InputType.TYPE_CLASS_TEXT
            | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        new AlertDialog.Builder(this)
            .setTitle("Pair with a desktop")
            .setMessage("Start GhostIDE on the desktop in LAN "
                + "mode (start-lan), then enter its address. "
                + "The IDE opens from the desktop, and Pair "
                + "mode in Tools links the two.")
            .setView(input)
            .setPositiveButton("Pair",
                new android.content.DialogInterface
                        .OnClickListener() {
                    @Override
                    public void onClick(
                            android.content.DialogInterface d,
                            int which) {
                        String host = input.getText().toString()
                            .trim()
                            .replaceFirst("^https?://", "")
                            .replaceAll("/+$", "");
                        if (host.isEmpty()) return;
                        getSharedPreferences("ghostide",
                            MODE_PRIVATE).edit()
                            .putString("pairHost", host).apply();
                        startPairedIde(host);
                    }
                })
            .setNegativeButton("Cancel", null)
            .show();
    }

    private void startPairedIde(String host) {
        ensureWebView();
        inHelp = false;
        setContentView(webView);
        webView.loadUrl("http://" + host + "/");
    }

    private void startIde() {
        try {
            if (server == null)
                server = new IdeServer(this, brain, modelDisplayName());
            server.start();
        } catch (final Exception e) {
            showMessage("IDE server failed to start",
                String.valueOf(e.getMessage()));
            return;
        }
        ensureWebView();
        inHelp = false;
        setContentView(webView);
        webView.loadUrl("http://127.0.0.1:" + IdeServer.PORT + "/");
    }

    private void ensureWebView() {
        if (webView != null) return;
        webView = new WebView(this);
        webView.setBackgroundColor(BG);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        /* Fit the page to the phone screen exactly: the wide
           viewport follows the device-width meta tag, and
           overview mode fits that layout to the screen
           instead of leaving the app in a partial-width
           column with dead space beside it. */
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        webView.addJavascriptInterface(new VoiceBridge(),
            "GhostVoice");
        webView.addJavascriptInterface(new NativeBridge(),
            "GhostNative");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, int errorCode,
                    String description, String failingUrl) {
                if (failingUrl != null
                        && failingUrl.contains("127.0.0.1")) {
                    showMessage("IDE server unreachable",
                        description + "\n\nReopen GhostIDE to restart "
                        + "the local server.");
                }
            }
        });
        /* Without a WebChromeClient, Android silently swallows the
           page's alert()/confirm()/prompt() calls (confirm returns
           false, prompt returns null). The IDE uses them for New
           file/folder, rename, delete, go-to-line, duplicate and
           more, so every one of those buttons looked dead on the
           phone. Bridge them to real dialogs. */
        webView.setWebChromeClient(new WebChromeClient() {
            /* v3.48.0: without onShowFileChooser the
               page's <input type="file"> elements are
               dead on the phone. The chooser is the
               system document picker: the user picks,
               Android grants this app read access to
               exactly those URIs, and no storage
               permission is involved. The MIME type
               comes from the input's accept list (the
               first real MIME type in it; extension
               entries like ".json" are skipped over). */
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    android.webkit.ValueCallback<android.net.Uri[]>
                        callback,
                    FileChooserParams params) {
                if (fileChooserCallback != null) {
                    fileChooserCallback.onReceiveValue(null);
                }
                fileChooserCallback = callback;
                String type = "*/*";
                try {
                    String[] accepts = params.getAcceptTypes();
                    if (accepts != null) {
                        for (String a : accepts) {
                            if (a != null && a.contains("/")) {
                                type = a.trim();
                                break;
                            }
                        }
                    }
                } catch (Exception ignored) {}
                Intent pick = new Intent(
                    Intent.ACTION_OPEN_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType(type);
                try {
                    if (params.getMode()
                            == FileChooserParams
                                .MODE_OPEN_MULTIPLE)
                        pick.putExtra(
                            Intent.EXTRA_ALLOW_MULTIPLE, true);
                } catch (Exception ignored) {}
                try {
                    startActivityForResult(pick,
                        REQ_FILE_CHOOSER);
                } catch (Exception e) {
                    fileChooserCallback = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }

            @Override
            public boolean onJsAlert(WebView view, String url,
                    String message, final JsResult result) {
                try {
                    new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("OK",
                            new DialogInterface.OnClickListener() {
                                @Override public void onClick(
                                        DialogInterface d, int w) {
                                    result.confirm();
                                }
                            })
                        .setOnCancelListener(
                            new DialogInterface.OnCancelListener() {
                                @Override public void onCancel(
                                        DialogInterface d) {
                                    result.confirm();
                                }
                            })
                        .show();
                } catch (Exception e) {
                    result.confirm();
                }
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url,
                    String message, final JsResult result) {
                try {
                    new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("OK",
                            new DialogInterface.OnClickListener() {
                                @Override public void onClick(
                                        DialogInterface d, int w) {
                                    result.confirm();
                                }
                            })
                        .setNegativeButton("Cancel",
                            new DialogInterface.OnClickListener() {
                                @Override public void onClick(
                                        DialogInterface d, int w) {
                                    result.cancel();
                                }
                            })
                        .setOnCancelListener(
                            new DialogInterface.OnCancelListener() {
                                @Override public void onCancel(
                                        DialogInterface d) {
                                    result.cancel();
                                }
                            })
                        .show();
                } catch (Exception e) {
                    result.cancel();
                }
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView view, String url,
                    String message, String defaultValue,
                    final JsPromptResult result) {
                try {
                    final EditText input =
                        new EditText(MainActivity.this);
                    if (defaultValue != null) {
                        input.setText(defaultValue);
                        input.setSelection(defaultValue.length());
                    }
                    new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setView(input)
                        .setPositiveButton("OK",
                            new DialogInterface.OnClickListener() {
                                @Override public void onClick(
                                        DialogInterface d, int w) {
                                    result.confirm(input.getText()
                                        .toString());
                                }
                            })
                        .setNegativeButton("Cancel",
                            new DialogInterface.OnClickListener() {
                                @Override public void onClick(
                                        DialogInterface d, int w) {
                                    result.cancel();
                                }
                            })
                        .setOnCancelListener(
                            new DialogInterface.OnCancelListener() {
                                @Override public void onCancel(
                                        DialogInterface d) {
                                    result.cancel();
                                }
                            })
                        .show();
                } catch (Exception e) {
                    result.cancel();
                }
                return true;
            }
        });
    }

    private void showHelp() {
        ensureWebView();
        inHelp = true;
        setContentView(webView);
        webView.loadUrl("file:///android_asset/help.html");
    }

    /* Switch the active model and load it (the Models
       screen's Use action, unchanged behaviour; M6 only
       routes the 7B through the warning first). */
    private void useModel(Models.Variant mv) {
        Models.select(this, mv.id);
        brain.free();
        if (server != null)
            server.setModelName(modelDisplayName());
        loadModelAndStart();
    }

    private void showModelScreen() {
        final Models.Variant active = variant();
        LinearLayout root = screen();
        root.addView(text("👻 GhostIDE", 24, FG));
        root.addView(text("Models", 18, FG));
        long storeBytes = 0;
        for (Models.Variant any : Models.ALL) {
            if (Models.ready(this, any)) storeBytes += any.bytes;
        }
        TextView intro = text(
            "Engine: llama.cpp on-device (arm64) · Context: " + N_CTX
            + " tokens\nModels live in this app's private storage "
            + "and are checksum-verified after download.\n"
            + "Downloaded models are using "
            + (storeBytes / 1048576) + " MB on this phone. "
            + "Delete any model to reclaim its space.",
            13, DIM);
        LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT);
        ilp.topMargin = 16;
        intro.setLayoutParams(ilp);
        root.addView(intro);
        /* Mobile Cycle 2 (M6): the real device readout
           the fit marks and the recommendation below
           are computed from. */
        root.addView(text(deviceReadout(), 13, DIM));
        final long ramBytes = Models.totalRamBytes(this);
        final Models.Variant recVariant =
            Models.recommended(ramBytes);

        for (final Models.Variant mv : Models.ALL) {
            boolean isActive = mv.id.equals(active.id);
            boolean ready = Models.ready(this, mv);
            TextView head = text(
                mv.label + (isActive ? "  ·  ACTIVE" : "")
                + (mv == recVariant
                    ? "  ·  RECOMMENDED" : ""), 16, FG);
            LinearLayout.LayoutParams hlp =
                new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT);
            hlp.topMargin = 36;
            head.setLayoutParams(hlp);
            root.addView(head);
            root.addView(text(
                mv.note + "\nStatus: " + (ready
                    ? "downloaded (" + mv.mb() + " MB)"
                    : "not downloaded (" + mv.mb() + " MB)"),
                13, DIM));
            /* Mobile Cycle 2 (M6): the 7B carries the
               plain caution instead of a fit mark; the
               phone-sized models carry their fit on
               this phone's real RAM. */
            if (PhoneGuard.isLargeModel(mv)) {
                root.addView(text(Models.PHONE_LARGE_CAUTION,
                    13, DIM));
            } else {
                String fit = Models.fitClass(mv.ramGB,
                    ramBytes);
                root.addView(text(
                    "unknown".equals(fit)
                        ? "Fit on this phone is unknown "
                          + "(its RAM could not be read)."
                        : "fits".equals(fit)
                          ? "Fits this phone."
                          : "tight".equals(fit)
                            ? "Tight on this phone."
                            : "Too big for this phone.",
                    13, DIM));
            }
            if (!ready) {
                Button dl = button("Download " + mv.label);
                dl.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View vw) {
                        Models.select(MainActivity.this, mv.id);
                        showDownload();
                    }
                });
                root.addView(dl);
            } else if (!isActive) {
                Button use = button("Use " + mv.label);
                use.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View vw) {
                        /* Mobile Cycle 2 (M6): loading
                           the 7B on a hot or nearly empty
                           phone warns first; the user
                           decides. Other loads are
                           uninterrupted. */
                        if (PhoneGuard.isLargeModel(mv)) {
                            confirmDeviceWarning(
                                "Before you load this model",
                                "Load anyway", new Runnable() {
                                    @Override public void run() {
                                        useModel(mv);
                                    }
                                });
                        } else {
                            useModel(mv);
                        }
                    }
                });
                root.addView(use);
                Button del = button("Delete " + mv.label);
                del.setBackgroundColor(Color.rgb(150, 60, 60));
                del.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View vw) {
                        Models.file(MainActivity.this, mv).delete();
                        Models.part(MainActivity.this, mv).delete();
                        showModelScreen();
                    }
                });
                root.addView(del);
            } else {
                Button del = button("Delete model");
                del.setBackgroundColor(Color.rgb(150, 60, 60));
                del.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View vw) {
                        brain.free();
                        modelFile().delete();
                        partFile().delete();
                        showDownload();
                    }
                });
                root.addView(del);
            }
        }

        final String pairHost = getSharedPreferences(
            "ghostide", MODE_PRIVATE)
            .getString("pairHost", "");
        if (pairHost != null && !pairHost.isEmpty()) {
            Button openPair = button(
                "Open paired IDE (" + pairHost + ")");
            openPair.setOnClickListener(
                new View.OnClickListener() {
                    @Override public void onClick(View vw) {
                        startPairedIde(pairHost);
                    }
                });
            root.addView(openPair);
            Button unpair = button("Stop pairing");
            unpair.setOnClickListener(
                new View.OnClickListener() {
                    @Override public void onClick(View vw) {
                        getSharedPreferences("ghostide",
                            MODE_PRIVATE).edit()
                            .remove("pairHost").apply();
                        showModelScreen();
                    }
                });
            root.addView(unpair);
        } else {
            Button pair = button("Pair with a desktop…");
            pair.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View vw) {
                    showPairDialog();
                }
            });
            root.addView(pair);
        }

        Button back = button("Back to IDE");
        back.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View vw) {
                if (brain.isLoaded()) startIde();
                else if (modelReady()) loadModelAndStart();
                else showDownload();
            }
        });
        root.addView(back);
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(BG);
        sv.addView(root);
        setContentView(sv);
    }

    private String modelDisplayName() {
        return "qwen2.5-coder-" + variant().id + " (on-device)";
    }

    // ---------------- menu / back ----------------

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        menu.add(0, MENU_RELOAD, 0, "Reload IDE");
        menu.add(0, MENU_IMPORT, 0, "Import file…");
        menu.add(0, MENU_EXPORT, 0, "Export file…");
        menu.add(0, MENU_SYNC_PULL, 0, "Sync: pull from PC…");
        menu.add(0, MENU_SYNC_PUSH, 0, "Sync: push to PC…");
        menu.add(0, MENU_SHARE, 0, "Share file…");
        menu.add(0, MENU_HELP, 0, "Help");
        menu.add(0, MENU_MODEL, 0, "Model");
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        switch (item.getItemId()) {
            case MENU_RELOAD:
                if (brain.isLoaded()) startIde();
                return true;
            case MENU_HELP:
                showHelp();
                return true;
            case MENU_MODEL:
                showModelScreen();
                return true;
            case MENU_IMPORT:
                Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                open.addCategory(Intent.CATEGORY_OPENABLE);
                open.setType("*/*");
                startActivityForResult(open, REQ_IMPORT);
                return true;
            case MENU_EXPORT:
                chooseExportFile();
                return true;
            case MENU_SYNC_PULL:
                askPcAddress(true);
                return true;
            case MENU_SYNC_PUSH:
                askPcAddress(false);
                return true;
            case MENU_SHARE:
                chooseShareFile();
                return true;
            default:
                return super.onOptionsItemSelected(item);
        }
    }

    /* -------- import / export (Phase 1.4, system pickers) -------- */

    private void chooseExportFile() {
        if (server == null) {
            Toast.makeText(this, "IDE not running yet", Toast.LENGTH_SHORT)
                .show();
            return;
        }
        final List<File> files = new ArrayList<>();
        collectFiles(server.workspaceDir(), files);
        if (files.isEmpty()) {
            Toast.makeText(this, "No files in the workspace yet",
                Toast.LENGTH_SHORT).show();
            return;
        }
        final File root = server.workspaceDir();
        String[] labels = new String[files.size()];
        for (int i = 0; i < files.size(); i++)
            labels[i] = root.toURI().relativize(
                files.get(i).toURI()).getPath();
        new AlertDialog.Builder(this)
            .setTitle("Export which file?")
            .setItems(labels, new android.content.DialogInterface
                    .OnClickListener() {
                @Override
                public void onClick(android.content.DialogInterface dlg,
                                    int which) {
                    pendingExport = files.get(which);
                    Intent create = new Intent(
                        Intent.ACTION_CREATE_DOCUMENT);
                    create.addCategory(Intent.CATEGORY_OPENABLE);
                    create.setType("*/*");
                    create.putExtra(Intent.EXTRA_TITLE,
                        pendingExport.getName());
                    startActivityForResult(create, REQ_EXPORT);
                }
            })
            .show();
    }

    private static void collectFiles(File dir, List<File> out) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            if (k.getName().startsWith(".")) continue;
            if (k.isDirectory()) collectFiles(k, out);
            else out.add(k);
        }
    }

    /* ---------------- Roadmap G13: voice dictation ----------------
       The web UI calls GhostVoice.dictate("chat"|"editor"); the
       system speech recognizer does the listening (nothing is
       recorded by the app itself), and the transcript returns
       to the page through window.__ghostVoiceResult. */
    /* -------- Roadmap G35: companion touches --------
       Share-sheet capture into the project, and a native
       notification bridge for long AI jobs. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        noteApprovalIntent(intent);
        noteShortcutIntent(intent);
        noteCompletionIntent(intent);
        handleShareIntent(intent);
    }

    /* Mobile Cycle 3 (M2): lifecycle truth for the
       supervision decisions, and the approval
       notification's landing flag. onResume/onPause on
       the activity are the honest "is the user looking
       at this app" signal; the page's own visibility
       is the bundle's half of the same decision. */
    @Override
    protected void onResume() {
        super.onResume();
        appForeground = true;
    }

    @Override
    protected void onPause() {
        appForeground = false;
        super.onPause();
    }

    private void noteApprovalIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra(
                Supervision.EXTRA_APPROVAL, false)) {
            approvalOpenRequested = true;
            intent.removeExtra(Supervision.EXTRA_APPROVAL);
        }
    }

    /* v3.38.0: the one POST_NOTIFICATIONS read every
       notification path shares (the bridge's
       notificationsGranted, the completion decision,
       the legacy job ping). The API-level rule itself
       lives in Supervision, JVM-pinned. */
    private boolean notificationsGrantedNow() {
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= 33) {
            granted = checkSelfPermission(
                "android.permission.POST_NOTIFICATIONS")
                == PackageManager.PERMISSION_GRANTED;
        }
        return Supervision.permissionGranted(
            Build.VERSION.SDK_INT, granted);
    }

    /* v3.38.0: note a completion notification's tap.
       The extra carries only the finished thing's
       kind, sanitized by Supervision; it is consumed
       (removed) so a config-change relaunch cannot
       replay the landing. */
    private void noteCompletionIntent(Intent intent) {
        if (intent == null) return;
        String kind = Supervision.completionKind(
            intent.getStringExtra(
                Supervision.EXTRA_COMPLETION));
        intent.removeExtra(Supervision.EXTRA_COMPLETION);
        if (!kind.isEmpty()) pendingCompletionOpen = kind;
    }

    /* v3.37.0: note a home-screen shortcut / widget
       intent for the page. The workspace extra is
       consumed (removed) so a config-change relaunch
       cannot replay it; the widget also learns the
       opened project from the tap itself, so it stays
       right even before the page boots and reports. */
    private void noteShortcutIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (GhostShortcuts.ACTION_OPEN_WORKSPACE
                .equals(action)) {
            String path = intent.getStringExtra(
                GhostShortcuts.EXTRA_WORKSPACE);
            intent.removeExtra(GhostShortcuts.EXTRA_WORKSPACE);
            if (path != null && !path.isEmpty()) {
                pendingShortcutTarget = "ws:" + path;
                GhostShortcuts.noteOpened(this, path);
                GhostWidgetProvider.refreshAll(this);
            }
        } else if (GhostShortcuts.ACTION_NEW_FILE
                .equals(action)) {
            pendingShortcutTarget = "newfile";
        }
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        if (!Intent.ACTION_SEND.equals(intent.getAction())) return;
        String type = intent.getType();
        if (type != null && !type.startsWith("text/plain")) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) return;
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        try {
            File ws = new File(getFilesDir(), "workspace");
            if (!ws.exists()) ws.mkdirs();
            File cap = new File(ws, "captures.md");
            StringBuilder sb = new StringBuilder();
            if (!cap.exists())
                sb.append("# Captures\n\nShared into this "
                    + "project from other apps.\n\n");
            sb.append("## ").append(new SimpleDateFormat(
                "yyyy-MM-dd HH:mm", Locale.US).format(new Date()))
                .append("\n\n");
            if (subject != null && !subject.trim().isEmpty())
                sb.append("**").append(subject.trim())
                    .append("**\n\n");
            sb.append(text.trim()).append("\n\n");
            FileOutputStream fos = new FileOutputStream(cap, true);
            fos.write(sb.toString().getBytes("UTF-8"));
            fos.close();
            Toast.makeText(this, "Captured to project: captures.md",
                Toast.LENGTH_LONG).show();
            if (webView != null) {
                webView.postDelayed(new Runnable() {
                    @Override public void run() {
                        if (webView != null)
                            webView.evaluateJavascript(
                                "window.__ghostCaptured && "
                                + "window.__ghostCaptured()", null);
                    }
                }, 600);
            }
        } catch (Exception e) {
            Toast.makeText(this, "Capture failed: " + e.getMessage(),
                Toast.LENGTH_LONG).show();
        }
    }

    /* v3.60.0: one visual snapshot capture, on the UI
       thread. A fresh WebView renders the loopback
       preview URL (a real Chromium render - never a
       hand-drawn approximation), is measured at exactly
       the requested pixel size, and is drawn into a
       bitmap once the page has finished and the settle
       delay has passed. The view is destroyed with its
       result; nothing of it survives the capture. */
    private void storeSnapResult(int ticket,
            String json) {
        synchronized (snapResults) {
            snapResults.put(ticket, json);
        }
    }

    private void finishSnapCapture(final int ticket,
            final String json) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (snapView != null) {
                    try { snapView.stopLoading(); }
                    catch (Exception ignored) {}
                    try { snapView.destroy(); }
                    catch (Exception ignored) {}
                    snapView = null;
                }
                synchronized (snapResults) {
                    snapBusy = false;
                }
                storeSnapResult(ticket, json);
            }
        });
    }

    private void startSnapCapture(final int ticket,
            final String url, final int w, final int h,
            final int settleMs) {
        final boolean[] done = { false };
        try {
            final WebView wv = new WebView(this);
            snapView = wv;
            WebSettings ws = wv.getSettings();
            ws.setJavaScriptEnabled(true);
            ws.setDomStorageEnabled(true);
            ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
            float density = getResources()
                .getDisplayMetrics().density;
            wv.setInitialScale(
                SnapshotSupport.scalePercent(density));
            wv.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view,
                        String u) {
                    if (done[0]) return;
                    done[0] = true;
                    uiHandler.postDelayed(new Runnable() {
                        @Override public void run() {
                            drawSnapCapture(ticket, wv,
                                w, h);
                        }
                    }, settleMs);
                }

                @Override
                public void onReceivedError(WebView view,
                        int code, String desc,
                        String failingUrl) {
                    if (done[0]) return;
                    done[0] = true;
                    finishSnapCapture(ticket,
                        SnapshotSupport.resultError(
                            "the page failed to load: "
                            + desc));
                }
            });
            uiHandler.postDelayed(new Runnable() {
                @Override public void run() {
                    if (!done[0]) {
                        done[0] = true;
                        finishSnapCapture(ticket,
                            SnapshotSupport.resultError(
                                "the page did not finish "
                                + "loading in "
                                + (SnapshotSupport
                                    .LOAD_TIMEOUT_MS
                                    / 1000)
                                + " seconds"));
                    }
                }
            }, SnapshotSupport.LOAD_TIMEOUT_MS);
            wv.loadUrl(url);
        } catch (Exception e) {
            finishSnapCapture(ticket,
                SnapshotSupport.resultError(
                    "capture failed: " + e.getMessage()));
        }
    }

    private void drawSnapCapture(final int ticket,
            final WebView wv, final int w, final int h) {
        try {
            wv.measure(
                View.MeasureSpec.makeMeasureSpec(w,
                    View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(h,
                    View.MeasureSpec.EXACTLY));
            wv.layout(0, 0, w, h);
            android.graphics.Bitmap bmp =
                android.graphics.Bitmap.createBitmap(
                    w, h,
                    android.graphics.Bitmap.Config
                        .ARGB_8888);
            android.graphics.Canvas canvas =
                new android.graphics.Canvas(bmp);
            wv.draw(canvas);
            java.io.ByteArrayOutputStream bos =
                new java.io.ByteArrayOutputStream();
            bmp.compress(
                android.graphics.Bitmap.CompressFormat.PNG,
                100, bos);
            bmp.recycle();
            byte[] png = bos.toByteArray();
            if (!SnapshotSupport.pngSizeOk(
                    png.length)) {
                finishSnapCapture(ticket,
                    SnapshotSupport.resultError(
                        "the capture is too large ("
                        + png.length + " bytes, limit "
                        + SnapshotSupport.MAX_PNG_BYTES
                        + ")"));
                return;
            }
            finishSnapCapture(ticket,
                SnapshotSupport.resultOk(
                    android.util.Base64.encodeToString(
                        png,
                        android.util.Base64.NO_WRAP)));
        } catch (Exception e) {
            finishSnapCapture(ticket,
                SnapshotSupport.resultError(
                    "capture failed: " + e.getMessage()));
        }
    }

    private boolean demoIsBusy() {
        synchronized (demoLock) {
            return demoBusy;
        }
    }

    /* v3.64.0: end the demo session - destroy the
       view, publish the terminal JSON. The frames
       already queued stay queued; the page drains
       them before it reads the done JSON. */
    private void finishDemoSession(final String doneJson) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (demoView != null) {
                    try { demoView.stopLoading(); }
                    catch (Exception ignored) {}
                    try { demoView.destroy(); }
                    catch (Exception ignored) {}
                    demoView = null;
                }
                synchronized (demoLock) {
                    demoBusy = false;
                    demoFinished = true;
                    demoDoneJson = doneJson;
                }
            }
        });
    }

    /* v3.64.0: one demo recording session, on the UI
       thread. ONE hidden WebView of the preview is
       kept alive for the whole clip (a fresh view
       per frame would reload the page every time
       and show the same post-load moment forever)
       and drawn to a PNG at the session interval.
       The view is measured/laid out once at the
       requested size and never attached to the
       window. Frames carry their real elapsed time;
       a draw that overruns the interval simply makes
       the next frame late, and the done JSON says
       how the session ended. */
    private void startDemoSession(final int ticket,
            final String url, final int w, final int h,
            final int settleMs, final int intervalMs,
            final int maxFrames) {
        final int gen;
        synchronized (demoLock) {
            gen = ++demoGen;
        }
        final boolean[] loaded = { false };
        final int[] frameIndex = { 0 };
        final long[] totalBytes = { 0 };
        final long[] firstFrameAt = { 0 };
        try {
            final WebView wv = new WebView(this);
            demoView = wv;
            WebSettings ws = wv.getSettings();
            ws.setJavaScriptEnabled(true);
            ws.setDomStorageEnabled(true);
            ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
            float density = getResources()
                .getDisplayMetrics().density;
            wv.setInitialScale(
                SnapshotSupport.scalePercent(density));
            wv.measure(
                View.MeasureSpec.makeMeasureSpec(w,
                    View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(h,
                    View.MeasureSpec.EXACTLY));
            wv.layout(0, 0, w, h);
            wv.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view,
                        String u) {
                    if (loaded[0]) return;
                    loaded[0] = true;
                    uiHandler.postDelayed(new Runnable() {
                        @Override public void run() {
                            drawDemoFrame(ticket, gen,
                                wv, w, h, intervalMs,
                                maxFrames, frameIndex,
                                totalBytes, firstFrameAt);
                        }
                    }, settleMs);
                }

                @Override
                public void onReceivedError(WebView view,
                        int code, String desc,
                        String failingUrl) {
                    if (loaded[0]) return;
                    loaded[0] = true;
                    finishDemoSession(
                        DemoSupport.doneJson(0, true,
                            "the page failed to load: "
                            + desc));
                }
            });
            uiHandler.postDelayed(new Runnable() {
                @Override public void run() {
                    if (!loaded[0]) {
                        loaded[0] = true;
                        finishDemoSession(
                            DemoSupport.doneJson(0, true,
                                "the page did not finish "
                                + "loading in "
                                + (SnapshotSupport
                                    .LOAD_TIMEOUT_MS
                                    / 1000)
                                + " seconds"));
                    }
                }
            }, SnapshotSupport.LOAD_TIMEOUT_MS);
            wv.loadUrl(url);
        } catch (Exception e) {
            finishDemoSession(DemoSupport.doneJson(
                0, true, "recording failed: "
                + e.getMessage()));
        }
    }

    private void drawDemoFrame(final int ticket,
            final int gen, final WebView wv,
            final int w, final int h,
            final int intervalMs, final int maxFrames,
            final int[] frameIndex,
            final long[] totalBytes,
            final long[] firstFrameAt) {
        synchronized (demoLock) {
            if (gen != demoGen || demoFinished) return;
        }
        final long tickStart =
            android.os.SystemClock.uptimeMillis();
        boolean stop = false;
        String error = null;
        try {
            android.graphics.Bitmap bmp =
                android.graphics.Bitmap.createBitmap(
                    w, h,
                    android.graphics.Bitmap.Config
                        .ARGB_8888);
            android.graphics.Canvas canvas =
                new android.graphics.Canvas(bmp);
            wv.draw(canvas);
            java.io.ByteArrayOutputStream bos =
                new java.io.ByteArrayOutputStream();
            bmp.compress(
                android.graphics.Bitmap.CompressFormat
                    .PNG, 100, bos);
            bmp.recycle();
            byte[] png = bos.toByteArray();
            if (!SnapshotSupport.pngSizeOk(
                    png.length)) {
                error = "a frame exceeded the "
                    + "capture size cap (" + png.length
                    + " bytes)";
                stop = true;
            } else {
                if (frameIndex[0] == 0)
                    firstFrameAt[0] = tickStart;
                long elapsed = tickStart
                    - firstFrameAt[0];
                totalBytes[0] += png.length;
                String json = DemoSupport.frameJson(
                    frameIndex[0], elapsed,
                    android.util.Base64.encodeToString(
                        png,
                        android.util.Base64.NO_WRAP));
                synchronized (demoLock) {
                    demoFrames.add(json);
                }
                frameIndex[0]++;
                if (frameIndex[0] >= maxFrames) {
                    stop = true;
                } else if (DemoSupport.budgetExceeded(
                        totalBytes[0])) {
                    error = "the frames reached the "
                        + "7 MB storage limit";
                    stop = true;
                }
            }
        } catch (Exception e) {
            error = "recording failed: "
                + e.getMessage();
            stop = true;
        }
        synchronized (demoLock) {
            if (demoStopAsked) stop = true;
        }
        if (stop) {
            boolean partial = error != null
                || frameIndex[0] < maxFrames;
            finishDemoSession(DemoSupport.doneJson(
                frameIndex[0], partial, error));
            return;
        }
        long spent = android.os.SystemClock
            .uptimeMillis() - tickStart;
        long wait = Math.max(0, intervalMs - spent);
        uiHandler.postDelayed(new Runnable() {
            @Override public void run() {
                drawDemoFrame(ticket, gen, wv, w, h,
                    intervalMs, maxFrames, frameIndex,
                    totalBytes, firstFrameAt);
            }
        }, wait);
    }

    public class NativeBridge {
        /* The native Models screen's only other entry
           is the options menu (MENU_MODEL), which the
           NoActionBar theme leaves unreachable in the
           WebView UI - no action bar, nothing calls
           openOptionsMenu. The web Model store button
           calls this instead, so the store Ryan taps
           actually opens. UI thread: bridge calls
           arrive on a binder thread. */
        @android.webkit.JavascriptInterface
        public void openModels() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    showModelScreen();
                }
            });
        }

        /* v3.68.0: the battery state for the web
           layer's battery-saver auto-arm - the same
           sticky-intent reads (batteryPct /
           batteryCharging) the M6 phone guard's
           warnings use, formatted by the pure
           BatterySaver so the JVM suite pins the
           shape. "" when the battery cannot be read;
           the page treats that as no signal. */
        @android.webkit.JavascriptInterface
        public String batteryState() {
            return BatterySaver.stateJson(batteryPct(),
                batteryCharging());
        }

        /* Roadmap G40: the OS thermal status (0 none ..
           6 shutdown), or -1 where unavailable. Read by
           the frontend's generation thermal guard. */
        @android.webkit.JavascriptInterface
        public int thermalStatus() {
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    android.os.PowerManager pm =
                        (android.os.PowerManager)
                            getSystemService(POWER_SERVICE);
                    if (pm != null)
                        return pm.getCurrentThermalStatus();
                }
            } catch (Exception ignored) {}
            return -1;
        }

        @android.webkit.JavascriptInterface
        public void jobDone(final String title, final String body) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    postJobNotification(title, body);
                }
            });
        }

        /* Mobile Cycle 3 (M2): supervision. The bundle
           drives these around a phone agent run; every
           decision word comes from Supervision (pure,
           JVM-pinned). No method here can read run
           content back: the bridge takes the task title
           (the user's own one-line name for the work)
           and returns only decision words. */

        @android.webkit.JavascriptInterface
        public void runStarted(final String taskTitle) {
            brain.pin(); // no idle unload mid agent run
            RunService.start(MainActivity.this, taskTitle);
        }

        @android.webkit.JavascriptInterface
        public void runEnded() {
            brain.unpin();
            RunService.stop(MainActivity.this);
            try {
                NotificationManager nm =
                    (NotificationManager) getSystemService(
                        NOTIFICATION_SERVICE);
                if (nm != null)
                    nm.cancel(Supervision.APPROVAL_ID);
            } catch (Exception ignored) {}
        }

        @android.webkit.JavascriptInterface
        public boolean notificationsGranted() {
            return notificationsGrantedNow();
        }

        /**
         * An approval just started waiting. Returns the
         * decision word: "posted" (the notification is
         * up), "foreground" (the user is in the app;
         * the approval is on their screen already) or
         * "denied" (notifications are off, so nothing
         * was posted; the run simply waits, as it did
         * before M2).
         */
        @android.webkit.JavascriptInterface
        public String approvalNeeded(final String taskTitle) {
            if (appForeground) return "foreground";
            if (!notificationsGranted()) return "denied";
            if (!Supervision.shouldNotify(appForeground,
                    true)) return "foreground";
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    postApprovalNotification(taskTitle);
                }
            });
            return "posted";
        }

        /**
         * True once per approval-notification tap: the
         * page polls this at boot and when it becomes
         * visible again, and focuses the waiting
         * approval. Reading clears the flag.
         */
        @android.webkit.JavascriptInterface
        public boolean takeApprovalOpen() {
            boolean was = approvalOpenRequested;
            approvalOpenRequested = false;
            return was;
        }

        /**
         * v3.37.0: the pending home-screen shortcut
         * target, once: "ws:<path>" for a project
         * shortcut / widget tap, "newfile" for the
         * static New file shortcut, "" when none. The
         * page polls this only after boot AND session
         * restore complete, so the shortcut lands on a
         * settled IDE; reading clears the target.
         */
        @android.webkit.JavascriptInterface
        public String takeShortcutTarget() {
            String was = pendingShortcutTarget;
            pendingShortcutTarget = "";
            return was == null ? "" : was;
        }

        /**
         * v3.38.0: a run just finished. The page passes
         * only the kind ("agent", "plan", "tests"), the
         * run's name (the user's own task title or the
         * project name) and the outcome - by
         * construction nothing else can ride along, so
         * no code or chat text can reach a lock screen.
         * Returns the decision word: "posted" (the
         * notification is up), "foreground" (the user
         * is in the app; the finish is already on their
         * screen, so nothing is posted) or "denied"
         * (notifications are off for GhostIDE; the
         * Settings row owns that conversation, so
         * nothing is posted and no permission is
         * requested from here). An unrecognized kind -
         * including "models", whose notifications
         * DownloadService owns - answers "unknown" and
         * posts nothing.
         */
        @android.webkit.JavascriptInterface
        public String completionAlert(final String kind,
                final String name, final boolean ok) {
            final String k = Supervision.completionKind(
                kind);
            if (k.isEmpty() || k.equals("models"))
                return "unknown";
            String word = Supervision.completionWord(
                appForeground, notificationsGranted());
            if (!"posted".equals(word)) return word;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    postCompletionNotification(k, name, ok);
                }
            });
            return "posted";
        }

        /**
         * v3.38.0: the pending completion landing,
         * once: the kind a completion (or model
         * download) notification's tap asked to open -
         * "agent", "plan", "tests" or "models" - or ""
         * when none. Reading clears it.
         */
        @android.webkit.JavascriptInterface
        public String takeCompletionOpen() {
            String was = pendingCompletionOpen;
            pendingCompletionOpen = "";
            return was == null ? "" : was;
        }

        /**
         * v3.60.0: start a visual snapshot capture of
         * the on-device preview in a hidden WebView.
         * Returns a ticket at once; the page polls
         * takeSnapshotResult(ticket) for the outcome
         * ("" while running). The rules (loopback-only
         * URL, size bounds, settle clamp, PNG cap) are
         * SnapshotSupport's, pinned by SnTest. Only one
         * capture runs at a time; a second start gets a
         * ticket whose result is the busy error.
         */
        @android.webkit.JavascriptInterface
        public int captureSnapshot(final String url,
                final int w, final int h,
                final int settleMs) {
            final int ticket;
            synchronized (snapResults) {
                ticket = ++snapTicketSeq;
            }
            String bad = SnapshotSupport.validateArgs(
                url, w, h);
            if (bad != null) {
                storeSnapResult(ticket,
                    SnapshotSupport.resultError(bad));
                return ticket;
            }
            synchronized (snapResults) {
                if (snapBusy || demoIsBusy()) {
                    storeSnapResult(ticket,
                        SnapshotSupport.resultError(
                            "a capture is already "
                            + "running"));
                    return ticket;
                }
                snapBusy = true;
            }
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    startSnapCapture(ticket, url, w, h,
                        SnapshotSupport.clampSettle(
                            settleMs));
                }
            });
            return ticket;
        }

        /**
         * v3.60.0: a capture's result, once: the
         * SnapshotSupport JSON ({"ok":true,"png":base64}
         * or {"ok":false,"error":...}), or "" while the
         * capture is still running. Reading clears it.
         */
        @android.webkit.JavascriptInterface
        public String takeSnapshotResult(int ticket) {
            synchronized (snapResults) {
                String r = snapResults.remove(ticket);
                return r == null ? "" : r;
            }
        }

        /**
         * v3.64.0: start a demo recording session of
         * the on-device preview. Returns a ticket at
         * once; the page pulls frames with
         * takeDemoFrame(ticket) and the terminal
         * DemoSupport done JSON once they drain. The
         * rules (loopback-only URL, size bounds,
         * settle clamp, interval/frame bounds, PNG
         * budget) are DemoSupport's + SnapshotSupport's,
         * pinned by DmTest. Only one capture of any
         * kind runs at a time: a busy snapshot or
         * demo session answers with a done JSON
         * carrying the busy reason.
         */
        @android.webkit.JavascriptInterface
        public int startDemoCapture(final String url,
                final int w, final int h,
                final int settleMs,
                final int intervalMs,
                final int maxFrames) {
            final int ticket;
            synchronized (demoLock) {
                ticket = ++demoTicketSeq;
            }
            String bad = DemoSupport.validateSession(
                url, w, h, intervalMs, maxFrames);
            boolean snapRunning;
            synchronized (snapResults) {
                snapRunning = snapBusy;
            }
            synchronized (demoLock) {
                demoTicket = ticket;
                demoFrames.clear();
                demoStopAsked = false;
                if (bad != null || demoBusy
                        || snapRunning) {
                    demoFinished = true;
                    demoDoneJson = DemoSupport.doneJson(
                        0, true, bad != null ? bad
                        : "a capture is already "
                            + "running");
                    return ticket;
                }
                demoBusy = true;
                demoFinished = false;
                demoDoneJson = null;
            }
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    startDemoSession(ticket, url, w, h,
                        SnapshotSupport.clampSettle(
                            settleMs),
                        intervalMs, maxFrames);
                }
            });
            return ticket;
        }

        /**
         * v3.64.0: the next frame of a demo session
         * (DemoSupport.frameJson), the terminal done
         * JSON once the queue has drained, or ""
         * while the session is still recording with
         * no frame waiting.
         */
        @android.webkit.JavascriptInterface
        public String takeDemoFrame(int ticket) {
            synchronized (demoLock) {
                if (ticket != demoTicket)
                    return DemoSupport.doneJson(0, true,
                        "unknown demo session");
                String f = demoFrames.poll();
                if (f != null) return f;
                if (demoFinished && demoDoneJson != null)
                    return demoDoneJson;
                return "";
            }
        }

        /**
         * v3.64.0: ask the running demo session to
         * finish with the frames it already holds
         * (the done JSON reports them as partial).
         */
        @android.webkit.JavascriptInterface
        public void stopDemoCapture(int ticket) {
            synchronized (demoLock) {
                if (ticket == demoTicket)
                    demoStopAsked = true;
            }
        }

        /**
         * v3.38.0: open Android's per-app notification
         * settings for GhostIDE, from the Settings
         * row that reports the denied state. Falls
         * back to the app-details screen where the
         * notification screen does not exist.
         */
        @android.webkit.JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(
                            Settings
                              .ACTION_APP_NOTIFICATION_SETTINGS);
                        i.putExtra(
                            Settings.EXTRA_APP_PACKAGE,
                            getPackageName());
                        startActivity(i);
                    } catch (Exception e) {
                        try {
                            Intent i = new Intent(
                                Settings
                                  .ACTION_APPLICATION_DETAILS_SETTINGS);
                            i.setData(Uri.parse("package:"
                                + getPackageName()));
                            startActivity(i);
                        } catch (Exception ignored) {}
                    }
                }
            });
        }

        /**
         * v3.37.0: the web layer's launcher report -
         * JSON {"recents": [paths, most recent first],
         * "current": "<workspace path or on-device>"}.
         * The shell publishes the dynamic project
         * shortcuts from it and refreshes the widget's
         * project state (GhostShortcuts). Malformed
         * reports are dropped silently: shortcuts are a
         * convenience, never a boot dependency.
         */
        @android.webkit.JavascriptInterface
        public void updateLauncherState(final String json) {
            try {
                Map<String, Object> m = Json.obj(
                    Json.parse(json == null ? "" : json));
                List<String> recents = new ArrayList<>();
                for (Object o : Json.arr(m.get("recents"))) {
                    if (o instanceof String
                            && !((String) o).isEmpty())
                        recents.add((String) o);
                }
                final List<String> rs = recents;
                final String cur = Json.str(m, "current", "");
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        GhostShortcuts.publish(
                            MainActivity.this, rs, cur);
                        GhostWidgetProvider.refreshAll(
                            MainActivity.this);
                    }
                });
            } catch (Exception ignored) {}
        }

        /* Mobile Cycle 2 (M4): git account tokens. The
           bundle can save a token into the Keystore-backed
           store and ask whether one exists; there is
           deliberately no getter, so no page script can
           ever read a token back out. IdeServer reads the
           store in-process at git time. Failures answer
           false / do nothing: the Settings status line
           re-reads hasGitToken after every save, so a
           failed save shows up as "no token saved". */
        @android.webkit.JavascriptInterface
        public boolean saveGitToken(final String host,
                final String token) {
            try {
                GitTokenKeystore.forApp(
                    getApplicationContext())
                    .put(host, token);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @android.webkit.JavascriptInterface
        public boolean hasGitToken(final String host) {
            try {
                return GitTokenKeystore.forApp(
                    getApplicationContext()).has(host);
            } catch (Exception e) {
                return false;
            }
        }

        @android.webkit.JavascriptInterface
        public void removeGitToken(final String host) {
            try {
                GitTokenKeystore.forApp(
                    getApplicationContext()).remove(host);
            } catch (Exception ignored) {}
        }

        /* Mobile Cycle 3 (M10): the supervision
           pairing token. Unlike the git trio above,
           this bridge HAS a getter, by design: the
           page itself presents the token to the
           DESKTOP (in the X-Supervision-Token
           header) when it calls the supervision
           surface. The token is scoped to that
           surface only (task records, run review,
           the approval queue, follow-ups); it cannot
           open the IDE API, and it is stored with
           the same Keystore encryption as the git
           tokens, in its own file. The address is
           normalized through Pairing.storeKey, so
           the address the user paired with and the
           origin the page runs on are one key. */
        @android.webkit.JavascriptInterface
        public boolean savePairToken(final String address,
                final String token) {
            String key = Pairing.storeKey(address);
            if (key == null || token == null
                    || token.isEmpty()) return false;
            try {
                GitTokenKeystore.forPairing(
                    getApplicationContext())
                    .put(key, token);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @android.webkit.JavascriptInterface
        public String pairToken(final String address) {
            String key = Pairing.storeKey(address);
            if (key == null) return null;
            try {
                return GitTokenKeystore.forPairing(
                    getApplicationContext())
                    .tokenFor(key);
            } catch (Exception e) {
                return null;
            }
        }

        @android.webkit.JavascriptInterface
        public boolean hasPairToken(final String address) {
            String key = Pairing.storeKey(address);
            if (key == null) return false;
            try {
                return GitTokenKeystore.forPairing(
                    getApplicationContext()).has(key);
            } catch (Exception e) {
                return false;
            }
        }

        @android.webkit.JavascriptInterface
        public void removePairToken(final String address) {
            String key = Pairing.storeKey(address);
            if (key == null) return;
            try {
                GitTokenKeystore.forPairing(
                    getApplicationContext()).remove(key);
            } catch (Exception ignored) {}
        }

        /* Mobile Cycle 1 (M5): hand a URL to the system
           browser. https only. Since v3.29 this is the
           update flow's FALLBACK (bridge absent, or the
           in-app download could not start); the primary
           path is the verified in-app download below. */
        @android.webkit.JavascriptInterface
        public void openExternal(final String url) {
            if (url == null || !url.startsWith("https://"))
                return;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        startActivity(new Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse(url)));
                    } catch (Exception ignored) {}
                }
            });
        }

        /* v3.29: verified in-app update download. The
           page passes the manifest's own facts (apkUrl,
           sha256, sizeBytes, version); UpdateDownload
           streams the APK into app-private storage and
           verifies size AND SHA-256 against them. The
           page polls updateDownloadStatus() for progress
           and calls updateInstall() only when the status
           says "verified" - a mismatch deletes the file
           and install stays "not-ready", so a bad
           download can never reach the installer. */
        @android.webkit.JavascriptInterface
        public boolean updateDownloadStart(final String url,
                final String sha256, final long sizeBytes,
                final String version) {
            try {
                return UpdateDownload.start(
                    getApplicationContext(), url, sha256,
                    sizeBytes, version);
            } catch (Exception e) {
                return false;
            }
        }

        @android.webkit.JavascriptInterface
        public String updateDownloadStatus() {
            try {
                return UpdateDownload.statusJson();
            } catch (Exception e) {
                return "{\"state\":\"error\",\"error\":"
                    + "\"status unavailable\"}";
            }
        }

        @android.webkit.JavascriptInterface
        public void updateDownloadCancel() {
            try { UpdateDownload.cancel(); }
            catch (Exception ignored) {}
        }

        /* Returns "started", "need-permission" (the
           system screen for allowing installs from
           GhostIDE was opened; the verified file waits
           and a later call retries), or "not-ready". */
        @android.webkit.JavascriptInterface
        public String updateInstall() {
            try {
                return UpdateDownload.install(
                    getApplicationContext());
            } catch (Exception e) {
                return "not-ready";
            }
        }
    }

    private void postJobNotification(String title, String body) {
        try {
            /* v3.38.0: the user looking at the app does
               not need a system notification about what
               is finishing on their screen (the ping
               sound already fired in the page), and a
               denied permission is no longer requested
               from here - a completion is the wrong
               moment for a system dialog; the Settings
               background-alerts row reports the state
               and opens the system screen instead. */
            if (appForeground) return;
            if (!notificationsGrantedNow()) return;
            NotificationManager nm = (NotificationManager)
                getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            String channel = Supervision.DONE_CHANNEL;
            if (nm.getNotificationChannel(channel) == null) {
                NotificationChannel ch = new NotificationChannel(
                    channel, Supervision.DONE_CHANNEL_NAME,
                    NotificationManager.IMPORTANCE_DEFAULT);
                nm.createNotificationChannel(ch);
            }
            Intent open = new Intent(this, MainActivity.class);
            PendingIntent pi = PendingIntent.getActivity(this, 0,
                open, PendingIntent.FLAG_UPDATE_CURRENT
                    | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(this, channel)
                .setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle(title)
                .setContentText(body)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build();
            nm.notify(2201, n);
        } catch (Exception ignored) {}
    }

    /* Mobile Cycle 3 (M2): the approval notification.
       Title and body come from Supervision: the task's
       own title and the fact that an approval waits,
       never a command or file content. Tapping opens
       the app with the approval extra set, which the
       page turns into a focus of the waiting approval
       (takeApprovalOpen). */
    private void postApprovalNotification(String taskTitle) {
        try {
            NotificationManager nm = (NotificationManager)
                getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (nm.getNotificationChannel(
                    Supervision.APPROVAL_CHANNEL) == null) {
                NotificationChannel ch =
                    new NotificationChannel(
                        Supervision.APPROVAL_CHANNEL,
                        Supervision.APPROVAL_CHANNEL_NAME,
                        NotificationManager.IMPORTANCE_DEFAULT);
                nm.createNotificationChannel(ch);
            }
            Intent open = new Intent(this, MainActivity.class);
            open.putExtra(Supervision.EXTRA_APPROVAL, true);
            PendingIntent pi = PendingIntent.getActivity(this,
                Supervision.APPROVAL_ID, open,
                PendingIntent.FLAG_UPDATE_CURRENT
                    | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(this,
                    Supervision.APPROVAL_CHANNEL)
                .setSmallIcon(
                    android.R.drawable.stat_notify_chat)
                .setContentTitle(Supervision.approvalTitle())
                .setContentText(
                    Supervision.approvalBody(taskTitle))
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build();
            nm.notify(Supervision.APPROVAL_ID, n);
        } catch (Exception ignored) {}
    }

    /* v3.38.0: the completion notification. Title and
       body come from Supervision (kind + run name +
       outcome, nothing else). Each completion posts
       under its own id, grouped, so back-to-back
       finishes bundle in the shade instead of the
       second erasing the first; tapping one opens
       the app with the completion extra set, which
       the page turns into a landing on the finished
       thing (takeCompletionOpen). */
    private void postCompletionNotification(String kind,
            String name, boolean ok) {
        try {
            NotificationManager nm = (NotificationManager)
                getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (nm.getNotificationChannel(
                    Supervision.DONE_CHANNEL) == null) {
                NotificationChannel ch =
                    new NotificationChannel(
                        Supervision.DONE_CHANNEL,
                        Supervision.DONE_CHANNEL_NAME,
                        NotificationManager.IMPORTANCE_DEFAULT);
                nm.createNotificationChannel(ch);
            }
            int id = completionIds.getAndIncrement();
            Intent open = new Intent(this, MainActivity.class);
            open.putExtra(Supervision.EXTRA_COMPLETION,
                kind);
            PendingIntent pi = PendingIntent.getActivity(
                this, id, open,
                PendingIntent.FLAG_UPDATE_CURRENT
                    | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(
                    this, Supervision.DONE_CHANNEL)
                .setSmallIcon(
                    android.R.drawable.stat_notify_chat)
                .setContentTitle(
                    Supervision.doneTitle(kind, ok))
                .setContentText(
                    Supervision.doneBody(name, ok))
                .setGroup(Supervision.DONE_GROUP)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build();
            nm.notify(id, n);
        } catch (Exception ignored) {}
    }

    public class VoiceBridge {
        @android.webkit.JavascriptInterface
        public void dictate(final String target) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    startDictation(target);
                }
            });
        }

        /* Mobile Cycle 2 (M7): composer dictation. A
           second tap while a session is live stops it
           (the recogniser still delivers what it heard);
           otherwise a session starts, through the same
           RECORD_AUDIO permission the legacy path uses.
           Results return to the page through the
           __ghostVoicePrompt* callbacks, never through
           the legacy __ghostVoiceResult: the composer
           path carries no commands and sends nothing. */
        @android.webkit.JavascriptInterface
        public void startComposerDictation() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    toggleComposerDictation();
                }
            });
        }

        @android.webkit.JavascriptInterface
        public void stopComposerDictation() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    stopComposerSession();
                }
            });
        }
    }

    private void startDictation(String target) {
        voiceTarget = target == null ? "chat" : target;
        if (checkSelfPermission(
                android.Manifest.permission.RECORD_AUDIO)
                != android.content.pm.PackageManager
                    .PERMISSION_GRANTED) {
            voicePermForComposer = false;
            requestPermissions(new String[]{
                android.Manifest.permission.RECORD_AUDIO},
                REQ_MIC_PERM);
            return;
        }
        fireSpeechIntent();
    }

    /* ---------------- Mobile Cycle 2 (M7): composer
       dictation ----------------
       The legacy path above runs the system's speech
       ACTIVITY: it can only hand back one finished
       string, and every failure (no recogniser,
       permission denied, cancelled) collapses to the
       same silent null. The composer needs more: live
       partials while the user speaks, and a named state
       for every way a session can end, so the prompt
       box can say what happened in plain words. That
       means the in-process SpeechRecognizer API, which
       is what runs here. On API 31+ the on-device
       recogniser is used when the device reports one
       (genuinely offline); below that, or without one,
       the system speech service runs it, and
       EXTRA_PREFER_OFFLINE only ASKS that service to
       stay offline - the page is told which of the two
       is in use, so it never claims "offline" for the
       service path. */

    private void toggleComposerDictation() {
        if (composerListening) {
            stopComposerSession();
            return;
        }
        if (checkSelfPermission(
                android.Manifest.permission.RECORD_AUDIO)
                != android.content.pm.PackageManager
                    .PERMISSION_GRANTED) {
            voicePermForComposer = true;
            requestPermissions(new String[]{
                android.Manifest.permission.RECORD_AUDIO},
                REQ_MIC_PERM);
            return;
        }
        startComposerSession();
    }

    private void startComposerSession() {
        if (!android.speech.SpeechRecognizer
                .isRecognitionAvailable(this)) {
            deliverVoicePromptState("unavailable", null);
            return;
        }
        boolean onDevice = false;
        try {
            if (VoiceSupport.useOnDevice(
                    Build.VERSION.SDK_INT,
                    Build.VERSION.SDK_INT >= 31
                        && android.speech.SpeechRecognizer
                            .isOnDeviceRecognitionAvailable(
                                this))) {
                composerRec = android.speech.SpeechRecognizer
                    .createOnDeviceSpeechRecognizer(this);
                onDevice = true;
            } else {
                composerRec = android.speech.SpeechRecognizer
                    .createSpeechRecognizer(this);
            }
        } catch (Exception e) {
            composerRec = null;
            deliverVoicePromptState("error", null);
            return;
        }
        composerRec.setRecognitionListener(
            new android.speech.RecognitionListener() {
                @Override public void onReadyForSpeech(
                        Bundle params) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(
                        float rmsdB) {}
                @Override public void onBufferReceived(
                        byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onEvent(int eventType,
                        Bundle params) {}
                @Override public void onPartialResults(
                        Bundle partialResults) {
                    String heard = firstResult(partialResults);
                    if (heard != null)
                        deliverVoicePromptPartial(heard);
                }
                @Override public void onResults(
                        Bundle results) {
                    String heard = firstResult(results);
                    endComposerSession();
                    if (heard != null)
                        deliverVoicePromptFinal(heard);
                    else
                        deliverVoicePromptState(
                            "nomatch", null);
                }
                @Override public void onError(int error) {
                    String state =
                        VoiceSupport.errorState(error);
                    endComposerSession();
                    deliverVoicePromptState(state, null);
                }
            });
        Intent i = new Intent(
            android.speech.RecognizerIntent
                .ACTION_RECOGNIZE_SPEECH);
        i.putExtra(android.speech.RecognizerIntent
                .EXTRA_LANGUAGE_MODEL,
            android.speech.RecognizerIntent
                .LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(android.speech.RecognizerIntent
                .EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(android.speech.RecognizerIntent
                .EXTRA_PREFER_OFFLINE, true);
        try {
            composerRec.startListening(i);
            composerListening = true;
            deliverVoicePromptState("listening",
                VoiceSupport.kind(onDevice));
        } catch (Exception e) {
            endComposerSession();
            deliverVoicePromptState("error", null);
        }
    }

    private static String firstResult(Bundle bundle) {
        if (bundle == null) return null;
        java.util.ArrayList<String> all =
            bundle.getStringArrayList(
                android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
        if (all == null || all.isEmpty()) return null;
        String first = all.get(0);
        return first == null || first.isEmpty() ? null : first;
    }

    private void stopComposerSession() {
        if (composerRec != null && composerListening) {
            /* stopListening still delivers the final
               result (or an error) through the listener,
               which is what ends the session. */
            try { composerRec.stopListening(); }
            catch (Exception ignored) {}
        }
    }

    private void endComposerSession() {
        composerListening = false;
        if (composerRec != null) {
            try { composerRec.destroy(); }
            catch (Exception ignored) {}
            composerRec = null;
        }
    }

    private void deliverVoicePromptState(String state,
            String kind) {
        if (webView == null) return;
        String js = "window.__ghostVoicePromptState && "
            + "window.__ghostVoicePromptState("
            + org.json.JSONObject.quote(state) + ", "
            + (kind == null ? "null"
               : org.json.JSONObject.quote(kind)) + ")";
        webView.evaluateJavascript(js, null);
    }

    private void deliverVoicePromptPartial(String text) {
        if (webView == null) return;
        String js = "window.__ghostVoicePromptPartial && "
            + "window.__ghostVoicePromptPartial("
            + org.json.JSONObject.quote(text) + ")";
        webView.evaluateJavascript(js, null);
    }

    private void deliverVoicePromptFinal(String text) {
        if (webView == null) return;
        String js = "window.__ghostVoicePromptFinal && "
            + "window.__ghostVoicePromptFinal("
            + org.json.JSONObject.quote(text) + ")";
        webView.evaluateJavascript(js, null);
    }

    private void fireSpeechIntent() {
        Intent i = new Intent(
            android.speech.RecognizerIntent
                .ACTION_RECOGNIZE_SPEECH);
        i.putExtra(android.speech.RecognizerIntent
                .EXTRA_LANGUAGE_MODEL,
            android.speech.RecognizerIntent
                .LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT,
            "Speak - GhostIDE is listening");
        try {
            startActivityForResult(i, REQ_SPEECH);
        } catch (Exception e) {
            deliverVoice(null);
        }
    }

    @Override
    public void onRequestPermissionsResult(int req,
            String[] perms, int[] grants) {
        super.onRequestPermissionsResult(req, perms, grants);
        if (req == REQ_MIC_PERM) {
            boolean granted = grants.length > 0 && grants[0]
                    == android.content.pm.PackageManager
                        .PERMISSION_GRANTED;
            if (voicePermForComposer) {
                voicePermForComposer = false;
                if (granted) {
                    startComposerSession();
                } else {
                    /* M7: the composer path names the
                       denial; the page shows where to
                       grant the permission. (The legacy
                       path below still answers with its
                       historical silent null.) */
                    deliverVoicePromptState("denied", null);
                }
            } else if (granted) {
                fireSpeechIntent();
            } else {
                deliverVoice(null);
            }
        }
    }

    private void deliverVoice(String text) {
        if (webView == null) return;
        String js = "window.__ghostVoiceResult && "
            + "window.__ghostVoiceResult("
            + org.json.JSONObject.quote(voiceTarget) + ", "
            + (text == null ? "null"
               : org.json.JSONObject.quote(text)) + ")";
        webView.evaluateJavascript(js, null);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_SPEECH) {
            String heard = null;
            if (res == RESULT_OK && data != null) {
                java.util.ArrayList<String> all =
                    data.getStringArrayListExtra(
                        android.speech.RecognizerIntent
                            .EXTRA_RESULTS);
                if (all != null && !all.isEmpty())
                    heard = all.get(0);
            }
            deliverVoice(heard);
            return;
        }
        if (req == REQ_FILE_CHOOSER) {
            /* v3.48.0: hand the picked URIs (one,
               many via the clip data, or none when the
               user backed out) to the page's file
               input, exactly once. */
            android.webkit.ValueCallback<android.net.Uri[]>
                cb = fileChooserCallback;
            fileChooserCallback = null;
            if (cb != null) {
                android.net.Uri[] uris = null;
                if (res == RESULT_OK && data != null) {
                    java.util.ArrayList<android.net.Uri>
                        picked =
                        new java.util.ArrayList<>();
                    if (data.getClipData() != null) {
                        for (int i = 0; i < data
                                .getClipData()
                                .getItemCount(); i++)
                            picked.add(data.getClipData()
                                .getItemAt(i).getUri());
                    } else if (data.getData() != null) {
                        picked.add(data.getData());
                    }
                    if (!picked.isEmpty())
                        uris = picked.toArray(
                            new android.net.Uri[0]);
                }
                cb.onReceiveValue(uris);
            }
            return;
        }
        if (res != RESULT_OK || data == null || data.getData() == null) return;
        final Uri uri = data.getData();
        if (req == REQ_IMPORT) {
            String name = "imported.txt";
            try {
                android.database.Cursor c = getContentResolver().query(
                    uri, null, null, null, null);
                if (c != null) {
                    int idx = c.getColumnIndex(
                        android.provider.OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0 && c.moveToFirst()) name = c.getString(idx);
                    c.close();
                }
            } catch (Exception ignored) {}
            final String fname = name.replaceAll("[/\\\\]", "_");
            new Thread(new Runnable() {
                @Override public void run() {
                    try {
                        File dest = new File(
                            server.workspaceDir(), fname);
                        InputStream in = getContentResolver()
                            .openInputStream(uri);
                        FileOutputStream o = new FileOutputStream(dest);
                        copyStream(in, o);
                        toastOnUi("Imported " + fname);
                    } catch (Exception e) {
                        toastOnUi("Import failed: " + e.getMessage());
                    }
                    reloadIdeOnUi();
                }
            }).start();
        } else if (req == REQ_EXPORT && pendingExport != null) {
            final File src = pendingExport;
            pendingExport = null;
            new Thread(new Runnable() {
                @Override public void run() {
                    try {
                        OutputStream o = getContentResolver()
                            .openOutputStream(uri);
                        FileInputStream in = new FileInputStream(src);
                        copyStream(in, o);
                        toastOnUi("Exported " + src.getName());
                    } catch (Exception e) {
                        toastOnUi("Export failed: " + e.getMessage());
                    }
                }
            }).start();
        }
    }

    private static void copyStream(InputStream in, OutputStream o)
            throws java.io.IOException {
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) >= 0) o.write(buf, 0, n);
        o.flush();
        o.close();
        in.close();
    }

    private void toastOnUi(final String m) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                Toast.makeText(MainActivity.this, m, Toast.LENGTH_LONG)
                    .show();
            }
        });
    }

    /* -------- share a workspace file to another app -------- */
    private void chooseShareFile() {
        if (server == null) {
            Toast.makeText(this, "IDE not running yet",
                Toast.LENGTH_SHORT).show();
            return;
        }
        final List<File> files = new ArrayList<>();
        collectFiles(server.workspaceDir(), files);
        if (files.isEmpty()) {
            Toast.makeText(this, "No files in the workspace yet",
                Toast.LENGTH_SHORT).show();
            return;
        }
        final File root = server.workspaceDir();
        CharSequence[] labels = new CharSequence[files.size()];
        for (int i = 0; i < files.size(); i++) {
            labels[i] = root.toURI().relativize(
                files.get(i).toURI()).getPath();
        }
        new AlertDialog.Builder(this)
            .setTitle("Share which file?")
            .setItems(labels, new DialogInterface.OnClickListener() {
                @Override
                public void onClick(DialogInterface d, int which) {
                    shareFile(root, files.get(which));
                }
            })
            .show();
    }

    private void shareFile(File root, File f) {
        String rel = root.toURI().relativize(f.toURI()).getPath();
        Uri.Builder b = new Uri.Builder()
            .scheme("content")
            .authority(GhostShareProvider.AUTHORITY);
        for (String seg : rel.split("/")) b.appendPath(seg);
        Uri uri = b.build();
        String n = f.getName().toLowerCase(java.util.Locale.US);
        String type = "text/plain";
        if (n.endsWith(".png")) type = "image/png";
        else if (n.endsWith(".jpg") || n.endsWith(".jpeg"))
            type = "image/jpeg";
        else if (n.endsWith(".gif")) type = "image/gif";
        else if (n.endsWith(".json")) type = "application/json";
        else if (n.endsWith(".zip")) type = "application/zip";
        else if (n.endsWith(".pdf")) type = "application/pdf";
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(type);
        send.putExtra(Intent.EXTRA_STREAM, uri);
        send.putExtra(Intent.EXTRA_SUBJECT, f.getName());
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(Intent.createChooser(send, "Share file"));
        } catch (Exception e) {
            Toast.makeText(this, "No app can receive that share",
                Toast.LENGTH_SHORT).show();
        }
    }

    private void reloadIdeOnUi() {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (webView != null) webView.reload();
            }
        });
    }

    /* -------- LAN sync with the desktop IDE (Phase 3.3) -------- */
    /* Same WiFi only, no cloud, no accounts. The desktop IDE must be
       running in LAN mode (GHOST_IDE_HOST=0.0.0.0) - see its README. */

    private void askPcAddress(final boolean pull) {
        if (server == null) {
            Toast.makeText(this, "IDE not running yet",
                Toast.LENGTH_SHORT).show();
            return;
        }
        final EditText input = new EditText(this);
        input.setHint("PC address, e.g. 192.168.1.20");
        String saved = getSharedPreferences("ghostide", MODE_PRIVATE)
            .getString("pcAddress", "");
        input.setText(saved);
        new AlertDialog.Builder(this)
            .setTitle(pull ? "Pull workspace from PC" : "Push workspace to PC")
            .setMessage("Conflict-safe sync: first a plan is "
                + "computed from file hashes on both sides. "
                + "Files that changed on only one side copy "
                + "over; a file that changed on BOTH sides "
                + "since the last sync is never overwritten "
                + "- you choose per file.")
            .setView(input)
            .setPositiveButton("Plan the sync",
                new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface dlg, int which) {
                        String addr = input.getText().toString().trim();
                        if (addr.isEmpty()) return;
                        getSharedPreferences("ghostide", MODE_PRIVATE)
                            .edit().putString("pcAddress", addr).apply();
                        if (!addr.contains(":")) addr += ":5173";
                        final String base = "http://" + addr;
                        new Thread(new Runnable() {
                            @Override public void run() {
                                planSync(pull, base);
                            }
                        }).start();
                    }
                })
            .setNegativeButton("Cancel", null)
            .show();
    }

    /* -------- v3.32: conflict-safe sync engine --------
       The same algorithm as the web SYNCSAFE block:
       plan from SHA-256 hashes (local files, the PC's
       /api/sync/hashes, and the base manifest kept in
       SharedPreferences per peer - never a workspace
       file, so it cannot itself be synced), per-file
       resolutions for conflicts, guarded writes, and
       the agreed hashes saved as the next base only
       when nothing was held back. */

    private static class SyncPlanData {
        boolean pull;
        String base;
        java.util.Map<String, String> localMap =
            new java.util.HashMap<>();
        java.util.Map<String, String> remoteMap =
            new java.util.HashMap<>();
        java.util.Map<String, String> resolutions =
            new java.util.HashMap<>();
        List<String> copy = new ArrayList<>();
        List<String> skip = new ArrayList<>();
        List<String> conflict = new ArrayList<>();
        int destOnly = 0;
    }

    private SyncPlanData pendingSync;

    private static String syncSha256(byte[] raw) {
        try {
            java.security.MessageDigest md =
                java.security.MessageDigest.getInstance("SHA-256");
            byte[] d = md.digest(raw);
            StringBuilder s = new StringBuilder();
            for (byte b : d)
                s.append(String.format("%02x", b & 0xff));
            return s.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private java.util.Map<String, String> syncLocalHashes()
            throws java.io.IOException {
        List<File> files = new ArrayList<>();
        collectFiles(server.workspaceDir(), files);
        File root = server.workspaceDir();
        java.util.Map<String, String> map =
            new java.util.HashMap<>();
        for (File f : files) {
            if (!isTextFile(f)) continue;
            String rel = root.toURI().relativize(
                f.toURI()).getPath();
            map.put(rel, syncSha256(readAllBytes(f)));
        }
        return map;
    }

    private static byte[] readAllBytes(File f)
            throws java.io.IOException {
        java.io.ByteArrayOutputStream b =
            new java.io.ByteArrayOutputStream();
        InputStream in = new FileInputStream(f);
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) >= 0) b.write(buf, 0, n);
        in.close();
        return b.toByteArray();
    }

    private String syncHttpGet(String url)
            throws java.io.IOException {
        java.net.HttpURLConnection conn = (java.net.HttpURLConnection)
            new java.net.URL(url).openConnection();
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(60000);
        return readAll(conn.getInputStream());
    }

    private void planSync(final boolean pull, final String base) {
        try {
            SyncPlanData p = new SyncPlanData();
            p.pull = pull;
            p.base = base;
            org.json.JSONObject rd = new org.json.JSONObject(
                syncHttpGet(base + "/api/sync/hashes"));
            if (rd.has("error")) {
                toastOnUi("Sync failed: " + rd.getString("error"));
                return;
            }
            org.json.JSONArray rf = rd.getJSONArray("files");
            for (int i = 0; i < rf.length(); i++) {
                org.json.JSONObject fo = rf.getJSONObject(i);
                p.remoteMap.put(fo.getString("path"),
                    fo.optString("sha256", ""));
            }
            p.localMap = syncLocalHashes();
            java.util.Map<String, String> baseMap =
                new java.util.HashMap<>();
            try {
                String saved = getSharedPreferences("ghostide",
                    MODE_PRIVATE).getString("syncBase:" + base, "");
                if (!saved.isEmpty()) {
                    org.json.JSONObject bo =
                        new org.json.JSONObject(saved);
                    java.util.Iterator<String> it = bo.keys();
                    while (it.hasNext()) {
                        String k = it.next();
                        baseMap.put(k, bo.getString(k));
                    }
                }
            } catch (Exception ignored) {}
            java.util.Map<String, String> src =
                pull ? p.remoteMap : p.localMap;
            java.util.Map<String, String> dst =
                pull ? p.localMap : p.remoteMap;
            for (String path : src.keySet()) {
                String s = src.get(path);
                if (!dst.containsKey(path)) {
                    p.copy.add(path);
                    continue;
                }
                String d = dst.get(path);
                if (s == null || d == null
                        || s.isEmpty() || d.isEmpty()) {
                    p.conflict.add(path);
                    continue;
                }
                if (s.equals(d)) {
                    p.skip.add(path);
                    continue;
                }
                String b = baseMap.get(path);
                if (b != null && d.equals(b) && !s.equals(b))
                    p.copy.add(path);
                else p.conflict.add(path);
            }
            for (String path : dst.keySet())
                if (!src.containsKey(path)) p.destOnly++;
            java.util.Collections.sort(p.copy);
            java.util.Collections.sort(p.conflict);
            pendingSync = p;
            showSyncPlan(p, baseMap);
        } catch (Exception e) {
            toastOnUi("Sync failed: " + e.getMessage()
                + " - is the desktop IDE running in LAN mode on "
                + "the same WiFi?");
        }
    }

    private void showSyncPlan(final SyncPlanData p,
            final java.util.Map<String, String> baseMap) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                StringBuilder m = new StringBuilder();
                m.append(p.copy.size()).append(" file(s) to copy, ")
                 .append(p.skip.size()).append(" unchanged, ")
                 .append(p.conflict.size()).append(" conflict(s), ")
                 .append(p.destOnly)
                 .append(" only on the receiving side (left alone).");
                if (!p.conflict.isEmpty()) {
                    m.append("\n\nConflicts (changed on both "
                        + "sides - you will choose per file):");
                    for (String c : p.conflict)
                        m.append("\n• ").append(c);
                }
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle(p.pull ? "Pull plan" : "Push plan")
                    .setMessage(m.toString())
                    .setPositiveButton("Continue",
                        new DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(DialogInterface d,
                                    int w) {
                                if (p.conflict.isEmpty())
                                    startSyncExecute(p, baseMap);
                                else
                                    askSyncResolution(p, baseMap, 0);
                            }
                        })
                    .setNegativeButton("Cancel", null)
                    .show();
            }
        });
    }

    private void askSyncResolution(final SyncPlanData p,
            final java.util.Map<String, String> baseMap,
            final int idx) {
        final String path = p.conflict.get(idx);
        new AlertDialog.Builder(this)
            .setTitle("Conflict: " + path)
            .setMessage("This file changed on both the phone "
                + "and the PC since the last sync.")
            .setItems(new CharSequence[] {
                    "Keep mine (phone)",
                    "Keep theirs (PC)",
                    "Keep both (theirs saved as a .conflict copy)"},
                new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        p.resolutions.put(path,
                            w == 0 ? "mine"
                            : w == 1 ? "theirs" : "both");
                        if (idx + 1 < p.conflict.size())
                            askSyncResolution(p, baseMap, idx + 1);
                        else startSyncExecute(p, baseMap);
                    }
                })
            .setNegativeButton("Cancel sync", null)
            .show();
    }

    private void startSyncExecute(final SyncPlanData p,
            final java.util.Map<String, String> baseMap) {
        new Thread(new Runnable() {
            @Override public void run() {
                executeSync(p, baseMap);
            }
        }).start();
    }

    private String syncReadRemote(String base, String path)
            throws Exception {
        org.json.JSONObject d = new org.json.JSONObject(
            syncHttpGet(base + "/api/file?path="
                + java.net.URLEncoder.encode(path, "UTF-8")));
        if (d.has("error")) throw new Exception(d.getString("error"));
        return d.getString("content");
    }

    private String syncReadLocal(String path)
            throws java.io.IOException {
        File f = new File(server.workspaceDir(), path);
        return new String(readAllBytes(f),
            java.nio.charset.StandardCharsets.UTF_8);
    }

    // Write to the PC through its guarded apply. Returns
    // false when the guard held the file back.
    private boolean syncWriteRemote(String base, String path,
            String content, String guardHash) throws Exception {
        org.json.JSONArray arr = new org.json.JSONArray();
        org.json.JSONObject fo = new org.json.JSONObject();
        fo.put("path", path);
        fo.put("content", content);
        arr.put(fo);
        org.json.JSONObject guard = new org.json.JSONObject();
        guard.put(path, guardHash == null ? "" : guardHash);
        org.json.JSONObject payload = new org.json.JSONObject();
        payload.put("files", arr);
        payload.put("guard", guard);
        byte[] bytes = payload.toString().getBytes(
            java.nio.charset.StandardCharsets.UTF_8);
        java.net.HttpURLConnection conn = (java.net.HttpURLConnection)
            new java.net.URL(base + "/api/sync/apply")
                .openConnection();
        conn.setRequestMethod("POST");
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(60000);
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json");
        OutputStream o = conn.getOutputStream();
        o.write(bytes);
        o.close();
        org.json.JSONObject d = new org.json.JSONObject(
            readAll(conn.getInputStream()));
        if (d.has("error")) throw new Exception(d.getString("error"));
        return d.optJSONArray("guarded") == null
            || d.optJSONArray("guarded").length() == 0;
    }

    // Write a phone file, guarded by the plan-time local
    // hash ("" = the file was absent). False = held back.
    private boolean syncWriteLocal(String path, String content,
            String guardHash) throws java.io.IOException {
        File root = server.workspaceDir();
        File dest = new File(root, path);
        String cur = "";
        if (dest.isFile())
            cur = syncSha256(readAllBytes(dest));
        if (!cur.equals(guardHash == null ? "" : guardHash))
            return false;
        if (dest.getParentFile() != null)
            dest.getParentFile().mkdirs();
        FileOutputStream o = new FileOutputStream(dest);
        o.write(content.getBytes(
            java.nio.charset.StandardCharsets.UTF_8));
        o.close();
        return true;
    }

    private void executeSync(SyncPlanData p,
            java.util.Map<String, String> baseMap) {
        int applied = 0, guarded = 0, failed = 0;
        boolean localTouched = false;
        String date = new java.text.SimpleDateFormat("yyyyMMdd",
            java.util.Locale.US).format(new java.util.Date());
        List<String> paths = new ArrayList<>();
        paths.addAll(p.copy);
        for (String c : p.conflict) paths.add(c);
        java.util.Map<String, String> src =
            p.pull ? p.remoteMap : p.localMap;
        java.util.Map<String, String> dst =
            p.pull ? p.localMap : p.remoteMap;
        for (String path : paths) {
            String action = p.copy.contains(path) ? "copy"
                : p.resolutions.get(path);
            if (action == null) action = "hold";
            try {
                if (action.equals("copy")
                        || action.equals("both")) {
                    // The winning content at the path: for
                    // copy it is the source's; for both it
                    // is the phone's ("mine").
                    String win;
                    boolean winFromRemote;
                    if (action.equals("copy")) {
                        winFromRemote = p.pull;
                    } else {
                        winFromRemote = false;
                    }
                    win = winFromRemote
                        ? syncReadRemote(p.base, path)
                        : syncReadLocal(path);
                    boolean ok;
                    if (p.pull) {
                        ok = syncWriteLocal(path, win,
                            dst.get(path));
                        localTouched = localTouched || ok;
                    } else {
                        ok = syncWriteRemote(p.base, path, win,
                            dst.get(path));
                    }
                    if (ok) applied++; else guarded++;
                    if (action.equals("both") && ok) {
                        // Preserve the PC version beside
                        // the winner, on both sides.
                        String theirs = syncReadRemote(
                            p.base, path);
                        String cname = path + ".conflict-"
                            + date;
                        if (syncWriteLocal(cname, theirs, ""))
                            applied++;
                        else guarded++;
                        localTouched = true;
                        if (syncWriteRemote(p.base, cname,
                                theirs, ""))
                            applied++;
                        else guarded++;
                    }
                } else if (action.equals("mine")) {
                    // Phone content wins on both sides.
                    String mine = syncReadLocal(path);
                    if (p.pull) {
                        if (syncWriteRemote(p.base, path, mine,
                                src.get(path)))
                            applied++;
                        else guarded++;
                    } else {
                        if (syncWriteRemote(p.base, path, mine,
                                dst.get(path)))
                            applied++;
                        else guarded++;
                    }
                } else if (action.equals("theirs")) {
                    // PC content wins on both sides.
                    String theirs = syncReadRemote(p.base, path);
                    if (syncWriteLocal(path, theirs,
                            p.localMap.get(path)))
                        applied++;
                    else guarded++;
                    localTouched = true;
                }
                // "hold" cannot occur: every conflict was
                // resolved in the dialog chain.
            } catch (Exception e) {
                failed++;
            }
        }
        if (guarded == 0 && failed == 0) {
            // Save the agreed hashes as the next base.
            try {
                org.json.JSONObject next =
                    new org.json.JSONObject();
                for (String path : p.skip)
                    next.put(path, src.get(path));
                for (String path : paths) {
                    String action = p.copy.contains(path)
                        ? "copy" : p.resolutions.get(path);
                    if (action == null) continue;
                    if (action.equals("theirs"))
                        next.put(path, p.remoteMap.get(path));
                    else if (action.equals("mine")
                            || action.equals("copy")
                            || action.equals("both"))
                        next.put(path, p.pull
                            ? p.remoteMap.get(path)
                            : p.localMap.get(path));
                    if (action.equals("both"))
                        next.put(path + ".conflict-" + date,
                            p.remoteMap.get(path));
                }
                getSharedPreferences("ghostide", MODE_PRIVATE)
                    .edit().putString("syncBase:" + p.base,
                        next.toString()).apply();
            } catch (Exception ignored) {}
        }
        toastOnUi("Sync done: " + applied + " file(s) written"
            + (guarded > 0 ? ", " + guarded + " held back "
                + "(changed since the plan - sync again to "
                + "re-plan)" : "")
            + (failed > 0 ? ", " + failed + " failed" : ""));
        if (localTouched) reloadIdeOnUi();
    }

    private static boolean isTextFile(File f) {
        if (f.length() > 512 * 1024) return false;
        String n = f.getName().toLowerCase(java.util.Locale.US);
        int dot = n.lastIndexOf('.');
        if (dot < 0) return true;
        String ext = n.substring(dot + 1);
        String[] ok = {"py", "js", "ts", "jsx", "tsx", "json", "md",
            "txt", "html", "css", "java", "c", "h", "cpp", "sh", "xml",
            "yml", "yaml", "toml", "ini", "cfg", "csv", "gitignore"};
        for (String e : ok) if (e.equals(ext)) return true;
        return false;
    }

    private static String readAll(InputStream in)
            throws java.io.IOException {
        java.io.ByteArrayOutputStream b =
            new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) >= 0) b.write(buf, 0, n);
        in.close();
        return new String(b.toByteArray(),
            java.nio.charset.StandardCharsets.UTF_8);
    }

    private static String readTextFile(File f)
            throws java.io.IOException {
        return readAll(new FileInputStream(f));
    }

    /* v3.35.0: the back decision, shared by the legacy
       onBackPressed() (pre-API 33) and the predictive-
       back callback (PlatformBack, API 33+ with the
       manifest opt-in). In-app steps happen first -
       help returns to the IDE, then the WebView's own
       history (page/panel navigation) - and false means
       "at the root": the caller exits (super.onBackPressed
       on the legacy path, finish() on the dispatcher
       path, which is the platform's own default there).
       The web layer registers no back interception of
       its own; its contribution to back is exactly the
       WebView history this reads. */
    private boolean handleBackPressed() {
        if (inHelp) {
            inHelp = false;
            if (brain.isLoaded()) { startIde(); return true; }
        }
        if (webView != null && webView.canGoBack() && !inHelp) {
            webView.goBack();
            return true;
        }
        return false;
    }

    @Override
    public void onBackPressed() {
        if (!handleBackPressed()) super.onBackPressed();
    }

    // ---------------- workspace seeding ----------------

    private void seedWorkspace() {
        try {
            File ws = new File(getFilesDir(), "workspace");
            if (ws.exists() && ws.list() != null && ws.list().length > 0) {
                return;
            }
            ws.mkdirs();
            String[] seeds = getAssets().list("playground");
            if (seeds == null) return;
            for (String name : seeds) {
                InputStream in = getAssets().open("playground/" + name);
                FileOutputStream out = new FileOutputStream(
                    new File(ws, name));
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) >= 0) out.write(buf, 0, n);
                in.close();
                out.close();
            }
        } catch (Exception ignored) {
            // Seeding is a convenience; the IDE works with an empty folder.
        }
    }

    private void ui(Runnable r) { runOnUiThread(r); }
}
