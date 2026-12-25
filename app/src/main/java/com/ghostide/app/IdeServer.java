package com.ghostide.app;

import android.content.Context;
import android.content.res.AssetManager;

import com.ghostbot.app.LlamaBrain;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Semaphore;

/**
 * In-app HTTP server for the standalone GhostIDE phone app.
 *
 * Serves the bundled web IDE (assets/www) and implements the same
 * /api contract as the desktop server.py, but chat and infill are
 * answered by the ON-DEVICE llama.cpp engine (LlamaBrain) instead of
 * a network proxy: the phone is the whole stack. Files live in the
 * app-private workspace folder.
 */
public final class IdeServer {
    private static final int MAX_BODY_BYTES =
        64 * 1024 * 1024;
    // v2.35: the read phase (headers + body) gets
    // 30 s per blocking read, not 15 min - a
    // socket that trickles or stalls cannot hold
    // a handler thread hostage. Writes are not
    // bounded by this (long streaming responses
    // stay legal); the cap below bounds how many
    // connections can be in flight at once.
    private static final int READ_TIMEOUT_MS = 30000;
    private static final Semaphore CONN_SLOTS =
        new Semaphore(32);
    static final int PORT = 18763;
    static final String VERSION = "3.74.0";
    private volatile String modelName;

    void setModelName(String n) { modelName = n; }

    private static final String[] CUT_MARKERS = {
        "<|im_start|>", "<|im_end|>", "<|endoftext|>",
        "<|fim_suffix|>", "<|fim_middle|>", "<|fim_pad|>",
        "<|file_sep|>"
    };

    private final Context ctx;
    private final LlamaBrain brain;
    private final File workspace;
    // v3.62.0: the app-private files dir (the roots
    // registry + the extra-root folders live here).
    private final File filesDir;
    // v3.51.0: SSH remote workspace session (SshRemote);
    // non-null means the file APIs proxy to SFTP and
    // every other API refuses honestly. Disconnect (or
    // server stop) tears the session down.
    private SshRemote sshSession;
    // Roadmap G38: classroom view state (in memory only).
    private String csCode;
    private String csHost;
    private String csStateJson;
    private final java.util.List<String> csNotes =
        new java.util.ArrayList<>();

    // Symbol index (Roadmap G1): cached defs + references,
    // invalidated by a (path, size, mtime) fingerprint.
    private String symCacheFp = null;
    private List<String[]> symCacheDefs = null;
    private Map<String, List<String[]>> symCacheRefs = null;
    private Map<String, String> symCacheTexts = new LinkedHashMap<>();
    private int symCacheFiles = 0;
    private static final java.util.regex.Pattern SYM_PY_DEF =
        java.util.regex.Pattern.compile(
            "^(\\s*)(?:async\\s+)?def\\s+([A-Za-z_]\\w*)");
    private static final java.util.regex.Pattern SYM_PY_CLASS =
        java.util.regex.Pattern.compile(
            "^(\\s*)class\\s+([A-Za-z_]\\w*)");
    private static final java.util.regex.Pattern SYM_PY_VAL =
        java.util.regex.Pattern.compile(
            "^([A-Za-z_]\\w*)\\s*=(?!=)");
    private static final java.util.regex.Pattern SYM_JS_FUNC =
        java.util.regex.Pattern.compile(
            "^\\s*(?:async\\s+)?function\\s+([A-Za-z_$][\\w$]*)");
    private static final java.util.regex.Pattern SYM_JS_CLASS =
        java.util.regex.Pattern.compile(
            "^\\s*class\\s+([A-Za-z_$][\\w$]*)");
    private static final java.util.regex.Pattern SYM_JS_VAL =
        java.util.regex.Pattern.compile(
            "^\\s*(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s*=(?!=)");

    private synchronized void ensureSymbolIndex() {
        List<File> files = new ArrayList<>();
        collectTextFiles(workspace, files);
        StringBuilder fpb = new StringBuilder();
        List<File> kept = new ArrayList<>();
        for (File f : files) {
            if (f.length() > 512 * 1024) continue;
            kept.add(f);
            fpb.append(f.getPath()).append(':').append(f.length())
               .append(':').append(f.lastModified()).append(';');
        }
        String fp = String.valueOf(fpb.toString().hashCode());
        if (fp.equals(symCacheFp) && symCacheDefs != null) return;
        List<String[]> defs = new ArrayList<>();
        Map<String, String> texts = new LinkedHashMap<>();
        Set<String> names = new HashSet<>();
        for (File f : kept) {
            String rel = workspace.toURI().relativize(
                f.toURI()).getPath();
            String text;
            try { text = readFile(f); } catch (Exception e) {
                continue;
            }
            texts.put(rel, text);
            boolean py = rel.endsWith(".py");
            String[] lines = text.split("\n", -1);
            for (int i = 0; i < lines.length; i++) {
                String ln = lines[i];
                String name = null;
                String kind = null;
                java.util.regex.Matcher m;
                if (py) {
                    if ((m = SYM_PY_DEF.matcher(ln)).find()) {
                        name = m.group(2);
                        kind = m.group(1).isEmpty()
                            ? "function" : "method";
                    } else if ((m = SYM_PY_CLASS.matcher(ln)).find()) {
                        name = m.group(2);
                        kind = "class";
                    } else if ((m = SYM_PY_VAL.matcher(ln)).find()) {
                        name = m.group(1);
                        kind = "value";
                    }
                } else {
                    if ((m = SYM_JS_FUNC.matcher(ln)).find()) {
                        name = m.group(1);
                        kind = "function";
                    } else if ((m = SYM_JS_CLASS.matcher(ln)).find()) {
                        name = m.group(1);
                        kind = "class";
                    } else if ((m = SYM_JS_VAL.matcher(ln)).find()) {
                        name = m.group(1);
                        kind = "value";
                    }
                }
                if (name != null) {
                    defs.add(new String[]{name, kind, rel,
                        String.valueOf(i + 1)});
                    names.add(name);
                }
            }
        }
        Map<String, List<String[]>> refs = new HashMap<>();
        if (!names.isEmpty()) {
            List<String> sorted = new ArrayList<>(names);
            Collections.sort(sorted, new java.util.Comparator<String>() {
                @Override public int compare(String a, String b) {
                    return b.length() - a.length();
                }
            });
            StringBuilder alt = new StringBuilder();
            for (int i = 0; i < sorted.size(); i++) {
                if (i > 0) alt.append('|');
                alt.append(java.util.regex.Pattern.quote(sorted.get(i)));
            }
            java.util.regex.Pattern big =
                java.util.regex.Pattern.compile(
                    "\\b(" + alt + ")\\b");
            for (Map.Entry<String, String> e : texts.entrySet()) {
                String[] lines = e.getValue().split("\n", -1);
                for (int i = 0; i < lines.length; i++) {
                    java.util.regex.Matcher m = big.matcher(lines[i]);
                    while (m.find()) {
                        List<String[]> lst = refs.get(m.group(1));
                        if (lst == null) {
                            lst = new ArrayList<>();
                            refs.put(m.group(1), lst);
                        }
                        String t = lines[i].trim();
                        if (t.length() > 160)
                            t = t.substring(0, 160);
                        lst.add(new String[]{e.getKey(),
                            String.valueOf(i + 1), t});
                    }
                }
            }
        }
        symCacheDefs = defs;
        symCacheRefs = refs;
        symCacheTexts = texts;
        symCacheFiles = texts.size();
        symCacheFp = fp;
    }

    /** Repo map (Roadmap G2): symbols grouped by file, ranked
     *  by reference counts, whole files dropped past budget. */
    private String buildRepoMap(int budget) {
        Map<String, List<String[]>> byFile = new LinkedHashMap<>();
        for (String[] d : symCacheDefs) {
            List<String[]> lst = byFile.get(d[2]);
            if (lst == null) {
                lst = new ArrayList<>();
                byFile.put(d[2], lst);
            }
            lst.add(d);
        }
        List<Map.Entry<String, List<String[]>>> files =
            new ArrayList<>(byFile.entrySet());
        Collections.sort(files,
            new java.util.Comparator<Map.Entry<String, List<String[]>>>() {
                @Override public int compare(
                        Map.Entry<String, List<String[]>> a,
                        Map.Entry<String, List<String[]>> b) {
                    return fileRefScore(b) - fileRefScore(a);
                }
            });
        String header = "# Repo map - " + byFile.size()
            + " files, " + symCacheDefs.size()
            + " symbols (ranked by references)";
        StringBuilder out = new StringBuilder(header);
        int used = header.length() + 1;
        int shown = 0;
        for (Map.Entry<String, List<String[]>> e : files) {
            List<String[]> syms = new ArrayList<>(e.getValue());
            Collections.sort(syms,
                new java.util.Comparator<String[]>() {
                    @Override public int compare(String[] a,
                            String[] b) {
                        return refCount(b[0]) - refCount(a[0]);
                    }
                });
            StringBuilder block = new StringBuilder("## " + e.getKey());
            for (String[] s : syms) {
                block.append("\n- ").append(s[1]).append(' ')
                     .append(s[0]).append(" (line ").append(s[3])
                     .append(", ").append(refCount(s[0]))
                     .append(" refs)");
            }
            if (shown > 0
                    && used + block.length() + 1 > budget) {
                out.append("\n## ... +")
                   .append(files.size() - shown)
                   .append(" more files (over map budget)");
                break;
            }
            out.append('\n').append(block);
            used += block.length() + 1;
            shown++;
        }
        return out.toString();
    }

    private int refCount(String name) {
        List<String[]> r = symCacheRefs.get(name);
        return r == null ? 0 : r.size();
    }

    private int fileRefScore(Map.Entry<String, List<String[]>> e) {
        int total = 0;
        for (String[] s : e.getValue()) total += refCount(s[0]);
        return total;
    }

    // ---- Smart context (Roadmap G4): dependency-aware slice,
    // native port of the desktop builder. ----
    private static String normPath(String p) {
        String[] parts = p.split("/");
        List<String> out = new ArrayList<>();
        for (String part : parts) {
            if (part.isEmpty() || part.equals(".")) continue;
            if (part.equals("..")) {
                if (!out.isEmpty())
                    out.remove(out.size() - 1);
                continue;
            }
            out.add(part);
        }
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < out.size(); i++) {
            if (i > 0) b.append('/');
            b.append(out.get(i));
        }
        return b.toString();
    }

    private static String dirOf(String rel) {
        int i = rel.lastIndexOf('/');
        return i < 0 ? "" : rel.substring(0, i);
    }

    private Set<String> importsOf(String rel, String text,
            Set<String> allFiles) {
        Set<String> deps = new HashSet<>();
        if (rel.endsWith(".py")) {
            java.util.regex.Matcher m =
                java.util.regex.Pattern.compile(
                    "^\\s*(?:from|import)\\s+([\\w.]+)",
                    java.util.regex.Pattern.MULTILINE)
                    .matcher(text);
            while (m.find()) {
                String[] parts = m.group(1).split("\\.");
                for (int k = parts.length; k >= 1; k--) {
                    StringBuilder cand = new StringBuilder();
                    for (int j = 0; j < k; j++) {
                        if (j > 0) cand.append('/');
                        cand.append(parts[j]);
                    }
                    if (allFiles.contains(cand + ".py")) {
                        deps.add(cand + ".py");
                        break;
                    }
                    if (allFiles.contains(cand + "/__init__.py")) {
                        deps.add(cand + "/__init__.py");
                        break;
                    }
                }
            }
            String baseDir = dirOf(rel);
            java.util.regex.Matcher rm =
                java.util.regex.Pattern.compile(
                    "^\\s*from\\s*\\.([\\w.]*)\\s+import\\s+([\\w,\\s]+)",
                    java.util.regex.Pattern.MULTILINE)
                    .matcher(text);
            while (rm.find()) {
                String sub = rm.group(1);
                for (String nm : rm.group(2).split(",")) {
                    nm = nm.trim();
                    if (nm.isEmpty()) continue;
                    String cand = normPath(baseDir + "/"
                        + sub.replace('.', '/') + "/" + nm + ".py");
                    if (allFiles.contains(cand)) deps.add(cand);
                }
                if (!sub.isEmpty()) {
                    String cand = normPath(baseDir + "/"
                        + sub.replace('.', '/') + ".py");
                    if (allFiles.contains(cand)) deps.add(cand);
                }
            }
        } else {
            String baseDir = dirOf(rel);
            java.util.regex.Matcher m =
                java.util.regex.Pattern.compile(
                    "(?:from\\s+|require\\(\\s*)['\"](\\.[^'\"]+)['\"]")
                    .matcher(text);
            while (m.find()) {
                String target = normPath(baseDir + "/" + m.group(1));
                for (String cand : new String[]{target,
                        target + ".js", target + ".mjs",
                        target + "/index.js"}) {
                    if (allFiles.contains(cand)) {
                        deps.add(cand);
                        break;
                    }
                }
            }
        }
        deps.remove(rel);
        return deps;
    }

    private String smartContextJson(String seed, int budgetTokens)
            throws IOException {
        if (seed == null || seed.isEmpty())
            throw new IOException("Smart context needs a seed: "
                + "open the file you are working on first.");
        ensureSymbolIndex();
        Map<String, String> texts = symCacheTexts;
        if (!texts.containsKey(seed))
            throw new IOException("seed file not in the "
                + "workspace: " + seed);
        int budgetChars = Math.max(2000, budgetTokens * 4);
        Set<String> allFiles = texts.keySet();
        Map<String, Set<String>> importsMap = new HashMap<>();
        Map<String, Set<String>> importedBy = new HashMap<>();
        for (String rel : allFiles) {
            Set<String> ds = importsOf(rel, texts.get(rel), allFiles);
            importsMap.put(rel, ds);
            for (String d : ds) {
                Set<String> s = importedBy.get(d);
                if (s == null) {
                    s = new HashSet<>();
                    importedBy.put(d, s);
                }
                s.add(rel);
            }
        }
        Map<String, Set<String>> defsByName = new HashMap<>();
        for (String[] s : symCacheDefs) {
            Set<String> set = defsByName.get(s[0]);
            if (set == null) {
                set = new HashSet<>();
                defsByName.put(s[0], set);
            }
            set.add(s[2]);
        }
        String seedText = texts.get(seed);
        Set<String> usedNames = new HashSet<>();
        java.util.regex.Matcher tm =
            java.util.regex.Pattern.compile("[A-Za-z_]\\w+")
                .matcher(seedText);
        while (tm.find()) usedNames.add(tm.group());
        final Map<String, Integer> nScore = new HashMap<>();
        for (String nm : usedNames) {
            Set<String> pf = defsByName.get(nm);
            if (pf == null) continue;
            for (String p : pf) {
                if (!p.equals(seed))
                    nScore.put(p, nScore.containsKey(p)
                        ? nScore.get(p) + 1 : 1);
            }
        }
        List<String> neighbors = new ArrayList<>(nScore.keySet());
        Collections.sort(neighbors, new java.util.Comparator<String>() {
            @Override public int compare(String a, String b) {
                return nScore.get(b) - nScore.get(a);
            }
        });
        String base = seed.substring(seed.lastIndexOf('/') + 1);
        String stem = base.contains(".")
            ? base.substring(0, base.lastIndexOf('.')) : base;
        List<String> tests = new ArrayList<>();
        for (String p : allFiles) {
            if (p.equals(seed) || !p.contains(stem)) continue;
            String bn = p.substring(p.lastIndexOf('/') + 1);
            if (bn.startsWith("test_") || bn.contains("_test.")
                    || bn.contains(".test.")
                    || ("/" + p).contains("/tests/"))
                tests.add(p);
        }
        Collections.sort(tests);
        List<String[]> plan = new ArrayList<>();
        plan.add(new String[]{seed, "the file you are editing",
            "0.45"});
        List<String> seedImports = new ArrayList<>(
            importsMap.get(seed));
        Collections.sort(seedImports);
        for (String p : seedImports)
            plan.add(new String[]{p, "imported by the seed", "0.25"});
        for (String p : tests)
            plan.add(new String[]{p, "test for the seed", "0.20"});
        List<String> seedImporters = new ArrayList<>(
            importedBy.containsKey(seed)
                ? importedBy.get(seed) : new HashSet<String>());
        Collections.sort(seedImporters);
        for (String p : seedImporters)
            plan.add(new String[]{p, "imports the seed", "0.25"});
        for (String p : neighbors)
            plan.add(new String[]{p,
                "defines a symbol the seed uses", "0.20"});
        Set<String> seen = new HashSet<>();
        StringBuilder text = new StringBuilder();
        StringBuilder included = new StringBuilder("[");
        StringBuilder cut = new StringBuilder("[");
        StringBuilder cutText = new StringBuilder();
        int used = 0;
        int incCount = 0;
        boolean firstInc = true, firstCut = true;
        for (String[] item : plan) {
            String path = item[0];
            if (!seen.add(path)) continue;
            String content = texts.get(path);
            int cap = (int) (budgetChars
                * Double.parseDouble(item[2]));
            String piece = content.length() > cap
                ? content.substring(0, cap) : content;
            boolean truncated = content.length() > cap;
            int cost = piece.length() + path.length() + 60;
            if (incCount > 0 && used + cost > budgetChars) {
                if (!firstCut) cut.append(',');
                firstCut = false;
                cut.append("{\"path\":").append(Json.quote(path))
                   .append(",\"reason\":").append(Json.quote(item[1]))
                   .append('}');
                if (cutText.length() > 0) cutText.append(", ");
                cutText.append(path).append(" (").append(item[1])
                    .append(')');
                continue;
            }
            if (text.length() > 0) text.append("\n\n");
            text.append("===== ").append(path).append(" (full")
                .append(truncated ? ", truncated" : "")
                .append(", ").append(item[1]).append(") =====\n")
                .append(piece);
            used += piece.length() + path.length() + 60;
            incCount++;
            if (!firstInc) included.append(',');
            firstInc = false;
            included.append("{\"path\":").append(Json.quote(path))
                .append(",\"reason\":").append(Json.quote(item[1]))
                .append('}');
        }
        if (!firstCut) {
            if (text.length() > 0) text.append("\n\n");
            text.append("===== Also related (not included, "
                + "budget): ").append(cutText).append(" =====");
        }
        included.append(']');
        cut.append(']');
        int original = 0;
        for (String t : texts.values()) original += t.length();
        return "{\"text\":" + Json.quote(text.toString())
            + ",\"tokens\":" + Math.max(1, text.length() / 4)
            + ",\"originalTokens\":" + Math.max(1, original / 4)
            + ",\"files\":" + incCount
            + ",\"mode\":\"smart\",\"budget\":" + budgetTokens
            + ",\"over\":false,\"included\":" + included
            + ",\"cut\":" + cut + "}";
    }

    private String symbolsJson(List<String[]> defs) {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < defs.size(); i++) {
            String[] d = defs.get(i);
            if (i > 0) b.append(',');
            b.append("{\"name\":").append(Json.quote(d[0]))
             .append(",\"kind\":").append(Json.quote(d[1]))
             .append(",\"path\":").append(Json.quote(d[2]))
             .append(",\"line\":").append(d[3]).append('}');
        }
        return b.append(']').toString();
    }
    private volatile boolean running = false;
    private volatile ServerSocket socket;
    // v3.59: the web preview's LAN sharing rebinds the
    // listening socket to all interfaces; every other
    // state of the app is loopback-only, as always.
    private volatile boolean lanBound = false;

    /* Mobile Cycle 1 (M5): the installed build's version
       code, read from the package manager so /api/health
       reports the code of the APK actually running. The
       web bundle carries only version names, so this is
       the one place the running versionCode is knowable
       from the JS side; the APK update check compares
       against it. 0 when the package lookup fails. */
    private int installedVersionCode() {
        try {
            android.content.pm.PackageInfo pi =
                ctx.getPackageManager().getPackageInfo(
                    ctx.getPackageName(), 0);
            if (android.os.Build.VERSION.SDK_INT >= 28)
                return (int) pi.getLongVersionCode();
            return pi.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    IdeServer(Context ctx, LlamaBrain brain, String modelName) {
        this.ctx = ctx.getApplicationContext();
        this.brain = brain;
        this.modelName = modelName;
        this.workspace = new File(this.ctx.getFilesDir(), "workspace");
        this.workspace.mkdirs();
        this.filesDir = this.ctx.getFilesDir();
        this.backupService = new BackupService(
            this.workspace, new BackupService.JsonSink() {
                @Override public void send(OutputStream out,
                        String json) throws IOException {
                    sendJson(out, json);
                }
                @Override public void send(OutputStream out,
                        int status, String json)
                        throws IOException {
                    sendJson(out, status, json);
                }
            }, VERSION);
        this.git = new GitSupport(this.ctx, this.workspace,
            new GitSupport.Runner() {
                @Override public GitSupport.Result run(
                        List<String> cmd, File cwd,
                        int timeoutSec,
                        Map<String, String> env)
                        throws IOException {
                    ProcResult r = runProcess(cmd, cwd,
                        timeoutSec, env);
                    return GitSupport.result(r.code,
                        r.stdout, r.stderr, r.ms);
                }
            });
        try {
            this.gitTokens = GitTokenKeystore.forApp(this.ctx);
        } catch (Exception e) {
            this.gitTokens = null;
        }
        // DevDen Companion Phase 1: the hub's record
        // (settings + paired-device token hashes) rides
        // a Keystore-encrypted store file. If the store
        // cannot open, the hub runs in-memory only and
        // its status says persistence is unavailable -
        // pairing then lasts for this server run only.
        CompanionHub.Store companionStore = null;
        try {
            final GitTokenStore cs =
                GitTokenKeystore.forCompanion(this.ctx);
            companionStore = new CompanionHub.Store() {
                @Override public String load() {
                    return cs.tokenFor("companion.state");
                }
                @Override public void save(String s)
                        throws Exception {
                    cs.put("companion.state", s);
                }
                @Override public void clear() {
                    cs.remove("companion.state");
                }
            };
        } catch (Exception e) {
            companionStore = null;
        }
        this.companion = new CompanionHub(companionStore);
        // A companion the user left enabled rebinds the
        // LAN socket at start, so a paired DevDen
        // reconnects after an app restart without the
        // user re-toggling. Disabled (the default) is
        // loopback-only, as always.
        if (this.companion.enabled()) this.lanBound = true;
    }

    File workspaceDir() { return workspace; }

    private ServerSocket bindSocket(boolean lan)
            throws IOException {
        return new ServerSocket(PORT, 16, InetAddress
            .getByName(lan ? "0.0.0.0" : "127.0.0.1"));
    }

    // Last rebind failure, surfaced in preview status
    // instead of failing silently; null when the last
    // bind (or rollback) succeeded.
    private volatile String lastBindError = null;

    /* v3.59: swap the listening address under the
       running accept loop. The old socket must close
       BEFORE the fresh bind: binding the target address
       while the old socket is open collides with it
       (loopback vs wildcard included), so bind-then-swap
       can never succeed. Closing the old socket makes
       its accept() throw; the loop catches that, pauses,
       and re-reads the socket field. Only the web
       preview's LAN sharing ever asks for the LAN bind,
       and stopping the preview (or its sharing) rebinds
       back to loopback. On bind failure we roll back to
       the previous address and record lastBindError so
       preview status reports the bind that is real. */
    synchronized void setLanBound(boolean lan) {
        if (!running || lan == lanBound) {
            lanBound = lan;
            return;
        }
        ServerSocket old = socket;
        if (old != null) {
            try { old.close(); }
            catch (IOException ignored) { }
        }
        // Accept loop tolerates the gap: socket still
        // points at the closed old socket, accept()
        // throws, loop sleeps and re-reads the field.
        try {
            socket = bindSocket(lan);
            lanBound = lan;
            lastBindError = null;
        } catch (IOException e) {
            lastBindError = "bind "
                + (lan ? "LAN" : "loopback")
                + " failed: " + e.getMessage();
            // Roll back to the previous bind so the
            // server keeps serving on the address that
            // was real; lanBound stays unchanged.
            try {
                socket = bindSocket(lanBound);
            } catch (IOException rollback) {
                lastBindError += "; rollback failed: "
                    + rollback.getMessage();
                // socket stays the closed old socket;
                // the loop keeps retrying on sleep and
                // status reports the error.
            }
        }
    }

    /* The LAN bind has two explicit owners now: web
       preview sharing and DevDen Companion. The socket
       binds wide while EITHER is on and returns to
       loopback only when both are off, so stopping a
       preview never cuts a paired TV and disabling
       companion never cuts a shared preview. */
    private void updateLanBound() {
        boolean previewShare;
        synchronized (pvLock) {
            previewShare = pvActive && pvShare;
        }
        boolean companionOn = companion != null
            && companion.enabled();
        setLanBound(previewShare || companionOn);
    }

    synchronized void start() throws IOException {
        if (running) return;
        // v2.33: an interrupted restore is rolled
        // back before the server serves anything.
        backupService.reconcile();
        socket = bindSocket(lanBound);
        running = true;
        Thread t = new Thread(new Runnable() {
            @Override public void run() { loop(); }
        }, "ghostide-server");
        t.setDaemon(true);
        t.start();
    }

    private void loop() {
        while (running) {
            try {
                final Socket s = socket.accept();
                if (!CONN_SLOTS.tryAcquire()) {
                    // v2.35: connection cap - a flood
                    // of half-open sockets is refused
                    // at the door instead of spawning
                    // unbounded handler threads.
                    try { s.close(); }
                    catch (IOException ignored) { }
                    continue;
                }
                Thread t = new Thread(new Runnable() {
                    @Override public void run() { handle(s); }
                }, "ghostide-conn");
                t.setDaemon(true);
                t.start();
            } catch (IOException e) {
                if (running) {
                    try { Thread.sleep(50); } catch (InterruptedException ignored) {}
                }
            }
        }
    }

    // ---------------- v3.59: live-reload web preview ----------------
    // The phone mirror of server.py's PREVIEW section:
    // same routes, same gate, same snippet (the pure
    // half lives in PreviewSupport). State is in-memory
    // per server run. The one phone-only fact: this
    // server normally binds loopback only, so LAN
    // sharing REBINDS the socket while a shared preview
    // runs (see setLanBound) and binds back at stop.
    // Change detection mirrors the desktop: saves
    // through the file routes bump the generation at
    // once; a poller thread re-stats the tree every
    // 1.5 s to catch edits made outside the IDE.
    private final Object pvLock = new Object();
    private boolean pvActive = false;
    private String pvEntry = null;
    private boolean pvShare = false;
    private String pvToken = null;
    private int pvGen = 0;
    private List<String> pvLastFiles =
        new ArrayList<>();
    private boolean pvLastCssOnly = false;
    private long pvStartedAt = 0;
    private boolean pvPollCapped = false;
    private boolean pvPollerStarted = false;
    private static final long PV_POLL_MS = 1500;
    private static final int PV_FILE_CAP = 8000;
    private static final java.util.Set<String> PV_SKIP =
        new java.util.HashSet<>(Arrays.asList(
            ".git", "node_modules", ".ghostide",
            ".ghostide-history", "__pycache__",
            "ghostide-snapshots"));

    private void pvNoteChanges(List<String> changed) {
        if (changed == null || changed.isEmpty()) return;
        synchronized (pvLock) {
            if (!pvActive) return;
            pvGen++;
            pvLastFiles = new ArrayList<>(
                changed.subList(0, Math.min(
                    changed.size(), 50)));
            boolean css = true;
            for (String f : changed)
                if (!f.toLowerCase(java.util.Locale.US)
                        .endsWith(".css")) {
                    css = false;
                    break;
                }
            pvLastCssOnly = css;
        }
    }

    private void pvNoteChange(String rel) {
        pvNoteChanges(Collections.singletonList(rel));
    }

    private void pvStopInternal() {
        synchronized (pvLock) {
            pvActive = false;
            pvEntry = null;
            pvShare = false;
            pvToken = null;
            pvLastFiles = new ArrayList<>();
            pvLastCssOnly = false;
            pvStartedAt = 0;
        }
        // Back to loopback unless companion holds the
        // LAN bind (shared ownership, updateLanBound).
        updateLanBound();
    }

    private String pvStatusJson() {
        synchronized (pvLock) {
            StringBuilder b = new StringBuilder();
            b.append("{\"active\":").append(pvActive)
             .append(",\"entry\":")
             .append(pvEntry == null ? "null"
                     : Json.quote(pvEntry))
             .append(",\"share\":").append(pvShare)
             .append(",\"gen\":").append(pvGen)
             .append(",\"token\":")
             .append(pvActive && pvToken != null
                     ? Json.quote(pvToken) : "null")
             .append(",\"lastFiles\":[");
            for (int i = 0; i < pvLastFiles.size(); i++) {
                if (i > 0) b.append(',');
                b.append(Json.quote(pvLastFiles.get(i)));
            }
            b.append("],\"lastCssOnly\":")
             .append(pvLastCssOnly)
             .append(",\"startedAt\":")
             .append(pvActive ? pvStartedAt / 1000 : 0)
             .append(",\"port\":").append(PORT)
             .append(",\"lanMode\":").append(lanBound)
             .append(",\"bindError\":")
             .append(lastBindError == null ? "null"
                     : Json.quote(lastBindError))
             .append(",\"tls\":false")
             .append(",\"ips\":[");
            boolean first = true;
            for (String ip : lanIps()) {
                if (!first) b.append(',');
                first = false;
                b.append(Json.quote(ip));
            }
            b.append("],\"pollSeconds\":1.5")
             .append(",\"pollCapped\":")
             .append(pvPollCapped)
             .append(",\"phone\":true}");
            return b.toString();
        }
    }

    private List<String> lanIps() {
        List<String> out = new ArrayList<>();
        try {
            java.util.Enumeration<java.net.NetworkInterface>
                ifs = java.net.NetworkInterface
                    .getNetworkInterfaces();
            while (ifs != null && ifs.hasMoreElements()) {
                java.net.NetworkInterface ni =
                    ifs.nextElement();
                if (!ni.isUp() || ni.isLoopback())
                    continue;
                java.util.Enumeration<InetAddress> addrs =
                    ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (a instanceof java.net.Inet4Address
                            && (a.isSiteLocalAddress()
                                || a.isLinkLocalAddress()))
                        out.add(a.getHostAddress());
                }
            }
        } catch (Exception ignored) { }
        Collections.sort(out);
        return out;
    }

    private Map<String, long[]> pvSnapshot() {
        Map<String, long[]> snap = new HashMap<>();
        pvWalk(workspace, workspace, snap);
        return snap;
    }

    private void pvWalk(File root, File dir,
                        Map<String, long[]> snap) {
        if (snap.size() >= PV_FILE_CAP) return;
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            if (snap.size() >= PV_FILE_CAP) {
                pvPollCapped = true;
                return;
            }
            if (k.isDirectory()) {
                if (!PV_SKIP.contains(k.getName()))
                    pvWalk(root, k, snap);
            } else if (k.isFile()) {
                String rel = root.toURI().relativize(
                    k.toURI()).getPath();
                snap.put(rel, new long[]{
                    k.length(), k.lastModified()});
            }
        }
    }

    private void pvEnsurePoller() {
        synchronized (pvLock) {
            if (pvPollerStarted) return;
            pvPollerStarted = true;
        }
        Thread t = new Thread(new Runnable() {
            @Override public void run() {
                Map<String, long[]> snap = null;
                while (true) {
                    try {
                        boolean active;
                        synchronized (pvLock) {
                            active = pvActive;
                        }
                        if (active) {
                            pvPollCapped = false;
                            Map<String, long[]> cur =
                                pvSnapshot();
                            if (snap == null) {
                                snap = cur;
                            } else {
                                List<String> changed =
                                    new ArrayList<>();
                                for (Map.Entry<String,
                                        long[]> e
                                        : cur.entrySet()) {
                                    long[] was = snap.get(
                                        e.getKey());
                                    if (was == null
                                            || was[0]
                                                != e.getValue()[0]
                                            || was[1]
                                                != e.getValue()[1])
                                        changed.add(
                                            e.getKey());
                                }
                                for (String k
                                        : snap.keySet())
                                    if (!cur.containsKey(k))
                                        changed.add(k);
                                if (!changed.isEmpty())
                                    pvNoteChanges(changed);
                                snap = cur;
                            }
                        } else {
                            snap = null;
                        }
                    } catch (Exception ignored) { }
                    try {
                        Thread.sleep(PV_POLL_MS);
                    } catch (InterruptedException e) {
                        return;
                    }
                }
            }
        }, "ghostide-preview-poll");
        t.setDaemon(true);
        t.start();
    }

    private void pvHead(OutputStream out, int status,
                        String type, int length,
                        String setCookie, String location)
            throws IOException {
        String reason = status == 200 ? "OK"
            : status == 302 ? "Found"
            : status == 400 ? "Bad Request"
            : status == 403 ? "Forbidden"
            : status == 404 ? "Not Found" : "Error";
        StringBuilder h = new StringBuilder();
        h.append("HTTP/1.1 ").append(status).append(' ')
         .append(reason)
         .append("\r\nContent-Type: ").append(type)
         .append("\r\nCache-Control: no-store\r\n");
        if (length >= 0)
            h.append("Content-Length: ").append(length)
             .append("\r\n");
        if (setCookie != null)
            h.append("Set-Cookie: ").append(setCookie)
             .append("\r\n");
        if (location != null)
            h.append("Location: ").append(location)
             .append("\r\n");
        h.append("Connection: close\r\n\r\n");
        synchronized (out) {
            out.write(h.toString().getBytes(
                StandardCharsets.UTF_8));
            out.flush();
        }
    }

    private void pvServe(Socket s, OutputStream out,
                         String target, String cookieHdr)
            throws IOException {
        if (sshSession != null) {
            sendJson(out, 400, "{\"error\":"
                + Json.quote(SshRemote.REFUSAL)
                + ",\"code\":\"ssh-workspace\"}");
            return;
        }
        String path = target;
        String query = "";
        int q = target.indexOf('?');
        if (q >= 0) {
            path = target.substring(0, q);
            query = target.substring(q + 1);
        }
        String given = queryParam(query, "k");
        boolean fromQuery = given != null;
        if (!fromQuery)
            given = PreviewSupport.cookieToken(cookieHdr);
        boolean loop = sshLoopback(s);
        boolean active, share;
        String token, entry;
        int gen;
        synchronized (pvLock) {
            active = pvActive;
            share = pvShare;
            token = pvToken;
            entry = pvEntry;
            gen = pvGen;
        }
        String[] gate = PreviewSupport.gate(
            loop, active, share, token, given);
        if (!"0".equals(gate[0])) {
            sendJson(out, Integer.parseInt(gate[0]),
                "{\"error\":" + Json.quote(gate[1]) + "}");
            return;
        }
        String setCookie = null;
        if (fromQuery && given != null)
            setCookie = "ghostpreview=" + given
                + "; Path=/preview; HttpOnly; SameSite=Lax";
        if (path.equals("/preview")
                || path.equals("/preview/")) {
            String loc = "/preview/"
                + java.net.URLEncoder.encode(
                    entry == null ? "index.html" : entry,
                    "UTF-8").replace("+", "%20")
                .replace("%2F", "/");
            if (fromQuery && given != null)
                loc += "?k=" + java.net.URLEncoder
                    .encode(given, "UTF-8");
            pvHead(out, 302, "text/plain", 0,
                   setCookie, loc);
            return;
        }
        String rel = PreviewSupport.decodeRel(
            path.substring("/preview/".length()));
        if (rel == null) {
            sendJson(out, 400,
                "{\"error\":\"bad path\"}");
            return;
        }
        if (rel.equals("__events")) {
            pvEvents(out, query);
            return;
        }
        if (PreviewSupport.isSnapshotPath(rel)) {
            // v3.60.0: baselines are tool artifacts,
            // never site content.
            sendJson(out, 404, "{\"error\":\"visual "
                + "snapshots are not served by the "
                + "preview\"}");
            return;
        }
        File p;
        try {
            p = safe(rel);
        } catch (IOException e) {
            sendJson(out, 403,
                "{\"error\":\"path escapes workspace\"}");
            return;
        }
        if (p.isDirectory()) {
            File idx = new File(p, "index.html");
            if (idx.isFile()) {
                p = idx;
            } else {
                sendJson(out, 404, "{\"error\":"
                    + Json.quote("no index.html in " + rel)
                    + "}");
                return;
            }
        }
        if (!p.isFile()) {
            sendJson(out, 404, "{\"error\":"
                + Json.quote("no such file: " + rel) + "}");
            return;
        }
        byte[] data = readBytes(p);
        String ctype = PreviewSupport.contentType(
            p.getName());
        if (ctype.startsWith("text/html")) {
            String text = new String(data,
                StandardCharsets.UTF_8);
            // A lossy decode would corrupt the page;
            // only inject when the bytes round-trip.
            if (Arrays.equals(
                    text.getBytes(StandardCharsets.UTF_8),
                    data))
                data = PreviewSupport.inject(text, gen)
                    .getBytes(StandardCharsets.UTF_8);
        }
        pvHead(out, 200, ctype, data.length,
               setCookie, null);
        synchronized (out) {
            out.write(data);
            out.flush();
        }
    }

    private void pvEvents(OutputStream out, String query)
            throws IOException {
        long since;
        try {
            since = Long.parseLong(
                queryParam(query, "since") == null
                    ? "0" : queryParam(query, "since"));
        } catch (NumberFormatException e) {
            sendJson(out, 400,
                "{\"error\":\"bad since\"}");
            return;
        }
        long deadline = System.currentTimeMillis()
            + 25000;
        while (true) {
            int gen;
            List<String> files;
            boolean css, active;
            synchronized (pvLock) {
                gen = pvGen;
                files = pvLastFiles;
                css = pvLastCssOnly;
                active = pvActive;
            }
            if (!active) {
                sendJson(out, 404,
                    "{\"error\":\"web preview is off\"}");
                return;
            }
            if (gen != since
                    || System.currentTimeMillis()
                        >= deadline) {
                StringBuilder b = new StringBuilder();
                b.append("{\"gen\":").append(gen)
                 .append(",\"files\":[");
                if (gen != since) {
                    for (int i = 0; i < files.size(); i++) {
                        if (i > 0) b.append(',');
                        b.append(Json.quote(files.get(i)));
                    }
                }
                b.append("],\"cssOnly\":")
                 .append(gen != since && css)
                 .append(",\"timeout\":")
                 .append(gen == since).append('}');
                sendJson(out, b.toString());
                return;
            }
            try {
                Thread.sleep(200);
            } catch (InterruptedException e) {
                return;
            }
        }
    }

    // ---------------- DevDen Companion Phase 1 ----------------
    // Read-only session sharing with a paired DevDen
    // backend over the LAN (CompanionHub owns state).
    // Phone-side contract (DevDen companion_lan.py):
    //   POST /api/companion/pair {code, deviceName}
    //     -> {token, deviceId, protocolVersion: 1}
    //     401 bad/expired code, 403 companion disabled,
    //     429 rate-limited
    //   GET  /api/companion/session
    //   GET  /api/companion/events?since=<seq>&wait=<s>
    //   GET  /api/companion/sessions/<id>/diff?file=&offset=&limit=
    //   GET  /api/companion/sessions/<id>/log?offset=&limit=
    //     header X-Companion-Token; 401 unpaired/revoked,
    //     403 disabled or sharing toggle off, 404 unknown
    //     session/file
    // Phone-local only (loopback, for the pair panel /
    // settings UI and the WebView emitter):
    //   GET  /api/companion/status
    //   POST /api/companion/control {enabled, shareDiffs,
    //     shareLogs, regenerateCode, revokeDeviceId,
    //     revokeAll}
    //   POST /api/companion/ingest {type, payload, ...}
    // There is deliberately NO approval endpoint in
    // Phase 1: approvals stay on the phone, and a POST
    // to /api/companion/approvals/* is refused 403
    // phase1_read_only rather than silently 404ing.

    private String companionStatusJson() {
        long now = System.currentTimeMillis();
        String code = companion.currentCode(now);
        StringBuilder b = new StringBuilder();
        b.append("{\"protocolVersion\":")
         .append(CompanionHub.PROTOCOL_VERSION)
         .append(",\"readOnly\":true,\"phase\":1")
         .append(",\"enabled\":").append(companion.enabled())
         .append(",\"shareDiffs\":")
         .append(companion.shareDiffs())
         .append(",\"shareLogs\":")
         .append(companion.shareLogs())
         .append(",\"pairingCode\":")
         .append(code == null ? "null" : Json.quote(code))
         .append(",\"codeExpiresAt\":")
         .append(code == null ? "null" : Json.quote(
             CompanionHub.iso(companion.codeExpiresAt())))
         .append(",\"port\":").append(PORT)
         .append(",\"lanBound\":").append(lanBound)
         .append(",\"bindError\":")
         .append(lastBindError == null ? "null"
             : Json.quote(lastBindError))
         .append(",\"persistent\":")
         .append(companion.persistent())
         .append(",\"sessionId\":")
         .append(Json.quote(companion.sessionId()))
         .append(",\"devices\":")
         .append(companion.devicesJson())
         .append(",\"ips\":[");
        boolean first = true;
        for (String ip : lanIps()) {
            if (!first) b.append(',');
            first = false;
            b.append(Json.quote(ip));
        }
        return b.append("]}").toString();
    }

    private void companionRefuse(OutputStream out,
                                 int status, String error,
                                 String code)
            throws IOException {
        sendJson(out, status, "{\"error\":"
            + Json.quote(error) + ",\"code\":"
            + Json.quote(code) + "}");
    }

    /** Returns true when the read may proceed; sends
     * the 401/403 refusal itself otherwise. */
    private boolean companionReadGate(OutputStream out,
                                      String token)
            throws IOException {
        int gate = companion.readGate(token,
            System.currentTimeMillis());
        if (gate == 0) return true;
        if (gate == 403)
            companionRefuse(out, 403,
                "companion is disabled on the phone",
                "companion_disabled");
        else
            companionRefuse(out, 401,
                "companion pairing required or revoked",
                "companion_unpaired");
        return false;
    }

    private void handleCompanion(Socket s, OutputStream out,
            String method, String path, String query,
            byte[] body, String companionToken)
            throws IOException {
        boolean loopback = sshLoopback(s);
        long now = System.currentTimeMillis();
        if (path.startsWith("/api/companion/approvals")) {
            companionRefuse(out, 403, "phase1_read_only",
                "phase1_read_only");
            return;
        }
        if (path.equals("/api/companion/pair")) {
            if (!method.equals("POST")) {
                companionRefuse(out, 400,
                    "method not allowed", "bad_method");
                return;
            }
            Map<String, Object> d;
            try {
                d = Json.obj(Json.parse(new String(body,
                    StandardCharsets.UTF_8)));
            } catch (Exception e) {
                companionRefuse(out, 400, "bad JSON",
                    "invalid_request");
                return;
            }
            String ip = s.getInetAddress() != null
                ? s.getInetAddress().getHostAddress()
                : "?";
            CompanionHub.PairResult r = companion.pair(
                Json.str(d, "code", ""),
                Json.str(d, "deviceName", ""), ip, now);
            if (r.status != 200) {
                companionRefuse(out, r.status, r.error,
                    r.status == 403
                        ? "companion_disabled"
                        : r.status == 429
                            ? "rate_limited"
                            : "bad_pairing_code");
                return;
            }
            sendJson(out, "{\"token\":"
                + Json.quote(r.token)
                + ",\"deviceId\":" + Json.quote(r.deviceId)
                + ",\"protocolVersion\":"
                + CompanionHub.PROTOCOL_VERSION + "}");
            return;
        }
        if (path.equals("/api/companion/status")) {
            if (!loopback) {
                companionRefuse(out, 403,
                    "companion is controlled on the host",
                    "host_only");
                return;
            }
            if (!method.equals("GET")) {
                companionRefuse(out, 400,
                    "method not allowed", "bad_method");
                return;
            }
            sendJson(out, companionStatusJson());
            return;
        }
        if (path.equals("/api/companion/control")) {
            if (!loopback) {
                companionRefuse(out, 403,
                    "companion is controlled on the host",
                    "host_only");
                return;
            }
            if (!method.equals("POST")) {
                companionRefuse(out, 400,
                    "method not allowed", "bad_method");
                return;
            }
            Map<String, Object> d;
            try {
                d = Json.obj(Json.parse(new String(body,
                    StandardCharsets.UTF_8)));
            } catch (Exception e) {
                companionRefuse(out, 400, "bad JSON",
                    "invalid_request");
                return;
            }
            Boolean diffs = d.containsKey("shareDiffs")
                ? Boolean.valueOf(truthy(d.get("shareDiffs")))
                : null;
            Boolean logs = d.containsKey("shareLogs")
                ? Boolean.valueOf(truthy(d.get("shareLogs")))
                : null;
            if (diffs != null || logs != null)
                companion.setSharing(diffs, logs);
            String revokeId =
                Json.str(d, "revokeDeviceId", "");
            if (!revokeId.isEmpty())
                companion.revoke(revokeId);
            if (truthy(d.get("revokeAll")))
                companion.revokeAll();
            if (d.containsKey("enabled")) {
                companion.setEnabled(
                    truthy(d.get("enabled")), now);
                // Enabling binds the LAN socket wide;
                // disabling binds it back (unless a
                // shared preview holds it). The status
                // answer reports the bind that is real.
                updateLanBound();
            }
            if (truthy(d.get("regenerateCode")))
                companion.regenerateCode(now);
            sendJson(out, companionStatusJson());
            return;
        }
        if (path.equals("/api/companion/ingest")) {
            if (CompanionHub.ingestGate(loopback) != 0) {
                companionRefuse(out, 403,
                    "companion ingest is loopback-only",
                    "host_only");
                return;
            }
            if (!method.equals("POST")) {
                companionRefuse(out, 400,
                    "method not allowed", "bad_method");
                return;
            }
            Map<String, Object> d;
            try {
                d = Json.obj(Json.parse(new String(body,
                    StandardCharsets.UTF_8)));
            } catch (Exception e) {
                companionRefuse(out, 400, "bad JSON",
                    "invalid_request");
                return;
            }
            String[] r = companion.ingest(d, now);
            int status = Integer.parseInt(r[0]);
            if (status != 200) {
                companionRefuse(out, status, r[1],
                    status == 403
                        ? "companion_disabled"
                        : "invalid_event");
                return;
            }
            sendJson(out, "{\"ok\":true,\"accepted\":"
                + r[2] + ",\"nextSeq\":"
                + companion.nextSeq() + "}");
            return;
        }
        if (path.equals("/api/companion/session")) {
            if (!method.equals("GET")) {
                companionRefuse(out, 400,
                    "method not allowed", "bad_method");
                return;
            }
            if (!companionReadGate(out, companionToken))
                return;
            String label = android.os.Build.MODEL;
            sendJson(out, companion.snapshotJson(label,
                System.currentTimeMillis()));
            return;
        }
        if (path.equals("/api/companion/events")) {
            if (!method.equals("GET")) {
                companionRefuse(out, 400,
                    "method not allowed", "bad_method");
                return;
            }
            if (!companionReadGate(out, companionToken))
                return;
            long since = 0;
            double waitSec = 0;
            try {
                String sinceQ = queryParam(query, "since");
                if (!sinceQ.isEmpty())
                    since = Long.parseLong(sinceQ);
                String waitQ = queryParam(query, "wait");
                if (!waitQ.isEmpty())
                    waitSec = Double.parseDouble(waitQ);
            } catch (NumberFormatException e) {
                companionRefuse(out, 400,
                    "bad since/wait", "invalid_request");
                return;
            }
            String json;
            try {
                json = companion.eventsJson(since,
                    (long) (Math.max(0, Math.min(25,
                        waitSec)) * 1000),
                    System.currentTimeMillis());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
            // Revoked or disabled mid-poll: the gate is
            // re-checked after the wait, so a cut device
            // gets the refusal, never the events.
            if (!companionReadGate(out, companionToken))
                return;
            sendJson(out, json);
            return;
        }
        if (path.startsWith("/api/companion/sessions/")) {
            if (!method.equals("GET")) {
                companionRefuse(out, 400,
                    "method not allowed", "bad_method");
                return;
            }
            if (!companionReadGate(out, companionToken))
                return;
            String rest = path.substring(
                "/api/companion/sessions/".length());
            int slash = rest.indexOf('/');
            if (slash <= 0) {
                companionRefuse(out, 404,
                    "not found in GhostIDE session",
                    "not_found");
                return;
            }
            String sid;
            try {
                sid = java.net.URLDecoder.decode(
                    rest.substring(0, slash), "UTF-8");
            } catch (Exception e) {
                sid = rest.substring(0, slash);
            }
            String kind = rest.substring(slash + 1);
            int offset = 0;
            int limit = 50;
            try {
                String offQ = queryParam(query, "offset");
                if (!offQ.isEmpty())
                    offset = Integer.parseInt(offQ);
                String limQ = queryParam(query, "limit");
                if (!limQ.isEmpty())
                    limit = Integer.parseInt(limQ);
            } catch (NumberFormatException e) {
                companionRefuse(out, 400,
                    "bad offset/limit", "invalid_request");
                return;
            }
            String[] page;
            if (kind.equals("diff")) {
                page = companion.diffPage(sid,
                    queryParam(query, "file"),
                    offset, limit);
            } else if (kind.equals("log")) {
                page = companion.logPage(sid, offset, limit);
            } else {
                companionRefuse(out, 404,
                    "not found in GhostIDE session",
                    "not_found");
                return;
            }
            sendJson(out, Integer.parseInt(page[0]),
                page[1]);
            return;
        }
        companionRefuse(out, 404, "no such route",
            "not_found");
    }

    // ---------------- request handling ----------------

    private void handle(Socket s) {
        try {
            s.setSoTimeout(READ_TIMEOUT_MS);
            InputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();
            String headerBlock = readUntil(in, "\r\n\r\n");
            if (headerBlock == null) { s.close(); return; }
            // v2.35: LF-only header blocks parse too
            // (readUntil accepts both terminators);
            // normalize before splitting lines.
            String[] lines = headerBlock
                .replace("\r\n", "\n").split("\n");
            String[] first = lines[0].split(" ");
            if (first.length < 2
                    || !first[0].matches("[A-Z]+")) {
                sendJson(out, 400, "{\"error\":"
                    + "\"bad request line\"}");
                out.flush();
                s.close();
                return;
            }
            String method = first[0];
            String target = first[1];
            int contentLength = 0;
            String pairTokenHdr = "";
            String companionTokenHdr = "";
            String cookieHdr = "";
            String hdrError = null;
            int hdrStatus = 400;
            boolean clSeen = false;
            for (String ln : lines) {
                int c = ln.indexOf(':');
                if (c <= 0) continue;
                String hn = ln.substring(0, c).trim();
                String hv = ln.substring(c + 1).trim();
                if (hn.equalsIgnoreCase(
                        "Content-Length")) {
                    // v2.35: a second Content-Length
                    // (or a non-numeric one) is a
                    // hard refusal, never a silent
                    // last-wins / first-wins guess.
                    if (clSeen) {
                        if (hdrError == null)
                            hdrError =
                                "duplicate Content-Length";
                    } else {
                        clSeen = true;
                        try {
                            contentLength =
                                Integer.parseInt(hv);
                        } catch (
                            NumberFormatException nfe) {
                            if (hdrError == null)
                                hdrError =
                                    "bad Content-Length";
                        }
                    }
                }
                if (hn.equalsIgnoreCase(
                        "Transfer-Encoding")
                        && hdrError == null) {
                    // v2.35: bodies are length-framed
                    // only; chunked framing would be
                    // misread as body bytes.
                    hdrError =
                        "chunked transfer not supported";
                    hdrStatus = 501;
                }
                if (hn.equalsIgnoreCase(
                        "X-Pair-Token")) {
                    pairTokenHdr = hv;
                }
                if (hn.equalsIgnoreCase(
                        "X-Companion-Token")) {
                    // DevDen Companion read credential.
                    // Scoped to /api/companion/* only:
                    // it is never a PairHub token and
                    // grants nothing outside that prefix.
                    companionTokenHdr = hv;
                }
                if (hn.equalsIgnoreCase("Cookie")) {
                    // v3.59: the preview's cookie rides
                    // into route() for its own gate.
                    cookieHdr = hv;
                }
            }
            if (hdrError != null) {
                sendJson(out, hdrStatus, "{\"error\":"
                    + Json.quote(hdrError) + "}");
                out.flush();
                s.close();
                return;
            }
            if (contentLength < 0
                    || contentLength > MAX_BODY_BYTES) {
                // Hardening (audit P0): never allocate or
                // read an unbounded request body.
                sendJson(out, 413, "{\"error\":\"request "
                    + "body too large\"}");
                out.flush();
                s.close();
                return;
            }
            // Pair gate (item 12): non-loopback API
            // callers must hold a token from a code
            // join; the code itself is loopback-only.
            String reqPath = target.split("\\?")[0];
            boolean loopback = s.getInetAddress() != null
                && s.getInetAddress().isLoopbackAddress();
            if (reqPath.equals("/api/pair/code")) {
                if (!loopback) {
                    sendJson(out, 403, "{\"error\":"
                        + "\"pairing code is only shown "
                        + "on the host\"}");
                } else {
                    sendJson(out, "{\"code\":\"" + PairHub.CODE
                        + "\"}");
                }
                out.flush();
                s.close();
                return;
            }
            // Companion routes carry their OWN gate
            // (X-Companion-Token, pairing code, or
            // loopback-only control/ingest) in
            // handleCompanion; the PairHub gate must not
            // pre-empt it - a DevDen backend holds no
            // pair token, and a companion token must
            // never satisfy this gate for other routes.
            boolean companionPath = reqPath.startsWith(
                "/api/companion/");
            if (!loopback && reqPath.startsWith("/api/")
                    && !companionPath
                    && !reqPath.equals("/api/pair/join")
                    && !PairHub.validToken(pairTokenHdr)) {
                sendJson(out, 401, "{\"error\":"
                    + "\"pairing required\"}");
                out.flush();
                s.close();
                return;
            }
            if (!loopback && !companionPath
                    && "viewer".equals(
                        PairHub.roleOf(pairTokenHdr))
                    && method.equals("POST")
                    && !reqPath.equals("/api/pair/heartbeat")
                    && !reqPath.equals("/api/pair/join")) {
                sendJson(out, 403, "{\"error\":"
                    + "\"view-only guest\"}");
                out.flush();
                s.close();
                return;
            }
            if (reqPath.equals("/api/pair/policy")) {
                if (!loopback) {
                    sendJson(out, 403, "{\"error\":"
                        + "\"pairing policy is set "
                        + "on the host\"}");
                    out.flush();
                    s.close();
                    return;
                }
                if (method.equals("POST")) {
                    byte[] pBody = contentLength > 0
                        ? readN(in, contentLength)
                        : new byte[0];
                    try {
                        Map<String, Object> pD =
                            Json.obj(Json.parse(
                                new String(pBody,
                                    StandardCharsets.UTF_8)));
                        Object pV = pD.get("viewOnly");
                        PairHub.setPolicyViewOnly(
                            Boolean.TRUE.equals(pV)
                            || "true".equals(
                                String.valueOf(pV)));
                    } catch (Exception ignored) { }
                }
                sendJson(out, "{\"viewOnly\":"
                    + PairHub.policyViewOnly() + "}");
                out.flush();
                s.close();
                return;
            }
            if (reqPath.equals("/api/pair/revoke")) {
                // v2.32: the host ejects every guest
                // at once; ejected guests re-join
                // through the normal code prompt.
                if (!loopback) {
                    sendJson(out, 403, "{\"error\":"
                        + "\"guests are revoked "
                        + "on the host\"}");
                    out.flush();
                    s.close();
                    return;
                }
                if (method.equals("POST")) {
                    PairHub.revokeAll();
                }
                sendJson(out, "{\"ok\":true}");
                out.flush();
                s.close();
                return;
            }
            byte[] body;
            try {
                body = contentLength > 0
                    ? readN(in, contentLength)
                    : new byte[0];
            } catch (IOException ioe) {
                // v2.35: a truncated body is a 400,
                // never a zero-padded buffer routed
                // as if it were whole.
                sendJson(out, 400, "{\"error\":"
                    + "\"request body truncated\"}");
                out.flush();
                s.close();
                return;
            }
            // A15/A18: a route that throws before writing
            // gets the same {error} 400 the desktop server
            // returns, never a silently dropped connection.
            final boolean[] wrote = { false };
            java.io.OutputStream rout =
                new java.io.FilterOutputStream(out) {
                    @Override public void write(int b)
                            throws IOException {
                        wrote[0] = true;
                        super.write(b);
                    }
                    @Override public void write(byte[] b,
                            int off, int len)
                            throws IOException {
                        wrote[0] = true;
                        super.write(b, off, len);
                    }
                };
            try {
                route(s, rout, method, target, body,
                      cookieHdr, companionTokenHdr);
            } catch (Exception e) {
                if (!wrote[0]) {
                    try {
                        sendJson(out, 400, "{\"error\":"
                            + Json.quote("the request could "
                                + "not be handled: "
                                + trimTo(String.valueOf(
                                    e.getMessage()), 160))
                            + "}");
                    } catch (Exception ignored) {}
                }
            }
            out.flush();
            s.close();
        } catch (Exception e) {
            try { s.close(); } catch (Exception ignored) {}
        } finally {
            CONN_SLOTS.release();
        }
    }

    /* v3.51.0: SSH remote workspace helpers - the
       mirror of the desktop server's ssh glue. */
    private static boolean sshAllowed(String path,
                                      String method) {
        // Companion serves ingested session state, not
        // workspace files, so it keeps working while an
        // SSH workspace is active (its own gates apply).
        if (path.startsWith("/api/companion/"))
            return true;
        if (method.equals("GET")) {
            return path.equals("/api/health")
                || path.equals("/api/workspace")
                || path.equals("/api/trust")
                || path.equals("/api/files")
                || path.equals("/api/file")
                || path.equals("/api/file/chunk")
                || path.equals("/api/ssh/pubkey");
        }
        if (method.equals("POST")) {
            return path.equals("/api/workspace")
                || path.equals("/api/file")
                || path.equals("/api/file/delete")
                || path.equals("/api/dir")
                || path.equals("/api/file/rename")
                || path.equals("/api/ssh/connect")
                || path.equals("/api/ssh/disconnect");
        }
        return false;
    }

    private static String sshErrorJson(
            SshRemote.SshError e) {
        return "{\"error\":" + Json.quote(e.getMessage())
            + (e.code != null
                ? ",\"code\":" + Json.quote(e.code) : "")
            + "}";
    }

    private static boolean sshLoopback(Socket s) {
        return s.getInetAddress() != null
            && s.getInetAddress().isLoopbackAddress();
    }

    private File sshBinDir() {
        File dir = new File(ctx.getFilesDir(), "ssh-bin");
        try {
            dir.mkdirs();
            String nl = ctx.getApplicationInfo()
                .nativeLibraryDir;
            String[][] links = {
                {"ssh", "libsshbin.so"},
                {"sftp", "libsftpbin.so"},
                {"ssh-keygen", "libsshkeygenbin.so"},
                {"ssh-keyscan", "libsshkeyscanbin.so"},
            };
            /* Same stale-link repair as the git exec
               dir: nativeLibraryDir moves on update. */
            for (String[] l : links)
                GitSupport.ensureNativeLink(
                    new File(dir, l[0]),
                    new File(nl, l[1]).getAbsolutePath());
        } catch (Exception ignored) { }
        return dir;
    }

    private Map<String, String> sshEnv() {
        Map<String, String> env = new HashMap<>();
        String nl = ctx.getApplicationInfo()
            .nativeLibraryDir;
        env.put("LD_LIBRARY_PATH", nl);
        env.put("HOME",
                ctx.getFilesDir().getAbsolutePath());
        env.put("TMPDIR",
                ctx.getCacheDir().getAbsolutePath());
        return env;
    }

    private SshRemote newSshRemote(String host, int port,
            String user, String path, String auth) {
        return new SshRemote(sshBinDir(), ctx.getFilesDir(),
            ctx.getCacheDir(), sshEnv(),
            GitTokenKeystore.forSsh(ctx),
            host, port, user, path, auth);
    }

    private void handleSshConnect(OutputStream out,
            byte[] body, Socket s) throws IOException {
        if (!sshLoopback(s)) {
            sendJson(out, 403, "{\"error\":"
                + "\"SSH connect is only available "
                + "on the host\"}");
            return;
        }
        Map<String, Object> d;
        try {
            d = Json.obj(Json.parse(new String(body,
                StandardCharsets.UTF_8)));
        } catch (Exception e) {
            sendJson(out, 400, "{\"error\":\"bad JSON\"}");
            return;
        }
        String host = Json.str(d, "host", "").trim();
        String user = Json.str(d, "user", "").trim();
        String rpath = Json.str(d, "path", "").trim();
        String auth = Json.str(d, "auth", "key").trim();
        String password = Json.str(d, "password", "");
        boolean trust = Boolean.TRUE.equals(
            d.get("trust"));
        int port = 22;
        Object portObj = d.get("port");
        if (portObj instanceof Number)
            port = ((Number) portObj).intValue();
        if (host.isEmpty() || user.isEmpty()) {
            sendJson(out, 400, "{\"error\":\"host and "
                + "user are required\"}");
            return;
        }
        if (host.contains("/") || host.contains("@")
                || host.contains(" ")
                || user.contains("@")
                || user.contains(" ")
                || user.contains("/")) {
            sendJson(out, 400, "{\"error\":\"bad host "
                + "or user\"}");
            return;
        }
        if (port < 1 || port > 65535) {
            sendJson(out, 400, "{\"error\":\"port must "
                + "be 1-65535\"}");
            return;
        }
        if (!rpath.startsWith("/")) {
            sendJson(out, 400, "{\"error\":\"remote path "
                + "must be absolute (start with /)\"}");
            return;
        }
        if (!auth.equals("key") && !auth.equals("password")) {
            sendJson(out, 400, "{\"error\":\"auth must "
                + "be key or password\"}");
            return;
        }
        if (auth.equals("password") && password.isEmpty()) {
            sendJson(out, 400, "{\"error\":\"a password "
                + "is required for password auth (it is "
                + "never saved)\"}");
            return;
        }
        SshRemote candidate = newSshRemote(host, port,
            user, rpath, auth);
        try {
            String result = candidate.connect(password,
                                              trust);
            if (result.startsWith("hostkey:")) {
                String[] parts = result.substring(8)
                    .split("\n");
                candidate.close();
                sendJson(out, "{\"status\":\"hostkey\","
                    + "\"fingerprint\":"
                    + Json.quote(parts[0])
                    + ",\"keyType\":"
                    + Json.quote(parts.length > 1
                        ? parts[1] : "") + "}");
                return;
            }
            if (sshSession != null) sshSession.close();
            sshSession = candidate;
            sendJson(out, "{\"ok\":true,\"workspace\":"
                + Json.quote(candidate.label()) + "}");
        } catch (SshRemote.SshError e) {
            candidate.close();
            int status = "host-key-changed".equals(e.code)
                ? 409 : 400;
            sendJson(out, status, sshErrorJson(e));
        }
    }

    private void route(Socket s, OutputStream out, String method,
                       String target, byte[] body,
                       String cookieHdr,
                       String companionTokenHdr)
            throws IOException {
        String path = target;
        String query = "";
        int q = target.indexOf('?');
        if (q >= 0) { path = target.substring(0, q); query = target.substring(q + 1); }

        // v3.51.0: while an SSH remote workspace is
        // active, only the browse/open/edit/save APIs
        // (and the SSH connect/disconnect/pubkey
        // routes) run; everything else refuses with
        // the honest message instead of operating on
        // the on-device workspace by mistake.
        if (sshSession != null && path.startsWith("/api/")
                && !sshAllowed(path, method)) {
            sendJson(out, 400, "{\"error\":"
                + Json.quote(SshRemote.REFUSAL)
                + ",\"code\":\"ssh-workspace\"}");
            return;
        }

        if (path.startsWith("/api/companion/")) {
            handleCompanion(s, out, method, path, query,
                body, companionTokenHdr);
            return;
        }
        if (path.equals("/api/health")) {
            sendJson(out, "{\"model\":\"" + (brain.isLoaded() ? "up" : "down")
                + "\",\"modelName\":" + Json.quote(modelName)
                + ",\"version\":" + Json.quote(VERSION)
                + ",\"versionCode\":" + installedVersionCode()
                + ",\"pairRequired\":true"
                + ",\"backupFormats\":[1,2]"
                + ",\"targetSdk\":36"
                + ",\"workspace\":" + Json.quote(
                    sshSession != null
                        ? sshSession.label()
                        : "on-device") + "}");
            return;
        }
        if (path.equals("/api/preview/status")) {
            // v3.59: the status carries the preview
            // token, so - like the pairing code and
            // the SSH pubkey - it is host-only.
            if (!method.equals("GET")) {
                sendJson(out, 400,
                    "{\"error\":\"method not allowed\"}");
                return;
            }
            if (!sshLoopback(s)) {
                sendJson(out, 403, "{\"error\":"
                    + "\"web preview is controlled "
                    + "on the host\"}");
                return;
            }
            sendJson(out, pvStatusJson());
            return;
        }
        if (path.equals("/api/preview/start")) {
            if (!method.equals("POST")) {
                sendJson(out, 400,
                    "{\"error\":\"method not allowed\"}");
                return;
            }
            if (!sshLoopback(s)) {
                sendJson(out, 403, "{\"error\":"
                    + "\"web preview is controlled "
                    + "on the host\"}");
                return;
            }
            try {
                Map<String, Object> d = Json.obj(
                    Json.parse(new String(body,
                        StandardCharsets.UTF_8)));
                String entry = Json.str(d, "entry",
                    "index.html");
                if (entry == null || entry.isEmpty())
                    entry = "index.html";
                String low = entry.toLowerCase(
                    java.util.Locale.US);
                if (!low.endsWith(".html")
                        && !low.endsWith(".htm")) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote("the preview entry "
                            + "must be an HTML file: "
                            + entry) + "}");
                    return;
                }
                File p = safe(entry);
                if (!p.isFile()) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote("no such file in "
                            + "this workspace: " + entry)
                        + "}");
                    return;
                }
                Object shareV = d.get("share");
                boolean share = Boolean.TRUE.equals(shareV)
                    || "true".equals(
                        String.valueOf(shareV));
                String rel = workspace.toURI()
                    .relativize(p.toURI()).getPath();
                byte[] tb = new byte[16];
                new java.security.SecureRandom()
                    .nextBytes(tb);
                StringBuilder hex = new StringBuilder();
                for (byte b : tb)
                    hex.append(String.format(
                        "%02x", b & 0xff));
                synchronized (pvLock) {
                    pvActive = true;
                    pvEntry = rel;
                    pvShare = share;
                    pvToken = hex.toString();
                    pvGen = 1;
                    pvLastFiles = new ArrayList<>();
                    pvLastCssOnly = false;
                    pvStartedAt =
                        System.currentTimeMillis();
                    pvPollCapped = false;
                }
                pvEnsurePoller();
                // LAN sharing binds the socket wide;
                // anything else binds it back (unless
                // companion holds the bind).
                updateLanBound();
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
                return;
            }
            sendJson(out, pvStatusJson());
            return;
        }
        if (path.equals("/api/preview/stop")) {
            if (!method.equals("POST")) {
                sendJson(out, 400,
                    "{\"error\":\"method not allowed\"}");
                return;
            }
            if (!sshLoopback(s)) {
                sendJson(out, 403, "{\"error\":"
                    + "\"web preview is controlled "
                    + "on the host\"}");
                return;
            }
            pvStopInternal();
            sendJson(out, pvStatusJson());
            return;
        }
        if (path.equals("/api/update/check")) {
            // Roadmap G18: on the phone, updates arrive as
            // new APK builds; the check reports, never acts.
            sendJson(out, "{\"ok\":false,\"current\":"
                + Json.quote(VERSION) + ","
                + "\"note\":\"On the phone, updates arrive as "
                + "new APK builds.\"}");
            return;
        }
        if (path.equals("/api/model/download")) {
            if (method.equals("POST")) {
                sendJson(out, 400, "{\"error\":\"On the phone, "
                    + "models live in the native Models "
                    + "store.\"}");
            } else {
                sendJson(out, "{\"state\":\"phone\","
                    + "\"downloaded\":false,"
                    + "\"note\":\"On the phone, models live "
                    + "in the native Models store.\"}");
            }
            return;
        }
        if (path.equals("/api/model/start")) {
            sendJson(out, "{\"model\":\"" + (brain.isLoaded() ? "up" : "down")
                + "\",\"started\":false}");
            return;
        }
        if (path.equals("/api/symbols")) {
            ensureSymbolIndex();
            sendJson(out, "{\"symbols\":"
                + symbolsJson(symCacheDefs) + ",\"files\":"
                + symCacheFiles + "}");
            return;
        }
        if (path.equals("/api/symbols/search")) {
            ensureSymbolIndex();
            String g1Name = queryParam(query, "name");
            List<String[]> g1Hits = new ArrayList<>();
            for (String[] g1d : symCacheDefs) {
                if (g1d[0].equals(g1Name)) g1Hits.add(g1d);
            }
            sendJson(out, "{\"symbols\":"
                + symbolsJson(g1Hits) + "}");
            return;
        }
        if (path.equals("/api/references")) {
            ensureSymbolIndex();
            String g1Name = queryParam(query, "name");
            List<String[]> g1Refs = symCacheRefs.get(g1Name);
            if (g1Refs == null) g1Refs = new ArrayList<>();
            StringBuilder g1b = new StringBuilder(
                "{\"references\":[");
            int g1Lim = Math.min(300, g1Refs.size());
            for (int i = 0; i < g1Lim; i++) {
                String[] g1r = g1Refs.get(i);
                if (i > 0) g1b.append(',');
                g1b.append("{\"path\":").append(Json.quote(g1r[0]))
                   .append(",\"line\":").append(g1r[1])
                   .append(",\"text\":").append(Json.quote(g1r[2]))
                   .append('}');
            }
            g1b.append("],\"total\":").append(g1Refs.size())
               .append(",\"truncated\":")
               .append(g1Refs.size() > 300).append('}');
            sendJson(out, g1b.toString());
            return;
        }
        if (path.equals("/api/refdocs/search")) {
            // Roadmap G28: bundled offline reference search.
            String rdQ = queryParam(query, "q");
            sendJson(out, "{\"results\":"
                + rdSearchJson(rdQ == null ? "" : rdQ) + "}");
            return;
        }
        if (path.equals("/api/refdocs/get")) {
            String rdId = queryParam(query, "id");
            rdLoad();
            if (rdId != null) {
                for (int i = 0; i < rdMeta.size(); i++) {
                    if (rdMeta.get(i)[0].equals(rdId)) {
                        String[] m = rdMeta.get(i);
                        sendJson(out, "{\"entry\":{\"id\":"
                            + Json.quote(m[0]) + ",\"lang\":"
                            + Json.quote(m[1]) + ",\"title\":"
                            + Json.quote(m[2]) + ",\"summary\":"
                            + Json.quote(m[3]) + ",\"body\":"
                            + Json.quote(rdBodies.get(i)) + "}}");
                        return;
                    }
                }
            }
            sendJson(out,
                "{\"error\":\"No such reference entry.\"}");
            return;
        }
        if (path.equals("/api/context/stats")) {
            // Roadmap G27: context lab data; the estimator
            // mirrors the desktop port of GhostSlice method v2.
            sendJson(out, buildContextStats());
            return;
        }
        if (path.equals("/api/repomap")) {
            ensureSymbolIndex();
            int g2Budget = 6000;
            String g2B = queryParam(query, "budget");
            if (g2B != null) {
                try { g2Budget = Integer.parseInt(g2B); }
                catch (Exception e) { /* default stands */ }
            }
            g2Budget = Math.max(1000, Math.min(20000, g2Budget));
            sendJson(out, "{\"map\":"
                + Json.quote(buildRepoMap(g2Budget)) + "}");
            return;
        }
        if (path.equals("/api/files")) {
            if (sshSession != null) {
                // v3.51.0: remote listing via SFTP.
                try {
                    List<String[]> rentries =
                        sshSession.listFiles();
                    StringBuilder rb = new StringBuilder(
                        "{\"files\":[");
                    for (int i = 0; i < rentries.size(); i++) {
                        String[] e = rentries.get(i);
                        if (i > 0) rb.append(',');
                        rb.append("{\"path\":")
                          .append(Json.quote(e[0]))
                          .append(",\"type\":\"")
                          .append(e[1]).append("\"");
                        if (e[1].equals("file")) {
                            rb.append(",\"size\":")
                              .append(e[2].isEmpty()
                                  ? "0" : e[2])
                              .append(",\"mtime\":")
                              .append(e[3].isEmpty()
                                  ? "0" : e[3]);
                        }
                        rb.append("}");
                    }
                    rb.append("]}");
                    sendJson(out, rb.toString());
                } catch (SshRemote.SshError e) {
                    sendJson(out, 400, sshErrorJson(e));
                }
                return;
            }
            // v3.62.0: ?root=<id> lists that root's tree;
            // absent, the primary workspace's, as always.
            File listBase;
            try {
                listBase = rootBase(queryParam(query, "root"));
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
                return;
            }
            List<String> entries = new ArrayList<>();
            walk(listBase, listBase, entries);
            Collections.sort(entries);
            StringBuilder b = new StringBuilder("{\"files\":[");
            for (int i = 0; i < entries.size(); i++) {
                String e = entries.get(i);
                boolean dir = e.endsWith("/");
                String p = dir ? e.substring(0, e.length() - 1) : e;
                if (i > 0) b.append(',');
                b.append("{\"path\":").append(Json.quote(p))
                 .append(",\"type\":\"").append(dir ? "dir" : "file")
                 .append("\"");
                if (!dir) {
                    // Roadmap G25: file sizes for the asset
                    // browser, mirroring desktop.
                    // E16 (v2.45): mtime powers the watch
                    // feed - changes made outside the IDE.
                    File fe = new File(listBase, p);
                    b.append(",\"size\":").append(fe.length())
                     .append(",\"mtime\":")
                     .append(fe.lastModified());
                }
                b.append("}");
            }
            b.append("]}");
            sendJson(out, b.toString());
            return;
        }
        if (path.equals("/api/history/all")) {
            // v3.65.0: the activity timeline's edit
            // source - every Local History snapshot in
            // one root, newest first (see the desktop
            // _history_all). Read-only; absent from
            // sshAllowed like the other history
            // routes, so it refuses while an SSH
            // workspace is active.
            try {
                File base = rootBase(queryParam(query, "root"));
                File hroot = new File(base, ".ghostide-history");
                List<File> snaps = new ArrayList<>();
                collectSnaps(hroot, snaps);
                Collections.sort(snaps,
                    new java.util.Comparator<File>() {
                        public int compare(File a, File b) {
                            return Long.compare(
                                b.lastModified(),
                                a.lastModified());
                        }
                    });
                StringBuilder b = new StringBuilder(
                    "{\"entries\":[");
                int n = 0;
                for (File snap : snaps) {
                    if (n >= 500) break;
                    String nm = snap.getName();
                    String stem = nm.substring(
                        0, nm.length() - 5);
                    int dot = stem.lastIndexOf('.');
                    if (dot < 0) continue;
                    String ts = stem.substring(dot + 1);
                    if (!ts.matches("[0-9-]+")) continue;
                    String fname = stem.substring(0, dot);
                    String rel = hroot.toPath().relativize(
                        snap.getParentFile().toPath())
                        .toString();
                    String pth = (rel.isEmpty()
                        || rel.equals("."))
                        ? fname
                        : rel + "/" + fname;
                    if (n > 0) b.append(',');
                    b.append("{\"path\":")
                     .append(Json.quote(pth))
                     .append(",\"ts\":")
                     .append(Json.quote(ts))
                     .append(",\"size\":")
                     .append(snap.length())
                     .append(",\"at\":")
                     .append(snap.lastModified())
                     .append('}');
                    n++;
                }
                b.append("]}");
                sendJson(out, b.toString());
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/history")) {
            try {
                String rel = queryParam(query, "path");
                safe(rel);
                File parent = new File(rel).getParentFile();
                File hdir = new File(new File(workspace,
                    ".ghostide-history"),
                    parent == null ? "." : parent.getPath());
                String base = new File(rel).getName() + ".";
                List<String> names = new ArrayList<>();
                File[] all = hdir.listFiles();
                if (all != null) {
                    for (File snapF : all) {
                        if (snapF.getName().startsWith(base)
                                && snapF.getName().endsWith(".snap"))
                            names.add(snapF.getName());
                    }
                }
                Collections.sort(names, Collections.reverseOrder());
                StringBuilder b = new StringBuilder("{\"entries\":[");
                for (int i = 0; i < names.size(); i++) {
                    String nm = names.get(i);
                    String ts = nm.substring(base.length(),
                        nm.length() - 5);
                    if (i > 0) b.append(',');
                    b.append("{\"ts\":").append(Json.quote(ts))
                     .append(",\"size\":")
                     .append(new File(hdir, nm).length())
                     .append('}');
                }
                b.append("]}");
                sendJson(out, b.toString());
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/history/file")) {
            try {
                String rel = queryParam(query, "path");
                String ts = queryParam(query, "ts");
                safe(rel);
                if (ts == null || !ts.matches("[0-9-]+"))
                    throw new IOException("bad snapshot id");
                File parent = new File(rel).getParentFile();
                File hdir = new File(new File(workspace,
                    ".ghostide-history"),
                    parent == null ? "." : parent.getPath());
                File snap = new File(hdir,
                    new File(rel).getName() + "." + ts + ".snap");
                if (!snap.isFile())
                    throw new IOException("snapshot not found");
                sendJson(out, "{\"content\":"
                    + Json.quote(readFile(snap)) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/check-all")) {
            sendJson(out, 400, "{\"error\":\"Project-wide checking "
                + "runs on the desktop build.\"}");
            return;
        }
        if (path.equals("/api/file") && method.equals("GET")) {
            String rel = queryParam(query, "path");
            if (sshSession != null) {
                // v3.51.0: remote read via SFTP.
                try {
                    String rrel = SshRemote.rel(
                        rel == null ? "" : rel);
                    sendJson(out, "{\"path\":"
                        + Json.quote(rrel) + ",\"content\":"
                        + Json.quote(sshSession.readText(rrel))
                        + "}");
                } catch (SshRemote.SshError e) {
                    sendJson(out, 400, sshErrorJson(e));
                } catch (Exception e) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote(msg(e)) + "}");
                }
                return;
            }
            try {
                // v3.62.0: ?root=<id> reads from that root.
                File f = safeIn(
                    rootBase(queryParam(query, "root")), rel);
                sendJson(out, "{\"path\":" + Json.quote(rel) + ",\"content\":"
                    + Json.quote(readFile(f)) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/file/chunk") && method.equals("GET")) {
            // v3.31 Mega File Viewer: one bounded, byte-ranged
            // slice of a file - the exact mirror of the desktop
            // server's /api/file/chunk (see read_file_chunk).
            // Same containment gate as /api/file (safe()).
            String rel = queryParam(query, "path");
            try {
                long offset = 0;
                long length = FILE_CHUNK_MAX;
                String oS = queryParam(query, "offset");
                String lS = queryParam(query, "length");
                if (oS != null) offset = Long.parseLong(oS);
                if (lS != null) length = Long.parseLong(lS);
                if (sshSession != null) {
                    // v3.51.0: remote chunk via the
                    // session's downloaded cache copy;
                    // SshRemote returns the same JSON
                    // shape as the local branch below.
                    String rrel = SshRemote.rel(
                        rel == null ? "" : rel);
                    sendJson(out, sshSession.readChunkJson(
                        rrel, offset, length));
                    return;
                }
                // v3.62.0: ?root=<id> chunks from that root.
                File f = safeIn(
                    rootBase(queryParam(query, "root")), rel);
                if (!f.isFile()) {
                    sendJson(out, 404, "{\"error\":\"no such file\"}");
                    return;
                }
                FileChunk c = readFileChunk(f, offset, length);
                sendJson(out, "{\"path\":" + Json.quote(rel)
                    + ",\"content\":" + Json.quote(c.content)
                    + ",\"offset\":" + c.offset
                    + ",\"length\":" + c.length
                    + ",\"total\":" + c.total
                    + ",\"eof\":" + c.eof + "}");
            } catch (NumberFormatException e) {
                sendJson(out, 400,
                    "{\"error\":\"bad offset/length\"}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/sync/hashes") && method.equals("GET")) {
            // v3.32 conflict-safe LAN sync: per-file SHA-256
            // + size for the sync file set - the exact mirror
            // of the desktop server's /api/sync/hashes, so a
            // sync client can plan before moving content.
            try {
                StringBuilder b = new StringBuilder("{\"files\":[");
                int skipped = 0;
                boolean first = true;
                for (File f : syncFiles()) {
                    String content;
                    try {
                        content = readFile(f);
                    } catch (Exception e) {
                        skipped++;
                        continue;
                    }
                    byte[] raw = content.getBytes(
                        StandardCharsets.UTF_8);
                    if (!first) b.append(',');
                    first = false;
                    b.append("{\"path\":")
                     .append(Json.quote(syncRel(f)))
                     .append(",\"sha256\":")
                     .append(Json.quote(sha256Hex(raw)))
                     .append(",\"size\":").append(raw.length)
                     .append('}');
                }
                b.append("],\"skipped\":").append(skipped)
                 .append(",\"workspace\":")
                 .append(Json.quote(workspace.getPath()))
                 .append('}');
                sendJson(out, b.toString());
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/sync/bundle") && method.equals("GET")) {
            // LAN sync (Phase 3.3 mirror): the whole sync
            // file set as JSON - the desktop server's
            // /api/sync/bundle, now served by the phone too.
            try {
                StringBuilder b = new StringBuilder("{\"files\":[");
                int skipped = 0;
                boolean first = true;
                for (File f : syncFiles()) {
                    String content;
                    try {
                        content = readFile(f);
                    } catch (Exception e) {
                        skipped++;
                        continue;
                    }
                    if (!first) b.append(',');
                    first = false;
                    b.append("{\"path\":")
                     .append(Json.quote(syncRel(f)))
                     .append(",\"content\":")
                     .append(Json.quote(content))
                     .append('}');
                }
                b.append("],\"skipped\":").append(skipped)
                 .append(",\"workspace\":")
                 .append(Json.quote(workspace.getPath()))
                 .append('}');
                sendJson(out, b.toString());
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/sync/apply") && method.equals("POST")) {
            // LAN sync push (Phase 3.3 mirror + v3.32
            // guard): write the pushed files here (same
            // containment gate as every write, safe()). An
            // optional "guard" map {path: sha256} pins the
            // destination hash the client's plan was made
            // against ("" = file was absent); a mismatch is
            // NOT written and is reported in "guarded".
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                Map<String, Object> guard = d.get("guard")
                    instanceof Map
                    ? Json.obj(d.get("guard")) : null;
                List<Object> files = d.get("files")
                    instanceof List
                    ? Json.arr(d.get("files")) : new ArrayList<>();
                int n = 0;
                StringBuilder g = new StringBuilder();
                for (Object fo : files) {
                    Map<String, Object> fm = Json.obj(fo);
                    String rel = Json.str(fm, "path", "");
                    File f = safe(rel);
                    if (guard != null && guard.containsKey(rel)) {
                        String want = Json.str(guard, rel, "");
                        String cur = "";
                        if (f.isFile()) {
                            try {
                                cur = sha256Hex(readFile(f)
                                    .getBytes(
                                        StandardCharsets.UTF_8));
                            } catch (Exception e) {
                                cur = "";
                            }
                        }
                        if (!cur.equals(want)) {
                            if (g.length() > 0) g.append(',');
                            g.append(Json.quote(rel));
                            continue;
                        }
                    }
                    if (f.getParentFile() != null)
                        f.getParentFile().mkdirs();
                    writeFile(f, Json.str(fm, "content", ""));
                    n++;
                }
                sendJson(out, "{\"ok\":true,\"applied\":" + n
                    + ",\"guarded\":[" + g + "]"
                    + ",\"workspace\":"
                    + Json.quote(workspace.getPath()) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/checkpoints")) {
            // v3.52: whole-tree agent checkpoints
            // (see the TREE_CKPT helpers). GET lists;
            // POST takes one. An oversize tree answers
            // 200 with the skip recorded, never an
            // error: a checkpoint must never block a
            // run. Not in sshAllowed, so this refuses
            // while an SSH workspace is active.
            try {
                if (method.equals("POST")) {
                    Map<String, Object> d = Json.obj(
                        Json.parse(new String(body,
                            StandardCharsets.UTF_8)));
                    String made = treeCkptCreate(
                        Json.str(d, "runId", ""),
                        Json.str(d, "task", ""),
                        Json.str(d, "label", ""));
                    if (made.startsWith("{\"skipped\"")) {
                        Map<String, Object> sk = Json.obj(
                            Json.parse(made));
                        sendJson(out, "{\"ok\":false"
                            + ",\"skipped\":"
                            + Json.quote(Json.str(sk,
                                "skipped", ""))
                            + ",\"totalBytes\":"
                            + (long) Json.numd(sk,
                                "totalBytes", 0)
                            + ",\"capBytes\":"
                            + (long) Json.numd(sk,
                                "capBytes", 0) + "}");
                    } else {
                        sendJson(out, "{\"ok\":true"
                            + ",\"checkpoint\":" + made
                            + "}");
                    }
                } else {
                    StringBuilder b = new StringBuilder(
                        "{\"checkpoints\":[");
                    List<Map<String, Object>> entries =
                        treeCkptEntries();
                    for (int i = 0; i < entries.size();
                            i++) {
                        if (i > 0) b.append(',');
                        b.append(treeCkptSummaryJson(
                            entries.get(i)));
                    }
                    b.append("],\"workspace\":")
                     .append(Json.quote(
                         workspace.getPath()))
                     .append('}');
                    sendJson(out, b.toString());
                }
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/checkpoints/diff")) {
            // v3.52: what restoring this checkpoint
            // would do, counted before anything is
            // touched.
            try {
                String cid = queryParam(query, "id");
                Map<String, Object> m =
                    treeCkptLoad(cid);
                List<List<String>> diff =
                    treeCkptDiff(m);
                String[] names = {"changed", "created",
                    "deleted"};
                StringBuilder b = new StringBuilder(
                    "{\"id\":" + Json.quote(cid));
                for (int k = 0; k < 3; k++) {
                    b.append(",\"").append(names[k])
                     .append("\":[");
                    List<String> lst = diff.get(k);
                    for (int i = 0; i < lst.size(); i++) {
                        if (i > 0) b.append(',');
                        b.append(Json.quote(lst.get(i)));
                    }
                    b.append(']');
                }
                b.append(",\"counts\":{\"changed\":")
                 .append(diff.get(0).size())
                 .append(",\"created\":")
                 .append(diff.get(1).size())
                 .append(",\"deleted\":")
                 .append(diff.get(2).size())
                 .append("}}");
                sendJson(out, b.toString());
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/checkpoints/restore")
                && method.equals("POST")) {
            // v3.52: all-or-nothing restore (see
            // treeCkptRestore).
            try {
                Map<String, Object> d = Json.obj(
                    Json.parse(new String(body,
                        StandardCharsets.UTF_8)));
                String result = treeCkptRestore(
                    Json.str(d, "id", ""));
                sendJson(out, "{\"ok\":true,\"result\":"
                    + result + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/file") && method.equals("POST")) {
            if (sshSession != null) {
                // v3.51.0: remote save via SFTP (put to
                // temp name, then rename over the
                // target - see SshRemote.writeText).
                try {
                    Map<String, Object> sd = Json.obj(
                        Json.parse(new String(body,
                            StandardCharsets.UTF_8)));
                    String srel = SshRemote.rel(
                        Json.str(sd, "path", ""));
                    sshSession.writeText(srel,
                        Json.str(sd, "content", ""));
                    sendJson(out, "{\"ok\":true,\"path\":"
                        + Json.quote(srel) + "}");
                } catch (SshRemote.SshError e) {
                    sendJson(out, 400, sshErrorJson(e));
                } catch (Exception e) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote(msg(e)) + "}");
                }
                return;
            }
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String rel = Json.str(d, "path", "");
                // v3.62.0: a "root" field writes into that
                // root (its own Local History included).
                File base = rootBase(d);
                File f = safeIn(base, rel);
                if (f.getParentFile() != null) f.getParentFile().mkdirs();
                String content = Json.str(d, "content", "");
                snapshotHistory(base, f, content);
                writeFile(f, content);
                if (base == workspace) pvNoteChange(rel);
                sendJson(out, "{\"ok\":true,\"path\":" + Json.quote(rel) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/tasks")) {
            /* Mobile Cycle 3 (S1): portable task records -
               the exact mirror of the desktop server's
               /api/tasks. One schema (docs/TASK_FORMAT.md
               in the ghost-ide repo), implemented by
               TaskStore; records are data under
               .ghostide/tasks/<id>.json, never executed,
               and a record never resumes a run (that is
               M2). Like the D2 run records these routes
               would mirror, writing one is a plain file
               write, so there is no trust gate here. */
            try {
                if (method.equals("POST")) {
                    if (body.length > TaskStore.MAX_BYTES) {
                        sendJson(out, 413, "{\"error\":"
                            + Json.quote("task record too "
                                + "large (limit "
                                + TaskStore.MAX_BYTES
                                + " bytes)") + "}");
                        return;
                    }
                    Object parsed = Json.parse(new String(
                        body, StandardCharsets.UTF_8));
                    String err = TaskStore.validate(
                        parsed, body.length);
                    if (err != null) {
                        sendJson(out, 400, "{\"error\":"
                            + Json.quote(err) + "}");
                        return;
                    }
                    Map<String, Object> rec = Json.obj(parsed);
                    String id = Json.str(rec, "id", "");
                    File f = taskFile(id);
                    if (f.isFile()) {
                        sendJson(out, 409, "{\"error\":"
                            + Json.quote("a task record "
                                + "with this id already "
                                + "exists; update it "
                                + "instead") + "}");
                        return;
                    }
                    if (f.getParentFile() != null)
                        f.getParentFile().mkdirs();
                    writeFile(f, TaskStore.toJson(rec));
                    sendJson(out, "{\"ok\":true,\"path\":"
                        + Json.quote(".ghostide/tasks/" + id
                            + ".json")
                        + ",\"record\":"
                        + TaskStore.toJson(rec) + "}");
                    return;
                }
                String tid = queryParam(query, "id");
                if (tid != null && !tid.isEmpty()) {
                    if (!TaskStore.isTaskId(tid)) {
                        sendJson(out, 400, "{\"error\":"
                            + "\"bad task id\"}");
                        return;
                    }
                    File f = taskFile(tid);
                    if (!f.isFile()) {
                        sendJson(out, 404, "{\"error\":"
                            + "\"no such task record\"}");
                        return;
                    }
                    Object parsed = Json.parse(readFile(f));
                    String err = TaskStore.validate(
                        parsed, 0);
                    if (err != null) {
                        sendJson(out, 400, "{\"error\":"
                            + Json.quote(err) + "}");
                        return;
                    }
                    sendJson(out, "{\"record\":"
                        + TaskStore.toJson(Json.obj(parsed))
                        + "}");
                    return;
                }
                sendJson(out, "{\"tasks\":"
                    + taskListJson() + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/tasks/update")
                && method.equals("POST")) {
            /* S1: replace an existing task record; a
               missing id is a 404, in the desktop's shape. */
            try {
                if (body.length > TaskStore.MAX_BYTES) {
                    sendJson(out, 413, "{\"error\":"
                        + Json.quote("task record too large "
                            + "(limit " + TaskStore.MAX_BYTES
                            + " bytes)") + "}");
                    return;
                }
                Object parsed = Json.parse(new String(
                    body, StandardCharsets.UTF_8));
                String err = TaskStore.validate(
                    parsed, body.length);
                if (err != null) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote(err) + "}");
                    return;
                }
                Map<String, Object> rec = Json.obj(parsed);
                String id = Json.str(rec, "id", "");
                File f = taskFile(id);
                if (!f.isFile()) {
                    sendJson(out, 404, "{\"error\":"
                        + "\"no such task record\"}");
                    return;
                }
                writeFile(f, TaskStore.toJson(rec));
                sendJson(out, "{\"ok\":true,\"path\":"
                    + Json.quote(".ghostide/tasks/" + id
                        + ".json")
                    + ",\"record\":"
                    + TaskStore.toJson(rec) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/dir") && method.equals("POST")) {
            if (sshSession != null) {
                // v3.51.0: remote mkdir via SFTP.
                try {
                    Map<String, Object> sd = Json.obj(
                        Json.parse(new String(body,
                            StandardCharsets.UTF_8)));
                    String srel = SshRemote.rel(
                        Json.str(sd, "path", ""));
                    sshSession.mkdirP(srel);
                    sendJson(out, "{\"ok\":true,\"path\":"
                        + Json.quote(srel) + "}");
                } catch (SshRemote.SshError e) {
                    sendJson(out, 400, sshErrorJson(e));
                } catch (Exception e) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote(msg(e)) + "}");
                }
                return;
            }
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String rel = Json.str(d, "path", "");
                // v3.62.0: a "root" field mkdirs in that root.
                File base = rootBase(d);
                File f = safeIn(base, rel);
                if (f.getPath().equals(base.getCanonicalPath()))
                    throw new IOException("workspace root already exists");
                f.mkdirs();
                sendJson(out, "{\"ok\":true,\"path\":" + Json.quote(rel) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/file/rename") && method.equals("POST")) {
            if (sshSession != null) {
                // v3.51.0: remote rename via SFTP.
                try {
                    Map<String, Object> sd = Json.obj(
                        Json.parse(new String(body,
                            StandardCharsets.UTF_8)));
                    String sfrom = SshRemote.rel(
                        Json.str(sd, "from", ""));
                    String sto = SshRemote.rel(
                        Json.str(sd, "to", ""));
                    sshSession.rename(sfrom, sto);
                    sendJson(out, "{\"ok\":true,\"path\":"
                        + Json.quote(sto) + "}");
                } catch (SshRemote.SshError e) {
                    sendJson(out, 400, sshErrorJson(e));
                } catch (Exception e) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote(msg(e)) + "}");
                }
                return;
            }
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String from = Json.str(d, "from", "");
                String to = Json.str(d, "to", "");
                // v3.62.0: rename stays inside ONE root.
                File base = rootBase(d);
                File src = safeIn(base, from);
                File dst = safeIn(base, to);
                if (!src.exists())
                    throw new IOException("no such file: " + from);
                if (dst.exists())
                    throw new IOException("already exists: " + to);
                if (dst.getParentFile() != null) dst.getParentFile().mkdirs();
                if (!src.renameTo(dst))
                    throw new IOException("rename failed");
                if (base == workspace)
                    pvNoteChanges(Arrays.asList(from, to));
                sendJson(out, "{\"ok\":true,\"path\":" + Json.quote(to) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/http")
                && method.equals("POST")) {
            // Roadmap G23: API client, mirroring desktop. The
            // app sends the request so CORS never applies.
            try {
                Map<String, Object> hD = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String hMethod = Json.str(hD, "method", "GET")
                    .toUpperCase(java.util.Locale.US);
                String hUrl = Json.str(hD, "url", "");
                if (!hUrl.startsWith("http://")
                        && !hUrl.startsWith("https://")) {
                    throw new Exception(
                        "URL must start with http:// or https://");
                }
                String hBody = Json.str(hD, "body", "");
                java.net.HttpURLConnection hConn =
                    (java.net.HttpURLConnection)
                    new java.net.URL(hUrl).openConnection();
                hConn.setRequestMethod(hMethod);
                hConn.setConnectTimeout(15000);
                hConn.setReadTimeout(15000);
                Object hHv = hD.get("headers");
                if (hHv instanceof Map) {
                    for (Map.Entry<String, Object> hE
                            : Json.obj(hHv).entrySet()) {
                        hConn.setRequestProperty(hE.getKey(),
                            String.valueOf(hE.getValue()));
                    }
                }
                long hT0 = System.currentTimeMillis();
                if (!hBody.isEmpty()
                        && !hMethod.equals("GET")
                        && !hMethod.equals("HEAD")) {
                    hConn.setDoOutput(true);
                    java.io.OutputStream hOs =
                        hConn.getOutputStream();
                    hOs.write(hBody.getBytes(
                        StandardCharsets.UTF_8));
                    hOs.close();
                }
                int hStatus = hConn.getResponseCode();
                java.io.InputStream hIn = hStatus >= 400
                    ? hConn.getErrorStream()
                    : hConn.getInputStream();
                java.io.ByteArrayOutputStream hBuf =
                    new java.io.ByteArrayOutputStream();
                if (hIn != null) {
                    byte[] hChunk = new byte[8192];
                    int hN;
                    int hCap = 512 * 1024 + 1;
                    while ((hN = hIn.read(hChunk)) != -1
                            && hBuf.size() < hCap) {
                        hBuf.write(hChunk, 0, Math.min(
                            hN, hCap - hBuf.size()));
                    }
                    hIn.close();
                }
                byte[] hRaw = hBuf.toByteArray();
                boolean hTrunc = hRaw.length > 512 * 1024;
                int hShow = Math.min(hRaw.length, 512 * 1024);
                StringBuilder hSb = new StringBuilder(
                    "{\"ok\":true,\"status\":");
                hSb.append(hStatus).append(",\"headers\":[");
                boolean hFirst = true;
                for (Map.Entry<String,
                        java.util.List<String>> hE
                        : hConn.getHeaderFields().entrySet()) {
                    if (hE.getKey() == null) continue;
                    for (String hV : hE.getValue()) {
                        if (!hFirst) hSb.append(",");
                        hFirst = false;
                        hSb.append("[")
                            .append(Json.quote(hE.getKey()))
                            .append(",")
                            .append(Json.quote(hV))
                            .append("]");
                    }
                }
                hSb.append("],\"body\":")
                    .append(Json.quote(new String(hRaw, 0, hShow,
                        StandardCharsets.UTF_8)))
                    .append(",\"size\":").append(hRaw.length)
                    .append(",\"truncated\":").append(hTrunc)
                    .append(",\"ms\":")
                    .append(System.currentTimeMillis() - hT0)
                    .append("}");
                hConn.disconnect();
                sendJson(out, hSb.toString());
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("request failed: " + msg(e))
                    + "}");
            }
            return;
        }
        if (path.equals("/api/file64")
                && method.equals("POST")) {
            // Roadmap G25: binary write (base64), mirroring
            // desktop - for generated PNG icon sets.
            try {
                Map<String, Object> fD = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                File ff = safe(Json.str(fD, "path", ""));
                byte[] fRaw = android.util.Base64.decode(
                    Json.str(fD, "base64", ""),
                    android.util.Base64.DEFAULT);
                if (fRaw.length > 8 * 1024 * 1024) {
                    throw new Exception("file too large (8 MB cap)");
                }
                if (ff.getParentFile() != null) {
                    ff.getParentFile().mkdirs();
                }
                java.io.FileOutputStream fOs =
                    new java.io.FileOutputStream(ff);
                fOs.write(fRaw);
                fOs.close();
                sendJson(out, "{\"ok\":true,\"path\":"
                    + Json.quote(Json.str(fD, "path", ""))
                    + ",\"size\":" + fRaw.length + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/db/info")
                && method.equals("POST")) {
            // Roadmap G22: SQLite studio, mirroring desktop.
            try {
                Map<String, Object> dbD = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                File dbf = safe(Json.str(dbD, "path", ""));
                if (!dbf.isFile()) {
                    throw new Exception("file not found");
                }
                android.database.sqlite.SQLiteDatabase db =
                    android.database.sqlite.SQLiteDatabase
                    .openDatabase(dbf.getAbsolutePath(), null,
                        android.database.sqlite.SQLiteDatabase
                            .OPEN_READONLY);
                try {
                    StringBuilder sb = new StringBuilder(
                        "{\"ok\":true,\"tables\":[");
                    java.util.List<String> dbNames =
                        new java.util.ArrayList<String>();
                    android.database.Cursor dbMc = db.rawQuery(
                        "SELECT name FROM sqlite_master WHERE "
                        + "type='table' AND name NOT LIKE "
                        + "'sqlite_%' ORDER BY name", null);
                    while (dbMc.moveToNext()) {
                        dbNames.add(dbMc.getString(0));
                    }
                    dbMc.close();
                    boolean dbFirstT = true;
                    for (String dbTn : dbNames) {
                        if (!dbFirstT) sb.append(",");
                        dbFirstT = false;
                        String dbQ = dbTn.replace("\"", "\"\"");
                        sb.append("{\"name\":")
                            .append(Json.quote(dbTn))
                            .append(",\"columns\":[");
                        android.database.Cursor dbPc =
                            db.rawQuery("PRAGMA table_info(\""
                                + dbQ + "\")", null);
                        boolean dbFirstC = true;
                        while (dbPc.moveToNext()) {
                            if (!dbFirstC) sb.append(",");
                            dbFirstC = false;
                            String dbType = dbPc.getString(2);
                            sb.append("{\"name\":")
                                .append(Json.quote(
                                    dbPc.getString(1)))
                                .append(",\"type\":")
                                .append(Json.quote(
                                    dbType == null ? "" : dbType))
                                .append(",\"pk\":")
                                .append(dbPc.getInt(5) != 0)
                                .append("}");
                        }
                        dbPc.close();
                        android.database.Cursor dbCc =
                            db.rawQuery("SELECT COUNT(*) FROM \""
                                + dbQ + "\"", null);
                        long dbCnt = 0;
                        if (dbCc.moveToFirst()) {
                            dbCnt = dbCc.getLong(0);
                        }
                        dbCc.close();
                        sb.append("],\"count\":")
                            .append(dbCnt).append("}");
                    }
                    sb.append("]}");
                    sendJson(out, sb.toString());
                } finally {
                    db.close();
                }
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/db/query")
                && method.equals("POST")) {
            try {
                Map<String, Object> dbD = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                File dbf = safe(Json.str(dbD, "path", ""));
                if (!dbf.isFile()) {
                    throw new Exception("file not found");
                }
                String dbSql = Json.str(dbD, "sql", "").trim();
                if (dbSql.isEmpty()) {
                    throw new Exception("empty query");
                }
                boolean dbWrite = Boolean.TRUE.equals(
                    dbD.get("write"));
                int dbFlags = dbWrite
                    ? android.database.sqlite.SQLiteDatabase
                        .OPEN_READWRITE
                    : android.database.sqlite.SQLiteDatabase
                        .OPEN_READONLY;
                android.database.sqlite.SQLiteDatabase db =
                    android.database.sqlite.SQLiteDatabase
                    .openDatabase(dbf.getAbsolutePath(), null,
                        dbFlags);
                long dbT0 = System.currentTimeMillis();
                try {
                    String dbHead = dbSql.toLowerCase(
                        java.util.Locale.US);
                    boolean dbQuery = dbHead.startsWith("select")
                        || dbHead.startsWith("with")
                        || dbHead.startsWith("pragma")
                        || dbHead.startsWith("explain");
                    if (dbQuery) {
                        android.database.Cursor dbC =
                            db.rawQuery(dbSql, null);
                        StringBuilder sb = new StringBuilder(
                            "{\"ok\":true,\"columns\":[");
                        String[] dbCols = dbC.getColumnNames();
                        for (int i = 0; i < dbCols.length; i++) {
                            if (i > 0) sb.append(",");
                            sb.append(Json.quote(dbCols[i]));
                        }
                        sb.append("],\"rows\":[");
                        int dbN = 0;
                        while (dbC.moveToNext()
                                && dbN < 501) {
                            if (dbN > 0) sb.append(",");
                            sb.append("[");
                            for (int i = 0;
                                    i < dbCols.length; i++) {
                                if (i > 0) sb.append(",");
                                int dbType = dbC.getType(i);
                                if (dbType == android.database
                                        .Cursor.FIELD_TYPE_NULL) {
                                    sb.append("null");
                                } else if (dbType
                                        == android.database
                                        .Cursor.FIELD_TYPE_INTEGER) {
                                    sb.append(dbC.getLong(i));
                                } else if (dbType
                                        == android.database
                                        .Cursor.FIELD_TYPE_FLOAT) {
                                    sb.append(dbC.getDouble(i));
                                } else if (dbType
                                        == android.database
                                        .Cursor.FIELD_TYPE_BLOB) {
                                    sb.append(Json.quote(
                                        "<blob "
                                        + dbC.getBlob(i).length
                                        + " bytes>"));
                                } else {
                                    String dbV = dbC.getString(i);
                                    if (dbV != null
                                            && dbV.length() > 500) {
                                        dbV = dbV.substring(
                                            0, 500);
                                    }
                                    sb.append(Json.quote(
                                        dbV == null ? "" : dbV));
                                }
                            }
                            sb.append("]");
                            dbN++;
                        }
                        boolean dbTrunc = dbN > 500;
                        dbC.close();
                        sb.append("],\"truncated\":")
                            .append(dbTrunc)
                            .append(",\"ms\":")
                            .append(System.currentTimeMillis()
                                - dbT0)
                            .append("}");
                        sendJson(out, sb.toString());
                    } else {
                        // On a read-only connection this throws
                        // SQLiteReadOnlyDatabaseException:
                        // enforcement by the engine, like the
                        // desktop's mode=ro.
                        db.execSQL(dbSql);
                        android.database.Cursor dbCh =
                            db.rawQuery("SELECT changes()", null);
                        long dbChanged = -1;
                        if (dbCh.moveToFirst()) {
                            dbChanged = dbCh.getLong(0);
                        }
                        dbCh.close();
                        sendJson(out, "{\"ok\":true,"
                            + "\"columns\":[],\"rows\":[],"
                            + "\"rowcount\":" + dbChanged
                            + ",\"ms\":"
                            + (System.currentTimeMillis() - dbT0)
                            + "}");
                    }
                } finally {
                    db.close();
                }
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/backup/create")
                && method.equals("POST")) {
            backupService.create(out, body);
            return;
        }
        if (path.equals("/api/backup/restore")
                && method.equals("POST")) {
            backupService.restore(out, body);
            return;
        }
        if (path.equals("/api/backup/inspect")
                && method.equals("POST")) {
            backupService.inspect(out, body);
            return;
        }
        if (path.equals("/api/backup/schedule")
                && method.equals("GET")) {
            // v3.55.0: this workspace's backup
            // schedule state. The saved passphrase is
            // never in the response - only whether
            // one exists. Not in sshAllowed: refuses
            // while an SSH workspace is active.
            sendJson(out, schedStateJson());
            return;
        }
        if (path.equals("/api/backup/schedule")
                && method.equals("POST")) {
            // v3.55.0: save the schedule (or record
            // a restore drill). The passphrase is
            // write-only: it goes into the Keystore
            // token store here and no route returns
            // it.
            try {
                Map<String, Object> scD = Json.obj(
                    Json.parse(new String(body,
                        StandardCharsets.UTF_8)));
                String wsStr = workspace
                    .getAbsolutePath();
                if ("drill".equals(Json.str(
                        scD, "action", ""))) {
                    String rel = Json.str(
                        scD, "path", "");
                    String name = rel.substring(
                        rel.lastIndexOf('/') + 1);
                    File drillFile = new File(new File(
                        workspace, "backups"), name);
                    if (!rel.equals("backups/" + name)
                            || !BackupSchedule
                                .isSchedName(name)
                            || !drillFile.isFile())
                        throw new Exception(
                            "not a scheduled backup "
                            + "of this workspace");
                    synchronized (
                            BackupScheduleStore.class) {
                        Map<String, Object> store =
                            BackupScheduleStore.load(
                                BackupScheduleStore
                                    .fileIn(
                                        ctx.getFilesDir()));
                        Map<String, Object> entry =
                            BackupScheduleStore.entry(
                                store, wsStr);
                        entry.put("lastRestoreTs",
                            (double) (System
                                .currentTimeMillis()
                                / 1000L));
                        entry.put("lastRestoreFile",
                            name);
                        BackupScheduleStore.save(
                            BackupScheduleStore.fileIn(
                                ctx.getFilesDir()),
                            store);
                    }
                    sendJson(out, schedStateJson());
                    return;
                }
                synchronized (BackupScheduleStore.class) {
                    Map<String, Object> store =
                        BackupScheduleStore.load(
                            BackupScheduleStore.fileIn(
                                ctx.getFilesDir()));
                    Map<String, Object> entry =
                        BackupScheduleStore.entry(
                            store, wsStr);
                    if (scD.containsKey("pausedAll"))
                        store.put("pausedAll",
                            BackupScheduleStore.boolOf(
                                scD, "pausedAll",
                                false));
                    Object cfgRaw = scD.get("cfg");
                    if (cfgRaw instanceof Map) {
                        @SuppressWarnings("unchecked")
                        Map<String, Object> cfgMap =
                            (Map<String, Object>) cfgRaw;
                        entry.put("cfg",
                            BackupScheduleStore
                                .cleanCfg(cfgMap));
                    }
                    if (BackupScheduleStore.boolOf(
                            scD, "clearPassphrase",
                            false)) {
                        try {
                            GitTokenKeystore
                                .forBackup(ctx).remove(
                                    BackupSchedule.wskey(
                                        wsStr));
                        } catch (Exception ignored) { }
                    }
                    String pw = Json.str(scD,
                        "passphrase", "");
                    if (!pw.isEmpty()) {
                        if (pw.length() < 8)
                            throw new Exception(
                                "passphrase needs at "
                                + "least 8 characters");
                        GitTokenKeystore.forBackup(ctx)
                            .put(BackupSchedule.wskey(
                                wsStr), pw);
                    }
                    BackupScheduleStore.save(
                        BackupScheduleStore.fileIn(
                            ctx.getFilesDir()), store);
                }
                BackupAlarm.arm(ctx);
                sendJson(out, schedStateJson());
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/backup/schedule/run")
                && method.equals("POST")) {
            // v3.55.0: Run now - a real backup
            // stamped with the actual time, never
            // back-dated to the missed slot.
            String wsStr = workspace.getAbsolutePath();
            Map<String, Object> store =
                BackupScheduleStore.load(
                    BackupScheduleStore.fileIn(
                        ctx.getFilesDir()));
            Map<String, Object> entry =
                BackupScheduleStore.entry(store, wsStr);
            Map<String, Object> cfg =
                BackupScheduleStore.cfgOf(entry);
            int freq = BackupSchedule.freqOf(
                BackupScheduleStore.strOf(
                    cfg, "freq", "off"));
            long slot = BackupSchedule.latestSlot(freq,
                (int) BackupScheduleStore.longOf(
                    cfg, "weekday", 0),
                (int) BackupScheduleStore.longOf(
                    cfg, "hour", 2),
                (int) BackupScheduleStore.longOf(
                    cfg, "minute", 0),
                System.currentTimeMillis() / 1000L);
            Map<String, Object> rec =
                BackupScheduleRunner.runOne(ctx, wsStr,
                    Math.max(slot, 0L), "manual-run");
            String state = schedStateJson();
            sendJson(out, state.substring(
                    0, state.length() - 1)
                + ",\"ran\":"
                + schedHistoryEntryJson(rec) + "}");
            return;
        }
        if (path.equals("/api/pair/join")
                && method.equals("POST")) {
            try {
                Map<String, Object> pairD = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String pairIp = s.getInetAddress() != null
                    ? s.getInetAddress().getHostAddress()
                    : "?";
                long pairNow = System.currentTimeMillis();
                if (PairHub.joinLocked(pairIp, pairNow)) {
                    sendJson(out, 429, "{\"error\":"
                        + "\"too many attempts, try "
                        + "again later\"}");
                    return;
                }
                if (!PairHub.CODE.equals(
                        Json.str(pairD, "code", "").trim())) {
                    PairHub.joinRecord(pairIp, false, pairNow);
                    sendJson(out, 401, "{\"error\":"
                        + "\"wrong pairing code\"}");
                    return;
                }
                PairHub.joinRecord(pairIp, true, pairNow);
                String pairToken = PairHub.issueToken();
                sendJson(out, "{\"ok\":true,\"token\":"
                    + Json.quote(pairToken)
                    + ",\"role\":"
                    + Json.quote(PairHub.roleOf(pairToken))
                    + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/pair/heartbeat")
                && method.equals("POST")) {
            try {
                Map<String, Object> pairD = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String pairId = Json.str(pairD, "id", "");
                if (!pairId.isEmpty()) {
                    Object pairDirty = pairD.get("dirty");
                    PairHub.beat(pairId,
                        Json.str(pairD, "name", "device"),
                        Json.str(pairD, "file", ""),
                        pairDirty != null
                        && "true".equals(String.valueOf(pairDirty)));
                }
                sendJson(out, PairHub.peersJson());
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/file/delete") && method.equals("POST")) {
            if (sshSession != null) {
                // v3.51.0: remote delete via SFTP.
                try {
                    Map<String, Object> sd = Json.obj(
                        Json.parse(new String(body,
                            StandardCharsets.UTF_8)));
                    String srel = SshRemote.rel(
                        Json.str(sd, "path", ""));
                    if (srel.isEmpty())
                        throw new SshRemote.SshError(
                            "cannot delete the workspace "
                            + "root", null);
                    sshSession.delete(srel);
                    sendJson(out, "{\"ok\":true,\"path\":"
                        + Json.quote(srel) + "}");
                } catch (SshRemote.SshError e) {
                    sendJson(out, 400, sshErrorJson(e));
                } catch (Exception e) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote(msg(e)) + "}");
                }
                return;
            }
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String rel = Json.str(d, "path", "");
                // v3.62.0: a "root" field deletes inside
                // that root; a root itself is never
                // deleted through the file API.
                File base = rootBase(d);
                File f = safeIn(base, rel);
                if (f.getPath().equals(base.getCanonicalPath()))
                    throw new IOException("cannot delete the workspace root");
                if (!f.exists())
                    throw new IOException("no such file: " + rel);
                deleteRecursive(f);
                if (base == workspace) pvNoteChange(rel);
                sendJson(out, "{\"ok\":true,\"path\":" + Json.quote(rel) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/workspace")) {
            if (method.equals("GET")) {
                if (sshSession != null) {
                    // v3.51.0: remote workspace info.
                    sendJson(out, "{\"workspace\":"
                        + Json.quote(sshSession.label())
                        + ",\"remote\":true,\"ssh\":{"
                        + "\"host\":"
                        + Json.quote(sshSession.host)
                        + ",\"port\":" + sshSession.port
                        + ",\"user\":"
                        + Json.quote(sshSession.user)
                        + ",\"path\":"
                        + Json.quote(sshSession.path)
                        + ",\"auth\":"
                        + Json.quote(sshSession.auth)
                        + "},\"trusted\":false}");
                } else {
                    // v3.62.0: the root set rides along
                    // (primary first). SSH workspaces are
                    // a single remote root and return no
                    // roots field at all.
                    sendJson(out,
                        "{\"workspace\":\"on-device\""
                        + ",\"roots\":" + rootsJson() + "}");
                }
            } else {
                // v3.62.0: root management rides this
                // route (a "rootsAction" field) - the
                // workspace itself stays fixed, exactly
                // as the 400 below has always said.
                Map<String, Object> rd = null;
                try {
                    rd = Json.obj(Json.parse(new String(
                        body, StandardCharsets.UTF_8)));
                } catch (Exception e) { /* not JSON: the
                    historic 400 below answers */ }
                if (rd != null && rd.containsKey("rootsAction")) {
                    if (sshSession != null) {
                        sendJson(out, 400, "{\"error\":"
                            + Json.quote(
                                "Not available for SSH "
                                + "workspaces yet: a remote "
                                + "workspace is a single root.")
                            + ",\"code\":\"ssh-workspace\"}");
                        return;
                    }
                    try {
                        String act = Json.str(rd,
                            "rootsAction", "");
                        String roots;
                        if (act.equals("add")) {
                            roots = rootsAdd(Json.str(rd,
                                "name", ""));
                        } else if (act.equals("remove")) {
                            roots = rootsRemove(Json.str(rd,
                                "id", ""));
                        } else {
                            throw new IOException(
                                "unknown rootsAction");
                        }
                        sendJson(out, "{\"ok\":true,"
                            + "\"roots\":" + roots + "}");
                    } catch (Exception e) {
                        sendJson(out, 400, "{\"error\":"
                            + Json.quote(msg(e)) + "}");
                    }
                    return;
                }
                sendJson(out, 400, "{\"error\":\"The workspace is fixed "
                    + "in the phone build - use Import/Export.\"}");
            }
            return;
        }
        if (path.equals("/api/ssh/pubkey")
                && method.equals("GET")) {
            // v3.51.0: the app SSH public key (loopback
            // only, like the desktop server).
            if (!sshLoopback(s)) {
                sendJson(out, 403, "{\"error\":"
                    + "\"SSH setup is only available "
                    + "on the host\"}");
                return;
            }
            SshRemote probe = null;
            try {
                probe = newSshRemote("", 22, "", "/",
                                     "key");
                sendJson(out, "{\"pubkey\":"
                    + Json.quote(probe.pubkey()) + "}");
            } catch (SshRemote.SshError e) {
                sendJson(out, 400, sshErrorJson(e));
            } finally {
                if (probe != null) probe.close();
            }
            return;
        }
        if (path.equals("/api/ssh/connect")
                && method.equals("POST")) {
            handleSshConnect(out, body, s);
            return;
        }
        if (path.equals("/api/ssh/disconnect")
                && method.equals("POST")) {
            if (!sshLoopback(s)) {
                sendJson(out, 403, "{\"error\":"
                    + "\"SSH setup is only available "
                    + "on the host\"}");
                return;
            }
            if (sshSession != null) {
                sshSession.close();
                sshSession = null;
            }
            sendJson(out, "{\"ok\":true,"
                + "\"workspace\":\"on-device\"}");
            return;
        }
        if (path.equals("/api/semsearch") && method.equals("POST")) {
            // Roadmap G29: meaning search; mirrors server.py.
            try {
                Map<String, Object> semD = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String semQ = Json.str(semD, "query", "");
                sendJson(out, "{\"results\":"
                    + semSearchJson(semQ) + "}");
            } catch (Exception e) {
                sendJson(out, "{\"error\":" + Json.quote(
                    String.valueOf(e.getMessage())) + "}");
            }
            return;
        }
        if (path.equals("/api/search") && method.equals("POST")) {
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String needle = Json.str(d, "query", "");
                if (needle.isEmpty()) throw new IOException("empty search");
                // Cycle 7 I11: case + regex options,
                // mirroring the desktop route.
                if (needle.length() > 200)
                    throw new IOException(
                        "search pattern too long (200 max)");
                boolean ign = Boolean.TRUE.equals(
                    d.get("ignoreCase"));
                java.util.regex.Pattern pat = null;
                if (Boolean.TRUE.equals(d.get("regex"))) {
                    try {
                        pat = java.util.regex.Pattern.compile(
                            needle, ign
                                ? java.util.regex.Pattern
                                    .CASE_INSENSITIVE
                                : 0);
                    } catch (Exception e) {
                        throw new IOException("bad regex: "
                            + trimTo(String.valueOf(
                                e.getMessage()), 120));
                    }
                }
                String needleL = needle.toLowerCase();
                // v3.62.0: with "roots": "all" the scan
                // runs over every root (primary first) and
                // each match names its root, mirroring the
                // desktop route. The default stays the
                // historic primary-only scan and shape.
                List<File> scanBases = new ArrayList<>();
                List<String> scanIds = new ArrayList<>();
                List<String> scanNames = new ArrayList<>();
                scanBases.add(workspace);
                scanIds.add(RootsStore.PRIMARY_ID);
                scanNames.add(null);
                if ("all".equals(Json.str(d, "roots", ""))) {
                    for (Map<String, Object> e
                            : extraRootEntries()) {
                        String rid = Json.str(e, "id", "");
                        scanBases.add(RootsStore.rootDir(
                            filesDir, rid));
                        scanIds.add(rid);
                        scanNames.add(Json.str(e, "name", rid));
                    }
                }
                boolean multi = scanBases.size() > 1;
                StringBuilder b = new StringBuilder("{\"matches\":[");
                int count = 0;
                for (int bi = 0; bi < scanBases.size()
                        && count < 200; bi++) {
                    File base = scanBases.get(bi);
                    if (!base.isDirectory()) continue;
                    List<File> files = new ArrayList<>();
                    collectTextFiles(base, files);
                    for (File f : files) {
                        if (count >= 200) break;
                        String text;
                        try { text = readFile(f); } catch (Exception e) {
                            continue;
                        }
                        String rel = base.toURI().relativize(
                            f.toURI()).getPath();
                        String[] lines = text.split("\n", -1);
                        for (int i = 0; i < lines.length && count < 200; i++) {
                            boolean hit;
                            if (pat != null)
                                hit = pat.matcher(lines[i]).find();
                            else if (ign)
                                hit = lines[i].toLowerCase()
                                    .contains(needleL);
                            else
                                hit = lines[i].contains(needle);
                            if (hit) {
                                if (count > 0) b.append(',');
                                String t = lines[i].trim();
                                if (t.length() > 200) t = t.substring(0, 200);
                                b.append("{\"path\":").append(Json.quote(rel))
                                 .append(",\"line\":").append(i + 1)
                                 .append(",\"text\":").append(Json.quote(t));
                                if (multi) {
                                    b.append(",\"root\":")
                                     .append(Json.quote(
                                         scanIds.get(bi)))
                                     .append(",\"rootName\":")
                                     .append(scanNames.get(bi) == null
                                         ? "null"
                                         : Json.quote(
                                             scanNames.get(bi)));
                                }
                                b.append("}");
                                count++;
                            }
                        }
                    }
                }
                b.append("],\"truncated\":").append(count >= 200)
                 .append("}");
                sendJson(out, b.toString());
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/replace") && method.equals("POST")) {
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String needle = Json.str(d, "query", "");
                String rep = Json.str(d, "replacement", "");
                if (needle.isEmpty()) throw new IOException("empty search");
                boolean dry = Boolean.TRUE.equals(d.get("dryRun"));
                List<File> files = new ArrayList<>();
                collectTextFiles(workspace, files);
                int changed = 0;
                int total = 0;
                for (File f : files) {
                    String text;
                    try { text = readFile(f); } catch (Exception e) {
                        continue;
                    }
                    int n = 0;
                    int idx = 0;
                    while ((idx = text.indexOf(needle, idx)) >= 0) {
                        n++;
                        idx += needle.length();
                    }
                    if (n > 0) {
                        // Cycle 7 I14: dryRun counts
                        // without writing.
                        if (!dry)
                            writeFile(f, text.replace(needle, rep));
                        changed++;
                        total += n;
                    }
                }
                sendJson(out, "{\"filesChanged\":" + changed
                    + ",\"replacements\":" + total
                    + ",\"dryRun\":" + dry + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/diff-text") && method.equals("POST")) {
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String rel = Json.str(d, "path", "");
                File f = safe(rel);
                String old = f.isFile() ? readFile(f) : "";
                String diff = simpleDiff(rel, old,
                    Json.str(d, "content", ""));
                sendJson(out, "{\"diff\":" + Json.quote(diff) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.startsWith("/api/debug/")) {
            sendJson(out, 400, "{\"error\":\"The debugger runs "
                + "on the desktop build (it needs a Python "
                + "runtime with pdb).\"}");
            return;
        }
        if (path.startsWith("/api/classroom/")) {
            // Roadmap G38: same contract as the desktop.
            // This server binds loopback, so a phone-hosted
            // class reaches viewers on this device (DeX,
            // second screen); LAN classes are hosted by
            // the desktop in LAN mode.
            try {
                handleClassroom(path, method, query, body, out);
            } catch (Exception e) {
                sendJson(out, "{\"error\":" + Json.quote(
                    String.valueOf(e.getMessage())) + "}");
            }
            return;
        }
        if (path.startsWith("/api/rea/")
                || path.equals("/api/ghostre/run")) {
            // REA bridge + GhostRE (v2.42): REA itself is a
            // desktop engine (Node + desktop providers), so on
            // the phone the status route says so plainly and
            // GhostRE - bundled in eco.zip - does the work.
            try {
                handleRea(path, method, body, out);
            } catch (Exception e) {
                sendJson(out, "{\"error\":" + Json.quote(
                    String.valueOf(e.getMessage())) + "}");
            }
            return;
        }
        if (path.startsWith("/api/mcp/")
                || path.startsWith("/api/approve/")
                || path.equals("/api/git/review")
                || path.equals("/api/git/scope")
                || path.startsWith("/api/git/worktree")) {
            // GhostMCP client + Git proof (v2.44): MCP runs
            // through the bundled GhostMCP tool; the review
            // and scope routes run GhostReview / GhostScope
            // over the working tree diff (E8/E9).
            try {
                handleMcpGit(path, method, body, out);
            } catch (Exception e) {
                sendJson(out, "{\"error\":" + Json.quote(
                    String.valueOf(e.getMessage())) + "}");
            }
            return;
        }
        if (path.startsWith("/api/eco/")) {
            // Roadmap ECO E1: the ecosystem runner. The E1
            // proof pair (GhostIndex, GhostDeps) ships in the
            // APK (assets/eco.zip) and runs under the bundled
            // interpreter; the rest of the catalog is listed
            // with its roadmap goal, same as the desktop.
            try {
                handleEco(path, method, body, out);
            } catch (Exception e) {
                sendJson(out, "{\"error\":" + Json.quote(
                    String.valueOf(e.getMessage())) + "}");
            }
            return;
        }
        if (path.equals("/api/verify/run")
                && method.equals("POST")) {
            // Roadmap G32: the phone edition of the pipeline.
            // Its checks stage runs the same on-device
            // checkers /api/check uses; the tests stage is
            // desktop-only, and the report and evidence
            // level say so instead of pretending.
            try {
                sendJson(out, buildVerify());
            } catch (Exception e) {
                sendJson(out, "{\"error\":" + Json.quote(
                    String.valueOf(e.getMessage())) + "}");
            }
            return;
        }
        if (path.startsWith("/api/tests/")) {
            sendJson(out, 400, "{\"error\":\"The test runner "
                + "panel is desktop-only for now. Python files "
                + "themselves run on this phone - use Run.\"}");
            return;
        }
        if (path.equals("/api/check-content")
                && method.equals("POST")) {
            // Python content is checked with the bundled
            // interpreter (G9); other languages keep ok:null,
            // which agent mode reports as "skipped".
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String rel = Json.str(d, "path", "");
                String content = Json.str(d, "content", null);
                if (rel.endsWith(".py") && content != null) {
                    File tmp = new File(ctx.getCacheDir(),
                        "ghost-check-content.py");
                    writeFile(tmp, content);
                    Object[] chk = pySyntaxCheck(tmp);
                    if (chk != null) {
                        boolean ok = (Boolean) chk[0];
                        sendJson(out, "{\"ok\":" + ok
                            + ",\"line\":" + chk[1]
                            + ",\"message\":"
                            + Json.quote((String) chk[2]) + "}");
                        return;
                    }
                }
            } catch (Exception ignored) {}
            sendJson(out, "{\"ok\":null,\"note\":\"no checker for "
                + "this file type on the phone; skipped\"}");
            return;
        }
        if (path.equals("/api/refactor") && method.equals("POST")) {
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String op = Json.str(d, "op", "");
                Map<String, Object> res;
                if (op.equals("extract-function")) {
                    throw new IOException("Extract function runs "
                        + "on the desktop build (it needs a real "
                        + "Python AST). Inline, extract variable, "
                        + "and move work here.");
                } else if (op.equals("inline")) {
                    res = refactorInline(Json.str(d, "name", ""));
                } else if (op.equals("extract-variable")) {
                    res = refactorExtractVar(d);
                } else if (op.equals("move")) {
                    res = refactorMove(Json.str(d, "from", ""),
                                       Json.str(d, "to", ""));
                } else {
                    throw new IOException("unknown refactor: " + op);
                }
                @SuppressWarnings("unchecked")
                List<String[]> changes =
                    (List<String[]>) res.get("changes");
                StringBuilder diff = new StringBuilder();
                StringBuilder filesJson = new StringBuilder("[");
                for (int i = 0; i < changes.size(); i++) {
                    String[] c = changes.get(i);
                    if (i > 0) {
                        diff.append('\n');
                        filesJson.append(',');
                    }
                    diff.append(simpleDiff(c[0], c[1], c[2]));
                    filesJson.append(Json.quote(c[0]));
                }
                filesJson.append(']');
                boolean apply = Boolean.TRUE.equals(d.get("apply"));
                String moveJson = "null";
                if (op.equals("move")) {
                    moveJson = "{\"from\":"
                        + Json.quote(Json.str(d, "from", ""))
                        + ",\"to\":"
                        + Json.quote(Json.str(d, "to", "")) + "}";
                }
                if (apply) {
                    for (String[] c : changes) {
                        File fp = safe(c[0]);
                        if (fp.getParentFile() != null)
                            fp.getParentFile().mkdirs();
                        snapshotHistory(fp, c[2]);
                        writeFile(fp, c[2]);
                    }
                    if (op.equals("move")) {
                        File src = safe(Json.str(d, "from", ""));
                        File dst = safe(Json.str(d, "to", ""));
                        if (dst.getParentFile() != null)
                            dst.getParentFile().mkdirs();
                        if (!src.renameTo(dst))
                            throw new IOException(
                                "could not move the file");
                    }
                }
                StringBuilder info = new StringBuilder("{");
                boolean firstInfo = true;
                for (String k : new String[]{"expr", "replaced",
                        "filesFixed", "replacements"}) {
                    if (res.containsKey(k)) {
                        if (!firstInfo) info.append(',');
                        firstInfo = false;
                        info.append(Json.quote(k)).append(':');
                        Object v = res.get(k);
                        if (v instanceof String)
                            info.append(Json.quote((String) v));
                        else
                            info.append(v);
                    }
                }
                info.append('}');
                sendJson(out, "{\"diff\":" + Json.quote(diff.toString())
                    + ",\"applied\":" + apply
                    + ",\"info\":" + info
                    + ",\"files\":" + filesJson
                    + ",\"move\":" + moveJson + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/rename-symbol")
                && method.equals("POST")) {
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String word = Json.str(d, "word", "");
                String rep = Json.str(d, "replacement", "");
                if (!word.matches("[A-Za-z_$][A-Za-z0-9_$]*")
                        || !rep.matches("[A-Za-z_$][A-Za-z0-9_$]*"))
                    throw new IOException("not an identifier");
                java.util.regex.Pattern pat =
                    java.util.regex.Pattern.compile(
                        "\\b" + java.util.regex.Pattern.quote(word)
                        + "\\b");
                List<File> files = new ArrayList<>();
                collectTextFiles(workspace, files);
                int changed = 0;
                int total = 0;
                for (File f : files) {
                    String text;
                    try { text = readFile(f); }
                    catch (Exception e) { continue; }
                    java.util.regex.Matcher m = pat.matcher(text);
                    int n = 0;
                    while (m.find()) n++;
                    if (n > 0) {
                        m.reset();
                        writeFile(f, m.replaceAll(
                            java.util.regex.Matcher
                                .quoteReplacement(rep)));
                        changed++;
                        total += n;
                    }
                }
                sendJson(out, "{\"filesChanged\":" + changed
                    + ",\"replacements\":" + total + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/git/status")) {
            sendJson(out, "{\"repo\":false,\"error\":\"git isn't "
                + "available in the phone build\"}");
            return;
        }
        if (path.equals("/api/context") && method.equals("POST")) {
            // Smart context (G4) is native on the phone; the
            // GhostSlice modes stay desktop-only (stub below).
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                if ("smart".equals(Json.str(d, "mode", ""))) {
                    sendJson(out, smartContextJson(
                        Json.str(d, "seed", ""),
                        Json.num(d, "budget", 6000)));
                    return;
                }
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
                return;
            }
        }
        if (path.equals("/api/run") && method.equals("POST")) {
            // Roadmap G9: Python files run on the bundled
            // interpreter. v3.36.0: JavaScript files run on
            // the bundled QuickJS-NG interpreter the same
            // way (separate child process, no bridge);
            // everything else keeps the honest desktop-only
            // answer from the stub below.
            try {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String rel = Json.str(d, "path", "");
                if (rel.endsWith(".js") || rel.endsWith(".mjs")) {
                    File f = safe(rel);
                    if (!f.isFile())
                        throw new IOException("no such file: " + rel);
                    List<String> cmd = new ArrayList<>();
                    cmd.add(qjsBin());
                    // --std exposes the std/os globals,
                    // the qjs standalone's documented
                    // surface; module vs classic script
                    // is autodetected from the source, so
                    // ES-module entries with relative
                    // imports run as-is.
                    cmd.add("--std");
                    cmd.add(f.getAbsolutePath());
                    ProcResult r;
                    try {
                        r = runProcess(cmd, workspace, 20,
                            jsEnv());
                    } catch (IOException ioe) {
                        throw new IOException("bundled "
                            + "JavaScript engine failed to "
                            + "start on this device: "
                            + msg(ioe));
                    }
                    String runOut = r.stdout;
                    if (runOut.length() > 32768)
                        runOut = runOut.substring(
                            runOut.length() - 32768);
                    String runErr = r.stderr;
                    if (runErr.length() > 8192)
                        runErr = runErr.substring(
                            runErr.length() - 8192);
                    sendJson(out, "{\"ok\":true,\"code\":" + r.code
                        + ",\"stdout\":" + Json.quote(runOut)
                        + ",\"stderr\":" + Json.quote(runErr)
                        + ",\"ms\":" + r.ms
                        + ",\"cmd\":"
                        + Json.quote("qjs " + rel)
                        + ",\"engine\":"
                        + Json.quote("JavaScript \u00b7 built-in "
                            + "engine (QuickJS-NG 0.18.0)")
                        + "}");
                    return;
                }
                if (rel.endsWith(".py")) {
                    File f = safe(rel);
                    if (!f.isFile())
                        throw new IOException("no such file: " + rel);
                    if (!ensurePythonHome())
                        throw new IOException("the bundled Python "
                            + "runtime could not be unpacked");
                    List<String> cmd = new ArrayList<>();
                    cmd.add(pythonBin());
                    cmd.add(f.getAbsolutePath());
                    ProcResult r;
                    try {
                        r = runProcess(cmd, workspace, 20,
                            pythonEnv());
                    } catch (IOException ioe) {
                        throw new IOException("bundled Python "
                            + "failed to start on this device: "
                            + msg(ioe));
                    }
                    String runOut = r.stdout;
                    if (runOut.length() > 32768)
                        runOut = runOut.substring(
                            runOut.length() - 32768);
                    String runErr = r.stderr;
                    if (runErr.length() > 8192)
                        runErr = runErr.substring(
                            runErr.length() - 8192);
                    sendJson(out, "{\"ok\":true,\"code\":" + r.code
                        + ",\"stdout\":" + Json.quote(runOut)
                        + ",\"stderr\":" + Json.quote(runErr)
                        + ",\"ms\":" + r.ms
                        + ",\"cmd\":"
                        + Json.quote("python3 " + rel) + "}");
                    return;
                }
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
                return;
            }
        }
        if (path.startsWith("/api/git/")) {
            // Roadmap G11: real git on the bundled binary.
            // Shapes mirror the desktop endpoints exactly.
            try {
                if (path.equals("/api/git/status")) {
                    ProcResult gr = gitRun(gitArgs("status",
                        "--porcelain=v1", "--branch"));
                    if (gr.code != 0) {
                        sendJson(out, "{\"repo\":false,\"error\":"
                            + Json.quote(trimTo(gr.stderr, 200))
                            + "}");
                        return;
                    }
                    String branch = "";
                    int ahead = 0;
                    int behind = 0;
                    StringBuilder ch = new StringBuilder();
                    StringBuilder conf = new StringBuilder();
                    for (String ln : gr.stdout.split("\n")) {
                        if (ln.startsWith("## ")) {
                            String b = ln.substring(3);
                            int dots = b.indexOf("...");
                            branch = (dots >= 0
                                ? b.substring(0, dots) : b).trim();
                            // Cycle 4 I1: [ahead N, behind M]
                            ahead = headerCount(ln, "ahead ");
                            behind = headerCount(ln, "behind ");
                        } else if (ln.length() > 3) {
                            if (ch.length() > 0) ch.append(",");
                            ch.append("{\"index\":")
                              .append(Json.quote(
                                  ln.substring(0, 1)))
                              .append(",\"worktree\":")
                              .append(Json.quote(
                                  ln.substring(1, 2)))
                              .append(",\"path\":")
                              .append(Json.quote(
                                  ln.substring(3).trim()))
                              .append("}");
                            // M4: D9 parity - unmerged
                            // paths ride the same status,
                            // as on the desktop server.
                            if (isConflictXY(ln.charAt(0),
                                    ln.charAt(1))) {
                                if (conf.length() > 0)
                                    conf.append(",");
                                conf.append(Json.quote(
                                    ln.substring(3).trim()));
                            }
                        }
                    }
                    String scopeLine = "";
                    File packMd = new File(new File(
                        new File(workspace, ".ghostide"),
                        "scope-pack"), "REVIEW.md");
                    if (packMd.isFile()) {
                        try {
                            for (String ln : readFile(packMd)
                                    .split("\n")) {
                                String t = ln.trim()
                                    .replaceFirst("^#+\\s*", "");
                                if (!t.isEmpty()) {
                                    scopeLine = t.length() > 160
                                        ? t.substring(0, 160) : t;
                                    break;
                                }
                            }
                        } catch (Exception ignored) {}
                    }
                    // Cycle 7 I8: stash depth rides status.
                    int stashN = 0;
                    try {
                        ProcResult gs = gitRun(gitArgs(
                            "stash", "list"));
                        if (gs.code == 0)
                            for (String ln
                                    : gs.stdout.split("\n"))
                                if (!ln.trim().isEmpty())
                                    stashN++;
                    } catch (Exception ignored) {}
                    String mergeState = gitMergeState();
                    sendJson(out, "{\"repo\":true,\"branch\":"
                        + Json.quote(branch) + ",\"ahead\":"
                        + ahead + ",\"behind\":" + behind
                        + ",\"changes\":["
                        + ch + "],\"stash\":" + stashN
                        + ",\"conflicts\":[" + conf + "]"
                        + ",\"mergeState\":"
                        + (mergeState == null ? "null"
                            : Json.quote(mergeState))
                        + ",\"scope_line\":"
                        + Json.quote(scopeLine) + "}");
                    return;
                }
                if (path.equals("/api/git/remote")) {
                    ProcResult gr = gitRun(gitArgs("remote"));
                    if (gr.code != 0) {
                        sendJson(out, "{\"repo\":false,\"error\":"
                            + Json.quote(trimTo(gr.stderr, 200))
                            + "}");
                        return;
                    }
                    StringBuilder rb = new StringBuilder();
                    for (String ln : gr.stdout.split("\n")) {
                        String name = ln.trim();
                        if (name.isEmpty()) continue;
                        if (rb.length() > 0) rb.append(",");
                        ProcResult gu = gitRun(gitArgs(
                            "remote", "get-url", name));
                        rb.append("{\"name\":")
                          .append(Json.quote(name))
                          .append(",\"url\":")
                          .append(Json.quote(gu.code == 0
                              ? gu.stdout.trim() : ""))
                          .append("}");
                    }
                    sendJson(out, "{\"repo\":true,\"remotes\":["
                        + rb + "]}");
                    return;
                }
                if (path.equals("/api/git/diff")) {
                    String rel = queryParam(query, "path");
                    safe(rel);
                    // v3.58.0: the time machine diffs a
                    // revision against the working tree
                    // (?from=<rev>) or two revisions
                    // (?from=&to=); revisions ride the
                    // hex pin, mirroring server.py. No
                    // params = worktree vs HEAD.
                    String frm = queryParam(query, "from");
                    String to = queryParam(query, "to");
                    if ((frm != null && !frm.isEmpty())
                            || (to != null && !to.isEmpty())) {
                        String[] revs = {frm, to};
                        for (String rev : revs) {
                            if (rev != null && !rev.isEmpty()
                                    && !rev.matches(
                                        "[0-9a-f]{7,40}")) {
                                sendJson(out, 400,
                                    "{\"error\":\"bad "
                                    + "revision\"}");
                                return;
                            }
                        }
                        java.util.List<String> dargs =
                            new java.util.ArrayList<>();
                        dargs.add("diff");
                        dargs.add("--no-color");
                        boolean hasFrom = frm != null
                            && !frm.isEmpty();
                        boolean hasTo = to != null
                            && !to.isEmpty();
                        if (hasFrom && hasTo) {
                            dargs.add(frm);
                            dargs.add(to);
                        } else if (hasFrom) {
                            dargs.add(frm);
                        } else {
                            dargs.add("HEAD");
                            dargs.add(to);
                        }
                        dargs.add("--");
                        dargs.add(rel);
                        // v3.58.0: across a rename the
                        // file's second name rides as
                        // another pathspec so git pairs
                        // the rename, mirroring
                        // server.py.
                        String rel2 = queryParam(query,
                            "path2");
                        if (rel2 != null && !rel2.isEmpty()
                                && !rel2.equals(rel)) {
                            safe(rel2);
                            dargs.add(rel2);
                        }
                        ProcResult gr2 = gitRun(dargs);
                        if (gr2.code != 0)
                            throw new IOException(trimTo(
                                gr2.stderr, 300));
                        sendJson(out, "{\"path\":"
                            + Json.quote(rel) + ",\"diff\":"
                            + Json.quote(gr2.stdout) + "}");
                        return;
                    }
                    ProcResult gr = gitRun(gitArgs("diff",
                        "HEAD", "--", rel));
                    if (gr.code != 0)
                        throw new IOException(trimTo(gr.stderr,
                            300));
                    sendJson(out, "{\"path\":" + Json.quote(rel)
                        + ",\"diff\":" + Json.quote(gr.stdout)
                        + "}");
                    return;
                }
                if (path.equals("/api/git/log")) {
                    // v3.49.0: ?since=<ref> serves the
                    // commits since a tag/ref (the
                    // release wizard's changelog source),
                    // capped wider; the ref rides the
                    // branch pin, mirroring server.py.
                    String since = queryParam(query,
                        "since");
                    // v3.58.0: ?path=<file> serves the
                    // time machine's per-file timeline
                    // (git log --follow, full hash +
                    // date + author); ?full=1 serves
                    // the repo timeline in the same
                    // shape, mirroring server.py.
                    String fpath = queryParam(query, "path");
                    String fullP = queryParam(query, "full");
                    if (fpath != null && !fpath.trim().isEmpty()) {
                        fpath = fpath.trim();
                        safe(fpath);
                        ProcResult fl = gitRun(gitArgs("log",
                            "--follow", "-100",
                            "--name-status",
                            "--format=%H%x09%at%x09%an%x09%s",
                            "--", fpath));
                        sendJson(out, "{\"path\":"
                            + Json.quote(fpath) + ",\"commits\":"
                            + fileLogJson(fl, fpath) + "}");
                        return;
                    }
                    if ("1".equals(fullP)) {
                        ProcResult fl = gitRun(gitArgs("log",
                            "-100",
                            "--format=%H%x09%at%x09%an%x09%s"));
                        sendJson(out, "{\"commits\":"
                            + fullLogJson(fl) + "}");
                        return;
                    }
                    ProcResult gr;
                    if (since != null
                            && !since.trim().isEmpty()) {
                        since = since.trim();
                        boolean okRef = since.matches(
                            "[A-Za-z0-9][A-Za-z0-9._/-]*")
                            && !since.contains("..")
                            && !since.endsWith("/")
                            && !since.endsWith(".lock");
                        if (!okRef) {
                            sendJson(out, 400,
                                "{\"error\":\"bad since "
                                + "ref\"}");
                            return;
                        }
                        gr = gitRun(gitArgs("log",
                            "--oneline", "-200",
                            since + "..HEAD"));
                    } else {
                        gr = gitRun(gitArgs("log",
                            "--oneline", "-20"));
                    }
                    StringBuilder cm = new StringBuilder();
                    if (gr.code == 0) {
                        for (String ln : gr.stdout.split("\n")) {
                            if (ln.trim().isEmpty()) continue;
                            int sp = ln.indexOf(' ');
                            if (cm.length() > 0) cm.append(",");
                            cm.append("{\"hash\":")
                              .append(Json.quote(sp >= 0
                                  ? ln.substring(0, sp) : ln))
                              .append(",\"subject\":")
                              .append(Json.quote(sp >= 0
                                  ? ln.substring(sp + 1) : ""))
                              .append("}");
                        }
                    }
                    sendJson(out, "{\"commits\":[" + cm + "]}");
                    return;
                }
                if (path.equals("/api/git/conflict")) {
                    /* M4: D9 parity - base / ours / theirs
                       stage contents plus the working file
                       for one conflicted path, in exactly
                       the desktop server's shape. A stage
                       that does not exist in this conflict
                       comes back null, never an error. The
                       phone card resolver and the desktop
                       three-pane editor read the same
                       endpoint. */
                    String rel = queryParam(query, "path");
                    File wf = safe(rel);
                    ProcResult lu = gitRun(gitArgs(
                        "ls-files", "-u", "--", rel));
                    if (lu.code != 0)
                        throw new IOException(trimTo(
                            lu.stderr, 300));
                    java.util.Set<Integer> stages =
                        new java.util.TreeSet<>();
                    for (String ln : lu.stdout.split("\n")) {
                        String[] parts = ln.trim()
                            .split("\\s+");
                        if (parts.length >= 3) {
                            try {
                                stages.add(Integer.parseInt(
                                    parts[2]));
                            } catch (Exception ignored) {}
                        }
                    }
                    if (stages.isEmpty())
                        throw new IOException(
                            "no conflict recorded for " + rel);
                    StringBuilder sb = new StringBuilder();
                    sb.append("{\"path\":").append(
                        Json.quote(rel));
                    sb.append(",\"stages\":[");
                    boolean firstStage = true;
                    for (int n : stages) {
                        if (!firstStage) sb.append(",");
                        firstStage = false;
                        sb.append(n);
                    }
                    sb.append("]");
                    String[] keys = {"base", "ours", "theirs"};
                    /* v3.57 parity: fetch the stage texts
                       first and check for a binary
                       conflict (a NUL in a stage or the
                       working file) - binary comes back
                       flagged with no texts, exactly as
                       the desktop server answers. */
                    String[] texts = new String[3];
                    for (int n = 1; n <= 3; n++) {
                        if (stages.contains(n)) {
                            ProcResult sh = gitRun(gitArgs(
                                "show", ":" + n + ":" + rel));
                            texts[n - 1] = sh.code == 0
                                ? sh.stdout : null;
                        }
                    }
                    String working = wf.isFile()
                        ? readFile(wf) : null;
                    boolean binary = false;
                    for (String t : texts)
                        if (t != null && t.indexOf('\0') >= 0)
                            binary = true;
                    if (working != null
                        && working.indexOf('\0') >= 0)
                        binary = true;
                    if (binary)
                        sb.append(",\"binary\":true");
                    for (int n = 1; n <= 3; n++) {
                        sb.append(",\"").append(keys[n - 1])
                          .append("\":");
                        sb.append(!binary
                                && texts[n - 1] != null
                            ? Json.quote(texts[n - 1])
                            : "null");
                    }
                    sb.append(",\"working\":");
                    sb.append(!binary && working != null
                        ? Json.quote(working) : "null");
                    sb.append("}");
                    sendJson(out, sb.toString());
                    return;
                }
                if (path.equals("/api/git/show")) {
                    // Cycle 5 I16: one commit, stat + patch;
                    // the hash is pinned to hex.
                    String chash = queryParam(query, "hash");
                    if (chash == null
                            || !chash.matches("[0-9a-f]{7,40}")) {
                        sendJson(out, 400, "{\"error\":"
                            + "\"bad commit hash\"}");
                        return;
                    }
                    // v3.58.0: ?path=<file> serves the
                    // time machine's file-at-a-revision
                    // read (a binary revision is flagged,
                    // never garbled); ?names=1 serves the
                    // commit's changed-files list,
                    // mirroring server.py.
                    String spath = queryParam(query, "path");
                    if (spath != null && !spath.trim().isEmpty()) {
                        spath = spath.trim();
                        safe(spath);
                        ProcResult sh = gitRun(gitArgs("show",
                            chash + ":" + spath));
                        if (sh.code != 0) {
                            sendJson(out, 400, "{\"error\":"
                                + Json.quote(trimTo(sh.stderr,
                                    200)) + "}");
                            return;
                        }
                        String tmBody = sh.stdout == null
                            ? "" : sh.stdout;
                        int size = tmBody.getBytes(
                            StandardCharsets.UTF_8).length;
                        if (tmBody.indexOf('\0') >= 0) {
                            sendJson(out, "{\"path\":"
                                + Json.quote(spath) + ",\"hash\":"
                                + Json.quote(chash)
                                + ",\"binary\":true,\"size\":"
                                + size + ",\"content\":null}");
                            return;
                        }
                        boolean trunc = tmBody.length()
                            > 2000000;
                        String content = trunc
                            ? tmBody.substring(0, 2000000)
                            : tmBody;
                        sendJson(out, "{\"path\":"
                            + Json.quote(spath) + ",\"hash\":"
                            + Json.quote(chash)
                            + ",\"binary\":false,\"size\":"
                            + size + ",\"truncated\":"
                            + trunc + ",\"content\":"
                            + Json.quote(content) + "}");
                        return;
                    }
                    if ("1".equals(queryParam(query, "names"))) {
                        ProcResult ns = gitRun(gitArgs("show",
                            "--name-status", "--format=",
                            chash));
                        if (ns.code != 0) {
                            sendJson(out, 400, "{\"error\":"
                                + Json.quote(trimTo(ns.stderr,
                                    200)) + "}");
                            return;
                        }
                        StringBuilder fb = new StringBuilder(
                            "{\"hash\":" + Json.quote(chash)
                            + ",\"files\":[");
                        boolean firstF = true;
                        for (String ln : ns.stdout.split("\n")) {
                            if (ln.trim().isEmpty()) continue;
                            String[] fp = ln.split("\t", -1);
                            if (fp.length < 2) continue;
                            if (!firstF) fb.append(",");
                            firstF = false;
                            fb.append("{\"status\":")
                              .append(Json.quote(fp[0]))
                              .append(",\"path\":")
                              .append(Json.quote(
                                  fp[fp.length - 1]));
                            if (fp.length > 2)
                                fb.append(",\"oldPath\":")
                                  .append(Json.quote(fp[1]));
                            fb.append("}");
                        }
                        fb.append("]}");
                        sendJson(out, fb.toString());
                        return;
                    }
                    ProcResult gr = gitRun(gitArgs("show",
                        "--stat", "--patch", "--no-color",
                        chash));
                    if (gr.code != 0) {
                        sendJson(out, 400, "{\"error\":"
                            + Json.quote(trimTo(
                                gr.stderr, 200)) + "}");
                        return;
                    }
                    String showBody =
                        gr.stdout.length() > 20000
                        ? gr.stdout.substring(0, 20000)
                        : gr.stdout;
                    sendJson(out, "{\"output\":"
                        + Json.quote(showBody) + "}");
                    return;
                }
                if (path.equals("/api/git/stash")) {
                    // Cycle 7 I6: the stash list.
                    ProcResult gr = gitRun(gitArgs("stash",
                        "list", "--format=%gd%x09%s"));
                    StringBuilder sb = new StringBuilder(
                        "{\"entries\":[");
                    if (gr.code == 0) {
                        boolean first = true;
                        for (String line
                                : gr.stdout.split("\n")) {
                            if (line.trim().isEmpty())
                                continue;
                            int tab = line.indexOf('\t');
                            String ref = tab >= 0
                                ? line.substring(0, tab)
                                : line;
                            String msg = tab >= 0
                                ? line.substring(tab + 1) : "";
                            int oi = ref.indexOf('{');
                            int ci = ref.indexOf('}');
                            int idx = 0;
                            if (oi >= 0 && ci > oi) {
                                try {
                                    idx = Integer.parseInt(
                                        ref.substring(oi + 1, ci));
                                } catch (Exception ignored) {}
                            }
                            if (!first) sb.append(",");
                            first = false;
                            sb.append("{\"index\":").append(idx)
                              .append(",\"ref\":")
                              .append(Json.quote(ref))
                              .append(",\"message\":")
                              .append(Json.quote(msg))
                              .append("}");
                        }
                    }
                    sb.append("]}");
                    sendJson(out, sb.toString());
                    return;
                }
                if (path.equals("/api/git/tags")) {
                    // Cycle 8 I11: the tag list.
                    // v3.49.0: the creator date rides
                    // along (unix seconds) so the
                    // release wizard can order tags.
                    ProcResult gr = gitRun(gitArgs("tag",
                        "--list",
                        "--format=%(refname:short)"
                        + "%09%(objectname:short)"
                        + "%09%(creatordate:unix)"));
                    StringBuilder sb = new StringBuilder(
                        "{\"tags\":[");
                    if (gr.code == 0) {
                        boolean first = true;
                        for (String line
                                : gr.stdout.split("\n")) {
                            if (line.trim().isEmpty())
                                continue;
                            String[] parts = line.split("\t");
                            String nm = parts[0];
                            String tgt = parts.length > 1
                                ? parts[1] : "";
                            long tdate = 0;
                            if (parts.length > 2) {
                                try {
                                    tdate = Long.parseLong(
                                        parts[2].trim());
                                } catch (Exception e) {
                                    tdate = 0;
                                }
                            }
                            if (!first) sb.append(",");
                            first = false;
                            sb.append("{\"name\":")
                              .append(Json.quote(nm))
                              .append(",\"target\":")
                              .append(Json.quote(tgt))
                              .append(",\"date\":")
                              .append(tdate)
                              .append("}");
                        }
                    }
                    sb.append("]}");
                    sendJson(out, sb.toString());
                    return;
                }
                if (path.equals("/api/git/branches")) {
                    // Cycle 7 I1: the branch list.
                    ProcResult gr = gitRun(gitArgs("branch",
                        "--format=%(refname:short)\t%(HEAD)"));
                    StringBuilder sb = new StringBuilder(
                        "{\"branches\":[");
                    if (gr.code == 0) {
                        boolean first = true;
                        for (String line
                                : gr.stdout.split("\n")) {
                            if (line.trim().isEmpty())
                                continue;
                            int tab = line.indexOf('\t');
                            String nm = tab >= 0
                                ? line.substring(0, tab)
                                : line;
                            boolean cur = tab >= 0
                                && line.substring(tab + 1)
                                    .trim().equals("*");
                            if (!first) sb.append(",");
                            first = false;
                            sb.append("{\"name\":")
                              .append(Json.quote(nm))
                              .append(",\"current\":")
                              .append(cur).append("}");
                        }
                    }
                    sb.append("]}");
                    sendJson(out, sb.toString());
                    return;
                }
                if (path.equals("/api/git/diff-all")) {
                    // v3.67.0: ?staged=1 serves ONLY the
                    // staged (index) diff, mirroring
                    // server.py - the ambient commit
                    // draft describes the staged set.
                    if ("1".equals(queryParam(query, "staged"))) {
                        ProcResult gs = gitRun(gitArgs("diff",
                            "--cached", "--no-color"));
                        if (gs.code != 0) {
                            sendJson(out, "{\"repo\":false}");
                            return;
                        }
                        String sdiff = gs.stdout;
                        if (sdiff.length() > 60000)
                            sdiff = sdiff.substring(0, 60000);
                        sendJson(out, "{\"diff\":"
                            + Json.quote(sdiff) + "}");
                        return;
                    }
                    ProcResult gr = gitRun(gitArgs("diff",
                        "HEAD", "--no-color"));
                    if (gr.code != 0)
                        gr = gitRun(gitArgs("diff", "--cached",
                            "--no-color"));
                    if (gr.code != 0) {
                        sendJson(out, "{\"repo\":false}");
                        return;
                    }
                    String diff = gr.stdout;
                    // Roadmap G26: generous cap like desktop;
                    // the pre-commit review reads this too.
                    if (diff.length() > 60000)
                        diff = diff.substring(0, 60000);
                    sendJson(out, "{\"diff\":"
                        + Json.quote(diff) + "}");
                    return;
                }
                if (path.equals("/api/git/blame")) {
                    String rel = queryParam(query, "path");
                    if ("1".equals(queryParam(query, "full"))) {
                        // v3.58.0: the time machine's
                        // "Blame (at HEAD)" - per-line
                        // author/time for the whole file
                        // at HEAD, capped, mirroring
                        // server.py.
                        safe(rel);
                        ProcResult bf = gitRun(gitArgs(
                            "blame", "--porcelain", "--", rel));
                        if (bf.code != 0) {
                            sendJson(out, "{\"ok\":false}");
                            return;
                        }
                        StringBuilder lb = new StringBuilder(
                            "{\"ok\":true,\"lines\":[");
                        String bSha = "";
                        String bAuthor = "";
                        long bWhen = 0;
                        int bFinal = 0;
                        int bCount = 0;
                        boolean bTrunc = false;
                        for (String ln : bf.stdout.split("\n")) {
                            if (ln.length() > 41
                                    && ln.charAt(40) == ' '
                                    && ln.substring(0, 40)
                                        .matches("[0-9a-f]{40}")) {
                                String[] hp = ln.split(" ");
                                bSha = hp[0];
                                try {
                                    bFinal = Integer.parseInt(
                                        hp[2]);
                                } catch (Exception ignored) {}
                                bAuthor = "";
                                bWhen = 0;
                            } else if (ln.startsWith(
                                    "author ")) {
                                bAuthor = ln.substring(7);
                            } else if (ln.startsWith(
                                    "author-time ")) {
                                try {
                                    bWhen = Long.parseLong(
                                        ln.substring(12).trim());
                                } catch (Exception ignored) {}
                            } else if (ln.startsWith("\t")) {
                                if (bCount >= 5000) {
                                    bTrunc = true;
                                    break;
                                }
                                if (bCount > 0) lb.append(",");
                                bCount++;
                                lb.append("{\"line\":")
                                  .append(bFinal)
                                  .append(",\"author\":")
                                  .append(Json.quote(bAuthor))
                                  .append(",\"time\":")
                                  .append(bWhen)
                                  .append(",\"hash\":")
                                  .append(Json.quote(
                                      bSha.length() >= 7
                                          ? bSha.substring(0, 7)
                                          : bSha))
                                  .append("}");
                            }
                        }
                        lb.append("],\"truncated\":")
                          .append(bTrunc).append("}");
                        sendJson(out, lb.toString());
                        return;
                    }
                    String lineS = queryParam(query, "line");
                    int lineNo = 1;
                    try { lineNo = Integer.parseInt(lineS); }
                    catch (Exception ignored) {}
                    ProcResult gr = gitRun(gitArgs("blame",
                        "--porcelain", "-L",
                        lineNo + "," + lineNo, "--", rel));
                    if (gr.code != 0) {
                        sendJson(out, "{\"ok\":false}");
                        return;
                    }
                    String author = "";
                    String summary = "";
                    long when = 0;
                    for (String ln : gr.stdout.split("\n")) {
                        if (ln.startsWith("author "))
                            author = ln.substring(7);
                        else if (ln.startsWith("author-time ")) {
                            try {
                                when = Long.parseLong(
                                    ln.substring(12).trim());
                            } catch (Exception ignored) {}
                        } else if (ln.startsWith("summary "))
                            summary = ln.substring(8);
                    }
                    sendJson(out, "{\"ok\":true,\"author\":"
                        + Json.quote(author) + ",\"time\":" + when
                        + ",\"summary\":" + Json.quote(summary)
                        + "}");
                    return;
                }
                if (path.equals("/api/git/init")
                        && method.equals("POST")) {
                    ProcResult gr = gitRun(gitArgs("init"));
                    if (gr.code != 0)
                        throw new IOException(trimTo(gr.stderr,
                            300));
                    sendJson(out, "{\"ok\":true,\"output\":"
                        + Json.quote(gr.stdout.trim()) + "}");
                    return;
                }
                if (path.equals("/api/git/tag")
                        && method.equals("POST")) {
                    // Cycle 8 I11: create / delete a tag;
                    // name pin mirrors the branch pin.
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    String action = Json.str(gd, "action", "");
                    String name = Json.str(gd, "name", "")
                        .trim();
                    boolean okName = name.matches(
                        "[A-Za-z0-9][A-Za-z0-9._/-]*")
                        && !name.contains("..")
                        && !name.endsWith("/")
                        && !name.endsWith(".lock");
                    if (!okName)
                        throw new IOException("bad tag name");
                    List<String> args;
                    if (action.equals("create")) {
                        // v3.49.0: an optional message
                        // makes the tag annotated (the
                        // release wizard's tags carry
                        // version + date), mirroring
                        // server.py.
                        String tmsg = Json.str(gd,
                            "message", "").trim();
                        if (!tmsg.isEmpty()) {
                            if (tmsg.length() > 500)
                                tmsg = tmsg.substring(0, 500);
                            args = gitArgs("tag", "-a", name,
                                "-m", tmsg);
                        } else {
                            args = gitArgs("tag", name);
                        }
                        String th = Json.str(gd, "hash", "")
                            .trim();
                        if (!th.isEmpty()) {
                            if (!th.matches("[0-9a-f]{7,40}"))
                                throw new IOException(
                                    "bad commit hash");
                            args.add(th);
                        }
                    } else if (action.equals("delete")) {
                        args = gitArgs("tag", "-d", name);
                    } else {
                        throw new IOException(
                            "unknown tag action");
                    }
                    ProcResult gr = gitRun(args);
                    if (gr.code != 0)
                        throw new IOException(trimTo(
                            gr.stderr.isEmpty()
                                ? gr.stdout : gr.stderr, 300));
                    sendJson(out, "{\"ok\":true}");
                    return;
                }
                if (path.equals("/api/git/amend")
                        && method.equals("POST")) {
                    // Cycle 8 I13: amend HEAD.
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    String msg = Json.str(gd, "message", "")
                        .trim();
                    List<String> args = gitArgs("commit",
                        "--amend");
                    if (!msg.isEmpty()) {
                        args.add("-m");
                        args.add(msg.length() > 200
                            ? msg.substring(0, 200) : msg);
                    } else {
                        args.add("--no-edit");
                    }
                    ProcResult gr = gitRun(args);
                    if (gr.code != 0)
                        throw new IOException(trimTo(
                            gr.stderr.isEmpty()
                                ? gr.stdout : gr.stderr, 300));
                    sendJson(out, "{\"ok\":true}");
                    return;
                }
                if (path.equals("/api/git/stash")
                        && method.equals("POST")) {
                    // Cycle 7 I6: push / apply / pop / drop;
                    // the ref is rebuilt from a pinned int.
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    String action = Json.str(gd, "action", "");
                    List<String> args;
                    if (action.equals("push")) {
                        String msg = Json.str(gd, "message",
                            "").trim();
                        if (msg.length() > 120)
                            msg = msg.substring(0, 120);
                        if (msg.isEmpty()) msg = "GhostIDE stash";
                        args = gitArgs("stash", "push", "-m", msg);
                        if (Boolean.TRUE.equals(
                                gd.get("untracked")))
                            args.add("-u");
                    } else if (action.equals("apply")
                            || action.equals("pop")
                            || action.equals("drop")) {
                        Object io = gd.get("index");
                        if (!(io instanceof Number))
                            throw new IOException(
                                "bad stash index");
                        double dv = ((Number) io).doubleValue();
                        if (dv != Math.floor(dv)
                                || dv < 0 || dv > 99)
                            throw new IOException(
                                "bad stash index");
                        args = gitArgs("stash", action,
                            "stash@{" + (int) dv + "}");
                    } else {
                        throw new IOException(
                            "unknown stash action");
                    }
                    ProcResult gr = gitRun(args);
                    if (gr.code != 0)
                        throw new IOException(trimTo(
                            gr.stderr.isEmpty()
                                ? gr.stdout : gr.stderr, 300));
                    if (action.equals("push")
                            && gr.stdout.contains(
                                "No local changes"))
                        throw new IOException(
                            "nothing to stash: no tracked "
                            + "changes (tick 'include "
                            + "untracked' for new files)");
                    sendJson(out, "{\"ok\":true}");
                    return;
                }
                if (path.equals("/api/git/branch")
                        && method.equals("POST")) {
                    // Cycle 7 I2: create / delete / switch;
                    // the name pin mirrors the desktop's
                    // _branch_name_ok exactly.
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    String action = Json.str(gd, "action", "");
                    String name = Json.str(gd, "name", "")
                        .trim();
                    boolean okName = name.matches(
                        "[A-Za-z0-9][A-Za-z0-9._/-]*")
                        && !name.contains("..")
                        && !name.endsWith("/")
                        && !name.endsWith(".lock");
                    if (!okName)
                        throw new IOException("bad branch name");
                    List<String> args;
                    if (action.equals("create")) {
                        boolean sw = Boolean.TRUE.equals(
                            gd.get("switch"));
                        args = sw
                            ? gitArgs("switch", "-c", name)
                            : gitArgs("branch", name);
                    } else if (action.equals("delete")) {
                        ProcResult cur = gitRun(gitArgs(
                            "branch", "--show-current"));
                        if (cur.stdout.trim().equals(name))
                            throw new IOException(
                                "cannot delete the current branch");
                        args = gitArgs("branch", "-d", name);
                    } else if (action.equals("switch")) {
                        args = gitArgs("switch", name);
                    } else {
                        throw new IOException(
                            "unknown branch action");
                    }
                    ProcResult gr = gitRun(args);
                    if (gr.code != 0)
                        throw new IOException(trimTo(
                            gr.stderr.isEmpty()
                                ? gr.stdout : gr.stderr, 300));
                    sendJson(out, "{\"ok\":true}");
                    return;
                }
                if (path.equals("/api/git/stage")
                        && method.equals("POST")) {
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    String rel = Json.str(gd, "path", "");
                    if (!rel.equals(".")) safe(rel);
                    ProcResult gr = gitRun(gitArgs("add",
                        "--", rel));
                    if (gr.code != 0)
                        throw new IOException(trimTo(gr.stderr,
                            300));
                    sendJson(out, "{\"ok\":true}");
                    return;
                }
                if (path.equals("/api/git/checkout")
                        && method.equals("POST")) {
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    String rel = Json.str(gd, "path", "");
                    safe(rel);
                    ProcResult gr = gitRun(gitArgs("checkout",
                        "HEAD", "--", rel));
                    if (gr.code != 0)
                        throw new IOException(trimTo(gr.stderr,
                            300));
                    sendJson(out, "{\"ok\":true}");
                    return;
                }
                if (path.equals("/api/git/commit")
                        && method.equals("POST")) {
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    String gmsg = Json.str(gd, "message", "")
                        .trim();
                    if (gmsg.isEmpty())
                        throw new IOException(
                            "commit message is empty");
                    Map<String, String> extra = null;
                    ProcResult probe = gitRun(gitArgs("config",
                        "user.name"));
                    if (probe.code != 0
                            || probe.stdout.trim().isEmpty()) {
                        extra = new HashMap<>();
                        extra.put("GIT_AUTHOR_NAME", "GhostIDE");
                        extra.put("GIT_AUTHOR_EMAIL",
                            "ghostide@localhost");
                        extra.put("GIT_COMMITTER_NAME",
                            "GhostIDE");
                        extra.put("GIT_COMMITTER_EMAIL",
                            "ghostide@localhost");
                    }
                    ProcResult gr = gitRun(gitArgs("commit",
                        "-m", gmsg), extra);
                    if (gr.code != 0)
                        throw new IOException(trimTo(
                            (gr.stderr == null
                                || gr.stderr.trim().isEmpty())
                                ? gr.stdout : gr.stderr, 2000));
                    sendJson(out, "{\"ok\":true,\"output\":"
                        + Json.quote(gr.stdout.trim()) + "}");
                    return;
                }
                if (path.equals("/api/git/remote-set")
                        && method.equals("POST")) {
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    String rname = Json.str(gd, "name", "origin")
                        .trim();
                    String rurl = Json.str(gd, "url", "").trim();
                    if (rname.isEmpty() || rname.startsWith("-"))
                        throw new IOException("bad remote name");
                    if (rurl.isEmpty() || rurl.startsWith("-"))
                        throw new IOException("bad remote url");
                    ProcResult list = gitRun(gitArgs("remote"));
                    if (list.code != 0)
                        throw new IOException(trimTo(list.stderr,
                            300));
                    boolean exists = false;
                    for (String ln : list.stdout.split("\n"))
                        if (ln.trim().equals(rname)) exists = true;
                    ProcResult gr = exists
                        ? gitRun(gitArgs("remote", "set-url",
                            rname, rurl))
                        : gitRun(gitArgs("remote", "add",
                            rname, rurl));
                    if (gr.code != 0)
                        throw new IOException(trimTo(gr.stderr,
                            300));
                    sendJson(out, "{\"ok\":true}");
                    return;
                }
                if (path.equals("/api/git/clone")
                        && method.equals("POST")) {
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    String curl = Json.str(gd, "url", "").trim();
                    if (curl.isEmpty() || curl.startsWith("-"))
                        throw new IOException("bad clone url");
                    String ctarget = Json.str(gd, "dir", "").trim();
                    if (ctarget.isEmpty())
                        ctarget = GitSupport.repoNameFromUrl(curl);
                    if (ctarget.isEmpty())
                        throw new IOException(
                            "cannot name the ctarget folder");
                    safe(ctarget);
                    File dest = new File(workspace, ctarget);
                    if (dest.exists() && dest.isDirectory()
                            && dest.list() != null
                            && dest.list().length > 0)
                        throw new IOException(
                            "ctarget folder exists and is not "
                            + "empty: " + ctarget);
                    /* M4: the token comes from the
                       Keystore store, keyed by the clone
                       URL's host; a token in the request
                       body is ignored on purpose. Clone
                       depth rides the same body fields the
                       desktop server reads (full / depth),
                       defaulting to shallow. */
                    boolean destExisted = dest.exists();
                    ProcResult gr = gitNetRun(
                        GitSupport.cloneArgs(curl, ctarget,
                            truthy(gd.get("full")),
                            Json.num(gd, "depth", 0)),
                        storedTokenForUrl(curl), 300);
                    if (gr.code != 0) {
                        /* A failed clone can leave a partial
                           target that blocks every retry with
                           "exists and is not empty". Remove
                           only a folder git created during
                           this call - never a pre-existing
                           user folder. */
                        if (!destExisted && dest.exists()) {
                            try { deleteRecursive(dest); }
                            catch (Exception ignored) { }
                        }
                        throw new IOException(trimTo(
                            (gr.stderr == null
                                || gr.stderr.trim().isEmpty())
                                ? gr.stdout : gr.stderr, 2000));
                    }
                    sendJson(out, "{\"ok\":true,\"dir\":"
                        + Json.quote(ctarget) + ",\"output\":"
                        + Json.quote(trimTo(gr.stdout, 300))
                        + "}");
                    return;
                }
                if (path.equals("/api/git/fetch")
                        && method.equals("POST")) {
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    List<String> fargs = gitArgs("fetch");
                    String remote = Json.str(gd, "remote", "")
                        .trim();
                    if (!remote.isEmpty()) {
                        if (remote.startsWith("-"))
                            throw new IOException(
                                "bad remote name");
                        fargs.add(remote);
                    }
                    ProcResult gr = gitNetRun(fargs,
                        storedTokenForRemote(
                            remote.isEmpty()
                                ? "origin" : remote), 180);
                    if (gr.code != 0)
                        throw new IOException(trimTo(
                            (gr.stderr == null
                                || gr.stderr.trim().isEmpty())
                                ? gr.stdout : gr.stderr, 2000));
                    sendJson(out, "{\"ok\":true,\"output\":"
                        + Json.quote(trimTo(gr.stdout + "\n"
                            + gr.stderr, 300)) + "}");
                    return;
                }
                if (path.equals("/api/git/pull")
                        && method.equals("POST")) {
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    ProcResult gr = gitNetRun(gitArgs("pull"),
                        storedTokenForRemote("origin"), 180);
                    if (gr.code != 0)
                        throw new IOException(trimTo(
                            (gr.stderr == null
                                || gr.stderr.trim().isEmpty())
                                ? gr.stdout : gr.stderr, 2000));
                    sendJson(out, "{\"ok\":true,\"output\":"
                        + Json.quote(trimTo(gr.stdout + "\n"
                            + gr.stderr, 300)) + "}");
                    return;
                }
                if (path.equals("/api/git/push")
                        && method.equals("POST")) {
                    Map<String, Object> gd = Json.obj(Json.parse(
                        new String(body, StandardCharsets.UTF_8)));
                    ProcResult probe = gitRun(gitArgs(
                        "rev-parse", "--abbrev-ref",
                        "--symbolic-full-name", "@{u}"));
                    List<String> pargs = probe.code == 0
                        ? gitArgs("push")
                        : gitArgs("push", "-u", "origin", "HEAD");
                    ProcResult gr = gitNetRun(pargs,
                        storedTokenForRemote("origin"), 180);
                    if (gr.code != 0)
                        throw new IOException(trimTo(
                            (gr.stderr == null
                                || gr.stderr.trim().isEmpty())
                                ? gr.stdout : gr.stderr, 2000));
                    sendJson(out, "{\"ok\":true,\"output\":"
                        + Json.quote(trimTo(gr.stdout + "\n"
                            + gr.stderr, 300)) + "}");
                    return;
                }
                if (path.equals("/api/git/conflict/resolve")
                        && method.equals("POST")) {
                    /* M4: D9 parity - write the resolved
                       content and stage it, returning how
                       many conflicted files remain, in the
                       desktop server's shape. Nothing here
                       commits or continues the operation:
                       that stays the user's step. */
                    Map<String, Object> gd = Json.obj(
                        Json.parse(new String(body,
                            StandardCharsets.UTF_8)));
                    String rel = Json.str(gd, "path", "");
                    String content = Json.str(gd, "content",
                        "");
                    File wf = safe(rel);
                    if (wf.getParentFile() != null)
                        wf.getParentFile().mkdirs();
                    writeFile(wf, content);
                    ProcResult gr = gitRun(gitArgs("add",
                        "--", rel));
                    if (gr.code != 0)
                        throw new IOException(trimTo(
                            gr.stderr, 300));
                    String mergeState = gitMergeState();
                    sendJson(out, "{\"ok\":true,\"remaining\":"
                        + gitConflictPaths().size()
                        + ",\"mergeState\":"
                        + (mergeState == null ? "null"
                            : Json.quote(mergeState)) + "}");
                    return;
                }
                sendJson(out, 400, "{\"error\":\"unknown git "
                    + "endpoint\"}");
                return;
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
                return;
            }
        }
        if (path.equals("/api/run")
                || path.equals("/api/context")) {
            String what = path.equals("/api/run")
                ? "Running this file type isn't available in the "
                  + "phone build (Python and JavaScript files "
                  + "run on-device)."
                : path.equals("/api/context")
                ? "Project slices run on the desktop build (GhostSlice). "
                  + "Use current-file context on the phone."
                : "git isn't available in the phone build";
            sendJson(out, 400, "{\"error\":" + Json.quote(what) + "}");
            return;
        }
        if (path.equals("/api/format")) {
            sendJson(out, "{\"formatted\":false,\"reason\":\"formatters "
                + "aren't available in the phone build\"}");
            return;
        }
        if (path.equals("/api/pair/peers")) {
            sendJson(out, PairHub.peersJson());
            return;
        }
        if (path.equals("/api/pair/devices")) {
            // Cycle 3 I2: paired guests, metadata only.
            StringBuilder db = new StringBuilder(
                "{\"devices\":[");
            int di = 0;
            for (String[] meta : PairHub.deviceMeta()) {
                if (di++ > 0) db.append(',');
                db.append("{\"role\":")
                    .append(Json.quote(meta[0]))
                    .append(",\"issued\":").append(meta[1])
                    .append(",\"expires\":").append(meta[2])
                    .append("}");
            }
            db.append("]}");
            sendJson(out, db.toString());
            return;
        }
        if (path.equals("/api/todos")) {
            // Tools pack: TODO/FIXME/XXX/HACK scan (native).
            String[] kinds = {"TODO", "FIXME", "XXX", "HACK"};
            List<File> files = new ArrayList<>();
            collectTextFiles(workspace, files);
            StringBuilder b = new StringBuilder("{\"todos\":[");
            int count = 0;
            for (File f : files) {
                if (count >= 300) break;
                String text;
                try { text = readFile(f); } catch (Exception e) {
                    continue;
                }
                String rel = workspace.toURI().relativize(
                    f.toURI()).getPath();
                String[] lines = text.split("\n", -1);
                for (int i = 0; i < lines.length && count < 300; i++) {
                    String kind = null;
                    for (String k : kinds) {
                        if (lines[i].contains(k)) { kind = k; break; }
                    }
                    if (kind != null) {
                        if (count > 0) b.append(',');
                        String t = lines[i].trim();
                        if (t.length() > 200) t = t.substring(0, 200);
                        b.append("{\"path\":").append(Json.quote(rel))
                         .append(",\"line\":").append(i + 1)
                         .append(",\"kind\":\"").append(kind).append("\"")
                         .append(",\"text\":").append(Json.quote(t))
                         .append("}");
                        count++;
                    }
                }
            }
            b.append("]}");
            sendJson(out, b.toString());
            return;
        }
        if (path.equals("/api/stats")) {
            // Tools pack: project stats (native).
            List<File> all = new ArrayList<>();
            collectAllFiles(workspace, all);
            long totalBytes = 0;
            long totalLines = 0;
            java.util.TreeMap<String, long[]> byExt =
                new java.util.TreeMap<>();
            for (File f : all) {
                totalBytes += f.length();
                String name = f.getName();
                int dot = name.lastIndexOf('.');
                String ext = dot > 0
                    ? name.substring(dot).toLowerCase(
                        java.util.Locale.US) : "(none)";
                long[] slot = byExt.get(ext);
                if (slot == null) {
                    slot = new long[] {0, 0};
                    byExt.put(ext, slot);
                }
                slot[0]++;
                if (f.length() <= 2 * 1024 * 1024) {
                    try {
                        byte[] data = readBytes(f);
                        long n = 0;
                        for (byte x : data) if (x == '\n') n++;
                        slot[1] += n;
                        totalLines += n;
                    } catch (Exception ignored) {}
                }
            }
            StringBuilder b = new StringBuilder();
            b.append("{\"files\":").append(all.size())
             .append(",\"bytes\":").append(totalBytes)
             .append(",\"lines\":").append(totalLines)
             .append(",\"byExt\":{");
            boolean first = true;
            for (java.util.Map.Entry<String, long[]> e
                    : byExt.entrySet()) {
                if (!first) b.append(',');
                first = false;
                b.append(Json.quote(e.getKey()))
                 .append(":{\"files\":").append(e.getValue()[0])
                 .append(",\"lines\":").append(e.getValue()[1])
                 .append("}");
            }
            b.append("}}");
            sendJson(out, b.toString());
            return;
        }
        if (path.equals("/api/raw")) {
            try {
                File f = safe(queryParam(query, "path"));
                if (!f.isFile()) throw new IOException("not found");
                byte[] data = readBytes(f);
                String name = f.getName().toLowerCase(
                    java.util.Locale.US);
                String ctype = "application/octet-stream";
                if (name.endsWith(".png")) ctype = "image/png";
                else if (name.endsWith(".jpg") || name.endsWith(".jpeg"))
                    ctype = "image/jpeg";
                else if (name.endsWith(".gif")) ctype = "image/gif";
                else if (name.endsWith(".svg")) ctype = "image/svg+xml";
                else if (name.endsWith(".webp")) ctype = "image/webp";
                else if (name.endsWith(".bmp")) ctype = "image/bmp";
                writeHead(out, 200, ctype, data.length);
                synchronized (out) { out.write(data); out.flush(); }
            } catch (Exception e) {
                sendJson(out, 400,
                    "{\"error\":" + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/export-zip")) {
            sendJson(out, 400, "{\"error\":\"On the phone, use the app "
                + "menu: Export file for one file, or Share file to "
                + "send one to another app.\"}");
            return;
        }
        if (path.equals("/api/terminal")) {
            sendJson(out, 400, "{\"error\":\"The terminal runs on the "
                + "desktop build - the phone has no shell for the IDE.\"}");
            return;
        }
        if (path.equals("/api/repl/reset")) {
            killRepl();
            sendJson(out, "{\"ok\":true}");
            return;
        }
        if (path.equals("/api/repl") && method.equals("POST")) {
            try {
                Map<String, Object> replD = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                String rout = replExchange(
                    Json.str(replD, "input", ""));
                if (rout == null) {
                    sendJson(out, 400, "{\"error\":\"The Python "
                        + "REPL could not start on this device.\"}");
                } else {
                    sendJson(out, "{\"output\":"
                        + Json.quote(rout) + "}");
                }
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(msg(e)) + "}");
            }
            return;
        }
        if (path.equals("/api/check")) {
            String rel = queryParam(query, "path");
            if (rel != null && rel.endsWith(".py")) {
                try {
                    File f = safe(rel);
                    if (f.isFile()) {
                        Object[] chk = pySyntaxCheck(f);
                        if (chk != null) {
                            boolean ok = (Boolean) chk[0];
                            String output = ok
                                ? "Python syntax OK (on-device)"
                                : (String) chk[2] + " (line "
                                  + chk[1] + ")";
                            sendJson(out, "{\"ok\":" + ok
                                + ",\"output\":"
                                + Json.quote(output) + "}");
                            return;
                        }
                    }
                } catch (Exception ignored) {}
            }
            if (rel != null && rel.endsWith(".json")) {
                // Roadmap G21: JSON gets a real checker on the
                // phone too (org.json is part of Android).
                try {
                    File jf = safe(rel);
                    if (jf.isFile()) {
                        String text = readFile(jf).trim();
                        try {
                            if (text.startsWith("[")) {
                                new org.json.JSONArray(text);
                            } else {
                                new org.json.JSONObject(text);
                            }
                            sendJson(out, "{\"ok\":true,\"output\":"
                                + Json.quote("JSON OK (on-device): "
                                + rel) + "}");
                            return;
                        } catch (Exception je) {
                            sendJson(out, "{\"ok\":false,\"output\":"
                                + Json.quote("JSON error: "
                                + je.getMessage()) + "}");
                            return;
                        }
                    }
                } catch (Exception ignored) {}
            }
            sendJson(out, "{\"ok\":null,\"output\":\"No syntax "
                + "checker for this file type on the phone.\"}");
            return;
        }
        if (path.equals("/api/model/switch")) {
            // v3.39.0: the chat header's model switcher.
            // GET lists the native store's variants
            // (the Models selection is the source of
            // truth); POST {id} swaps the loaded model
            // IN PLACE - no WebView reload, so the
            // conversation the page holds is untouched.
            // Before v3.39.0 this route only refused,
            // pointing at the app menu's Models screen
            // (which still works and still reloads).
            if (method.equals("GET")) {
                sendJson(out, chatModelsJson());
            } else if (method.equals("POST")) {
                Map<String, Object> d = Json.obj(Json.parse(
                    new String(body, StandardCharsets.UTF_8)));
                sendJson(out, switchChatModelJson(
                    Json.str(d, "id", "")));
            } else {
                sendJson(out, 400,
                    "{\"error\":\"method not allowed\"}");
            }
            return;
        }
        if (path.equals("/api/chat")) {
            handleChat(out, body);
            return;
        }
        if (path.equals("/api/infill")) {
            handleInfill(out, body);
            return;
        }
        if (path.equals("/preview")
                || path.startsWith("/preview/")) {
            // v3.59: the preview has its OWN gate (see
            // PreviewSupport); the pair gate passes
            // non-/api/ paths by design, so pvServe
            // enforces the preview posture itself.
            pvServe(s, out, target, cookieHdr);
            return;
        }
        if (path.startsWith("/api/")) {
            // A15/A18: unknown API routes answer the JSON
            // error contract, not the asset 404.
            sendJson(out, 404, "{\"error\":\"no such route\"}");
            return;
        }
        // static web assets
        String asset = path.equals("/") ? "www/index.html"
            : "www" + (path.startsWith("/") ? path : "/" + path);
        if (asset.contains("..")) { sendText(out, 400, "bad path"); return; }
        serveAsset(out, asset);
    }

    // ---------------- AI endpoints ----------------

    /* v3.39.0: mid-chat model switching. One model is
       loaded at a time (LlamaBrain holds a single
       handle; its load() frees the previous model
       first and is synchronized with generate(), so a
       swap can never interleave with a generation -
       it waits for the in-flight one, and the web
       layer refuses to even ask while a chat reply
       streams or an agent run is active). The swap
       lock serializes concurrent switch requests. */
    private final Object modelSwitchLock = new Object();

    private static String phoneModelDisplay(String id) {
        return "qwen2.5-coder-" + id + " (on-device)";
    }

    private String chatModelsJson() {
        Models.Variant active = Models.selected(ctx);
        StringBuilder b = new StringBuilder();
        b.append("{\"ok\":true,\"platform\":\"phone\"")
         .append(",\"ctxTokens\":").append(MainActivity.N_CTX)
         /* v3.48.0: vision capability, stated plainly.
            The on-device llama.cpp build has no
            multimodal (mtmd) library, so the engine
            cannot see images in this build; every
            chat model here is text-only. The vision
            model descriptor rides along so the page
            can name it and the reason precisely. */
         .append(",\"visionEngine\":false")
         .append(",\"activeId\":").append(Json.quote(active.id))
         .append(",\"activeName\":").append(Json.quote(modelName))
         .append(",\"models\":[");
        for (int i = 0; i < Models.ALL.length; i++) {
            Models.Variant v = Models.ALL[i];
            if (i > 0) b.append(',');
            b.append("{\"id\":").append(Json.quote(v.id))
             .append(",\"label\":").append(Json.quote(v.label))
             .append(",\"bytes\":").append(v.bytes)
             .append(",\"installed\":")
             .append(Models.ready(ctx, v))
             .append(",\"active\":")
             .append(v.id.equals(active.id))
             .append(",\"vision\":false")
             .append(",\"ctxTokens\":")
             .append(MainActivity.N_CTX)
             .append('}');
        }
        b.append("],\"visionModel\":{")
         .append("\"id\":").append(Json.quote(Models.VISION.id))
         .append(",\"label\":")
         .append(Json.quote(Models.VISION.label))
         .append(",\"vision\":true")
         .append(",\"engineReady\":false")
         .append(",\"installed\":false")
         .append(",\"estBytes\":")
         .append(Models.VISION.estBytes
                 + Models.VISION.estMmprojBytes)
         .append(",\"note\":").append(Json.quote(
             "Vision is not available in this build of "
             + "the on-device engine: the bundled "
             + "llama.cpp has no multimodal (mtmd) "
             + "library, so the phone cannot see "
             + "images yet. The desktop build's model "
             + "store carries this model as a working "
             + "download."))
         .append("}}");
        return b.toString();
    }

    private String switchChatModelJson(String id) {
        synchronized (modelSwitchLock) {
            Models.Variant target = null;
            for (Models.Variant v : Models.ALL)
                if (v.id.equals(id)) target = v;
            if (target == null)
                return "{\"error\":" + Json.quote(
                    "unknown model: " + id)
                    + ",\"restored\":true}";
            if (!Models.ready(ctx, target))
                return "{\"error\":\"that model is not "
                    + "downloaded yet\",\"restored\":true}";
            Models.Variant prev = Models.selected(ctx);
            if (target.id.equals(prev.id)) {
                return "{\"ok\":true,\"already\":true"
                    + ",\"activeId\":"
                    + Json.quote(prev.id)
                    + ",\"modelName\":"
                    + Json.quote(modelName) + "}";
            }
            /* The load marker is MainActivity's crash
               guard: if the app dies mid-load, the
               next start falls back to the safe model
               instead of retrying a load that killed
               it. Set for the swap, cleared when the
               swap settles either way. */
            android.content.SharedPreferences prefs =
                ctx.getSharedPreferences("ghostide",
                    Context.MODE_PRIVATE);
            prefs.edit().putString("loadMarker",
                target.id).apply();
            Models.select(ctx, target.id);
            boolean ok = brain.load(
                Models.file(ctx, target).getAbsolutePath(),
                MainActivity.N_CTX);
            if (ok) {
                prefs.edit().remove("loadMarker").apply();
                modelName = phoneModelDisplay(target.id);
                return "{\"ok\":true,\"activeId\":"
                    + Json.quote(target.id)
                    + ",\"modelName\":"
                    + Json.quote(modelName) + "}";
            }
            String err = brain.loadError();
            /* Roll back: restore the selection and
               reload the previous model. The answer
               says plainly whether that worked. */
            Models.select(ctx, prev.id);
            boolean restored = false;
            if (Models.ready(ctx, prev)) {
                restored = brain.load(
                    Models.file(ctx, prev)
                        .getAbsolutePath(),
                    MainActivity.N_CTX);
                if (restored)
                    modelName = phoneModelDisplay(prev.id);
            }
            prefs.edit().remove("loadMarker").apply();
            return "{\"error\":" + Json.quote(
                "the new model did not load" +
                (err == null || err.isEmpty()
                    ? "" : ": " + err) +
                (restored
                    ? "; switched back to " + prev.label
                    : "; the previous model could not "
                      + "be reloaded either - reopen "
                      + "the app to recover"))
                + ",\"restored\":" + restored
                + ",\"activeId\":"
                + Json.quote(prev.id) + "}";
        }
    }

    /* v3.48.0: the honest vision refusal for the
       phone. The bundled llama.cpp build has no
       multimodal (mtmd) library and the JNI bridge
       has no image entry point, so an image part in
       a chat request can never be seen here. The web
       layer checks the capability listing first and
       does not send images to this server; this is
       the backstop for any client that does - it
       answers in the stream, in the open, instead of
       silently dropping the image and replying to
       the text alone. */
    static final String VISION_REFUSAL =
        "vision is not available in this build of the "
        + "on-device engine (the bundled llama.cpp has "
        + "no multimodal library), so the attached "
        + "image was NOT sent to the model. The "
        + "desktop build can see images with a vision "
        + "model; on the phone, describe the image in "
        + "words for now.";

    private static boolean chatHasImagePart(
            Map<String, Object> d) {
        for (Object o : Json.arr(d.get("messages"))) {
            Object c = Json.obj(o).get("content");
            if (c instanceof java.util.List) {
                for (Object p : (java.util.List<?>) c) {
                    if (p instanceof Map && "image_url"
                            .equals(String.valueOf(
                                ((Map<?, ?>) p)
                                    .get("type"))))
                        return true;
                }
            }
        }
        return false;
    }

    private void handleChat(final OutputStream out, byte[] body)
            throws IOException {
        Map<String, Object> d = Json.obj(Json.parse(
            new String(body, StandardCharsets.UTF_8)));
        if (chatHasImagePart(d)) {
            writeHead(out, 200, "text/event-stream");
            writeSse(out, "[model error: " + VISION_REFUSAL + "]");
            byte[] doneBytes = "data: [DONE]\n\n"
                .getBytes(StandardCharsets.UTF_8);
            synchronized (out) {
                out.write(doneBytes); out.flush();
            }
            return;
        }
        StringBuilder prompt = new StringBuilder();
        for (Object o : Json.arr(d.get("messages"))) {
            Map<String, Object> m = Json.obj(o);
            String role = Json.str(m, "role", "user");
            String content = Json.str(m, "content", "");
            if (content.isEmpty()
                    && m.get("content")
                        instanceof java.util.List) {
                /* v3.48.0: a text-only parts array
                   (no image parts - those were refused
                   above) flattens to its text parts
                   instead of vanishing. */
                StringBuilder flat = new StringBuilder();
                for (Object p : (java.util.List<?>)
                        m.get("content")) {
                    if (p instanceof Map && "text".equals(
                            String.valueOf(((Map<?, ?>) p)
                                .get("type"))))
                        flat.append(String.valueOf(
                            ((Map<?, ?>) p).get("text")));
                }
                content = flat.toString();
            }
            prompt.append("<|im_start|>").append(role).append('\n')
                  .append(content).append("<|im_end|>\n");
        }
        prompt.append("<|im_start|>assistant\n");
        int maxTokens = Math.min(Json.num(d, "max_tokens", 1024), 2048);
        float temp = (float) Json.numd(d, "temperature", 0.3);

        // SSE stream header (close-delimited, no content-length)
        writeHead(out, 200, "text/event-stream");
        final StreamCutter cutter = new StreamCutter();
        final boolean[] failed = { false };
        String err = brain.generate(prompt.toString(), maxTokens, temp, null,
            new LlamaBrain.PieceSink() {
                @Override public void onPiece(String piece) {
                    try {
                        String emit = cutter.feed(piece);
                        if (emit == null) { brain.requestStop(); return; }
                        if (!emit.isEmpty()) writeSse(out, emit);
                    } catch (IOException e) {
                        failed[0] = true;
                        brain.requestStop();
                    }
                }
            });
        try {
            String tail = cutter.finish();
            if (tail != null && !tail.isEmpty()) writeSse(out, tail);
            if (err != null) writeSse(out, "\n[model error: " + err + "]");
            byte[] done = "data: [DONE]\n\n".getBytes(StandardCharsets.UTF_8);
            synchronized (out) { out.write(done); out.flush(); }
        } catch (IOException ignored) {}
    }

    private void handleInfill(OutputStream out, byte[] body)
            throws IOException {
        Map<String, Object> d = Json.obj(Json.parse(
            new String(body, StandardCharsets.UTF_8)));
        String prefix = Json.str(d, "prefix", "");
        String suffix = Json.str(d, "suffix", "");
        int maxTokens = Math.min(Json.num(d, "max_tokens", 64), 256);
        String prompt = "<|fim_prefix|>" + prefix + "<|fim_suffix|>"
            + suffix + "<|fim_middle|>";
        StringBuilder full = new StringBuilder();
        String err = brain.generate(prompt, maxTokens, 0.1f, full, null);
        String text = full.toString();
        for (String mk : CUT_MARKERS) {
            int idx = text.indexOf(mk);
            if (idx >= 0) text = text.substring(0, idx);
        }
        if (err != null && text.isEmpty()) {
            sendJson(out, "{\"content\":\"\",\"error\":"
                + Json.quote(err) + "}");
        } else {
            sendJson(out, "{\"content\":" + Json.quote(text) + "}");
        }
    }

    /** Cuts a token stream at special markers, holding partial ones. */
    private static final class StreamCutter {
        private final StringBuilder buf = new StringBuilder();
        private boolean cut = false;

        /** Returns text safe to emit, "" for hold, null when cut off. */
        String feed(String piece) {
            if (cut) return null;
            buf.append(piece);
            String s = buf.toString();
            for (String mk : CUT_MARKERS) {
                int idx = s.indexOf(mk);
                if (idx >= 0) {
                    cut = true;
                    buf.setLength(0);
                    return s.substring(0, idx);
                }
            }
            int hold = 0;
            for (String mk : CUT_MARKERS) {
                for (int len = Math.min(mk.length() - 1, s.length());
                     len > 0; len--) {
                    if (s.endsWith(mk.substring(0, len))) {
                        hold = Math.max(hold, len);
                        break;
                    }
                }
            }
            String emit = s.substring(0, s.length() - hold);
            buf.setLength(0);
            if (hold > 0) buf.append(s.substring(s.length() - hold));
            return emit;
        }

        String finish() {
            if (cut) return "";
            String s = buf.toString();
            buf.setLength(0);
            for (String mk : CUT_MARKERS) {
                int idx = s.indexOf(mk);
                if (idx >= 0) return s.substring(0, idx);
            }
            return s;
        }
    }

    // ---------------- files ----------------




    /* S1: the task record file for one id. Callers have
       already run TaskStore.isTaskId over the id, so the
       name is a plain file name with no traversal in it -
       the same posture as the desktop's _task_path. */
    private File taskFile(String id) {
        return new File(new File(new File(workspace,
            ".ghostide"), "tasks"), id + ".json");
    }

    /* S1: the list summaries JSON for GET /api/tasks -
       valid records only (a file that fails validation is
       skipped, exactly as the desktop skips it), newest
       update first, at most 100. */
    private String taskListJson() {
        java.util.List<Map<String, Object>> sums =
            new java.util.ArrayList<>();
        File dir = new File(new File(workspace, ".ghostide"),
            "tasks");
        File[] files = dir.listFiles(
            new java.io.FilenameFilter() {
                public boolean accept(File d, String name) {
                    return name.endsWith(".json");
                }
            });
        if (files != null) {
            java.util.Arrays.sort(files,
                new java.util.Comparator<File>() {
                    public int compare(File a, File b) {
                        return a.getName().compareTo(
                            b.getName());
                    }
                });
            for (File f : files) {
                try {
                    Object parsed = Json.parse(readFile(f));
                    if (TaskStore.validate(parsed, 0) != null)
                        continue;
                    sums.add(TaskStore.summary(
                        Json.obj(parsed)));
                } catch (Exception ignored) {}
            }
        }
        java.util.Collections.sort(sums,
            new java.util.Comparator<Map<String, Object>>() {
                public int compare(Map<String, Object> a,
                                   Map<String, Object> b) {
                    return String.valueOf(b.get("updatedAt"))
                        .compareTo(String.valueOf(
                            a.get("updatedAt")));
                }
            });
        if (sums.size() > 100)
            sums = sums.subList(0, 100);
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < sums.size(); i++) {
            if (i > 0) sb.append(",");
            sb.append(TaskStore.toJson(sums.get(i)));
        }
        return sb.append("]").toString();
    }

    // ---- v3.55: scheduled encrypted backups ----
    // Mirror of the desktop server's SCHED section:
    // per-workspace schedules in
    // filesDir/backup-schedules.json (BackupSchedule-
    // Store), the passphrase in the Keystore token
    // store (GitTokenKeystore.forBackup), runs through
    // BackupService's own create path
    // (BackupScheduleRunner), firing from an Android
    // alarm (BackupAlarm). The routes are absent from
    // sshAllowed, so they refuse while an SSH remote
    // workspace is active.

    private static String schedIso(long sec) {
        if (sec <= 0) return null;
        return new java.text.SimpleDateFormat(
            "yyyy-MM-dd'T'HH:mm:ss",
            java.util.Locale.US).format(
                new java.util.Date(sec * 1000L));
    }

    private static String schedNumOrNull(long sec) {
        return sec <= 0 ? "null" : Long.toString(sec);
    }

    private static String schedIsoOrNull(long sec) {
        String iso = schedIso(sec);
        return iso == null ? "null" : Json.quote(iso);
    }

    private String schedHistoryEntryJson(
            Map<String, Object> h) {
        StringBuilder sb = new StringBuilder();
        sb.append("{\"ts\":")
            .append((long) BackupScheduleStore.longOf(
                h, "ts", 0))
            .append(",\"workspace\":").append(Json.quote(
                BackupScheduleStore.strOf(
                    h, "workspace", "")))
            .append(",\"name\":").append(Json.quote(
                BackupScheduleStore.strOf(
                    h, "name", "")))
            .append(",\"ok\":").append(
                BackupScheduleStore.boolOf(
                    h, "ok", false))
            .append(",\"reason\":").append(Json.quote(
                BackupScheduleStore.strOf(
                    h, "reason", "")))
            .append(",\"file\":");
        String f = BackupScheduleStore.strOf(
            h, "file", null);
        sb.append(f == null ? "null" : Json.quote(f));
        sb.append(",\"source\":").append(Json.quote(
            BackupScheduleStore.strOf(
                h, "source", "")))
            .append("}");
        return sb.toString();
    }

    private String schedStateJson() {
        String wsStr = workspace.getAbsolutePath();
        Map<String, Object> store =
            BackupScheduleStore.load(
                BackupScheduleStore.fileIn(
                    ctx.getFilesDir()));
        Map<String, Object> entry =
            BackupScheduleStore.entry(store, wsStr);
        Map<String, Object> cfg =
            BackupScheduleStore.cfgOf(entry);
        int freq = BackupSchedule.freqOf(
            BackupScheduleStore.strOf(cfg, "freq",
                "off"));
        long now = System.currentTimeMillis() / 1000L;
        long next = BackupSchedule.nextSlot(freq,
            (int) BackupScheduleStore.longOf(
                cfg, "weekday", 0),
            (int) BackupScheduleStore.longOf(
                cfg, "hour", 2),
            (int) BackupScheduleStore.longOf(
                cfg, "minute", 0), now);
        boolean hasPw = false;
        try {
            hasPw = GitTokenKeystore.forBackup(ctx).has(
                BackupSchedule.wskey(wsStr));
        } catch (Exception ignored) { }
        long lastRun = BackupScheduleStore.longOf(
            entry, "lastRunTs", 0);
        long missed = BackupScheduleStore.longOf(
            entry, "missedSlot", 0);
        long lastRestore = BackupScheduleStore.longOf(
            entry, "lastRestoreTs", 0);
        StringBuilder sb = new StringBuilder();
        sb.append("{\"ok\":true,\"platform\":\"phone\"")
            .append(",\"workspace\":")
            .append(Json.quote(wsStr))
            .append(",\"pausedAll\":")
            .append(BackupScheduleStore.boolOf(
                store, "pausedAll", false))
            .append(",\"cfg\":{\"freq\":")
            .append(Json.quote(BackupSchedule.freqName(
                freq)))
            .append(",\"weekday\":")
            .append(BackupScheduleStore.longOf(
                cfg, "weekday", 0))
            .append(",\"hour\":")
            .append(BackupScheduleStore.longOf(
                cfg, "hour", 2))
            .append(",\"minute\":")
            .append(BackupScheduleStore.longOf(
                cfg, "minute", 0))
            .append(",\"keep\":")
            .append(BackupScheduleStore.longOf(
                cfg, "keep",
                BackupSchedule.KEEP_DEFAULT))
            .append(",\"onChargeOnly\":")
            .append(BackupScheduleStore.boolOf(
                cfg, "onChargeOnly", false))
            .append("}")
            .append(",\"hasPassphrase\":").append(hasPw)
            .append(",\"nextRun\":")
            .append(schedNumOrNull(next))
            .append(",\"nextRunIso\":")
            .append(schedIsoOrNull(next))
            .append(",\"lastRunTs\":")
            .append(schedNumOrNull(lastRun))
            .append(",\"lastRunIso\":")
            .append(schedIsoOrNull(lastRun))
            .append(",\"lastOk\":");
        Object lastOk = entry.get("lastOk");
        sb.append(lastOk instanceof Boolean
            ? lastOk.toString() : "null");
        sb.append(",\"lastReason\":").append(Json.quote(
            BackupScheduleStore.strOf(
                entry, "lastReason", "")))
            .append(",\"missedSlot\":")
            .append(schedNumOrNull(missed))
            .append(",\"missedIso\":")
            .append(schedIsoOrNull(missed))
            .append(",\"lastRestoreTs\":")
            .append(schedNumOrNull(lastRestore))
            .append(",\"lastRestoreIso\":")
            .append(schedIsoOrNull(lastRestore))
            .append(",\"history\":[");
        List<Object> hist =
            BackupScheduleStore.history(store);
        int shown = 0;
        for (int i = hist.size() - 1; i >= 0
                && shown < 10; i--) {
            Object o = hist.get(i);
            if (!(o instanceof Map)) continue;
            @SuppressWarnings("unchecked")
            Map<String, Object> h =
                (Map<String, Object>) o;
            if (!wsStr.equals(BackupScheduleStore.strOf(
                    h, "workspace", "")))
                continue;
            if (shown > 0) sb.append(",");
            sb.append(schedHistoryEntryJson(h));
            shown++;
        }
        sb.append("]}");
        return sb.toString();
    }

    // ---- v3.52: agent tree checkpoints ----
    // Mirror of the desktop server's TREE_CKPT
    // section: whole-workspace snapshots taken before
    // agent/plan runs, stored OUTSIDE the workspace
    // (filesDir/checkpoints/<ws-key>/) so the store
    // never appears in the file tree or the sync file
    // set. Restore is all-or-nothing: stored bytes are
    // hash-verified, a "pre-restore" safety checkpoint
    // of the current tree is taken, and a failure
    // mid-apply rolls back from it. Retention: newest
    // 10 plus everything from the last 48 hours,
    // whichever keeps more. A tree over the cap is
    // skipped, never half-taken. The routes are absent
    // from sshAllowed, so they refuse while an SSH
    // remote workspace is active.
    private static final long TREE_CKPT_CAP_BYTES =
        200L * 1024 * 1024;
    private static final int TREE_CKPT_KEEP = 10;
    private static final long TREE_CKPT_KEEP_MS =
        48L * 3600 * 1000;
    private static final Set<String> TREE_CKPT_SKIP =
        new HashSet<String>(Arrays.asList(".git",
            "node_modules", ".ghostide",
            ".ghostide-history", "__pycache__",
            ".venv", "venv", "dist", "build",
            "ghostide-snapshots"));

    private File treeCkptRoot() {
        String wsPath;
        try {
            wsPath = workspace.getCanonicalPath();
        } catch (Exception e) {
            wsPath = workspace.getAbsolutePath();
        }
        String key = sha256Hex(wsPath.getBytes(
            StandardCharsets.UTF_8)).substring(0, 16);
        return new File(new File(ctx.getFilesDir(),
            "checkpoints"), key);
    }

    private String treeCkptRel(File f) {
        return workspace.toURI().relativize(
            f.toURI()).getPath();
    }

    private void treeCkptCollect(File dir,
                                 List<File> out) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            if (TREE_CKPT_SKIP.contains(k.getName()))
                continue;
            if (java.nio.file.Files.isSymbolicLink(
                    k.toPath()))
                continue;
            if (k.isDirectory())
                treeCkptCollect(k, out);
            else if (k.isFile()) out.add(k);
        }
    }

    private List<File> treeCkptWalk() {
        List<File> out = new ArrayList<>();
        treeCkptCollect(workspace, out);
        Collections.sort(out, new Comparator<File>() {
            @Override public int compare(File a, File b) {
                return treeCkptRel(a).compareTo(
                    treeCkptRel(b));
            }
        });
        return out;
    }

    private static void writeBytes(File f, byte[] raw)
            throws IOException {
        FileOutputStream out = new FileOutputStream(f);
        out.write(raw);
        out.close();
    }

    private static void deleteTree(File f) {
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null)
                for (File k : kids) deleteTree(k);
        }
        f.delete();
    }

    private Map<String, Object> treeCkptManifest(
            File dir) {
        try {
            String text = new String(readBytes(
                new File(dir, "manifest.json")),
                StandardCharsets.UTF_8);
            Object v = Json.parse(text);
            if (v instanceof Map) return Json.obj(v);
        } catch (Exception e) { }
        return null;
    }

    private static String treeCkptSummaryJson(
            Map<String, Object> m) {
        return "{\"id\":"
            + Json.quote(Json.str(m, "id", ""))
            + ",\"runId\":"
            + Json.quote(Json.str(m, "runId", ""))
            + ",\"task\":"
            + Json.quote(Json.str(m, "task", ""))
            + ",\"label\":"
            + Json.quote(Json.str(m, "label", ""))
            + ",\"createdAt\":"
            + Json.quote(Json.str(m, "createdAt", ""))
            + ",\"files\":"
            + Json.num(m, "fileCount", 0)
            + ",\"bytes\":"
            + (long) Json.numd(m, "totalBytes", 0)
            + ",\"workspace\":"
            + Json.quote(Json.str(m, "workspace", ""))
            + "}";
    }

    private List<Map<String, Object>> treeCkptEntries() {
        List<Map<String, Object>> out = new ArrayList<>();
        File root = treeCkptRoot();
        File[] kids = root.listFiles();
        if (kids == null) return out;
        for (File d : kids) {
            if (!d.isDirectory()) continue;
            Map<String, Object> m = treeCkptManifest(d);
            if (m != null && "ghostide-tree-checkpoint"
                    .equals(Json.str(m, "kind", "")))
                out.add(m);
        }
        Collections.sort(out,
            new Comparator<Map<String, Object>>() {
                @Override public int compare(
                        Map<String, Object> a,
                        Map<String, Object> b) {
                    double ta = Json.numd(a, "createdTs", 0);
                    double tb = Json.numd(b, "createdTs", 0);
                    return ta < tb ? 1 : (ta > tb ? -1 : 0);
                }
            });
        return out;
    }

    private void treeCkptPrune() {
        List<Map<String, Object>> entries =
            treeCkptEntries();
        long cutoff = System.currentTimeMillis()
            - TREE_CKPT_KEEP_MS;
        for (int i = 0; i < entries.size(); i++) {
            Map<String, Object> m = entries.get(i);
            long ts = (long) (Json.numd(m, "createdTs", 0)
                * 1000);
            if (i < TREE_CKPT_KEEP || ts >= cutoff)
                continue;
            deleteTree(new File(treeCkptRoot(),
                Json.str(m, "id", "")));
        }
    }

    /* Returns the summary JSON on success, or a
       skip JSON object string (starting with
       "{\"skipped\"") when the tree is over the cap.
       Throws on real IO errors. */
    private String treeCkptCreate(String runId,
            String task, String label) throws IOException {
        List<File> files = treeCkptWalk();
        long total = 0;
        for (File f : files) total += f.length();
        if (total > TREE_CKPT_CAP_BYTES) {
            return "{\"skipped\":\"too-large\""
                + ",\"totalBytes\":" + total
                + ",\"capBytes\":" + TREE_CKPT_CAP_BYTES
                + "}";
        }
        File root = treeCkptRoot();
        root.mkdirs();
        long now = System.currentTimeMillis();
        java.text.SimpleDateFormat stampFmt =
            new java.text.SimpleDateFormat(
                "yyyyMMdd-HHmmss", java.util.Locale.US);
        java.text.SimpleDateFormat isoFmt =
            new java.text.SimpleDateFormat(
                "yyyy-MM-dd'T'HH:mm:ss'Z'",
                java.util.Locale.US);
        isoFmt.setTimeZone(java.util.TimeZone
            .getTimeZone("UTC"));
        byte[] rnd = new byte[3];
        new java.security.SecureRandom().nextBytes(rnd);
        String ckid = "tckpt-" + stampFmt.format(
            new java.util.Date(now)) + "-"
            + String.format("%02x%02x%02x",
                rnd[0], rnd[1], rnd[2]);
        File tmp = new File(root, ".tmp-" + ckid);
        File dest = new File(root, ckid);
        StringBuilder fb = new StringBuilder();
        long copied = 0;
        int count = 0;
        try {
            new File(tmp, "files").mkdirs();
            for (File f : files) {
                byte[] raw = readBytes(f);
                copied += raw.length;
                if (copied > TREE_CKPT_CAP_BYTES) {
                    deleteTree(tmp);
                    return "{\"skipped\":\"too-large\""
                        + ",\"totalBytes\":" + copied
                        + ",\"capBytes\":"
                        + TREE_CKPT_CAP_BYTES + "}";
                }
                String rel = treeCkptRel(f);
                File tgt = new File(
                    new File(tmp, "files"), rel);
                if (tgt.getParentFile() != null)
                    tgt.getParentFile().mkdirs();
                writeBytes(tgt, raw);
                if (count > 0) fb.append(',');
                fb.append("{\"path\":")
                  .append(Json.quote(rel))
                  .append(",\"size\":").append(raw.length)
                  .append(",\"sha256\":")
                  .append(Json.quote(sha256Hex(raw)))
                  .append('}');
                count++;
            }
            if (task.length() > 500)
                task = task.substring(0, 500);
            String manifest = "{"
                + "\"kind\":\"ghostide-tree-checkpoint\""
                + ",\"version\":1"
                + ",\"id\":" + Json.quote(ckid)
                + ",\"runId\":" + Json.quote(runId)
                + ",\"task\":" + Json.quote(task)
                + ",\"label\":" + Json.quote(label)
                + ",\"createdAt\":"
                + Json.quote(isoFmt.format(
                    new java.util.Date(now)))
                + ",\"createdTs\":"
                + (now / 1000.0)
                + ",\"workspace\":"
                + Json.quote(workspace.getPath())
                + ",\"fileCount\":" + count
                + ",\"totalBytes\":" + copied
                + ",\"files\":[" + fb + "]}";
            writeBytes(new File(tmp, "manifest.json"),
                manifest.getBytes(StandardCharsets.UTF_8));
            if (!tmp.renameTo(dest)) {
                deleteTree(tmp);
                throw new IOException(
                    "checkpoint rename failed");
            }
        } catch (IOException e) {
            deleteTree(tmp);
            throw e;
        }
        treeCkptPrune();
        Map<String, Object> m = treeCkptManifest(dest);
        return treeCkptSummaryJson(m);
    }

    private Map<String, Object> treeCkptLoad(
            String ckid) throws IOException {
        if (ckid == null || !ckid.matches(
                "tckpt-\\d{8}-\\d{6}-[0-9a-f]{6}"))
            throw new IOException("bad checkpoint id");
        Map<String, Object> m = treeCkptManifest(
            new File(treeCkptRoot(), ckid));
        if (m == null || !"ghostide-tree-checkpoint"
                .equals(Json.str(m, "kind", "")))
            throw new IOException("no such checkpoint");
        return m;
    }

    /* {changed, created, deleted} lists of rel paths. */
    private List<List<String>> treeCkptDiff(
            Map<String, Object> m) throws IOException {
        Map<String, File> current =
            new LinkedHashMap<>();
        for (File f : treeCkptWalk())
            current.put(treeCkptRel(f), f);
        List<String> changed = new ArrayList<>();
        List<String> created = new ArrayList<>();
        List<String> deleted = new ArrayList<>();
        Set<String> seen = new HashSet<String>();
        List<Object> mfiles = m.get("files")
            instanceof List
            ? Json.arr(m.get("files"))
            : new ArrayList<Object>();
        for (Object fo : mfiles) {
            Map<String, Object> fm = Json.obj(fo);
            String rel = Json.str(fm, "path", "");
            seen.add(rel);
            File p = current.get(rel);
            if (p == null) {
                deleted.add(rel);
                continue;
            }
            byte[] raw = readBytes(p);
            if (raw.length != (long) Json.numd(
                        fm, "size", -1)
                    || !sha256Hex(raw).equals(
                        Json.str(fm, "sha256", "")))
                changed.add(rel);
        }
        for (String rel : current.keySet())
            if (!seen.contains(rel)) created.add(rel);
        Collections.sort(changed);
        Collections.sort(created);
        Collections.sort(deleted);
        List<List<String>> out = new ArrayList<>();
        out.add(changed);
        out.add(created);
        out.add(deleted);
        return out;
    }

    private int[] treeCkptApply(File ckptDir,
            Map<String, Object> m) throws IOException {
        File stored = new File(ckptDir, "files");
        List<List<String>> diff = treeCkptDiff(m);
        List<Object> mfiles = m.get("files")
            instanceof List
            ? Json.arr(m.get("files"))
            : new ArrayList<Object>();
        for (Object fo : mfiles) {
            Map<String, Object> fm = Json.obj(fo);
            String rel = Json.str(fm, "path", "");
            byte[] raw = readBytes(
                new File(stored, rel));
            File tgt = safe(rel);
            if (tgt.getParentFile() != null)
                tgt.getParentFile().mkdirs();
            File tmp = new File(tgt.getParentFile(),
                "." + tgt.getName() + ".tckpt-tmp");
            writeBytes(tmp, raw);
            if (!tmp.renameTo(tgt)) {
                writeBytes(tgt, raw);
                tmp.delete();
            }
        }
        for (String rel : diff.get(1)) {
            try { safe(rel).delete(); }
            catch (Exception e) { }
        }
        Set<String> keepDirs = new HashSet<String>();
        for (Object fo : mfiles) {
            String rel = Json.str(Json.obj(fo),
                "path", "");
            String[] parts = rel.split("/");
            StringBuilder acc = new StringBuilder();
            for (int i = 0; i < parts.length - 1; i++) {
                if (i > 0) acc.append('/');
                acc.append(parts[i]);
                keepDirs.add(acc.toString());
            }
        }
        List<String> cand = new ArrayList<>();
        for (String rel : diff.get(1)) {
            String[] parts = rel.split("/");
            StringBuilder acc = new StringBuilder();
            for (int i = 0; i < parts.length - 1; i++) {
                if (i > 0) acc.append('/');
                acc.append(parts[i]);
                if (!cand.contains(acc.toString()))
                    cand.add(acc.toString());
            }
        }
        Collections.sort(cand, new Comparator<String>() {
            @Override public int compare(String a,
                    String b) {
                return b.length() - a.length();
            }
        });
        for (String rel : cand) {
            if (keepDirs.contains(rel)) continue;
            new File(workspace, rel).delete();
        }
        return new int[]{diff.get(0).size(),
            diff.get(1).size(), diff.get(2).size()};
    }

    private String treeCkptRestore(String ckid)
            throws IOException {
        Map<String, Object> m = treeCkptLoad(ckid);
        File dir = new File(treeCkptRoot(), ckid);
        List<Object> mfiles = m.get("files")
            instanceof List
            ? Json.arr(m.get("files"))
            : new ArrayList<Object>();
        // Integrity gate: every stored byte must
        // match the manifest before the tree is
        // touched at all.
        for (Object fo : mfiles) {
            Map<String, Object> fm = Json.obj(fo);
            String rel = Json.str(fm, "path", "");
            byte[] raw;
            try {
                raw = readBytes(new File(
                    new File(dir, "files"), rel));
            } catch (Exception e) {
                throw new IOException(
                    "checkpoint is damaged (missing "
                    + rel + "); nothing was restored");
            }
            if (raw.length != (long) Json.numd(
                        fm, "size", -1)
                    || !sha256Hex(raw).equals(
                        Json.str(fm, "sha256", "")))
                throw new IOException(
                    "checkpoint is damaged (hash "
                    + "mismatch on " + rel
                    + "); nothing was restored");
        }
        String safetyJson = treeCkptCreate("restore",
            "pre-restore safety checkpoint",
            "pre-restore");
        if (safetyJson.startsWith("{\"skipped\""))
            throw new IOException(
                "restore refused: the safety "
                + "checkpoint of the current state "
                + "could not be taken (too-large)");
        Map<String, Object> safety = Json.obj(
            Json.parse(safetyJson));
        String safetyId = Json.str(safety, "id", "");
        int[] counts;
        try {
            counts = treeCkptApply(dir, m);
        } catch (Exception e) {
            try {
                Map<String, Object> sm =
                    treeCkptLoad(safetyId);
                treeCkptApply(new File(treeCkptRoot(),
                    safetyId), sm);
            } catch (Exception e2) {
                throw new IOException(
                    "restore failed (" + msg(e)
                    + ") and the rollback also "
                    + "failed; the pre-restore "
                    + "checkpoint " + safetyId
                    + " holds the prior state");
            }
            throw new IOException(
                "restore failed (" + msg(e)
                + "); the tree was rolled back from "
                + "the pre-restore checkpoint");
        }
        return "{\"checkpoint\":" + Json.quote(ckid)
            + ",\"safetyCheckpoint\":"
            + Json.quote(safetyId)
            + ",\"reverted\":" + counts[0]
            + ",\"deleted\":" + counts[1]
            + ",\"broughtBack\":" + counts[2] + "}";
    }

    private File safe(String rel) throws IOException {
        return safeIn(workspace, rel);
    }

    /* v3.62.0: containment against an arbitrary root base
       (safe() is this with the primary workspace). The
       rule is identical - canonical path must stay inside
       the base - only the base changes, so a file
       operation addressed to one root can never escape
       into another. */
    private File safeIn(File base, String rel)
            throws IOException {
        // R14: C0 controls and DEL refused.
        if (rel != null) {
            for (int i = 0; i < rel.length(); i++) {
                char c = rel.charAt(i);
                if (c < 32 || c == 127)
                    throw new IOException(
                        "control characters in path");
            }
        }
        if (rel == null || rel.isEmpty()) throw new IOException("no path");
        File f = new File(base, rel).getCanonicalFile();
        File root = base.getCanonicalFile();
        if (!PathCheck.inside(root, f))
            throw new IOException("path escapes workspace");
        return f;
    }

    /* ---------- v3.62.0: multi-root workspaces ----------
       The fixed on-device workspace stays the PRIMARY
       root: git, run, the agent, checkpoints, backups
       and preview keep operating on it (their panels
       label that scope). Extra roots are named folders
       in app storage (filesDir/mroots/<id>, registered
       in RootsStore); the file APIs resolve against the
       named root when a request carries one, and
       find-in-project can search across all roots.
       Root management rides POST /api/workspace with a
       "rootsAction" field - no new route paths. */

    private List<Map<String, Object>> extraRootEntries() {
        return RootsStore.load(filesDir);
    }

    /** The base folder for a root id from a request.
     *  Absent / "primary" -> the primary workspace. An
     *  unknown id is an error, never a silent fall-back
     *  (a wrong-root write must not land in the primary
     *  by accident). */
    private File rootBase(String rootId) throws IOException {
        if (rootId == null || rootId.isEmpty()
                || RootsStore.PRIMARY_ID.equals(rootId))
            return workspace;
        for (Map<String, Object> e : extraRootEntries()) {
            if (rootId.equals(Json.str(e, "id", ""))) {
                File dir = RootsStore.rootDir(filesDir, rootId);
                dir.mkdirs();
                return dir;
            }
        }
        throw new IOException("unknown root: " + rootId);
    }

    private File rootBase(Map<String, Object> body)
            throws IOException {
        return rootBase(body == null ? null
            : Json.str(body, "root", null));
    }

    /** The root list the client renders: the primary
     *  root first, then the registered extra roots. */
    private String rootsJson() {
        StringBuilder b = new StringBuilder("[");
        b.append("{\"id\":\"primary\",\"name\":")
         .append(Json.quote("On-device workspace"))
         .append(",\"path\":\"on-device\",\"primary\":true}");
        for (Map<String, Object> e : extraRootEntries()) {
            String id = Json.str(e, "id", "");
            b.append(",{\"id\":").append(Json.quote(id))
             .append(",\"name\":")
             .append(Json.quote(Json.str(e, "name", id)))
             .append(",\"path\":")
             .append(Json.quote(
                 RootsStore.rootDir(filesDir, id).getPath()))
             .append(",\"primary\":false}");
        }
        return b.append(']').toString();
    }

    private String rootsAdd(String name) throws IOException {
        String clean = RootsStore.checkName(name);
        if (clean == null)
            throw new IOException(
                "a root needs a name (1-60 characters)");
        List<Map<String, Object>> entries = extraRootEntries();
        String id = RootsStore.nextId(entries);
        RootsStore.rootDir(filesDir, id).mkdirs();
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("id", id);
        e.put("name", clean);
        entries.add(e);
        RootsStore.save(filesDir, entries);
        return rootsJson();
    }

    private String rootsRemove(String id) throws IOException {
        if (RootsStore.PRIMARY_ID.equals(id))
            throw new IOException(
                "the primary root cannot be removed");
        List<Map<String, Object>> entries = extraRootEntries();
        List<Map<String, Object>> kept = new ArrayList<>();
        boolean found = false;
        for (Map<String, Object> e : entries) {
            if (id != null
                    && id.equals(Json.str(e, "id", ""))) {
                found = true;
            } else {
                kept.add(e);
            }
        }
        if (!found)
            throw new IOException("unknown root: " + id);
        RootsStore.save(filesDir, kept);
        // The folder and its files stay in app storage;
        // only the registration goes (the panel says so).
        return rootsJson();
    }

    // ---- Roadmap G32: verify pipeline (phone edition) ----
    private String buildVerify() throws Exception {
        List<File> vfFiles = new ArrayList<>();
        collectTextFiles(workspace, vfFiles);
        int vfChecked = 0;
        StringBuilder vfProblems = new StringBuilder();
        StringBuilder vfProblemsJson = new StringBuilder();
        int vfProblemCount = 0;
        for (File f : vfFiles) {
            String rel = workspace.toURI().relativize(
                f.toURI()).getPath();
            String low = rel.toLowerCase();
            if (low.endsWith(".py")) {
                vfChecked++;
                Object[] chk = pySyntaxCheck(f);
                if (chk != null && !((Boolean) chk[0])) {
                    vfProblemCount++;
                    vfProblems.append("- ").append(rel)
                        .append(":").append(chk[1]).append(' ')
                        .append(chk[2]).append('\n');
                    if (vfProblemsJson.length() > 0)
                        vfProblemsJson.append(',');
                    vfProblemsJson.append("{\"path\":")
                        .append(Json.quote(rel))
                        .append(",\"line\":").append(chk[1])
                        .append(",\"message\":")
                        .append(Json.quote((String) chk[2]))
                        .append('}');
                }
            } else if (low.endsWith(".json")) {
                vfChecked++;
                try {
                    String text = readFile(f).trim();
                    if (text.startsWith("[")) {
                        new org.json.JSONArray(text);
                    } else {
                        new org.json.JSONObject(text);
                    }
                } catch (Exception je) {
                    vfProblemCount++;
                    vfProblems.append("- ").append(rel)
                        .append(": JSON error: ")
                        .append(je.getMessage()).append('\n');
                    if (vfProblemsJson.length() > 0)
                        vfProblemsJson.append(',');
                    vfProblemsJson.append("{\"path\":")
                        .append(Json.quote(rel))
                        .append(",\"line\":null,\"message\":")
                        .append(Json.quote("JSON error: "
                            + je.getMessage()))
                        .append('}');
                }
            }
            if (vfChecked > 100) break;
        }
        Map<String, Object> vfStats = Json.obj(Json.parse(
            buildContextStats()));
        long vfTokens = ((Number) vfStats.get("totalTokens"))
            .longValue();
        long vfBytes = ((Number) vfStats.get("totalBytes"))
            .longValue();
        int vfCount = ((Number) vfStats.get("fileCount"))
            .intValue();
        String vfLevel = "L1";
        String vfLabel = vfProblemCount == 0
            ? "Checked on-device: syntax green. The tests "
              + "stage runs on the desktop build, so this "
              + "build caps at L1."
            : "Checked on-device: syntax problems present. "
              + "The tests stage runs on the desktop build.";
        String vfStamp = new java.text.SimpleDateFormat(
            "yyyy-MM-dd HH:mm").format(new java.util.Date());
        StringBuilder r = new StringBuilder();
        r.append("# Verify report\n\n");
        r.append("Project health pass by GhostIDE (verify "
            + "pipeline, Roadmap G32), phone edition.\n");
        r.append("When: ").append(vfStamp).append("\n\n");
        r.append("## Evidence level: ").append(vfLevel)
            .append('\n');
        r.append(vfLabel).append('\n');
        r.append("Levels: L1 = syntax checks executed; "
            + "L2 = checks and tests executed; L3 = "
            + "executed and all green with a real test.\n\n");
        r.append("## Syntax checks (on-device)\n");
        r.append("Files checked: ").append(vfChecked)
            .append(". Problems: ").append(vfProblemCount)
            .append(".\n");
        r.append(vfProblems);
        r.append("\n## Tests\n");
        r.append("Not run on this build: the test runner "
            + "is desktop-only for now. Python files "
            + "themselves run here via Run.\n\n");
        r.append("## Slice report (context cost)\n");
        r.append("Text files: ").append(vfCount)
            .append(". Bytes: ").append(vfBytes)
            .append(". Estimated tokens if Ghost read "
            + "everything: ").append(vfTokens).append(".\n");
        // E7: the GhostVerify evidence contract (phone
        // edition - gaps name this build's real limits).
        List<String> ctExecuted = new ArrayList<>();
        ctExecuted.add("Syntax checks executed on " + vfChecked
            + " file(s) on-device (python ast, json parse).");
        List<String> ctClaimed = new ArrayList<>();
        ctClaimed.add("Slice report figures (" + vfCount
            + " text files, " + vfBytes + " bytes, ~" + vfTokens
            + " tokens) are measurements of the workspace, "
            + "not checks of those files' correctness.");
        ctClaimed.add("Evidence level " + vfLevel
            + " is derived only from the executed items above.");
        List<String> ctGaps = new ArrayList<>();
        ctGaps.add("Tests are not executed on this build: "
            + "the test-runner stage is desktop-only, so no "
            + "behavior was executed and the level caps at L1.");
        int vfUnchecked = vfFiles.size() - vfChecked;
        if (vfUnchecked > 0)
            ctGaps.add(vfUnchecked + " text file(s) were "
                + "counted, not verified (only .py and .json "
                + "have on-device syntax checkers; 100-file "
                + "cap).");
        ctGaps.add("Checks are syntax-only: imports, types "
            + "and runtime behavior are not verified.");
        r.append("\n## Evidence contract (GhostVerify)\n");
        r.append("Executed:\n");
        for (String s : ctExecuted) r.append("- ").append(s).append('\n');
        r.append("Claimed, not executed:\n");
        for (String s : ctClaimed) r.append("- ").append(s).append('\n');
        r.append("Gaps:\n");
        for (String s : ctGaps) r.append("- ").append(s).append('\n');
        String vfReport = r.toString();
        writeFile(new File(workspace, "VERIFY_REPORT.md"),
            vfReport);
        return "{\"checks\":{\"checked\":" + vfChecked
            + ",\"problems\":[" + vfProblemsJson + "]}"
            + ",\"tests\":{\"files\":[],\"total\":0,"
            + "\"passed\":0,\"failed\":0,\"failures\":[],"
            + "\"note\":\"test runner is desktop-only\"}"
            + ",\"slice\":{\"fileCount\":" + vfCount
            + ",\"totalTokens\":" + vfTokens
            + ",\"totalBytes\":" + vfBytes + ",\"top\":[]}"
            + ",\"evidence\":{\"level\":\"" + vfLevel
            + "\",\"label\":" + Json.quote(vfLabel) + "}"
            + ",\"contract\":{\"executed\":"
            + jsonWrite(new ArrayList<Object>(ctExecuted))
            + ",\"claimed\":"
            + jsonWrite(new ArrayList<Object>(ctClaimed))
            + ",\"gaps\":"
            + jsonWrite(new ArrayList<Object>(ctGaps)) + "}"
            + ",\"reportPath\":\"VERIFY_REPORT.md\""
            + ",\"report\":" + Json.quote(vfReport) + "}";
    }

    // ---- Roadmap ECO E1: ecosystem tool runner ----
    // Mirrors server.py's catalog. The two runnable tools
    // ship in assets/eco.zip (vendored from their own repos)
    // and run under the bundled interpreter.
    private static final String[][] ECO_CATALOG = {
        {"ghostslice", "GhostSlice", "E-adjacent (native)", "Context slicing - already native in GhostIDE"},
        {"ghostindex", "GhostIndex", "E1", "Offline FTS5 index of this workspace"},
        {"ghostdeps", "GhostDeps", "E1", "Declared vs imported dependencies, evidence only"},
        {"ghostrecall", "GhostRecall", "E5", "Recall of prior slices and sessions"},
        {"ghostatlas", "GhostAtlas", "E5", "Project map"},
        {"ghostprimer", "GhostPrimer", "E4", "First-session starter bundle"},
        {"ghosthandoff", "GhostHandoff", "E4", "Session handoff pack, propose-only"},
        {"ghostconvert", "GhostConvert", "E6", "Slice bundles to other formats"},
        {"ghostverify", "GhostVerify", "E7", "Evidence contract for executed work"},
        {"ghostbench", "GhostBench", "E7", "Opt-in live benchmark runs"},
        {"ghostreview", "GhostReview", "E8", "Plain-English verdict over a diff"},
        {"ghostscope", "GhostScope", "E9", "What a change touches"},
        {"ghostexposure", "GhostExposure", "E9", "Exposure evidence, no verdicts"},
        {"ghostapprove", "GhostApprove", "E10", "Approval queue, never executes"},
        {"ghostenv", "GhostEnv", "E11", ".env audit - names only, never values"},
        {"ghostlogs", "GhostLogs", "E13", "Log slicer: error windows, deduped"},
        {"ghostdata", "GhostData", "E14", "Structured data slicer, redacted"},
        {"ghostschema", "GhostSchema", "E14", "OpenAPI / JSON Schema slicer"},
        {"ghostworktree", "GhostWorktree", "E15", "Git worktree manager"},
        {"ghostwatch", "GhostWatch", "E16", "Freshness watcher"},
        {"ghostreplay", "GhostReplay", "E16", "Session replay"},
        {"ghostconsole", "GhostConsole", "E17", "Read-only ecosystem board"},
        {"ghostledger", "GhostLedger", "E17", "Session token ledger"},
        {"ghostmcpdoctor", "GhostMCP Doctor", "E17", "Read-only MCP diagnostics"},
        {"ghostmcp", "GhostMCP", "MCP", "MCP client - servers, tools, calls (MCP panel)"},
        {"ghostrecipes", "GhostRecipes", "E18", "Data-only project recipes"},
        {"ghostleads", "GhostLeads", "E19", "Offline lead drafts, drafts only"},
        {"quoteshot", "QuoteShot", "E19", "Offline quotes from a price book"},
        {"ghostlift", "GhostLift", "listed", "Context lift"},
        {"ghostshard", "GhostShard", "listed", "Planner only - dispatch: false"},
        {"ghostpacks", "GhostPacks", "listed", "Pack builder"},
        {"ghostfixture", "GhostFixture", "listed", "Minimal repro projects"},
        {"ghostdocs", "GhostDocs", "listed", "Docs slicer (native docs mode)"},
        {"ghostport", "GhostPort", "listed", "Migration CLI - stays a CLI"},
        {"ghostproxy", "GhostProxy", "listed", "Live-traffic proxy - out of scope for an offline IDE"},
        {"ghostre", "GhostRE", "RE1", "Reverse engineering inspector - REA's provider-free core, Ghost-native (Reverse panel)"},
    };

    // The E2 audited bundle: suites green against the
    // vendored copies (tools/eco_bundle_gate.py). GhostSlice
    // rides as the shared library several tools import.
    // E5 adds GhostRecall + GhostAtlas (their suites green
    // against the vendored copies too) and GhostHandoff,
    // whose package the E4 build left out of the zip - its
    // endpoint existed but the module was not on-device
    // until now.
    private static final java.util.Set<String> ECO_BUNDLED =
        new java.util.HashSet<>(Arrays.asList(
            "ghostslice", "ghostindex", "ghostdeps",
            "ghostprimer", "ghostlift", "ghostshard",
            "ghostexposure", "ghostconvert", "ghostfixture",
            "ghostdocs", "ghostschema", "ghostlogs",
            "ghostdata", "ghostapprove", "ghostledger",
            "ghostrecipes", "ghostenv", "ghostmcpdoctor",
            "ghostleads", "quoteshot", "ghostreplay",
            "ghostconsole", "ghosthandoff", "ghostrecall",
            "ghostatlas", "ghostre", "ghostreview",
            "ghostscope", "ghostmcp"));

    private File ecoDir() {
        return new File(ctx.getFilesDir(), "eco");
    }

    private synchronized boolean ensureEco() {
        File dir = ecoDir();
        // E5: the stamp name carries the bundle generation.
        // v1.55.0 adds packages to eco.zip; a fresh stamp
        // forces re-extraction on updated installs, whose
        // filesDir otherwise survives with the old tool set.
        // v2.42.0 (generation e6) adds GhostRE to the bundle.
        // v2.43.0 (generation e7) updates GhostRE to 0.2.0
        // (DEX + .NET inspectors) in the same zip.
        // v2.44.0 (generation e8) adds GhostReview,
        // GhostScope and GhostMCP to the bundle.
        // v2.47.0 (generation e9) updates GhostMCP to
        // 0.2.0 (resources + prompts) in the same zip.
        // v2.63.0 (generation e12) updates GhostMCP to
        // 0.3.1 (per-server session drop) in the same zip.
        // v2.65.0 (generation e13) updates GhostMCP to
        // 0.3.2 (idle reaping, session age/idle) too.
        File stamp = new File(dir, ".ready-e13");
        if (stamp.isFile()) return true;
        java.util.zip.ZipInputStream zin = null;
        try {
            if (dir.exists()) deleteRecursive(dir);
            dir.mkdirs();
            zin = new java.util.zip.ZipInputStream(
                ctx.getAssets().open("eco.zip"));
            java.util.zip.ZipEntry e;
            byte[] buf = new byte[65536];
            while ((e = zin.getNextEntry()) != null) {
                File f = new File(dir, e.getName());
                if (!PathCheck.inside(dir, f)) continue;
                if (e.isDirectory()) { f.mkdirs(); continue; }
                if (f.getParentFile() != null)
                    f.getParentFile().mkdirs();
                FileOutputStream fo = new FileOutputStream(f);
                int n;
                while ((n = zin.read(buf)) > 0) fo.write(buf, 0, n);
                fo.close();
            }
            zin.close();
            zin = null;
            FileOutputStream so = new FileOutputStream(stamp);
            so.write(1);
            so.close();
            return true;
        } catch (Exception ex) {
            if (zin != null) try { zin.close(); } catch (Exception z) {}
            return false;
        }
    }

    // Extracts the "totals" sub-object (raw JSON text) from
    // a GhostRecall bundle manifest, or returns null. The
    // scan is string-aware so braces inside quoted values
    // do not unbalance it.
    private static String ecoTotalsJson(String manifest) {
        int k = manifest.indexOf("\"totals\"");
        if (k < 0) return null;
        int start = manifest.indexOf('{', k);
        if (start < 0) return null;
        int depth = 0;
        boolean inStr = false, esc = false;
        for (int i = start; i < manifest.length(); i++) {
            char c = manifest.charAt(i);
            if (inStr) {
                if (esc) esc = false;
                else if (c == '\\') esc = true;
                else if (c == '"') inStr = false;
                continue;
            }
            if (c == '"') inStr = true;
            else if (c == '{') depth++;
            else if (c == '}') {
                depth--;
                if (depth == 0)
                    return manifest.substring(start, i + 1);
            }
        }
        return null;
    }

    private void handleRea(String path, String method, byte[] body,
            java.io.OutputStream out) throws Exception {
        if (path.equals("/api/rea/status")) {
            sendJson(out, "{\"found\":false,\"onDevice\":true,"
                + "\"hint\":\"REA itself runs on the desktop "
                + "build (it needs Node and desktop provider "
                + "engines). On this phone, GhostRE below is "
                + "built in and works offline.\"}");
            return;
        }
        if (path.equals("/api/rea/run")) {
            sendJson(out, 400, "{\"error\":\"REA runs on the "
                + "desktop build; on this device use GhostRE "
                + "inspect (built in)\"}");
            return;
        }
        if (path.equals("/api/ghostre/run")
                && method.equals("POST")) {
            Map<String, Object> req = Json.obj(Json.parse(
                new String(body, "UTF-8")));
            String rel = Json.str(req, "path", "");
            File target = new File(workspace, rel);
            if (!PathCheck.inside(workspace, target)
                    || !target.exists()) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("target not found in the "
                        + "workspace: " + rel) + "}");
                return;
            }
            if (!ensurePythonHome() || !ensureEco()) {
                sendJson(out, 400, "{\"error\":\"the bundled "
                    + "Python tools could not be prepared\"}");
                return;
            }
            Map<String, String> env = pythonEnv();
            env.put("PYTHONPATH",
                ctx.getApplicationInfo().nativeLibraryDir + ":"
                + ecoDir().getAbsolutePath());
            ProcResult r = runProcess(
                Arrays.asList(pythonBin(), "-m", "ghostre",
                    "inspect", target.getAbsolutePath()),
                workspace, 120, env);
            String text = (r.stdout == null ? "" : r.stdout)
                .strip();
            if (r.code != 0 || text.isEmpty()) {
                String err = (r.stderr == null ? "" : r.stderr)
                    .strip();
                if (err.length() > 300)
                    err = err.substring(0, 300);
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("GhostRE could not inspect "
                        + "that target: " + err) + "}");
                return;
            }
            if (text.length() > 60000)
                text = text.substring(0, 60000);
            sendJson(out, "{\"ok\":true,\"output\":"
                + Json.quote(text) + "}");
            return;
        }
        sendJson(out, 404, "{\"error\":\"unknown REA route\"}");
    }

    // ---- GhostMCP client + Git proof routes (v2.44) ----
    // Mirrors server.py: every run shells to the bundled
    // eco tool under the bundled interpreter; MCP config is
    // the workspace .mcp.json / mcp.json (standard format).
    private ProcResult runEcoCli(String tool, List<String> args,
            int timeoutSec) throws Exception {
        if (!ensurePythonHome() || !ensureEco())
            throw new IOException("the bundled Python tools "
                + "could not be prepared");
        Map<String, String> env = pythonEnv();
        env.put("PYTHONPATH",
            ctx.getApplicationInfo().nativeLibraryDir + ":"
            + ecoDir().getAbsolutePath());
        List<String> cmd = new ArrayList<>();
        cmd.add(pythonBin());
        cmd.add("-m");
        cmd.add(tool);
        cmd.addAll(args);
        return runProcess(cmd, workspace, timeoutSec, env);
    }

    private static String jsonWrite(Object o) {
        if (o == null) return "null";
        if (o instanceof String) return Json.quote((String) o);
        if (o instanceof Number || o instanceof Boolean)
            return String.valueOf(o);
        if (o instanceof Map) {
            StringBuilder sb = new StringBuilder("{");
            boolean first = true;
            for (Map.Entry<?, ?> e
                    : ((Map<?, ?>) o).entrySet()) {
                if (!first) sb.append(',');
                first = false;
                sb.append(Json.quote(String.valueOf(
                    e.getKey()))).append(':')
                    .append(jsonWrite(e.getValue()));
            }
            return sb.append('}').toString();
        }
        if (o instanceof List) {
            StringBuilder sb = new StringBuilder("[");
            boolean first = true;
            for (Object v : (List<?>) o) {
                if (!first) sb.append(',');
                first = false;
                sb.append(jsonWrite(v));
            }
            return sb.append(']').toString();
        }
        return Json.quote(String.valueOf(o));
    }

    private File mcpConfigFile() {
        File a = new File(workspace, ".mcp.json");
        if (a.isFile()) return a;
        File b = new File(workspace, "mcp.json");
        if (b.isFile()) return b;
        return null;
    }

    // Cycle 2 I2: MCP list cache parity with the desktop
    // (5 minutes, keyed by config path + verb + server,
    // invalidated when the config file changes). Calls
    // are never cached.
    private static class McpListResult {
        String body; String error;
    }

    private final java.util.Map<String, Object[]> mcpListCache =
        new java.util.HashMap<>();

    private McpListResult mcpListBody(String verb, String server,
            File cfg) throws Exception {
        return mcpListBody(verb, server, cfg, false);
    }

    // Cycle 4 I18: refresh=true skips the cache read
    // (the fresh result still replaces the entry), so a
    // server whose tools changed is not masked for the
    // cache's five minutes.
    private McpListResult mcpListBody(String verb, String server,
            File cfg, boolean refresh) throws Exception {
        String key = cfg.getAbsolutePath() + "|" + verb
            + "|" + server;
        long now = System.currentTimeMillis();
        long cfgMtime = cfg.lastModified();
        synchronized (mcpListCache) {
            Object[] hit = mcpListCache.get(key);
            if (!refresh && hit != null
                    && now - (Long) hit[1] < 300000
                    && (Long) hit[2] == cfgMtime) {
                McpListResult ok = new McpListResult();
                ok.body = (String) hit[0];
                return ok;
            }
        }
        ProcResult r = runEcoCli("ghostmcp",
            Arrays.asList(verb, "--config",
                cfg.getAbsolutePath(), "--server", server), 50);
        String stdout = r.stdout == null ? "" : r.stdout.trim();
        Map<String, Object> obj = null;
        for (String ln : stdout.split("\n")) {
            String t = ln.trim();
            if (t.startsWith("{")) {
                try {
                    obj = Json.obj(Json.parse(t));
                } catch (Exception ignored) {}
            }
        }
        McpListResult out2 = new McpListResult();
        if (obj != null && obj.get("error") != null) {
            out2.error = String.valueOf(obj.get("error"));
            return out2;
        }
        if (obj == null || r.code == 2) {
            String err = r.stderr == null ? ""
                : r.stderr.trim();
            out2.error = "GhostMCP could not run: "
                + err.substring(0, Math.min(300, err.length()));
            return out2;
        }
        out2.body = jsonWrite(obj);
        synchronized (mcpListCache) {
            mcpListCache.put(key, new Object[]{out2.body,
                now, cfgMtime});
        }
        return out2;
    }

    private void sendMcpResult(java.io.OutputStream out,
            ProcResult r) throws Exception {
        String stdout = r.stdout == null ? "" : r.stdout.trim();
        Map<String, Object> obj = null;
        for (String ln : stdout.split("\n")) {
            String t = ln.trim();
            if (t.startsWith("{")) {
                try {
                    obj = Json.obj(Json.parse(t));
                } catch (Exception ignored) {}
            }
        }
        if (obj != null && obj.get("error") != null) {
            sendJson(out, 400, "{\"error\":"
                + Json.quote(String.valueOf(obj.get("error")))
                + "}");
            return;
        }
        if (obj == null || r.code == 2) {
            String err = r.stderr == null ? "" : r.stderr.trim();
            sendJson(out, 400, "{\"error\":"
                + Json.quote("GhostMCP could not run: "
                    + err.substring(0, Math.min(300,
                        err.length()))) + "}");
            return;
        }
        sendJson(out, stdout);
    }

    private void handleMcpGit(String path, String method,
            byte[] body, java.io.OutputStream out)
            throws Exception {
        if (path.equals("/api/git/review")
                && method.equals("POST")) {
            File outDir = new File(new File(workspace,
                ".ghostide"), "review");
            outDir.mkdirs();
            ProcResult r = runEcoCli("ghostreview",
                Arrays.asList("review",
                    workspace.getAbsolutePath(), "-o",
                    outDir.getAbsolutePath(), "--json"), 120);
            String text = (r.stdout == null ? "" : r.stdout)
                + (r.stderr == null ? "" : r.stderr);
            if (r.code != 0 && r.code != 1) {
                String t = text.trim();
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("GhostReview could not run: "
                        + t.substring(0, Math.min(300,
                            t.length()))) + "}");
                return;
            }
            String bodyOut = "";
            File md = new File(outDir, "REVIEW.md");
            if (md.isFile()) bodyOut = readFile(md);
            if (bodyOut.isEmpty()) bodyOut = text.trim();
            if (bodyOut.length() > 60000)
                bodyOut = bodyOut.substring(0, 60000);
            sendJson(out, "{\"ok\":true,\"output\":"
                + Json.quote(bodyOut) + "}");
            return;
        }
        if (path.equals("/api/git/scope")
                && method.equals("POST")) {
            ProcResult gd = gitRun(gitArgs("diff", "HEAD"));
            if (gd.code != 0) {
                sendJson(out, 400, "{\"error\":\"git diff "
                    + "failed in this workspace\"}");
                return;
            }
            if (gd.stdout == null || gd.stdout.trim().isEmpty()) {
                sendJson(out, 400, "{\"error\":\"no changes "
                    + "against HEAD to scope - edit something "
                    + "first\"}");
                return;
            }
            File giDir = new File(workspace, ".ghostide");
            giDir.mkdirs();
            File diffFile = new File(giDir, "scope-diff.patch");
            writeFile(diffFile, gd.stdout);
            File outDir = new File(giDir, "scope-pack");
            ProcResult r = runEcoCli("ghostscope",
                Arrays.asList("pack",
                    workspace.getAbsolutePath(), "-o",
                    outDir.getAbsolutePath(), "--diff",
                    diffFile.getAbsolutePath(), "--json"), 120);
            String text = (r.stdout == null ? "" : r.stdout)
                + (r.stderr == null ? "" : r.stderr);
            if (r.code != 0 && r.code != 1) {
                String t = text.trim();
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("GhostScope could not run: "
                        + t.substring(0, Math.min(300,
                            t.length()))) + "}");
                return;
            }
            String bodyOut = "";
            File md = new File(outDir, "REVIEW.md");
            if (md.isFile()) bodyOut = readFile(md);
            if (bodyOut.isEmpty()) bodyOut = text.trim();
            if (bodyOut.length() > 60000)
                bodyOut = bodyOut.substring(0, 60000);
            sendJson(out, "{\"ok\":true,\"output\":"
                + Json.quote(bodyOut) + "}");
            return;
        }
        if (path.equals("/api/mcp/sessions")
                && method.equals("POST")) {
            // Cycle 2 I15: the phone holds no persistent
            // sessions (one-shot CLI); same shape as the
            // desktop so the Settings line renders.
            sendJson(out, "{\"sessions\":[]}");
            return;
        }
        if (path.equals("/api/mcp/restart")
                && method.equals("POST")) {
            // Cycle 2 I15: on the phone, restart means
            // dropping the MCP list cache. Cycle 3 I1:
            // with a server name, only that server's
            // cached lists drop.
            Map<String, Object> rd = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String only = Json.str(rd, "server", "");
            synchronized (mcpListCache) {
                if (only.isEmpty()) {
                    mcpListCache.clear();
                } else {
                    java.util.Iterator<String> kit =
                        mcpListCache.keySet().iterator();
                    while (kit.hasNext()) {
                        if (kit.next().endsWith("|" + only))
                            kit.remove();
                    }
                }
            }
            sendJson(out, "{\"ok\":true}");
            return;
        }
        if (path.equals("/api/mcp/servers")
                && method.equals("GET")) {
            File cfg = mcpConfigFile();
            if (cfg == null) {
                sendJson(out, "{\"config\":null,\"servers\":[]}");
                return;
            }
            ProcResult r = runEcoCli("ghostmcp",
                Arrays.asList("servers", "--config",
                    cfg.getAbsolutePath()), 50);
            sendMcpResult(out, r);
            return;
        }
        if (path.equals("/api/mcp/tools")
                && method.equals("POST")) {
            File cfg = mcpConfigFile();
            if (cfg == null) {
                sendJson(out, 400, "{\"error\":\"no MCP config "
                    + "found - add a .mcp.json to the "
                    + "workspace\"}");
                return;
            }
            Map<String, Object> d = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            McpListResult lr = mcpListBody("tools",
                Json.str(d, "server", ""), cfg,
                Boolean.TRUE.equals(d.get("refresh")));
            if (lr.error != null) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(lr.error) + "}");
                return;
            }
            sendJson(out, lr.body);
            return;
        }
        if (path.equals("/api/mcp/call")
                && method.equals("POST")) {
            File cfg = mcpConfigFile();
            if (cfg == null) {
                sendJson(out, 400, "{\"error\":\"no MCP config "
                    + "found - add a .mcp.json to the "
                    + "workspace\"}");
                return;
            }
            Map<String, Object> d = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            Object argsObj = d.get("arguments");
            String argsJson = argsObj instanceof Map
                ? jsonWrite(argsObj) : "{}";
            ProcResult r = runEcoCli("ghostmcp",
                Arrays.asList("call", "--config",
                    cfg.getAbsolutePath(), "--server",
                    Json.str(d, "server", ""), "--tool",
                    Json.str(d, "tool", ""), "--args",
                    argsJson), 50);
            sendMcpResult(out, r);
            return;
        }
        if ((path.equals("/api/mcp/resources")
                || path.equals("/api/mcp/resource")
                || path.equals("/api/mcp/prompts")
                || path.equals("/api/mcp/prompt"))
                && method.equals("POST")) {
            // GhostMCP 0.2 verbs, same session pattern.
            File cfg = mcpConfigFile();
            if (cfg == null) {
                sendJson(out, 400, "{\"error\":\"no MCP config "
                    + "found - add a .mcp.json to the "
                    + "workspace\"}");
                return;
            }
            Map<String, Object> d = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String verb = path.substring(
                "/api/mcp/".length());
            List<String> argv = new ArrayList<>(Arrays.asList(
                verb.equals("resource") ? "resource"
                    : verb, "--config",
                cfg.getAbsolutePath(), "--server",
                Json.str(d, "server", "")));
            if (verb.equals("resources")
                    || verb.equals("prompts")) {
                // Cycle 2 I2: list verbs ride the cache.
                // Cycle 5 I5: the refresh flag applies
                // here too, not just to tools.
                McpListResult lr = mcpListBody(verb,
                    Json.str(d, "server", ""), cfg,
                    Boolean.TRUE.equals(d.get("refresh")));
                if (lr.error != null) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote(lr.error) + "}");
                    return;
                }
                sendJson(out, lr.body);
                return;
            } else if (verb.equals("resource")) {
                argv.add("--uri");
                argv.add(Json.str(d, "uri", ""));
            } else {
                Object argsObj = d.get("arguments");
                argv.add("--name");
                argv.add(Json.str(d, "name", ""));
                argv.add("--args");
                argv.add(argsObj instanceof Map
                    ? jsonWrite(argsObj) : "{}");
            }
            ProcResult r = runEcoCli("ghostmcp", argv, 50);
            sendMcpResult(out, r);
            return;
        }
        if (path.startsWith("/api/approve/")
                || path.startsWith("/api/git/worktree")) {
            handleApproveWt(path, method, body, out);
            return;
        }
        sendJson(out, 404, "{\"error\":\"unknown MCP route\"}");
    }

    // ---- GhostApprove queue (E10) + worktrees (E15) ----
    // Mirrors server.py. GhostApprove records decisions and
    // never executes; on a recorded approval the IDE carries
    // out exactly the queued action. The phone has no shell,
    // so an approved RUN records the approval and reports
    // that it was not executed here - deletes do execute.
    private File approveStoreDir() {
        return new File(new File(workspace, ".ghostide"),
            "approve-store");
    }

    private void handleApproveWt(String path, String method,
            byte[] body, java.io.OutputStream out)
            throws Exception {
        if (path.equals("/api/approve/enqueue")
                && method.equals("POST")) {
            Map<String, Object> d = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String kind = Json.str(d, "kind", "");
            String command = Json.str(d, "command", "");
            String rel = Json.str(d, "path", "");
            String summary = Json.str(d, "summary", "");
            Map<String, Object> payload = new HashMap<>();
            String action;
            if (kind.equals("run")) {
                if (command.isEmpty()) {
                    sendJson(out, 400, "{\"error\":\"a run "
                        + "request needs a command\"}");
                    return;
                }
                action = "Run command: " + command;
                payload.put("kind", "run");
                payload.put("command", command);
            } else if (kind.equals("mcp")) {
                // A4 audit fix: agent MCP calls queue like
                // RUN/DELETE - they act on the outside world.
                Object mcpObj = d.get("mcp");
                Map<?, ?> mcp = mcpObj instanceof Map
                    ? (Map<?, ?>) mcpObj : null;
                String mServer = mcp == null ? ""
                    : String.valueOf(mcp.get("server"));
                String mTool = mcp == null ? ""
                    : String.valueOf(mcp.get("tool"));
                Object mArgs = mcp == null ? null
                    : mcp.get("arguments");
                if (mServer.isEmpty() || mTool.isEmpty()
                        || !(mArgs instanceof Map)) {
                    sendJson(out, 400, "{\"error\":\"an MCP "
                        + "request needs a server, a tool and "
                        + "an arguments object\"}");
                    return;
                }
                action = "Call MCP " + mServer + "." + mTool
                    + " with " + trimTo(jsonWrite(mArgs), 200);
                payload.put("kind", "mcp");
                payload.put("server", mServer);
                payload.put("tool", mTool);
                payload.put("arguments", mArgs);
            } else if (kind.equals("delete")) {
                File t = safe(rel);
                if (!t.isFile()) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote("delete target is not a "
                            + "file in the workspace: " + rel)
                        + "}");
                    return;
                }
                action = "Delete file: " + rel;
                payload.put("kind", "delete");
                payload.put("path", rel);
            } else {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("unknown queue kind: " + kind)
                    + "}");
                return;
            }
            Map<String, Object> req = new HashMap<>();
            req.put("action", action);
            req.put("summary", summary.isEmpty()
                ? "Raised by the GhostIDE agent." : summary);
            req.put("source", "ghostide-agent");
            req.put("risk", "high");
            req.put("payload", payload);
            req.put("requested_by", "GhostIDE agent");
            File inbox = new File(new File(workspace,
                ".ghostide"), "approve-inbox");
            inbox.mkdirs();
            File f = new File(inbox, "req-"
                + System.currentTimeMillis() + ".json");
            writeFile(f, jsonWrite(req));
            ProcResult r = runEcoCli("ghostapprove",
                Arrays.asList("ingest", f.getAbsolutePath(),
                    "--store",
                    approveStoreDir().getAbsolutePath(),
                    "--json"), 60);
            f.delete();
            if (r.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("GhostApprove refused the "
                        + "request: " + trimTo(
                            (r.stderr == null ? "" : r.stderr)
                            + (r.stdout == null ? ""
                                : r.stdout), 300)) + "}");
                return;
            }
            sendJson(out, (r.stdout == null ? ""
                : r.stdout.trim()));
            return;
        }
        if (path.equals("/api/approve/list")
                && method.equals("GET")) {
            ProcResult r = runEcoCli("ghostapprove",
                Arrays.asList("list", "--store",
                    approveStoreDir().getAbsolutePath(),
                    "--status", "pending", "--json"), 60);
            if (r.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(trimTo(r.stderr, 300)) + "}");
                return;
            }
            String items = r.stdout == null ? "[]"
                : r.stdout.trim();
            StringBuilder res = new StringBuilder();
            File rp = new File(new File(workspace, ".ghostide"),
                "approve-results.jsonl");
            if (rp.isFile()) {
                try {
                    String[] lines = readFile(rp)
                        .split("\n");
                    int from = Math.max(0, lines.length - 15);
                    for (int i = from; i < lines.length; i++) {
                        String ln = lines[i].trim();
                        if (ln.startsWith("{")) {
                            if (res.length() > 0) res.append(',');
                            res.append(ln);
                        }
                    }
                } catch (Exception ignored) {}
            }
            sendJson(out, "{\"items\":" + items
                + ",\"results\":[" + res + "]}");
            return;
        }
        if (path.equals("/api/approve/decide")
                && method.equals("POST")) {
            Map<String, Object> d = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String id = Json.str(d, "id", "");
            String decision = Json.str(d, "decision", "");
            if (!decision.equals("approve")
                    && !decision.equals("deny")) {
                sendJson(out, 400, "{\"error\":\"decision "
                    + "must be approve or deny\"}");
                return;
            }
            ProcResult rs = runEcoCli("ghostapprove",
                Arrays.asList("show", id, "--store",
                    approveStoreDir().getAbsolutePath(),
                    "--json"), 60);
            if (rs.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(trimTo(rs.stderr, 300)) + "}");
                return;
            }
            Map<String, Object> rec = Json.obj(Json.parse(
                rs.stdout.trim()));
            if (!"pending".equals(
                    String.valueOf(rec.get("status")))) {
                sendJson(out, 400, "{\"error\":\"that request "
                    + "is no longer pending\"}");
                return;
            }
            ProcResult r = runEcoCli("ghostapprove",
                Arrays.asList(decision, id, "--hash",
                    String.valueOf(rec.get("hash")), "--by",
                    "ghostide-panel", "--store",
                    approveStoreDir().getAbsolutePath(),
                    "--json"), 60);
            if (r.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("GhostApprove refused the "
                        + "decision: " + trimTo(
                            (r.stderr == null ? "" : r.stderr)
                            + (r.stdout == null ? ""
                                : r.stdout), 300)) + "}");
                return;
            }
            boolean executed = false;
            String output = "";
            long code = -1;
            if (decision.equals("approve")) {
                Object content = rec.get("content");
                Object pl = content instanceof Map
                    ? ((Map<?, ?>) content).get("payload")
                    : null;
                Map<?, ?> payload = pl instanceof Map
                    ? (Map<?, ?>) pl : null;
                String kind = payload == null ? ""
                    : String.valueOf(payload.get("kind"));
                if (kind.equals("run")) {
                    output = "Approved and recorded. Commands "
                        + "run on the desktop build - the "
                        + "phone has no shell for the IDE, so "
                        + "this command was NOT executed here.";
                } else if (kind.equals("delete")) {
                    String rel = String.valueOf(
                        payload.get("path"));
                    File t = safe(rel);
                    if (t.isFile()) {
                        t.delete();
                        executed = true;
                        output = "Deleted " + rel;
                    } else {
                        output = "The file no longer exists - "
                            + "nothing was deleted.";
                    }
                } else if (kind.equals("mcp")) {
                    // The phone has the MCP client bundled,
                    // so an approved call executes here too.
                    File cfg = mcpConfigFile();
                    if (cfg == null) {
                        output = "The approved MCP call could "
                            + "not run: no MCP config found.";
                    } else {
                        Object aObj = payload.get("arguments");
                        String aJson = aObj instanceof Map
                            ? jsonWrite(aObj) : "{}";
                        ProcResult mr = runEcoCli("ghostmcp",
                            Arrays.asList("call", "--config",
                                cfg.getAbsolutePath(), "--server",
                                String.valueOf(
                                    payload.get("server")),
                                "--tool",
                                String.valueOf(
                                    payload.get("tool")),
                                "--args", aJson), 50);
                        String mText = mr.stdout == null
                            ? "" : mr.stdout.trim();
                        String mLast = mText;
                        for (String ln : mText.split("\n"))
                            if (ln.trim().startsWith("{"))
                                mLast = ln.trim();
                        try {
                            Map<String, Object> mObj =
                                Json.obj(Json.parse(mLast));
                            if (mObj.get("error") != null) {
                                output = "The approved MCP call "
                                    + "could not run: "
                                    + mObj.get("error");
                            } else {
                                executed = true;
                                output = (Boolean.TRUE.equals(
                                        mObj.get("isError"))
                                        ? "MCP error: "
                                        : "MCP result: ")
                                    + String.valueOf(
                                        mObj.get("text"));
                            }
                        } catch (Exception e) {
                            output = "The approved MCP call "
                                + "could not run: unreadable "
                                + "GhostMCP result.";
                        }
                        if (output.length() > 2000)
                            output = output.substring(
                                output.length() - 2000);
                    }
                } else {
                    output = "Unknown payload kind - nothing "
                        + "was executed.";
                }
            }
            Map<String, Object> result = new HashMap<>();
            result.put("id", id);
            result.put("decision", decision);
            result.put("executed", executed);
            result.put("output", output);
            if (code >= 0) result.put("code", code);
            File rp = new File(new File(workspace, ".ghostide"),
                "approve-results.jsonl");
            rp.getParentFile().mkdirs();
            Map<String, Object> line = new HashMap<>();
            line.put("ts", System.currentTimeMillis() / 1000);
            line.put("id", id);
            line.put("decision", decision);
            line.put("executed", executed);
            line.put("output", output.length() > 500
                ? output.substring(0, 500) : output);
            java.io.FileWriter fw = new java.io.FileWriter(
                rp, true);
            fw.write(jsonWrite(line) + "\n");
            fw.close();
            sendJson(out, jsonWrite(result));
            return;
        }
        if (path.equals("/api/approve/audit")
                && method.equals("GET")) {
            ProcResult r = runEcoCli("ghostapprove",
                Arrays.asList("verify", "--store",
                    approveStoreDir().getAbsolutePath()), 60);
            if (r.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(trimTo(r.stderr, 300)) + "}");
                return;
            }
            String text = ((r.stdout == null ? "" : r.stdout)
                + (r.stderr == null ? "" : r.stderr)).trim();
            if (text.length() > 4000)
                text = text.substring(0, 4000);
            sendJson(out, "{\"output\":" + Json.quote(text)
                + "}");
            return;
        }
        if (path.equals("/api/git/worktrees")
                && method.equals("GET")) {
            ProcResult gr = gitRun(gitArgs("worktree",
                "list", "--porcelain"));
            if (gr.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("git worktree list failed: "
                        + trimTo(gr.stderr, 200)) + "}");
                return;
            }
            StringBuilder sb = new StringBuilder(
                "{\"worktrees\":[");
            boolean first = true;
            String curPath = null, curBranch = "",
                curHead = "";
            List<String[]> trees = new ArrayList<>();
            for (String ln : (gr.stdout == null ? ""
                    : gr.stdout).split("\n")) {
                if (ln.startsWith("worktree ")) {
                    if (curPath != null)
                        trees.add(new String[]{curPath,
                            curBranch, curHead});
                    curPath = ln.substring(9).trim();
                    curBranch = ""; curHead = "";
                } else if (ln.startsWith("HEAD ")
                        && curPath != null) {
                    curHead = ln.substring(5).trim();
                    if (curHead.length() > 12)
                        curHead = curHead.substring(0, 12);
                } else if (ln.startsWith("branch ")
                        && curPath != null) {
                    curBranch = ln.substring(7).trim()
                        .replace("refs/heads/", "");
                } else if (ln.trim().equals("detached")
                        && curPath != null) {
                    curBranch = "(detached)";
                }
            }
            if (curPath != null)
                trees.add(new String[]{curPath, curBranch,
                    curHead});
            for (String[] t : trees) {
                if (!first) sb.append(',');
                first = false;
                sb.append("{\"path\":").append(Json.quote(t[0]))
                    .append(",\"branch\":")
                    .append(Json.quote(t[1]))
                    .append(",\"head\":")
                    .append(Json.quote(t[2])).append('}');
            }
            sb.append("]}");
            sendJson(out, sb.toString());
            return;
        }
        if (path.equals("/api/git/worktree/add")
                && method.equals("POST")) {
            Map<String, Object> d = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String name = Json.str(d, "name", "");
            String branch = Json.str(d, "branch", "");
            if (!name.matches("[A-Za-z0-9._-]+")
                    || name.equals(".") || name.equals("..")) {
                sendJson(out, 400, "{\"error\":\"worktree "
                    + "name may use letters, digits, dot, "
                    + "dash and underscore\"}");
                return;
            }
            File dest = new File(workspace.getParentFile(),
                workspace.getName() + "-" + name);
            if (dest.exists()) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("that worktree path already "
                        + "exists: " + dest.getAbsolutePath())
                    + "}");
                return;
            }
            List<String> wa = new ArrayList<>(
                gitArgs("worktree", "add"));
            if (!branch.isEmpty()) {
                if (!branch.matches("[A-Za-z0-9._/-]+")) {
                    sendJson(out, 400, "{\"error\":\"branch "
                        + "name has unsupported characters\"}");
                    return;
                }
                wa.add("-b");
                wa.add(branch);
            }
            wa.add(dest.getAbsolutePath());
            ProcResult gr = gitRun(wa);
            if (gr.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("git worktree add failed: "
                        + trimTo(gr.stderr == null
                            || gr.stderr.isEmpty()
                            ? gr.stdout : gr.stderr, 300))
                    + "}");
                return;
            }
            sendJson(out, "{\"path\":"
                + Json.quote(dest.getAbsolutePath()) + "}");
            return;
        }
        if (path.equals("/api/git/worktree/remove")
                && method.equals("POST")) {
            Map<String, Object> d = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String target = Json.str(d, "path", "");
            ProcResult gl = gitRun(gitArgs("worktree",
                "list", "--porcelain"));
            boolean known = false;
            for (String ln : (gl.stdout == null ? ""
                    : gl.stdout).split("\n")) {
                if (ln.startsWith("worktree ")
                        && ln.substring(9).trim()
                            .equals(target))
                    known = true;
            }
            if (!known) {
                sendJson(out, 400, "{\"error\":\"that path "
                    + "is not a worktree of this repo\"}");
                return;
            }
            if (target.equals(workspace.getAbsolutePath())) {
                sendJson(out, 400, "{\"error\":\"the main "
                    + "workspace cannot be removed\"}");
                return;
            }
            ProcResult gr = gitRun(gitArgs("worktree",
                "remove", target));
            if (gr.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("git worktree remove "
                        + "failed: " + trimTo(gr.stderr == null
                            || gr.stderr.isEmpty()
                            ? gr.stdout : gr.stderr, 300))
                    + "}");
                return;
            }
            sendJson(out, "{\"ok\":true}");
            return;
        }
        sendJson(out, 404, "{\"error\":\"unknown queue "
            + "route\"}");
    }

    private void handleEco(String path, String method, byte[] body,
            java.io.OutputStream out) throws Exception {
        if (path.equals("/api/eco/info")) {
            // I18: bundle readout for Settings, from the
            // extracted manifest + the generation stamp.
            String gen = "unknown";
            int nTools = 0;
            long nBytes = 0;
            if (ensureEco()) {
                File ed = ecoDir();
                String[] names = ed.list();
                if (names != null)
                    for (String nm : names)
                        if (nm.startsWith(".ready-"))
                            gen = nm.substring(".ready-"
                                .length());
                try {
                    File mf = new File(ed,
                        "eco-manifest.json");
                    if (mf.isFile()) {
                        Map<String, Object> mObj =
                            Json.obj(Json.parse(readFile(mf)));
                        nTools = mObj.size();
                        for (Object v : mObj.values()) {
                            Map<String, Object> tInfo =
                                Json.obj(v);
                            nBytes += Json.num(tInfo,
                                "bytes", 0);
                        }
                    }
                } catch (Exception ignored) {}
            }
            sendJson(out, "{\"generation\":"
                + Json.quote(gen) + ",\"tools\":" + nTools
                + ",\"bytes\":" + nBytes + "}");
            return;
        }
        if (path.equals("/api/eco/tools")) {
            // Test counts ride in eco-manifest.json (written
            // by the bundle gate via build.sh).
            Map<String, Integer> ecoTests = new HashMap<>();
            if (ensureEco()) {
                try {
                    File ecoMf = new File(ecoDir(),
                        "eco-manifest.json");
                    if (ecoMf.isFile()) {
                        Map<String, Object> ecoMfObj =
                            Json.obj(Json.parse(readFile(ecoMf)));
                        for (Map.Entry<String, Object> e
                                : ecoMfObj.entrySet()) {
                            Map<String, Object> ecoInfo =
                                Json.obj(e.getValue());
                            ecoTests.put(e.getKey(),
                                Json.num(ecoInfo, "tests", 0));
                        }
                    }
                } catch (Exception ignored) {}
            }
            StringBuilder sb = new StringBuilder("{\"tools\":[");
            for (int i = 0; i < ECO_CATALOG.length; i++) {
                String[] t = ECO_CATALOG[i];
                String state;
                if (ECO_BUNDLED.contains(t[0])) state = "bundled";
                else if (t[0].equals("ghostslice")) state = "native";
                else state = "listed";
                boolean ecoRun = t[0].equals("ghostindex")
                    || t[0].equals("ghostdeps");
                if (i > 0) sb.append(',');
                sb.append("{\"id\":").append(Json.quote(t[0]))
                  .append(",\"name\":").append(Json.quote(t[1]))
                  .append(",\"goal\":").append(Json.quote(t[2]))
                  .append(",\"blurb\":").append(Json.quote(t[3]))
                  .append(",\"state\":").append(Json.quote(state))
                  .append(",\"runnable\":").append(ecoRun);
                Integer ecoT = ecoTests.get(t[0]);
                if (ecoT != null && ecoT > 0)
                    sb.append(",\"tests\":").append(ecoT.intValue());
                sb.append('}');
            }
            sb.append("]}");
            sendJson(out, sb.toString());
            return;
        }
        if (path.equals("/api/eco/run") && method.equals("POST")) {
            Map<String, Object> ecoReq = Json.obj(Json.parse(
                new String(body, "UTF-8")));
            String ecoTool = Json.str(ecoReq, "tool", "");
            if (!ecoTool.equals("ghostindex")
                    && !ecoTool.equals("ghostdeps")) {
                boolean ecoKnown = false;
                for (String[] t : ECO_CATALOG)
                    if (t[0].equals(ecoTool)) ecoKnown = true;
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(ecoKnown
                        ? "that tool has no in-IDE runner yet - "
                          + "it lands with its roadmap goal"
                        : "unknown tool") + "}");
                return;
            }
            if (!ensurePythonHome() || !ensureEco()) {
                sendJson(out, 400, "{\"error\":\"the bundled "
                    + "Python tools could not be prepared\"}");
                return;
            }
            Map<String, String> ecoEnv = pythonEnv();
            ecoEnv.put("PYTHONPATH",
                ctx.getApplicationInfo().nativeLibraryDir + ":"
                + ecoDir().getAbsolutePath());
            List<List<String>> ecoCmds = new ArrayList<>();
            if (ecoTool.equals("ghostindex")) {
                File ecoDbDir = new File(workspace, ".ghostide");
                ecoDbDir.mkdirs();
                ecoEnv.put("GHOSTINDEX_DB",
                    new File(ecoDbDir, "ghostindex.db")
                        .getAbsolutePath());
                ecoCmds.add(Arrays.asList(pythonBin(), "-m",
                    "ghostindex", "index",
                    workspace.getAbsolutePath()));
                ecoCmds.add(Arrays.asList(pythonBin(), "-m",
                    "ghostindex", "stats"));
            } else {
                ecoCmds.add(Arrays.asList(pythonBin(), "-m",
                    "ghostdeps", "pack",
                    workspace.getAbsolutePath()));
            }
            StringBuilder ecoOut = new StringBuilder();
            for (List<String> ecoCmd : ecoCmds) {
                ProcResult ecoR = runProcess(ecoCmd, workspace,
                    120, ecoEnv);
                String ecoText = (ecoR.stdout == null ? ""
                    : ecoR.stdout) + (ecoR.stderr == null ? ""
                    : ecoR.stderr);
                if (ecoR.code == 2 || ecoR.code < 0) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote("the tool could not run: "
                            + ecoText.trim().substring(0, Math.min(
                                300, ecoText.trim().length())))
                        + "}");
                    return;
                }
                if (ecoOut.length() > 0) ecoOut.append('\n');
                ecoOut.append(ecoText.strip());
            }
            String ecoFinal = ecoOut.toString();
            if (ecoFinal.length() > 60000)
                ecoFinal = ecoFinal.substring(0, 60000);
            sendJson(out, "{\"ok\":true,\"output\":"
                + Json.quote(ecoFinal) + "}");
            return;
        }
        if (path.equals("/api/eco/toolrun") && method.equals("POST")) {
            // Track B: single-shot report runners for the
            // bundled tools beyond the E1 proof pair. Each
            // wired tool maps to the one CLI verb that prints
            // (or, for GhostLogs, writes) its own workspace
            // report - the same verbs as the desktop's
            // eco_toolrun. File-level tools (ghostlogs,
            // ghostdata, ghostschema) take the request's
            // workspace-contained file. Every wired tool uses
            // exit 2 for "could not run"; exit 1 is a normal
            // findings-present result for ghostenv,
            // ghostledger, ghostmcpdoctor and ghostexposure.
            Map<String, Object> trReq = Json.obj(Json.parse(
                new String(body, "UTF-8")));
            String trTool = Json.str(trReq, "tool", "");
            String trRel = Json.str(trReq, "path", "");
            java.util.Set<String> trWired =
                new java.util.HashSet<>(Arrays.asList(
                    "ghostenv", "ghostlogs", "ghostdata",
                    "ghostschema", "ghostledger", "ghostmcpdoctor",
                    "ghostconsole", "ghostreplay", "ghostexposure"));
            if (!trWired.contains(trTool)) {
                boolean trKnown = false;
                for (String[] t : ECO_CATALOG)
                    if (t[0].equals(trTool)) trKnown = true;
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(trKnown
                        ? "that tool has no in-IDE runner yet - "
                          + "it lands with its roadmap goal"
                        : "unknown tool") + "}");
                return;
            }
            boolean trNeedsFile = trTool.equals("ghostlogs")
                || trTool.equals("ghostdata")
                || trTool.equals("ghostschema");
            File trTarget = null;
            if (trNeedsFile) {
                if (trRel.isEmpty()) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote(trTool + " inspects one "
                            + "file - pass the workspace path "
                            + "of the file to inspect") + "}");
                    return;
                }
                trTarget = new File(workspace, trRel);
                if (!PathCheck.inside(workspace, trTarget)
                        || !trTarget.isFile()) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote("file not found in the "
                            + "workspace: " + trRel) + "}");
                    return;
                }
            }
            if (!ensurePythonHome() || !ensureEco()) {
                sendJson(out, 400, "{\"error\":\"the bundled "
                    + "Python tools could not be prepared\"}");
                return;
            }
            Map<String, String> trEnv = pythonEnv();
            trEnv.put("PYTHONPATH",
                ctx.getApplicationInfo().nativeLibraryDir + ":"
                + ecoDir().getAbsolutePath());
            List<String> trCmd = new ArrayList<>();
            trCmd.add(pythonBin());
            trCmd.add("-m");
            trCmd.add(trTool);
            File trPackDir = null;
            if (trTool.equals("ghostenv")) {
                trCmd.add("check");
                trCmd.add(workspace.getAbsolutePath());
            } else if (trTool.equals("ghostlogs")) {
                // pack writes INCIDENT.md + manifest.json
                // into a directory; the incident file is the
                // report text.
                trPackDir = new File(new File(workspace,
                    ".ghostide"), "ghostlogs-pack");
                trCmd.add("pack");
                trCmd.add(trTarget.getAbsolutePath());
                trCmd.add("-o");
                trCmd.add(trPackDir.getAbsolutePath());
            } else if (trTool.equals("ghostdata")) {
                trCmd.add("schema");
                trCmd.add(trTarget.getAbsolutePath());
            } else if (trTool.equals("ghostschema")) {
                trCmd.add("inspect");
                trCmd.add(trTarget.getAbsolutePath());
            } else if (trTool.equals("ghostledger")) {
                // summary reads ./.ghostledger.jsonl, so the
                // run's cwd (the workspace) is the scope.
                trCmd.add("summary");
            } else if (trTool.equals("ghostmcpdoctor")) {
                // scan audits MCP client configs in their
                // default locations (home-level plus this
                // project's own .mcp.json / mcp.json, since
                // cwd is the workspace); --no-report keeps it
                // to the printed summary instead of writing
                // report files into the workspace.
                trCmd.add("scan");
                trCmd.add("--no-report");
            } else if (trTool.equals("ghostconsole")) {
                trCmd.add("summary");
                trCmd.add(workspace.getAbsolutePath());
            } else if (trTool.equals("ghostreplay")) {
                trCmd.add("trend");
                trCmd.add(workspace.getAbsolutePath());
            } else { // ghostexposure: built-in starter pack
                trCmd.add("scan");
                trCmd.add(workspace.getAbsolutePath());
            }
            ProcResult trR = runProcess(trCmd, workspace, 120,
                trEnv);
            String trText = (trR.stdout == null ? "" : trR.stdout)
                + (trR.stderr == null ? "" : trR.stderr);
            if (trR.code == 2 || trR.code < 0) {
                String trTrim = trText.trim();
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the tool could not run: "
                        + trTrim.substring(0, Math.min(300,
                            trTrim.length()))) + "}");
                return;
            }
            String trFinal = trText.strip();
            if (trPackDir != null) {
                File trIncident = new File(trPackDir,
                    "INCIDENT.md");
                if (trIncident.isFile()) {
                    try {
                        trFinal = readFile(trIncident);
                    } catch (Exception ignored) {}
                }
            }
            if (trFinal.length() > 60000)
                trFinal = trFinal.substring(0, 60000);
            sendJson(out, "{\"ok\":true,\"output\":"
                + Json.quote(trFinal) + "}");
            return;
        }
        if (path.equals("/api/eco/search") && method.equals("POST")) {
            // Roadmap ECO E3: GhostIndex search in the find
            // panel. (Re)builds the workspace FTS5 index with
            // the bundled tool itself, then runs the tool's own
            // search and returns its JSON untouched, so the
            // panel's excerpts are the CLI's excerpts. Exit 1
            // from the search is a normal "no matches" (its
            // JSON still parses); exit 2 is "could not run".
            Map<String, Object> sReq = Json.obj(Json.parse(
                new String(body, "UTF-8")));
            String sQuery = Json.str(sReq, "query", "").trim();
            if (sQuery.isEmpty()) {
                sendJson(out, 400, "{\"error\":\"type something "
                    + "to search for\"}");
                return;
            }
            int sLimit = Json.num(sReq, "limit", 10);
            if (sLimit < 1) sLimit = 1;
            if (sLimit > 50) sLimit = 50;
            int sTokens = Json.num(sReq, "max_tokens", 2000);
            if (sTokens < 200) sTokens = 200;
            if (sTokens > 20000) sTokens = 20000;
            if (!ensurePythonHome() || !ensureEco()) {
                sendJson(out, 400, "{\"error\":\"the bundled "
                    + "Python tools could not be prepared\"}");
                return;
            }
            File sDbDir = new File(workspace, ".ghostide");
            sDbDir.mkdirs();
            File sDb = new File(sDbDir, "ghostindex.db");
            Map<String, String> sEnv = pythonEnv();
            sEnv.put("PYTHONPATH",
                ctx.getApplicationInfo().nativeLibraryDir + ":"
                + ecoDir().getAbsolutePath());
            sEnv.put("GHOSTINDEX_DB", sDb.getAbsolutePath());
            ProcResult sIdx = runProcess(Arrays.asList(
                pythonBin(), "-m", "ghostindex", "index",
                workspace.getAbsolutePath(), "--db",
                sDb.getAbsolutePath()), workspace, 120, sEnv);
            if (sIdx.code == 2 || sIdx.code < 0) {
                String sText = (sIdx.stdout == null ? ""
                    : sIdx.stdout) + (sIdx.stderr == null ? ""
                    : sIdx.stderr);
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the tool could not run: "
                        + sText.trim().substring(0, Math.min(
                            300, sText.trim().length())))
                    + "}");
                return;
            }
            ProcResult sR = runProcess(Arrays.asList(
                pythonBin(), "-m", "ghostindex", "search", sQuery,
                "--db", sDb.getAbsolutePath(), "--root",
                workspace.getAbsolutePath(), "--json", "--limit",
                String.valueOf(sLimit), "--max-tokens",
                String.valueOf(sTokens), "--context", "3"),
                workspace, 120, sEnv);
            if (sR.code == 2 || sR.code < 0) {
                String sText = (sR.stdout == null ? ""
                    : sR.stdout) + (sR.stderr == null ? ""
                    : sR.stderr);
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the tool could not run: "
                        + sText.trim().substring(0, Math.min(
                            300, sText.trim().length())))
                    + "}");
                return;
            }
            String sJson = sR.stdout == null ? ""
                : sR.stdout.trim();
            boolean sValid = sJson.startsWith("{");
            if (sValid) {
                try {
                    Json.obj(Json.parse(sJson));
                } catch (Exception sBad) {
                    sValid = false;
                }
            }
            if (!sValid) {
                sendJson(out, 400, "{\"error\":\"the tool's "
                    + "search output could not be read\"}");
                return;
            }
            sendJson(out, "{\"ok\":true,"
                + sJson.substring(1));
            return;
        }
        if (path.equals("/api/eco/prime") && method.equals("POST")) {
            // Roadmap ECO E4: the "Prime this project" chat
            // action. Builds a starter bundle for the
            // workspace with the bundled GhostPrimer tool
            // itself, verifies it with the tool's own check,
            // and returns the verdict plus PRIMER.md so the
            // frontend can open a new chat with the bundle
            // as its first context. Check exit codes: 0
            // pass, 1 fail, 2 could not check - all three
            // are verdicts carried in its JSON report, not
            // transport errors; build exit 2 = could not
            // build at all.
            if (!ensurePythonHome() || !ensureEco()) {
                sendJson(out, 400, "{\"error\":\"the bundled "
                    + "Python tools could not be prepared\"}");
                return;
            }
            File pDir = new File(workspace, ".ghostide/primer");
            pDir.mkdirs();
            Map<String, String> pEnv = pythonEnv();
            pEnv.put("PYTHONPATH",
                ctx.getApplicationInfo().nativeLibraryDir + ":"
                + ecoDir().getAbsolutePath());
            ProcResult pB = runProcess(Arrays.asList(
                pythonBin(), "-m", "ghostprimer", "build",
                workspace.getAbsolutePath(), "-o",
                pDir.getAbsolutePath()), workspace, 120, pEnv);
            if (pB.code != 0) {
                String pText = (pB.stdout == null ? ""
                    : pB.stdout) + (pB.stderr == null ? ""
                    : pB.stderr);
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the tool could not run: "
                        + pText.trim().substring(0, Math.min(
                            300, pText.trim().length())))
                    + "}");
                return;
            }
            ProcResult pC = runProcess(Arrays.asList(
                pythonBin(), "-m", "ghostprimer", "check",
                pDir.getAbsolutePath()), workspace, 120, pEnv);
            String pJson = pC.stdout == null ? ""
                : pC.stdout.trim();
            boolean pValid = pJson.startsWith("{");
            if (pValid) {
                try {
                    Json.obj(Json.parse(pJson));
                } catch (Exception pBad) {
                    pValid = false;
                }
            }
            if (!pValid) {
                sendJson(out, 400, "{\"error\":\"the tool's "
                    + "check output could not be read\"}");
                return;
            }
            String pMd;
            try {
                pMd = readFile(new File(pDir, "PRIMER.md"));
            } catch (Exception pRead) {
                sendJson(out, 400, "{\"error\":\"the bundle "
                    + "was built but PRIMER.md could not be "
                    + "read\"}");
                return;
            }
            sendJson(out, "{\"ok\":true,\"check_code\":"
                + pC.code + ",\"check\":" + pJson
                + ",\"primer\":" + Json.quote(pMd)
                + ",\"bundle\":\".ghostide/primer\"}");
            return;
        }
        if (path.equals("/api/eco/handoff") && method.equals("POST")) {
            // Roadmap ECO E4: the "Draft handoff" chat
            // action. Builds a handoff pack for the
            // workspace with the bundled GhostHandoff tool
            // itself and returns HANDOFF.md for display.
            // The tool is propose-only and read-only on the
            // project (never commits, pushes, sends, edits,
            // or runs project code); the pack lands in
            // .ghostide/handoff and goes nowhere else.
            // --force lets a fresh draft replace the
            // previous one in that same output dir. Exit 2
            // = could not build. The bundled git is put on
            // PATH so the tool finds it, exactly as the
            // IDE's own git panel runs it.
            if (!ensurePythonHome() || !ensureEco()) {
                sendJson(out, 400, "{\"error\":\"the bundled "
                    + "Python tools could not be prepared\"}");
                return;
            }
            File hDir = new File(workspace, ".ghostide/handoff");
            hDir.mkdirs();
            Map<String, String> hEnv = pythonEnv();
            hEnv.put("PYTHONPATH",
                ctx.getApplicationInfo().nativeLibraryDir + ":"
                + ecoDir().getAbsolutePath());
            if (ensureGitAssets()) {
                hEnv.putAll(gitEnv());
                String hPath = System.getenv("PATH");
                hEnv.put("PATH", gitExecDir().getAbsolutePath()
                    + ":" + (hPath == null
                        ? "/system/bin:/system/xbin" : hPath));
            }
            ProcResult hR = runProcess(Arrays.asList(
                pythonBin(), "-m", "ghosthandoff", "pack",
                workspace.getAbsolutePath(), "-o",
                hDir.getAbsolutePath(), "--force"),
                workspace, 120, hEnv);
            if (hR.code != 0) {
                String hText = (hR.stdout == null ? ""
                    : hR.stdout) + (hR.stderr == null ? ""
                    : hR.stderr);
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the tool could not run: "
                        + hText.trim().substring(0, Math.min(
                            300, hText.trim().length())))
                    + "}");
                return;
            }
            String hMd;
            try {
                hMd = readFile(new File(hDir, "HANDOFF.md"));
            } catch (Exception hRead) {
                sendJson(out, 400, "{\"error\":\"the pack "
                    + "was built but HANDOFF.md could not be "
                    + "read\"}");
                return;
            }
            sendJson(out, "{\"ok\":true,\"handoff\":"
                + Json.quote(hMd)
                + ",\"pack\":\".ghostide/handoff\"}");
            return;
        }
        if (path.equals("/api/eco/atlas") && method.equals("POST")) {
            // Roadmap ECO E5: the Atlas view of the repo
            // map. Runs the bundled GhostAtlas tool itself
            // (`scan`, which prints the atlas data as JSON
            // and writes no artifacts) and returns its JSON
            // untouched, so the map the IDE draws is the
            // tool's map. Atlas is built on GhostSlice data;
            // both packages sit side by side in the eco dir
            // on PYTHONPATH. The bundled git is bridged
            // exactly like the handoff branch, for the
            // tool's git-activity section; without it the
            // tool reports git unavailable, never fakes it.
            if (!ensurePythonHome() || !ensureEco()) {
                sendJson(out, 400, "{\"error\":\"the bundled "
                    + "Python tools could not be prepared\"}");
                return;
            }
            Map<String, String> aEnv = pythonEnv();
            aEnv.put("PYTHONPATH",
                ctx.getApplicationInfo().nativeLibraryDir + ":"
                + ecoDir().getAbsolutePath());
            if (ensureGitAssets()) {
                aEnv.putAll(gitEnv());
                String aPath = System.getenv("PATH");
                aEnv.put("PATH", gitExecDir().getAbsolutePath()
                    + ":" + (aPath == null
                        ? "/system/bin:/system/xbin" : aPath));
            }
            ProcResult aR = runProcess(Arrays.asList(
                pythonBin(), "-m", "ghostatlas", "scan",
                workspace.getAbsolutePath()),
                workspace, 120, aEnv);
            if (aR.code != 0) {
                String aText = (aR.stdout == null ? ""
                    : aR.stdout) + (aR.stderr == null ? ""
                    : aR.stderr);
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the tool could not run: "
                        + aText.trim().substring(0, Math.min(
                            300, aText.trim().length())))
                    + "}");
                return;
            }
            String aJson = aR.stdout == null ? ""
                : aR.stdout.trim();
            boolean aValid = aJson.startsWith("{");
            if (aValid) {
                try {
                    Json.obj(Json.parse(aJson));
                } catch (Exception aBad) {
                    aValid = false;
                }
            }
            if (!aValid) {
                sendJson(out, 400, "{\"error\":\"the tool's "
                    + "scan output could not be read\"}");
                return;
            }
            sendJson(out, "{\"ok\":true,"
                + aJson.substring(1));
            return;
        }
        if (path.equals("/api/eco/recall") && method.equals("POST")) {
            // Roadmap ECO E5: chat Recall of the project's
            // memory. Runs the bundled GhostRecall tool
            // itself. With a task: `recall --json` (the
            // tool's ranked selection, returned untouched -
            // items, order, scores and its estimated token
            // costs are the CLI's). Without: `scan --json`
            // (every item by estimated cost). With
            // context=true: `bundle --task <task> --fit
            // <budget>` into .ghostide/recall, and PROMPT.md
            // (the tool's own merged export of the selected
            // memory) comes back as the context text. Token
            // counts are the tool's estimates everywhere.
            // The bundled git is bridged like the handoff
            // branch, for the tool's git-history items;
            // without it the tool simply has no history
            // items, exactly as on a desktop without git.
            Map<String, Object> rReq = Json.obj(Json.parse(
                new String(body, "UTF-8")));
            String rTask = Json.str(rReq, "task", "").trim();
            int rBudget = Json.num(rReq, "budget", 6000);
            if (rBudget < 200) rBudget = 200;
            if (rBudget > 50000) rBudget = 50000;
            Object rCtxObj = rReq.get("context");
            boolean rWantCtx = rCtxObj instanceof Boolean
                && (Boolean) rCtxObj;
            if (!ensurePythonHome() || !ensureEco()) {
                sendJson(out, 400, "{\"error\":\"the bundled "
                    + "Python tools could not be prepared\"}");
                return;
            }
            Map<String, String> rEnv = pythonEnv();
            rEnv.put("PYTHONPATH",
                ctx.getApplicationInfo().nativeLibraryDir + ":"
                + ecoDir().getAbsolutePath());
            if (ensureGitAssets()) {
                rEnv.putAll(gitEnv());
                String rPath = System.getenv("PATH");
                rEnv.put("PATH", gitExecDir().getAbsolutePath()
                    + ":" + (rPath == null
                        ? "/system/bin:/system/xbin" : rPath));
            }
            if (rWantCtx) {
                File rcDir = new File(workspace,
                    ".ghostide/recall");
                rcDir.mkdirs();
                ProcResult rcR = runProcess(Arrays.asList(
                    pythonBin(), "-m", "ghostrecall", "bundle",
                    workspace.getAbsolutePath(), "--task",
                    rTask, "--fit", String.valueOf(rBudget),
                    "-o", rcDir.getAbsolutePath()),
                    workspace, 120, rEnv);
                if (rcR.code != 0) {
                    String rcText = (rcR.stdout == null ? ""
                        : rcR.stdout) + (rcR.stderr == null ? ""
                        : rcR.stderr);
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote("the tool could not run: "
                            + rcText.trim().substring(0,
                                Math.min(300,
                                    rcText.trim().length())))
                        + "}");
                    return;
                }
                String rcPrompt;
                try {
                    rcPrompt = readFile(new File(rcDir,
                        "PROMPT.md"));
                } catch (Exception rcRead) {
                    sendJson(out, 400, "{\"error\":\"the "
                        + "bundle was built but its PROMPT.md "
                        + "could not be read\"}");
                    return;
                }
                String rcTotals = null;
                File rcMf = new File(rcDir, "manifest.json");
                if (rcMf.isFile()) {
                    try {
                        rcTotals = ecoTotalsJson(
                            readFile(rcMf));
                    } catch (Exception ignored) {}
                }
                sendJson(out, "{\"ok\":true,\"mode\":\"context\""
                    + ",\"context\":" + Json.quote(rcPrompt)
                    + ",\"totals\":"
                    + (rcTotals == null ? "null" : rcTotals)
                    + ",\"bundle\":\".ghostide/recall\"}");
                return;
            }
            boolean rScan = rTask.isEmpty();
            List<String> rCmd = new ArrayList<>(Arrays.asList(
                pythonBin(), "-m", "ghostrecall"));
            if (rScan) {
                rCmd.add("scan");
                rCmd.add(workspace.getAbsolutePath());
                rCmd.add("--json");
            } else {
                rCmd.add("recall");
                rCmd.add(workspace.getAbsolutePath());
                rCmd.add("--task");
                rCmd.add(rTask);
                rCmd.add("--json");
            }
            ProcResult rR = runProcess(rCmd, workspace, 120,
                rEnv);
            if (rR.code != 0) {
                String rText = (rR.stdout == null ? ""
                    : rR.stdout) + (rR.stderr == null ? ""
                    : rR.stderr);
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the tool could not run: "
                        + rText.trim().substring(0, Math.min(
                            300, rText.trim().length())))
                    + "}");
                return;
            }
            String rJson = rR.stdout == null ? ""
                : rR.stdout.trim();
            if (rScan) {
                boolean rValid = rJson.startsWith("[");
                if (rValid) {
                    try {
                        Json.arr(Json.parse(rJson));
                    } catch (Exception rBad) {
                        rValid = false;
                    }
                }
                if (!rValid) {
                    sendJson(out, 400, "{\"error\":\"the "
                        + "tool's scan output could not be "
                        + "read\"}");
                    return;
                }
                sendJson(out, "{\"ok\":true,\"mode\":\"scan\""
                    + ",\"items\":" + rJson + "}");
                return;
            }
            boolean rValid = rJson.startsWith("{");
            if (rValid) {
                try {
                    Json.obj(Json.parse(rJson));
                } catch (Exception rBad) {
                    rValid = false;
                }
            }
            if (!rValid) {
                sendJson(out, 400, "{\"error\":\"the tool's "
                    + "recall output could not be read\"}");
                return;
            }
            sendJson(out, "{\"ok\":true,\"mode\":\"recall\""
                + ",\"task\":" + Json.quote(rTask) + ","
                + rJson.substring(1));
            return;
        }
        if (path.equals("/api/eco/convert") && method.equals("POST")) {
            // Roadmap ECO E6: export the current slice to
            // another agent format with the bundled
            // GhostConvert tool itself. The slice is
            // materialised as a GhostSlice bundle at
            // .ghostide/slice by the bundled GhostSlice's own
            // export (temp dir first, then moved in, so the
            // bundle never scans itself; a "*" .gitignore in
            // the IDE's own .ghostide state dir keeps later
            // slices from folding IDE artifacts in). Then
            // `ghostconvert convert <bundle> --to <target>
            // -o .ghostide/convert/<target> --force`, and
            // the output is checked with the tool's own
            // `verify`. The response carries the artifacts
            // plus LOSSES.md per format, so losses are named
            // in the UI. The source bundle is read-only for
            // the tool. Convert exit 2 = could not run;
            // verify exit 1 = mismatch.
            Map<String, Object> cReq = Json.obj(Json.parse(
                new String(body, "UTF-8")));
            String cTarget = Json.str(cReq, "target", "agents")
                .trim().toLowerCase();
            boolean cAll = cTarget.equals("all");
            if (!cAll && !cTarget.equals("agents")
                    && !cTarget.equals("cursor")
                    && !cTarget.equals("copilot")
                    && !cTarget.equals("generic")) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("unknown export target: "
                        + cTarget) + "}");
                return;
            }
            String cMode = Json.str(cReq, "mode", "signatures");
            if (!cMode.equals("signatures")
                    && !cMode.equals("full")
                    && !cMode.equals("interfaces")
                    && !cMode.equals("structure")
                    && !cMode.equals("headings")
                    && !cMode.equals("strip-tests"))
                cMode = "signatures";
            int cBudget = Json.num(cReq, "budget", 6000);
            if (cBudget < 500) cBudget = 500;
            if (cBudget > 200000) cBudget = 200000;
            Object cReuseObj = cReq.get("reuse_bundle");
            boolean cReuse = cReuseObj instanceof Boolean
                && (Boolean) cReuseObj;
            if (!ensurePythonHome() || !ensureEco()) {
                sendJson(out, 400, "{\"error\":\"the bundled "
                    + "Python tools could not be prepared\"}");
                return;
            }
            Map<String, String> cEnv = pythonEnv();
            cEnv.put("PYTHONPATH",
                ctx.getApplicationInfo().nativeLibraryDir + ":"
                + ecoDir().getAbsolutePath());
            File cState = new File(workspace, ".ghostide");
            cState.mkdirs();
            File cBundle = new File(cState, "slice");
            File cManifest = new File(cBundle, "manifest.json");
            boolean cReused = false;
            int cFiles = 0, cTokens = 0, cOrigTokens = 0;
            boolean cFitted = true;
            if (cReuse && cManifest.isFile()) {
                cReused = true;
            } else {
                File cGi = new File(cState, ".gitignore");
                if (!cGi.exists()) {
                    try {
                        FileOutputStream cGo =
                            new FileOutputStream(cGi);
                        cGo.write("*\n".getBytes("UTF-8"));
                        cGo.close();
                    } catch (Exception ignored) {}
                }
                File cTmp = new File(ctx.getCacheDir(),
                    "ghostide-slice-tmp");
                try {
                    if (cTmp.exists()) deleteRecursive(cTmp);
                } catch (Exception ignored) {}
                cTmp.mkdirs();
                ProcResult cX = runProcess(Arrays.asList(
                    pythonBin(), "-m", "ghostslice", "export",
                    workspace.getAbsolutePath(), "-o",
                    cTmp.getAbsolutePath(), "--mode", cMode,
                    "--fit", String.valueOf(cBudget)),
                    workspace, 180, cEnv);
                File cTmpMf = new File(cTmp, "manifest.json");
                if (!cTmpMf.isFile()) {
                    String cText = (cX.stdout == null ? ""
                        : cX.stdout) + (cX.stderr == null ? ""
                        : cX.stderr);
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote("GhostSlice could not "
                            + "build a slice bundle: "
                            + cText.trim().substring(0, Math.min(
                                300, cText.trim().length())))
                        + "}");
                    return;
                }
                try {
                    if (cBundle.exists())
                        deleteRecursive(cBundle);
                    copyEcoTree(cTmp, cBundle);
                    deleteRecursive(cTmp);
                } catch (Exception cCopy) {
                    sendJson(out, 400, "{\"error\":"
                        + Json.quote("the slice bundle could "
                            + "not be stored: " + msg(cCopy))
                        + "}");
                    return;
                }
            }
            try {
                Map<String, Object> cMfObj = Json.obj(
                    Json.parse(readFile(cManifest)));
                cFiles = Json.arr(cMfObj.get("files")).size();
                cTokens = Json.num(cMfObj,
                    "total_sliced_tokens", 0);
                cOrigTokens = Json.num(cMfObj,
                    "total_original_tokens", 0);
                Map<String, Object> cFit = Json.obj(
                    cMfObj.get("fit"));
                Object cFitV = cFit.get("fitted");
                if (cFitV instanceof Boolean)
                    cFitted = (Boolean) cFitV;
            } catch (Exception ignored) {}
            if (cFiles == 0) {
                sendJson(out, 400, "{\"error\":\"the current "
                    + "slice is empty - there is nothing to "
                    + "convert\"}");
                return;
            }
            File cOutBase = new File(cState,
                "convert/" + cTarget);
            cOutBase.getParentFile().mkdirs();
            ProcResult cC = runProcess(Arrays.asList(
                pythonBin(), "-m", "ghostconvert", "convert",
                cBundle.getAbsolutePath(), "--to", cTarget,
                "-o", cOutBase.getAbsolutePath(), "--force"),
                workspace, 120, cEnv);
            if (cC.code != 0) {
                String cText = (cC.stdout == null ? ""
                    : cC.stdout) + (cC.stderr == null ? ""
                    : cC.stderr);
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the tool could not run: "
                        + cText.trim().substring(0, Math.min(
                            300, cText.trim().length())))
                    + "}");
                return;
            }
            ProcResult cV = runProcess(Arrays.asList(
                pythonBin(), "-m", "ghostconvert", "verify",
                cBundle.getAbsolutePath(),
                cOutBase.getAbsolutePath(), "--to", cTarget),
                workspace, 120, cEnv);
            String cVerifyOut = ((cV.stdout == null ? ""
                : cV.stdout) + (cV.stderr == null ? ""
                : cV.stderr)).trim();
            if (cV.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the converted output did "
                        + "not verify: "
                        + cVerifyOut.substring(0, Math.min(
                            300, cVerifyOut.length())))
                    + "}");
                return;
            }
            String[] cTargets = cAll
                ? new String[]{"agents", "cursor", "copilot",
                    "generic"}
                : new String[]{cTarget};
            StringBuilder cSb = new StringBuilder();
            cSb.append("{\"ok\":true,\"target\":")
                .append(Json.quote(cTarget))
                .append(",\"bundle\":\".ghostide/slice\"")
                .append(",\"slice\":{\"mode\":")
                .append(Json.quote(cMode))
                .append(",\"budget\":").append(cBudget)
                .append(",\"reused\":").append(cReused)
                .append(",\"files\":").append(cFiles)
                .append(",\"tokens\":").append(cTokens)
                .append(",\"originalTokens\":")
                .append(cOrigTokens)
                .append(",\"fitted\":").append(cFitted)
                .append("},\"verify\":{\"code\":0,\"output\":")
                .append(Json.quote(cVerifyOut))
                .append("},\"outputs\":[");
            for (int ci = 0; ci < cTargets.length; ci++) {
                File cTDir = cAll
                    ? new File(cOutBase, cTargets[ci])
                    : cOutBase;
                java.util.List<File> cArtFiles =
                    new ArrayList<>();
                java.util.List<String> cArtRels =
                    new ArrayList<>();
                gatherEcoFiles(cTDir, cTDir, cArtFiles,
                    cArtRels);
                String cLosses = "";
                StringBuilder cNames = new StringBuilder("[");
                boolean cFirstName = true;
                StringBuilder cArts = new StringBuilder("[");
                for (int cj = 0; cj < cArtFiles.size(); cj++) {
                    String cContent;
                    try {
                        cContent = readFile(cArtFiles.get(cj));
                    } catch (Exception cRead) {
                        cContent = "";
                    }
                    if (cArtRels.get(cj).equals("LOSSES.md")) {
                        cLosses = cContent;
                        for (String cLine
                                : cContent.split("\n")) {
                            if (cLine.startsWith("## ")) {
                                if (!cFirstName)
                                    cNames.append(',');
                                cFirstName = false;
                                cNames.append(Json.quote(
                                    cLine.substring(3)
                                        .trim()));
                            }
                        }
                    }
                    if (cj > 0) cArts.append(',');
                    cArts.append("{\"path\":")
                        .append(Json.quote(cArtRels.get(cj)))
                        .append(",\"content\":")
                        .append(Json.quote(cContent))
                        .append('}');
                }
                cNames.append(']');
                cArts.append(']');
                String cRelDir = cTDir.getAbsolutePath()
                    .substring(
                        workspace.getAbsolutePath().length()
                            + 1)
                    .replace(File.separatorChar, '/');
                if (ci > 0) cSb.append(',');
                cSb.append("{\"target\":")
                    .append(Json.quote(cTargets[ci]))
                    .append(",\"dir\":")
                    .append(Json.quote(cRelDir))
                    .append(",\"artifacts\":").append(cArts)
                    .append(",\"losses\":")
                    .append(Json.quote(cLosses))
                    .append(",\"losses_names\":")
                    .append(cNames)
                    .append('}');
            }
            cSb.append("]}");
            sendJson(out, cSb.toString());
            return;
        }
        if (path.equals("/api/eco/studio")
                && method.equals("POST")) {
            // E18/E19: recipes / leads / quoteshot behind
            // the same strict verb allowlist as the desktop.
            Map<String, Object> sd = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String tool = Json.str(sd, "tool", "");
            String verb = Json.str(sd, "verb", "");
            String arg = Json.str(sd, "arg", "");
            File giDir = new File(workspace, ".ghostide");
            giDir.mkdirs();
            try {
                String outText = ecoStudio(tool, verb, arg,
                    giDir);
                sendJson(out, "{\"ok\":true,\"output\":"
                    + Json.quote(outText) + "}");
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote(String.valueOf(
                        e.getMessage())) + "}");
            }
            return;
        }
        if (path.equals("/api/eco/replay/save")
                && method.equals("POST")) {
            // E16: record an agent run's action trail.
            Map<String, Object> sd = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            File dir = new File(new File(workspace,
                ".ghostide"), "replay");
            dir.mkdirs();
            List<Object> clean = new ArrayList<>();
            Object trailObj = sd.get("trail");
            if (trailObj instanceof List) {
                for (Object e : (List<?>) trailObj) {
                    if (clean.size() >= 200) break;
                    if (!(e instanceof Map)) continue;
                    Map<?, ?> em = (Map<?, ?>) e;
                    Map<String, Object> ce =
                        new LinkedHashMap<>();
                    Object st = em.get("step");
                    ce.put("step", st instanceof Number
                        ? ((Number) st).intValue() : 0);
                    ce.put("type", trimTo(
                        String.valueOf(em.get("type")), 40));
                    ce.put("target", trimTo(
                        String.valueOf(em.get("target")), 300));
                    clean.add(ce);
                }
            }
            String task = String.valueOf(sd.get("task"));
            if (task.length() > 500)
                task = task.substring(0, 500);
            java.text.SimpleDateFormat sdf =
                new java.text.SimpleDateFormat(
                    "yyyyMMdd-HHmmss", java.util.Locale.US);
            String stamp = sdf.format(new java.util.Date());
            File rec = new File(dir, "run-" + stamp + ".json");
            int n = 1;
            while (rec.exists()) {
                n++;
                rec = new File(dir, "run-" + stamp + "-"
                    + n + ".json");
            }
            Map<String, Object> recMap = new LinkedHashMap<>();
            recMap.put("task", task);
            recMap.put("saved_at",
                new java.text.SimpleDateFormat(
                    "yyyy-MM-dd'T'HH:mm:ss",
                    java.util.Locale.US).format(
                        new java.util.Date()));
            // Cycle 3 I18: run wall-clock when measured.
            Object elObj = sd.get("elapsed_s");
            if (elObj instanceof Number) {
                int el = ((Number) elObj).intValue();
                if (el >= 0 && el <= 86400)
                    recMap.put("elapsed_s", el);
            }
            recMap.put("trail", clean);
            writeFile(rec, jsonWrite(recMap));
            sendJson(out, "{\"ok\":true,\"id\":"
                + Json.quote(rec.getName()) + ",\"steps\":"
                + clean.size() + "}");
            return;
        }
        if (path.equals("/api/eco/replay/list")
                && method.equals("POST")) {
            File dir = new File(new File(workspace,
                ".ghostide"), "replay");
            StringBuilder sb = new StringBuilder(
                "{\"sessions\":[");
            if (dir.isDirectory()) {
                File[] all = dir.listFiles();
                java.util.List<File> fl =
                    new java.util.ArrayList<>();
                if (all != null) {
                    for (File f0 : all)
                        if (f0.getName().endsWith(".json"))
                            fl.add(f0);
                }
                File[] files = fl.toArray(new File[0]);
                Arrays.sort(files,
                    new java.util.Comparator<File>() {
                        public int compare(File x, File y) {
                            return y.getName().compareTo(
                                x.getName());
                        }
                    });
                if (files != null) {
                    int shown = 0;
                    for (File f : files) {
                        if (shown >= 30) break;
                        try {
                            Map<String, Object> rec =
                                Json.obj(Json.parse(
                                    readFile(f)));
                            Object tr = rec.get("trail");
                            int steps = tr instanceof List
                                ? ((List<?>) tr).size() : 0;
                            if (shown > 0) sb.append(',');
                            shown++;
                            sb.append("{\"id\":")
                                .append(Json.quote(f.getName()))
                                .append(",\"task\":")
                                .append(Json.quote(String.valueOf(
                                    rec.get("task"))))
                                .append(",\"saved_at\":")
                                .append(Json.quote(String.valueOf(
                                    rec.get("saved_at"))))
                                .append(",\"steps\":")
                                .append(steps);
                            Object elL = rec.get("elapsed_s");
                            if (elL instanceof Number)
                                sb.append(",\"elapsed_s\":")
                                    .append(((Number) elL)
                                        .intValue());
                            sb.append('}');
                        } catch (Exception ignored) {}
                    }
                }
            }
            sb.append("]}");
            sendJson(out, sb.toString());
            return;
        }
        if (path.equals("/api/eco/replay/get")
                && method.equals("POST")) {
            Map<String, Object> sd = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String id = Json.str(sd, "id", "");
            if (id.contains("/") || id.contains("\\")
                    || !id.endsWith(".json")) {
                sendJson(out, 400, "{\"error\":\"bad replay "
                    + "id\"}");
                return;
            }
            File f = new File(new File(new File(workspace,
                ".ghostide"), "replay"), id);
            if (!f.isFile()) {
                sendJson(out, 400, "{\"error\":\"no such "
                    + "replay session\"}");
                return;
            }
            sendJson(out, readFile(f));
            return;
        }
        if (path.equals("/api/eco/datapack")
                && method.equals("POST")) {
            // I14: full GhostData pack for a data file.
            Map<String, Object> sd = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String rel = Json.str(sd, "path", "");
            File target = safe(rel);
            if (!target.isFile()) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("not a file in the "
                        + "workspace: " + rel) + "}");
                return;
            }
            String stem = target.getName();
            int dot = stem.lastIndexOf('.');
            if (dot > 0) stem = stem.substring(0, dot);
            stem = stem.replaceAll("[^A-Za-z0-9_.-]", "_");
            if (stem.isEmpty()) stem = "data";
            File giDir = new File(workspace, ".ghostide");
            giDir.mkdirs();
            File outDir = new File(giDir, "data-pack-" + stem);
            ProcResult pr = runEcoCli("ghostdata",
                Arrays.asList("pack",
                    target.getAbsolutePath(), "-o",
                    outDir.getAbsolutePath()), 120);
            String pText = (pr.stdout == null ? "" : pr.stdout)
                + (pr.stderr == null ? "" : pr.stderr);
            if (pr.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("GhostData could not pack "
                        + "it: " + trimTo(pText, 300)) + "}");
                return;
            }
            String bodyOut = pText.trim();
            File prompt = new File(outDir, "PROMPT.md");
            if (prompt.isFile()) {
                try {
                    bodyOut = "Pack built at .ghostide/"
                        + outDir.getName() + "\n\n"
                        + readFile(prompt);
                } catch (Exception ignored) {}
            }
            if (bodyOut.length() > 40000)
                bodyOut = bodyOut.substring(0, 40000);
            sendJson(out, "{\"ok\":true,\"output\":"
                + Json.quote(bodyOut) + "}");
            return;
        }
        if (path.equals("/api/eco/datapacks")
                && method.equals("POST")) {
            // Cycle 2 I13: the packs this workspace holds.
            File giDir = new File(workspace, ".ghostide");
            File[] dirs = giDir.listFiles();
            StringBuilder sb2 = new StringBuilder(
                "{\"packs\":[");
            java.util.List<File> found =
                new java.util.ArrayList<>();
            if (dirs != null) {
                for (File dd : dirs) {
                    if (dd.isDirectory() && dd.getName()
                            .startsWith("data-pack-"))
                        found.add(dd);
                }
            }
            java.util.Collections.sort(found,
                new java.util.Comparator<File>() {
                    @Override public int compare(File a,
                            File b) {
                        return Long.compare(
                            b.lastModified(),
                            a.lastModified());
                    }
                });
            int fi = 0;
            for (File dd : found) {
                int count = 0;
                File[] inner = dd.listFiles();
                java.util.Deque<File> stack =
                    new java.util.ArrayDeque<>();
                if (inner != null)
                    for (File f0 : inner) stack.push(f0);
                while (!stack.isEmpty()) {
                    File cur = stack.pop();
                    if (cur.isFile()) count++;
                    else {
                        File[] sub = cur.listFiles();
                        if (sub != null)
                            for (File f0 : sub)
                                stack.push(f0);
                    }
                }
                if (fi++ > 0) sb2.append(',');
                sb2.append("{\"name\":")
                    .append(Json.quote(dd.getName()))
                    .append(",\"files\":").append(count)
                    .append(",\"mtime\":")
                    .append(dd.lastModified() / 1000)
                    .append("}");
            }
            sb2.append("]}");
            sendJson(out, sb2.toString());
            return;
        }
        if (path.equals("/api/eco/datapack/delete")
                && method.equals("POST")) {
            // Cycle 2 I13: remove one pack; the name is
            // pinned to the data-pack- namespace inside
            // .ghostide, nothing else can be named.
            Map<String, Object> dd2 = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String name = Json.str(dd2, "name", "");
            if (!name.matches("data-pack-[A-Za-z0-9_.-]+")
                    || name.contains("..")) {
                sendJson(out, 400, "{\"error\":\"not a "
                    + "pack name\"}");
                return;
            }
            File target = new File(
                new File(workspace, ".ghostide"), name);
            if (!target.isDirectory()) {
                sendJson(out, 400, "{\"error\":\"no such "
                    + "pack\"}");
                return;
            }
            deleteRecursive(target);
            sendJson(out, "{\"ok\":true}");
            return;
        }
        if (path.equals("/api/eco/datapack/view")
                && method.equals("POST")) {
            // Cycle 3 I4: read a pack's prompt summary;
            // same namespace pin as delete.
            Map<String, Object> vd = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String vname = Json.str(vd, "name", "");
            if (!vname.matches("data-pack-[A-Za-z0-9_.-]+")
                    || vname.contains("..")) {
                sendJson(out, 400, "{\"error\":\"not a "
                    + "pack name\"}");
                return;
            }
            File pack = new File(
                new File(workspace, ".ghostide"), vname);
            if (!pack.isDirectory()) {
                sendJson(out, 400, "{\"error\":\"no such "
                    + "pack\"}");
                return;
            }
            File doc = new File(pack, "PROMPT.md");
            if (!doc.isFile()) {
                doc = null;
                File[] mds = pack.listFiles();
                if (mds != null) {
                    for (File cand : mds) {
                        if (cand.isFile() && cand.getName()
                                .endsWith(".md")) {
                            doc = cand;
                            break;
                        }
                    }
                }
            }
            if (doc == null || !doc.isFile()) {
                sendJson(out, 400, "{\"error\":\"the pack "
                    + "has no readable summary\"}");
                return;
            }
            String text;
            try {
                text = readFile(doc);
            } catch (Exception e) {
                sendJson(out, 400, "{\"error\":\"could "
                    + "not read the pack summary\"}");
                return;
            }
            if (text.length() > 40000)
                text = text.substring(0, 40000);
            sendJson(out, "{\"ok\":true,\"output\":"
                + Json.quote(text) + "}");
            return;
        }
        if (path.equals("/api/eco/board")
                && method.equals("POST")) {
            // E17: GhostConsole's board model for this
            // workspace, returned as-is.
            ProcResult br = runEcoCli("ghostconsole",
                Arrays.asList("summary",
                    workspace.getAbsolutePath(), "--json"),
                120);
            if (br.code != 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("GhostConsole could not "
                        + "run: " + trimTo(
                            (br.stderr == null ? "" : br.stderr)
                            + (br.stdout == null ? ""
                                : br.stdout), 300)) + "}");
                return;
            }
            sendJson(out, br.stdout == null ? "{}"
                : br.stdout.trim());
            return;
        }
        if (path.equals("/api/eco/slicelog")
                && method.equals("POST")) {
            // E13: run output -> GhostLogs incident pack.
            Map<String, Object> sd = Json.obj(Json.parse(
                new String(body, StandardCharsets.UTF_8)));
            String text = Json.str(sd, "text", "");
            if (text.trim().isEmpty()) {
                sendJson(out, 400, "{\"error\":\"nothing to "
                    + "slice - run something first\"}");
                return;
            }
            if (text.length() > 2000000)
                text = text.substring(0, 2000000);
            File giDir = new File(workspace, ".ghostide");
            giDir.mkdirs();
            File logFile = new File(giDir, "run-output.log");
            writeFile(logFile, text);
            File packDir = new File(giDir, "ghostlogs-pack");
            ProcResult lr = runEcoCli("ghostlogs",
                Arrays.asList("pack",
                    logFile.getAbsolutePath(), "-o",
                    packDir.getAbsolutePath()), 120);
            String lText = (lr.stdout == null ? "" : lr.stdout)
                + (lr.stderr == null ? "" : lr.stderr);
            if (lr.code == 2 || lr.code < 0) {
                sendJson(out, 400, "{\"error\":"
                    + Json.quote("the tool could not run: "
                        + trimTo(lText, 300)) + "}");
                return;
            }
            String lFinal = lText.trim();
            File incident = new File(packDir, "INCIDENT.md");
            if (incident.isFile()) {
                try {
                    lFinal = readFile(incident);
                } catch (Exception ignored) {}
            }
            if (lFinal.length() > 60000)
                lFinal = lFinal.substring(0, 60000);
            sendJson(out, "{\"ok\":true,\"output\":"
                + Json.quote(lFinal) + "}");
            return;
        }
        sendJson(out, 400, "{\"error\":\"unknown eco path\"}");
    }

    private String ecoStudioRun(String tool, List<String> argv)
            throws Exception {
        ProcResult r = runEcoCli(tool, argv, 120);
        String text = ((r.stdout == null ? "" : r.stdout)
            + (r.stderr == null ? "" : r.stderr)).trim();
        if (r.code != 0) {
            throw new Exception(text.isEmpty()
                ? tool + " failed"
                : text.substring(0, Math.min(300,
                    text.length())));
        }
        return text;
    }

    private String capText(String s) {
        return s.length() > 40000 ? s.substring(0, 40000) : s;
    }

    private String ecoStudio(String tool, String verb,
            String arg, File giDir) throws Exception {
        if (tool.equals("ghostrecipes")) {
            String lib = new File(workspace, "recipes")
                .getAbsolutePath();
            if (verb.equals("renders")) {
                // Cycle 2 I12: render history, newest first.
                File[] all = giDir.listFiles();
                java.util.List<File> rs =
                    new java.util.ArrayList<>();
                if (all != null) {
                    for (File f : all) {
                        if (f.isFile() && f.getName()
                                .startsWith("recipe-")
                                && f.getName()
                                    .endsWith(".md"))
                            rs.add(f);
                    }
                }
                java.util.Collections.sort(rs,
                    new java.util.Comparator<File>() {
                        @Override public int compare(File a,
                                File b) {
                            return Long.compare(
                                b.lastModified(),
                                a.lastModified());
                        }
                    });
                // Cycle 3 I5: JSON, matching the desktop,
                // so the shelf can offer Open per render.
                StringBuilder rb = new StringBuilder("[");
                int shown = 0;
                for (File f : rs) {
                    if (shown++ >= 20) break;
                    if (shown > 1) rb.append(",");
                    rb.append("{\"name\":")
                        .append(Json.quote(f.getName()))
                        .append(",\"size\":")
                        .append(f.length())
                        .append(",\"mtime\":")
                        .append(f.lastModified() / 1000)
                        .append("}");
                }
                rb.append("]");
                return rb.toString();
            }
            if (verb.equals("list")) {
                return ecoStudioRun(tool, Arrays.asList(
                    "list", "--library", lib, "--json"));
            }
            if (verb.equals("show")
                    || verb.equals("validate")) {
                if (arg.isEmpty())
                    throw new Exception(
                        "a recipe id is required");
                return ecoStudioRun(tool, Arrays.asList(
                    verb, arg, "--library", lib));
            }
            if (verb.equals("render")) {
                if (arg.isEmpty())
                    throw new Exception(
                        "a recipe id is required");
                String slug = arg.replaceAll(
                    "[^A-Za-z0-9_.-]", "_");
                File outF = new File(giDir,
                    "recipe-" + slug + ".md");
                ecoStudioRun(tool, Arrays.asList(
                    "render", arg, "--library", lib, "-o",
                    outF.getAbsolutePath()));
                return "Rendered to .ghostide/"
                    + outF.getName() + "\n\n"
                    + capText(readFile(outF));
            }
            throw new Exception("unknown recipes verb: "
                + verb);
        }
        if (tool.equals("ghostleads")) {
            File store = new File(workspace, "leads.json");
            if (verb.equals("import")) {
                File src = safe(arg);
                if (!src.isFile())
                    throw new Exception(
                        "import source not found: " + arg);
                return ecoStudioRun(tool, Arrays.asList(
                    "import", src.getAbsolutePath(),
                    "--store", store.getAbsolutePath()));
            }
            if (!store.isFile())
                throw new Exception("no leads store yet - "
                    + "import a CSV or JSON list first");
            if (verb.equals("list") || verb.equals("score")) {
                return ecoStudioRun(tool, Arrays.asList(
                    verb, "--store", store.getAbsolutePath(),
                    "--json"));
            }
            if (verb.equals("pack")) {
                if (arg.isEmpty())
                    throw new Exception(
                        "a lead name is required");
                File outDir = new File(giDir, "lead-packs");
                outDir.mkdirs();
                ecoStudioRun(tool, Arrays.asList(
                    "pack", "--store",
                    store.getAbsolutePath(), "--lead", arg,
                    "--out", outDir.getAbsolutePath()));
                File[] allP = outDir.listFiles();
                java.util.List<File> pl =
                    new java.util.ArrayList<>();
                if (allP != null) {
                    for (File f0 : allP)
                        if (f0.getName().endsWith(".md"))
                            pl.add(f0);
                }
                File[] packs = pl.toArray(new File[0]);
                if (packs.length == 0)
                    throw new Exception(
                        "the pack was not written");
                Arrays.sort(packs);
                return "Pack written under "
                    + ".ghostide/lead-packs\n\n" + capText(
                        readFile(packs[packs.length - 1]));
            }
            throw new Exception("unknown leads verb: " + verb);
        }
        if (tool.equals("quoteshot")) {
            File job = safe(arg);
            if (!job.isDirectory())
                throw new Exception(
                    "job folder not found: " + arg);
            if (verb.equals("show") || verb.equals("items")) {
                return ecoStudioRun(tool, Arrays.asList(
                    verb, job.getAbsolutePath()));
            }
            if (verb.equals("render")) {
                ecoStudioRun(tool, Arrays.asList(
                    "render", job.getAbsolutePath(), "--out",
                    job.getAbsolutePath()));
                File txt = new File(job, "quote.txt");
                if (!txt.isFile())
                    throw new Exception(
                        "the quote was not written");
                return "Quote rendered into " + arg
                    + " (quote.html + quote.txt)\n\n"
                    + capText(readFile(txt));
            }
            throw new Exception("unknown quoteshot verb: "
                + verb);
        }
        throw new Exception("unknown studio tool: " + tool);
    }

    // ---- Roadmap G38: classroom view ----
    private void handleClassroom(String path, String method,
            String query, byte[] body,
            java.io.OutputStream out) throws Exception {
        if (path.equals("/api/classroom/info")) {
            sendJson(out, "{\"bound\":\"127.0.0.1\",\"urls\":[],"
                + "\"port\":" + PORT + "}");
            return;
        }
        if (path.equals("/api/classroom/start")
                && method.equals("POST")) {
            java.security.SecureRandom rnd =
                new java.security.SecureRandom();
            csCode = String.format("%04d", rnd.nextInt(10000));
            byte[] hb = new byte[8];
            rnd.nextBytes(hb);
            StringBuilder hex = new StringBuilder();
            for (byte b : hb)
                hex.append(String.format("%02x", b));
            csHost = hex.toString();
            csStateJson = null;
            csNotes.clear();
            sendJson(out, "{\"code\":" + Json.quote(csCode)
                + ",\"host\":" + Json.quote(csHost)
                + ",\"info\":{\"bound\":\"127.0.0.1\","
                + "\"urls\":[],\"port\":" + PORT + "}}");
            return;
        }
        Map<String, Object> d = body == null
            || body.length == 0 ? new java.util.HashMap<>()
            : Json.obj(Json.parse(new String(body,
                StandardCharsets.UTF_8)));
        if (path.equals("/api/classroom/publish")
                && method.equals("POST")) {
            if (csHost == null
                    || !csHost.equals(Json.str(d, "host", ""))) {
                sendJson(out, 403, "{\"error\":\"not the "
                    + "classroom host\"}");
                return;
            }
            Map<String, Object> st = Json.obj(d.get("state"));
            StringBuilder sb = new StringBuilder();
            sb.append("{\"file\":").append(Json.quote(
                Json.str(st, "file", "")));
            sb.append(",\"content\":").append(Json.quote(
                Json.str(st, "content", "")));
            sb.append(",\"chat\":[");
            boolean first = true;
            for (Object o : Json.arr(st.get("chat"))) {
                Map<String, Object> m = Json.obj(o);
                if (!first) sb.append(',');
                first = false;
                sb.append("{\"who\":").append(Json.quote(
                    Json.str(m, "who", "GHOST")));
                sb.append(",\"text\":").append(Json.quote(
                    Json.str(m, "text", ""))).append('}');
            }
            sb.append("],\"ts\":")
                .append(System.currentTimeMillis()).append('}');
            csStateJson = sb.toString();
            sendJson(out, "{\"ok\":true}");
            return;
        }
        if (path.equals("/api/classroom/stop")
                && method.equals("POST")) {
            if (csHost != null
                    && csHost.equals(Json.str(d, "host", ""))) {
                csCode = null;
                csHost = null;
                csStateJson = null;
                csNotes.clear();
            }
            sendJson(out, "{\"ok\":true}");
            return;
        }
        if (path.equals("/api/classroom/clear")
                && method.equals("POST")) {
            if (csHost != null
                    && csHost.equals(Json.str(d, "host", "")))
                csNotes.clear();
            sendJson(out, "{\"ok\":true}");
            return;
        }
        if (path.equals("/api/classroom/annotate")
                && method.equals("POST")) {
            if (csCode == null || !csCode.equals(
                    Json.str(d, "code", ""))) {
                sendJson(out, 404, "{\"error\":\"no classroom "
                    + "with that code\"}");
                return;
            }
            String text = Json.str(d, "text", "").trim();
            if (text.isEmpty())
                throw new IOException("annotation text is empty");
            if (text.length() > 300)
                text = text.substring(0, 300);
            String name = Json.str(d, "name", "viewer");
            if (name.length() > 40)
                name = name.substring(0, 40);
            Object lineObj = d.get("line");
            String lineJson = lineObj instanceof Number
                ? String.valueOf(((Number) lineObj).intValue())
                : "null";
            csNotes.add("{\"name\":" + Json.quote(name)
                + ",\"line\":" + lineJson
                + ",\"text\":" + Json.quote(text)
                + ",\"ts\":" + System.currentTimeMillis() + "}");
            while (csNotes.size() > 50) csNotes.remove(0);
            sendJson(out, "{\"ok\":true}");
            return;
        }
        if (path.equals("/api/classroom/state")) {
            String code = queryParam(query, "code");
            if (csCode == null || !csCode.equals(code)) {
                sendJson(out, 404, "{\"error\":\"no classroom "
                    + "with that code\"}");
                return;
            }
            StringBuilder sb = new StringBuilder();
            sb.append("{\"state\":")
                .append(csStateJson == null ? "null"
                    : csStateJson);
            sb.append(",\"annotations\":[");
            int from = Math.max(0, csNotes.size() - 20);
            for (int i = from; i < csNotes.size(); i++) {
                if (i > from) sb.append(',');
                sb.append(csNotes.get(i));
            }
            sb.append("]}");
            sendJson(out, sb.toString());
            return;
        }
        if (path.equals("/api/classroom/annotations")) {
            String host = queryParam(query, "host");
            if (csHost == null || !csHost.equals(host)) {
                sendJson(out, 403, "{\"error\":\"not the "
                    + "classroom host\"}");
                return;
            }
            StringBuilder sb = new StringBuilder(
                "{\"annotations\":[");
            for (int i = 0; i < csNotes.size(); i++) {
                if (i > 0) sb.append(',');
                sb.append(csNotes.get(i));
            }
            sb.append("]}");
            sendJson(out, sb.toString());
            return;
        }
        sendJson(out, 404, "{\"error\":\"unknown classroom "
            + "endpoint\"}");
    }

    // ---- Roadmap G29: semantic (meaning) code search ----
    // Mirrors server.py: chunks from the symbol index,
    // identifier splitting, light stemming, coding-concept
    // expansion. Lexical-semantic ranking, honestly not a
    // neural embedding model.
    private static final String[][] SEM_GROUPS = {
        {"download", "fetch", "retrieve", "request", "pull"},
        {"retry", "attempt", "backoff", "again", "repeat"},
        {"fail", "failure", "error", "exception", "except",
         "crash", "timeout", "broken"},
        {"send", "deliver", "email", "mail", "notify",
         "message"},
        {"welcome", "greet", "hello", "onboard"},
        {"price", "cost", "total", "amount", "sum", "charge",
         "due", "owe", "bill"},
        {"tax", "vat", "fee", "rate", "levy", "duty"},
        {"save", "store", "persist", "write", "dump"},
        {"read", "parse", "load", "decode", "scan"},
        {"delete", "remove", "erase", "drop", "clear"},
        {"create", "make", "build", "generate"},
        {"update", "change", "edit", "modify", "rename"},
        {"search", "find", "lookup", "query", "filter"},
        {"sort", "order", "rank", "arrange"},
        {"check", "validate", "verify", "test", "assert"},
        {"start", "begin", "launch", "run", "boot", "init"},
        {"stop", "end", "halt", "kill", "close", "shutdown"},
        {"user", "account", "customer", "member", "signup",
         "register"},
        {"pay", "payment", "checkout", "card", "invoice",
         "billing"},
        {"image", "picture", "photo", "icon", "thumbnail"},
        {"time", "date", "clock", "schedule", "delay", "sleep",
         "wait"},
        {"password", "login", "auth", "token", "session",
         "credential"},
        {"encrypt", "decrypt", "hash", "cipher", "secure"},
        {"compress", "archive", "zip", "backup", "export",
         "import"},
        {"print", "log", "display", "render", "show", "draw"},
        {"connect", "socket", "network", "server", "client",
         "port"},
        {"database", "table", "record", "sql", "storage"},
        {"string", "text", "word", "char", "format",
         "template"},
        {"number", "count", "compute", "calculate", "math"},
        {"file", "path", "directory", "folder", "extension"},
    };
    private static final java.util.Set<String> SEM_STOP =
        new java.util.HashSet<>(java.util.Arrays.asList(
            "the", "a", "an", "and", "or", "of", "to", "in",
            "on", "for", "with", "that", "this", "it", "is",
            "are", "be", "by", "at", "from", "into", "when",
            "where", "which", "what", "does", "do", "how",
            "code", "function", "file", "me", "find", "show"));
    private static final Map<String, java.util.Set<String>>
        SEM_EXPAND = new java.util.HashMap<>();
    static {
        for (String[] grp : SEM_GROUPS) {
            java.util.Set<String> stems =
                new java.util.HashSet<>();
            for (String w : grp) stems.add(semStem(w));
            for (String w : stems) {
                java.util.Set<String> cur = SEM_EXPAND.get(w);
                if (cur == null) {
                    cur = new java.util.HashSet<>();
                    SEM_EXPAND.put(w, cur);
                }
                cur.addAll(stems);
            }
        }
    }

    private static String semStem(String w) {
        if (w.length() > 4 && w.endsWith("ies"))
            return w.substring(0, w.length() - 3) + "y";
        if (w.length() > 5 && w.endsWith("ing"))
            return w.substring(0, w.length() - 3);
        if (w.length() > 4 && w.endsWith("ed"))
            return w.substring(0, w.length() - 2);
        if (w.length() > 4 && w.endsWith("es"))
            return w.substring(0, w.length() - 2);
        if (w.length() > 3 && w.endsWith("s")
                && !w.endsWith("ss"))
            return w.substring(0, w.length() - 1);
        return w;
    }

    private static List<String> semWords(String text) {
        List<String> words = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        boolean prevLower = false;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (Character.isLetterOrDigit(ch)) {
                if (Character.isUpperCase(ch) && prevLower
                        && cur.length() > 0) {
                    words.add(cur.toString());
                    cur.setLength(0);
                }
                cur.append(ch);
                prevLower = Character.isLowerCase(ch)
                    || Character.isDigit(ch);
            } else {
                if (cur.length() > 0) {
                    words.add(cur.toString());
                    cur.setLength(0);
                }
                prevLower = false;
            }
        }
        if (cur.length() > 0) words.add(cur.toString());
        List<String> out = new ArrayList<>();
        for (String w : words) {
            String lw = w.toLowerCase();
            if (lw.length() > 1) out.add(lw);
        }
        return out;
    }

    private String semSearchJson(String q) {
        ensureSymbolIndex();
        List<String> qStems = new ArrayList<>();
        for (String w : semWords(q == null ? "" : q)) {
            if (SEM_STOP.contains(w)) continue;
            String st = semStem(w);
            if (!SEM_STOP.contains(st) && !qStems.contains(st))
                qStems.add(st);
        }
        if (qStems.isEmpty()) return "[]";
        // Group defs per file.
        Map<String, List<String[]>> byFile =
            new java.util.LinkedHashMap<>();
        for (String[] d : symCacheDefs) {
            List<String[]> lst = byFile.get(d[2]);
            if (lst == null) {
                lst = new ArrayList<>();
                byFile.put(d[2], lst);
            }
            lst.add(d);
        }
        // rows: [score, path, line, name, kind, snippet, why]
        List<Object[]> rows = new ArrayList<>();
        for (Map.Entry<String, List<String[]>> fe
                : byFile.entrySet()) {
            String text = symCacheTexts.get(fe.getKey());
            if (text == null) continue;
            String[] lines = text.split("\n", -1);
            List<String[]> defs = fe.getValue();
            java.util.Collections.sort(defs,
                new java.util.Comparator<String[]>() {
                    @Override public int compare(String[] x,
                            String[] y) {
                        return Integer.compare(
                            Integer.parseInt(x[3]),
                            Integer.parseInt(y[3]));
                    }
                });
            for (int di = 0; di < defs.size(); di++) {
                String[] d = defs.get(di);
                int start = Integer.parseInt(d[3]);
                int end = di + 1 < defs.size()
                    ? Integer.parseInt(defs.get(di + 1)[3]) - 1
                    : lines.length;
                end = Math.min(end, start + 79);
                StringBuilder bodyB = new StringBuilder();
                for (int li = start - 1; li < end
                        && li < lines.length; li++) {
                    if (li >= 0) bodyB.append(lines[li])
                        .append('\n');
                }
                Map<String, Integer> freq =
                    new java.util.HashMap<>();
                for (String w : semWords(bodyB.toString())) {
                    String st = semStem(w);
                    if (SEM_STOP.contains(st)) continue;
                    Integer c = freq.get(st);
                    freq.put(st, c == null ? 1 : c + 1);
                }
                java.util.Set<String> nameStems =
                    new java.util.HashSet<>();
                for (String w : semWords(d[0]))
                    nameStems.add(semStem(w));
                int score = 0;
                int covered = 0;
                List<String> matched = new ArrayList<>();
                for (String t : qStems) {
                    boolean hit = false;
                    if (nameStems.contains(t)) {
                        score += 12;
                        matched.add(t);
                        hit = true;
                    } else if (freq.containsKey(t)) {
                        score += 3 + Math.min(2,
                            freq.get(t) - 1);
                        matched.add(t);
                        hit = true;
                    }
                    java.util.Set<String> exps =
                        SEM_EXPAND.get(t);
                    if (exps != null) {
                        for (String e : exps) {
                            if (e.equals(t)) continue;
                            if (nameStems.contains(e)) {
                                score += 6;
                                if (!matched.contains(e))
                                    matched.add(e);
                                hit = true;
                            } else if (freq.containsKey(e)) {
                                score += 2;
                                if (!matched.contains(e))
                                    matched.add(e);
                                hit = true;
                            }
                        }
                    }
                    if (hit) covered++;
                }
                if (covered > 1) score += 5 * (covered - 1);
                if (score > 0) {
                    String snip = start - 1 < lines.length
                        ? lines[start - 1].trim() : "";
                    if (snip.length() > 160)
                        snip = snip.substring(0, 160);
                    StringBuilder why = new StringBuilder();
                    for (int mi = 0; mi < matched.size()
                            && mi < 8; mi++) {
                        if (mi > 0) why.append(", ");
                        why.append(matched.get(mi));
                    }
                    rows.add(new Object[]{
                        Integer.valueOf(score), d[2],
                        Integer.valueOf(start), d[0], d[1],
                        snip, why.toString()});
                }
            }
        }
        java.util.Collections.sort(rows,
            new java.util.Comparator<Object[]>() {
                @Override public int compare(Object[] x,
                        Object[] y) {
                    int xs = ((Integer) x[0]).intValue();
                    int ys = ((Integer) y[0]).intValue();
                    if (ys != xs)
                        return Integer.compare(ys, xs);
                    int pc = ((String) x[1]).compareTo(
                        (String) y[1]);
                    if (pc != 0) return pc;
                    return Integer.compare(
                        ((Integer) x[2]).intValue(),
                        ((Integer) y[2]).intValue());
                }
            });
        StringBuilder b = new StringBuilder("[");
        int limit = Math.min(12, rows.size());
        for (int i = 0; i < limit; i++) {
            Object[] r = rows.get(i);
            if (i > 0) b.append(',');
            b.append("{\"name\":").append(Json.quote(
                    (String) r[3]))
             .append(",\"kind\":").append(Json.quote(
                    (String) r[4]))
             .append(",\"path\":").append(Json.quote(
                    (String) r[1]))
             .append(",\"line\":").append(r[2])
             .append(",\"snippet\":").append(Json.quote(
                    (String) r[5]))
             .append(",\"score\":").append(r[0])
             .append(",\"matched\":[");
            String why = (String) r[6];
            if (!why.isEmpty()) {
                String[] parts = why.split(", ");
                for (int pi = 0; pi < parts.length; pi++) {
                    if (pi > 0) b.append(',');
                    b.append(Json.quote(parts[pi]));
                }
            }
            b.append("]}");
        }
        return b.append(']').toString();
    }

    // ---- Roadmap G28: offline reference docs ----
    // Mirrors server.py's search over the same refdocs.json
    // (built by ghost-ide/tools/gen_refdocs.py; build.sh
    // stages it into assets).
    private final List<String[]> rdMeta = new ArrayList<>();
    private final List<String> rdBodies = new ArrayList<>();
    private boolean rdLoaded = false;

    private void rdLoad() {
        if (rdLoaded) return;
        rdLoaded = true;
        try {
            java.io.InputStream in =
                ctx.getAssets().open("refdocs.json");
            java.io.ByteArrayOutputStream buf =
                new java.io.ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int n;
            while ((n = in.read(chunk)) > 0) buf.write(chunk, 0, n);
            in.close();
            Map<String, Object> root = Json.obj(Json.parse(
                new String(buf.toByteArray(), "UTF-8")));
            List<Object> entries = Json.arr(root.get("entries"));
            for (Object o : entries) {
                Map<String, Object> e = Json.obj(o);
                rdMeta.add(new String[]{
                    Json.str(e, "id", ""), Json.str(e, "lang", ""),
                    Json.str(e, "title", ""),
                    Json.str(e, "summary", "")});
                rdBodies.add(Json.str(e, "body", ""));
            }
        } catch (Exception e) {
            // No bundled docs: search simply returns nothing.
        }
    }

    private static List<String> rdTokens(String text) {
        List<String> toks = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        String lower = text.toLowerCase();
        for (int i = 0; i < lower.length(); i++) {
            char ch = lower.charAt(i);
            if (Character.isLetterOrDigit(ch)) {
                cur.append(ch);
            } else if (cur.length() > 0) {
                toks.add(cur.toString());
                cur.setLength(0);
            }
        }
        if (cur.length() > 0) toks.add(cur.toString());
        return toks;
    }

    private String rdSearchJson(String q) {
        rdLoad();
        String query = q.trim().toLowerCase();
        List<String> tokens = rdTokens(query);
        // rows: [score(Integer), title(String), metaIndex]
        List<Object[]> scored = new ArrayList<>();
        for (int i = 0; i < rdMeta.size(); i++) {
            String[] m = rdMeta.get(i);
            String title = m[2].toLowerCase();
            int s = 0;
            if (title.equals(query)) s += 100;
            else if (!query.isEmpty()
                    && title.endsWith(query)) s += 60;
            else if (!query.isEmpty()
                    && title.contains(query)) s += 40;
            String[] parts = title.replace('.', ' ')
                .split("\\s+");
            java.util.Set<String> partSet =
                new java.util.HashSet<>(
                    java.util.Arrays.asList(parts));
            String summary = m[3].toLowerCase();
            String body = rdBodies.get(i).toLowerCase();
            for (String t : tokens) {
                if (partSet.contains(t)) s += 15;
                else if (title.contains(t)) s += 6;
                if (summary.contains(t)) s += 3;
                if (body.contains(t)) s += 1;
            }
            if (s > 0) {
                scored.add(new Object[]{
                    Integer.valueOf(s), m[2],
                    Integer.valueOf(i)});
            }
        }
        java.util.Collections.sort(scored,
            new java.util.Comparator<Object[]>() {
                @Override public int compare(Object[] x,
                        Object[] y) {
                    int xs = ((Integer) x[0]).intValue();
                    int ys = ((Integer) y[0]).intValue();
                    if (ys != xs)
                        return Integer.compare(ys, xs);
                    return ((String) x[1]).compareTo(
                        (String) y[1]);
                }
            });
        StringBuilder b = new StringBuilder("[");
        int limit = Math.min(12, scored.size());
        for (int i = 0; i < limit; i++) {
            Object[] row = scored.get(i);
            String[] m = rdMeta.get(
                ((Integer) row[2]).intValue());
            if (i > 0) b.append(',');
            b.append("{\"id\":").append(Json.quote(m[0]))
             .append(",\"lang\":").append(Json.quote(m[1]))
             .append(",\"title\":").append(Json.quote(m[2]))
             .append(",\"summary\":").append(Json.quote(m[3]))
             .append(",\"score\":").append(row[0])
             .append('}');
        }
        return b.append(']').toString();
    }

    // ---- Roadmap G27: context lab (GhostSlice port) ----
    // Mirrors server.py's port of ghostslice tokens.py +
    // scanner.py (method v2). Keep the two in sync.
    private static final java.util.Set<String> GS_TEXT =
        new java.util.HashSet<>(java.util.Arrays.asList(
            ".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
            ".md", ".markdown", ".txt", ".json", ".yaml", ".yml",
            ".toml", ".cfg", ".ini", ".html", ".css", ".sh",
            ".rb", ".go", ".rs", ".java", ".c", ".h", ".cpp",
            ".hpp", ".cc", ".cxx", ".hh", ".cs", ".php",
            ".swift", ".kt", ".kts", ".sql", ".xml", ".scala",
            ".sc", ".bash", ".zsh", ".ps1", ".psm1", ".ipynb"));
    private static final java.util.Set<String> GS_BIN =
        new java.util.HashSet<>(java.util.Arrays.asList(
            ".png", ".jpg", ".jpeg", ".gif", ".ico", ".webp",
            ".bmp", ".svgz", ".pdf", ".zip", ".tar", ".gz",
            ".bz2", ".xz", ".7z", ".rar", ".exe", ".dll", ".so",
            ".dylib", ".o", ".a", ".class", ".wasm", ".mp3",
            ".mp4", ".mov", ".avi", ".woff", ".woff2", ".ttf",
            ".eot", ".pyc", ".pyo", ".db", ".sqlite",
            ".sqlite3"));
    private static final java.util.Set<String> GS_SKIP =
        new java.util.HashSet<>(java.util.Arrays.asList(
            ".git", ".hg", ".svn", "node_modules", "dist",
            "build", "out", "__pycache__", ".venv", "venv",
            "env", ".tox", ".mypy_cache"));
    private static final java.util.Set<String> GS_LOCKS =
        new java.util.HashSet<>(java.util.Arrays.asList(
            "package-lock.json", "pnpm-lock.yaml", "yarn.lock",
            "poetry.lock", "Pipfile.lock", "Cargo.lock",
            "composer.lock", "Gemfile.lock", "go.sum",
            "uv.lock"));

    private static String gsLang(String ext) {
        switch (ext) {
            case ".py": return "python";
            case ".ts": case ".tsx": return "typescript";
            case ".js": case ".jsx": case ".mjs": case ".cjs":
                return "javascript";
            case ".md": case ".markdown": return "markdown";
            case ".txt": return "text";
            case ".json": return "json";
            case ".go": return "go";
            case ".rs": return "rust";
            case ".java": return "java";
            case ".cs": return "csharp";
            case ".php": return "php";
            case ".rb": return "ruby";
            case ".kt": case ".kts": return "kotlin";
            case ".swift": return "swift";
            case ".c": case ".h": return "c";
            case ".cpp": case ".cc": case ".cxx": case ".hpp":
            case ".hh": return "cpp";
            case ".scala": case ".sc": return "scala";
            case ".yaml": case ".yml": return "yaml";
            case ".toml": return "toml";
            case ".sql": return "sql";
            case ".sh": case ".bash": case ".zsh": return "shell";
            case ".ps1": case ".psm1": return "powershell";
            case ".ipynb": return "notebook";
            default: return null;
        }
    }

    private static double gsFactor(String lang, String text) {
        String fam = "other";
        if (lang != null) {
            switch (lang) {
                case "python": case "notebook": fam = "python"; break;
                case "typescript": case "javascript": fam = "ts-js"; break;
                case "go": fam = "go"; break;
                case "rust": fam = "rust"; break;
                case "c": case "cpp": case "java": case "csharp":
                case "scala": case "kotlin": case "swift":
                case "php": case "ruby": fam = "c-family"; break;
                case "markdown": fam = "prose"; break;
                case "json": case "yaml": case "toml":
                    fam = "json-data"; break;
                default: fam = "other";
            }
        }
        if (fam.equals("ts-js") && gsMinified(text))
            fam = "minified-js";
        switch (fam) {
            case "prose": return 0.85;
            case "python": return 0.86;
            case "ts-js": return 0.75;
            case "go": return 0.73;
            case "rust": return 0.89;
            case "c-family": return 0.87;
            case "json-data": return 0.95;
            case "minified-js": return 0.65;
            default: return 1.00;
        }
    }

    private static boolean gsMinified(String text) {
        if (text.length() < 400) return false;
        String[] lines = text.split("\n", -1);
        if (lines.length == 0) return false;
        int longest = 0;
        for (String ln : lines)
            longest = Math.max(longest, ln.length());
        return longest >= 300
            && (double) text.length() / lines.length >= 200;
    }

    private static long gsRaw(String text) {
        long total = 0;
        int run = 0;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (ch == '_' || Character.isLetterOrDigit(ch)) {
                run++;
                continue;
            }
            if (run > 0) {
                total += run <= 4 ? 1 : (run + 3) / 4;
                run = 0;
            }
            if (!Character.isWhitespace(ch)) total += 1;
        }
        if (run > 0) total += run <= 4 ? 1 : (run + 3) / 4;
        return total;
    }

    private static long gsEstimate(String text, String lang) {
        long raw = gsRaw(text);
        if (raw == 0) return 0;
        double factor = gsFactor(lang, text);
        if (factor == 1.0) return raw;
        return (long) (raw * factor + 0.5);
    }

    private void gsCollect(File dir, List<File> acc) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        java.util.Arrays.sort(kids);
        for (File k : kids) {
            String nm = k.getName();
            if (k.isDirectory()) {
                if (GS_SKIP.contains(nm) || nm.startsWith("."))
                    continue;
                gsCollect(k, acc);
            } else {
                acc.add(k);
            }
        }
    }

    private String buildContextStats() {
        List<File> all = new ArrayList<>();
        gsCollect(workspace, all);
        StringBuilder b = new StringBuilder("{\"files\":[");
        long totalTokens = 0, totalBytes = 0;
        int count = 0;
        // Sort by tokens desc after computing: two passes.
        List<String[]> rows = new ArrayList<>();
        for (File f : all) {
            if (count >= 5000) break;
            String name = f.getName();
            String ext = "";
            int dot = name.lastIndexOf('.');
            if (dot > 0) ext = name.substring(dot).toLowerCase();
            else if (dot == 0) ext = "";
            if (GS_BIN.contains(ext)) continue;
            if (!ext.isEmpty() && !GS_TEXT.contains(ext))
                continue;
            long size = f.length();
            String rel = workspace.toURI().relativize(
                f.toURI()).getPath();
            if (size > 5_000_000L) {
                rows.add(new String[]{rel,
                    String.valueOf(size), null,
                    GS_LOCKS.contains(name) ? "1" : ""});
                totalBytes += size;
                count++;
                continue;
            }
            String text;
            try { text = readFile(f); }
            catch (Exception e) { continue; }
            if (ext.isEmpty() && text.indexOf('\0') >= 0)
                continue;
            long tokens = gsEstimate(text, gsLang(ext));
            rows.add(new String[]{rel, String.valueOf(size),
                String.valueOf(tokens),
                GS_LOCKS.contains(name) ? "1" : ""});
            totalTokens += tokens;
            totalBytes += size;
            count++;
        }
        java.util.Collections.sort(rows,
            new java.util.Comparator<String[]>() {
                @Override public int compare(String[] x,
                        String[] y) {
                    long xv = x[2] == null ? -1
                        : Long.parseLong(x[2]);
                    long yv = y[2] == null ? -1
                        : Long.parseLong(y[2]);
                    return Long.compare(yv, xv);
                }
            });
        for (int i = 0; i < rows.size(); i++) {
            String[] r = rows.get(i);
            if (i > 0) b.append(',');
            b.append("{\"path\":").append(Json.quote(r[0]))
             .append(",\"bytes\":").append(r[1])
             .append(",\"tokens\":")
             .append(r[2] == null ? "null" : r[2]);
            if ("1".equals(r[3])) b.append(",\"lock\":true");
            b.append('}');
        }
        b.append("],\"totalTokens\":").append(totalTokens)
         .append(",\"totalBytes\":").append(totalBytes)
         .append(",\"fileCount\":").append(rows.size())
         .append(",\"method\":").append(Json.quote(
             "GhostSlice estimates (BPE-like split v2, "
             + "per-language calibrated, not exact "
             + "tokenizer counts)"))
         .append('}');
        return b.toString();
    }

    private void walk(File root, File dir, List<String> out) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            if (k.getName().startsWith(".")) continue;
            String rel = root.toURI().relativize(k.toURI()).getPath();
            if (k.isDirectory()) {
                out.add(rel.endsWith("/") ? rel : rel + "/");
                walk(root, k, out);
            } else {
                out.add(rel);
            }
        }
    }

    // v3.65.0: collect every .snap file under a
    // .ghostide-history tree (the /api/history/all
    // listing). Unlike walk(), dot names are the
    // point here - the history tree is all dot
    // folders and snapshot files.
    private void collectSnaps(File dir, List<File> out) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            if (k.isDirectory()) {
                collectSnaps(k, out);
            } else if (k.getName().endsWith(".snap")) {
                out.add(k);
            }
        }
    }

    /**
     * Local History (Phase 11): before a save overwrites a file,
     * stash the previous content under .ghostide-history/<rel>/
     * (dot folder - the file walkers all skip dot names). Keeps
     * the newest 20 per file. Best-effort by design.
     */
    private void snapshotHistory(File f, String newContent) {
        snapshotHistory(workspace, f, newContent);
    }

    /* v3.62.0: history for a file in a named root lands
       in THAT root's .ghostide-history. */
    private void snapshotHistory(File root, File f,
            String newContent) {
        try {
            if (!f.isFile()) return;
            String old = readFile(f);
            if (old.equals(newContent)) return;
            String rel = root.toURI().relativize(
                f.toURI()).getPath();
            File parent = new File(rel).getParentFile();
            File hdir = new File(new File(root,
                ".ghostide-history"),
                parent == null ? "." : parent.getPath());
            hdir.mkdirs();
            String ts = new java.text.SimpleDateFormat(
                "yyyyMMdd-HHmmss", java.util.Locale.US)
                .format(new java.util.Date());
            String base = f.getName() + "." + ts;
            File snap = new File(hdir, base + ".snap");
            int n = 1;
            while (snap.exists()) {
                snap = new File(hdir, base + "-" + (n++) + ".snap");
            }
            writeFile(snap, old);
            final String prefix = f.getName() + ".";
            File[] snaps = hdir.listFiles(
                new java.io.FilenameFilter() {
                    @Override public boolean accept(File dir,
                            String name) {
                        return name.startsWith(prefix)
                            && name.endsWith(".snap");
                    }
                });
            if (snaps != null && snaps.length > 20) {
                java.util.Arrays.sort(snaps,
                    new java.util.Comparator<File>() {
                        @Override public int compare(File a, File b) {
                            return a.getName().compareTo(b.getName());
                        }
                    });
                for (int i = 0; i < snaps.length - 20; i++)
                    snaps[i].delete();
            }
        } catch (Exception e) { /* history never breaks a save */ }
    }

    // ---- Refactoring (Roadmap G3, phone mirrors) ----
    // Same contract as desktop: compute -> unified-ish diff
    // preview -> apply on request. Extract-function stays
    // desktop-only (it needs a real Python AST); inline, move,
    // and extract-variable are implemented here textually.
    private static final java.util.regex.Pattern IDENT_PAT =
        java.util.regex.Pattern.compile(
            "^[A-Za-z_$][A-Za-z0-9_$]*$");

    private String simpleDiff(String path, String oldText,
            String newText) {
        String[] a = oldText.split("\n", -1);
        String[] b = newText.split("\n", -1);
        StringBuilder out = new StringBuilder();
        out.append("--- a/").append(path).append('\n');
        out.append("+++ b/").append(path).append('\n');
        if (a.length > 3000 || b.length > 3000) {
            out.append("(file too large to diff here)\n");
            return out.toString();
        }
        int n = a.length, m = b.length;
        int[][] dp = new int[n + 1][m + 1];
        for (int i = n - 1; i >= 0; i--) {
            for (int j = m - 1; j >= 0; j--) {
                dp[i][j] = a[i].equals(b[j])
                    ? dp[i + 1][j + 1] + 1
                    : Math.max(dp[i + 1][j], dp[i][j + 1]);
            }
        }
        int i = 0, j = 0;
        while (i < n && j < m) {
            if (a[i].equals(b[j])) {
                out.append(' ').append(a[i]).append('\n');
                i++; j++;
            } else if (dp[i + 1][j] >= dp[i][j + 1]) {
                out.append('-').append(a[i]).append('\n');
                i++;
            } else {
                out.append('+').append(b[j]).append('\n');
                j++;
            }
        }
        while (i < n) out.append('-').append(a[i++]).append('\n');
        while (j < m) out.append('+').append(b[j++]).append('\n');
        return out.toString();
    }

    private Map<String, Object> refactorInline(String name)
            throws IOException {
        if (!IDENT_PAT.matcher(name).matches())
            throw new IOException("not a valid name: " + name);
        ensureSymbolIndex();
        String[] def = null;
        int defCount = 0;
        for (String[] d : symCacheDefs) {
            if (d[0].equals(name) && d[1].equals("value")) {
                def = d;
                defCount++;
            }
        }
        if (defCount != 1)
            throw new IOException("Inline needs exactly one "
                + "simple assignment to " + name
                + "; found " + defCount + ".");
        File defFile = safe(def[2]);
        String defText = readFile(defFile);
        String[] defLines = defText.split("\n", -1);
        int defLine = Integer.parseInt(def[3]);
        java.util.regex.Matcher dm = java.util.regex.Pattern
            .compile("^\\s*(?:const\\s+|let\\s+|var\\s+)?"
                + java.util.regex.Pattern.quote(name)
                + "\\s*=\\s*(.+?);?\\s*$")
            .matcher(defLines[defLine - 1]);
        if (!dm.find())
            throw new IOException("The definition of " + name
                + " is not a simple one-line assignment.");
        String expr = dm.group(1);
        java.util.regex.Pattern assignPat =
            java.util.regex.Pattern.compile(
                "\\b" + java.util.regex.Pattern.quote(name)
                + "\\s*=(?!=)");
        java.util.regex.Pattern wordPat =
            java.util.regex.Pattern.compile(
                "\\b" + java.util.regex.Pattern.quote(name) + "\\b");
        boolean simple = expr.matches("[\\w$.\"'/\\[\\] ]+");
        String replacement = simple ? expr : "(" + expr + ")";
        List<String[]> refs = symCacheRefs.get(name);
        if (refs == null) refs = new ArrayList<>();
        Map<String, List<Integer>> byFile = new LinkedHashMap<>();
        for (String[] r : refs) {
            List<Integer> lst = byFile.get(r[0]);
            if (lst == null) {
                lst = new ArrayList<>();
                byFile.put(r[0], lst);
            }
            lst.add(Integer.parseInt(r[1]));
        }
        List<String[]> changes = new ArrayList<>();
        for (Map.Entry<String, List<Integer>> e : byFile.entrySet()) {
            File fp = safe(e.getKey());
            String ftext = readFile(fp);
            String[] flines = ftext.split("\n", -1);
            Set<Integer> touched = new HashSet<>(e.getValue());
            for (int ln : touched) {
                if (assignPat.matcher(flines[ln - 1]).find()
                        && !(e.getKey().equals(def[2])
                             && ln == defLine))
                    throw new IOException(name + " is assigned "
                        + "in more than one place (" + e.getKey()
                        + ").");
            }
            StringBuilder nb = new StringBuilder();
            for (int i = 0; i < flines.length; i++) {
                int ln = i + 1;
                if (e.getKey().equals(def[2]) && ln == defLine)
                    continue;
                String l = flines[i];
                if (touched.contains(ln))
                    l = wordPat.matcher(l)
                        .replaceAll(java.util.regex.Matcher
                            .quoteReplacement(replacement));
                if (nb.length() > 0 || i > 0) {
                    // join below instead
                }
                nb.append(l);
                if (i < flines.length - 1) nb.append('\n');
            }
            String newText = nb.toString();
            if (!newText.equals(ftext))
                changes.add(new String[]{e.getKey(), ftext, newText});
        }
        if (changes.isEmpty())
            throw new IOException("Nothing to inline.");
        Map<String, Object> res = new HashMap<>();
        res.put("changes", changes);
        res.put("expr", expr);
        return res;
    }

    private Map<String, Object> refactorExtractVar(
            Map<String, Object> d) throws IOException {
        String name = Json.str(d, "name", "");
        if (!IDENT_PAT.matcher(name).matches())
            throw new IOException("not a valid name: " + name);
        String rel = Json.str(d, "path", "");
        File f = safe(rel);
        String text = readFile(f);
        String[] lines = text.split("\n", -1);
        int lineNo = (int) Json.num(d, "line", 0);
        int scol = (int) Json.num(d, "startCol", 0);
        int ecol = (int) Json.num(d, "endCol", 0);
        if (lineNo < 1 || lineNo > lines.length)
            throw new IOException("line out of range");
        String line = lines[lineNo - 1];
        if (scol < 0 || ecol > line.length() || ecol <= scol)
            throw new IOException("Select an expression first.");
        String expr = line.substring(scol, ecol);
        if (expr.trim().isEmpty())
            throw new IOException("Select an expression first.");
        boolean py = rel.endsWith(".py");
        boolean bare = IDENT_PAT.matcher(expr).matches();
        java.util.regex.Pattern pat = bare
            ? java.util.regex.Pattern.compile(
                "\\b" + java.util.regex.Pattern.quote(expr) + "\\b")
            : null;
        int count = 0;
        int firstIdx = -1;
        String[] newLines = lines.clone();
        for (int i = 0; i < lines.length; i++) {
            if (pat != null) {
                java.util.regex.Matcher m = pat.matcher(lines[i]);
                int n = 0;
                while (m.find()) n++;
                if (n > 0) {
                    newLines[i] = m.replaceAll(
                        java.util.regex.Matcher.quoteReplacement(name));
                    count += n;
                }
            } else if (lines[i].contains(expr)) {
                int n = 0, idx = 0;
                while ((idx = lines[i].indexOf(expr, idx)) >= 0) {
                    n++;
                    idx += expr.length();
                }
                newLines[i] = lines[i].replace(expr, name);
                count += n;
            }
            if (count > 0 && firstIdx < 0
                    && !newLines[i].equals(lines[i]))
                firstIdx = i;
        }
        if (count == 0)
            throw new IOException("Expression not found.");
        String stmt = lines[firstIdx];
        int ind = 0;
        while (ind < stmt.length()
                && Character.isWhitespace(stmt.charAt(ind))) ind++;
        String indent = stmt.substring(0, ind);
        String decl = py
            ? indent + name + " = " + expr
            : indent + "const " + name + " = " + expr + ";";
        StringBuilder nb = new StringBuilder();
        for (int i = 0; i < newLines.length; i++) {
            if (i == firstIdx) {
                nb.append(decl).append('\n');
            }
            nb.append(newLines[i]);
            if (i < newLines.length - 1) nb.append('\n');
        }
        String newText = nb.toString();
        Map<String, Object> res = new HashMap<>();
        List<String[]> changes = new ArrayList<>();
        changes.add(new String[]{rel, text, newText});
        res.put("changes", changes);
        res.put("replaced", count);
        res.put("expr", expr);
        return res;
    }

    private Map<String, Object> refactorMove(String frm, String to)
            throws IOException {
        File src = safe(frm);
        File dst = safe(to);
        if (!src.isFile())
            throw new IOException("no such file: " + frm);
        if (dst.exists())
            throw new IOException("already exists: " + to);
        List<File> all = new ArrayList<>();
        collectTextFiles(workspace, all);
        List<String[]> changes = new ArrayList<>();
        int total = 0;
        if (frm.endsWith(".py")) {
            String oldMod = frm.substring(0, frm.length() - 3)
                .replace('/', '.');
            String newMod = to.substring(0, to.length() - 3)
                .replace('/', '.');
            java.util.regex.Pattern modPat =
                java.util.regex.Pattern.compile(
                    "^(\\s*(?:import|from)\\s+)"
                    + java.util.regex.Pattern.quote(oldMod)
                    + "(?=[\\s.]|$)");
            for (File fp : all) {
                String rel = workspace.toURI().relativize(
                    fp.toURI()).getPath();
                if (rel.equals(frm) || !rel.endsWith(".py"))
                    continue;
                String ftext = readFile(fp);
                String[] flines = ftext.split("\n", -1);
                boolean hit = false;
                for (int i = 0; i < flines.length; i++) {
                    java.util.regex.Matcher m =
                        modPat.matcher(flines[i]);
                    if (m.find()) {
                        flines[i] = m.replaceFirst(
                            java.util.regex.Matcher
                                .quoteReplacement(m.group(1) + newMod));
                        hit = true;
                        total++;
                    }
                }
                if (hit) {
                    changes.add(new String[]{rel, ftext,
                        joinLines(flines)});
                }
            }
        } else if (frm.endsWith(".js") || frm.endsWith(".mjs")) {
            for (File fp : all) {
                String rel = workspace.toURI().relativize(
                    fp.toURI()).getPath();
                if (rel.equals(frm)
                        || !(rel.endsWith(".js")
                             || rel.endsWith(".mjs")))
                    continue;
                String oldSpec = relSpec(rel, frm);
                String newSpec = relSpec(rel, to);
                if (oldSpec.equals(newSpec)) continue;
                String ftext = readFile(fp);
                int n = countOccurrences(ftext, "'" + oldSpec + "'")
                    + countOccurrences(ftext, "\"" + oldSpec + "\"");
                if (n > 0) {
                    String newText = ftext
                        .replace("'" + oldSpec + "'",
                                 "'" + newSpec + "'")
                        .replace("\"" + oldSpec + "\"",
                                 "\"" + newSpec + "\"");
                    changes.add(new String[]{rel, ftext, newText});
                    total += n;
                }
            }
        }
        Map<String, Object> res = new HashMap<>();
        res.put("changes", changes);
        res.put("filesFixed", changes.size());
        res.put("replacements", total);
        return res;
    }

    private static String joinLines(String[] lines) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < lines.length; i++) {
            if (i > 0) b.append('\n');
            b.append(lines[i]);
        }
        return b.toString();
    }

    private static int countOccurrences(String text, String needle) {
        int n = 0, idx = 0;
        while ((idx = text.indexOf(needle, idx)) >= 0) {
            n++;
            idx += needle.length();
        }
        return n;
    }

    /** Relative module specifier from importer's dir to target. */
    private static String relSpec(String importer, String target) {
        String dir = importer.contains("/")
            ? importer.substring(0, importer.lastIndexOf('/')) : "";
        String[] dParts = dir.isEmpty()
            ? new String[0] : dir.split("/");
        String t = target;
        if (t.endsWith(".js")) t = t.substring(0, t.length() - 3);
        String[] tParts = t.split("/");
        int common = 0;
        while (common < dParts.length && common < tParts.length
                && dParts[common].equals(tParts[common]))
            common++;
        StringBuilder sb = new StringBuilder();
        for (int i = common; i < dParts.length; i++)
            sb.append("../");
        for (int i = common; i < tParts.length; i++) {
            if (i > common) sb.append('/');
            sb.append(tParts[i]);
        }
        String s = sb.toString();
        if (!s.startsWith(".")) s = "./" + s;
        return s;
    }

    /* v3.31 Mega File Viewer chunk reads - the mirror of
       the desktop server's read_file_chunk. Offsets and
       lengths are BYTES; the returned offset is adjusted
       back to a UTF-8 character boundary so paging never
       splits or skips a character, and `length` is the
       number of bytes the returned content encodes to.
       Content that is not valid UTF-8 fails honestly
       (strict decoding) instead of being served with
       replacement characters. */
    static final int FILE_CHUNK_MAX = 131072; // 128 KiB

    private static class FileChunk {
        String content; long offset; long length;
        long total; boolean eof;
    }

    private static String decodeUtf8Strict(byte[] raw, int len)
            throws java.nio.charset.CharacterCodingException {
        java.nio.charset.CharsetDecoder dec = StandardCharsets.UTF_8
            .newDecoder()
            .onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
            .onUnmappableCharacter(
                java.nio.charset.CodingErrorAction.REPORT);
        return dec.decode(java.nio.ByteBuffer.wrap(raw, 0, len))
            .toString();
    }

    private static FileChunk readFileChunk(File f, long offset,
            long length) throws IOException {
        long total = f.length();
        if (length < 0) length = 0;
        if (length > FILE_CHUNK_MAX) length = FILE_CHUNK_MAX;
        if (offset < 0) offset = 0;
        if (offset > total) offset = total;
        java.io.RandomAccessFile raf =
            new java.io.RandomAccessFile(f, "r");
        try {
            if (offset > 0 && offset < total) {
                // Back up to a character boundary (at most
                // 3 bytes): a position is a boundary when
                // the byte AT it is not a continuation byte.
                int back = 0;
                raf.seek(offset);
                int at = raf.read();
                while (at >= 0 && (at & 0xC0) == 0x80 && back < 3) {
                    offset--;
                    back++;
                    raf.seek(offset);
                    at = raf.read();
                }
            }
            raf.seek(offset);
            int want = (int) Math.min(length,
                Math.max(0, total - offset));
            byte[] raw = new byte[want + 3];
            int got = 0;
            while (got < want) {
                int n = raf.read(raw, got, want - got);
                if (n < 0) break;
                got += n;
            }
            // Complete a multi-byte character cut by the
            // end of the window (at most 3 extra bytes).
            while (got < want + 3 && offset + got < total) {
                try {
                    decodeUtf8Strict(raw, got);
                    break;
                } catch (java.nio.charset.CharacterCodingException e) {
                    int n = raf.read(raw, got, 1);
                    if (n < 0) break;
                    got += n;
                }
            }
            String content;
            try {
                content = decodeUtf8Strict(raw, got);
            } catch (java.nio.charset.CharacterCodingException e) {
                throw new IOException("binary or non-UTF-8 file"
                    + " - cannot view as text");
            }
            FileChunk c = new FileChunk();
            c.content = content;
            c.offset = offset;
            c.length = content.getBytes(StandardCharsets.UTF_8).length;
            c.total = total;
            c.eof = offset + c.length >= total;
            return c;
        } finally {
            raf.close();
        }
    }

    private static String readFile(File f) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        FileInputStream in = new FileInputStream(f);
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) >= 0) b.write(buf, 0, n);
        in.close();
        return new String(b.toByteArray(), StandardCharsets.UTF_8);
    }

    /* v3.32: the LAN sync file set - the mirror of the
       desktop server's iter_text_files(): every file
       under the workspace whose relative path has no
       dot-prefixed part and whose size is at most
       512 KiB, sorted by relative path. */
    private List<File> syncFiles() {
        List<File> out = new ArrayList<>();
        collectSyncFiles(workspace, out);
        Collections.sort(out,
            new java.util.Comparator<File>() {
                @Override public int compare(File a, File b) {
                    return syncRel(a).compareTo(syncRel(b));
                }
            });
        return out;
    }

    private void collectSyncFiles(File dir, List<File> out) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            if (k.getName().startsWith(".")) continue;
            if (k.isDirectory()) collectSyncFiles(k, out);
            else if (k.isFile() && k.length() <= 512 * 1024)
                out.add(k);
        }
    }

    private String syncRel(File f) {
        String root = workspace.getPath();
        String p = f.getPath();
        if (p.startsWith(root + File.separator))
            p = p.substring(root.length() + 1);
        return p.replace(File.separatorChar, '/');
    }

    private static String sha256Hex(byte[] raw) {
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

    private static void writeFile(File f, String content) throws IOException {
        // Cycle 3 I11: atomic write - temp sibling, then
        // an atomic move where the filesystem supports
        // it, so a crash mid-save never leaves a torn
        // file. Mirrors the desktop; snapshots remain
        // the recovery layer. Closes the A14 residual.
        File tmp = new File(f.getParentFile(),
            "." + f.getName() + ".tmp-ghostide");
        FileOutputStream o = new FileOutputStream(tmp);
        try {
            o.write(content.getBytes(
                StandardCharsets.UTF_8));
        } finally {
            o.close();
        }
        try {
            java.nio.file.Files.move(tmp.toPath(),
                f.toPath(),
                java.nio.file.StandardCopyOption.ATOMIC_MOVE,
                java.nio.file.StandardCopyOption
                    .REPLACE_EXISTING);
        } catch (Exception e) {
            if (!tmp.renameTo(f)) {
                tmp.delete();
                throw new IOException(
                    "could not move the new file into place");
            }
        }
    }

    private void collectAllFiles(File dir, List<File> out) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            if (k.getName().startsWith(".")) continue;
            if (k.isDirectory()) collectAllFiles(k, out);
            else out.add(k);
        }
    }

    private static byte[] readBytes(File f) throws IOException {
        java.io.FileInputStream in = new java.io.FileInputStream(f);
        java.io.ByteArrayOutputStream b =
            new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) >= 0) b.write(buf, 0, n);
        in.close();
        return b.toByteArray();
    }

    // Backup walk (Roadmap G17): same skip rules as the
    // desktop build - dot paths, the backups folder, and
    // backup files themselves stay out of the archive.


    private void collectTextFiles(File dir, List<File> out) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            if (k.getName().startsWith(".")) continue;
            if (k.isDirectory()) collectTextFiles(k, out);
            else if (k.length() <= 512 * 1024) out.add(k);
        }
    }

    private static void deleteRecursive(File f) throws IOException {
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null) for (File k : kids) deleteRecursive(k);
        }
        if (f.exists() && !f.delete())
            throw new IOException("could not delete " + f.getName());
    }

    // Roadmap ECO E6 helpers: copy a finished GhostSlice
    // bundle out of its temp dir, and walk a convert output
    // tree in stable order for the response.
    private static void copyEcoTree(File src, File dst)
            throws IOException {
        if (src.isDirectory()) {
            dst.mkdirs();
            File[] kids = src.listFiles();
            if (kids != null)
                for (File k : kids)
                    copyEcoTree(k, new File(dst, k.getName()));
            return;
        }
        File parent = dst.getParentFile();
        if (parent != null) parent.mkdirs();
        java.io.InputStream in = new java.io.FileInputStream(src);
        FileOutputStream out = new FileOutputStream(dst);
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        out.close();
        in.close();
    }

    private static void gatherEcoFiles(File dir, File base,
            java.util.List<File> files,
            java.util.List<String> rels) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        Arrays.sort(kids, new Comparator<File>() {
            public int compare(File a, File b) {
                return a.getName().compareTo(b.getName());
            }
        });
        for (File k : kids) {
            if (k.isDirectory()) {
                gatherEcoFiles(k, base, files, rels);
            } else if (k.isFile()) {
                files.add(k);
                rels.add(base.toURI().relativize(
                    k.toURI()).getPath());
            }
        }
    }

    // ---------------- http plumbing ----------------

    private void serveAsset(OutputStream out, String asset)
            throws IOException {
        AssetManager am = ctx.getAssets();
        try {
            InputStream in = am.open(asset);
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) >= 0) b.write(buf, 0, n);
            in.close();
            byte[] data = b.toByteArray();
            String type = asset.endsWith(".html") ? "text/html"
                : asset.endsWith(".css") ? "text/css"
                : asset.endsWith(".js") ? "text/javascript"
                : asset.endsWith(".woff2") ? "font/woff2"
                : asset.endsWith(".woff") ? "font/woff"
                : "application/octet-stream";
            writeHead(out, 200, type, data.length);
            out.write(data);
        } catch (IOException e) {
            sendText(out, 404, "not found: " + asset);
        }
    }

    private void writeHead(OutputStream out, int status, String type)
            throws IOException {
        writeHead(out, status, type, -1);
    }

    private void writeHead(OutputStream out, int status, String type,
                           int length) throws IOException {
        String reason = status == 200 ? "OK" : status == 400
            ? "Bad Request" : status == 401 ? "Unauthorized"
            : status == 403 ? "Forbidden"
            : status == 404 ? "Not Found"
            : status == 429 ? "Too Many Requests" : "Error";
        StringBuilder h = new StringBuilder();
        h.append("HTTP/1.1 ").append(status).append(' ').append(reason)
         .append("\r\nContent-Type: ").append(type)
         .append("\r\nCache-Control: no-cache\r\n");
        if (length >= 0) h.append("Content-Length: ").append(length)
                          .append("\r\n");
        h.append("Connection: close\r\n\r\n");
        synchronized (out) {
            out.write(h.toString().getBytes(StandardCharsets.UTF_8));
            out.flush();
        }
    }

    private void sendJson(OutputStream out, String json) throws IOException {
        sendJson(out, 200, json);
    }

    private void sendJson(OutputStream out, int status, String json)
            throws IOException {
        byte[] data = json.getBytes(StandardCharsets.UTF_8);
        writeHead(out, status, "application/json", data.length);
        synchronized (out) { out.write(data); out.flush(); }
    }

    private void sendText(OutputStream out, int status, String text)
            throws IOException {
        byte[] data = text.getBytes(StandardCharsets.UTF_8);
        writeHead(out, status, "text/plain", data.length);
        synchronized (out) { out.write(data); out.flush(); }
    }

    private void writeSse(OutputStream out, String content)
            throws IOException {
        String frame = "data: {\"choices\":[{\"delta\":{\"content\":"
            + Json.quote(content) + "}}]}\n\n";
        synchronized (out) {
            out.write(frame.getBytes(StandardCharsets.UTF_8));
            out.flush();
        }
    }

    private static String queryParam(String q, String key) {
        for (String pair : q.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0 && pair.substring(0, eq).equals(key)) {
                try {
                    return java.net.URLDecoder.decode(
                        pair.substring(eq + 1), "UTF-8");
                } catch (Exception e) { return pair.substring(eq + 1); }
            }
        }
        return "";
    }

    private static String msg(Exception e) {
        return e.getMessage() == null ? e.toString() : e.getMessage();
    }

    /* ---------------- Roadmap G9: bundled CPython ----------------
       The APK ships a Termux CPython 3.14 tree: the interpreter
       as libpythonbin.so plus its library closure and all
       extension modules flattened into nativeLibraryDir (the
       only app location Android will execute from), and the
       pure-Python stdlib as assets/pyhome.zip, unpacked once
       to filesDir/pyhome. PYTHONPATH points at nativeLibraryDir
       so the import system finds the extension modules there;
       LD_LIBRARY_PATH resolves their dependencies. */

    private File pyHomeDir() {
        return new File(ctx.getFilesDir(), "pyhome");
    }

    private String pythonBin() {
        return new File(ctx.getApplicationInfo().nativeLibraryDir,
            "libpythonbin.so").getAbsolutePath();
    }

    /* v3.36.0: the bundled QuickJS-NG interpreter
       (python-runtime/assemble_js.py stages usr/bin/qjs
       as libqjsbin.so plus libqjs.so). It runs scripts as
       a child process with LD_LIBRARY_PATH pointed at
       nativeLibraryDir - the same isolation shape as the
       bundled Python: no GhostNative bridge, no access
       to the IDE page, stdin closed, 20 s timeout. The
       engine itself has no network APIs (no fetch, no
       sockets in std/os), so scripts cannot reach the
       network; file access is the os module's, running
       as the app user with the workspace as cwd - the
       same exposure the Python run already documents. */

    private String qjsBin() {
        return new File(ctx.getApplicationInfo().nativeLibraryDir,
            "libqjsbin.so").getAbsolutePath();
    }

    private Map<String, String> jsEnv() {
        Map<String, String> env = new HashMap<>();
        String nl = ctx.getApplicationInfo().nativeLibraryDir;
        env.put("LD_LIBRARY_PATH", nl);
        env.put("HOME", ctx.getFilesDir().getAbsolutePath());
        env.put("TMPDIR", ctx.getCacheDir().getAbsolutePath());
        return env;
    }

    private synchronized boolean ensurePythonHome() {
        File home = pyHomeDir();
        File stamp = new File(home, ".ready-3.14.8");
        if (stamp.isFile()) return true;
        java.util.zip.ZipInputStream zin = null;
        try {
            if (home.exists()) deleteRecursive(home);
            home.mkdirs();
            zin = new java.util.zip.ZipInputStream(
                ctx.getAssets().open("pyhome.zip"));
            java.util.zip.ZipEntry e;
            byte[] buf = new byte[65536];
            while ((e = zin.getNextEntry()) != null) {
                File f = new File(home, e.getName());
                if (!PathCheck.inside(home, f)) continue;
                if (e.isDirectory()) { f.mkdirs(); continue; }
                if (f.getParentFile() != null)
                    f.getParentFile().mkdirs();
                FileOutputStream fo = new FileOutputStream(f);
                int n;
                while ((n = zin.read(buf)) > 0) fo.write(buf, 0, n);
                fo.close();
            }
            zin.close();
            zin = null;
            FileOutputStream so = new FileOutputStream(stamp);
            so.write(1);
            so.close();
            return true;
        } catch (Exception ex) {
            if (zin != null) try { zin.close(); } catch (Exception z) {}
            return false;
        }
    }

    private Map<String, String> pythonEnv() {
        Map<String, String> env = new HashMap<>();
        String nl = ctx.getApplicationInfo().nativeLibraryDir;
        env.put("PYTHONHOME", pyHomeDir().getAbsolutePath());
        env.put("PYTHONPATH", nl);
        env.put("PYTHONDONTWRITEBYTECODE", "1");
        env.put("LD_LIBRARY_PATH", nl);
        env.put("HOME", ctx.getFilesDir().getAbsolutePath());
        env.put("TMPDIR", ctx.getCacheDir().getAbsolutePath());
        return env;
    }

    private static class ProcResult {
        int code; String stdout; String stderr; long ms;
    }

    private ProcResult runProcess(List<String> cmd, File cwd,
            int timeoutSec, Map<String, String> extraEnv)
            throws IOException {
        ProcessBuilder pb = new ProcessBuilder(cmd);
        if (cwd != null) pb.directory(cwd);
        if (extraEnv != null) pb.environment().putAll(extraEnv);
        long t0 = System.currentTimeMillis();
        final Process proc = pb.start();
        try { proc.getOutputStream().close(); }
        catch (Exception ignored) {}
        final ByteArrayOutputStream so = new ByteArrayOutputStream();
        final ByteArrayOutputStream se = new ByteArrayOutputStream();
        Thread t1 = new Thread(new Runnable() {
            @Override public void run() {
                try {
                    InputStream in = proc.getInputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        synchronized (so) {
                            if (so.size() < 65536) so.write(buf, 0, n);
                        }
                    }
                } catch (Exception ignored) {}
            }
        });
        Thread t2 = new Thread(new Runnable() {
            @Override public void run() {
                try {
                    InputStream in = proc.getErrorStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        synchronized (se) {
                            if (se.size() < 32768) se.write(buf, 0, n);
                        }
                    }
                } catch (Exception ignored) {}
            }
        });
        t1.start();
        t2.start();
        ProcResult r = new ProcResult();
        boolean done = false;
        long deadline = t0 + timeoutSec * 1000L;
        while (System.currentTimeMillis() < deadline) {
            try { r.code = proc.exitValue(); done = true; break; }
            catch (IllegalThreadStateException e) {
                try { Thread.sleep(50); }
                catch (InterruptedException ie) { break; }
            }
        }
        if (!done) {
            proc.destroy();
            r.code = -1;
            synchronized (se) {
                se.write("\n[timed out after ".getBytes(
                    StandardCharsets.UTF_8));
                se.write((timeoutSec + "s - killed]").getBytes(
                    StandardCharsets.UTF_8));
            }
        }
        try { t1.join(2000); } catch (Exception ignored) {}
        try { t2.join(2000); } catch (Exception ignored) {}
        r.stdout = new String(so.toByteArray(),
            StandardCharsets.UTF_8);
        r.stderr = new String(se.toByteArray(),
            StandardCharsets.UTF_8);
        r.ms = System.currentTimeMillis() - t0;
        return r;
    }
    /* Bundled git lives in GitSupport (item 10
       split); these delegates keep call sites as-is. */
    private GitSupport git;
    private BackupService backupService;

    /* Mobile Cycle 2 (M4): the Keystore-backed git token
       store. Read in-process only, at git time; the token
       a request uses comes from here, never from the
       request body, so the JS bundle never handles a
       stored token at all. Null when the store could not
       be opened (git then runs without a token and the
       remote's own auth error is the honest answer). */
    private GitTokenStore gitTokens;

    /* DevDen Companion Phase 1 hub (read-only session
       sharing with a paired DevDen backend). Routes
       under /api/companion/* are dispatched to
       handleCompanion; the hub owns pairing, the event
       ring buffer, and the sharing toggles. */
    private CompanionHub companion;

    private String storedTokenForUrl(String url) {
        if (gitTokens == null || url == null) return "";
        String host = GitTokenStore.hostOf(url);
        if (host == null) return "";
        String t = gitTokens.tokenFor(host);
        return t == null ? "" : t;
    }

    private String storedTokenForRemote(String remote) {
        try {
            ProcResult r = gitRun(gitArgs("remote",
                "get-url", remote));
            if (r.code == 0)
                return storedTokenForUrl(r.stdout.trim());
        } catch (Exception ignored) {}
        return "";
    }

    private static boolean truthy(Object v) {
        if (v instanceof Boolean) return (Boolean) v;
        if (v == null) return false;
        String s = String.valueOf(v).trim();
        return s.equalsIgnoreCase("true") || s.equals("1");
    }

    /* D9 parity (M4): the in-progress operation, read
       from .git state exactly as server.py reads it.
       Rebase is checked first: a rebase can also leave a
       CHERRY_PICK_HEAD behind while it runs. */
    private String gitMergeState() {
        try {
            ProcResult r = gitRun(gitArgs("rev-parse",
                "--git-dir"));
            if (r.code != 0) return null;
            String gd = r.stdout.trim();
            File dir = gd.startsWith("/")
                ? new File(gd) : new File(workspace, gd);
            if (new File(dir, "rebase-merge").isDirectory()
                    || new File(dir, "rebase-apply")
                        .isDirectory())
                return "rebase";
            if (new File(dir, "MERGE_HEAD").isFile())
                return "merge";
            if (new File(dir, "CHERRY_PICK_HEAD").isFile())
                return "cherry-pick";
            if (new File(dir, "REVERT_HEAD").isFile())
                return "revert";
        } catch (Exception ignored) {}
        return null;
    }

    private static boolean isConflictXY(char x, char y) {
        return x == 'U' || y == 'U'
            || (x == 'A' && y == 'A')
            || (x == 'D' && y == 'D');
    }

    private List<String> gitConflictPaths()
            throws IOException {
        ProcResult gr = gitRun(gitArgs("status",
            "--porcelain=v1"));
        List<String> paths = new ArrayList<>();
        if (gr.code != 0) return paths;
        for (String ln : gr.stdout.split("\n"))
            if (ln.length() > 3
                    && isConflictXY(ln.charAt(0),
                        ln.charAt(1)))
                paths.add(ln.substring(3).trim());
        return paths;
    }

    private Map<String, String> gitEnv() {
        return git.gitEnv();
    }

    private boolean ensureGitAssets() {
        return git.ensureGitAssets();
    }

    private File gitExecDir() {
        return git.gitExecDir();
    }

    private ProcResult gitRun(List<String> args,
            Map<String, String> extraEnv)
            throws IOException {
        GitSupport.Result r = git.gitRun(args, extraEnv);
        return procResult(r);
    }

    private ProcResult gitRun(List<String> args)
            throws IOException {
        return gitRun(args, null);
    }

    private ProcResult gitNetRun(List<String> args,
            String token, int timeoutSec)
            throws IOException {
        GitSupport.Result r = git.gitNetRun(args, token,
            timeoutSec);
        return procResult(r);
    }

    private static ProcResult procResult(
            GitSupport.Result r) {
        ProcResult p = new ProcResult();
        p.code = r.code; p.stdout = r.stdout;
        p.stderr = r.stderr; p.ms = r.ms;
        return p;
    }

    private static List<String> gitArgs(String... a) {
        return GitSupport.gitArgs(a);
    }

    // v3.58.0: render `git log
    // --format=%H%x09%at%x09%an%x09%s` output as the
    // time machine's commits array, mirroring
    // server.py's _parse_full_log.
    private static String fullLogJson(ProcResult gr) {
        StringBuilder cm = new StringBuilder("[");
        if (gr.code == 0) {
            boolean first = true;
            for (String ln : gr.stdout.split("\n")) {
                if (ln.trim().isEmpty()) continue;
                String[] parts = ln.split("\t", -1);
                if (parts.length < 4) continue;
                long when = 0;
                try {
                    when = Long.parseLong(parts[1].trim());
                } catch (Exception ignored) {}
                if (!first) cm.append(",");
                first = false;
                cm.append("{\"hash\":")
                  .append(Json.quote(parts[0]))
                  .append(",\"date\":").append(when)
                  .append(",\"author\":")
                  .append(Json.quote(parts[2]))
                  .append(",\"subject\":")
                  .append(Json.quote(parts[3]))
                  .append("}");
            }
        }
        return cm.append("]").toString();
    }

    // v3.58.0: render `git log --follow --name-status`
    // output for one file as the time machine's
    // commits array; each commit gains the file's
    // name AT that commit (its "path"), mirroring
    // server.py's _parse_file_log.
    private static String fileLogJson(ProcResult gr,
                                      String fpath) {
        StringBuilder cm = new StringBuilder("[");
        if (gr.code == 0) {
            boolean first = true;
            StringBuilder cur = null;
            String curPath = fpath;
            for (String ln : gr.stdout.split("\n")) {
                if (ln.trim().isEmpty()) continue;
                String[] parts = ln.split("\t", -1);
                if (parts.length >= 4
                        && parts[0].matches("[0-9a-f]{40}")) {
                    if (cur != null) {
                        cur.append(",\"path\":")
                           .append(Json.quote(curPath))
                           .append("}");
                        cm.append(cur);
                    }
                    long when = 0;
                    try {
                        when = Long.parseLong(
                            parts[1].trim());
                    } catch (Exception ignored) {}
                    if (!first) cm.append(",");
                    first = false;
                    cur = new StringBuilder();
                    cur.append("{\"hash\":")
                       .append(Json.quote(parts[0]))
                       .append(",\"date\":").append(when)
                       .append(",\"author\":")
                       .append(Json.quote(parts[2]))
                       .append(",\"subject\":")
                       .append(Json.quote(parts[3]));
                    curPath = fpath;
                } else if (cur != null && parts.length >= 2
                        && parts[0].matches("[A-Z][0-9]*")) {
                    curPath = parts[parts.length - 1];
                }
            }
            if (cur != null) {
                cur.append(",\"path\":")
                   .append(Json.quote(curPath)).append("}");
                cm.append(cur);
            }
        }
        return cm.append("]").toString();
    }

    // Cycle 4 I1: read "ahead 3" style counts out of a
    // git branch header line; 0 when absent.
    private static int headerCount(String line, String key) {
        int i = line.indexOf(key);
        if (i < 0) return 0;
        int j = i + key.length();
        int v = 0;
        boolean any = false;
        while (j < line.length()
                && Character.isDigit(line.charAt(j))) {
            v = v * 10 + (line.charAt(j) - '0');
            j++;
            any = true;
        }
        return any ? v : 0;
    }

    private static String trimTo(String s, int n) {
        if (s == null) return "";
        s = s.trim();
        return s.length() > n ? s.substring(0, n) : s;
    }

    /* ---------------- Roadmap G10: phone REPL ----------------
       A persistent bundled-CPython process (-u -i, stderr
       merged). Exchanges write one line and collect output
       with a settle window, mirroring the desktop REPL. */
    private Process replProc = null;
    private final StringBuffer replBuf = new StringBuffer();

    private synchronized boolean ensureRepl() {
        if (replProc != null) {
            try { replProc.exitValue(); }
            catch (IllegalThreadStateException e) { return true; }
            replProc = null;
        }
        if (!ensurePythonHome()) return false;
        try {
            List<String> cmd = new ArrayList<>();
            cmd.add(pythonBin());
            cmd.add("-u");
            cmd.add("-i");
            ProcessBuilder pb = new ProcessBuilder(cmd);
            pb.directory(workspace);
            pb.environment().putAll(pythonEnv());
            pb.redirectErrorStream(true);
            replProc = pb.start();
            final InputStream rin = replProc.getInputStream();
            Thread t = new Thread(new Runnable() {
                @Override public void run() {
                    byte[] buf = new byte[4096];
                    int n;
                    try {
                        while ((n = rin.read(buf)) > 0) {
                            synchronized (replBuf) {
                                replBuf.append(new String(
                                    buf, 0, n,
                                    StandardCharsets.UTF_8));
                            }
                        }
                    } catch (Exception ignored) {}
                }
            });
            t.setDaemon(true);
            t.start();
            synchronized (replBuf) { replBuf.setLength(0); }
            return true;
        } catch (IOException e) {
            replProc = null;
            return false;
        }
    }

    private synchronized void killRepl() {
        if (replProc != null) {
            try { replProc.destroy(); } catch (Exception ignored) {}
            replProc = null;
        }
        synchronized (replBuf) { replBuf.setLength(0); }
    }

    /* Returns the REPL's output for this turn, or null when
       the interpreter could not start. */
    private String replExchange(String input) {
        if (!ensureRepl()) return null;
        int mark;
        synchronized (replBuf) { mark = replBuf.length(); }
        try {
            OutputStream pin = replProc.getOutputStream();
            pin.write((input + "\n").getBytes(
                StandardCharsets.UTF_8));
            pin.flush();
        } catch (IOException e) {
            killRepl();
            return null;
        }
        long deadline = System.currentTimeMillis() + 6000;
        long lastChange = System.currentTimeMillis();
        int lastLen = mark;
        while (System.currentTimeMillis() < deadline) {
            try { Thread.sleep(60); }
            catch (InterruptedException ie) { break; }
            int len;
            synchronized (replBuf) { len = replBuf.length(); }
            if (len != lastLen) {
                lastLen = len;
                lastChange = System.currentTimeMillis();
            } else if (System.currentTimeMillis() - lastChange
                    > 500) {
                break;
            }
        }
        synchronized (replBuf) {
            String out = replBuf.substring(mark);
            replBuf.delete(0, replBuf.length());
            return out;
        }
    }

    /* Syntax-check a Python file with the bundled interpreter.
       Returns {ok, line, message} or null when the runtime is
       unavailable (callers then answer ok:null honestly). */
    private Object[] pySyntaxCheck(File target) {
        try {
            if (!ensurePythonHome()) return null;
            File cfile = new File(ctx.getCacheDir(),
                "ghost-check.pyc");
            List<String> cmd = new ArrayList<>();
            cmd.add(pythonBin());
            cmd.add("-c");
            cmd.add("import py_compile,sys;"
                + "py_compile.compile(sys.argv[1],"
                + "cfile=sys.argv[2],doraise=True)");
            cmd.add(target.getAbsolutePath());
            cmd.add(cfile.getAbsolutePath());
            ProcResult r = runProcess(cmd,
                ctx.getCacheDir(), 20, pythonEnv());
            if (r.code == 0) return new Object[]{Boolean.TRUE, 0, ""};
            String err = r.stderr == null ? "" : r.stderr;
            int line = 0;
            String m = "";
            java.util.regex.Matcher mm = java.util.regex.Pattern
                .compile(", line (\\d+)").matcher(err);
            while (mm.find()) line = Integer.parseInt(mm.group(1));
            String[] lines = err.split("\n");
            for (int i = lines.length - 1; i >= 0; i--) {
                if (!lines[i].trim().isEmpty()) {
                    m = lines[i].trim();
                    break;
                }
            }
            return new Object[]{Boolean.FALSE, line, m};
        } catch (Exception e) {
            return null;
        }
    }

    private static String readUntil(InputStream in, String marker)
            throws IOException {
        // v2.35: the header block may end with
        // CRLFCRLF or with LFLF (bare-LF clients
        // used to hang until the read timeout);
        // both terminate the block. The 64 KiB
        // header cap is unchanged.
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int p3 = -1, p2 = -1, p1 = -1;
        int c;
        while ((c = in.read()) >= 0) {
            b.write(c);
            if ((p3 == '\r' && p2 == '\n'
                    && p1 == '\r' && c == '\n')
                    || (p1 == '\n' && c == '\n'))
                return new String(b.toByteArray(),
                    StandardCharsets.UTF_8);
            p3 = p2; p2 = p1; p1 = c;
            if (b.size() > 65536) return null;
        }
        return b.size() == 0 ? null
            : new String(b.toByteArray(), StandardCharsets.UTF_8);
    }

    private static byte[] readN(InputStream in, int n) throws IOException {
        // v2.35: accumulate in chunks (never
        // preallocate the declared size before a
        // byte has arrived) and fail on a short
        // body instead of returning a zero-padded
        // buffer the router would trust.
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int left = n;
        while (left > 0) {
            int r = in.read(chunk, 0,
                Math.min(chunk.length, left));
            if (r < 0)
                throw new IOException(
                    "request body truncated: got "
                    + (n - left) + " of " + n);
            b.write(chunk, 0, r);
            left -= r;
        }
        return b.toByteArray();
    }
}
