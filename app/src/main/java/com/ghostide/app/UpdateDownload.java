package com.ghostide.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * In-app APK update download + verification (v3.29).
 *
 * Follows the DownloadService patterns (HttpURLConnection
 * streaming, SHA-256 over the finished file, discard on
 * mismatch) but is deliberately separate: DownloadService is
 * bound to model variants, while an update APK is a one-shot
 * artifact described by the update manifest (url + sha256 +
 * sizeBytes). The download lands in app-private storage
 * (filesDir/update/), is verified against BOTH the manifest
 * size and the manifest SHA-256, and only a verified file is
 * ever handed to the Android installer. On any mismatch the
 * file is deleted and no install is offered.
 *
 * State is exposed through statics, like DownloadService,
 * for the GhostNative bridge to poll.
 */
public class UpdateDownload {

    public enum State { IDLE, RUNNING, VERIFIED, ERROR, CANCELLED }

    public static volatile State state = State.IDLE;
    public static volatile long bytesDone = 0;
    public static volatile long totalBytes = 0;
    public static volatile String errorText = "";
    public static volatile String version = "";
    public static volatile String sha256 = "";

    private static volatile boolean cancelRequested = false;
    private static Thread worker;

    public static File dir(Context c) {
        return new File(c.getFilesDir(), "update");
    }

    public static File file(Context c) {
        return new File(dir(c), "ghostide-update.apk");
    }

    private static File part(Context c) {
        return new File(dir(c), "ghostide-update.apk.part");
    }

    public static boolean isRunning() {
        return state == State.RUNNING;
    }

    /** Start downloading + verifying one manifest entry. */
    public static synchronized boolean start(final Context c,
            final String url, final String expectedSha,
            final long expectedSize, final String forVersion) {
        if (worker != null && worker.isAlive()) return false;
        if (url == null || !url.startsWith("https://"))
            return false;
        if (expectedSha == null
                || !expectedSha.matches("[0-9a-fA-F]{64}"))
            return false;
        if (expectedSize <= 0) return false;
        cancelRequested = false;
        state = State.RUNNING;
        bytesDone = 0;
        totalBytes = expectedSize;
        errorText = "";
        version = forVersion == null ? "" : forVersion;
        sha256 = expectedSha.toLowerCase(
            java.util.Locale.US);
        final Context app = c.getApplicationContext();
        worker = new Thread(new Runnable() {
            @Override public void run() {
                runDownload(app, url, expectedSha, expectedSize);
            }
        }, "ghostide-update-download");
        worker.start();
        return true;
    }

    public static void cancel() {
        cancelRequested = true;
    }

    private static void runDownload(Context c, String url,
            String expectedSha, long expectedSize) {
        HttpURLConnection conn = null;
        File part = part(c);
        try {
            dir(c).mkdirs();
            // No resume for an update APK: a stale partial
            // from another version must never be completed
            // and verified as if it were this one.
            if (part.exists()) part.delete();
            File done = file(c);
            if (done.exists()) done.delete();
            conn = (HttpURLConnection) new URL(url)
                .openConnection();
            conn.setConnectTimeout(30000);
            conn.setReadTimeout(60000);
            conn.connect();
            int code = conn.getResponseCode();
            if (code != 200)
                throw new Exception("server returned HTTP " + code);
            InputStream in = conn.getInputStream();
            OutputStream out = new FileOutputStream(part);
            byte[] buf = new byte[1 << 16];
            long doneBytes = 0;
            int n;
            while ((n = in.read(buf)) >= 0) {
                if (cancelRequested) {
                    out.close();
                    in.close();
                    part.delete();
                    state = State.CANCELLED;
                    return;
                }
                out.write(buf, 0, n);
                doneBytes += n;
                bytesDone = doneBytes;
                if (doneBytes > expectedSize) break;
            }
            out.close();
            in.close();
            if (doneBytes != expectedSize) {
                part.delete();
                throw new Exception("size mismatch - expected "
                    + expectedSize + " bytes, got " + doneBytes
                    + ". The file was discarded.");
            }
            String sha = sha256Of(part);
            if (!sha.equalsIgnoreCase(expectedSha)) {
                part.delete();
                throw new Exception("verification failed - "
                    + "the downloaded file's SHA-256 does not "
                    + "match the update manifest. The file "
                    + "was discarded.");
            }
            if (!part.renameTo(file(c)))
                throw new Exception("could not move the "
                    + "verified update into place");
            state = State.VERIFIED;
        } catch (Exception e) {
            try { if (part.exists()) part.delete(); }
            catch (Exception ignored) {}
            errorText = String.valueOf(e.getMessage());
            state = State.ERROR;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /**
     * Hand the verified APK to the Android installer.
     * Returns "started", "need-permission" (the unknown-apps
     * settings screen was opened; call again after the user
     * returns) or "not-ready".
     */
    public static String install(Context c) {
        if (state != State.VERIFIED || !file(c).isFile())
            return "not-ready";
        try {
            if (Build.VERSION.SDK_INT >= 26
                    && !c.getPackageManager()
                        .canRequestPackageInstalls()) {
                Intent s = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + c.getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(s);
                return "need-permission";
            }
            Uri uri = new Uri.Builder()
                .scheme("content")
                .authority(GhostShareProvider.AUTHORITY)
                .appendPath("update")
                .appendPath("ghostide-update.apk")
                .build();
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri,
                "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
            return "started";
        } catch (Exception e) {
            errorText = String.valueOf(e.getMessage());
            return "not-ready";
        }
    }

    /** Status as a small JSON object for the bridge poll. */
    public static String statusJson() {
        long total = totalBytes;
        int percent = total > 0
            ? (int) Math.min(100, bytesDone * 100 / total) : 0;
        return "{"
            + "\"state\":\"" + state.name().toLowerCase(
                java.util.Locale.US) + "\""
            + ",\"bytesDone\":" + bytesDone
            + ",\"totalBytes\":" + total
            + ",\"percent\":" + percent
            + ",\"version\":\"" + jsonEsc(version) + "\""
            + ",\"shaShort\":\"" + (sha256.length() >= 12
                ? sha256.substring(0, 12) : sha256) + "\""
            + ",\"error\":\"" + jsonEsc(errorText) + "\""
            + "}";
    }

    private static String jsonEsc(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"")
            .replace("\n", " ").replace("\r", " ");
    }

    private static String sha256Of(File f) throws Exception {
        java.security.MessageDigest md =
            java.security.MessageDigest.getInstance("SHA-256");
        java.io.FileInputStream in =
            new java.io.FileInputStream(f);
        byte[] buf = new byte[1 << 16];
        int n;
        while ((n = in.read(buf)) >= 0) md.update(buf, 0, n);
        in.close();
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest())
            sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
