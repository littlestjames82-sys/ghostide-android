package com.ghostide.app;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;

/**
 * DevDen TV Companion Phase 1 (read-only): the phone
 * half of the companion protocol v1.
 *
 * The WebView agent loop emits protocol events to
 * IdeServer over loopback (POST /api/companion/ingest);
 * this hub owns the session state and the event ring
 * buffer, and serves a paired DevDen backend over the
 * LAN (pair / session / events long-poll / diff / log).
 * Phase 1 is READ-ONLY: there is no approval-decision
 * channel here at all - approvals stay on the phone.
 * Signed TV approvals are Phase 2.
 *
 * Security posture:
 * - Companion is off until the user explicitly enables
 *   it on the phone; only then does IdeServer bind the
 *   LAN socket (shared ownership with preview sharing).
 * - Pairing is a 6-digit code shown on the phone,
 *   single-use, 10-minute expiry, rate-limited per
 *   source. A successful pair mints a 256-bit token;
 *   only its SHA-256 hash is kept (in memory and in
 *   the persisted record, which IdeServer stores
 *   AES-256-GCM-encrypted under the Android Keystore
 *   via GitTokenStore - see GitTokenKeystore
 *   .forCompanion). The plaintext token is returned
 *   once, to the pairing caller, and never logged,
 *   never put in a snapshot, and never accepted for
 *   any other /api route (it is not a PairHub token).
 * - Diff and log bodies are served only while the
 *   per-session sharing toggles are on (default off,
 *   reset off on a new session unless the emitter
 *   states the phone-side toggle state). With a
 *   toggle off the endpoints answer 403 and no diff
 *   or log bytes leave the phone; the snapshot also
 *   carries no log tail while logs are off.
 * - Ingest is loopback-only (enforced in IdeServer
 *   and mirrored as a pure decision here): a LAN
 *   device can never inject session events, even
 *   with a valid companion token.
 * - Event payloads are sanitized on ingest: secret-
 *   shaped keys are stripped recursively, text is
 *   length-capped, unknown event types are refused.
 *
 * This class is plain Java (no Android, no socket
 * types) so CpTest can drive the whole state machine
 * on a JVM, like PairHub / PreviewSupport. IdeServer
 * owns sockets, headers, and the LAN bind.
 */
final class CompanionHub {

    static final int PROTOCOL_VERSION = 1;
    static final int MAX_EVENTS = 500;
    static final int SNAPSHOT_EVENTS = 100;
    static final int MAX_LOG_LINES = 1000;
    static final int MAX_DIFF_FILES = 64;
    static final int MAX_DIFF_LINES = 2000;
    static final int MAX_LINE_CHARS = 500;
    static final long CODE_TTL_MS = 10L * 60 * 1000;
    static final int MAX_PAIR_FAILS = 5;
    static final long PAIR_WINDOW_MS = 600_000L;
    static final long PAIR_LOCK_MS = 600_000L;

    /** Persistence seam: IdeServer backs this with a
     * Keystore-encrypted GitTokenStore file; tests use
     * an in-memory fake. The serialized form contains
     * token HASHES only, never a plaintext token. */
    interface Store {
        String load();
        void save(String serialized) throws Exception;
        void clear();
    }

    static final class Device {
        String id;
        String name;
        String tokenHash;
        long pairedAt;
        long lastSeen;
    }

    static final class PairResult {
        int status;
        String error;
        String token;
        String deviceId;
    }

    private static final Set<String> EVENT_TYPES =
        new HashSet<>();
    static {
        EVENT_TYPES.add("session.started");
        EVENT_TYPES.add("task.updated");
        EVENT_TYPES.add("tool.proposed");
        EVENT_TYPES.add("tool.executed");
        EVENT_TYPES.add("approval.requested");
        EVENT_TYPES.add("approval.resolved");
        EVENT_TYPES.add("file.changed");
        EVENT_TYPES.add("build.result");
        EVENT_TYPES.add("test.result");
        EVENT_TYPES.add("agent.message");
        EVENT_TYPES.add("session.ended");
        EVENT_TYPES.add("heartbeat");
    }

    private static final Set<String> SECRET_KEYS =
        new HashSet<>();
    static {
        SECRET_KEYS.add("token");
        SECRET_KEYS.add("companiontoken");
        SECRET_KEYS.add("pairtoken");
        SECRET_KEYS.add("secret");
        SECRET_KEYS.add("password");
        SECRET_KEYS.add("authorization");
        SECRET_KEYS.add("pairingcode");
    }

    private final Store store;
    private final SecureRandom random =
        new SecureRandom();
    private boolean persistent = true;

    private boolean enabled = false;
    private boolean shareDiffs = false;
    private boolean shareLogs = false;
    private String pairingCode = null;
    private long pairingCodeExpiresAt = 0;
    private final Map<String, Device> devices =
        new LinkedHashMap<>();
    private final Map<String, long[]> pairFails =
        new HashMap<>();

    // Session state, derived from ingested events.
    private String sessionId = "";
    private String repo = "";
    private String branch = "";
    private String task = "";
    private String state = "idle";
    private String startedAt = null;
    private final List<Map<String, Object>> events =
        new ArrayList<>();
    private long nextSeq = 1;
    private Map<String, Object> pendingApproval = null;
    private final Map<String, Map<String, Object>>
        filesTouched = new LinkedHashMap<>();
    private Map<String, Object> latestTest = null;
    private Map<String, Object> latestBuild = null;
    private final Map<String, DiffFile> diffs =
        new LinkedHashMap<>();
    private final List<String> logLines =
        new ArrayList<>();

    private static final class DiffFile {
        int additions;
        int deletions;
        List<String> lines = new ArrayList<>();
    }

    CompanionHub(Store store) {
        this.store = store;
        if (store == null) {
            persistent = false;
            return;
        }
        try {
            String saved = store.load();
            if (saved != null && !saved.isEmpty())
                deserialize(saved);
        } catch (Exception e) {
            // A store that will not read must not wedge
            // the server: start disabled and unpaired,
            // and say persistence is unavailable.
            persistent = false;
            enabled = false;
            devices.clear();
        }
        if (enabled) mintCode(System.currentTimeMillis());
    }

    // ---------------- settings / pairing code ----------------

    synchronized boolean enabled() { return enabled; }
    synchronized boolean shareDiffs() { return shareDiffs; }
    synchronized boolean shareLogs() { return shareLogs; }
    synchronized boolean persistent() { return persistent; }
    synchronized int deviceCount() { return devices.size(); }

    /** Enable/disable is the user's explicit phone-side
     * act. Enabling mints a fresh pairing code;
     * disabling kills the code and wakes long-polls so
     * they answer honestly instead of hanging. Paired
     * devices survive a disable (re-enable reconnects
     * without re-pairing); revoke is the hard cut. */
    synchronized void setEnabled(boolean on, long now) {
        enabled = on;
        if (on) {
            mintCode(now);
        } else {
            pairingCode = null;
            pairingCodeExpiresAt = 0;
        }
        persistLocked();
        notifyAll();
    }

    synchronized void setSharing(Boolean diffs,
                                 Boolean logs) {
        if (diffs != null) shareDiffs = diffs;
        if (logs != null) shareLogs = logs;
        persistLocked();
        notifyAll();
    }

    synchronized String regenerateCode(long now) {
        if (!enabled) return null;
        mintCode(now);
        return pairingCode;
    }

    private void mintCode(long now) {
        pairingCode = String.format(Locale.US, "%06d",
            random.nextInt(1000000));
        pairingCodeExpiresAt = now + CODE_TTL_MS;
    }

    /** The live code for the phone UI (loopback status
     * only), or null when disabled/expired. An expired
     * code is replaced so the panel always shows a
     * code that works while companion is on. */
    synchronized String currentCode(long now) {
        if (!enabled) return null;
        if (pairingCode == null
                || now > pairingCodeExpiresAt)
            mintCode(now);
        return pairingCode;
    }

    synchronized long codeExpiresAt() {
        return pairingCodeExpiresAt;
    }

    // ---------------- pairing / token verify ----------------

    /** POST /api/companion/pair decision + mint.
     * 403 disabled, 429 rate-limited, 401 bad/expired
     * code, 200 with the one-time plaintext token. */
    synchronized PairResult pair(String code,
                                 String deviceName,
                                 String sourceIp,
                                 long now) {
        PairResult r = new PairResult();
        if (!enabled) {
            r.status = 403;
            r.error = "companion is disabled on the phone";
            return r;
        }
        String ip = sourceIp == null ? "?" : sourceIp;
        long[] rec = pairFails.get(ip);
        if (rec != null && rec[2] > now) {
            r.status = 429;
            r.error = "too many pairing attempts, "
                + "try again later";
            return r;
        }
        String given = code == null ? "" : code.trim();
        boolean ok = pairingCode != null
            && now <= pairingCodeExpiresAt
            && constantTimeEquals(pairingCode, given);
        if (!ok) {
            if (rec == null
                    || now - rec[1] > PAIR_WINDOW_MS)
                rec = new long[]{0, now, 0};
            rec[0] += 1;
            if (rec[0] >= MAX_PAIR_FAILS)
                rec[2] = now + PAIR_LOCK_MS;
            pairFails.put(ip, rec);
            r.status = 401;
            r.error = "bad or expired pairing code";
            return r;
        }
        pairFails.remove(ip);
        // Single-use: the code that just paired is dead.
        mintCode(now);
        Device d = new Device();
        d.id = hex(randomBytes(8));
        d.name = cap(deviceName == null
            || deviceName.trim().isEmpty()
            ? "DevDen TV" : deviceName.trim(), 64);
        String token = hex(randomBytes(32));
        d.tokenHash = sha256Hex(token);
        d.pairedAt = now;
        d.lastSeen = now;
        devices.put(d.id, d);
        persistLocked();
        r.status = 200;
        r.token = token;
        r.deviceId = d.id;
        return r;
    }

    /** The read gate: 0 allowed, 403 disabled (the
     * backend keeps its token and shows stale), 401
     * unpaired/revoked/unknown token (the backend
     * drops its token and shows NOT PAIRED). */
    synchronized int readGate(String token, long now) {
        if (!enabled) return 403;
        return verifyLocked(token, now) != null ? 0 : 401;
    }

    synchronized Device verify(String token, long now) {
        if (!enabled) return null;
        return verifyLocked(token, now);
    }

    private Device verifyLocked(String token, long now) {
        if (token == null || token.isEmpty()) return null;
        String hash = sha256Hex(token.trim());
        Device found = null;
        for (Device d : devices.values()) {
            // Compare against every device without an
            // early exit on the hash itself.
            if (constantTimeEquals(d.tokenHash, hash))
                found = d;
        }
        if (found != null) found.lastSeen = now;
        return found;
    }

    synchronized boolean revoke(String deviceId) {
        boolean removed = deviceId != null
            && devices.remove(deviceId) != null;
        if (removed) {
            persistLocked();
            notifyAll();
        }
        return removed;
    }

    synchronized void revokeAll() {
        if (!devices.isEmpty()) {
            devices.clear();
            persistLocked();
        }
        notifyAll();
    }

    /** Paired-device metadata for the phone UI. Token
     * hashes never leave the hub. */
    synchronized String devicesJson() {
        StringBuilder b = new StringBuilder("[");
        boolean first = true;
        for (Device d : devices.values()) {
            if (!first) b.append(',');
            first = false;
            b.append("{\"deviceId\":").append(Json.quote(d.id))
             .append(",\"deviceName\":")
             .append(Json.quote(d.name))
             .append(",\"pairedAt\":")
             .append(Json.quote(iso(d.pairedAt)))
             .append(",\"lastSeen\":")
             .append(Json.quote(iso(d.lastSeen)))
             .append('}');
        }
        return b.append(']').toString();
    }

    // ---------------- ingest (loopback emitter) ----------------

    /** Pure ingest gate, mirrored in IdeServer: only a
     * loopback caller may inject events. A LAN caller
     * is refused even with a valid companion token -
     * the token is a read credential, never a write. */
    static int ingestGate(boolean loopback) {
        return loopback ? 0 : 403;
    }

    /**
     * Ingest one emitter message. Accepted shapes:
     *   {"type": "...", "payload": {...},
     *    "sessionId": "...",            (optional)
     *    "diff": {"path","additions","deletions",
     *             "lines":[...]},       (optional)
     *    "logLines": ["...", ...]}      (optional)
     *   {"event": { ...same... }}
     *   {"events": [ {...}, {...} ]}
     * Returns {status, errorOrNull, acceptedCount}.
     * Refused while companion is disabled: nothing is
     * buffered for later sharing that the user had not
     * yet agreed to share. The emitter re-states
     * session.started when it sees companion turn on.
     */
    synchronized String[] ingest(Map<String, Object> body,
                                 long now) {
        if (!enabled)
            return new String[]{"403",
                "companion is disabled on the phone", "0"};
        List<Map<String, Object>> batch =
            new ArrayList<>();
        Object evs = body.get("events");
        Object single = body.get("event");
        if (evs instanceof List) {
            for (Object o : (List<?>) evs)
                if (o instanceof Map)
                    batch.add(Json.obj(o));
        } else if (single instanceof Map) {
            batch.add(Json.obj(single));
        } else {
            batch.add(body);
        }
        int accepted = 0;
        for (Map<String, Object> item : batch) {
            String err = ingestOneLocked(item, now);
            if (err != null) {
                if (accepted > 0) notifyAll();
                return new String[]{"400", err,
                    String.valueOf(accepted)};
            }
            accepted++;
        }
        if (accepted > 0) notifyAll();
        return new String[]{"200", null,
            String.valueOf(accepted)};
    }

    private String ingestOneLocked(
            Map<String, Object> item, long now) {
        String type = Json.str(item, "type", "");
        if (!EVENT_TYPES.contains(type))
            return "unknown companion event type: "
                + cap(type, 64);
        Object payloadObj = item.get("payload");
        Map<String, Object> payload =
            payloadObj instanceof Map
                ? sanitizeMap(Json.obj(payloadObj), 0)
                : new LinkedHashMap<String, Object>();
        String sid = Json.str(item, "sessionId", "");
        if (sid.isEmpty())
            sid = Json.str(payload, "sessionId", "");
        if (type.equals("session.started")) {
            startSessionLocked(sid, payload, now);
        } else if (!sid.isEmpty()
                && !sid.equals(sessionId)) {
            // A new session without a started event:
            // adopt it clean rather than mixing two
            // sessions' files/diffs/logs.
            startSessionLocked(sid,
                new LinkedHashMap<String, Object>(), now);
        }
        if (sessionId.isEmpty())
            sessionId = sid.isEmpty()
                ? "ghostide-session" : sid;
        applyEventLocked(type, payload, now);
        if (type.equals("approval.requested")
                && pendingApproval != null)
            // The ring-buffer copy carries the recomputed
            // hash too, never the wire's claim.
            payload.put("actionHash",
                pendingApproval.get("actionHash"));
        Map<String, Object> event =
            new LinkedHashMap<>();
        event.put("protocolVersion",
            Integer.valueOf(PROTOCOL_VERSION));
        event.put("seq", Long.valueOf(nextSeq++));
        event.put("sessionId", sessionId);
        String ts = Json.str(item, "ts", "");
        event.put("ts", ts.isEmpty() ? iso(now)
            : cap(ts, 40));
        event.put("type", type);
        event.put("payload", payload);
        events.add(event);
        while (events.size() > MAX_EVENTS)
            events.remove(0);
        Object diffObj = item.get("diff");
        if (diffObj instanceof Map)
            storeDiffLocked(Json.obj(diffObj));
        Object logObj = item.get("logLines");
        if (logObj instanceof List)
            appendLogLocked((List<?>) logObj);
        return null;
    }

    private void startSessionLocked(String sid,
            Map<String, Object> payload, long now) {
        boolean fresh = sid.isEmpty()
            || !sid.equals(sessionId);
        if (fresh) {
            sessionId = sid.isEmpty()
                ? "ghostide-session-" + now : sid;
            filesTouched.clear();
            diffs.clear();
            logLines.clear();
            pendingApproval = null;
            latestTest = null;
            latestBuild = null;
            // Per-session sharing defaults OFF. The
            // emitter may state the phone-side toggle
            // state in the started payload; absent
            // that, a new session never inherits the
            // previous session's sharing.
            Object sharing = payload.get("sharing");
            if (sharing instanceof Map) {
                Map<String, Object> sh =
                    Json.obj(sharing);
                shareDiffs = Boolean.TRUE.equals(
                    sh.get("diffs"));
                shareLogs = Boolean.TRUE.equals(
                    sh.get("logs"));
            } else {
                shareDiffs = false;
                shareLogs = false;
            }
            persistLocked();
        }
        repo = cap(Json.str(payload, "repo", repo), 128);
        branch = cap(Json.str(payload, "branch",
            branch), 128);
        task = cap(Json.str(payload, "taskSummary",
            Json.str(payload, "task", task)), 280);
        state = "running";
        startedAt = iso(now);
    }

    private void applyEventLocked(String type,
            Map<String, Object> p, long now) {
        if (type.equals("task.updated")) {
            String headline = Json.str(p, "headline", "");
            if (!headline.isEmpty())
                task = cap(headline, 280);
            String st = Json.str(p, "state", "");
            if (isState(st)) state = st;
        } else if (type.equals("approval.requested")) {
            pendingApproval = approvalView(p);
            state = "waiting";
        } else if (type.equals("approval.resolved")) {
            String id = Json.str(p, "approvalId", "");
            if (pendingApproval != null
                    && id.equals(Json.str(
                        pendingApproval, "approvalId", "")))
                pendingApproval = null;
            if (state.equals("waiting")) state = "running";
        } else if (type.equals("file.changed")) {
            String path = cap(Json.str(p, "path", ""), 256);
            if (!path.isEmpty()) {
                Map<String, Object> f =
                    new LinkedHashMap<>();
                f.put("path", path);
                f.put("additions", Integer.valueOf(
                    Math.max(0, Json.num(p, "additions", 0))));
                f.put("deletions", Integer.valueOf(
                    Math.max(0, Json.num(p, "deletions", 0))));
                filesTouched.put(path, f);
            }
        } else if (type.equals("test.result")) {
            latestTest = resultView(p);
        } else if (type.equals("build.result")) {
            latestBuild = resultView(p);
        } else if (type.equals("session.ended")) {
            String st = Json.str(p, "state", "");
            state = isState(st) ? st : "done";
            pendingApproval = null;
        } else if (type.equals("heartbeat")) {
            String st = Json.str(p, "state", "");
            if (isState(st)
                    && pendingApproval == null)
                state = st;
        }
    }

    private static boolean isState(String st) {
        return st.equals("thinking")
            || st.equals("running")
            || st.equals("waiting")
            || st.equals("idle")
            || st.equals("done")
            || st.equals("failed");
    }

    private Map<String, Object> approvalView(
            Map<String, Object> p) {
        Map<String, Object> a = new LinkedHashMap<>();
        a.put("approvalId",
            cap(Json.str(p, "approvalId", ""), 128));
        a.put("actionSummary",
            cap(Json.str(p, "actionSummary", ""), 280));
        String exact = cap(
            Json.str(p, "exactAction", ""), 2000);
        a.put("exactAction", exact);
        String hash = Json.str(p, "actionHash", "");
        // The hash is recomputed, never trusted from
        // the wire: SHA-256 of the protocol prefix +
        // exact action (same rule DevDen validates).
        a.put("actionHash", exact.isEmpty()
            ? cap(hash, 128)
            : sha256Hex("devden-companion-v1\n" + exact));
        String risk = Json.str(p, "risk", "medium");
        a.put("risk", risk.equals("low")
            || risk.equals("high") ? risk : "medium");
        a.put("expiresAt",
            cap(Json.str(p, "expiresAt", ""), 40));
        return a;
    }

    private Map<String, Object> resultView(
            Map<String, Object> p) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("ok", Boolean.valueOf(
            Boolean.TRUE.equals(p.get("ok"))));
        r.put("summary",
            cap(Json.str(p, "summary", ""), 280));
        Object counts = p.get("counts");
        r.put("counts", counts instanceof Map
            ? sanitizeMap(Json.obj(counts), 0)
            : new LinkedHashMap<String, Object>());
        return r;
    }

    private void storeDiffLocked(Map<String, Object> d) {
        String path = cap(Json.str(d, "path", ""), 256);
        if (path.isEmpty()) return;
        if (!diffs.containsKey(path)
                && diffs.size() >= MAX_DIFF_FILES) {
            // Evict the oldest file rather than grow.
            String first = diffs.keySet().iterator().next();
            diffs.remove(first);
        }
        DiffFile f = new DiffFile();
        f.additions = Math.max(0,
            Json.num(d, "additions", 0));
        f.deletions = Math.max(0,
            Json.num(d, "deletions", 0));
        Object lines = d.get("lines");
        if (lines instanceof List) {
            for (Object o : (List<?>) lines) {
                if (f.lines.size() >= MAX_DIFF_LINES)
                    break;
                f.lines.add(cap(String.valueOf(o),
                    MAX_LINE_CHARS));
            }
        }
        diffs.put(path, f);
        Map<String, Object> touched =
            new LinkedHashMap<>();
        touched.put("path", path);
        touched.put("additions",
            Integer.valueOf(f.additions));
        touched.put("deletions",
            Integer.valueOf(f.deletions));
        filesTouched.put(path, touched);
    }

    private void appendLogLocked(List<?> lines) {
        for (Object o : lines) {
            logLines.add(cap(String.valueOf(o),
                MAX_LINE_CHARS));
            while (logLines.size() > MAX_LOG_LINES)
                logLines.remove(0);
        }
    }

    // ---------------- snapshot / events / paging ----------------

    synchronized String sessionId() { return sessionId; }
    synchronized long nextSeq() { return nextSeq; }

    /** The snapshot shape the DevDen LAN client
     * normalizes (mirrors its fake-phone contract):
     * session, recent events, nextSeq, pendingApproval,
     * filesTouched, latestTest/Build, diffFiles
     * metadata, and a log tail ONLY while log sharing
     * is on. No diff/log bodies ride the snapshot. */
    synchronized String snapshotJson(String deviceLabel,
                                     long now) {
        StringBuilder b = new StringBuilder();
        b.append("{\"protocolVersion\":")
         .append(PROTOCOL_VERSION)
         .append(",\"demo\":false")
         .append(",\"source\":\"ghostide-lan\"")
         .append(",\"readOnly\":true,\"phase\":1")
         .append(",\"generatedAt\":")
         .append(Json.quote(iso(now)))
         .append(",\"device\":{\"label\":")
         .append(Json.quote(cap(deviceLabel == null
             || deviceLabel.isEmpty()
             ? "GhostIDE phone" : deviceLabel, 64)))
         .append(",\"demo\":false,\"state\":\"live\"}")
         .append(",\"session\":").append(sessionJsonLocked())
         .append(",\"events\":[");
        int from = Math.max(0,
            events.size() - SNAPSHOT_EVENTS);
        for (int i = from; i < events.size(); i++) {
            if (i > from) b.append(',');
            b.append(writeJson(events.get(i)));
        }
        b.append("],\"nextSeq\":").append(nextSeq)
         .append(",\"pendingApproval\":")
         .append(pendingApproval == null ? "null"
             : writeJson(pendingApproval))
         .append(",\"filesTouched\":[");
        boolean first = true;
        for (Map<String, Object> f
                : filesTouched.values()) {
            if (!first) b.append(',');
            first = false;
            b.append(writeJson(f));
        }
        b.append("],\"latestTest\":")
         .append(latestTest == null ? "null"
             : writeJson(latestTest))
         .append(",\"latestBuild\":")
         .append(latestBuild == null ? "null"
             : writeJson(latestBuild))
         .append(",\"diffFiles\":[");
        first = true;
        for (Map.Entry<String, DiffFile> e
                : diffs.entrySet()) {
            if (!first) b.append(',');
            first = false;
            b.append("{\"path\":")
             .append(Json.quote(e.getKey()))
             .append(",\"additions\":")
             .append(e.getValue().additions)
             .append(",\"deletions\":")
             .append(e.getValue().deletions)
             .append(",\"lineCount\":")
             .append(e.getValue().lines.size())
             .append('}');
        }
        b.append("],\"logTail\":[");
        if (shareLogs) {
            int lf = Math.max(0, logLines.size() - 8);
            for (int i = lf; i < logLines.size(); i++) {
                if (i > lf) b.append(',');
                b.append(Json.quote(logLines.get(i)));
            }
        }
        return b.append("]}").toString();
    }

    private String sessionJsonLocked() {
        StringBuilder b = new StringBuilder();
        b.append("{\"sessionId\":")
         .append(Json.quote(sessionId))
         .append(",\"repo\":").append(Json.quote(repo))
         .append(",\"branch\":")
         .append(Json.quote(branch))
         .append(",\"task\":").append(Json.quote(task))
         .append(",\"state\":").append(Json.quote(state))
         .append(",\"startedAt\":")
         .append(startedAt == null ? "null"
             : Json.quote(startedAt))
         .append(",\"sharing\":{\"diffs\":")
         .append(shareDiffs)
         .append(",\"logs\":").append(shareLogs)
         .append("},\"demo\":false}");
        return b.toString();
    }

    /** Long-poll: events with seq > since, waiting up
     * to waitMs for the first one. Wakes early on
     * ingest, disable, and revoke so the caller can
     * re-check its gate instead of hanging. The caller
     * (IdeServer) re-verifies the token after the wait:
     * a device revoked mid-poll gets 401, not events. */
    synchronized String eventsJson(long since,
                                   long waitMs,
                                   long now)
            throws InterruptedException {
        long deadline = System.currentTimeMillis()
            + Math.max(0, Math.min(25000, waitMs));
        while (enabled && !hasEventsAfterLocked(since)) {
            long left = deadline
                - System.currentTimeMillis();
            if (left <= 0) break;
            wait(left);
        }
        StringBuilder b = new StringBuilder();
        b.append("{\"protocolVersion\":")
         .append(PROTOCOL_VERSION)
         .append(",\"demo\":false")
         .append(",\"source\":\"ghostide-lan\"")
         .append(",\"readOnly\":true")
         .append(",\"sessionId\":")
         .append(Json.quote(sessionId))
         .append(",\"events\":[");
        boolean first = true;
        int emitted = 0;
        for (Map<String, Object> e : events) {
            long seq = ((Number) e.get("seq")).longValue();
            if (seq <= since) continue;
            if (emitted >= 200) break;
            if (!first) b.append(',');
            first = false;
            b.append(writeJson(e));
            emitted++;
        }
        b.append("],\"nextSeq\":").append(nextSeq)
         .append(",\"pendingApproval\":")
         .append(pendingApproval == null ? "null"
             : writeJson(pendingApproval))
         .append(",\"generatedAt\":")
         .append(Json.quote(iso(
             System.currentTimeMillis())))
         .append('}');
        return b.toString();
    }

    private boolean hasEventsAfterLocked(long since) {
        return !events.isEmpty()
            && ((Number) events.get(events.size() - 1)
                .get("seq")).longValue() > since;
    }

    /** Diff page, or a refusal. Returns
     * {status, json}. Auth is the caller's gate; this
     * enforces sharing-off (403, no bytes), unknown
     * session/file (404), and page bounds. */
    synchronized String[] diffPage(String sid,
                                   String file,
                                   int offset,
                                   int limit) {
        if (!shareDiffs)
            return refusal(403, "diff sharing is off "
                + "on the phone", "sharing_off");
        if (!sid.equals(sessionId))
            return refusal(404,
                "not found in GhostIDE session",
                "not_found");
        DiffFile f = file == null ? null : diffs.get(file);
        if (f == null)
            return refusal(404,
                "not found in GhostIDE session",
                "not_found");
        int off = Math.max(0, offset);
        int lim = Math.max(1, Math.min(200, limit));
        StringBuilder b = new StringBuilder();
        b.append("{\"path\":").append(Json.quote(file))
         .append(",\"additions\":").append(f.additions)
         .append(",\"deletions\":").append(f.deletions)
         .append(",\"offset\":").append(off)
         .append(",\"totalLines\":")
         .append(f.lines.size())
         .append(",\"lines\":[");
        for (int i = off;
                i < Math.min(f.lines.size(), off + lim);
                i++) {
            if (i > off) b.append(',');
            b.append(Json.quote(f.lines.get(i)));
        }
        return new String[]{"200",
            b.append("]}").toString()};
    }

    synchronized String[] logPage(String sid,
                                  int offset,
                                  int limit) {
        if (!shareLogs)
            return refusal(403, "log sharing is off "
                + "on the phone", "sharing_off");
        if (!sid.equals(sessionId))
            return refusal(404,
                "not found in GhostIDE session",
                "not_found");
        int off = Math.max(0, offset);
        int lim = Math.max(1, Math.min(200, limit));
        StringBuilder b = new StringBuilder();
        b.append("{\"offset\":").append(off)
         .append(",\"totalLines\":")
         .append(logLines.size())
         .append(",\"lines\":[");
        for (int i = off;
                i < Math.min(logLines.size(), off + lim);
                i++) {
            if (i > off) b.append(',');
            b.append(Json.quote(logLines.get(i)));
        }
        return new String[]{"200",
            b.append("]}").toString()};
    }

    private static String[] refusal(int status,
                                    String error,
                                    String code) {
        return new String[]{String.valueOf(status),
            "{\"error\":" + Json.quote(error)
            + ",\"code\":" + Json.quote(code) + "}"};
    }

    // ---------------- persistence ----------------

    private void persistLocked() {
        if (store == null) return;
        try {
            store.save(serializeLocked());
        } catch (Exception e) {
            persistent = false;
        }
    }

    /** Line format, hashes only:
     *   v1 / enabled / shareDiffs / shareLogs /
     *   device <id> <hash> <pairedAt> <lastSeen>
     *          <hex(name)>                     */
    synchronized String serializeLocked() {
        StringBuilder b = new StringBuilder("v1\n");
        b.append(enabled ? "1\n" : "0\n");
        b.append(shareDiffs ? "1\n" : "0\n");
        b.append(shareLogs ? "1\n" : "0\n");
        for (Device d : devices.values()) {
            b.append("device ").append(d.id).append(' ')
             .append(d.tokenHash).append(' ')
             .append(d.pairedAt).append(' ')
             .append(d.lastSeen).append(' ')
             .append(hex(d.name.getBytes(
                 StandardCharsets.UTF_8)))
             .append('\n');
        }
        return b.toString();
    }

    private void deserialize(String text) {
        String[] lines = text.split("\n");
        if (lines.length < 4 || !lines[0].equals("v1"))
            return;
        enabled = lines[1].equals("1");
        shareDiffs = lines[2].equals("1");
        shareLogs = lines[3].equals("1");
        for (int i = 4; i < lines.length; i++) {
            String[] p = lines[i].split(" ");
            if (p.length != 6 || !p[0].equals("device"))
                continue;
            Device d = new Device();
            d.id = p[1];
            d.tokenHash = p[2];
            try {
                d.pairedAt = Long.parseLong(p[3]);
                d.lastSeen = Long.parseLong(p[4]);
            } catch (NumberFormatException e) {
                continue;
            }
            d.name = new String(unhex(p[5]),
                StandardCharsets.UTF_8);
            if (!d.id.isEmpty()
                    && d.tokenHash.length() == 64)
                devices.put(d.id, d);
        }
    }

    // ---------------- small pure helpers ----------------

    static String sha256Hex(String text) {
        try {
            MessageDigest md =
                MessageDigest.getInstance("SHA-256");
            return hex(md.digest(text.getBytes(
                StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static boolean constantTimeEquals(String a,
                                      String b) {
        if (a == null || b == null) return false;
        return MessageDigest.isEqual(
            a.getBytes(StandardCharsets.UTF_8),
            b.getBytes(StandardCharsets.UTF_8));
    }

    private byte[] randomBytes(int n) {
        byte[] raw = new byte[n];
        random.nextBytes(raw);
        return raw;
    }

    static String hex(byte[] raw) {
        StringBuilder b = new StringBuilder(raw.length * 2);
        for (byte v : raw)
            b.append(String.format(Locale.US, "%02x",
                v & 0xff));
        return b.toString();
    }

    private static byte[] unhex(String s) {
        if (s.length() % 2 != 0) return new byte[0];
        byte[] out = new byte[s.length() / 2];
        for (int i = 0; i < out.length; i++) {
            int hi = Character.digit(s.charAt(i * 2), 16);
            int lo = Character.digit(
                s.charAt(i * 2 + 1), 16);
            if (hi < 0 || lo < 0) return new byte[0];
            out[i] = (byte) ((hi << 4) | lo);
        }
        return out;
    }

    static String cap(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s
            : s.substring(0, max);
    }

    static String iso(long epochMs) {
        SimpleDateFormat f = new SimpleDateFormat(
            "yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(epochMs));
    }

    /** Strip secret-shaped keys recursively and cap
     * string leaves, so nothing the emitter attached
     * by accident rides to the TV. agent.message text
     * is capped at the protocol's 280 by the caller
     * shape here (key "text"). */
    private Map<String, Object> sanitizeMap(
            Map<String, Object> in, int depth) {
        Map<String, Object> out = new LinkedHashMap<>();
        if (depth > 6) return out;
        for (Map.Entry<String, Object> e
                : in.entrySet()) {
            String key = e.getKey();
            if (key == null) continue;
            if (SECRET_KEYS.contains(key.toLowerCase(
                    Locale.US).replace("-", "")
                    .replace("_", "")))
                continue;
            out.put(cap(key, 64),
                sanitizeValue(key, e.getValue(), depth));
        }
        return out;
    }

    private Object sanitizeValue(String key, Object v,
                                 int depth) {
        if (v instanceof Map)
            return sanitizeMap(Json.obj(v), depth + 1);
        if (v instanceof List) {
            List<Object> out = new ArrayList<>();
            for (Object o : (List<?>) v) {
                if (out.size() >= 100) break;
                out.add(sanitizeValue(key, o, depth + 1));
            }
            return out;
        }
        if (v instanceof String) {
            int max = key.equals("text") ? 280
                : key.equals("exactAction") ? 2000
                : 1000;
            return cap((String) v, max);
        }
        if (v instanceof Number
                || v instanceof Boolean || v == null)
            return v;
        return cap(String.valueOf(v), 1000);
    }

    /** Generic JSON writer for the sanitized maps the
     * hub stores (Json.java parses but does not write
     * arbitrary structures). Numbers that are whole
     * doubles (the parser's shape) print as integers. */
    static String writeJson(Object v) {
        StringBuilder b = new StringBuilder();
        writeJsonInto(b, v);
        return b.toString();
    }

    private static void writeJsonInto(StringBuilder b,
                                      Object v) {
        if (v == null) {
            b.append("null");
        } else if (v instanceof String) {
            b.append(Json.quote((String) v));
        } else if (v instanceof Boolean) {
            b.append(v);
        } else if (v instanceof Number) {
            double d = ((Number) v).doubleValue();
            if (d == Math.floor(d)
                    && !Double.isInfinite(d)
                    && Math.abs(d) < 9.0e15)
                b.append(String.valueOf((long) d));
            else
                b.append(String.valueOf(d));
        } else if (v instanceof Map) {
            b.append('{');
            boolean first = true;
            for (Map.Entry<?, ?> e
                    : ((Map<?, ?>) v).entrySet()) {
                if (!first) b.append(',');
                first = false;
                b.append(Json.quote(
                    String.valueOf(e.getKey())))
                 .append(':');
                writeJsonInto(b, e.getValue());
            }
            b.append('}');
        } else if (v instanceof List) {
            b.append('[');
            boolean first = true;
            for (Object o : (List<?>) v) {
                if (!first) b.append(',');
                first = false;
                writeJsonInto(b, o);
            }
            b.append(']');
        } else {
            b.append(Json.quote(String.valueOf(v)));
        }
    }
}
