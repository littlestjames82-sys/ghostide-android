package com.ghostide.app;

import android.content.Context;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Bundled-git support, split out of IdeServer
 * (hardening plan item 10, Oct 2026). Owns the git
 * asset unpacking, the git environment, and every
 * git invocation (local ops plus the GitHub-connect
 * network runs with askpass token auth). Process
 * execution itself stays with the server's single
 * runProcess, injected here as a Runner, so there
 * is exactly one process implementation.
 */
final class GitSupport {
    static final class Result {
        int code; String stdout; String stderr; long ms;
    }

    interface Runner {
        Result run(List<String> cmd, File cwd,
                int timeoutSec, Map<String, String> env)
                throws IOException;
    }

    static Result result(int code, String stdout,
            String stderr, long ms) {
        Result r = new Result();
        r.code = code; r.stdout = stdout;
        r.stderr = stderr; r.ms = ms;
        return r;
    }

    private static String msg(Exception e) {
        return e.getMessage() == null
            ? e.toString() : e.getMessage();
    }

    private final Context ctx;
    private final File workspace;
    private final Runner runner;

    GitSupport(Context ctx, File workspace, Runner runner) {
        this.ctx = ctx;
        this.workspace = workspace;
        this.runner = runner;
    }



    /* Same contract as IdeServer.deleteRecursive:
       delete a tree, failing loudly on a stuck file. */
    private static void deleteRecursive(File f)
            throws IOException {
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null)
                for (File k : kids) deleteRecursive(k);
        }
        if (f.exists() && !f.delete())
            throw new IOException("could not delete "
                + f.getName());
    }

    /* ---------------- Roadmap G11: bundled git ----------------
       Termux git 2.56 staged exactly like the Python runtime:
       libgitbin.so (multicall binary) + libgitremotehttp.so in
       nativeLibraryDir, GIT_EXEC_PATH a filesDir directory of
       symlinks giving the binaries their dashed names, and
       GIT_TEMPLATE_DIR the unpacked templates asset. */

    File gitTemplatesDir() {
        return new File(ctx.getFilesDir(), "git-templates");
    }

    File gitExecDir() {
        return new File(ctx.getFilesDir(), "gitexec");
    }

    /* The Termux git build has a compiled-in default CA
       path under com.termux, which does not exist on a
       phone without Termux + ca-certificates installed,
       so HTTPS clone/fetch/pull/push died with "error
       adding trust anchors from file: /data/data/
       com.termux/files/usr/etc/tls/cert.pem". Ship the
       Mozilla CA bundle as an asset (curl.se cacert.pem)
       and point git at the extracted copy via
       GIT_SSL_CAINFO. TLS verification stays ON. */
    File gitCaBundleFile() {
        return new File(ctx.getFilesDir(),
            "ca-certificates.pem");
    }

    private boolean ensureCaBundle() {
        try {
            java.io.InputStream in =
                ctx.getAssets().open("ca-certificates.pem");
            java.io.ByteArrayOutputStream bos =
                new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0)
                bos.write(buf, 0, n);
            in.close();
            byte[] want = bos.toByteArray();
            File f = gitCaBundleFile();
            if (f.isFile() && f.length() == want.length) {
                byte[] have = java.nio.file.Files
                    .readAllBytes(f.toPath());
                if (java.util.Arrays.equals(have, want))
                    return true;
            }
            FileOutputStream fo = new FileOutputStream(f);
            fo.write(want);
            fo.close();
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    /* Point link at target, repairing a stale link.
       Android moves nativeLibraryDir on every app
       update, so a symlink created by the previous
       install dangles at the old path. File.exists()
       is false for a dangling symlink, and symlink()
       then fails EEXIST - the old create-if-missing
       code swallowed that and left git unable to exec
       git-remote-https from GIT_EXEC_PATH ("unable to
       find remote helper for 'https'") after every
       update. Compare the actual link target and
       recreate on any mismatch. deleteIfExists
       removes the link itself, never its target. */
    /* Last ensureNativeLink failure, surfaced in the
       network-git diagnostic instead of swallowed: a
       silent repair failure looks exactly like the
       stale-link bug it was meant to fix. */
    static volatile String lastLinkError = null;

    static void ensureNativeLink(File link, String target) {
        try {
            String cur = null;
            try {
                cur = android.system.Os.readlink(
                    link.getAbsolutePath());
            } catch (Exception notALink) { }
            if (target.equals(cur)) return;
            java.nio.file.Files.deleteIfExists(link.toPath());
            android.system.Os.symlink(target,
                link.getAbsolutePath());
        } catch (Exception ex) {
            lastLinkError = link.getName() + ": " + msg(ex);
        }
    }

    /* Compact one-line diagnostic appended to a failed
       network git op's stderr so the UI error shows
       why the https helper could not run: exec dir,
       native lib dir, each helper link's target and
       whether that target exists / is executable, and
       the last link-repair error. No token, no URL. */
    static String gitDiag(File edir, String nl) {
        StringBuilder sb = new StringBuilder("[diag exec=");
        sb.append(edir.getAbsolutePath());
        sb.append(" nl=").append(nl);
        String[] names = {"git", "git-remote-http",
            "git-remote-https"};
        for (String name : names) {
            File link = new File(edir, name);
            String cur = null;
            try {
                cur = android.system.Os.readlink(
                    link.getAbsolutePath());
            } catch (Exception notALink) { }
            sb.append(' ').append(name).append("->");
            if (cur == null) {
                sb.append(link.exists()
                    ? "(not a link)" : "(missing)");
            } else {
                File t = new File(cur);
                sb.append(cur)
                    .append(t.exists() ? " exists" : " DANGLING")
                    .append(t.canExecute()
                        ? " exec" : " noexec");
            }
        }
        if (lastLinkError != null)
            sb.append(" linkErr=").append(lastLinkError);
        sb.append(']');
        return sb.toString();
    }

    String gitDiag() {
        return gitDiag(gitExecDir(),
            ctx.getApplicationInfo().nativeLibraryDir);
    }

    String gitBin() {
        return new File(ctx.getApplicationInfo().nativeLibraryDir,
            "libgitbin.so").getAbsolutePath();
    }

    synchronized boolean ensureGitAssets() {
        File tdir = gitTemplatesDir();
        File stamp = new File(tdir, ".ready-2.56");
        File edir = gitExecDir();
        if (!stamp.isFile()) {
            java.util.zip.ZipInputStream zin = null;
            try {
                if (tdir.exists()) deleteRecursive(tdir);
                tdir.mkdirs();
                zin = new java.util.zip.ZipInputStream(
                    ctx.getAssets().open("git-templates.zip"));
                java.util.zip.ZipEntry e;
                byte[] buf = new byte[16384];
                while ((e = zin.getNextEntry()) != null) {
                    File f = new File(tdir, e.getName());
                    if (!PathCheck.inside(tdir, f)) continue;
                    if (e.isDirectory()) { f.mkdirs(); continue; }
                    if (f.getParentFile() != null)
                        f.getParentFile().mkdirs();
                    FileOutputStream fo = new FileOutputStream(f);
                    int n;
                    while ((n = zin.read(buf)) > 0)
                        fo.write(buf, 0, n);
                    fo.close();
                }
                zin.close();
                zin = null;
                FileOutputStream so = new FileOutputStream(stamp);
                so.write(1);
                so.close();
            } catch (Exception ex) {
                if (zin != null) {
                    try { zin.close(); } catch (Exception z) {}
                }
                return false;
            }
        }
        try {
            edir.mkdirs();
            String nl = ctx.getApplicationInfo().nativeLibraryDir;
            String[][] links = {
                {"git", "libgitbin.so"},
                {"git-upload-pack", "libgitbin.so"},
                {"git-receive-pack", "libgitbin.so"},
                {"git-upload-archive", "libgitbin.so"},
                {"git-remote-http", "libgitremotehttp.so"},
                {"git-remote-https", "libgitremotehttp.so"},
            };
            for (String[] l : links)
                ensureNativeLink(new File(edir, l[0]),
                    new File(nl, l[1]).getAbsolutePath());
        } catch (Exception ignored) {}
        return ensureCaBundle();
    }

    Map<String, String> gitEnv() {
        Map<String, String> env = new HashMap<>();
        String nl = ctx.getApplicationInfo().nativeLibraryDir;
        env.put("LD_LIBRARY_PATH", nl);
        env.put("GIT_EXEC_PATH",
            gitExecDir().getAbsolutePath());
        /* Helper lookup falls back to PATH when
           GIT_EXEC_PATH misses; put gitexec first so
           git-remote-https resolves either way. Keep
           the system dirs the askpass script needs. */
        env.put("PATH", gitExecDir().getAbsolutePath()
            + ":/system/bin:/system/xbin");
        env.put("GIT_TEMPLATE_DIR",
            gitTemplatesDir().getAbsolutePath());
        env.put("GIT_CONFIG_NOSYSTEM", "1");
        env.put("GIT_SSL_CAINFO",
            gitCaBundleFile().getAbsolutePath());
        env.put("HOME", ctx.getFilesDir().getAbsolutePath());
        env.put("GIT_PAGER", "cat");
        env.put("PAGER", "cat");
        return env;
    }

    /* Runs the bundled git in the workspace. Throws with a
       plain message when git cannot start at all. */
    Result gitRun(List<String> args,
            Map<String, String> extraEnv) throws IOException {
        if (!ensureGitAssets())
            throw new IOException("git assets could not be "
                + "unpacked");
        List<String> cmd = new ArrayList<>();
        cmd.add(gitBin());
        cmd.addAll(args);
        Map<String, String> env = gitEnv();
        if (extraEnv != null) env.putAll(extraEnv);
        try {
            return runner.run(cmd, workspace, 30, env);
        } catch (IOException ioe) {
            throw new IOException("bundled git failed to start "
                + "on this device: " + msg(ioe));
        }
    }

    Result gitRun(List<String> args)
            throws IOException {
        return gitRun(args, null);
    }

    /* GitHub connect (v2.08): network git with token
       auth that never lands in .git/config. The token
       travels in an env var; a tiny askpass script in
       the app-private files dir answers git's prompts
       from it. */
    private File askpassFile() {
        File f = new File(ctx.getFilesDir(), "askpass.sh");
        if (!f.exists()) {
            try {
                java.io.FileOutputStream o =
                    new java.io.FileOutputStream(f);
                o.write(("#!/bin/sh\n"
                    + "case \"$1\" in\n"
                    + "*Username*) echo \"x-access-token\" ;;\n"
                    + "*) echo \"$GHOSTIDE_GH_TOKEN\" ;;\n"
                    + "esac\n").getBytes(
                        StandardCharsets.UTF_8));
                o.close();
                // R2: owner-only, even inside the
                // app sandbox.
                f.setReadable(false, false);
                f.setReadable(true, true);
                f.setWritable(false, false);
                f.setWritable(true, true);
                f.setExecutable(true);
            } catch (Exception ignored) { }
        }
        return f;
    }

    static String repoNameFromUrl(String url) {
        String clean = url == null ? "" : url.trim();
        while (clean.endsWith("/"))
            clean = clean.substring(0, clean.length() - 1);
        if (clean.endsWith(".git"))
            clean = clean.substring(0, clean.length() - 4);
        String[] parts = clean.split("[/:]");
        for (int i = parts.length - 1; i >= 0; i--)
            if (!parts[i].isEmpty()) return parts[i];
        return "";
    }

    Result gitNetRun(List<String> args,
            String token, int timeoutSec) throws IOException {
        if (!ensureGitAssets())
            throw new IOException("git assets could not be "
                + "unpacked");
        List<String> cmd = new ArrayList<>();
        cmd.add(gitBin());
        cmd.addAll(args);
        Map<String, String> env = gitEnv();
        env.put("GIT_TERMINAL_PROMPT", "0");
        if (token != null && !token.isEmpty()) {
            env.put("GIT_ASKPASS",
                askpassFile().getAbsolutePath());
            env.put("GHOSTIDE_GH_TOKEN", token);
        }
        try {
            Result r = runner.run(cmd, workspace,
                timeoutSec, env);
            if (r.code != 0)
                r.stderr = (r.stderr == null ? "" : r.stderr)
                    + "\n" + gitDiag();
            return r;
        } catch (IOException ioe) {
            throw new IOException("bundled git failed to "
                + "start on this device: " + msg(ioe)
                + " " + gitDiag());
        }
    }

    /* Mobile Cycle 2 (M4): clone arguments. The default
       clone is shallow - depth 1, single branch - because
       on a phone the history is almost never the point and
       a large repo's full history is the difference between
       seconds and minutes on a mobile connection. A full
       clone is the explicit opt-in. server.py builds the
       same arguments for the same request body, so the two
       servers cannot drift on this. */
    static List<String> cloneArgs(String url, String dir,
            boolean full, int depth) {
        List<String> args = new ArrayList<>();
        args.add("clone");
        if (!full) {
            args.add("--depth");
            args.add(String.valueOf(depth > 0 ? depth : 1));
            args.add("--single-branch");
        }
        args.add(url);
        args.add(dir);
        return args;
    }

    static List<String> gitArgs(String... a) {
        List<String> l = new ArrayList<>();
        for (String s : a) l.add(s);
        return l;
    }
}
