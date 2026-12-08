package com.ghostide.app;

/**
 * Mobile Cycle 3 (M2): on-device supervision, the pure
 * decisions behind the approval notification and the
 * agent-run foreground service. v3.38.0 adds the
 * completion-alert decisions (kind, title, body, the
 * posted/foreground/denied word). No Android imports,
 * so the JVM suite (SvTest) can pin every word.
 *
 * Privacy rule, by construction: a notification carries
 * the task TITLE and nothing else. The title is the
 * user's own one-line name for the work; command text,
 * file contents and paths never enter this class, so
 * they can never reach a lock screen.
 */
public final class Supervision {

    public static final String APPROVAL_CHANNEL =
        "ghostide-approvals";
    public static final String APPROVAL_CHANNEL_NAME =
        "GhostIDE approvals";
    public static final int APPROVAL_ID = 2202;

    public static final String RUN_CHANNEL =
        "ghostide-running";
    public static final String RUN_CHANNEL_NAME =
        "GhostIDE agent runs";
    public static final int RUN_ID = 2203;

    /** Intent extra set by the approval notification. */
    public static final String EXTRA_APPROVAL =
        "com.ghostide.app.extra.APPROVAL";

    /* v3.38.0: background completion alerts. The same
       privacy rule as the approval notification: a
       completion notification carries the run's NAME
       (the user's own one-line task title, or the
       project name) and its outcome - never code, never
       chat text, never a file path. The channel is the
       pre-existing job-completions channel (the id is
       kept so users' channel settings survive); each
       completion gets its own id from DONE_ID_BASE up,
       grouped under DONE_GROUP so a burst of finishes
       bundles instead of flooding the shade. */
    public static final String DONE_CHANNEL =
        "ghostide-jobs";
    public static final String DONE_CHANNEL_NAME =
        "GhostIDE job completions";
    public static final String DONE_GROUP =
        "ghostide.completions";
    public static final int DONE_ID_BASE = 2300;

    /** Intent extra set by a completion notification:
        the kind of thing that finished ("agent",
        "plan", "tests" or "models"). */
    public static final String EXTRA_COMPLETION =
        "com.ghostide.app.extra.COMPLETION";

    public static final int TITLE_MAX = 80;

    private Supervision() {}

    /**
     * The one-line task name a notification may carry:
     * whitespace (including newlines) collapsed, capped,
     * never empty.
     */
    public static String cleanTitle(String title) {
        if (title == null) return "An agent task";
        String t = title.replaceAll("\\s+", " ").trim();
        if (t.isEmpty()) return "An agent task";
        if (t.length() > TITLE_MAX)
            t = t.substring(0, TITLE_MAX).trim();
        return t;
    }

    public static String approvalTitle() {
        return "Approval waiting";
    }

    public static String approvalBody(String taskTitle) {
        return cleanTitle(taskTitle)
            + " is waiting for your approval.";
    }

    public static String runTitle() {
        return "Agent running";
    }

    public static String runBody(String taskTitle) {
        return cleanTitle(taskTitle) + " is running. "
            + "If Android closes the app, the run stops "
            + "safely and can be resumed from the Tasks "
            + "panel.";
    }

    /**
     * POST_NOTIFICATIONS is a runtime permission only
     * from API 33; before that, holding the manifest
     * permission is the whole story.
     */
    public static boolean permissionGranted(int sdkInt,
            boolean granted) {
        return sdkInt < 33 || granted;
    }

    /**
     * Post the approval notification only when it adds
     * something: the user is away from the app (in the
     * app, the approval is already on screen in front
     * of them) and the system will actually show it.
     */
    public static boolean shouldNotify(boolean foreground,
            boolean granted) {
        return !foreground && granted;
    }

    /* ---------- v3.38.0: completion alerts ---------- */

    /**
     * The completion kinds a notification tap can route
     * to. Anything else is not a kind: the sanitizer
     * answers "" and the tap simply opens the app.
     */
    public static String completionKind(String raw) {
        if (raw == null) return "";
        if (raw.equals("agent") || raw.equals("plan")
                || raw.equals("tests")
                || raw.equals("models")
                || raw.equals("backup"))
            return raw;
        return "";
    }

    /**
     * The completion decision, as a word the page can
     * log or show: "posted" (the notification is up),
     * "foreground" (the user is in the app; the finish
     * is already on their screen) or "denied"
     * (notifications are off for GhostIDE, so nothing
     * was posted).
     */
    public static String completionWord(boolean foreground,
            boolean granted) {
        if (foreground) return "foreground";
        if (!granted) return "denied";
        return "posted";
    }

    /** Title for a completion notification. */
    public static String doneTitle(String kind, boolean ok) {
        String what;
        if ("plan".equals(kind)) what = "Plan run";
        else if ("tests".equals(kind))
            what = "Fix-my-tests run";
        else if ("models".equals(kind))
            what = "Model download";
        else if ("backup".equals(kind))
            what = "Scheduled backup";
        else what = "Agent run";
        return what + (ok ? " finished" : " failed");
    }

    /**
     * Body for a completion notification: the run's
     * name (cleaned like every notification title) and
     * the outcome. Nothing else ever goes in - no code,
     * no chat text, no error strings.
     */
    public static String doneBody(String name, boolean ok) {
        return cleanTitle(name) + (ok
            ? " finished. Open GhostIDE to see the result."
            : " did not finish. Open GhostIDE to see "
                + "what happened.");
    }
}
