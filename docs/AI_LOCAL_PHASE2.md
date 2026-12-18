# Phase 2 :ai_local Binder (flag default OFF)
Enable A/B on device only: set pref aiLocalProcess=true in
ghostide SharedPreferences (no UI yet; Phase 3 settings row),
force-stop, relaunch. Flag off = in-process, instant rollback.

Device gates (Ryan phone, flag ON):
1. Cold start editing-only: no :ai_local process
   (tools/pss-check.sh / dumpsys activity processes).
2. First chat: :ai_local spawns, model loads, stream
   identical, tok/s + first-token vs Phase 0 baseline.
3. Infill completion works; chat+infill contention =
   plain busy error, no hang.
4. Stop/cancel mid-stream (close chat / StreamCutter cut):
   generation stops, next chat works.
5. Model switch: success + forced-fail rollback +
   loadMarker cleared both ways; kill :ai_local mid-load
   (adb shell kill <pid>) -> honest error, editor alive,
   next load recovers, safe-model fallback intact.
6. Kill :ai_local mid-generation: SSE "[model error:
   model process died...]", editor/agent survive, retry
   rebinds+reloads. 3 active deaths/5min -> crash-loop
   error until explicit load/model switch.
7. Screen-off long generation + agent run: completes?
   tok/s vs screen-on (existing unvalidated gate).
8. Swipe-away: no orphan :ai_local process.
9. PSS at Phase 0 points; main PSS should drop by
   model+KV, :ai_local carries it.
10. Flag OFF relaunch: in-process exactly as before.
Compile gate first: manual Java 8 build + PvTest/AiTest
(no JDK in sandbox; Phase 2 compile unproven).
