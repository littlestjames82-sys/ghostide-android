# :ai_local Phase 3 — idle unload (local, flag default OFF)

Built Dec 18, 2026 on Phase 2 tree. No push/PR/merge.
Compile unproven: no JDK in sandbox (AiTest/PvTest/manual
Java 8 build not run).

## Behavior (only when aiLocalProcess pref = true)
- Idle timer in AiClient (daemon scheduler, no wake lock):
  after load/generate completes, unload at
  `aiLocalIdleSeconds` pref (default 60, 0 = never,
  clamped 10..3600; no settings UI yet — set pref directly).
- Unload = TX_FREE + unbind; bound-only AiService exits,
  guaranteeing PSS floor vs free-only arena retention.
- Pins: MainActivity runStarted/runEnded pin/unpin around
  agent runs (Companion runs share the same bridge path —
  verify); generation/loading states never idle-due.
  Unpin reschedules; pinned timer rechecks each window.
- Reload: next generate with model unloaded lazily rebinds
  + reloads last path/nCtx, emitting `[loading model…]`
  through the piece sink first (chat-visible, not in the
  accumulated output). Load failure returns plain error.
  Crash-loop guard still blocks auto-reload after 3 active
  deaths/5min; explicit model load/switch clears it.
- Trim: MainActivity.onTrimMemory -> AiClient (tryLock,
  never blocks UI, skips generating/loading) free+unbind
  at RUNNING_CRITICAL/BACKGROUND; AiService.onTrimMemory
  frees + stopSelf (exit completes on client unbind).

## Device gates
1. Flag on, load, chat, wait 60s: `:ai_local` process gone
   (pss-check.sh), editor unaffected; next chat shows
   loading line then streams, first-token latency recorded.
2. Agent run with >60s tool gaps: no unload mid-run
   (process present throughout), unload ~60s after run end.
3. aiLocalIdleSeconds=0: never unloads; =25: unloads ~25s.
4. Background + memory pressure / `am send-trim-memory`:
   unload, no crash; mid-generation trim does not kill run.
5. Screen-off long generation still completes (Phase 2 gate).
6. Model switch after idle unload; rollback still honest.
7. Flag off: behavior identical to today (no timer/pin/trim
   effect), rollback check.
