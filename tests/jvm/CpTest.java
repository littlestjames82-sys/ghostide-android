package com.ghostide.app;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** CompanionHub tests (DevDen Companion Phase 1,
 * read-only): pairing code lifecycle + rate limit,
 * hashed-token persistence, unpaired/revoked/disabled
 * gates, loopback-only ingest decision, event ring +
 * snapshot shape, diff/log sharing gates (off = 403
 * and no bytes in the snapshot), secret stripping,
 * and the long-poll wake. IdeServer's socket layer
 * (headers, LAN bind) is device-tested separately;
 * everything decidable without sockets is here. */
public class CpTest {
    static int ok = 0, fail = 0;

    static void check(boolean cond, String label) {
        if (cond) { ok++; System.out.println("  PASS " + label); }
        else { fail++; System.out.println("  FAIL " + label); }
    }

    static final class MemStore
            implements CompanionHub.Store {
        String saved = null;
        public String load() { return saved; }
        public void save(String s) { saved = s; }
        public void clear() { saved = null; }
    }

    static Map<String, Object> event(String type,
            Map<String, Object> payload) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("type", type);
        e.put("payload", payload);
        return e;
    }

    static Map<String, Object> payload(Object... kv) {
        Map<String, Object> p = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2)
            p.put(String.valueOf(kv[i]), kv[i + 1]);
        return p;
    }

    public static void main(String[] args) throws Exception {
        long t0 = 1_700_000_000_000L;
        MemStore store = new MemStore();
        CompanionHub hub = new CompanionHub(store);

        // ---- disabled by default ----
        check(!hub.enabled(), "companion off by default");
        check(hub.currentCode(t0) == null,
              "no pairing code while disabled");
        check(hub.pair("123456", "DevDen TV",
                  "192.168.1.9", t0).status == 403,
              "pair while disabled is 403");
        check(hub.readGate("anything", t0) == 403,
              "read while disabled is 403 (token kept)");
        check("403".equals(hub.ingest(event(
                  "heartbeat", payload("state", "idle")),
                  t0)[0]),
              "ingest while disabled refused, not buffered");

        // ---- ingest gate decision ----
        check(CompanionHub.ingestGate(true) == 0,
              "ingest gate: loopback allowed");
        check(CompanionHub.ingestGate(false) == 403,
              "ingest gate: LAN refused even paired");

        // ---- pairing ----
        hub.setEnabled(true, t0);
        String code = hub.currentCode(t0);
        check(code != null && code.length() == 6,
              "enable mints a 6-digit code");
        check(hub.pair("000000".equals(code)
                  ? "111111" : "000000",
                  "DevDen TV", "192.168.1.9", t0).status
                  == 401,
              "bad code is 401");
        CompanionHub.PairResult paired = hub.pair(code,
            "Living room", "192.168.1.9", t0 + 1000);
        check(paired.status == 200
                  && paired.token != null
                  && paired.token.length() == 64
                  && paired.deviceId != null,
              "good code pairs, 256-bit token issued once");
        check(hub.pair(code, "Again", "192.168.1.9",
                  t0 + 2000).status == 401,
              "pairing code is single-use");
        check(hub.readGate(paired.token, t0) == 0,
              "paired token passes the read gate");
        check(hub.readGate("deadbeef", t0) == 401,
              "unknown token is 401 unpaired");
        check(hub.readGate(null, t0) == 401,
              "missing token is 401 unpaired");
        check(hub.readGate("", t0) == 401,
              "empty token is 401 unpaired");

        // ---- hashed at rest ----
        check(store.saved != null
                  && !store.saved.contains(paired.token),
              "persisted record has no plaintext token");
        check(store.saved.contains(
                  CompanionHub.sha256Hex(paired.token)),
              "persisted record holds the token hash");
        CompanionHub reloaded = new CompanionHub(store);
        check(reloaded.enabled(),
              "enabled setting survives reload");
        check(reloaded.readGate(paired.token, t0) == 0,
              "paired device survives reload (hash verify)");
        check(!reloaded.devicesJson()
                  .contains(paired.token)
                  && !reloaded.devicesJson().contains(
                      CompanionHub.sha256Hex(paired.token)),
              "device metadata leaks neither token nor hash");

        // ---- rate limit ----
        CompanionHub hub2 = new CompanionHub(new MemStore());
        hub2.setEnabled(true, t0);
        String code2 = hub2.currentCode(t0);
        String wrong = "000000".equals(code2)
            ? "111111" : "000000";
        int last = 0;
        for (int i = 0; i < 5; i++)
            last = hub2.pair(wrong, "x", "10.0.0.5",
                t0 + i).status;
        check(last == 401, "5th wrong code still 401");
        check(hub2.pair(code2, "x", "10.0.0.5",
                  t0 + 10).status == 429,
              "locked source gets 429 even with good code");
        check(hub2.pair(code2, "x", "10.0.0.6",
                  t0 + 10).status == 200,
              "lockout is per-source, not global");
        long afterLock = t0
            + CompanionHub.PAIR_LOCK_MS + 20;
        check(hub2.pair(hub2.currentCode(afterLock),
                  "x", "10.0.0.5", afterLock).status == 200,
              "lockout expires");

        // ---- code expiry ----
        CompanionHub hub3 = new CompanionHub(new MemStore());
        hub3.setEnabled(true, t0);
        String code3 = hub3.currentCode(t0);
        check(hub3.pair(code3, "x", "10.0.0.7",
                  t0 + CompanionHub.CODE_TTL_MS + 1)
                  .status == 401,
              "expired code is 401");

        // ---- ingest + session derivation ----
        Map<String, Object> started = event(
            "session.started", payload(
                "repo", "ghostslice-rs",
                "branch", "feat/x",
                "taskSummary", "Fix ranking",
                "sharing", payload(
                    "diffs", Boolean.FALSE,
                    "logs", Boolean.FALSE)));
        started.put("sessionId", "sess-1");
        String[] r = hub.ingest(started, t0 + 3000);
        check("200".equals(r[0]) && "1".equals(r[2]),
              "session.started ingested");
        Map<String, Object> approval = event(
            "approval.requested", payload(
                "approvalId", "approval-1",
                "actionSummary", "Run tests",
                "exactAction", "cargo test --workspace",
                "actionHash", "forged-hash",
                "risk", "medium",
                "expiresAt", "2026-12-16T23:59:00Z",
                "token", "should-be-stripped"));
        approval.put("sessionId", "sess-1");
        hub.ingest(approval, t0 + 4000);
        Map<String, Object> changed = event(
            "file.changed", payload(
                "path", "src/rank.rs",
                "additions", Double.valueOf(6),
                "deletions", Double.valueOf(2)));
        changed.put("sessionId", "sess-1");
        List<Object> diffLines = new ArrayList<>();
        diffLines.add("@@ -1 +1 @@");
        diffLines.add("-old secret line");
        diffLines.add("+new line");
        changed.put("diff", payload(
            "path", "src/rank.rs",
            "additions", Double.valueOf(6),
            "deletions", Double.valueOf(2),
            "lines", diffLines));
        List<Object> logs = new ArrayList<>();
        logs.add("[agent] waiting secret log");
        changed.put("logLines", logs);
        hub.ingest(changed, t0 + 5000);

        String snap = hub.snapshotJson("Test phone",
            t0 + 6000);
        check(snap.contains("\"sessionId\":\"sess-1\"")
                  && snap.contains("\"repo\":\"ghostslice-rs\"")
                  && snap.contains("\"state\":\"waiting\""),
              "snapshot carries derived session state");
        check(snap.contains("\"pendingApproval\"")
                  && snap.contains("cargo test --workspace"),
              "snapshot carries the pending approval");
        check(snap.contains(CompanionHub.sha256Hex(
                  "devden-companion-v1\n"
                  + "cargo test --workspace"))
                  && !snap.contains("forged-hash"),
              "actionHash recomputed, never trusted");
        check(!snap.contains("should-be-stripped"),
              "secret-shaped payload keys stripped");
        check(!snap.contains(paired.token),
              "snapshot never contains the pairing token");
        check(snap.contains("\"nextSeq\":4"),
              "seq is monotonic, nextSeq after 3 events");

        // ---- diff/log gates: off = 403, no bytes ----
        check(!hub.shareDiffs() && !hub.shareLogs(),
              "sharing toggles default off");
        String[] page = hub.diffPage("sess-1",
            "src/rank.rs", 0, 50);
        check("403".equals(page[0])
                  && !page[1].contains("secret line"),
              "diffs off: 403 and no diff bytes");
        page = hub.logPage("sess-1", 0, 50);
        check("403".equals(page[0])
                  && !page[1].contains("secret log"),
              "logs off: 403 and no log bytes");
        check(!snap.contains("secret log")
                  && snap.contains("\"logTail\":[]"),
              "logs off: snapshot log tail is empty");
        check(!snap.contains("secret line"),
              "snapshot never carries diff bodies");

        hub.setSharing(Boolean.TRUE, Boolean.TRUE);
        page = hub.diffPage("sess-1", "src/rank.rs", 1, 1);
        check("200".equals(page[0])
                  && page[1].contains("-old secret line")
                  && page[1].contains("\"totalLines\":3"),
              "diffs on: paginated diff served");
        page = hub.logPage("sess-1", 0, 50);
        check("200".equals(page[0])
                  && page[1].contains("secret log"),
              "logs on: log page served");
        check("404".equals(hub.diffPage("nope",
                  "src/rank.rs", 0, 50)[0]),
              "unknown session diff is 404");
        check("404".equals(hub.diffPage("sess-1",
                  "src/missing.rs", 0, 50)[0]),
              "unknown file diff is 404");
        check(hub.snapshotJson("Test phone", t0)
                  .contains("secret log"),
              "logs on: snapshot log tail populated");

        // ---- new session resets sharing ----
        Map<String, Object> started2 = event(
            "session.started", payload(
                "repo", "other", "branch", "main",
                "taskSummary", "Next task"));
        started2.put("sessionId", "sess-2");
        hub.ingest(started2, t0 + 7000);
        check(!hub.shareDiffs() && !hub.shareLogs(),
              "new session resets sharing to off");
        check("403".equals(hub.diffPage("sess-2",
                  "src/rank.rs", 0, 50)[0]),
              "previous session diff not served anew");

        // ---- unknown event type refused ----
        check("400".equals(hub.ingest(event(
                  "tool.exfiltrate", payload()), t0)[0]),
              "unknown event type is 400");

        // ---- events long-poll ----
        String ev = hub.eventsJson(0, 0, t0);
        check(ev.contains("\"seq\":1")
                  && ev.contains("session.started"),
              "events since=0 returns the ring");
        ev = hub.eventsJson(hub.nextSeq() - 1, 0, t0);
        check(ev.contains("\"events\":[]"),
              "events at head returns empty");
        final CompanionHub pollHub = hub;
        final long since = hub.nextSeq() - 1;
        final String[] pollOut = new String[1];
        Thread poller = new Thread(new Runnable() {
            @Override public void run() {
                try {
                    pollOut[0] = pollHub.eventsJson(
                        since, 5000,
                        System.currentTimeMillis());
                } catch (InterruptedException e) {
                    pollOut[0] = "interrupted";
                }
            }
        });
        long pollStart = System.currentTimeMillis();
        poller.start();
        Thread.sleep(150);
        hub.ingest(event("agent.message",
            payload("text", "Working on it.")), t0 + 8000);
        poller.join(4000);
        check(pollOut[0] != null
                  && pollOut[0].contains("Working on it.")
                  && System.currentTimeMillis() - pollStart
                      < 3000,
              "long-poll wakes on ingest");

        // ---- revoke / disable ----
        check(hub.revoke(paired.deviceId),
              "revoke removes the device");
        check(hub.readGate(paired.token, t0) == 401,
              "revoked token is 401");
        check(!hub.revoke(paired.deviceId),
              "double revoke reports false");
        CompanionHub.PairResult again = hub.pair(
            hub.currentCode(t0), "Living room",
            "192.168.1.9", t0 + 9000);
        check(again.status == 200,
              "re-pair after revoke works");
        hub.setEnabled(false, t0 + 10000);
        check(hub.readGate(again.token, t0) == 403,
              "disabled reads 403, token not burned");
        check(hub.currentCode(t0) == null,
              "disable kills the pairing code");
        hub.setEnabled(true, t0 + 11000);
        check(hub.readGate(again.token, t0) == 0,
              "re-enable reconnects without re-pairing");
        hub.revokeAll();
        check(hub.readGate(again.token, t0) == 401
                  && hub.deviceCount() == 0,
              "revoke-all cuts every device");

        System.out.println("CPTEST: " + ok + " passed, "
            + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
