# Phase 0 baseline (Ryan device steps)
Run tools/pss-check.sh at each point, note tok/s + first-token latency:
1. cold-start (editing only, no chat)
2. model-loaded (after first chat reply)
3. mid-generation (long reply streaming)
4. idle-5min (model still resident today)
5. backgrounded (home, 5 min) + screen-off agent run: completes? tok/s vs screen-on?
6. model-switch (before/after)
Record phone model, Android version, model variant. This is the
before picture Phase 2/3 must beat: editing-only :ai_local absent,
post-idle absent, main PSS drops by model+KV.
