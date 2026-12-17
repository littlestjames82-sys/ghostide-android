# DevDen Companion (Phase 1, read-only)

GhostIDE can share its live agent session with DevDen TV
over the home LAN. Phase 1 is **read-only**: the TV watches
(task, tool calls, files touched, test results, a pending
approval's exact action) and approvals stay on the phone.
There is no approval-decision endpoint; a POST to
`/api/companion/approvals/*` is refused
`403 {"code":"phase1_read_only"}`. Signed TV approvals are
Phase 2.

Implementation: `CompanionHub.java` (state machine, pure
Java, JVM-tested by `tests/jvm/CpTest.java`) plus routes in
`IdeServer.java`. The WebView agent loop is the event
source; it POSTs protocol-v1 events to the loopback ingest
endpoint and Java owns the ring buffer — JS never serves
the LAN directly.

## Turning it on

Companion is off by default and the server is loopback-only
until the user enables it on the phone (pair panel /
settings UI drives the loopback control endpoint below).
Enabling binds the LAN socket (`IdeServer.setLanBound`,
shared ownership with web-preview sharing: the socket
stays wide while either is on) and shows a 6-digit pairing
code. The enabled setting and paired devices persist
(Keystore-encrypted `companion-devices.dat`, token hashes
only), so a paired DevDen reconnects after an app restart;
disabling unbinds the LAN socket and refuses reads with
403 without burning paired tokens. Revoke is the hard cut:
a revoked device's next read is 401.

## LAN protocol (paired DevDen backend)

Plain HTTP on the LAN (IdeServer has no TLS; confidentiality
on the home network is the documented residual risk, and
diff/log sharing defaulting off is the mitigation).

| Route | Auth | Notes |
|---|---|---|
| `POST /api/companion/pair` `{code, deviceName}` | pairing code | → `{token, deviceId, protocolVersion: 1}`. Code is single-use, 10-minute expiry, 5 failures/10 min per source locks pairing for 10 min. `401` bad/expired code, `403` companion disabled, `429` rate-limited. The 256-bit token is shown once; only its SHA-256 hash is stored. |
| `GET /api/companion/session` | `X-Companion-Token` | Snapshot: session, recent events, `nextSeq`, `pendingApproval`, `filesTouched`, `latestTest`/`latestBuild`, `diffFiles` metadata, `logTail` (only while log sharing is on). No diff/log bodies ride the snapshot. |
| `GET /api/companion/events?since=<seq>&wait=<s>` | `X-Companion-Token` | Long-poll, `wait` capped at 25 s, wakes on ingest/disable/revoke. The token is re-verified after the wait, so a device revoked mid-poll gets 401, not events. |
| `GET /api/companion/sessions/<id>/diff?file=&offset=&limit=` | `X-Companion-Token` | Line page `{path, additions, deletions, offset, totalLines, lines}`. `403 sharing_off` while diff sharing is off (no diff bytes leave the phone), `404` unknown session/file. |
| `GET /api/companion/sessions/<id>/log?offset=&limit=` | `X-Companion-Token` | Same shape minus path; `403 sharing_off` while log sharing is off. |

Read refusals: `403 companion_disabled` when companion is
off (the backend keeps its token and shows stale), `401
companion_unpaired` for an unknown/revoked token (the
backend drops its token and shows NOT PAIRED). A companion
token is scoped to `/api/companion/*` only — it is not a
pair-mode token and grants nothing on any other route.

Events are protocol v1: `{protocolVersion, seq, sessionId,
ts, type, payload}`, `seq` monotonic for the hub's lifetime
(so it stays monotonic within every session). Types:
`session.started`, `task.updated`, `tool.proposed`,
`tool.executed`, `approval.requested`,
`approval.resolved`, `file.changed`, `build.result`,
`test.result`, `agent.message` (text capped at 280 chars),
`session.ended`, `heartbeat`. `approval.requested` carries
`approvalId`, `actionSummary`, `exactAction`, `actionHash`
(recomputed by the hub as SHA-256 of
`"devden-companion-v1\n" + exactAction`, never trusted from
the wire), `risk`, `expiresAt`.

## Phone-local endpoints (loopback only)

| Route | Notes |
|---|---|
| `GET /api/companion/status` | Pair-panel data: enabled, sharing toggles, live pairing code + expiry, port, `lanBound`, bind error, LAN IPs, paired devices (metadata only), persistence flag. |
| `POST /api/companion/control` | `{enabled, shareDiffs, shareLogs, regenerateCode, revokeDeviceId, revokeAll}` — any subset. Enabling/disabling rebinds the LAN socket; the response is the status object, reporting the bind that is real. |
| `POST /api/companion/ingest` | Emitter intake. Loopback-only: a LAN caller is refused 403 even with a valid companion token. Refused 403 while companion is disabled (nothing is buffered for later sharing); the emitter re-states `session.started` when companion turns on. |

Ingest accepts one event, `{"event": {...}}`, or
`{"events": [...]}`. Each item is
`{type, payload, sessionId?, ts?, diff?, logLines?}` where
`diff` is `{path, additions, deletions, lines}` (staged-file
diff body, stored phone-side and served only while diff
sharing is on) and `logLines` is a list of strings (same
rule for log sharing). Payloads are sanitized on ingest:
secret-shaped keys (`token`, `secret`, `password`,
`authorization`, `pairingCode`, …) are stripped recursively
and strings are length-capped. Unknown event types are
refused 400.

Sharing toggles are per-session and default **off**: a new
`sessionId` resets both off unless the `session.started`
payload states the phone-side toggle state as
`sharing: {diffs, logs}`. The control endpoint can flip
them mid-session.

## Limits

- Ring buffer: last 500 events; snapshot carries the last
  100. Diff store: 64 files × 2000 lines × 500 chars. Log:
  last 1000 lines × 500 chars. Page limit caps at 200 lines.
- Session state is in-memory: an app restart keeps pairing
  and settings, but the session view is empty until the
  emitter re-states it.
- Android background/screen-off survival of IdeServer
  during a shared session is a device-validation gate, not
  yet proven.
- Desktop `server.py` does not implement companion routes
  yet; route parity for `/api/companion/*` is an open item
  for the frontend/desktop workstream (the pair-panel UI
  itself also lives in the shared frontend).
