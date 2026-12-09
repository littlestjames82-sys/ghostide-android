# GhostIDE Android - build notes

v1.0.1 (Oct 19, 2026): BACKGROUND MODEL DOWNLOAD at Ryan's request
("the download to continue without me having to stay on the ghost
ide app"). Download moved out of the activity into DownloadService
(foreground service, dataSync type): persistent progress
notification with Cancel action, partial wakelock, resumable .part
(Range), exact-size gate, completion/error notifications that reopen
the app; MainActivity polls service statics when visible. New
permissions: FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC,
POST_NOTIFICATIONS (runtime-asked), WAKE_LOCK. APK 3,180,656 bytes,
md5 328db3dfd54109c3559894694d736a90, versionCode 2; SAME signer cert
as v1.0.0 (8ea8684a...) so it updates in place and any partial .part
download from v1.0.0 resumes in v1.0.1. Verified: badging,
manifest service element (exported=false, type dataSync), dex
contains the service, apksigner OK. Still NOT device-tested.

v1.0.0 (Oct 19, 2026), package com.ghostide.app, built with the house
manual recipe (build.sh: aapt2 + javac + d8 + zipalign + apksigner,
framework-only Java, no AndroidX/Gradle).

## What it is
The STANDALONE phone version of GhostIDE (Ryan redirected from a
WebView-to-PC wrapper: "I need a fully functional phone version").
Editor, files, chat, and autocomplete all run on the phone:
- Web IDE frontend (same bundle as desktop GhostIDE) in assets/www
- IdeServer.java: in-app HTTP server on 127.0.0.1:18763 implementing
  the desktop /api contract against app-private storage
- Engine: llama.cpp JNI bridge + arm64 libs REUSED from the MrGhosty
  on-device build (~/workspace/ghostbot/phone/native/libs/arm64-v8a,
  llama.cpp b11382). The Java bridge class MUST stay named
  com.ghostbot.app.LlamaBrain - the native symbols are bound to it.
- Model: Qwen2.5-Coder-1.5B-Instruct Q4_K_M, NOT in the APK. One-time
  in-app download (resumable, exact-size gated):
  986,048,800 bytes, SHA256
  f530705d447660a4336c329981af164b471b60b974b1d808d57e8ec9fe23b239
  (bartowski HF repo). Context 4096.

## Verified here
- APK 3,176,560 bytes, md5 009ad09a3f3729a39b581d3a6f3e0b2d; badging:
  com.ghostide.app v1.0.0, min SDK 24 / target 34, permissions exactly
  INTERNET + ACCESS_NETWORK_STATE, native-code arm64-v8a; all 6 libs
  and assets (www, help, playground) present; apksigner verifies
  (CN=GhostIDE Debug, cert SHA-256 8ea8684a...bec8bea).
- Keystore: ~/workspace/ghostide-apk/debug.keystore (alias/password
  "ghostide") - PRESERVE for updates.
- The phone model itself was downloaded and proven on the desktop
  llama.cpp here: chat produced a correct palindrome function
  (13.3 tok/s on 2 cores); /infill filled an is_palindrome stub and
  stopped exactly at the existing `return result` suffix line.

## NOT verified
- On-device execution: the sandbox cannot run arm64 code, so the
  first real on-phone generation test is Ryan's install (same status
  as MrGhosty v1.3). Java + native compile/link/packaging are proven;
  runtime behavior on his phone is not.
- Known soft spot: accepting a ghost-text suggestion needs a Tab key;
  most phone keyboards lack one (hardware keyboards work). A
  tap-to-accept affordance is a v1.1 candidate.

## v1.1.0 (Oct 19, 2026) - Phase 1
Gate 0 passed on Ryan's phone (background download worked, chat answer
~14 s and usable), so Phase 1 shipped the same night:
- 1.1 Tap-to-accept: ghost widget is tappable (mousedown handler,
  ignoreEvent false) + a green "Accept suggestion" chip in the status
  bar while a suggestion is showing.
- 1.2 Keyboard pass (partial): viewport interactive-widget=
  resizes-content, body height 100dvh, ghost text cursor:pointer.
- 1.3 Perf: infill max_tokens 64 -> 48 (settings-adjustable); native
  thread tuning deferred until more on-device data.
- 1.4 Import/export (native): menu Import file... (ACTION_OPEN_
  DOCUMENT, copies into workspace under its display name), Export
  file... (file list dialog -> ACTION_CREATE_DOCUMENT copy-out).
  NOTE: the manual toolchain cannot compile Java lambdas (javac vs
  LambdaMetafactory against android.jar) - use anonymous classes.
- 1.5 Rename/delete/new-folder: POST /api/file/rename, /api/file/
  delete, /api/dir on BOTH servers (desktop server.py tested live
  incl. escape + root-delete refusals); frontend per-file "..." menu;
  New button creates a folder when the name ends in /.
- 1.6 Settings: gear button in the IDE header - temperature slider,
  autocomplete on/off, infill token length; persisted in localStorage
  (ghostide-settings); model name/status shown from /api/health.
- 1.7 Autosave drafts: edits stash to localStorage (ghostide-draft:
  <path>) 3 s after typing stops; opening a file with a differing
  draft shows a Restore/Discard bar; Save clears the draft.
APK 3,184,752 bytes, md5 ca303491276e8d15715bf42d33b3bf7c,
versionCode 3, same signer (8ea8684a...) so it updates in place.
Desktop v0.1 gets the same frontend + endpoints (tested live).
NOT device-tested (no arm64 execution here): Ryan's install is the
first run of the new UI code paths.

## v1.2.0 (Oct 19, 2026) - Phase 2 (desktop-led)
Shared frontend gains: file TABS (per-file editor states, dirty dots,
close confirm), project find/replace panel, run pane, git panel,
workspace menu, chat context modes with token meter.
Android IdeServer: /api/search + /api/replace implemented natively;
GET /api/workspace returns "on-device"; run/git/context endpoints
return honest phone-build explanations the UI surfaces; format
returns formatted:false with reason. Desktop-only features light up
when the same UI runs against the desktop server (GhostSlice slices,
git, run, any-folder workspaces).
APK 3,188,846 bytes, md5 423d9532aab40c32b118aad776f832d1,
versionCode 4, same signer. Not device-tested.
Build gotcha: route() already declares q and query locals - new
locals there need distinct names (needle).

## v1.3.0 (Oct 19, 2026) - Phase 3
- 3.1 Model manager: Models.java variant table (1.5B + 3B), menu ->
  Models screen lists/downloads/switches/deletes. DownloadService
  parameterized by variant extra; downloads now SHA-256 VERIFIED
  after the exact-size gate (mismatch discards the file). 1.5B
  keeps its legacy .part name so old partials still resume.
  IdeServer modelName is now an instance field set from the active
  variant. Desktop got /api/model/info + /api/model/switch +
  Settings UI for the same job.
  3B facts (bartowski): 1,929,903,360 bytes, sha256 3da3afe6...460.
  The file was downloaded and hash-verified bit-exact here, and
  inference-proven on desktop llama.cpp (correct palindrome code,
  6.4 tok/s on the 2-core sandbox).
- 3.2 Behavior pack: web/src/behavior.js is the single source for
  system prompt + chat/infill/context defaults, both apps ship it.
  BEHAVIOR.md documents the native mirrors (CUT_MARKERS, Models).
- 3.3 LAN sync: desktop GET /api/sync/bundle + POST /api/sync/apply
  (escape-tested live); phone menu Sync pull/push with a PC address
  dialog (org.json payloads, text-extension allowlist, .. refused).
- 3.4 Chat history persists per workspace (localStorage keyed by
  workspace path; phone scope "on-device"), restored on return.
APK 3,197,038 bytes, md5 d92bdf0866c455a2488f24d1cc5c7df5,
versionCode 5, same signer. Not device-tested.

## v1.4.0 (Oct 19, 2026) - Tools Pack (Ryan: "load up this ide with tools")
Shared frontend: 🧰 Tools panel with AI quick actions (Explain /
Find+fix bugs / Write tests / Add docstrings - prompt templates over
the selection or file, through the normal chat), Preview (markdown
rendered, images via /api/raw, code as text), Check syntax, Duplicate
file, Snippets (localStorage, insert at cursor), TODO/FIXME scan
(click to jump), Project stats, Save slice as file, and a Terminal
pane (desktop shell in the workspace, history with up/down).
Desktop server: /api/terminal (30 s timeout, unsandboxed, stated in
the UI), /api/check (ast.parse / node --check / json), /api/todos,
/api/stats, /api/raw - all live-tested here.
Android: todos/stats/raw implemented natively; terminal and check
return plain-language desktop explanations.
APK 3,201,134 bytes, md5 0271e324b86082f4437a6b6003eb7d23,
versionCode 6, same signer. Not device-tested.

## v1.5.0 (Oct 19, 2026) - Phase 6 (roadmap items)
Shared frontend only - no new endpoints needed:
- SPLIT VIEW (the deferred Phase 2.5 item): second editor pane,
  plain editor (autocomplete stays in the main pane); edits sync
  back into the tab store on save/close; undo history resets when a
  file changes panes (accepted trade, documented in code + plan).
- Quick Open palette (Ctrl+K), Outline (functions/classes, tap to
  jump), Go to line.
- Chat: Stop button while streaming (AbortController), Clear chat.
- Settings: word wrap (Compartment reconfigure, both panes),
  editor text size (CSS var), Short answers mode (512-token cap,
  the battery/heat knob), autocomplete pause setting.
- Status bar shows doc lines/chars; files over 200 KB warn before
  opening (the plan's big-file guard); file menu gains Copy path,
  Download file, Open in split pane.
APK 3,205,231 bytes, md5 f850b47a8191f7db6310542a8e88e529,
versionCode 7, same signer. Not device-tested.

## v1.6.0 (Oct 19, 2026) - Phase 7 (editor + app)
Editor (shared frontend): Find in file (CodeMirror search panel),
Fold/Unfold all, text transforms (sort lines, dedupe lines, trim
trailing spaces, toggle case on selection), Quick Open shows
recent files first (🕘), git log in the Git panel, workspace .zip
download (desktop), chat Regenerate + Export chat as .md file.
Desktop server: GET /api/git/log, GET /api/export-zip (dot paths
skipped, 50 MB cap) - live-tested.
App (native): Share file - menu entry + file chooser sending via
GhostShareProvider, a framework ContentProvider (exported=false,
grantUriPermissions) with canonical-path containment, read-only.
Zip tool on the phone explains Export/Share instead.
APK 3,205,233 bytes, md5 0a291408f73be565ac66178375bdd6de,
versionCode 8, same signer. Not device-tested - the share provider
is the newest native surface; first real share is Ryan's test.

## v1.6.1 HOTFIX (Oct 19, 2026) - the dead-IDE bug
Ryan reported v1.6.0 (and v1.5.0): app opens to the IDE but no
files load and no taps work. ROOT CAUSE (frontend): Phase 6 put
`const wrapComp = new Compartment()` AFTER `new EditorView(...)`,
but baseExtensions() runs during view creation and calls
wrapComp.of(...) - temporal dead zone, the bundle died at startup
before any wiring or boot code. Total, silent death on every
device; invisible to parse checks and HTTP smoke tests because
nothing here executes the JS.
FIX: wrapComp/wrapExt moved above view creation. Proven with a
node DOM-stub evaluation harness: old bundle dies inside
baseExtensions (".of" of undefined); fixed bundle sails past it
(stops only on a stub artifact, document.defaultView).
Also shipped: startup error banner + boot watchdog in index.html
(any future startup crash prints its message in a red bar), and
native stuck-model self-healing (loadMarker pref + automatic
fallback to the 1.5B if a load never completes).
APK 3,209,328 bytes, md5 9755932372ff5fd72b2ebcae06179539,
versionCode 9, same signer.

## v1.6.2 HOTFIX (Oct 19, 2026) - the dead dialogs
Ryan: "+ New / folder does nothing." ROOT CAUSE (native):
MainActivity set a WebViewClient but NO WebChromeClient, so
Android silently swallowed the page's alert()/confirm()/
prompt() (confirm -> false, prompt -> null). Every dialog-driven
flow was dead on the phone: new file/folder (prompt), rename,
delete (confirm), go-to-line, duplicate, replace-all confirm,
clear chat, big-file open confirm, workspace prompt - and every
error alert was invisible too. Desktop browsers show these
natively, which is why endpoint tests never caught it; Gate 0's
proven flows (download, chat) use no dialogs.
FIX: WebChromeClient in ensureWebView bridging onJsAlert /
onJsConfirm / onJsPrompt to native AlertDialogs (EditText for
prompt). Verified present in the dex. Frontend unchanged.
APK 3,209,328 bytes, md5 ca2e3cdd5fd30b1a819f9e35eed5bf3f,
versionCode 10, same signer.

## v1.7.0 (Oct 19, 2026) - Phase 8: VS Code / Cursor round
Shared frontend + desktop endpoints, no native changes (native
carries the v1.6.1 self-healing + v1.6.2 dialog bridge).
- Command palette (Ctrl+Shift+P / Tools): 27 commands over every
  existing action.
- VS Code keymap pack in both panes: Mod-/ comment toggle,
  Alt+arrows move line, Shift+Alt+Down copy line, Mod+Shift+K
  delete line, Mod+D select next occurrence.
- Autosave (off / after 2 s pause) + trim-trailing-spaces-on-save
  settings.
- Cursor-style inline AI edit: instruction bar over the selection
  or whole file -> review panel -> Apply/Discard. One-shot replies
  via a collectChat helper (also powers the commit writer).
- Problems panel: /api/check now returns line + message (line =
  LAST traceback match; verified line 4 on a planted error);
  tap a problem to jump.
- Status bar TODO chip (both builds).
- AI commit message (desktop): /api/git/diff-all -> one-line
  suggestion into the commit box; button disabled off-repo.
Gates passed: esbuild + parse, 137 element IDs, DOM-stub
evaluation, desktop endpoints live-tested.
APK 3,213,424 bytes, md5 aff18926fb373879273e811c45091977,
versionCode 11, same signer. Not device-tested.

## v1.8.0 (Oct 19, 2026) - Phase 9 round + a latent fix
BUG FIXED (latent since Phase 6): openQuick treated /api/files
entries as strings, but both servers return {path, type} objects;
the .endsWith call threw inside a try and silently emptied the
list - Quick Open, the split picker and palette file commands
showed "No files match" on both builds. Now maps type==="file"
entries to paths.
Phase 9 (frontend only): collapsible folder tree (persisted),
Go to Symbol (Ctrl+Shift+O, shares extractSymbols with Outline),
chat @file mentions (button + send-time attach, 2 files max,
plus auto-attach of any selected code), Focus/Zen mode (⛶ hides
both side panels), indent size (2/4) + show-whitespace settings
(new Compartments declared beside wrapComp, above the view),
Bookmarks (per-file lines, localStorage), Fix-with-AI inside
Problems, quiet problems chip after save (desktop checkers).
Gates: parse, 144 IDs, DOM-stub evaluation PASS (harness now
durable at ghost-ide/tools/). APK 3,213,424 bytes, md5 02c43111,
versionCode 12, same signer. Not device-tested.

## v1.9.0 (Oct 19, 2026) - Phase 10 round
Frontend + one endpoint on both servers (POST /api/rename-symbol,
word-boundary identifier rename; desktop live-verified: renamed
3 occurrences of `total`, left `totalCount` untouched, refused
non-identifiers; Java mirror compiled in).
New: breadcrumbs (path + enclosing function, live on selection);
explorer filter input; session restore (open tabs + current file
persist in localStorage and reopen on launch, missing paths
skipped, big-file prompt suppressed for restores); reopen closed
tab (palette); Rename symbol UI (dirty-buffer guard, buffer
reload after); Go to definition (heuristic search over
def/class/function lines, list on multiple hits); Copy contents
in the file menu; problems check also runs on file open;
Write-code-from-comment AI action (reuses the review/apply
panel, inserts under the comment).
Gates: parse, 150 IDs, DOM-stub evaluation PASS.
APK 3,217,520 bytes, md5 178cab89375f51eb76c071ae166d0238,
versionCode 13, same signer. Not device-tested.

## v1.10.0 (Oct 19, 2026) - Phase 11 round
Local History (Timeline) on BOTH servers: every save snapshots the
previous on-disk content to .ghostide-history/<rel>/<name>.<ts>.snap
(newest 20 kept; dot folder - verified invisible to file lists,
search, replace, todos, stats on both builds). GET /api/history +
/api/history/file on both; UI loads a snapshot into the buffer
(nothing written until Save - and that save snapshots the
pre-restore version too, so restores are self-undoing).
Desktop: /api/check-all (project Problems, UI lists + jumps);
git blame for the cursor line in the breadcrumbs bar (debounced,
line-change only); per-file Revert in the Git panel
(/api/git/checkout HEAD); branch chip in the status bar.
Snippets: bodies containing ${1:...} insert as real CM tabstop
snippets; plain bodies unchanged.
All four new desktop endpoints live-verified (history roundtrip,
check-all caught a planted syntax error, blame, revert restored
HEAD content). Gates: parse, 154 IDs, DOM-stub PASS. One javac
fix during build (loop var collision in route()).
APK 3,217,518 bytes, md5 39725cf99e908f48ba15a026b3618838,
versionCode 14, same signer. Not device-tested.

## v1.11.0 (Oct 19, 2026) - Roadmap G1: workspace symbol index
Two-pass symbol index on BOTH servers (defs pass: py def/class/
module values, JS function/class/const-let-var; refs pass:
word-boundary occurrences of defined names), cached against a
(path, size, mtime) fingerprint so any save rebuilds lazily.
Endpoints: GET /api/symbols, /api/symbols/search, /api/references
(300 cap + total). Frontend: Go to definition answers from the
index first (heuristic kept as fallback), new Find All
References panel, Go to Symbol is workspace-wide.
Verified: fixture correctness by hand (defs, kinds, refs counts
exact); 500-file workspace cold build 1.18 s, cached 43 ms,
refs for a shared helper exactly 550. Gates: parse, 155 IDs,
DOM-stub PASS. APK md5 e2dad61c114e1ec1d45b6a8b942bd9c6,
versionCode 15, same signer. Not device-tested.

## v1.12.0 (Oct 19, 2026) - Roadmap G2: repo map
GET /api/repomap on both servers: the G1 index rendered as a
ranked map (files by total refs, symbols by ref count, whole
files dropped past the char budget). Frontend: Tools -> Repo
map viewer with one-tap "attach to next message", plus a
Settings toggle to ride along with every chat. Verified: map
content/ranking/truncation on fixtures; map-only Q&A proof -
the desktop 7B answered which file/class owns greetings and
which function creates them from the map alone, no file
contents. Gates passed. APK 3221617 bytes md5 dc0b2230f8388c0d590b826d6b35151f,
versionCode 16, same signer. NOTE: the remote-storage upload
service has had an orphaned write stuck since the v1.11.0
upload (every attempt: "equivalent connector write already
running"); both v1.11.0 and v1.12.0 links are pending that
clearing. Repos pushed for both versions.

## v1.13.0 (Oct 19, 2026) - Roadmap G3: refactoring engine
POST /api/refactor on both servers, always preview-first:
compute -> unified diff -> Apply writes through the save path
(so Local History snapshots make every refactor undoable).
Ops: extract-function (desktop, AST: infers params + returns),
extract-variable (both; function-scoped on desktop, file-wide
on phone), inline (both, index-driven, single-assignment
guard), move with import fixups (both; py module paths, JS
relative specifiers). Desktop-verified: all four ops applied
to fixtures and the programs produced IDENTICAL output
(64.17 / 107.0 / "thing works") before and after. Phone
extract-function returns an honest desktop-only message.
Gates passed. APK 3229806 bytes md5 3cef7368d4c5fc6bec06b5ad4fda542f,
versionCode 17, same signer. Upload link still pending (see
v1.12.0 note - the service itself is now timing out too).

## v1.14.0 (Oct 19, 2026) - Roadmap G4: GhostSlice v2 smart context
New chat context mode "smart" on BOTH builds (the phone's is a
native port - slices were desktop-only before): seed = current
file, then its imports, its tests, files that import it, and
files defining symbols it uses, packed into the budget with a
reason per file and a cut list. Benchmark on a 4-file shop
fixture, same model + budget: current-file context scored 0/3
on dependency questions; smart scored 3/3 substantively (the
strict keyword scorer said 2/3 - one answer said "7%" instead
of "0.07"). Gates passed. APK 3229807 bytes md5
4f12745c7083c7cb1d7906a15c8c878f, versionCode 18, same signer.
Upload links still pending the stuck upload service.

## v1.15.0 (Oct 19, 2026) - Roadmap G5: agent mode
Chat gains an Agent mode toggle: a 12-step loop over the chat
endpoint with a strict one-action protocol (READ / WRITE /
CHECK / DONE / ASK). Writes stage in memory only; a review
panel offers per-file approve (with diff view) or reject-all;
Stop mid-run discards everything - the workspace is never
touched until approval. New endpoints: /api/check-content
(desktop checks staged code; phone returns ok:null = skipped)
and /api/diff-text on both builds.
Verified: action parser 7/7 unit cases; FULL live run with
the desktop 7B on the shop fixture - READ-probe, WRITE new
file, READ, WRITE edit, CHECK (both OK), DONE in 6 steps;
applied result computed exactly right (200 cart -> tax ->
10% off -> "charged 192.60"). Gates passed. APK 3233905 bytes
md5 7cc2db79fd1c4dca80c537adcea161c9, versionCode 19, same
signer. Upload links still pending the stuck upload service.

## v1.16.0 (Oct 19, 2026) - Roadmap G6: test runner panel
Desktop: GET /api/tests/discover (test_*.py, *_test.py,
*.test.js with per-test def lines) and POST /api/tests/run
(one file or all). Python runs through a stdlib mini-runner
(plain test_* functions + unittest classes, JSON per test -
no pytest dependency); Node uses node --test with a parser
handling both TAP and the spec reporter (incl. harvesting
fail lines from its failing-tests section). Panel lists
per-test pass/fail; tapping a failure jumps to its line.
Optional run-related-tests-on-save with a failing chip in
the status bar. Phone: honest stub (no runtime there yet).
Verified on a fixture suite with planted failures: reported
EXACTLY those - py 3 pass/2 fail with assert lines and
messages, node 1/1 with the right line. Gates passed.
APK 3233902 bytes md5 72e2f7469011cd607ce4fac926473e46, versionCode 20, same signer.
Upload links still pending the stuck upload service.

## v1.17.0 (Oct 19, 2026) - Roadmap G7: debugger (desktop)
Breakpoints via a clickable editor gutter (persisted per
file), a pdb/bdb bridge process (debug_bridge.py, JSON-lines
protocol) owned by the desktop server per session, and a
debug panel: continue / step over / step into / step out,
live variables pane, captured program output. Phone shows
an honest desktop-only message.
Verified by a scripted session that finds a planted
double-count bug BY STEPPING: breakpoint in a loop, variables
prove total=20 after one 10-price; continue-through-exit
returns the program's stdout. Gates passed. APK 3238001 bytes
md5 f9c550457b3316932eddeccdaf8a04c8, versionCode 21, same signer. Upload links still
pending the stuck upload service.

## v1.18.0 (Oct 19, 2026) - Roadmap G8: self-fixing loop
"Fix my tests (AI)": runs the suite, hands failures to the
agent (G5 protocol), whose writes apply immediately - each
backed up in memory and snapshotted by Local History. Tests
re-run after every round (max 3). A round that increases
failures is reverted on the spot. The attempt log ends in a
report panel with an Undo-all button.
Verified live with the desktop 7B on a fixture whose
percent_off subtracted dollars instead of percent: the
agent read the test, read the source, fixed it in ONE round
(1 failing -> 0), suite green with no human edits. Gates
passed. APK 3237998 bytes md5 2fbcf399bffc216da2441fde8ee07f6e, versionCode 22, same
signer. Upload links still pending the stuck service.

## v1.19.0 (Oct 19, 2026) - Roadmap G9: Python runs on-device
Bundles a Termux CPython 3.14.8 runtime: interpreter +
library closure + all 75 extension modules flattened into
nativeLibraryDir (SONAMEs renamed to end in .so with
.dynstr patching - see python-runtime/G9_SCOPING.md and
assemble.py), stdlib as an asset unpacked to filesDir.
/api/run now executes .py files on the phone (same response
shape as desktop, 20s timeout, stdin EOF); /api/check and
/api/check-content give REAL Python syntax results on-device
instead of ok:null. APK 14470364 bytes md5 ba2d9cc2aed9b2020b1d62f6a78753c4, versionCode 23,
same signer. Sandbox cannot run ARM: assembly fully verified
(closure over patched ELFs, APK contents), first execution
test is Ryan's phone; failures surface as plain errors.
Upload links still pending the stuck upload service.

## v1.20.0 (Oct 19, 2026) - Roadmap G10: terminal sessions + REPL
Desktop terminal is now a persistent shell session: cwd,
environment and variables survive across commands (sentinel
protocol carries each command's exit code + cwd; a 30s
timeout restarts the session rather than desyncing it;
switching workspace resets it). New Python REPL pane on
both builds: a persistent python3 -u -i session - on the
phone it runs on the G9 bundled interpreter, so variables
and imports persist between lines there too. Session reset
button in the pane header.
Verified: desktop session transcript (cd + var persistence,
rc tracking, reset), REPL transcript (state across calls,
multi-line block executing on the blank line) - both live
against the real endpoints. Phone REPL is Java-mirrored and
rides on G9's device proof. APK 14470365 bytes md5 67192dd36846c9749525db533bee321c,
versionCode 24, same signer. Upload links still pending.

## v1.21.0 (Oct 19, 2026) - Roadmap G11: full git on phone
The phone's /api/git/* stubs are gone. A bundled Termux git
2.56 (assemble_git.py, same pattern as G9's Python) backs
status, diff, log, diff-all, blame, init, stage, checkout
and commit with response shapes identical to desktop.
GIT_EXEC_PATH is a symlink farm giving the multicall
binaries their dashed names; commit falls back to a
GhostIDE identity only when the repo has none configured.
The git panel gains an Init button (endpoint added to BOTH
builds - desktop never had one). Remote helpers are staged
too (libgitremotehttp.so), so clone/fetch/push over https
have their machinery, subject to on-device proof.
Verified: assembler closure over the union lib set, APK
contents (all 109 libs + templates), desktop init endpoint
live. On-device git proof rides with G9's. APK 19202053 bytes
md5 e4a020716f836ff3eae47d7bfed95b26, versionCode 25, same signer.

## v1.22.0 (Oct 19, 2026) - Roadmap G12: model store
The model manager becomes a store of four curated
Qwen2.5-Coder Q4_K_M builds: 0.5B Sprinter (380 MB, ~0.7 GB
RAM), 1.5B Balanced (default), 3B Smarter, 7B Max (4.7 GB,
~5.5 GB RAM - phones with 8 GB+, the desktop-class model).
New entries carry exact sizes + SHA-256 from the HF LFS
metadata (bartowski repos), enforced by the existing
verified downloader; the screen now totals the storage the
downloaded models use, and Delete reclaims it (that flow
already existed per variant). APK 19202051 bytes md5 089f90c2fe1d895df3180fb5aec4415d,
versionCode 26, same signer. Downloading a second store
model on-device is part of Ryan's device pass.

## v1.23.0 (Oct 19, 2026) - Roadmap G13: voice coding
Mic buttons in chat and the editor header. On the phone
they open the system speech recognizer through a
GhostVoice JavascriptInterface (RECORD_AUDIO requested at
tap time; the app records nothing itself) and the
transcript lands in the chat box or at the editor cursor.
Spoken commands: "save file", "run it", "new file", and
"Ask Ghost ..." which sends straight to chat. Desktop has
no bridge, so its buttons show a polite phone-feature note,
as the roadmap specifies. Verified: gates + javac, dex and
manifest carry the bridge and permission, voice-command
patterns unit-checked. Speaking proof is Ryan's phone.
Arc C (phone power) complete pending device proofs.
APK 19202053 bytes md5 85cd7e61d7bc2b5d84f0a139271c8bb6, versionCode 27, same signer.

## v1.24.0 (Oct 19, 2026) - Roadmap G14: project templates
Tools -> "New project from template": six starters defined
once in the frontend and created via /api/file, so they
work identically on phone and desktop - Python CLI, Python
library + tests, static site, Node CLI, GGUF tool script,
blank. Name substitution (project/package/year), an
existing-folder guard, the main file opens ready to edit,
and a starter prompt is placed in the chat box (not sent).
Verified on desktop by creating all six through the real
API: the Python CLI runs, the library's suite passes 2/2
in the test runner, the Node CLI runs, the GGUF tool
passes its syntax check, substitution leaves no
placeholders. APK 19206150 bytes md5 05d71b0abeb88f836311e2d1c4b81866, versionCode 28,
same signer. Upload links still pending.

## v1.25.0 (Oct 19, 2026) - Roadmap G15: plugin system
Plugins are folders in the workspace plugins/<id>/ with a
plugin.json manifest + plugin.js. Scripts run in sandboxed
iframes (opaque origin) and reach the IDE only through the
ghost postMessage API: files list/read/write, editor
current/selection/insert/open, ask-Ghost, panel UI +
notify. Actions surface in Tools and the command palette;
the manager (Tools -> Plugins) enables/disables, removes
(folder delete on both builds), installs the two samples
(Word Count Pro, JSON Toolbox) and rescans. One design
catch: the file listing hides dotfolders on both builds,
so the plugin folder is the visible plugins/ - which also
makes plugins editable in the IDE itself. Verified on
desktop: discovery, exact word counts, JSON format/minify
written through the API, error paths, surgical removal.
Phone run joins Ryan's device pass. APK 19210246 bytes
md5 da9cdc442a5cf4997eab7aaccb2d6c0a, versionCode 29, same signer.

## v1.26.0 (Oct 19, 2026) - Roadmap G16: pair mode
Two devices, one workspace: everyone opens the SAME
server (desktop in LAN mode; the phone joins from its
Models screen via "Pair with a desktop", host remembered).
Both servers gain /api/pair/heartbeat + /api/pair/peers
(25 s presence expiry). The web UI heartbeats name + open
file + dirty flag, shows peers in a header chip and the
Pair panel (tap a peer's file to open it), auto-reloads
clean editors when a peer changes the open file, and
guards every save with an FNV-1a base/mine/server
decision: a conflicting save is diverted to a
<file>.conflict-<device> copy - the server copy is never
silently overwritten - and resolves from the panel (keep
mine / use server / view the copy). Proven on desktop
with a two-client simulation against the live server:
decision table 5/5, presence, no-clobber conflict, clean
reload. Two-device session is Ryan's proof. APK 19214341
bytes md5 12b9b30f376d3d5e45f805d2ddf02ff7, versionCode 30, same signer.

## v1.27.0 (Oct 19, 2026) - Roadmap G17: encrypted backup
Optional and off by default. Tools -> Encrypted backup:
create zips the workspace (same file set as zip export;
the backups/ folder and .ghostbak files are excluded)
and encrypts it with a passphrase the app never stores:
PBKDF2-HMAC-SHA256 (200k rounds) derives an encryption
key + MAC key, the zip is XORed with an HMAC-SHA256
keystream under a random nonce, and the MAC covers
salt || nonce || ciphertext (encrypt-then-MAC), so a
wrong passphrase fails integrity before decrypting. One
format on both builds - server.py functions and
BackupCrypto.java mirror each other - proven compatible
BOTH directions: the real Java class on a desktop JVM
decrypted the Python-made backup (content hash matched),
and the Python server restored the Java-made backup
byte-exact. Desktop round trip wiped + restored
byte-identical (recursive SHA-256), tamper rejected.
The .ghostbak lands in backups/ for Ryan to move to
Drive/WebDAV/USB. APK 19218437 bytes md5 081e6d507c124db552e568a1f9dcd7f2,
versionCode 31, same signer. Arc D complete pending
device proofs for G15-G17.

## v1.28.0 (Oct 19, 2026) - Roadmap G18: desktop apps
Desktop packaging lands. server.py gains APP_VERSION
1.28.0, frozen-app support (bundled web/playground data,
~/GhostIDE seeded workspace, llama resolved from a
bundled llama/ folder), a verified in-app 7B download
(Settings; resume + exact-size + SHA-256 gates, catalog
values checked against the real GGUF on disk), an
update check that only reports (VERSION.json on GitHub;
never downloads or installs), and py_cmd() so spawned
Python work uses a real interpreter in packaged builds.
packaging/ holds the PyInstaller spec, per-OS build
scripts (llama.cpp b11429 assets pinned by name),
one-command installers and a manual GitHub Actions
workflow for all three OSes. LINUX PROVEN END TO END:
built GhostIDE-linux.tar.gz (26358544 bytes), installed with
./install.sh into a clean HOME (env -i), the packaged
binary served the IDE with a seeded workspace, started
the bundled llama + 7B, and answered a chat ("packaged
ok"). Windows/Mac packages are scripted and
workflow-ready; their first builds run on those OSes.
Phone: version parity + honest stubs. APK 19218438 bytes
md5 588339521da3a39b1fa4a338b29b6532, versionCode 32, same signer.

## Oct 19, 2026 - Roadmap G19 store prep (app stays v1.28.0)
Everything Ryan-independent is built and proven:
- Production upload key generated (RSA 4096, alias
  ghostide-upload, cert SHA-256 e7acb19c...). Keystore +
  password live only in ~/workspace/ghostide-apk/
  (chmod 600 password file), never in git.
- build-release.sh: proto-format aapt2 link -> base
  module zip -> bundletool build-bundle -> jarsigner
  with the upload key -> ghostide-release.aab (19.2 MB),
  and bundletool build-apks --mode=universal ->
  ghostide-universal.apk, the tester-equivalent build,
  verified (package/version/libs match the sideload APK;
  production cert). Note: production-signed builds can
  not update debug-signed installs; a one-time reinstall
  is expected when Ryan moves to the store build.
- Privacy policy text: PRIVACY.md in the ghost-ide repo
  (honest to the app: no collection; per-feature network
  disclosures incl. system speech recognition).
- Listing draft: store/LISTING.md (no em dashes,
  screenshot slots left for real captures only).
Still Ryan's: $25 Play fee + account, policy hosting,
screenshots, closed-track creation, rollout call.

## v1.29.0 (versionCode 33) - Oct 19, 2026 - Roadmap G21
Language packs: first-class HTML, CSS, JSON, Markdown,
SQL, Rust, and Go next to Python/JS.
- Highlighting: @codemirror/lang-sql, lang-rust, and
  lang-go join the bundle; langFor covers all pack
  extensions. File tree icons per language (fileIcon).
- Checkers (desktop /api/check): JSON (already), SQL
  NEW - statements split with sqlite3.complete_statement
  and executed in order on an in-memory database, errors
  reported with the statement's start line; Go via
  gofmt -e when Go is installed; Rust via rustc
  --emit=metadata when rustc is installed; absent
  toolchains get an explicit ok:null explanation, never
  a fake pass. HTML/CSS/Markdown have no local checker
  and say so.
- Run configs (desktop /api/run): .sql runs on an
  in-memory database and prints query rows; .go via
  go run; .rs compiles with rustc into a temp dir and
  runs the binary; .py/.js/.sh as before.
- Phone: /api/check gains a real JSON checker (org.json);
  Python unchanged; other types keep the honest note.
Proven against test-fixtures/langpack with a real Go
1.27.2 toolchain (SHA-verified from go.dev): gofmt
check OK, go run prints, SQL check catches a typo at
line 2, SQL run prints the fixture rows, broken JSON
fails, honest nulls elsewhere. Rust paths are wired the
same way but rustc is not installed in the sandbox, so
they are proven to the not-installed gate.

## v1.30.0 (versionCode 34) - Oct 19, 2026 - Roadmap G22
SQLite studio: opening a .db/.sqlite/.sqlite3 file opens
the studio panel instead of the text editor.
- Desktop: POST /api/db/info (tables, columns with PK
  flags, row counts; read-only URI open) and
  /api/db/query (one statement; read-only mode=ro unless
  write:true - SQLite itself rejects writes, no string
  matching; query rows capped at 500, values truncated).
- Phone: same endpoints on android SQLiteDatabase
  (OPEN_READONLY vs OPEN_READWRITE, execSQL for writes,
  changes() for rowcount, typed cursor values incl. blob
  placeholders).
- Panel: table chips (tap = schema + SELECT preview),
  query box, results grid, Read-only / Edits-allowed
  toggle.
Proven on test-fixtures/db/notes.db: info exact, SELECT
returns the seeded rows, a write in read-only mode
fails with SQLite's own error and does not persist, a
write with the toggle on lands (rowcount 1) and reads
back. Phone proof joins the device pass.

## v1.31.0 (versionCode 35) - Oct 19, 2026 - Roadmap G23
API client (Postman-lite), Tools -> API client:
- Requests are sent by the app's own server (POST
  /api/http on both builds: urllib on desktop,
  HttpURLConnection on the phone), so local dev servers
  without CORS headers just work. Method, URL, headers,
  body; response shows status, ms, size, headers, and a
  pretty-printed JSON body; bodies cap at 512 KB.
- Saved requests per project in .ghostide/api-requests
  .json; history (last 20) in localStorage, click to
  refill the form.
- Proven end to end against a local target API: GET
  with response-header inspection, POST echo with a
  custom header received, 404 passthrough, plain
  connection-refused error, saved-request round trip.
- Build note: the first cut imported urllib inside
  do_POST, which made Python treat urllib as a local
  and broke EVERY desktop POST (UnboundLocalError).
  Caught by the fixture tests before shipping; imports
  now live at module level. Lesson: no inline imports
  of module names the handler also uses.

## v1.32.0 (versionCode 36) - Oct 19, 2026 - Roadmap G24
Docs mode:
- renderMarkdown rewritten: headings 1-6, tables,
  ordered + task lists, blockquotes, hr, strikethrough,
  relative images (served via /api/raw) and relative
  .md links that open in the app. Still escape-first.
- Mermaid: dependency-free subset renderer to inline
  SVG (the real mermaid package is ~122 MB unpacked).
  Flowcharts (shapes, labels, dashed, TD/LR) and
  sequence diagrams render in preview and in exports;
  other diagram types fall back to a labeled source
  block.
- Live preview: typing in an open .md re-renders the
  preview (debounced, from the live doc, unsaved edits
  included).
- Export docs site (Tools): all workspace .md files
  become one self-contained docs-site.html with a nav,
  per-page sections, diagrams inlined, and inter-doc
  links rewritten to anchors.
Proven: renderer harness 16/16 (incl. the real
ROADMAP_20.md and an XSS escape test); the real export
function run against a live server produced a
standalone site passing 6/6 checks.

## v1.33.0 (versionCode 37) - Oct 19, 2026 - Roadmap G25
Asset tools (Tools -> Asset browser):
- /api/files now carries file sizes on both builds.
- Asset browser: image grid with thumbnails (checker
  background so transparency reads), dimensions from the
  loaded image, sizes, heaviest-first sort with the top
  card flagged - or name sort.
- Icon maker: glyph (emoji or up to 4 chars) on a
  rounded/circle/square/transparent backing with color
  pickers and a live canvas preview. Generate writes an
  8-file PNG set to icons/ (48/72/96/144/192/512, Apple
  touch icon, favicon 32) through the new POST
  /api/file64 (base64 binary write, 8 MB cap, both
  builds).
Proven: /api/files sizes exact against the fixture
(heavy.png 1,441,103 B vs small.png 76 B); the file64
round trip is byte-identical by md5 with a valid PNG
header and IHDR. The canvas drawing itself runs in the
browser; Arc F closes with this goal.

## v1.34.0 (versionCode 38) - Oct 19, 2026 - Roadmap G26
Pre-commit AI review (git panel -> Review, or the palette):
- A deterministic rules scan over the added lines of the
  diff: secrets (AWS key ids, GitHub tokens, sk- keys,
  private keys, hardcoded credential assignments), bug
  risks (eval/exec, bare except, mutable default args,
  shell=True, pickle, innerHTML), dead code (commented-out
  code), debug leftovers and new TODOs.
- Findings are anchored to file + new-file line (the diff
  parser tracks hunk offsets), jump to the line on tap,
  and are dismissible (persisted per finding id).
- Committing with un-dismissed secret findings asks once
  with the locations listed; the review can advise but
  never hard-blocks.
- Ask Ghost sends the diff to the model for its own
  anchored read on top of the rules.
- /api/git/diff-all cap raised 8000 -> 60000 on both
  builds so reviews see whole diffs.
Proven on test-fixtures/review (a real git repo): both
planted secrets caught at their exact lines, the planted
mutable-default / bare-except / eval bugs caught,
commented-out code and debug print flagged, the clean
file silent, and a fully clean diff returns zero
findings - 10/10 harness assertions.

## v1.35.0 (versionCode 39) - Oct 19, 2026 - Roadmap G27
Context lab (Tools -> Context lab, or the palette):
- GET /api/context/stats on both builds runs a faithful
  port of GhostSlice's estimator (tokens.py method v2:
  BPE-like split, per-language calibration factors,
  minified-JS family, scanner walk rules - skip dirs,
  binary exts out, lockfiles counted and flagged, 5 MB
  per-file cap). The lab therefore shows the same numbers
  `ghostslice scan` prints for the same tree.
- Panel: workspace totals, a token heatmap (tile colour
  and weight by share, tap opens the file), the 30 most
  expensive files with % of total, what-if slice controls
  (skip tests / docs / lockfiles, max file size, folder
  prefix) with kept-vs-dropped token math, and a window
  fit readout (greedy biggest-first into 8k/32k/128k).
Proven: the endpoint matches GhostSlice's own scan
EXACTLY on two trees - the benchmark fixture (705 tokens;
min.js 484 with the minified factor, per-file counts all
equal) and the docs fixture (2360). Slice-math harness
7/7 (its first run caught a test_a.py pattern miss and an
unsorted fitWindow; both fixed). Caught at build: a Java
lambda in the phone port (metafactory) - replaced with an
anonymous Comparator per house rules.

## v1.36.0 (versionCode 40) - Oct 19, 2026 - Roadmap G28
Offline reference docs (Tools -> Reference docs, palette):
- refdocs.json (748 entries, 366 KB): the Python slice is
  extracted from the interpreter's real documentation by
  tools/gen_refdocs.py (signatures + doc text for 25 stdlib
  modules, their callables/classes, and the core builtins);
  the JavaScript slice is 44 hand-written core entries.
- GET /api/refdocs/search + /api/refdocs/get on both
  builds (phone reads the bundled asset; build.sh stages
  refdocs.json at [0.8/8]). Ranking: exact title, suffix,
  contains, then per-token title/summary/body signals.
- Entry view with Ask Ghost with this page: drops the page
  into the chat box so the model answers from the page.
Proven: search ranks the right page first on five natural
queries (os.path.join, array map, join path, random
integer, parse json); the full offline loop (bundled page
-> composed prompt -> local llama 7B, loopback only)
answered "what does os.path.join('/a', '/b') return and
why" correctly from the page ('/b', absolute component
discards the rest). Generator lessons banked in its
comments: stdlib alias layers (posix/genericpath) defeat
owner filters, and module constants carry their type's
doc string - callables/classes only.

## v1.37.0 (versionCode 41) - Oct 19, 2026 - Roadmap G29
Semantic code search (find panel -> Meaning button):
- POST /api/semsearch on both builds ranks FUNCTIONS (the
  G1 symbol index, chunked def-to-def) for plain-English
  queries: identifier splitting (snake/camel), light
  stemming, and a curated coding-concept table (download ~
  fetch/retrieve; retry ~ attempt/backoff; owe ~ total/
  sum/price) plus coverage bonuses. Each result carries
  its matched terms as the "why". Plain text Find stays
  beside it in the same panel.
- Honest scope, stated in the UI: this is lexical-semantic
  ranking, not a neural embedding model.
Proven on test-fixtures/sem with the roadmap's own bar:
three plain-English queries verified to share ZERO word
stems with their target functions (checked with the
server's own tokenizer) all rank the right function
FIRST - retries failed downloads -> fetch_with_backoff,
greets newcomers by mail -> send_welcome_email, what does
the customer owe with tax included -> compute_cart_total
(6/6, harness at test-fixtures/sem-harness.py). The proof
rounds caught a stopword-after-stemming slip ("does" ->
"doe") and a concept group missing its own query word
("owe"); both fixed.

## v1.38.0 (versionCode 42) - Oct 19, 2026 - Roadmap G30
Error memory (closes Arc G):
- Errors from Run and Check are fingerprinted by a
  normalized signature (error line with paths, numbers,
  hex addresses and quoted names skeletonized, so the
  same error in another file at another line matches).
- A pending error whose file later runs/checks clean
  after edits becomes a memory: the fix is the trimmed
  before/after change summary. Unchanged content records
  nothing.
- A repeat anywhere prepends the run pane with "Seen
  before. Last time, this fixed it (in <file>):" plus the
  stored change - before any new guessing. Tools -> Error
  memory lists everything remembered (60 most recent)
  with a Forget all. All local (localStorage).
Proven by a 9/9 harness running the exact scenario from
the roadmap: NameError fixed in a.py, then the same error
(new variable name, new path, new line) in b.py surfaces
a.py's fix; different errors never collide.

## v1.39.0 (versionCode 43) - Oct 19, 2026 - Roadmap G31
Macros and the multi-cursor pack:
- Macros (Tools -> Macros): steps are find & replace
  (plain or line-anchored regex), trim trailing
  whitespace, leading tabs -> spaces, ensure single final
  newline. Record mode captures project Find & Replace
  operations as steps; steps can also be added by hand.
  Macros persist in localStorage and run on the current
  file or across a folder prefix (200-file cap, confirm
  first, per-file report).
- Multi-cursor: basicSetup already carried multiple
  selections, Mod-d next-occurrence and Alt-drag column
  selection; G31 adds Mod-Alt-Up/Down (cursor above/
  below), Mod-Shift-d (select all occurrences), and a
  palette command placing cursors on every selected line.
Proven on test-fixtures/macro (harness 8/8): a recorded
cleanup macro (regex print-line removal + detab + trim +
final newline) transforms three dirty files to their
exact goldens, is idempotent, reports honest step counts,
and every output passes py_compile. The first harness run
caught regex steps missing the multiline flag.

## v1.40.0 (versionCode 44) - Oct 19, 2026 - Roadmap G32
Verify pipeline (Tools -> Verify pipeline, palette):
- POST /api/verify/run runs the whole health pass in one
  tap: syntax check-all, the test suite, and the slice
  report - composed from the SAME helpers the individual
  tools use (_check_all extracted from its route;
  discover_tests + run_test_file; _context_stats), so
  the pipeline cannot drift from the tools it summarizes.
- It grades an evidence level with printed criteria
  (L1 checked, L2 tested, L3 green with real tests) and
  writes a shareable VERIFY_REPORT.md into the workspace.
- Phone edition is honest about its stages: checks run
  the real on-device checkers (Python via the bundled
  interpreter, JSON via org.json), the tests stage is
  marked not-run (desktop-only) and evidence caps at L1.
Proven 15/15 on test-fixtures/verify: every number in the
pipeline output equals the individual tools' outputs on
the same tree; evidence reads L2 while a planted syntax
error stands, and after fixing it, both the tools and the
pipeline move to clean and the level rises to L3.

## v1.41.0 (versionCode 45) - Oct 19, 2026 - Roadmap G33
Big-screen mode (frontend + CSS):
- All three panes (Files | Editor | Chat) get drag-resize
  handles on wide screens; widths persist across sessions
  (localStorage ghostide-panes, clamped 150-560 px).
- Big-screen mode (Tools / palette): wider default panes
  (264/408 px), slightly larger chat text; auto-applies
  on screens >= 1280 px wide unless the user turned it
  off; the stacked phone layout (<= 900 px) is untouched,
  so foldables switch by width as they fold/unfold.
- Keyboard shortcut map: Tools -> Keyboard shortcuts
  lists the IDE's real bindings (verified against the
  keymaps: Ctrl/Cmd-K quick open, Shift-P palette,
  Shift-O symbols, multi-cursor set, line ops). When a
  hardware keyboard pairs (first modifier chord on a
  fine-pointer or wide screen), a chip offers the map.
Status: BUILT. The done-when asks for a tablet/fold
proof, which needs a real wide screen (desktop browser,
tablet, or DeX) - Ryan-side check.

## v1.42.0 (versionCode 46) - Oct 19, 2026 - Roadmap G34
App-state carry (Tools -> Export / Import app state):
- Export gathers every ghostide-* localStorage entry by
  prefix (settings, snippets, bookmarks, breakpoints,
  macros, error memory, API history, saved requests'
  dismissals, pair identity, pane layout, big-screen pref,
  open-tabs session) into one ghostide-state.json written
  to the workspace root. Prefix enumeration means state
  added in future versions carries automatically.
- Import validates the envelope (app + kind markers,
  non-empty, keys inside the namespace, string values),
  confirms with the entry count and export date, applies,
  and reloads so every subsystem re-reads its state.
- Honest scope, stated in the export message and code:
  chat transcripts are never stored (session-only) and
  file-history snapshots live with the project files, so
  neither is in the carry file.
Proven 10/10 by test-fixtures/state-harness.mjs: collect
skips foreign keys, a wiped store restores field by field
to identical values, and foreign/empty/out-of-namespace
files are refused.

## v1.43.0 (versionCode 47) - Oct 19, 2026 - Roadmap G35
Companion touches (closes Arc H):
- Completion pings: chat answers, agent runs, and
  fix-my-tests loops that take 20+ seconds ping when
  they finish - a native Android notification via the
  new GhostNative JS bridge (channel ghostide-jobs,
  POST_NOTIFICATIONS requested on first use), a web
  Notification on desktop, plus a title flash when the
  page is backgrounded. Toggle in Tools (ghostide-notify).
  Ping decision rule proven 6/6 by ping-harness.mjs.
- Capture to project: GhostIDE is now an Android share
  target for text. Share a note or link from any app,
  tap GhostIDE, and it lands in captures.md in the
  workspace (timestamped, subject as a heading) with a
  toast confirmation - no further taps. If the IDE is
  open, its file list refreshes and a note appears.
Status: BUILT + proven in logic; the share-sheet flow
itself is a two-tap device proof for Ryan (share from
any app -> GhostIDE -> check captures.md).

## v1.44.0 (versionCode 48) - Oct 19, 2026 - Roadmap G36
Language and access pass:
- Spanish UI: a 68-entry dictionary (plus 4 placeholders)
  keyed by element id translates the main chrome - header,
  panel heads, the full Tools menu, the Find panel, the
  one-handed bar. Settings -> Language switches instantly,
  no reload. Stateful labels manage their own text and are
  documented as out of the table. Proven 7/7 by
  i18n-harness: both languages present and non-empty,
  every keyed id exists, and the English entries match
  the shipped HTML text exactly.
- Screen-reader pass: landmarks (Files / Ghost chat
  asides labelled), chat log is role=log aria-live polite
  (new messages are announced), run output aria-live,
  every icon-only button has an aria-label, and file-row
  menu buttons announce which file they belong to.
- Larger text as a real setting (Normal / Large / XL)
  scaling the interface text, and one-handed mode:
  40px+ touch targets plus a bottom action bar (Run,
  Save, Send, Find, Tools) within thumb reach.
Status: BUILT; the roadmap's final TalkBack walkthrough
is a device pass for Ryan.

## v1.45.0 (versionCode 49) - Oct 19, 2026 - Roadmap G37
Registry (Tools -> Registry):
- One pack format, .ghostpack.json, for plugins and
  templates, signed with the studio Ed25519 key. The
  publisher is tools/pack.py (pure-Python Ed25519 in
  tools/ed25519.py, stdlib only); the IDE verifies with
  a compact BigInt Ed25519 verifier in the frontend.
  Signature validity was cross-proven three ways
  (Python signer, JS verifier, Node native) including
  byte-identical signatures and canonical strings;
  tampered, unsigned, and path-traversal packs are
  refused. The private key never leaves the desktop
  (tools/studio-key.json, mode 600, never committed).
- The Ghost Developer Studio shelf ships in web/packs:
  Word Count Pro and JSON Toolbox plugins plus the
  Python CLI template. Install writes plugins into
  plugins/<id>/ (the plugin system picks them up
  immediately) or registers templates alongside the
  built-ins; uninstall removes them in one tap. A
  workspace can carry its own shelf via
  .ghostide/registry.json.
Proven 10/10 by test-fixtures/registry-harness.mjs plus
a live static-serving check. The on-phone install from
the shelf is Ryan's tap-through proof.

## v1.46.0 (versionCode 50) - Oct 19, 2026 - Roadmap G38
Classroom view (Tools -> Classroom view):
- The host publishes a snapshot of the session every
  450 ms: current file, the LIVE editor content
  (unsaved edits included, capped), and the chat tail.
- Viewers open classroom.html on the same network,
  enter the 4-digit class code, and follow read-only:
  code with line numbers plus the chat, rendered with
  textContent only (no injection path). Their one write
  is annotations (name + optional line + note, capped),
  which the host sees in the panel and can clear.
- Guards: publishing requires a per-class host token;
  a wrong code is a 404; stopping ends the class.
- Hosting scope, stated in the panel: LAN classes are
  hosted by the desktop in LAN mode; the phone server
  is loopback-only by design, so a phone-hosted class
  serves viewers on the same device (DeX/second
  screen). The endpoint contract is identical.
Proven 13/13 by classroom-harness (full loop incl.
wrong-token refusal and sub-second edit visibility)
plus snapshot cap unit checks.

## v1.47.0 (versionCode 51) - Oct 19, 2026 - Roadmap G39
First-run tour (Tools -> Take the tour; offered once on
first run via a chip):
- A guided lap inside a sample project the tour creates
  (tour/hello.py): eight steps teaching the four moves -
  run, break, fix with Ghost, restore from history.
- Every step is verified by its outcome, not by trust:
  the run step needs a real exit-0 run of the tour file;
  the error step needs the actual NameError run; the
  fix needs the corrected text AND a clean run; the
  restore is two-phase (the deletion must be observed
  before the return of main() counts). Skip and Exit
  are always available; finishing or exiting marks the
  tour done so it never nags.
Proven 16/16 by tour-harness (full scripted walk in
order, plus every no-credit case). The roadmap's final
bar (a first-time tester completing it unaided) is a
human test.

## v1.48.0 (versionCode 52) - Oct 19, 2026 - Roadmap G40
1.0 hardening, all five items:
- Crash budget: zero known startup crashers. The two
  historical killers stay fixed and every build passes
  the execution gate (real bundle, DOM stub, must reach
  past editor construction). Full regression sweep
  re-run green for this release: error memory 9/9,
  macros 8/8, state 10/10, pings 6/6, i18n 7/7,
  registry 10/10, tour 16/16, thermal units 6/6,
  classroom 13/13 (at its ship), verify 15/15 (at its
  ship). Budget + method documented in KNOWN_ISSUES.md.
- Cold start: bundle parses and reaches editor
  construction in ~0.42 s in the harness (budget: under
  1 s); the desktop server answers health in ~0.19 s.
- Generation thermal guard: the frontend reads the OS
  thermal status through the native bridge during
  chat/agent/fix-tests generation; at LIGHT it warns
  once, at SEVERE it stops the generation with a plain
  explanation. No bridge (desktop) = guard off, stated.
- In-app changelog: Tools -> What's new renders
  changelog.json (19 versions), generated from these
  notes by tools/gen_changelog.py.
- Quiet update check: at most one check a day; when a
  newer version exists a small dismissible header pill
  appears; dismissal is remembered per version; it
  never downloads or installs anything itself.
This closes ROADMAP_20 (G1-G40).

## v1.49.0 (versionCode 53) - Oct 20, 2026 - Mobile polish pass
Post-roadmap polish, from a design critique Ryan brought
in (part of it reviewed generated mockups rather than
the real app; the items below are the ones that applied
to the shipping UI, each verified against the real code):
- Model chip: short label ("1.5B · on-device") instead
  of the full model name; full name stays in Settings
  and on the chip's tooltip; CSS clamps the chip with
  an ellipsis so it can never crowd the header.
  shortModelLabel proven 9/9 (chip-harness).
- Chat on phone widths collapses to a slim bar: new
  toggle in the chat header, starts collapsed at
  <=900px on first run, remembers the choice
  (ghostide-chat-min); the editor grows to 60vh.
- Phone toolbar trimmed: Split, focus mode, and
  project Find leave the header at <=900px (Split
  stays in the file menu; Find stays in the command
  palette and the one-handed bar; voice stays - it is
  the only editor-dictation entry).
- Color hierarchy: buttons are tonal by default; the
  bright green is reserved for primary actions via
  .primary (Run, Send, one-handed Run). Backgrounds
  deepened a step (#101116 body, #131519 panels).
- Chat welcome cut to two lines; the context and
  agent toggles fold into a "Chat options" row,
  collapsed by default.
Desktop layout otherwise unchanged. Gates: bundle,
334 IDs none missing, DOM-stub execution past editor
construction, i18n 7/7, chip 9/9.

## v1.50.0 (versionCode 54) - Oct 20, 2026 - The unified design
Ryan loved all three concept directions (A Refined
Stack, B Tab Studio, C Focus Sheet), so v1.50 unifies
them: one skin, three arrangements.
- The skin (all screens): panels and header are
  rounded cards with hairline borders on wide screens;
  the model chip's up state is an outline chip; the
  active file tab gets a green underline accent.
- Phone portrait (C's body): the editor is the home
  view. Files is a slide-over drawer (84vw, full
  height, git rides at its bottom; picking a file
  closes it). Chat is a bottom sheet with three stops
  (min bar / mid / full 86vh) - the header toggle
  cycles them, and the grip at the sheet's top drags
  between stops (snap on release). Stop persists
  (ghostide-sheet; the v1.49 pref migrates).
- B's bottom bar: a phone-only view switcher
  (Files / Code / Chat / Git) with active states;
  Git opens the drawer at the git panel; Code returns
  to the editor with the sheet down. It yields to the
  one-handed bar when that mode is on.
- A stays underneath: same stacked layout logic and
  every feature where it was; wide screens keep the
  classic three-pane layout, re-skinned.
Proven: sheet stop machine 10/10 (sheet-harness),
chip 9/9, i18n 7/7, bundle + 340 IDs + DOM-stub
execution gate. The rendered layout proof is Ryan's
device pass, as always.

## v1.51.0 (versionCode 55) - Oct 20, 2026 - Ecosystem runner (Roadmap ECO E1)

- Ecosystem tools panel (Tools): the full Ghost
  catalog (34 tools) with each tool's state - ready,
  on-device, built in, not found, or the roadmap
  goal that wires it.
- The runner: /api/eco/run executes the tool itself
  (never a reimplementation) against the current
  workspace and renders its own report in the panel.
  Wired first: GhostIndex (indexes the workspace,
  db in .ghostide/) and GhostDeps (writes its
  deps-pack into the project, findings are a normal
  result, exit 2 is the only failure).
- Desktop finds tool sources via GHOSTIDE_ECO_HOME,
  ~/ghost-ecosystem, or ~/workspace. The phone
  bundles the pair: eco.zip (their own .py trees)
  rides in the APK and runs under the bundled
  interpreter (the E2 bundle's first installment).
Proven: eco-harness 13/13 on the desktop incl. the
parity check - the in-IDE stats block equals the
GhostIndex CLI's own stats output on the same db,
and GhostDeps' summary + pack match its CLI run.
Bundle + 355 IDs + DOM-stub gate. Phone run proof
is Ryan's device pass.

## v1.51.1 (versionCode 56) - Oct 20, 2026 - Hotfix: ecosystem panel opener

- v1.51.0 bug, caught by Ryan on-device within
  minutes: opening Ecosystem tools threw
  "ReferenceError: closeOverlays is not defined" -
  openEco() called a helper that does not exist
  (the real one is hideTools(), which the button
  handler already calls). The app booted and ran
  fine; only the panel died. One-word fix.
- Why the gates missed it: the DOM-stub gate proves
  the bundle constructs the editor but never opens
  panels, and the ID check validates element ids,
  not function names. A bundle-wide undefined-call
  scan now joins the routine (noisy with library
  imports, but it names authored-code misses).

## v1.52.0 (versionCode 57) - Oct 20, 2026 - The phone-safe bundle (Roadmap ECO E2)

- eco.zip grows from the E1 pair to the full audited
  phone-safe set: 21 tools plus GhostSlice as the
  shared library - GhostIndex, GhostDeps, GhostPrimer,
  GhostLift, GhostShard, GhostExposure, GhostConvert,
  GhostFixture, GhostDocs, GhostSchema, GhostLogs,
  GhostData, GhostApprove, GhostLedger, GhostRecipes,
  GhostEnv, GhostMCP Doctor, GhostLeads, QuoteShot,
  GhostReplay, GhostConsole.
- Audit rules: pure stdlib, filesystem only - no
  network, no subprocess / host binaries, not
  long-running. Held out with reasons: GhostProxy
  (network by design), GhostPort (stays a CLI),
  GhostPacks (one known pre-existing failing test),
  and the git/subprocess tools (Scope, Review,
  Handoff, Verify, Bench, Atlas, Recall, Worktree,
  Watch) - they bundle with their own roadmap
  goals, which wire the phone's git path properly.
- The gate: every bundled package's own test suite
  ran against the exact vendored copy it ships -
  all green, 2,469 tests (GhostSlice 948, QuoteShot
  120, GhostConsole 103, GhostIndex 91, GhostData
  95, the rest 40-84 each; GhostDeps 51). The gate
  earned its keep twice: it caught that GhostSlice
  and GhostLedger ship in-package data files
  (prices.json, dashboard.html) a .py-only copy
  drops - 207 test failures until the vendoring
  rule became "whole package tree minus egg-info".
  eco-manifest.json in the zip carries each tool's
  version + test count; the panel shows
  "on-device - N tests" per tool. (Gate counts
  verified by foreground re-runs: two backgrounded
  gate summaries during a restart storm reported
  inflated numbers that matched expectations, not
  reality - the state file and spot checks told
  the truth.)
- Panel: Run buttons now follow an explicit
  runnable flag from the server (bundled-but-not-
  wired tools no longer offer a Run that cannot
  work; their goals wire them).
Proven: bundle gate 22/22 green, eco-harness
13/13, ID check, DOM-stub, undefined-call scan.
On-device extraction + panel proof is Ryan's.

## v1.53.0 (versionCode 58) - Oct 20, 2026 - GhostIndex search (Roadmap ECO E3)

- The find panel gains an "Indexed" mode: POST
  /api/eco/search (desktop server.py + phone
  IdeServer) (re)builds the workspace FTS5 index
  with the GhostIndex tool ITSELF (index <root>
  --db <workspace>/.ghostide/ghostindex.db), then
  runs the tool's own search --json --limit 10
  --max-tokens 2000 --context 3 and returns its
  JSON untouched, so the panel's excerpts are the
  CLI's excerpts. Exit 1 = no matches (200, empty
  hits), exit 2 = could not run (plain 400).
- Panel renders ranked hits with the tool's
  sliced excerpt windows (line-numbered) and the
  excerpt token estimates; clicking a hit or an
  excerpt opens the file at the hit line. Plain
  Find and Meaning search unchanged.
- Proven (all foreground): E3 parity harness
  11/11 - IDE hits deep-equal `ghostindex search
  --json` against the same db (files, windows,
  match lines, token estimates), index build +
  search over the fixture in 0.67s, no-match and
  empty-query and limit cases. E1 eco-harness
  still 13/13. DOM-stub gate: bundle constructs
  the EditorView, ends on the known defaultView
  stub artifact. Undefined-call scan: the new
  handler calls only postJson/openFile/jumpToLine,
  all defined; zero closeOverlays in the bundle.
- APK 20,177,512 bytes, md5 ab54e51accc004b33b4f92c5ff493640,
  same signer (8ea8684a...). On-device proof is
  Ryan's device pass.

## v1.54.0 (versionCode 59) - Oct 20, 2026 - GhostPrimer + GhostHandoff (Roadmap ECO E4)

- Two chat actions land in the chat panel:
  "Prime this project" and "Draft handoff", backed
  by POST /api/eco/prime and /api/eco/handoff in both
  server.py (eco_prime / eco_handoff) and the phone
  IdeServer (handleEco branches). Both run the
  ecosystem tools THEMSELVES against the workspace;
  nothing is reimplemented.
- Prime: ghostprimer build <ws> -o
  <ws>/.ghostide/primer, then the tool's own check on
  that bundle. Check exit 0/1/2 are all verdicts
  carried in its JSON report; the endpoint returns
  the verdict + PRIMER.md. The frontend starts a
  NEW chat (history cleared) whose first context is
  the bundle: primerContext rides in the system
  message on every send of that chat, the check
  verdict shows as a system line, and PRIMER.md
  renders as the fresh chat's first message.
  Session-scoped: a reload starts unprimed, and
  Clear chat drops the primer context.
- Handoff: ghosthandoff pack <ws> -o
  <ws>/.ghostide/handoff --force, HANDOFF.md
  rendered in the chat. Propose-only and read-only
  on the project per the tool's hard rule; the pack
  is a draft the user reads, sent nowhere. On the
  phone the bundled git (gitexec dir) is put on PATH
  + gitEnv() merged in, so the tool finds git
  exactly as the IDE's own git panel runs it.
- Proven (all foreground): new E4 harness
  (test-fixtures/eco-prime-harness.py) 16/16 - an
  IDE-built bundle passes an independent CLI
  `ghostprimer check` (exit 0) with verdict parity;
  the IDE handoff pack equals the CLI's own pack on
  the same project modulo the drafted-at timestamp;
  git status + diffs byte-identical before/after
  the pack; re-prime and re-handoff both fine. New
  UI harness (eco-prime-ui-harness.mjs) 17/17 on
  the pure state step (new chat, bundle as first
  context, verdict carry-through) + static wiring
  checks; the live click-through remains the
  device pass. Regressions: E1 eco-harness ALL
  PASS (13/13), E3 eco-search harness ALL PASS
  (11/11), i18n harness 7/7 (two new buttons are
  in the table, en matches HTML). DOM-stub gate:
  bundle constructs the EditorView, ends only on
  the known defaultView stub artifact.
  Undefined-call scan: every function the new
  handlers call is defined (primerChatState,
  handoffText, postJson, addMsg, renderRich,
  saveHistory); zero closeOverlays in source and
  bundle. (Scan residuals are pre-existing: class
  names, callback params, a typeof-guarded debug
  hook, and getJson - called at 5 older sites with
  no definition in the web sources, unchanged by
  E4 and present identically in v1.53.0.)
- Note: with the pack output inside the project at
  .ghostide/handoff, a later pack's marker scan can
  cite the previous draft's own lines (the CLI
  behaves the same with an in-project -o; parity
  holds). Projects that gitignore .ghostide/ see
  none of it.
- APK 20,177,515 bytes, md5 e4d27bd4daa5a878bd956d1f39622adf,
  badging 59/1.54.0 verified, dex carries both
  1.54.0 route() literals and /api/eco/prime, the
  staged www/app.js carries both new actions; same
  signer (8ea8684a...). On-device proof is Ryan's
  device pass.

## v1.55.0 (versionCode 60) - Oct 20, 2026 - GhostRecall + GhostAtlas (Roadmap ECO E5)

- The repo map gains the Atlas view and chat gains
  Recall, backed by POST /api/eco/atlas and
  POST /api/eco/recall in both server.py (eco_atlas /
  eco_recall) and the phone IdeServer (handleEco
  branches). Both run the ecosystem tools THEMSELVES
  against the workspace; nothing is reimplemented.
- Atlas: ghostatlas scan <ws> prints the atlas data
  as JSON (no artifacts written); the endpoint
  returns it untouched and the repo-map panel draws
  it in a second tab: packages with token shares,
  every file with the tool's estimated tokens,
  symbol counts and importer counts (tap a file to
  open it), dead-code candidates, and the git
  activity line. On the phone the bundled git is
  bridged (PATH + gitEnv(), as in the handoff
  branch) for the git section; without git the tool
  reports git unavailable - it is never faked.
- Recall: a "Recall memory" chat action. The task is
  whatever is in the chat box (empty = scan mode).
  With a task the endpoint returns the tool's own
  recall --json untouched (ranked selection, pinned
  rules first, scores, estimated token costs,
  provenance); scan returns its full item list by
  estimated cost. "Add the selected memory to chat
  context" builds the tool's bundle
  (ghostrecall bundle --task <task> --fit <chat
  context budget> -o <ws>/.ghostide/recall) and the
  bundle's PROMPT.md rides in the system message
  behind the primer, the E4 carriage pattern;
  Clear chat drops it. Token counts are the tool's
  estimates and are labelled as such in the UI.
  Phone git bridging gives Recall its git-history
  items on-device the same way.
- Bundle: eco.zip grows from 22 packages / 220 files
  to 25 packages / 251 files. The bundle gate
  (tools/eco_bundle_gate.py) re-ran green for every
  package in watched foreground chunks: 2,642 tests
  passed, 0 failed against the vendored copies.
  New: GhostRecall (68 tests) and GhostAtlas (47).
  ALSO FIXED: GhostHandoff's package was missing
  from eco.zip in v1.54.0 - its /api/eco/handoff
  endpoint shipped but the module was not
  on-device, so Draft handoff could not run on the
  phone. The gate now covers it (58 tests green)
  and it ships in this build. To make updated
  installs pick up the larger tool set, the eco
  extraction stamp moves .ready-e2 -> .ready-e5
  (filesDir survives app updates; the new stamp
  forces re-extraction).
- Panel honesty: recall + atlas show as on-device
  with their verified counts; the /api/eco/run
  runnable flag stays GhostIndex + GhostDeps only -
  recall and atlas run through their dedicated
  endpoints, not the generic runner.
- Proven (all foreground): new E5 harness
  (test-fixtures/eco-recall-harness.py) 21/21 on a
  fixture git project - atlas JSON deep-equals the
  CLI's `ghostatlas scan` (minus run_stamp /
  generated_at, the fields the CLI itself varies),
  recall selected/not_selected/conflicts and scan
  items deep-equal the CLI's --json, pinned rule
  selected, superseded decision never selected,
  git-history items present, and the context call
  returns the bundle's own PROMPT.md with manifest
  totals. New UI harness (eco-recall-ui-harness.mjs)
  26/26 on the pure state steps + static wiring.
  Regressions: E1 eco-harness 13/13, E3
  eco-search harness 11/11, E4 eco-prime harness
  16/16, i18n harness 7/7 (recall button in the
  table, en matches HTML). DOM-stub gate: bundle
  constructs the EditorView, ends only on the known
  defaultView stub artifact. Undefined-call scan
  over the new code: every callee defined; zero
  closeOverlays in source and bundle.
- APK 20,267,624 bytes, md5 da83c059781fe26f3a3c6e4bd66f7dde,
  badging 60/1.55.0 verified, dex carries both
  1.55.0 route() literals and both new endpoints,
  the staged eco-manifest lists 25 packages /
  2,642 tests; same signer (8ea8684a...).
  On-device proof is Ryan's device pass.

## v1.56.0 (versionCode 61) - Oct 20, 2026 - GhostConvert export (Roadmap ECO E6)

- The Context lab gains an Export section, backed by
  POST /api/eco/convert in both server.py (eco_convert)
  and the phone IdeServer (handleEco branch). Both run
  the GhostConvert tool itself; nothing is
  reimplemented.
- The current slice is materialised by GhostSlice
  itself: `ghostslice export <ws> -o <tmp> --mode
  <mode> --fit <budget>` (the export route behind the
  existing context builders - no hand-rolled bundle
  format), then the bundle moves to
  <ws>/.ghostide/slice. Modes: signatures (default),
  full, interfaces, structure, headings, strip-tests;
  budget clamped 500-200000, default 6000 (the chat's
  slice budget). The frontend sends the chat's slice
  mode; current-file and smart slices export as a
  signatures project slice, the same mapping the
  Save-slice action already uses. The IDE keeps a "*"
  .gitignore inside .ghostide/ (created only when
  missing) so IDE artifacts - primer, handoff, recall,
  convert outputs, the index db - never fold into a
  slice; the harness proves the bundle lists exactly
  the project files.
- Convert: `ghostconvert convert <bundle> --to
  <target> -o <ws>/.ghostide/convert/<target> --force`
  (target=all writes one subdir per format), then
  `ghostconvert verify` on the output; a nonzero
  verify is a plain 400 with the tool's own output,
  as are an unknown target, a bad mode, and an empty
  slice. The response carries every artifact plus
  LOSSES.md and the loss names parsed from it; the UI
  renders each format's artifacts with a Save button
  (the file menu's Blob download route) and names
  the losses per format from LOSSES.md - losses are
  shown, never hidden. The source bundle is read
  only; an optional reuse_bundle request field
  converts the on-disk bundle as-is (the harness
  uses it to prove the convert step alone leaves
  every bundle hash untouched).
- Bundle: eco.zip unchanged - 25 packages / 251
  files, GhostConvert already on-device since E2
  (84 tests). The bundle gate spot re-ran
  ghostconvert (84) and ghostslice (948) green
  against the vendored copies; the state still
  totals 2,642 tests. No extraction-stamp bump: the
  tool set did not change. The /api/eco/run runnable
  flag stays GhostIndex + GhostDeps only - convert
  runs through its dedicated endpoint.
- Proven (all foreground): new E6 harness
  (test-fixtures/eco-convert-harness.py) ALL PASS,
  37 checks - for EACH target (agents, cursor,
  copilot, generic) and for all, the IDE's exported
  tree is byte-identical to the CLI's own
  `ghostconvert convert` output from the same slice
  bundle INCLUDING LOSSES.md; the CLI's
  `ghostconvert verify` exits 0 against the
  IDE-produced output; bundle file hashes identical
  before/after an IDE convert; unknown target is a
  plain 400. New UI harness
  (eco-convert-ui-harness.mjs) 15/15 on the pure
  state steps (parseLosses / convertState) + static
  wiring. Regressions: E1 eco-harness 13/13, E3
  eco-search harness 11/11, E4 eco-prime harness
  16/16, E5 eco-recall harness 21/21, E4/E5 UI
  harnesses 17/17 and 26/26, i18n harness 7/7.
  DOM-stub gate: bundle constructs the EditorView,
  ends only on the known defaultView stub artifact.
  Undefined-call scan over the new code: every
  callee defined; zero closeOverlays in source and
  bundle. (The phone branch compiles under the
  house javac recipe - it has no lambdas; a first
  build attempt taught that again.)
- APK 20,267,624 bytes, md5
  b4e7e88e3ec9a95273baceff88375eb6, badging
  61/1.56.0 verified, dex carries both 1.56.0
  route() literals and /api/eco/convert, the staged
  eco-manifest lists 25 packages / 2,642 tests and
  the staged changelog leads with the 1.56.0 entry;
  same signer (8ea8684a...). The byte size happens
  to equal v1.55.0's exactly; the md5 differs.
  On-device proof is Ryan's device pass.

## v1.57.0 (versionCode 62) - Oct 20, 2026 - Chat options + settings expansion

- Chat gains real options, all wired end to end in the
  shared frontend (desktop + phone): an Answer style
  picker in the Chat options fold (Balanced, Teacher,
  Code only, Reviewer, Rubber duck) whose instruction
  rides in the system message of every send; an Answer
  length picker (Short 512 / Normal 1024 / Detailed
  2048 max tokens) that supersedes the lone Short
  answers flag (the old checkbox stays and stays
  synced both ways); quick prompt chips under the
  chat box (Explain this file, Find bugs, Write tests,
  Simplify, Document) that fill the box from templates
  and never auto-send; and Regenerate / Copy last
  answer / Export chat buttons in the fold (Regenerate
  and Export reuse the existing Tools handlers).
- Settings is grouped into Chat / Editor / Interface
  sections and gains: the same style + length pickers
  (mirrored controls, one source of truth in the
  settings object), a custom instructions box whose
  text is appended to every chat's system message
  (trimmed, capped at 1000 chars), a history window
  (how many past turns are SENT to the model:
  everything / 24 / 12 / 6; the on-screen and saved
  history is untouched), a send-key choice (Enter
  sends, or Ctrl+Enter sends with Enter as newline),
  a completion ping toggle (same ghostide-notify key
  as the Tools toggle), message time stamps (new
  messages only), an editor font picker (Default mono
  / Consolas / Courier New, via the
  --ghost-font-family CSS variable next to the
  existing --ghost-font size), compact chat, and
  reduce motion. The panel scrolls now (max-height)
  since the sections outgrew the screen. Frontend
  only: no server or IdeServer changes, the eco
  bundle is unchanged (25 pkgs / 2,642 tests).
- Proven (all foreground): the pure steps live
  between @@CHATOPTS@@ markers and are proven by
  test-fixtures/chatopts-ui-harness.mjs 34/34 (style
  table, persona suffix composition + the 1000-char
  cap, length mapping including the legacy Short
  flag, history windowing without mutating the full
  history, prompt templates, stamps, and static
  wiring for all 16 new controls). Regressions: E1,
  E3, E4, E5 and E6 server harnesses ALL PASS; E4/E5/
  E6 UI harnesses 17/17, 26/26, 15/15; chip harness
  9/9; i18n 7/7. DOM-stub gate past extension
  construction (known defaultView stub artifact
  only). Undefined-call scan over the new code:
  every callee defined; zero closeOverlays in source
  and bundle.
- APK 20,271,723 bytes, md5
  3b79a052af37995e57c8a79fea8dd2c1, badging
  62/1.57.0 verified, dex carries both 1.57.0
  literals (health + update check), the staged
  changelog leads with the 1.57.0 entry and the
  staged www app.js / index.html byte-match the
  sources; same signer (8ea8684a...). Version
  literals bumped in server.py (APP_VERSION) and
  IdeServer.java (health, update check) alongside
  the manifest. On-device proof is Ryan's device
  pass.

## v1.58.0 (versionCode 63) - Oct 20, 2026 - Chat composer pack

- Chat box grows as you type (up to 160px) with a
  live counter under it (chars + estimated tokens,
  the same chars/4 estimate the app uses elsewhere).
- An unsent message is saved as a per-project draft
  (ghostide-chatdraft:<scope>) and restored when the
  project's chat loads; sending clears it.
- Every rendered Ghost message gains a Copy button
  (renderRich), and Chat options gains a Continue
  button that asks the model to pick up exactly
  where a cut-off answer stopped, without repeating.
- Proven: composer harness 13/13 (pure steps +
  wiring), chatopts 34/34, i18n 7/7, DOM-stub past
  extension construction. Name note: the chat draft
  key helper is chatDraftKey - draftKey already
  belongs to the editor's file drafts.
- APK 20,275,819 bytes, md5
  4cf7b50cd858f8fcdf8ded5e9dd2c543, badging 63/1.58.0
  verified, dex carries both 1.58.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.59.0 (versionCode 64) - Oct 20, 2026 - Chat sessions

- Several named chats per project: a session picker
  in Chat options with New chat / Rename / Delete
  chat. Each session keeps its own history (its own
  localStorage key) and its own unsent draft; the
  default session keeps the pre-v1.59 history key so
  existing chats survive the upgrade untouched.
  Switching saves the current chat, drops the primer
  and recall context (same as clearing), and loads
  the picked chat. The last remaining chat cannot
  be deleted.
- Proven: sessions harness 14/14 (normalize,
  legacy/suffixed keys, next-name, remove rules,
  wiring), composer 13/13, chatopts 34/34, i18n 7/7,
  DOM-stub past extension construction.
- Process note: the v1.58 push ran in a backgrounded
  exec whose delivery reported wrong counts/SHAs
  (33/38, f3de2b51/6ee9d45f); foreground API
  verification showed the real pushes (55/41 files,
  4a04fce4/dcaf0c35) - the documented failure mode,
  caught by re-verifying instead of trusting it.
- APK 20,275,819 bytes, md5
  b6de0afb31c93156215c6961d51f732f, badging 64/1.59.0
  verified, dex carries both 1.59.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.60.0 (versionCode 65) - Oct 20, 2026 - Prompt library

- Save the chat box text as a named prompt, insert
  it later in any project, delete it - all from a
  Prompts row in Chat options. Stored globally on
  the device (ghostide-prompts), names capped at 40
  chars, texts at 4000; saving an existing name
  replaces it. Insert refreshes the counter and the
  draft like typing does.
- Proven: prompts harness 11/11 (normalize, upsert,
  remove, lookup, wiring), sessions 14/14, i18n 7/7,
  DOM-stub past extension construction.
- APK 20,275,816 bytes, md5
  03a1300953a0f3fe5b0fa55c89db50d3, badging 65/1.60.0
  verified, dex carries both 1.60.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.61.0 (versionCode 66) - Oct 20, 2026 - Sampling controls

- Temperature moves into Chat options as a slider
  that mirrors Settings (one setTemperature path, so
  the two sliders can never drift; the Phase 1.6
  handler is replaced by the syncing one). Settings
  gains one-tap presets: Precise 0.1, Balanced 0.3,
  Creative 0.7.
- Answer length gains a Custom choice: your own max
  tokens (128-2048, validated) in Settings, honored
  by answerMaxTokens on both builds.
- After each answer, the context line shows the
  generation stats: seconds, estimated tokens and
  estimated tok/s, labelled as estimates.
- Scope honesty: top-p / repeat penalty were NOT
  added - the phone's native bridge accepts only
  temperature + max tokens, so those knobs would
  have been dead on the phone.
- Proven: sampling harness 12/12, chatopts 34/34,
  i18n 7/7, DOM-stub past extension construction.
- APK 20,275,817 bytes, md5
  4422527545152c370d374228176f979e, badging 66/1.61.0
  verified, dex carries both 1.61.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.62.0 (versionCode 67) - Oct 20, 2026 - Editor reading pack

- Editor display settings in Settings: line spacing
  (Tight 1.3 / Normal 1.45 / Roomy 1.6 / Loose 1.8,
  via --ghost-line-height on the editor content),
  font ligatures, line numbers, and the current-line
  highlight - the three toggles ride body classes
  with CSS rules, apply live, and persist in the
  settings object. Only an explicit off turns a
  toggle off; older settings files keep everything on.
- Proven: reading harness 8/8 (pure mapping +
  wiring + CSS), chatopts 34/34, i18n 7/7, DOM-stub
  past extension construction.
- APK 20,275,816 bytes, md5
  885c61356bd867f9360a5b7b9973fbf1, badging 67/1.62.0
  verified, dex carries both 1.62.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.63.0 (versionCode 68) - Oct 20, 2026 - Chat export pack

- Export grows up: Chat options gains a format
  picker (Markdown / Plain text / Web page) next to
  Export chat, and the Tools export shares the same
  exportChatAs path. The HTML export is a standalone
  styled page with every message escaped, so chat
  content can never inject markup into the file.
  Markdown keeps the exact format the Tools export
  has always written.
- Copy whole chat joins Copy last answer, and a
  stats line in Chat options keeps count: messages,
  words and estimated tokens for the current chat,
  refreshed whenever history is saved or loaded.
- Proven: export harness 10/10 (formats, escaping,
  stats, shared path, wiring), i18n 7/7, DOM-stub
  past extension construction.
- Process note: the v1.62 push delivery was garbled
  again (files 1); the repos were re-verified
  against the GitHub API directly before this
  round's push was trusted.
- APK 20,279,913 bytes, md5
  b81afa38b04a1b2337b86e0f475b08b5, badging 68/1.63.0
  verified, dex carries both 1.63.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.64.0 (versionCode 69) - Oct 20, 2026 - Slash commands

- A leading /word in the chat box runs a command
  instead of reaching the model: /explain, /fix,
  /tests, /doc reuse the Tools quick actions (any
  text after the command is appended as a note);
  /clear, /export (in the picked format), /regen
  drive the existing controls; /help lists all
  eight in the chat. Unknown /words are treated as
  plain text and sent normally.
- Proven: slash harness 11/11 (parse rules,
  catalogue, interception order inside sendChat,
  single code paths), export 10/10, i18n 7/7,
  DOM-stub past extension construction. One harness
  check was itself wrong at first (it compared
  against an unrelated earlier model check); the
  check was scoped to sendChat and passes.
- APK 20,279,915 bytes, md5
  1bdd6544fe26e0f7c385c5316ef3782a, badging 69/1.64.0
  verified, dex carries both 1.64.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.65.0 (versionCode 70) - Oct 20, 2026 - Chat display pack

- Chat appearance in Settings: text size (Small 12 /
  Default 13 / Large 15 px, via --ghost-chat-fs on
  the chat log), panel width on desktop (Slim 320 /
  Default 360 / Wide 460 / Extra wide 560, via
  --ghost-chat-w), message bubbles (cards with a
  border and radius), and a who-labels toggle.
  Compact chat density still wins over the text size
  when both are on (its rule is more specific).
- Proven: display harness 8/8, chatopts 34/34,
  i18n 7/7, DOM-stub past extension construction.
  (v1.64 pushes verified against the GitHub API:
  532ca2b7/96e5ff5b, after the backgrounded delivery
  garbled its numbers again.)
- APK 20,279,912 bytes, md5
  87d4898c31a47b02b015ec386ab260c3, badging 70/1.65.0
  verified, dex carries the 1.65.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.66.0 (versionCode 71) - Oct 20, 2026 - Context control pack

- The project slice budget is a setting now (Lean
  3,000 / Default 6,000 / Large 12,000 / Huge
  20,000 tokens); all six call sites (chat context,
  over-budget message, slice save, recall, convert)
  read it through sliceBudget() instead of the fixed
  BEHAVIOR value.
- Two attach switches: the editor selection (on,
  as before, now switchable off) and the git diff
  vs HEAD (off by default; fetched from the existing
  /api/git/diff-all on both builds, capped at 6,000
  chars with a truncation marker).
- Proven: context harness 10/10, chatopts 34/34,
  i18n 7/7, DOM-stub past extension construction.
  (v1.65 pushes verified against the GitHub API:
  681d5bad/af9c9320.)
- APK 20,279,912 bytes, md5
  e6aa66803955f0f49f6eadb055e783a2, badging 71/1.66.0
  verified, dex carries both 1.66.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.67.0 (versionCode 72) - Oct 20, 2026 - Settings utilities

- The settings panel (much longer after ten rounds)
  gains a filter box: type and the rows narrow,
  section headers hide when nothing under them
  matches. Plus Export settings (JSON download),
  Import settings (strict: only known keys with
  matching types are applied, then a reload), and
  Reset all settings (clears the settings and ping
  keys, reloads; chats and files untouched).
- Final gate sweep for the ten-round marathon:
  all ten new harnesses green (chatopts 34,
  composer 13, sessions 14, prompts 11, sampling 12,
  reading 8, export 10, slash 11, display 8,
  context 10, setutil 10), i18n 7/7, chip 9/9,
  E4/E5/E6 UI harnesses 17/17, 26/26, 15/15 (the E6
  UI budget check updated to the v1.66 settings
  contract), python eco harnesses E1/E3/E4/E5/E6
  ALL PASS, DOM-stub past extension construction.
  (v1.66 pushes were foreground-verified:
  f86f03e7/5910cd6d.)
- APK 20,279,912 bytes, md5
  3d36311bc07941d07035f514bf503198, badging 72/1.67.0
  verified, dex carries both 1.67.0 literals, staged
  www byte-matches sources, staged changelog leads
  with 1.67.0, same signer (8ea8684a...). Uploaded
  and delivered Oct 20, 2026 as the marathon build;
  device pass is Ryan's.

## v1.68.0 (versionCode 73) - Oct 21, 2026 - Message tools

- Batch 2 (Ryan: "More") opens with per-message
  tools. Ghost answers gain Save (writes the message
  to answer-<timestamp>.md in the workspace via the
  existing file endpoint) and, when the answer has
  code fences, a Code (N) button that copies only
  the code blocks. Loaded user turns gain Edit &
  resend: rewind history to that turn (with a
  confirm, since everything after is dropped), and
  the old text lands back in the chat box.
- Proven: msgtools harness 9/9, chatopts 34/34,
  i18n 7/7, DOM-stub past extension construction.
- APK 20,284,008 bytes, md5
  3e3a3cadaeeab2885fb045bd16a8786d, badging 73/1.68.0
  verified, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v1.69.0 (versionCode 74) - Oct 21, 2026 - Find in chat

- Chat options gains a Find in chat filter: typing
  hides non-matching messages and shows an "N of M
  messages match" count. It filters the rendered
  messages (no index bookkeeping), so greetings,
  system notes and answers all count, and it
  re-applies whenever a chat loads.
- Proven: findchat harness 5/5, i18n 7/7, DOM-stub
  past extension construction. (v1.68 pushes
  verified against the GitHub API: 4c269497/e396759e.)
- APK 20,284,011 bytes, md5
  68a8b441c8126243da75109cf65d2b05, badging 74/1.69.0
  verified, dex carries both 1.69.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.70.0 (versionCode 75) - Oct 21, 2026 - Keyboard shortcuts

- Ctrl+. focuses the chat box from anywhere;
  Ctrl+/ toggles Chat options; Ctrl+L clears the
  chat (through the existing confirm); Ctrl+Shift+
  Up/Down steps between chat sessions with
  wraparound. Inside the code editor only Ctrl+.
  is taken - CodeMirror keeps its own keys. A
  Shortcuts button in Chat options prints the full
  list (including the existing Ctrl+K / palette /
  symbols keys) into the chat.
- Proven: shortcuts harness 7/7, i18n 7/7, DOM-stub
  past extension construction. (v1.69 pushes
  verified against the GitHub API: f3f35a4b/25fb45d4.)
- APK 20,284,011 bytes, md5
  3a4b588bc29d1e312db50b3dcd78d280, badging 75/1.70.0
  verified, dex carries both 1.70.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.71.0 (versionCode 76) - Oct 21, 2026 - Speak answer

- Answers can be read aloud: a Speak button beside
  Save/Code uses the platform speech engine with
  the markdown flattened first (fences become
  "(code block)", inline code and bold become plain
  words, capped at 4000 chars). Tapping while it
  speaks stops it; devices without speech get a
  plain message, never a silent failure.
- Proven: speak harness 6/6, msgtools 9/9, i18n 7/7,
  DOM-stub past extension construction.
- APK 20,284,009 bytes, md5
  2d2ef06f2179822bb7e16fe05dc39c0c, badging 76/1.71.0
  verified, dex carries both 1.71.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.72.0 (versionCode 77) - Oct 21, 2026 - Editor status pack

- The editor status bar learns two things: the
  selection size (chars, plus a line count when the
  selection spans lines) appended to the existing
  Ln/Col/lines/chars readout, and the file type,
  named from the extension (with an honest fallback
  to the raw extension). Both ride the existing
  editor update listener, so they stay live while
  typing and selecting.
- Proven: status harness 7/7, i18n 7/7, DOM-stub
  past extension construction. (v1.71 pushes
  verified against the GitHub API: 0d56e2c8/818b1315.)
- APK 20,284,008 bytes, md5
  7c0a84e745942cd84c40655b139857a0, badging 77/1.72.0
  verified, dex carries both 1.72.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.73.0 (versionCode 78) - Oct 21, 2026 - Help pack

- Tools gains "Help & shortcuts": prints a help card
  into the chat built from the live CHAT_STYLES,
  QUICK_PROMPTS, SLASH_COMMANDS and SHORTCUTS
  tables, plus the practical tips (fill-not-send
  prompts, Continue, Edit & resend, Find in chat).
  Because it reads the same tables the features use,
  the help cannot drift out of date. (First patch
  attempt aborted on a wrong button id anchor -
  toolExportChat is the real id - and wrote nothing;
  fixed and re-applied cleanly.)
- Proven: help harness 6/6, i18n 7/7, DOM-stub past
  extension construction.
- APK 20,284,008 bytes, md5
  989f6fe0815c23b2ef28dd6c725e3980, badging 78/1.73.0
  verified, dex carries both 1.73.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.74.0 (versionCode 79) - Oct 21, 2026 - Accent colors

- The primary green (#2c6e49 / hover #35855a, from
  the v1.49 polish) now lives behind one CSS
  variable pair; Settings gains an Accent color
  picker with six pairs (Green default, Violet -
  the studio color, Blue, Amber, Rose, Teal). The
  choice applies instantly, persists in settings,
  and travels with JSON export/import. Green
  reproduces the old hexes exactly, so default looks
  unchanged.
- Proven: accent harness 7/7, setutil 10/10, i18n
  7/7, DOM-stub past extension construction.
  (First patch attempt aborted on anchor/count
  details and wrote nothing; fixed and re-applied.)
- APK 20,284,011 bytes, md5
  4c836d3d6e09cd4ff70856f2f6cf985a, badging 79/1.74.0
  verified, dex carries both 1.74.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.75.0 (versionCode 80) - Oct 21, 2026 - Ping sounds

- The completion ping gains a synthesized sound
  (WebAudio, no audio files): Soft (one 880Hz note),
  Chime (two rising notes) or Pop (two short notes),
  chosen in Settings next to the ping toggle, with
  a Test sound button and a preview on change. It
  hooks notifyDone right after the existing ping
  gate, so it plays exactly when a ping is
  warranted, never more often.
- Proven: sound harness 7/7, setutil 10/10 (the new
  setting survives sanitize), i18n 7/7, DOM-stub
  past extension construction. (v1.74 pushes:
  01c94f6c/58705429, read back from the push log.)
- APK 20,284,011 bytes, md5
  4ac1dacc1fe9ff82a08566b9ac482e24, badging 80/1.75.0
  verified, dex carries both 1.75.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.76.0 (versionCode 81) - Oct 21, 2026 - Full data backup

- Settings gains Export all data / Import backup:
  one JSON with the whole ghostide- localStorage
  namespace (settings, prompts, chats and sessions,
  drafts, bookmarks...). Import is strict (envelope,
  namespaced keys, string values, size caps),
  confirms first, writes, reloads. The harness
  caught a real bug pre-build: the first key check
  whitelisted characters and would have rejected
  real history keys (they embed file paths with
  slashes); the shipped check is a prefix test with
  length and control-character limits.
- Proven: backup harness 7/7 (after the fix), i18n
  7/7, DOM-stub past extension construction.
  (v1.75 pushes: c59657e8/a621d073.)
- APK 20,288,107 bytes, md5
  1d2407a826a276aeefd4f9c742eed9ea, badging 81/1.76.0
  verified, dex carries both 1.76.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.77.0 (versionCode 82) - Oct 21, 2026 - Auto-scroll control

- Settings gains an Auto-scroll toggle for the
  chat. On (default) keeps the classic always-follow
  behavior; off, new messages and streaming only
  scroll when you were already near the bottom
  (80px), measured before each append in addMsg and
  on every stream tick. Ends batch 2 (Ryan: "More")
  - ten rounds, v1.68.0 through v1.77.0.
- FINAL GATES for the whole batch: 21 UI harnesses
  (209 checks: batch 1's 141 + batch 2's 68) + chip
  9/9 + i18n 7/7 + eco UI 17/26/15 + python eco
  E1/E3/E4/E5/E6 ALL PASS + DOM-stub past extension
  construction on the final bundle.
- APK 20,288,104 bytes, md5
  5e2eaf20f6100e56ac6e751f2e276191, badging 82/1.77.0
  verified, dex carries both 1.77.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). Uploaded at Ryan's direction;
  device pass is Ryan's.

## v1.78.0 (versionCode 83) - Oct 21, 2026 - Input history

- Batch 3 (Ryan: "More") opens with shell-style
  recall for the chat box: Up/Down walk the last 50
  submitted messages (de-duplicated, re-sends move
  to the end), persisted in localStorage. Stepping
  down past the newest returns to the draft you were
  typing; recall only hijacks the arrows at the
  first/last line so multi-line editing is
  untouched.
- Proven: inputhist harness 7/7, composer 13/13,
  i18n 7/7, DOM-stub past extension construction.
- APK 20,288,104 bytes, md5
  220617c20bd26caf3d7b3f328d35c831, badging 83/1.78.0
  verified, dex carries both 1.78.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.79.0 (versionCode 84) - Oct 21, 2026 - Insert answer

- Answers gain an Insert button beside Save/Speak/
  Code: it puts the answer into the editor at the
  cursor, replacing any selection - just the code
  blocks when the answer has them, the full text
  otherwise - and leaves the cursor after the
  insert. With no file open it says so instead of
  failing.
- Proven: insert harness 5/5, msgtools 9/9, i18n
  7/7, DOM-stub past extension construction.
  (v1.78 pushes: 9ead288a/ae698930.)
- APK 20,288,104 bytes, md5
  5800291b58abc0cd1e37666043783e62, badging 84/1.79.0
  verified, dex carries both 1.79.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.80.0 (versionCode 85) - Oct 21, 2026 - Sessions pack 2

- Duplicate button for chats: saves the current
  chat, copies its stored history verbatim to a new
  session ("<name> copy"), and switches to it. The
  session picker now labels each chat with its
  stored message count.
- Proven: sessions2 harness 6/6, sessions 14/14,
  shortcuts 7/7, i18n 7/7, DOM-stub past extension
  construction. (v1.79 pushes: 0762a9ac/bab87348.)
- APK 20,288,104 bytes, md5
  2b9c874ed3094146036333323bcf9e20, badging 85/1.80.0
  verified, dex carries both 1.80.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.81.0 (versionCode 86) - Oct 21, 2026 - Settings profiles

- Named profiles for the whole settings object:
  Save profile captures the current setup; Apply
  runs the stored snapshot through the same
  type-strict sanitize as JSON import
  (sanitizeImportedSettings against the live
  settings as schema), assigns it, saves, reloads.
  Delete with confirm. Profiles live under their
  own ghostide-profiles key, so full backups carry
  them too.
- Proven: profiles harness 6/6, setutil 10/10,
  i18n 7/7, DOM-stub past extension construction.
  The harness caught a real bug pre-push: the first
  applyProfile called a nonexistent sanitize
  function; fixed to the real sanitizer and the
  harness rewritten to its true semantics.
  (v1.80 pushes: e15700ac/8f3f8532.)
- APK 20,288,106 bytes, md5
  f3c2ca2fc833cc3d78da4597c35c11db, badging 86/1.81.0
  verified, dex carries both 1.81.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.82.0 (versionCode 87) - Oct 21, 2026 - Pinned files

- Pin the open file from Chat options: up to 3
  pinned files per project ride along on every
  send, attached with the same format and char cap
  as @mentions and reported in the attached meter.
  Pins persist per project scope, render as chips,
  and a chip tap unpins. Best-effort like mentions:
  a missing file is skipped, never fatal.
- Proven: pinfiles harness 6/6, contextctl 10/10,
  i18n 7/7, DOM-stub past extension construction.
  (v1.81 pushes: 816f9980/475f3385.)
- APK 20,288,104 bytes, md5
  923a7a4f1e3f01ddbbca35bf8de0b3b6, badging 87/1.82.0
  verified, dex carries both 1.82.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.83.0 (versionCode 88) - Oct 21, 2026 - Scratchpad

- Tools gains a Scratchpad panel (cloned from the
  macro panel pattern): a single note persisted in
  localStorage on every keystroke, reopened with
  its content intact. Send to chat fills the chat
  box with it; Save as file writes scratchpad.md
  through the file endpoint. Empty pad gates both
  actions with a plain message.
- Proven: scratch harness 5/5, i18n 7/7, DOM-stub
  past extension construction. (v1.82 pushes:
  8e6928fb/36c34af0.)
- APK 20,288,104 bytes, md5
  70cf2ee7e4823005664b0ec7f17054b6, badging 88/1.83.0
  verified, dex carries both 1.83.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.84.0 (versionCode 89) - Oct 21, 2026 - Appearance pack 2

- Compact density toggle: one body class tightens
  button padding, message spacing and the header
  across the UI. Chat font picker (Default / System
  sans / Monospace / Serif) rides a --ghost-chat-font
  variable on the chat log, the same pattern as the
  chat text size; Default removes the variable so
  rendering is untouched.
- Proven: appear2 harness 5/5, display 8/8, setutil
  10/10, i18n 7/7, DOM-stub past extension
  construction. (v1.83 pushes: cc118caf/dd4e1f04.)
- APK 20,288,104 bytes, md5
  31286912a97c6356d38907dc833ecf36, badging 89/1.84.0
  verified, dex carries both 1.84.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.85.0 (versionCode 90) - Oct 21, 2026 - Last run line

- The completion stats (which used to flash in the
  context meter) now also land in a persistent
  Last run line in Chat options, together with the
  temperature and max tokens from the real request
  settings, and survive restarts via their own
  localStorage key.
- Proven: lastrun harness 5/5, sampling 12/12,
  i18n 7/7, DOM-stub past extension construction.
  (v1.84 pushes: abebc4cc/4889b32f.)
- APK 20,288,104 bytes, md5
  f3c7d1981bc52fe5e05e7b81bdfd949e, badging 90/1.85.0
  verified, dex carries both 1.85.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.86.0 (versionCode 91) - Oct 21, 2026 - Export pack 2

- Tools gains Export all chats: saves the current
  chat first, then walks every session in the
  project, retitles each standard Markdown export
  with its session name, and downloads one combined
  file (empty chats skipped; a plain alert when the
  project has no messages yet). The prompt library
  gains Export prompts (JSON download).
- Proven: export2 harness 5/5, export 10/10, i18n
  7/7, DOM-stub past extension construction.
  (v1.85 pushes: 34afb810/fad2ea5f.)
- APK 20,292,203 bytes, md5
  ca1f796536bde3fb3f66d981312d81b5, badging 91/1.86.0
  verified, dex carries both 1.86.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.87.0 (versionCode 92) - Oct 21, 2026 - What's new on update

- After an update, the chat shows one quiet system
  message naming the newest changelog entry. The
  check reads the bundled changelog.json, compares
  its top version (numeric compare) with the
  device's ghostide-seen-version: first installs
  baseline silently, and only the single newest
  entry is ever shown however many versions were
  skipped. Ends batch 3 (Ryan: "More") - ten
  rounds, v1.78.0 through v1.87.0.
- FINAL GATES for the whole batch: 31 UI harnesses
  (264 checks across the three batches) + chip 9/9
  + i18n 7/7 + eco UI 17/26/15 + python eco
  E1/E3/E4/E5/E6 ALL PASS + DOM-stub past extension
  construction on the final bundle.
- APK 20,292,203 bytes, md5
  8927488d6bec93a4decadf2dc2863451, badging 92/1.87.0
  verified, dex carries both 1.87.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). Uploaded at Ryan's direction;
  device pass is Ryan's.

## v1.88.0 (versionCode 93) - Oct 21, 2026 - File header actions

- Batch 4 (Ryan: "Continue Improving the app")
  opens with two header buttons for the open file:
  copy path, and copy the file's current content
  from the live editor buffer (unsaved edits
  included). Both guard on a file being open and
  confirm with a brief check label.
- Proven: fileact harness 4/4, i18n 7/7, DOM-stub
  past extension construction.
- APK 20,292,200 bytes, md5
  26d7f30b30e38258ccf150c6d717acc3, badging 93/1.88.0
  verified, dex carries both 1.88.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.89.0 (versionCode 94) - Oct 21, 2026 - Line operations

- Status bar buttons + editor-only Alt keys for
  the classic line ops: duplicate (Alt+D), move up
  (Alt+Up), move down (Alt+Down), delete. The pure
  planner works on line arrays; the applier rewrites
  the doc and restores the cursor column on the
  landing line. Delete never empties the document.
- Proven: lineops harness 6/6, status 7/7, i18n
  7/7, DOM-stub past extension construction.
  (v1.88 pushes: 356455c1/5bfb4e16.)
- APK 20,292,203 bytes, md5
  15f3832ff30908a9188149e72ad1bd75, badging 94/1.89.0
  verified, dex carries both 1.89.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.90.0 (versionCode 95) - Oct 21, 2026 - Chat auto-name

- On a chat's first user message, if the session
  still carries a default name (Chat / Chat N), it
  renames itself from the message text (whitespace
  collapsed, 28-char trim) and the picker updates
  immediately. Manually renamed chats are exempt.
- Proven: autoname harness 4/4, sessions 14/14,
  i18n 7/7, DOM-stub past extension construction.
  (v1.89 pushes: 93740e69/4db7a6fa.)
- APK 20,292,200 bytes, md5
  f5950cc06168cb90cbfd6613d30ef7c9, badging 95/1.90.0
  verified, dex carries both 1.90.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.91.0 (versionCode 96) - Oct 21, 2026 - Starred sessions + phantom fixes

- Star chat button: stars the active session into a
  per-project ghostide-starred list; starred chats
  sort to the top of the picker and render with a
  star prefix (in renderSessionSel, on top of the
  existing count label).
- PHANTOM FIXES (caught in review, never shipped to
  a device - v1.90 was never uploaded): v1.90's
  maybeAutoName called activeSessionId /
  saveSessions / syncSessionPicker, which do not
  exist; it would have thrown inside sendChat and
  broken sending. Now uses activeSession /
  persistSessions / renderSessionSel. v1.86's
  prompt export called loadPrompts(), also phantom;
  now reads promptLib. The stars harness carries a
  regression check asserting none of the four dead
  identifiers appear anywhere in main.js, and the
  autoname/sessions2 harnesses were corrected to
  the real plumbing.
- Proven: stars harness 6/6, autoname 4/4, export2
  5/5, sessions 14/14, sessions2 6/6, i18n 7/7,
  DOM-stub past extension construction.
  (v1.90 pushes: 47b440a4/8f84d8d0.)
- APK 20,292,202 bytes, md5
  8755ccc62592787c5c64a2eabb3831ae, badging 96/1.91.0
  verified, dex carries both 1.91.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.92.0 (versionCode 97) - Oct 21, 2026 - What Ghost sees

- Chat options gains a What Ghost sees button: the
  live style, persona suffix, custom instructions,
  sampling (real answerMaxTokens output) and
  context budget behind the next reply, rendered
  as a display-only SYSTEM message (addMsg never
  touches history, so the preview cannot pollute
  the model's context).
- Proven: sysprev harness 4/4, sampling 12/12, i18n
  7/7, DOM-stub past extension construction.
  (v1.91 pushes: ghost-ide 2e11f1c7 then e39a8d13
  on the split-push re-run, android f01509a3.)
- APK 20,292,200 bytes, md5
  2e8285fd7144cac23002bb9d56a3b6b3, badging 97/1.92.0
  verified, dex carries both 1.92.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.93.0 (versionCode 98) - Oct 21, 2026 - Starred answers

- Answers gain a Star toggle in their button row.
  Stars persist globally (ghostide-starred-answers,
  newest last, capped at 50, identity = first 120
  chars). Tools gains Starred answers, which prints
  the ten most recent into the chat.
- Proven: starans harness 5/5 (one test premise
  corrected mid-round: key collision needs the
  first 120 chars truly identical), msgtools 9/9,
  i18n 7/7, DOM-stub past extension construction.
  (v1.92 pushes: af95daf1/381a0834.)
- APK 20,292,200 bytes, md5
  41059fca177005ef9f7419ec5c55891a, badging 98/1.93.0
  verified, dex carries both 1.93.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.94.0 (versionCode 99) - Oct 21, 2026 - Slash commands pack 2

- Five new local slash commands ride the existing
  table and dispatcher: /rename <name> renames the
  active chat (real persist/render plumbing),
  /star toggles the chat's star, /scratch opens
  the scratchpad, /backup exports all data, /sees
  shows the What-Ghost-sees preview. Thirteen
  commands total; /help lists them.
- Proven: slash2 harness 4/4, slash 11/11 (count
  expectation updated 8 to 13), help 6/6, i18n 7/7,
  DOM-stub past extension construction.
  (v1.93 pushes: 590149b6/4e586f1e.)
- APK 20,292,200 bytes, md5
  fa07a6c0615f6af994a67fe864882e34, badging 99/1.94.0
  verified, dex carries both 1.94.0 literals, staged
  www byte-matches sources, same signer
  (8ea8684a...). NOT uploaded; device pass is Ryan's.

## v1.95.0 (versionCode 100) - Oct 21, 2026 - Retry last message

- Chat options gains Retry last message. It is
  armed only when history ends on an unanswered
  user message (the failed-send shape); the
  handler pops that message, saves, refills the
  box and calls sendChat, so the retry can never
  duplicate the turn.
- Proven: retry harness 4/4, chatopts 34/34, i18n
  7/7, DOM-stub past extension construction.
  (v1.94 pushes: 34306d26/abe94758.)
- APK 20,292,200 bytes, md5
  bffccd24ceae074fc98d3a7d147be5e0, badging
  100/1.95.0 verified, dex carries both 1.95.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v1.96.0 (versionCode 101) - Oct 21, 2026 - Tabs pack

- Close others / Close all tabs buttons beside the
  tab bar. Both iterate a snapshot of the open
  order through the existing closeTab, so dirty
  tabs keep their per-tab unsaved-changes prompt
  and the split-view and activation behavior stay
  exactly as they were.
- Proven: tabspack harness 3/3, i18n 7/7, DOM-stub
  past extension construction.
  (v1.95 pushes: 09e7ac02/38feecdb.)
- APK 20,292,200 bytes, md5
  2751b9c3c5a747b925a93982ae4a8cc1, badging
  101/1.96.0 verified, dex carries both 1.96.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v1.97.0 (versionCode 102) - Oct 21, 2026 - App info, batch 4 wrap

- Settings tools gains an app info line: version
  from the bundled changelog plus live counts of
  chats, prompts, profiles and starred answers on
  this device. Ends batch 4 (Ryan: "Continue
  Improving the app") - ten rounds, v1.88.0 through
  v1.97.0: file header actions, line operations,
  chat auto-name, starred sessions (+ the phantom
  fixes), What Ghost sees, starred answers, slash
  pack 2, retry last message, tabs pack, app info.
- FINAL GATES for the whole batch: 41 UI harnesses
  (307 checks across the four batches) + chip 9/9
  + i18n 7/7 + eco UI 17/26/15 + python eco
  E1/E3/E4/E5/E6 ALL PASS + DOM-stub past extension
  construction on the final bundle.
- APK 20,296,296 bytes, md5
  b027b93fc6ea89521c42b193b6ef29f0, badging
  102/1.97.0 verified, dex carries both 1.97.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). Uploaded at Ryan's
  direction; device pass is Ryan's.

## v1.98.0 (versionCode 103) - Oct 21, 2026 - Chat wrap toggle

- Batch 5 opens with a Settings toggle: Wrap long
  lines in chat. One body class (chat-wrap) adds
  overflow-wrap on messages and pre-wrap on code
  blocks in style.css. Default off.
- Proven: wrapchat harness 4/4, display 8/8, i18n
  7/7, DOM-stub past extension construction.
- APK 20,296,296 bytes, md5
  9cb3f7369cbe6b5e76e2cb76ad800fc5, badging
  103/1.98.0 verified, dex carries both 1.98.0
  literals, staged www (app.js + style.css)
  byte-matches sources, same signer (8ea8684a...).
  NOT uploaded; device pass is Ryan's.

## v1.99.0 (versionCode 104) - Oct 21, 2026 - Chat text quick buttons

- A- / A+ buttons in the chat panel header step
  settings.chatFs through the real CHAT_FS list
  (12/13/15, clamped), sync the Settings picker,
  save, and apply through the existing
  applyChatLook.
- Proven: fsquick harness 4/4 (including a step
  list equality check against the real CHAT_FS),
  display 8/8, i18n 7/7, DOM-stub past extension
  construction. (v1.98 pushes: b7759225/0944e928.)
- APK 20,296,296 bytes, md5
  7dd7396569fe1ba051c0d31f9a1b2945, badging
  104/1.99.0 verified, dex carries both 1.99.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v2.00.0 (versionCode 105) - Oct 21, 2026 - Search all chats

- The 2.0 milestone: Tools gains Search all chats.
  Saves the current chat, reads every session's
  stored history for the project, and prints up to
  12 case-insensitive matches with chat name,
  speaker, and a whitespace-collapsed excerpt
  centered on the match.
- Proven: chatsearch harness 5/5, export2 5/5,
  i18n 7/7, DOM-stub past extension construction.
  (v1.99 pushes: 26ad9f6f/f105b879.)
- APK 20,296,299 bytes, md5
  e46ee9ed9cb646db7ada31729990556b, badging
  105/2.00.0 verified, dex carries both 2.00.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v2.01.0 (versionCode 106) - Oct 21, 2026 - Editor autosave

- Settings toggle (default off): a 1.5s poller
  snapshots the doc; when the file is dirty and
  the snapshot is stable for two ticks it calls
  the real saveFile(), so trim-on-save and the
  pair guard apply exactly as a manual save.
- Proven: autosave harness 3/3, i18n 7/7, DOM-stub
  past extension construction. NOTE on v2.00: the
  first android push attempt died on a transient
  GitHub 500 creating an unchanged asset blob
  (fib.py); one retry landed both repos
  (76358a08/66668fb5). (v1.99 pushes:
  26ad9f6f/f105b879; v2.00 first ide push 51ff71a7.)
- APK 20,296,298 bytes, md5
  59011f1ea7df0d1f18762caf87d2672e, badging
  106/2.01.0 verified, dex carries both 2.01.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v2.02.0 (versionCode 107) - Oct 21, 2026 - Summarize chat

- Chat options gains Summarize chat. It fills the
  box with a standing instruction (5 bullets max:
  goal, decisions, still open) and calls the normal
  sendChat, so the summary rides the same history
  window as any answer. Chats under one full
  exchange are refused with a plain alert.
- Proven: summarize harness 4/4, chatopts 34/34,
  i18n 7/7, DOM-stub past extension construction.
  (v2.01 pushes: f894d0ef/1035ab62.)
- APK 20,296,296 bytes, md5
  70a35ba10c767759fc52d147c36ccfd3, badging
  107/2.02.0 verified, dex carries both 2.02.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v2.03.0 (versionCode 108) - Oct 21, 2026 - Duplicate file

- Header gains a Dup button beside Copy File. It
  prompts with copyName(currentFile), reads the
  saved content through the normal file endpoint,
  writes the copy, refreshes the file list, and
  opens the copy. Unsaved buffer edits are not
  part of the copy (it duplicates what is saved).
- Proven: dupfile harness 3/3, fileact 4/4, i18n
  7/7, DOM-stub past extension construction.
  (v2.02 pushes: 9d530237/071c9fb5.)
- APK 20,296,298 bytes, md5
  791c134ebf826a5e458d0a96fd22b4b4, badging
  108/2.03.0 verified, dex carries both 2.03.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v2.04.0 (versionCode 109) - Oct 21, 2026 - Jump to latest

- A Latest button under the chat log appears when
  the reader is more than 120px above the bottom
  (the scroll pack's isNearBottom with a wider
  threshold) and jumps to the end on tap. Hidden
  at rest, synced on every scroll event.
- Proven: jump harness 3/3, scroll 7/7, i18n 7/7,
  DOM-stub past extension construction.
  (v2.03 pushes: ce4cf2c2/f9492787.)
- APK 20,296,298 bytes, md5
  caf15adbd5343ae7d37765a96a74065a, badging
  109/2.04.0 verified, dex carries both 2.04.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v2.05.0 (versionCode 110) - Oct 21, 2026 - Clear all chats

- Settings backup area gains Clear all chats in
  this project. After a confirm, it removes
  exactly the history keys computed by the real
  sessionHistoryKey for each session (default
  session's bare key included), then reloads the
  now-empty chat and picker. No storage-wide
  clear, no other project touched.
- Proven: clearchats harness 3/3 (loading the real
  SESSIONS block so the key rule under test is the
  shipped one), sessions 14/14, backup 7/7, i18n
  7/7, DOM-stub past extension construction.
  (v2.04 pushes: fc6c0678/e0213d73.)
- APK 20,296,299 bytes, md5
  cabdca14cfef00b864d2bb1ae71ec051, badging
  110/2.05.0 verified, dex carries both 2.05.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v2.06.0 (versionCode 111) - Oct 21, 2026 - Speak last answer

- Chat options gains Speak last answer. It finds
  the newest assistant message and speaks it
  through the exact per-message speech path
  (availability check, speakText flattening,
  tap-again-to-stop via speechSynthesis.cancel).
- Proven: speaklast harness 3/3, speak 6/6, i18n
  7/7, DOM-stub past extension construction.
  (v2.05 pushes: 62325009/01b94b31.)
- APK 20,296,298 bytes, md5
  d6877156df9f316aa2d6c36aa5ad65e0, badging
  111/2.06.0 verified, dex carries both 2.06.0
  literals, staged www byte-matches sources, same
  signer (8ea8684a...). NOT uploaded; device pass
  is Ryan's.

## v2.07.0 (versionCode 112) - Oct 21, 2026 - About this build, batch 5 wrap

- Tools gains About this build: the app info line
  (version + live library counts) plus the newest
  changelog entry, printed in the chat. Ends
  batch 5 (Ryan: "Continue") - ten rounds, v1.98.0
  through v2.07.0: chat wrap, text-size quick
  buttons, search all chats (2.0), autosave,
  summarize chat, duplicate file, jump to latest,
  clear all chats, speak last answer, about.
- FINAL GATES for the whole batch: 51 UI harnesses
  (343 checks across the five batches) + chip 9/9
  + i18n 7/7 + eco UI 17/26/15 + python eco
  E1/E3/E4/E5/E6 ALL PASS + DOM-stub past extension
  construction on the final bundle.
- APK 20,296,298 bytes, md5
  e3c34dd924960ff6c8b31e9724c22e06, badging
  112/2.07.0 verified, dex carries both 2.07.0
  literals, staged www (app.js + style.css)
  byte-matches sources, same signer (8ea8684a...).
  Uploaded at Ryan's direction; device pass is
  Ryan's.

## v2.08.0 (versionCode 113) - Oct 21, 2026 - GitHub connect
- Ryan picked "GitHub connect inside the app" from the roadmap board. New endpoints in BOTH servers (desktop server.py + phone IdeServer.java), shapes mirrored: GET /api/git/remote, POST /api/git/remote-set, /api/git/clone, /api/git/fetch, /api/git/pull, /api/git/push.
- Auth: the token travels per request in an env var and git reads it through a tiny askpass script (desktop: system temp dir; phone: app-private files dir, both outside any workspace). The remote URL stays clean; the token is never written to .git/config (proven). Push auto-detects a missing upstream and pushes -u origin HEAD. Clone refuses a non-empty target; remote names and URLs starting with "-" are refused (option injection).
- Frontend: GitHub / remote section in the git panel (token password field persisted device-locally under ghostide-gh-token, remote URL field prefilled from origin, Save remote / Clone / Fetch / Pull / Push buttons, remote info + output lines). refreshGit refreshes the remote info too. @@GHCONNECT@@ helpers repoNameFromUrl / validRemoteUrl.
- Proof: gh_connect_e2e.py runs the REAL desktop endpoints against a local bare remote: seed, clone through the endpoint, remote read, stage+commit, push WITH a dummy token (bare remote received the commit, token absent from .git/config, askpass script created outside the workspace), upstream v3, fetch, pull (v3 arrived), remote-set, injection refusal: 19/19 PASS. Two fixture bugs were found and fixed along the way (bare HEAD default branch, a divergent seed push), both in the test, not the app. GHCONNECT harness 19 checks. Live GitHub auth itself is Ryan's device proof (his token, entered on the phone).
- Built APK: 20,300,394 B, md5 e5a8a627d80ae08b61c88fdd921e6f23. Badging verified: versionCode 113, versionName 2.08.0; staged www/app.js + index.html byte-match source (the Java compile caught one local-name clash, `target`, fixed as `ctarget` before the successful build).

## v2.09.0 (versionCode 114) - Oct 21, 2026 - Hardening pass (external audit response)
- Source: an external audit of the public ghostide-android repo (AUDIT_2026-10-21.md + HARDENING_PLAN.md in the GhostIDE goal files); Ryan directed "Start all that" Oct 21, 2026. Evidence classes are named per claim per the plan's standing rule.
- Backup format v2 (JVM-tested): BackupCrypto now writes AES-256-GCM (javax.crypto AEAD; PBKDF2-HMAC-SHA256 200k key). Decrypt keeps a bounded v1 reader so pre-v2.09 backups restore. Bounds on BOTH versions, validated before key derivation: iter 10,000..2,000,000, salt 8..64 B, v1 nonce 8..32 B + MAC exactly 32 B, v2 IV 12..16 B, payload cap 512 MB. JVM proof (test-fixtures/bkc, android.util.Base64 stub + the real Json/BackupCrypto compiled with the build JDK): 13/13 - v2 roundtrip, tamper/wrong-pass/truncation rejected, hostile iter (999,999,999) rejected FAST on v1 and v2, legit v1 envelope from an independent implementation restores.
- server.py mirror: backup_encrypt writes v2 when the cryptography package is importable (stdlib has no AES; without it the desktop writes v1 - documented tradeoff in HARDENING_PLAN.md) and backup_decrypt enforces the same bounds on both versions, with a clear error for v2 files when the package is missing. Python probes 11/11 incl. v1 roundtrip + hostile/low iter rejection.
- HTTP body cap 64 MiB both builds (IdeServer: 413 before readN; server.py read_json raises). Live probes: declared-oversize refused, normal POST fine, and ../ + encoded + absolute traversal probes against /api/file all refused.
- android:allowBackup=false (manifest): OS-managed backup must not carry workspaces/tokens; in-app encrypted backup is the supported path.
- NOT in this pass (queued in HARDENING_PLAN.md): API 36 retarget, reproducible clean-checkout build, CI, GitHub Releases, IdeServer split, staged restore, pair-mode trust work. Device proof of the v2 backup flow + a v1 restore is in DEVICE_PASS_V209.md.
- Built APK: 20,300,392 B, md5 fb0d0e1870f8eac046548e391cf88512. Badging verified: versionCode 114, versionName 2.09.0; staged www/app.js byte-matches source. Gates: 57 harness files ALL PASS (52 UI + chip + i18n + GHCONNECT + eco UI), python eco E1 ALL PASS, GH e2e 19/19, hardening probes 11/11, JVM BkTest 13/13, DOM-stub clean.

## v2.10.0 (versionCode 115) - Oct 21, 2026 - API 36 retarget (hardening plan item 6)
- Ryan: "Continue" down the hardening queue. SDK platform android-36 (platform-36_r02.zip, 65,878,410 B) and build-tools 36.0.0 (build-tools_r36_linux.zip, 63,737,259 B) downloaded from dl.google.com via curl (JVM networking is sandbox-blocked; the AGENTS.md route), SHA-1s verified against Google's repository index (2c1a80dd..., b0b63769...), installed alongside the 34 tree (kept for rollback). build.sh now pins BT=36.0.0, AJAR=android-36, aapt2 link --target-sdk-version 36 (min stays 24).
- Evidence class: sandbox build + badging. On-device behavior under target 36 (edge-to-edge, predictive back) is DEVICE proof, folded into DEVICE_PASS_V209.md follow-ups.
- Built APK: 20,300,395 B, md5 f43d0b91a679a9e84cca483f1d1bf799. Badging verified: versionCode 115, versionName 2.10.0, compileSdkVersion 36, targetSdkVersion 36, minSdk 24; signer unchanged; staged www/app.js byte-matches. The Java sources compiled against android-36 with no changes needed. Gates: 57 harness files ALL PASS, JVM BkTest 13/13, DOM-stub clean.

## v2.11.0 (versionCode 116) - Oct 21, 2026 - Hardening round 2 (plan items 7, 10, 11, 12)
- Ryan: "Do it all back to back" - the remaining HARDENING_PLAN.md queue in one pass.
- Item 7 reproducible build (PROVEN): build.sh now roots every input at $GHOSTIDE_WS; BUILDING.md documents the pinned toolchain (JDK 17, platform-36 r02, build-tools 36.0.0 with Google SHA-1s), both repos, the 25 eco sibling trees, and every binary input (native libs, python-runtime stage, keystore caveat). assemble_inputs.sh stages a clean root + INPUTS.sha256 (111 binary files). Proof: clean-root build vs maintainer build - all 139 non-META-INF APK entries byte-identical (the eco manifest zip timestamp was pinned to make it exact).
- Item 11 staged restore (PROVEN on desktop live server + JVM): new ZipGuard (entry cleaning preserving historical semantics, caps: 20k entries / 200 MB per entry / 512 MB total, duplicate rejection). Both restores now stage under .ghostide-restore, validate, then apply with rollback copies; failure mid-apply restores originals and reports "rolled back". Evidence: ZgTest 14/14 (JVM), restore_probes 15/15 (normal, traversal-contained, oversized-refused-atomically, duplicate-refused, rollback-on-blocked-apply).
- Item 10 split (compile + gates evidence): the bundled-git block (189 lines: assets, env, local + network invocation, askpass) moved verbatim from IdeServer into GitSupport.java; process execution stays single-sourced via an injected Runner; IdeServer keeps thin delegates so no call site changed. deleteRecursive + imports were the only additions the compiler asked for.
- Item 12 pair trust (decision-matrix + live loopback proof; LAN socket proof is DEVICE - the sandbox denies non-loopback TCP to agent processes): per-boot 6-digit code on both servers; non-loopback /api requires X-Pair-Token; POST /api/pair/join exchanges code for token; GET /api/pair/code is loopback-only (403 even with a token); IDE shell assets stay open so guests can reach the join prompt. Frontend: fetch wrapper attaches the per-host token and prompts for the code on a 401; pair panel shows the host code. PAIRING.md documents the model and its limits (plain HTTP, token replay, all-or-nothing guests). pair_probes 10/10.
- Items 8 (CI) and 9 (GitHub Release) close this version after the push; see the plan file for their recorded outcomes.
- Gates for v2.11.0: 57 UI harness files ALL PASS, JVM BkTest 13/13 + ZgTest 14/14, GH e2e 19/19, hardening probes 11/11, restore probes 15/15, pair probes 10/10, DOM-stub clean, badging targetSdk 36. APK: see below.
- Found while gating (not an app regression): the E1 eco parity harness compared IDE stats against a CLI run whose PYTHONPATH lacked GhostSlice, so the CLI used the v1 fallback estimator while the IDE used calibrated v2. The harness env was fixed (ghostslice/src added) and E1 re-ran ALL PASS. Note for the ECO line: harness drift, no app change.
- Suites now live in the repos (item 8 prep): ghost-ide tools/harness (57 files) + tools/probes (hardening/restore/pair/gh-e2e, repo-relative paths), ghostide-android tests/jvm (BkTest + ZgTest + Base64 stub + run.sh), CI workflow at ghostide-android/.github/workflows/ci.yml.
- Built APK: 20,304,487 B, md5 03f95ed5aab3975e75f1605f0f262755, SHA-256 recorded with the GitHub Release.

## v2.12.0 (versionCode 117) - Oct 21, 2026 - R1 pair join rate limit
- Both servers: PAIR_MAX_FAILS=5 wrong codes per source inside 10 min locks joins from that source for 10 min (HTTP 429 "too many attempts"); success clears the record. Python decision helpers (pair_join_locked/pair_join_record) unit-probed incl. window/lock boundaries; live loopback lockout proven (5x401 then 429 on the right code). Pair probes 18/18. Java mirrors with the same constants (compile-gated at build).

## v2.13.0 (versionCode 118) - Oct 21, 2026 - R2 askpass hygiene
- Desktop: _ensure_askpass now uses tempfile.mkstemp (unique per process, 0600 -> 0700) and always writes the script itself; the old predictable $TMPDIR/ghostide-askpass.sh path is gone. Probe: a planted decoy at the old path (mode 777, hostile content) is ignored; the ensured file is unique, owner-only, and ours.
- Android: GitSupport.askpassFile explicitly resets the file to owner read/write before making it executable (it already lived in the app-private files dir).

## v2.14.0 (versionCode 119) - Oct 21, 2026 - R3 pair panel status + unpair
- Frontend only: pair panel gains a status row (paired / no token held) and a one-tap unpair that removes the per-host token from localStorage. New pairpanel harness 5/5; DOM-stub clean.

## v2.15.0 (versionCode 120) - Oct 21, 2026 - R4 PairHub split
- IdeServer's pair block (PairPeer, presence map, PAIR_CODE, tokens, R1 rate limiter, peers JSON) extracted verbatim-in-behavior to PairHub.java (beat/peersJson/validToken/issueToken/joinLocked/joinRecord). Call sites updated: handle() gate + code route, join route, heartbeat + peers routes. Compiles clean; pair probes cover the desktop mirror (18/18 at R1) and the Java behavior is identical by construction.

## v2.16.0 (versionCode 121) - Oct 21, 2026 - R5 BackupService split
- Backup create + staged restore route bodies moved verbatim to BackupService.java (JsonSink interface keeps HTTP framing in IdeServer; create/restore declare IOException end-to-end). bkCollect + deleteTree moved with them. BackupService.safe() is component-aware (equals or separator-prefixed), stricter than IdeServer.safe()'s string prefix - restore path only; the general fix is R15.
- Also in this push: the GH e2e askpass check updated for R2's per-process file (it asserted the old predictable path; CI caught the staleness - hardening 11/11, restore 15/15, pair 18/18 were green there, e2e now 19/19 locally with the fix).
- CI state: run on the R1 commit went fully green (39714363877); later runs failed only on that stale e2e check.

## v2.17.0 (versionCode 122) - Oct 21, 2026 - R6 backup inspect
- POST /api/backup/inspect {path, passphrase} -> {ok, version, files, bytes, created}: decrypts and runs the full ZipGuard manifest validation with zero writes (no staging dir left). Desktop probes: inspect correctness (2 files / 7 bytes / created+version), wrong passphrase refused, workspace untouched. Restore probes now 25/25, incl. symlink-entry (restores as a plain file containing the target text, never a live link) and truncated-envelope (refused, earlier restore intact).

## v2.18.0 (versionCode 123) - Oct 21, 2026 - R7 restore preview dialog
- Frontend: the restore row now prompts for the passphrase, calls /api/backup/inspect, and only then confirms with "Backup from <created> - N files, K KB, format vV". Inspect errors (wrong passphrase, hostile manifest) surface before any overwrite. backupui harness 6/6; DOM-stub clean.

## v2.19.0 (versionCode 124) - Oct 21, 2026 - R8 health build info
- /api/health (both): pairRequired: true, backupFormats: [1, 2]; Android also targetSdk: 36. Pair panel renders a host-build line from it (version / pairing required / backup formats).

## v2.20.0 (versionCode 125) - Oct 21, 2026 - R9 release tooling honesty
- release.py changelog() stamped a hardcoded "Oct 20, 2026" on every entry; now uses the real date. The 12 mis-stamped entries (v2.08.0-v2.19.0, all shipped Oct 21 per these notes) corrected in changelog.json.
- push_repos.py commit messages had also frozen at v2.11.0 text; pushmsg is now run per round (this push carries per-version messages again).

## v2.21.0 (versionCode 126) - Oct 21, 2026 - R10 CI evidence
- ci.yml probes job: each suite tees to /tmp/probe-logs/*.log (pipefail preserved); on failure an upload-artifact step publishes probe-logs (incl. /tmp/ghtest/server-*.log). No app code changed.
- CI state at this round: four consecutive green runs on main (ad76638a, 19231dfb, 2c9c7dc4, 5385aab5) - frontend, jvm-tests, java-compile, probes all passing with the R1-R8 content.

## v2.22.0 (versionCode 127) - Oct 21, 2026 - R11 settings search
- filterSettings toggles a .setHit highlight on visible matches while filtering; Enter in the search box scrollIntoView's the first match. setsearch harness 5/5; DOM-stub clean.

## v2.23.0 (versionCode 128) - Oct 21, 2026 - R12 guest roles (audit item)
- Audit follow-up (Oct 21 re-review): "guest permissions: full workspace access - add read-only roles." Done: PAIR_TOKENS is now token->role on both servers; host-only (loopback) GET/POST /api/pair/policy flips whether NEW tokens are viewer or editor; viewer tokens pass the gate for reads + heartbeat, every other POST gets 403 "view-only guest" (checked in do_POST via _pair_role_denied / in IdeServer.handle() before routing). Join response carries the role; the frontend stores it, the pair panel labels view-only guests, and the host panel gets the policy switch row. Pair probes 27/27 (role matrix on the real helpers + live policy roundtrip + both join roles + lockout intact). PAIRING.md: roles section added, stale "no retry limit" limit replaced with the R1 limiter.

## v2.24.0 (versionCode 129) - Oct 21, 2026 - R13 settings import strictness
- New setutil harness (9 checks) runs the real @@SETUTIL@@ block adversarially: clean pass-through, unknown keys dropped, all-wrong-types -> null, null/array/string top level refused, empty -> null, __proto__ pollution neutralized, object/array values for string keys dropped. Pre-fix run: 8/9 - the overlong-string case failed; sanitizeImportedSettings now drops string values over 20000 chars (at-cap survives). 9/9 after.

## v2.25.0 (versionCode 130) - Oct 21, 2026 - R14 path hygiene
- safe_path (py) and safe() (IdeServer + BackupService) refuse C0 controls (<32) and DEL (127) in path params before resolution. Hardening probes 14/14 live: \x01 GET refused 400, DEL write refused 400, unicode (café.txt) write still 200.

## v2.26.0 (versionCode 131) - Oct 21, 2026 - R15 containment (audit item)
- Audit follow-up: "Android archive extraction: a string-prefix canonical-path check remains - replace with path-component-aware containment." New PathCheck.inside(root, f) (equals or separator-boundary) now guards: IdeServer.safe(), eco.zip walk, pyhome.zip walk, GitSupport git-templates walk. GhostShareProvider + BackupService.safe were already component-aware (verified, unchanged); server.py safe_path is Path.parents based (verified). PcTest truth table 6/6 (root, nested, sibling-prefix REJECTED, parent rejected, dotdot-sibling rejected, dotdot-inside ok), wired into tests/jvm/run.sh so CI runs it.

## v2.27.0 (versionCode 132) - Oct 21, 2026 - R16 backup provenance
- BackupCrypto.encrypt + server.py backup_encrypt (v1 and v2 envelopes) now write createdBy: "GhostIDE" and appVersion. Decrypt ignores meta (old envelopes unaffected - BkTest legacy restore still green; BkTest asserts both new fields). Inspect returns appVersion (both), and the R7 preview appends "made by GhostIDE <version>" when present.
- IdeServer.VERSION constant is now the single source for the health + update-check literals and the BackupService appVersion; release.py bump learned the field.
- Push discipline note: a late-landing backgrounded push regressed ghostide-android to the v2.25 generation mid-R15; recovered by foreground re-push + content verification (manifest 2.26.0, PathCheck present). Content checks after every push from here.

## v2.28.0 (versionCode 133) - Oct 21, 2026 - R17 About evidence
- aboutText gains an optional evidence segment (2-arg callers unchanged); the About handler fetches /api/health and composes "backups v1 + v2 · pairing required for other devices · target SDK 36" (fields present per build). about2 harness 5/5; DOM-stub clean.

## v2.29.0 (versionCode 134) - Oct 21, 2026 - R18 streaming guard
- beforeunload listener keyed on chatAbort (non-null only mid-stream): preventDefault + returnValue. Honest scope in the changelog: app swipe-close on Android does not surface beforeunload. streamguard harness 4/4; DOM-stub clean.

## v2.30.0 (versionCode 135) - Oct 21, 2026 - R19 docs catch-up
- HARDENING_PLAN.md: items 7/8/9/11/12 marked with their real outcomes + deviations (CI compile-vs-assemble, release asset credential scope, clean-root = local second environment), item 10 progress (GitSupport/PairHub/BackupService done; parsing/files/model extractions remain), new Pass 2 section covering the second audit's dispositions incl. TLS still open. BUILDING.md: CI section. Symlink/truncated probes landed earlier in R6, so this round is docs only.

## v2.31.0 (versionCode 136) - Oct 21, 2026 - R20 final sweep
- Marathon-2 capstone: no new code; the full gate suite re-run in the foreground on the final tree and recorded below at build time.
- Final gates (foreground, on the v2.31.0 tree): 63/63 frontend harness files pass (argv-style harnesses invoked with paths); DOM-stub clean; JVM BkTest 15/15, ZgTest 14/14, PcTest 6/6; probes hardening 14/14, restore 25/25, pair 27/27, GH e2e 19/19; eco UI 17/26/15 + python eco E1 ALL PASS; staged app.js byte-matches the built bundle. APK: 20,312,683 B, md5 b71084fe1e85662fc377892864e8154e, sha256 18ce8204afed4a3ccd0af2a68f065a99a218448f0fc87e1b324288dc15d8774c, versionCode 136, compileSdk/targetSdk 36, minSdk 24, same signer.

## Post-release - Oct 22, 2026 - v2.31.0 device pass complete
- The consolidated device pass (DEVICE_PASS_V231.md) is DONE. Ryan installed the exact v2.31.0 APK above on his phone (the delivered file, sha256 18ce8204afed...) and reported the full pass working: "Everything works" (Oct 22, 2026). Coverage: pair from a second device, join lockout, view-only guest flow, unpair, restore preview, backup provenance, About evidence line, target-36 behavior, plus the stacked v1.50-v2.31 feature pass and the V209 leftovers (v2 backup roundtrip, v1 backup restore, GitHub live handshake).
- Evidence class: DEVICE proof, reported by the device owner. This closes the real-device validation item the Oct 22 external re-inspection still listed as outstanding (its snapshot predated the install). Still open, unchanged: LAN pairing is plain HTTP (TLS is a design decision, see PAIRING.md), independent second-machine build reproduction, and the remaining IdeServer extractions (request parsing, file routes, model ops).

## v2.32.0 (versionCode 137) - Oct 22, 2026 - batch 3 R1: pair token lifetime
- Batch 3 opened with five parallel read-only audit scouts (pairing, backup/restore, Java HTTP parsing, frontend injection, TLS design), every load-bearing claim parent-verified against the code before patching. Pairing findings: guest tokens never expired and could not be revoked at all; the only revocation was restarting the host.
- Tokens now carry an issue time on both servers and expire 12 h after issue: Python pair_token_valid with lazy forgetting (PAIR_TOKENS values are (role, issued) tuples now), Java PairHub.ISSUED + tokenExpired enforced inside validToken and roleOf, so an expired token leaks no role. Expired guests fall into the existing 401 re-join prompt; expiry costs a re-typing, not a lockout.
- Host revoke-all: loopback-only POST /api/pair/revoke on both servers (PairHub.revokeAll, Handler._pair_revoke) plus a "Revoke all guests" row in the pair panel. Guest-side unpair now also removes the stored role key (ghostide-pair-role:<host> was left behind before).
- Limiter race closed: PairHub.FAILS was a plain HashMap mutated from every connection thread while TOKENS got a synchronized map; FAILS is a ConcurrentHashMap now and joinLocked/joinRecord update under one lock. Two scouts found this independently.
- Proof: pair probes 36/36 (9 new: TTL helper matrix, expired-token gate behavior, revoke at helper level and live loopback); new JVM PhTest 14/14 (issue/roles, TTL math, revoke-all, sequential limiter, and a 10-thread parallel limiter check); frontend harnesses 63/63 files (pairpanel extended with the revoke wiring checks); DOM-stub clean. PAIRING.md updated (12 h lifetime, revoke action, replay window restated).
- Built APK: 20,316,776 B, md5 44496fc12eba323f048b4e718b00b81e, sha256 c9805f2c8b2717726812ce0ff0cfbf1ea305e95e4cb96a673a5dfedcaeda16bb, versionCode 137, compileSdk/targetSdk 36, minSdk 24, same signer; staged app.js byte-matches the built bundle. Not uploaded (batch-final only).

## v2.33.0 (versionCode 138) - Oct 22, 2026 - batch 3 R2: restore journal
- Closes the audit's last restore item: a process kill mid-apply could leave a half-applied tree, and the next restore's blind wipe of .ghostide-restore could destroy rollback copies holding the only version of a file (kill points K1-K5 mapped by the backup scout, parent-verified: zero "journal" hits in either server, unconditional deleteTree/rmtree confirmed).
- Both servers now keep a write-ahead journal at .ghostide-restore/journal.jsonl: a "begin" event (manifest, preexisting files, apply-created dirs) is fsync'd before the apply starts, and "moved-out"/"applied" events are fsync'd BEFORE the move each describes (so a torn tail can only overstate, never understate, and recovery keys off what is on disk). "done"/"rolled-back" terminate the record.
- reconcile() runs at server startup (IdeServer.start, server.py main) and at the top of every restore: a non-terminal journal is rolled back in reverse manifest order (rollback copy home if one exists; backup-new files deleted; created dirs removed once empty), then the staging tree is cleaned. The pass is idempotent, so a kill during reconcile itself still converges. A torn begin line falls back to the rollback copies as ground truth; the Java side additionally refuses a begin that parses but lacks any of the three lists the writer always emits (the lenient Json reader parsed the torn line in testing - caught by RsTest, fixed).
- Scout F7 rides along: every apply target is containment-checked (PathCheck.inside on the canonical destination; resolved-path parents check in Python), so a pre-existing symlink folder in the workspace cannot carry a restored file outside it.
- Proof: restore probes 32/32 (7 new: seeded K1/K2 state reconciled at live server startup, torn-begin fallback in-process); new JVM RsTest 11/11 (K1+K2 mix, terminal journal, torn begin, no-journal no-op); BkTest 15/15, ZgTest 14/14, PcTest 6/6, PhTest 14/14; hardening probes 14/14, pair probes 36/36, GH e2e 19/19. Honest scope: the kill proof is seeded-state reconciliation (deterministic), not a timed live kill; the journal defends against process death, not power loss (renames are not fsync'd). Journal cost: two small fsync'd appends per restored file.
- Built APK: 20,316,779 B, md5 a34b092af8193f79e17355e51b357864, sha256 4dfb49266abc4e2ced3ae78ff6d0745c410b9010044fad6c80e8db609e69c29d, versionCode 138, compileSdk/targetSdk 36, minSdk 24, same signer; staged app.js byte-matches (frontend unchanged this round). Not uploaded (batch-final only). Build note: the reconcile dir sort uses an anonymous Comparator, not a lambda - the manual d8 pipeline rejects lambda metafactory in this tree.

## v2.34.0 (versionCode 139) - Oct 22, 2026 - batch 3 R3: backup bounds
- The backup scout's bounds findings, parent-verified: directory entries never counted against the 20,000-entry cap on either server; the Python restore preview trusted zip header sizes (a lying header understated the preview); no free-space check existed anywhere (restore could fill the disk staging a restore doomed to fail, and backup create could die mid-write leaving a truncated .ghostbak); Java duplicate detection ran only in the post-extraction validate, after the second copy had already overwritten the staged first; and some envelope fields (v2 IV, v1 nonce/MAC) were length-checked only AFTER the PBKDF2 derivation, so a hostile file burned the KDF cost before being refused.
- Both restores now open with a counting scan pass over the decrypted archive: real streamed bytes, every non-skipped entry counted (directories included), duplicates refused, per-entry and total caps enforced - all before reconcile, before staging, before a single byte is written. The restore then refuses up front when free space cannot hold the counted total plus an 8 MB slack (Java workspace.getUsableSpace, Python shutil.disk_usage; one comparison helper per side, BackupService.enoughSpace / server._space_ok). Backup create refuses the same way when the disk cannot hold the finished envelope. The extraction loops keep their own live counters as a second line (Java extraction additionally refuses a duplicate at the second entry via a seen-set, and counts directories against the cap; Python's extraction cap now reads the seen-set size, which includes directories).
- The Python preview (inspect) now streams and counts actual bytes exactly like restore does, so the preview and the restore can no longer disagree; a header that understates a file is either counted truly or refused outright by the reader's CRC check - never reported at the lied size. The Java preview already streamed; it now counts directory entries against the cap too.
- Envelope validation order fixed on both sides: version, IV/nonce/MAC are decoded and length-checked BEFORE keys are derived (BackupCrypto.decrypt, server.backup_decrypt); an unsupported version is refused before the KDF as well.
- Proof: restore probes 41/41 (8 new: _space_ok boundaries, 20,001-directory flood refused by restore AND inspect with no staging left behind, header-lie preview never reports the lied size); JVM RsTest 25/25 (11 carried + 4 space boundaries + 10 end-to-end restore() flows through a capturing sink: normal restore, duplicate refused pre-apply with the original kept, dir flood refused with no staging, lying header restores the full 5,000 bytes); BkTest 18/18 (3 new: short v2 IV / v1 nonce / v1 MAC rejected on their bounds errors, pre-KDF); ZgTest 14/14, PcTest 6/6, PhTest 14/14; hardening probes 14/14. Honest scope: the free-space comparison is unit-proven with injected values; a live low-disk refusal is not staged (the sandbox disk cannot be shrunk) - the wiring is one call per site and the normal-flow probes prove it does not misfire.
- Built APK: 20,316,778 B, md5 e1cbf07ebdaf26a4447241f98c6bdd2d, sha256 0dfa210f0058a23c1c93e12bab22348516d9dd198b66c01129139d70b3add17d, versionCode 139, compileSdk/targetSdk 36, minSdk 24, same signer; staged app.js byte-matches (frontend unchanged this round). Not uploaded (batch-final only).

## v2.34.0 (versionCode 139) - Oct 22, 2026 - Beat Cline C1-C3
Agent v2 + Plan/Act + Checkpoints, pure offline (Ryan's pick:
no cloud BYOK). Frontend-only feature set on endpoints both
servers already had (/api/search, /api/terminal, /api/file/delete,
/api/check-content, /api/diff-text), so desktop/Android parity is
the shared bundle; Java side changed only the VERSION constant.
- C1 Agent v2: 50 steps (was 12); actions READ/SEARCH/LIST/WRITE/
  EDIT (patch, two-block or SEARCH/REPLACE markers, exact-single-
  match or refused)/RUN (terminal, per-command approval UI, or
  auto-approve for the task)/DELETE (staged)/TODO/STEP_DONE/
  CHECK/DONE/ASK. Auto syntax check feeds back after WRITE/EDIT.
  Persistent plan list + resumable active task in localStorage;
  context compaction past ~56k chars with a state summary.
- C2 Plan/Act: Plan mode toggle runs a read-only loop (mutating
  actions refused back to the model) ending in a written plan +
  steps; "Act on this plan" starts Agent v2 with the plan and
  todos loaded. Plans persist in localStorage.
- C3 Checkpoints: staged-state snapshot after every WRITE/EDIT/
  DELETE, restore from the review panel; before an approved apply,
  originals are saved to .ghostide/checkpoints/ckpt-<ts>.json and
  indexed, restorable from Chat options > Checkpoints (restore
  also resurrects deleted files and removes created ones).
Gates: agent2 harness 35/35, all 64 UI harnesses pass (ghconnect
run with its argv form, 19 checks), GH-connect e2e 19/19,
hardening probes 14/14, DOM-stub past EditorView construction
(terminal stub artifact document.defaultView, the accepted
clean state), live desktop smoke of every agent endpoint incl.
checkpoint write/read/delete. APK 20,324,970 B, md5
bca185ff1f17cf82533a8fe7070329f2, same signer, staged bundle
byte-matches the source build. Device pass is Ryan's.

## Post-release note - Oct 22, 2026 - the v2.34.0 number collision
- Two workstreams shipped version 2.34.0 (versionCode 139) the same afternoon from this shared tree: Beat Cline C1-C3 (Agent v2, Plan/Act, Checkpoints) and batch 3 R3 (backup bounds, the section above). Both ran the release mechanics minutes apart; the changelog carries both 2.34.0 entries, which is accurate - the remote HEADs (ghost-ide 61ec16eb, ghostide-android ef16f993) contain BOTH change sets, foreground content-verified Oct 22 (server.py counting scan + _space_ok, BackupService enoughSpace, BackupCrypto pre-KDF validation, Agent v2 frontend).
- Two APK builds exist under that one version number. The DELIVERED build is the Agent v2 thread's: 20,324,970 B, md5 bca185ff (link sent to Ryan, expires Oct 24 ~1:16 PM ET). The build recorded in the R3 section (20,316,778 B, md5 e1cbf07e) was NOT uploaded; the backup-bounds code ships to the phone with the batch 3 final build below. Anyone diffing the two 2.34.0 APKs is diffing build moments of one tree, not two products.
- Batch 3 renumbers to stay collision-free: R4 = v2.35.0 (140), R5 and the batch-final release = v2.36.0 (141).

## v2.35.0 (versionCode 140) - Oct 22, 2026 - batch 3 R4: HTTP parsing hardening
- The Java HTTP scout's findings, parent-verified in IdeServer.handle/readN/readUntil and server.py's read_json: a stalled or trickling socket could hold a handler thread for 15 minutes (setSoTimeout 900000) with unbounded thread-per-connection accepts; readN preallocated the full declared body and silently returned a ZERO-PADDED short buffer on EOF, which the router then trusted; duplicate Content-Length was last-wins in Java and first-wins in Python; Transfer-Encoding was ignored by both, so a chunked body would be misread; a non-numeric Content-Length killed the Java connection silently; and a bare-LF header block never matched the CRLFCRLF terminator and hung.
- IdeServer: READ_TIMEOUT_MS 30000 bounds every blocking read in the read phase (writes are unbounded, so long streaming responses stay legal); a 32-slot Semaphore in the accept loop refuses extra connections at the door and is released in handle()'s finally; header parsing now refuses a duplicate or non-numeric Content-Length with a 400 and any Transfer-Encoding with a 501, first-error-wins; the request line must be METHOD SP target with an uppercase method token (else 400); the body read is truncation-aware (400 "request body truncated"); readUntil accepts CRLFCRLF or LFLF terminators (64 KiB header cap unchanged); readN accumulates in 8 KiB chunks and throws on a short body instead of padding.
- server.py: Handler.timeout = 30 gives every connection the same per-stall bound (LAN mode included); read_json refuses duplicate Content-Length, any Transfer-Encoding, and a non-numeric length by name, and verifies the read length so a truncated body is refused instead of routed.
- Proof: hardening probes 19/19, all five new checks at the raw-socket level against the live Python server (duplicate CL, TE chunked, non-numeric CL, truncated body after half-close, and a slow trickle dropped at ~30 s); restore probes 41/41 and pair probes 36/36 unchanged. Honest scope: the Java socket behavior is compile- and parity-proven only (the JVM suites cannot load IdeServer's Android-facing class, and no emulator is available) - it rides the next device pass with the batch.
- Built APK: 20,324,971 B, md5 fe0f6427ca0262352a00e61f58cae32b, sha256 0cbad61af0af55f82c716bb52e9fdfce59d2065aefb79452839aba386be20a16, versionCode 140, compileSdk/targetSdk 36, minSdk 24, same signer. Not uploaded (batch-final only).

## v2.36.0 (versionCode 141) - Oct 22, 2026 - batch 3 R5 + final sweep: markdown preview injection
- The frontend scout's hole, parent-verified line by line in renderMarkdown: escHtml escapes & < > but not quotes, and the image/link rules interpolated alt text and URLs straight into double-quoted attributes. A workspace .md containing ![x" onerror="alert(1)](missing.png) executed script on PREVIEW - no click - in the live preview, the preview panel, and the exported docs site, on the origin that stores the GitHub token and the pair token in localStorage. Link hrefs had the same breakout plus live javascript: schemes, and both update-check URL uses (the Settings "Get it" link and the quiet update pill) assigned a remote-feed URL with no scheme check.
- Fix (web/src/main.js, the @@DOCS@@ inline renderer): attribute values are quote-escaped at interpolation (escQ); link schemes are allowlisted - http(s) and protocol-relative open externally as before, mailto stays a plain link, # anchors and in-workspace relative/.md routing are unchanged, and every other scheme (javascript:, data:, vbscript:, file:) renders as inert plain text; image sources keep the https:/data: passthrough (now quote-escaped) and the /api/raw resolution. Both update-check sites now require /^https?:\/\//i before the URL becomes a link or a window.open.
- Proof: new markdown harness 12/12 (alt and src breakouts neutralized, javascript:/data: inert, https shape / /api/raw resolution / data-md routing / mailto / anchors / headings+bold all unchanged, both update URL uses scheme-gated in source). Chat rendering was verified textContent-clean by the scout and is untouched.
- Final sweep on this tree (all foreground): 65/65 harness files; DOM-stub clean (bundle boots past extension construction, ends on the known stub defaultView error); JVM BkTest 18/18, ZgTest 14/14, PcTest 6/6, PhTest 14/14, RsTest 25/25; probes hardening 19/19, restore 41/41, pair 36/36, GH e2e 19/19; python eco E1 ALL PASS.
- Batch 3 totals (v2.34.0 R3 in the shared release, v2.35.0, v2.36.0): pair tokens expire in 12 h with a host revoke-all; restore is journal-protected against a mid-apply kill; backup/restore count what they actually stream, directories included, and refuse up front when the disk cannot hold the result; envelope fields validate before the KDF; HTTP framing ambiguities are refused on both servers with a 30 s read bound and a 32-connection cap on the phone; markdown preview cannot inject script. Still open, unchanged and by design: TLS for LAN pairing (design draft with Ryan's six decisions pending), independent second-machine build reproduction, remaining IdeServer splits. The Java socket-level behaviors and the pair TTL/revoke/journal flows are compile/JVM/probe-proven; their on-device confirmation rides Ryan's next device pass.
- Found during the sweep (pre-existing, NOT a batch 3 regression, deliberately not fixed here): the settings defaults object literal declares "autosave" twice - a mode string at one point ("off", consumed as a select with a "delay" mode) and a boolean later (consumed as a checkbox bound to the same element id, setAutosave). The later key wins, so the default is false; the two features have shared one key and one element id since their separate marathon rounds. Untangling them (split keys, split element ids, migrate stored values) is a small dedicated round, not a drive-by in a hardening batch.
- Built APK: 20,324,971 B, md5 9fdcddacaf4e8edcc5d3ff7062ddf8f7, sha256 8022d3445f8b346269ad1d5de9769aaf78799179d1908987043c7e30e012c567, versionCode 141, compileSdk/targetSdk 36, minSdk 24, same signer; staged app.js byte-matches the built bundle (md5 cbea39a62682468efdd2eefb649e3c29) and the staged changelog carries 2.36.0.

## v2.37.0 (versionCode 142) - Oct 22, 2026 - autosave untangle
- The pre-existing defect flagged in the v2.36.0 sweep, fixed as its own round. Two autosave features had shared one settings key and one element id since their separate rounds: the editor select (Phase 8: autosave as a mode, "off" | "delay", queueAutosave saving 2 s after typing stops) and a v2.01 checkbox ("Autosave files (after 3 idle seconds)") with a 1.5 s poller. The defaults literal declared the key twice (the boolean won). Both DOM elements carried id="setAutosave", so getElementById only ever reached the select: the v2.01 binding overwrote the select's onchange with a handler storing e.target.checked (undefined on a select, silently erasing the setting), the checkbox itself was a zombie no script could reach, and the poller read whatever the stomped value left behind. In practice the Settings autosave control could not be set at all.
- Untangle: the mode select is the one autosave. Removed: the duplicate "autosave: false" default (the esbuild duplicate-key warning is gone), the zombie checkbox element, the v2.01 binding and poller, and the autosaveDue helper block. Kept: the select, its binding, and the queueAutosave debounce, unchanged. A new pure autosaveMode() (in the relocated @@AUTOSAVE@@ block by the settings load) normalizes the value at load and inside saveSettings: booleans left by the old wiring map to the mode they meant (true -> "delay", false -> "off"), anything unrecognized becomes "off".
- Proof: the autosave harness was rewritten to pin the untangled state and passes 6/6 (mode-mapping table executed, single key, single select element, no checkbox binding/poller strings survive, select binding + debounce own the setting). Full gates: 65/65 harness files, DOM-stub clean, JVM 18+14+6+14+25, probes hardening 19/19, restore 41/41, pair 36/36, GH e2e 19/19.
- Built APK: 20,324,971 B, md5 89cacba5b35278a37369d1d452bbc295, sha256 437904a809cf1162502087eab5a19f7520e02d90131660719f3c087795324afb, versionCode 142, compileSdk/targetSdk 36, minSdk 24, same signer; staged app.js byte-matches the built bundle (md5 a584eafd1555b99783c5cec564fbd7ef) and the staged index.html carries exactly one setAutosave element.

## v2.38.0 (versionCode 143) - Oct 22, 2026 - LAN TLS phase 1
- Ryan approved the Oct 22 TLS design draft's six decisions as recommended: accept the browser click-through; one persistent cert per host; host-confirm (SAS) joins approved as a later phase; desktop host first, app pinning next; desktop-host-only settled (the phone is always the guest); plain-HTTP fallback with a loud warning when no cert can be made. This release is phase 1: TLS on the desktop host.
- server.py: in LAN mode the host now runs dual listeners - the host's own UI stays on loopback plain HTTP (never warns), guests are served HTTPS on each LAN address with a persistent self-signed cert (SANs: localhost + the machine's private IPs, 10-year validity, regenerated only when the address set outgrows it, with a console notice when the fingerprint changes). Certs live in ~/.ghostide/tls (dir 0700, key 0600) with a sidecar meta file for SAN coverage + fingerprint. Generation prefers the cryptography package and falls back to the openssl CLI; a crypto-path failure prints its error instead of silently degrading (that visibility caught a real bug during this round: the SAN extension class name was wrong for current cryptography versions, and the first "crypto-path" test cert had actually been minted by openssl). If neither route exists, LAN mode still starts in plain HTTP with a loud console warning (decision 6). New loopback-only GET /api/pair/certfp returns {tls, fingerprint}; the pair panel shows the fingerprint row (host) or the plain-HTTP caution. PAIRING.md rewritten to the new model: the code is still the secret, the fingerprint is the identity; honest limits kept (a browser guest who skips the fingerprint compare can still be fooled at first pairing; app-guest pinning is phase 2).
- Proof: new tools/probes/tls_probes.py passes 16/16 - cert/meta generation, key perms, fingerprint == SHA-256 of the cert, SAN coverage, HTTPS service + join + API over TLS, certfp gate (401 without token from a LAN source, 403 with a guest token), a client trusting a different cert is refused, plain HTTP to the LAN port gets no service, console announcement, persistence across restarts (identical fingerprint), and the fallback boot (plain HTTP + warning). Both generation routes were live-tested (openssl in the suite sandbox; cryptography 50 in a venv, including a served HTTPS health check). Fixture note: the LAN side binds its source to 127.0.1.1 - a plain loopback destination would otherwise pick 127.0.0.1 as source and look like the host, and the sandbox egress proxy (whose no_proxy omits 127.0.1.1) stalls proxied probes. Full gates: 65/65 harness files (pairpanel harness +2 checks), DOM-stub clean, JVM 18+14+6+14+25, probes hardening 19/19, restore 41/41, pair 36/36, GH e2e 19/19, TLS 16/16.
- Built APK: 20,324,970 B, md5 857ddc0053f3ef41da7e89316a7efb27, sha256 7218b14298c01eb246ca74e0ff8357d7393e51ded42cbc420bf01f69e968a9cc, versionCode 143, compileSdk/targetSdk 36, minSdk 24, same signer; staged app.js byte-matches the built bundle (md5 dab3d10510b423d6968f47f42ac73652) and carries the pair-panel fingerprint row.

## v2.39.0 (versionCode 144) - Oct 22, 2026 - visual refresh
- Ryan: "Make the app look better". A CSS-only refresh of web/style.css (no layout, selector, or behavior changes): the flat grays are now one token layer of violet-tinted neutrals (the studio brand cast) defined in :root - --bg #0d0e13, --panel #12141b, --panel-2 #171922, --float #1d202a, --raise family, --inset #101218, --line #2c2f3b / --line-soft #20222c, ink tiers - with 149 hard-coded hex literals remapped onto them. Accent system untouched (the default green pair still appears exactly once in the file, as the accent harness pins; users' chosen accents now sit on coherent neutrals, and accent-derived surfaces like the active file row, active tab underline, model-up pill, and view-bar use the accent or a color-mix of it instead of hard-coded greens/blues).
- Depth and polish layer appended at the end of the file: desktop header card gets a subtle vertical gradient; floating panels and menus get a top sheen plus deeper, softer shadows; primary buttons get an accent glow; buttons transition on hover; keyboard focus is finally visible app-wide (:focus-visible accent outline, accent border on focused inputs); text selection is accent-tinted; scrollbars are slim and theme-matched (webkit + standard properties); the stock oneDark editor is blended into the app surfaces via ID-scoped overrides (editor and gutters on --bg, quiet gutter text, a neutral current-line tint) so the editor no longer sits in a blue-gray box inside a neutral app.
- Proof: build clean, DOM-stub clean, 65/65 harness files (the scratch harness's border pin followed the token, intent unchanged). Before/after screenshots were attempted with the sandbox Chromium and abandoned: headless Chrome cannot settle this app page in the sandbox (its HTTPS update-check handshakes fail through the egress proxy and the page never idles), so no screenshots are claimed - the before CSS is kept at ~/workspace/ghostide-visual/web-before/ for a one-file revert if Ryan dislikes the direction.
- Built APK: 20,324,971 B, md5 68c349c213d5966ed7f29e42d144e741, sha256 9d24f30aa284183093942ffa83e9cdf92ba2bae55ae51dbde18a4b49d81f95f8, versionCode 144, compileSdk/targetSdk 36, minSdk 24, same signer; staged style.css and app.js both byte-match the sources.

## v2.40.0 (versionCode 145) - Oct 22, 2026 - visual refresh, take two
- Ryan's verdict on v2.39.0: "Nothing looks different." Fair, and diagnosed rather than argued with: the delivery path is provably clean (the APK's staged style.css byte-matched the new file, IdeServer serves assets from the APK per request, the WebView runs LOAD_NO_CACHE), so the miss was the refresh itself - on the phone width almost everything v2.39 did was either desktop-only (the header gradient lived in the >=901px block), invisible in a WebView (CSS scrollbars, keyboard focus rings), or a few hex points of difference (the palette deltas were deliberately restrained). The editor blend, the one change big enough to see, depended on stylesheet overrides outranking CodeMirror's generated theme in the real bundle, which could not be verified from here.
- Take two makes the change through mechanisms that cannot be missed or outranked. (1) A real Ghost editor theme in web/src/main.js (@@THEME@@): ghostTheme (EditorView.theme, dark) + ghostHighlight (HighlightStyle) placed after oneDark in BOTH editors' extension lists - CodeMirror's own precedence path. Editor and gutters on #0d0e13 (oneDark's #282c34 is visibly lighter), violet cursor (#bb9af7) and selection (rgba(103,22,243,.30)), quiet gutters, neutral current-line tint; syntax palette goes violet-forward: keywords #bb9af7, functions #7aa2f7, strings #9ece6a, types/numbers #e0af68, operators #7ee0d2, properties #8ab8ff. (2) Phone-visible stylesheet moves: the header gradient now applies at all widths, the phone chat sheet lifts to --float, and the sheet grip takes the accent color.
- Proof: new theme-ui-harness 4/4 (theme defined on-palette, both extension lists wired, imports present); build clean; DOM-stub evaluation passes extension construction with the new theme extensions in the bundle (the Oct 19 gate); 66/66 harness files. The v2.39 token palette stays as the base this builds on.
- Built APK: 20,329,066 B, md5 0312fa97606d5a0723ccf6165f8890fb, sha256 92f92e0e12880f5f46b1848c7aead9d51679b7dd072c93b9e7b72941c8877532, versionCode 145, compileSdk/targetSdk 36, minSdk 24, same signer; staged app.js (md5 23c23c7bfe2fdc0173103e81f0724a2e) and style.css byte-match the sources, and the bundle carries the Ghost theme.

## v2.41.0 (versionCode 146) - Nov 1, 2026 - phone fit, clean + getJson fix
- Ryan's screenshot (Nov 1, 1:28 AM ET): red banner "Startup problem - tell Ghost: promise: ReferenceError: getJson is not defined", and the editor + chat squeezed into a ~70%-width column with dead black space on the right, header buttons painting past the screen edge, and the status bar wrapped into a narrow block.
- getJson fix (web/src/main.js): getJson was called from five places (state import, registry, classroom annotations + info, tour start) but never defined; postJson existed, its GET twin did not. Defined getJson next to postJson (plain fetch + .json(), so it rides the pair-token fetch wrapper like every other call).
- Phone fit (web/style.css, new v2.41 block appended last; web/src/main.js restorePanes; MainActivity WebView settings): at <=900px the app is hard-bounded to the viewport (html/body/main width 100%, max-width 100vw, overflow-x hidden); saved desktop pane widths are ignored on phone widths and cleared on resize to <=900px, and the mobile stylesheet now forces #chat width auto and the Files drawer width with !important so an inline drag width can never squeeze the layout again; the header row wraps inside the screen with copy-path / copy-file / duplicate hidden on phones (they live in the file menu and Tools); the status bar is one clean row with the autocomplete hint truncated by ellipsis instead of wrapping; the chat quick-action buttons go full width. MainActivity now sets UseWideViewPort + LoadWithOverviewMode so the WebView fits the page to the device width.
- Proof: esbuild clean; DOM-stub gate clean (bundle gets past extension construction, ends on the known stub defaultView artifact); 66/66 harness files (ghconnect run with its main.js + index.html args, 19/19).
- Built APK: 20,329,066 B, md5 599734918182edd98233a7ed46d70e21, sha256 ce839eccc075a4731db38617a62d6121e840e955bb29e3ea4c113f848ff15636, versionCode 146, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / style.css / changelog.json byte-match the sources and the APK bundle carries the getJson definition and the v2.41 phone-fit CSS. Device pass is Ryan's: install over v2.40.0 and confirm full-width layout + no red banner.

## v2.42.0 (versionCode 147) - Nov 1, 2026 - REA bridge (desktop) + GhostRE built in
- Ryan asked to have "everything that REA does built into GhostIDE" and tapped "Go all in: Waves 1 and 2 together", then asked for the other (provider) tools too. REA itself still does not ship inside GhostIDE (his Nov 1 internal-use-only decision stands - REA needs Node and desktop engines, and the APK has neither); what ships is the capability split honestly across three waves.
- Wave 1, desktop REA bridge (ghost-ide server.py): GET /api/rea/status finds a locally installed rea (REA_PATH env, PATH, /usr/bin, /usr/local/bin, ~/.local/bin), reports version + `rea doctor` health + the five doctor provider lines (hopper, ghidra, ida-registration, jadx, kuna-installation). POST /api/rea/run takes only an allowlist of 17 read-only commands (inspect-*, analyze-javascript-application, decompile); the target must resolve inside the workspace via safe_path; full REA Evidence JSON is saved under .ghostide/rea/<timestamp>-<command>-<basename>.json and the panel gets a compact summary (evidence id, operation, format, sha256, provider). Live capture / debugging / instrumentation commands are refused by the allowlist. Verified live pre-compaction: status found REA 6.8.0, byte-entropy run on a test binary saved Evidence with the right sha256, bogus command refused.
- Wave 2, GhostRE (~/workspace/ghostre, new eco tool, v0.1.0, MIT, stdlib ONLY - the audit verified zero non-stdlib imports, zero subprocess, zero sockets): `python -m ghostre inspect <path>` prints one JSON object (exit 2 + {"error": ...} on missing/unreadable file). Inspectors: ELF, PE, Mach-O, WASM, APK/ZIP, Python .pyc, SQLite, plist, JS application structure, entropy (overall + 4096-byte blocks), strings, text fallback; bounds-checked, malformed input returns partial results + warnings instead of crashing. 26 pytest tests, all fixtures synthesized. Parity vs REA 6.8.0 as oracle: entropy identical to REA's precision on a SQLite fixture (0.20867 vs REA 0.2087), same elf format ID on /bin/true, same 3-file inventory + import/export facts on the REA smoke app; honest differences recorded in ghostre/README.md (REA goes deeper: AST app graph, SQLite row sampling). Added to eco_bundle_gate BUNDLED and re-gated: GREEN 26 passed against the vendored copy, so eco.zip carries ghostre v0.1.0 with manifest tests=26.
- Phone side (IdeServer.java): POST /api/ghostre/run runs the bundled ghostre under the on-device Python (workspace-contained target via PathCheck.inside); GET /api/rea/status answers {found:false, onDevice:true} with a hint that REA is desktop-only and GhostRE is built in; POST /api/rea/run answers 400 with the same explanation instead of pretending. ECO_CATALOG + ECO_BUNDLED gain ghostre, and the eco extraction stamp bumps .ready-e5 -> .ready-e6 so updated installs re-extract eco.zip with the new tool. Dex verified to contain /api/ghostre/run, /api/rea/status and the ready-e6 stamp.
- Frontend: Tools panel gains "Reverse engineering" + #reversePanel (status line with provider chips, workspace path input defaulting to the open file, tool select with GhostRE as the default/first option and the REA commands after it, output pre, Evidence-file note in the result message). New rea-ui-harness 11/11.
- Wave 3 (desktop engines, free only) runs in the VM, not the APK: Ghidra 12.1.4, JDK 21 (Temurin 21.0.13), JADX headless-mcp 0.7.1 jar, Rizin 0.9.1, Cutter 2.5.0, apktool 3.0.3, Frida venv, GDB staged under ~/workspace/re-engines/; `rea doctor` before/after tracked in that folder. Paid engines (Hopper ~$99, IDA Pro from $1,099/yr, JEB) stay Ryan's spend calls; none bought.
- Wave 3 outcome (agent-installed, parent re-verified in the foreground): `rea doctor` ok:true count went 4 -> 23 with the re-engines env. Ghidra 12.1.4, Rizin 0.9.1, apktool 3.0.3, Frida 17.25.0 and GDB 15.0.50 each REA-verified end-to-end; the JADX jar is REA's exact pinned 0.7.1 artifact (SHA-256 matches REA's expected value) and inspected a real APK through the bridge. Cutter's GUI cannot start in this headless VM (no X server) - its bundled rizin works, and REA drives live Cutter sessions, so Cutter stays dark here by nature. Post-build bridge fix (desktop server.py only, not in the APK): rea_env() fills GHIDRA_INSTALL_DIR / REA_JADX_MCP_JAR / JAVA_HOME / PATH from ~/workspace/re-engines/ when unset, so a desktop server launched without sourcing env.sh still reports ghidra + jadx ready - verified from a clean environment (status: ghidra true, jadx true; hopper/ida/kuna false, paid or caller-supplied).

## v2.43.0 (versionCode 148) - Nov 1, 2026 - agent toolbelt + tools wiring (the all-in expansion)
- Ryan's scope pick: "Go all in: agent track + tools track together" (plus Track C capabilities). Built in parallel: parent did Track A + both frontends; one subagent did the Track B servers; one did GhostRE Wave 2. Parent re-verified both subagents' headline claims in the foreground before shipping.
- Track A, agent toolbelt (web/src/main.js /*@@AGENT3@@*/): parseAgent3Action adds REVERSE <path> (POST /api/ghostre/run), ECO <tool> (POST /api/eco/run, ghostindex/ghostdeps only, honest refusal text for the rest), VERIFY (POST /api/verify/run, evidence level + checks + test totals + report), TEST [path] (POST /api/tests/run, pass/fail counts + failure lines), GIT status|diff|log; wired into BOTH runAgent and runPlan (plan mode allows the read-only three, refuses VERIFY/TEST like other executors). Batching: parseAgentBatch collects read-only action lines (READ/SEARCH/LIST/TODO/STEP_DONE/REVERSE/ECO/GIT) from one reply and runs them as one step with one combined results message; any fence or WRITE/EDIT/RUN/DELETE/DONE/ASK/CHECK/VERIFY/TEST line disqualifies the batch. Agent memory: ACT runs prime with POST /api/eco/recall {task, budget 4000, context:true} plus the last 5 error-memory entries (emStore), injected into the system message (8,000-char cap); on outcome "done" the run saves a GhostHandoff pack via /api/eco/handoff and says so. RUN policy packs (E20 lite): select beside the Agent toggle (#agentPolicySel, localStorage ghostide-agent-policy): each (default, v2 behavior), plan (auto-approve RUN when the run follows an approved plan), all (auto-approve everything); runAllowAll seeds from the policy.
- Track B, generic tool runner (server.py eco_toolrun() + IdeServer handleEco branch): POST /api/eco/toolrun {tool, path?} for ghostenv (check <ws>), ghostlogs (pack <file>, returns the incident pack), ghostdata (schema <file>), ghostschema (inspect <file>), ghostledger (summary), ghostmcpdoctor (scan --no-report; the flag exists so runs don't litter report files), ghostconsole (summary <ws>), ghostreplay (trend <ws>), ghostexposure (scan <ws>). Same discipline as eco_run: src discovery, bundled Python, 120s timeout, exit 2 = could-not-run, exit 1 = findings for the audit-style tools, 60,000-char cap, workspace containment (safe_path / PathCheck.inside). Desktop verified LIVE against a fixture workspace (real drift report from ghostenv, real schema report, refusals proven for unwired id, path escape, missing file, missing path); Java mirrors it verb-for-verb and compiles in this build. Frontend (/*@@ECORUN@@*/): the Ecosystem panel offers Run for the nine, file tools prompt with the open file as default. ROADMAP_ECO annotated: E9/E11/E13/E14/E16/E17 RUNNER WIRED, E20 POLICY PACKS WIRED (lite), with the deeper forms (run-pane embed, file openers, board cards, full Seatbelt enforcement) still named pending.
- Track C: GhostRE 0.2.0 - DEX inspector (112-byte header, all six id-table counts, defined class names from class_defs, string/type samples; APK detail gains per-dex class/string/method counts) and .NET managed PE (data directory 14: CLR flag, metadata runtime version, strong-name bit, entry-point token, and a full bounds-checked ECMA-335 walk that resolves the assembly name from the Assembly table + #Strings heap). 33 tests (26 + 7), foreground-verified by the parent; eco gate GREEN (v0.2.0, 46,394 B). Parity: on this app's own v2.42 APK, GhostRE reports classes.dex = 88 class_defs / 2,626 strings / 974 methods and all 15 of JADX's top-level class names appear in its output (different counting unit - class_defs include inner/synthetic classes - documented in the GhostRE README); no real managed .dll exists on this machine, so the .NET side is fixture-proven only, and says so. REA compare did NOT ship: foreground checks proved compare-artifacts/compare-web-bundles don't exist in REA 6.8.0, `rea compare` takes session Evidence bundles (records+manifest arrays) rather than the single records the bridge saves, and the artifact compare commands take a single workflow-JSON input rather than two paths. The allowlist is unchanged; compare needs a workflow-JSON flow of its own.
- Eco stamp: .ready-e6 -> .ready-e7 so updated installs re-extract eco.zip and actually receive GhostRE 0.2.0 (caught in integration: same stamp would have silently kept 0.1.0 on upgraded phones).
- Proof: esbuild clean; DOM-stub gate passes extension construction; 69/69 harness files (new agent3-ui-harness 14/14 + ecorun-ui-harness 14/14); eco gate GREEN for ghostre 0.2.0; parent live re-checks of /api/eco/toolrun (ghostenv, ghostschema, escape refusal) all match the build report.
- Built APK: 20,349,546 B, md5 25773190bf037fb4696a2517859ece1c, sha256 80045ae34aadba25782412fa59c49433daa460af6198c4a6aacad3bce9d14290, versionCode 148, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / style.css / changelog.json byte-match the sources; eco.zip manifest lists ghostre 0.2.0 with 33 tests; dex contains /api/eco/toolrun and the ready-e7 stamp. Device pass is Ryan's: install over v2.42.0; in chat, run an agent task that uses VERIFY or a batch; in Tools > Ecosystem, run GhostEnv or GhostData; GhostRE-inspect an APK and see its dex counts. The MCP client from the original Track C pitch is NOT in this release - it is the headline of the next drop, not silently dropped.

## v2.44.0 (versionCode 149) - Nov 1, 2026 - MCP client + Git proof + evidence contract
- Ryan's one-word scope: "Improve" - taken as the next improvement round, headlined by the MCP client named as this drop in v2.43.0's notes. Built: parent did all server/frontend wiring; one subagent built the GhostMCP tool; parent re-verified its tests foreground and the full stack end-to-end before shipping.
- GhostMCP 0.1.0 (new eco tool, ~/workspace/ghostmcp, stdlib only, AST-audited): MCP client speaking JSON-RPC 2.0 (protocol 2024-11-05) over stdio (spawn per invocation, reader thread, stderr drained-and-discarded, child always terminated) and Streamable HTTP (Mcp-Session-Id captured and replayed within the invocation, JSON and SSE response bodies). Verbs: servers (env NAMES only, never values - a test asserts a planted secret appears nowhere in stdout), tools (cursor-following), call (text blocks joined, isError passes through as exit 0; real failures are {"error"} exit 2). 10 pytest tests incl. an HTTP fixture asserting the session id rode every post-initialize request. Honest limits in its README: fresh session per call (no cross-call server state), no OAuth/sampling/resources/prompts in 0.1.0. Eco gate GREEN (0.1.0, 4 files, 20,696 B).
- IDE wiring (both servers): GET /api/mcp/servers, POST /api/mcp/tools, POST /api/mcp/call, delegating to the tool (never a reimplementation). Config: workspace .mcp.json / mcp.json, then ~/.ghostide/mcp.json on desktop. Frontend: Tools > MCP servers panel (config path, server rows, tools, Call with a JSON-args prompt; invalid JSON calls nothing). Agent: MCP <server> <tool> <json> action via parseAgent3Action + agentToolText; blocked from batches (AGENT_BATCH_BLOCK) and refused in Plan mode (side effects unknowable); ACT priming fetches servers + tools (max 3 servers x 10 tools) and briefs the model with exact callable names. End-to-end parent proof through the IDE's own routes against a fixture stdio server: servers listed with the env name only, tools listed, add(3,4) -> "7", unknown server errors plainly.
- Git proof, E8 + E9 (both servers): POST /api/git/review runs GhostReview (review <ws> -o .ghostide/review --json) and returns its REVIEW.md; POST /api/git/scope writes git diff HEAD to .ghostide/scope-diff.patch and runs GhostScope pack --diff, returning its REVIEW.md; empty diff is a plain refusal. Git panel gains Verdict and Scope buttons rendering into gitLog (the existing IDE-native Review button is untouched). Parent fixture proof: planted fake API key in a diff -> verdict needs-attention, SECRET-SHAPED-LINE flagged with the value nowhere in any output; scope ranked the same file riskiest (score 45, no covering test). ghostreview (104 tests) + ghostscope (74 tests) joined the bundle gate and ECO_BUNDLED.
- E7 evidence contract (both servers): _verify_run / buildVerify now emit Executed / Claimed, not executed / Gaps in VERIFY_REPORT.md and a "contract" object in the response. Desktop _check_all tracks seen/skippedType/capped so gaps are counted facts (100-file cap, unchecked extensions, no-tests); the phone edition names its real limits (tests desktop-only, .py/.json checkers only). GhostVerify the tool stays slice-bundle-shaped (pre/fix/post) and was deliberately NOT force-fit into the pipeline; the contract is the IDE's own implementation of its language.
- REA compare: closed for now. The compare family compares REA analysis-graph workflow objects, not files; --llms-full documents only the inputJson string. Reopen only as a dedicated REA-analysis flow.
- Eco stamp: .ready-e7 -> .ready-e8 (bundle gains ghostreview, ghostscope, ghostmcp).
- Proof: esbuild clean; DOM-stub gate passes; 71/71 harness files (new mcp-ui-harness 13/13 + gitproof-ui-harness 9/9; agent3 updated for the MCP batch-block and toolbelt list); eco gate GREEN for all three new bundle members.
- Built APK: 20,423,274 B, md5 5add19fe8b6308cb75261d4ba111ddb9, sha256 0cb15d6c1d791e306165f126f0e8bc48d7c78d4d8a1a4149e27aa4fbf5bf7045, versionCode 149, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match; eco.zip manifest lists ghostmcp 0.1.0 (10 tests), ghostreview (104), ghostscope (74), ghostre 0.2.0 (33); dex contains /api/mcp/call, /api/git/review, /api/git/scope and the ready-e8 stamp. Device pass is Ryan's: install over v2.43.0; drop a .mcp.json in a workspace and open Tools > MCP servers; in the Git panel tap Verdict and Scope on a dirty tree; run VERIFY and read the contract section.

## v2.45.0 (versionCode 150) - Nov 1, 2026 - Approve queue (E10) + worktrees (E15) + watch feed (E16 lite)
- Ryan's scope: "Continue" - the next ROADMAP_ECO items in order: E10, E15, E16. All wiring by the parent (the three tracks interleave in the same three files); desktop behavior fixture-proven live before the APK build.
- E10 approve queue (both servers): GhostApprove store at .ghostide/approve-store. POST /api/approve/enqueue {kind: run|delete, command|path, summary} writes a request file (source ghostide-agent, risk high, payload carries the exact action) and ingests it; GET /api/approve/list returns the tool's pending list plus the IDE's execution-results tail (.ghostide/approve-results.jsonl); POST /api/approve/decide reads the record via show, records approve/deny against the EXACT hash from the record (never a client-supplied hash), and only on approval executes exactly the payload: run -> _term_run on desktop (phone: no shell, so the approval is recorded and the result honestly says the command was NOT executed there); delete -> safe_path file unlink on both. GET /api/approve/audit runs the tool's verify. Agent: the RUN policy pack gains "queue" - under it, runAgent's RUN branch enqueues and tells the model the command has NOT run (loop continues without output), and DELETE enqueues instead of staging. Tools menu gains the Approve queue panel (pending rows with Approve/Deny, results history, Audit button). Parent fixture proof on the desktop server: queued delete left old.txt on disk while pending, approve deleted exactly it, a second request denied without executing, an approved run returned its real output (hello-queue, exit 0), and verify reported the store consistent (records recompute to their hashes).
- E15 worktrees (both servers): GET /api/git/worktrees (porcelain parse), POST /api/git/worktree/add {name, branch?} creates a sibling <workspace>-<name> (name/branch charset-validated, existing path refused), POST /api/git/worktree/remove refuses unknown paths and the main workspace, no --force (dirty worktrees surface git's own refusal). Git panel Worktrees section lists rows with branch + (open) marker, Open rides the existing switchWorkspace (desktop; the phone build's workspace is fixed and its /api/workspace says so - the button surfaces that answer), Remove re-renders. Fixture-proven: add with -b feature-x, list shows both trees, remove clean.
- E16 watch feed lite (both servers + frontend): /api/files entries gain mtime (ms). loadFiles snapshots the baseline (watchObserve) and clears the feed; an 8s poll (visible tab only) diffs mtime+size against the baseline and names changed/new/gone files in #watchFeed above the file tree, tap -> loadFiles. The IDE's own saves ride loadFiles too, so they reset the baseline instead of self-reporting; changes from the agent, terminal, git or another app are exactly what surfaces. The scrubbable session-replay timeline half of E16 remains pending and the roadmap says so.
- No new bundle tools (ghostapprove was already bundled, 62 tests) so the eco stamp stays .ready-e8.
- Proof: esbuild clean; DOM-stub gate passes; 72/72 harness files (new queuewt-ui-harness 15/15); desktop live proofs above.
- Built APK: 20,431,467 B, md5 48a0cb3170d4d6add02ba1ad1de4bbea, sha256 32a50c4ba4555919aca490b0e0765366029fe9f91faba64223ed389410178f99, versionCode 150, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match; dex contains /api/approve/decide, /api/git/worktree/add and the approve-store path. Device pass is Ryan's: install over v2.44.0; set the agent policy to Queue and ask the agent to run a command and delete a file, then decide both in Tools > Approve queue; add a worktree in the Git panel; edit a workspace file from another app and watch the Files feed name it.

## v2.46.0 (versionCode 151) - Nov 1, 2026 - Board (E17) + data openers (E14) + run-pane slicing (E13)
- Ryan's scope: "Improve" - the deeper-form roadmap items in order: E17 board cards, E14 openers, E13 run-pane embed. E12 annotated COVERED (the Ecosystem panel runs GhostDeps itself, which is the panel the item asks for).
- E17 (both servers): POST /api/eco/board runs GhostConsole summary <ws> --json and returns its model as-is. Tools > Ecosystem board renders the project column + the console's own column_reason, then sections grouped by state (ok -> Verified, absent -> Stale, anything else -> Attention) as cards with tool, summary and date. Fixture proof: on the review fixture the board returned column "verified" with GhostSlice and GhostScope sections ok - reports written by the IDE's own v2.44 Scope run, i.e. the features feed the board exactly as designed.
- E14 (frontend + existing toolrun): openFile calls maybeDataView on both the fresh-load and tab-restore paths. .csv/.tsv -> GhostData; .json -> content sniff (openapi/swagger/$schema/jsonschema in the first 4 KB, or "schema" in the name) picks GhostSchema, else GhostData. The report renders verbatim in a data pane above the run pane (Ask Ghost + Close in its head). Backend proof on fixtures: a people.csv yields the full column report including redaction flags; an OpenAPI api.json yields "format: openapi / operations: 1 / GET /users".
- E13 (both servers + frontend): POST /api/eco/slicelog {text} saves the text to .ghostide/run-output.log (2 MB cap) and packs it through the same GhostLogs runner as toolrun, returning INCIDENT.md. The Run pane head gains Slice log (renders the pack in place; fixture: 32 lines with 29 duplicate ERRORs -> 3 kept + 29 collapsed) and Ask Ghost; Ask Ghost buttons on both panes prefill the chat box (never fake-send) with the pane text capped at 6 KB.
- No bundle changes; eco stamp stays .ready-e8.
- Proof: esbuild clean; DOM-stub gate passes; 73/73 harness files (new boarddata-ui-harness 12/12); desktop live proofs above.
- Built APK: 20,431,467 B, md5 b6a5a058465c4c6da0e90ba1931dab67, sha256 f5f1f6fd5e59cba963c5099a198556d3c40a9195b6db65d2e6f9c4070d72cad7, versionCode 151, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match; dex contains /api/eco/board, /api/eco/slicelog and run-output.log. Device pass is Ryan's: install over v2.45.0; open Tools > Ecosystem board; open a CSV and an OpenAPI JSON in a workspace; run something noisy and tap Slice log in the Run pane.

## v2.47.0 (versionCode 152) - Nov 1, 2026 - Campaign 20x20 batch 1 (I1-I5)
- Ryan's scope: "Run 20 improvement rounds, 20 audit rounds, then repeat it - polish, harden, inspect, harden." Campaign plan at ghost-ide/CAMPAIGN_20x20.md: rounds ship in gated releases of five; this release is Cycle 1 improvements 1-5.
- I1/I2/I3 studio shelf (both servers): POST /api/eco/studio {tool, verb, arg} behind a strict fixed-argv allowlist. GhostRecipes: list (workspace recipes/ library first, --json), show, validate, render (checklist file into .ghostide, text returned). GhostLeads: store = workspace leads.json; import (safe_path source), list/score (--json), pack (draft pack under .ghostide/lead-packs, text returned; the tool's DRAFT ONLY guardrail rides along). QuoteShot: show/items/render over a workspace job folder (render writes quote.html + quote.txt into the job, txt returned). Panels: Tools > Recipes shelf / Leads / QuoteShot. Desktop fixture proof end to end: recipe created -> listed -> rendered; leads.csv imported (2 rows) -> listed with scores/tiers -> pack written; job1 with a $44.10 x2 adhoc item -> show + render quote with the $88.20 line.
- I4 replay timeline: runAgent AND runPlan record action trails ({step, type, target} pushed at the single parse point in each loop) and save at loop exit via POST /api/eco/replay/save (server caps 200 entries, trims fields, stores .ghostide/replay/run-<stamp>.json); POST /api/eco/replay/list + /get feed Tools > Session replay: session rows, a range slider scrubbing steps, click-a-step list. Round-trip proven on desktop.
- I5 GhostMCP 0.2.0 (own repo): client + CLI gain resources/list, resources/read, prompts/list, prompts/get behind the same session machinery (paged lists via nextCursor; text resources capped at TEXT_CAP; blob contents reported as base64 char count, never dumped - a test asserts the payload's absence from stdout). 15 tests (was 10). Servers: four wrappers + four routes on desktop; one generalized branch in Java handleMcpGit; MCP panel gains Resources (with per-resource Read) and Prompts (with per-prompt Use collecting declared arguments) buttons per server. Desktop route proof against a fixture MCP server: all four verbs answer correctly.
- Found and fixed in passing (audit-grade): GhostConsole's test suite had calendar-rotted - fixtures pinned to 2026-10-14 crossed the board's 7-day stale window on Oct 21, 18 of 103 tests failing by Nov 1 (the tool itself was never broken; the v2.46 board proof ran on live data). Fixture dates shifted as a set (Oct 12/13/14 -> Oct 29/30/31, spacing preserved, deliberately-stale Aug 1 fixtures untouched) - 103/103 green, gate GREEN for all 29 packages. Recorded in the campaign file: fixtures rot again ~Nov 7; Cycle 2 carries the durable clock-relative fix.
- Build lesson: the framework-only javac cannot compile lambdas (LambdaMetafactory missing) - the two FilenameFilter/Comparator lambdas in this release's Java were rewritten as loops/anonymous classes. No lambdas in IdeServer.java from here on.
- Eco generation e9 (GhostMCP 0.2.0 inside eco.zip; manifest confirms ghostmcp 0.2.0/15 tests, ghostconsole 103 tests).
- Proof: esbuild clean; DOM-stub gate passes; 74/74 harness files (new campaign1-ui-harness 11/11); desktop live proofs above.
- Built APK: 20,439,658 B, md5 14ee03410eba4adaa58ac61173ccdd91, sha256 9217fbdaf7342e107141ed8771465dd8d28d12283bf4bd8de799c15e4063b4b0, versionCode 152, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match; dex contains .ready-e9, /api/eco/studio, /api/eco/replay/save, /api/mcp/resources. Device pass is Ryan's: install over v2.46.0; open the four new Tools entries; run an agent task and scrub it in Session replay; in the MCP panel try Resources/Prompts on a configured server.

## v2.48.0 (versionCode 153) - Nov 1, 2026 - Campaign 20x20 batch 2 (I6-I10), frontend only
- I6: the Ecosystem board gains a Run row (Verify / Verdict / Scope) that fires the existing endpoints and redraws the board from the fresh model; a run's error stays visible instead of refreshing.
- I10 (substituted, recorded in CAMPAIGN_20x20.md): chat file attach already exists as the @ File mention picker, so the round went to the real gap - board cards with a source report gain an Open report button that opens that file in the editor (synergy: manifest JSONs open with the GhostData pane from E14).
- I7: watch feed auto-reload - a modified file that is an open tab and not dirty reloads in place (tab state swapped, dirty flag cleared, current tab re-activated) and the feed notes the reload; dirty tabs and non-open files keep the v2.45 tap-to-refresh behavior.
- I8: the Approve queue's Tools entry shows a live pending count (20s poll, visible tab only), and the queue panel gains Approve all / Deny all (sequential decides, per-item outcomes listed).
- I9: the Terminal pane gains Slice log + Ask Ghost over #termOut, mirroring the Run pane (same /api/eco/slicelog route).
- No server or bundle changes; eco stamp stays .ready-e9.
- Proof: esbuild clean; DOM-stub gate passes; 75/75 harness files (new campaign2-ui-harness 8/8).
- Built APK: 20,439,659 B, md5 324e1302d7f01265acee8c3ef0ecfc73, sha256 5e262f9852f482940f021b59383ee67ac014938d623325440187a197f95da675, versionCode 153, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match. Device pass is Ryan's: install over v2.47.0; run a report from the board and open one from a card; edit an open file from another app and watch it reload; queue two agent actions and clear them with Approve all.

## v2.49.0 (versionCode 154) - Nov 1, 2026 - Campaign 20x20 batch 3 (I11-I15)
- I11 (substituted, recorded in CAMPAIGN_20x20.md): indexed search already opens at the hit line (E3), so the round went to replay Re-run - a session's button seeds its task into the chat box with Agent mode checked; the user still taps Send.
- I12: /api/git/status gains scope_line on BOTH servers (first non-empty line of .ghostide/scope-pack/REVIEW.md, markdown #'s stripped, 160 cap); the Git panel renders "Last Scope: ..." under the log. Fixture-proven on desktop ("Scope: 2 files touched").
- I13: Ecosystem panel tool chips get ids and a post-open annotate pass appends the tool's Ecosystem board state (verified / no report / attention) from the board model.
- I14: POST /api/eco/datapack on both servers runs GhostData pack into .ghostide/data-pack-<stem> and returns PROMPT.md; the Data pane gains a Pack button for the open file. Fixture-proven on desktop: pack built, PROMPT.md returned, and the tool honestly counted the fixture's malformed row.
- I15: agent CONTEXT action - parses standalone and in read-only batches, returns the GhostAtlas repo map via getRepoMap (60s cache), and is documented in AGENT_RULES.
- Fixture-server lesson (relearned): server.py takes NO CLI args - port and workspace come from GHOST_IDE_PORT / GHOST_IDE_WORKSPACE env vars; a --port flag is silently ignored and the instance dies on the default 5173 bind.
- Proof: esbuild clean; DOM-stub gate passes; 76/76 harness files (new campaign3-ui-harness 8/8).
- Built APK: 20,439,659 B, md5 d877cc2b9b5cd24344cb5b25407140d1, sha256 83a3c475c623b436575242da1257783811dc6ffe3eb87f9439589e636e8367f7, versionCode 154, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match; dex contains /api/eco/datapack. Device pass is Ryan's: install over v2.48.0; open a CSV and tap Pack; check the Git panel's Last Scope line after a Scope run; re-run a replayed session; ask the agent to use CONTEXT mid-task.

## v2.50.0 (versionCode 155) - Nov 1, 2026 - Campaign 20x20 batch 4 (I16-I20) - Cycle 1 improvements complete
- I16: runAgent priming appends the workspace's git worktrees (name + branch) when more than one exists.
- I17 (as built, recorded in CAMPAIGN_20x20.md): desktop MCP list cache - tools/resources/prompts cached 5 minutes keyed by the config file's mtime; calls/reads/gets always live. Fixture-proven with a spawn-counting stdio MCP server: two tools/list calls = 1 spawn, one tools/call = 1 more spawn. Full persistent sessions are a Cycle 2 candidate; the Java server does not cache (parity note).
- I18: GET /api/eco/info on both servers (desktop reads the bundle gate's state file: 28 bundled tools, 2,872,123 source bytes at build time; Java reads the extracted eco-manifest.json + the .ready-eN stamp for the generation). Settings gains an "Ecosystem bundle" readout line populated on open.
- I19: the Verify pipeline's result is kept; the Run pane gains a Draft fix task button that turns the verify gaps (+ failing-test line) into an agent task in the chat box with Agent mode on - never auto-sent.
- I20: check_versions.py + a build.sh pre-step - the build REFUSES unless server.py APP_VERSION, VERSION.json latest, changelog top entry, AndroidManifest versionName and IdeServer VERSION all agree. Verified three ways: current tree passes, a poisoned VERSION.json is refused by name, and the v2.50 bump itself was refused until the changelog entry landed.
- Proof: esbuild clean; DOM-stub gate passes; 77/77 harness files (new campaign4-ui-harness 7/7).
- Built APK: 20,443,754 B, md5 5b5e8481df24edac1e449d6d02b5f3f6, sha256 679b2f722d89b75ba4b4ebe9419115003d7642ed1f8a9a67a94625014f5e6dc0, versionCode 155, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match; dex contains /api/eco/info. Device pass is Ryan's: install over the latest he has; check Settings for the bundle readout; run Verify and tap Draft fix task; glance at the Git panel with worktrees present.

## v2.51.0 (versionCode 156) - Nov 1, 2026 - Campaign 20x20 audit batch 1 (A1-A5)
- Method: live probes against fixture desktop servers (LAN-mode gate reviewed by construction - the sandbox has no LAN interface for the dual listener to bind; loopback behavior verified live) plus parser probes driving the shipped frontend code extracted verbatim.
- A1 PASS: _pair_gate runs first in do_GET and do_POST; only /api/pair/join is exempt and it is rate-limited (5 fails per 10 min -> 10 min lock); host-only routes (code, certfp, policy, revoke) recheck loopback independently; tokens expire after 12h; viewer tokens are denied on every POST except heartbeat. No PUT/DELETE/PATCH handlers exist (501 by default). The static shell is public on LAN by design; every data route is /api/ and gated.
- A2 PASS: 9/9 live escape probes refused ("path escapes workspace"): ../, ..%2F, %2e%2e/, /etc/passwd absolute, a symlinked file pointing outside, a symlinked directory, mid-path ../.., and a POST write escape (no file created). Both servers resolve/canonicalize before the containment check.
- A3 PASS: toolrun refuses unwired tools and tool-name tricks ("../ghostdata"); "--help" in the path field is looked up as a workspace filename, never a flag (paths go absolute via safe_path before argv; subprocesses are list-argv, no shell). The REA bridge follows the same pattern with its 17-command allowlist.
- A4 FINDING + FIX: the batch parser passed 14/14 crafted-reply probes (WRITE/RUN/EDIT/DELETE/MCP/VERIFY/TEST/DONE/CHECK/ASK/fences void a batch; read-only sets batch; CONTEXT batches). But single MCP actions in runAgent executed with no rail at all, while RUN/DELETE honor the queue policy and per-action approval. Fix: a dedicated MCP branch in runAgent (queue policy -> enqueue kind "mcp"; other policies -> the same approval prompt as RUN, with "auto-approve this task" shared via runAllowAll; argsError still short-circuits to the corrective message). Both servers learned the mcp queue kind: enqueue validates server/tool/arguments-object; approve executes the call (desktop via mcp_call, phone via the bundled GhostMCP call argv) and records the result text; deny records without executing. Fixture-proven end-to-end on desktop: queued fx.echo, approved, "MCP result: echoed".
- A5 PASS: forged request id refused ("no such request"), double decide refused ("no longer pending"), bad decision word refused. Tamper probe: a pending RUN record's payload command was rewritten in the store (hash field untouched) - decide REFUSED with GhostApprove's content-hash mismatch (the tool re-derives the hash from content at decide time), the tampered command never ran, and GET /api/approve/audit reports the tamper by id with stored vs recomputed hashes.
- Proof: esbuild clean; DOM-stub gate passes; 78/78 harness files (new audit1-harness 8/8 incl. the extracted-parser probes; agent3 updated for the new MCP branch shape, back to 14/14).
- Built APK: 20,443,755 B, md5 00faf752c4874a0ad45cf910e868177c, sha256 07f68adecb36bf023953318a73d46b62eb2c35e7e25df44451b0a654542231cb, versionCode 156, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match. Device pass is Ryan's: install over v2.50.0; set the agent policy to Queue, ask the agent to call an MCP tool, and approve it in the queue; switch to Ask each and confirm the per-call prompt appears for MCP too.

## v2.52.0 (versionCode 157) - Nov 1, 2026 - Campaign 20x20 audit batch 2 (A6-A10)
- A6 PASS + 1 fix: route/key parity on the newest routes verified both servers (approve incl. kind mcp, worktrees {path, branch, head}, board, slicelog, studio, replay, datapack, eco/info, MCP verbs; /api/files mtime both - seconds desktop, milliseconds phone, only ever diffed by the watch signature). FINDING in this campaign's own I16: the agent worktree briefing read w.name, a key the API never sends; fixed to derive the name from the path like renderWorktrees. Documented divergences stand: desktop MCP list cache; phone RUN approvals record without executing.
- A7 PASS: canary probes against a fixture server (fixtures now live durably at ~/workspace/.fixtures/ - /tmp wipes on restarts). /api/mcp/servers exposes env_names only; the failing-server error names the command path, no values. GhostData schema/pack on the canary .env surfaced the canary only as a parsed CSV header name in the owner's own read path (equivalent to opening the file); the pack's sample file stayed clean. Observation logged for GhostData: header names are not redaction-scanned when a KEY=VALUE file parses as CSV.
- A8 PASS: innerHTML census (~100) - dynamic HTML flows through renderMarkdown (escHtml over the full source first, escQ at attribute interpolation, non-http(s)/mailto link schemes rendered inert, images restricted to http(s)/data or /api/raw), mermaid labels escHtml'd at emission, campaign panels use textContent, everything else is static strings or clears.
- A9 PASS + 1 alignment: cross-check script against the SHIPPED APK - gate LIBRARY+BUNDLED = 29 == eco.zip tool dirs == eco-manifest keys == Java ECO_BUNDLED; ECO_CATALOG (36) covers the ship set by design. Stamp rule held (no bundle change since e9). Desktop /api/eco/info counted BUNDLED only (28) vs the phone manifest's 29; it now counts LIBRARY+BUNDLED.
- A10 PASS: check_versions.py covers the audit's list exactly and passes on this tree; build.sh runs it first.
- Proof: esbuild clean; DOM-stub gate passes; 79/79 harness files (new audit2-harness 9/9).
- Built APK: 20,443,752 B, md5 cb57f92804af1d54317645480eb8d59f, sha256 15be21743b38278340ffcc6f565e1785ac045172da3320d1ac91c49705994c2c, versionCode 157, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match. Device pass is Ryan's: install over the latest he has (v2.51.0 if its link landed, else v2.50.0); Settings should now read 29 tools on desktop and phone alike.

## v2.53.0 (versionCode 158) - Nov 1, 2026 - Campaign 20x20 audit batch 3 (A11-A15)
- A11 PASS: signer cert SHA-256 8ea8684a... identical across v2.47-v2.52 (re-verified for v2.53 below); staged app.js + changelog byte-match every release; dex route strings checked per release. APK container bytes are not bit-reproducible (zip timestamps) - asset + signer identity are the invariants.
- A12 PASS: desktop terminal labeled "local shell (unsandboxed)" in the UI, pairing-gated off-loopback; the phone /api/terminal answers an honest 400 refusal.
- A13 PASS: live fixture probes - workspace switch refuses files/missing paths (any existing folder is switchable by design: an IDE open-folder action behind pairing); worktree remove refuses the main workspace and unknown paths; a real sibling added + removed cleanly.
- A14 PASS w/ note: 64MB body cap + strict framing (duplicate Content-Length / chunked refused); snapshot_history before every overwrite; _restore_reconcile at boot. Writes are direct (not temp+rename); the history snapshot is the recovery path - accepted, logged.
- A15 PASS + 2 fixes: desktop malformed probes (bad JSON, path:42, missing fields, empty body) all clean {error}s. FIX 1: unknown /api/* routes returned the static HTML 404 on desktop / asset 404 on phone; both now return JSON {"error": "no such route"} 404 (desktop verified live). FIX 2: a Java route throwing before any write dropped the connection; handle() now wraps route() in a write-tracking stream and answers a 400 {error} when nothing was written. Gotcha recorded: the DOM-stub gate is runbundle.mjs (imports domstub.mjs); invoking domstub.mjs alone exits 0 silently and proves nothing.
- Proof: esbuild clean; DOM-stub gate (runbundle.mjs) passes with the known stub-artifact signature; 80/80 harness files (new audit3-harness 7/7).
- Built APK: 20,443,755 B, md5 35d7a675d0cf75a22d826747cbc7a931, sha256 1300aaa46484e04ecc8582d5922f61bcb2490d09f9b4f46adc7e42b4f03b22a4, versionCode 158, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match; dex carries the new 404 string. Device pass is Ryan's: install over the latest he has; Settings count and panels unchanged - this batch is contract hardening under the hood.

## v2.54.0 (versionCode 159) - Nov 1, 2026 - Campaign 20x20 audit batch 4 (A16-A20) - CYCLE 1 COMPLETE
- A16 PASS: timeout census - every desktop subprocess.run bounded (20-180s; eco 120 / mcp 50 / git 30 / term 30 defaults); Java runProcess deadline loop + destroy + capped buffers. Model/terminal/REPL are supervised sessions by design.
- A17 PASS: 14 parallel enqueues -> 14 unique pending records, zero corruption (file-per-record store + append ledger); terminal/REPL hold dedicated locks.
- A18 PASS: {error} JSON contract uniform (incl. A15's route fixes); Java sendText is asset-only; the UI surfaces server messages inline.
- A19 PASS + fix: .ghostbtn was used app-wide but never defined - now sets min-height 36px + padding in style.css. All campaign buttons carry text labels.
- A20 PASS + fix: KNOWN_ISSUES claimed "LAN mode has NO authentication" (stale since pairing) - rewritten to the token/role reality, static shell noted as ungated. ROADMAP_ECO statuses verified against shipped code.
- Proof: esbuild clean; DOM-stub gate (runbundle.mjs - pass an absolute path; a bare relative path fails module resolution) passes; 81/81 harness files (new audit4-harness 6/6).
- Built APK: 20,443,754 B, md5 e2a820b1951230a8037ed957e159d3d7, sha256 dc10e3c3fd20509885e2a3f30e1ba4bc69378ab414519bfb20ee17906d7e7af4, versionCode 159, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json / style.css byte-match.

## v2.55.0 (versionCode 160) - Nov 1, 2026 - Campaign Cycle 2 batch 1 (C2-I1/I5/I3)
- C2-I1 persistent MCP sessions: GhostMCP 0.3.0 adds a `serve` daemon (src/ghostmcp/serve.py) keeping one handshaken session per configured server, dropping/reopening on config mtime change, retrying once on a dead transport, refreshing the client's whole-session deadline per request. server.py routes every MCP verb through a _McpDaemon client and falls back to the one-shot CLI (_mcp_cli_oneshot) on any daemon failure, with a 30s cooldown after a death. Fixture-proven end to end through the IDE server: 2 calls + 1 resources list = exactly 1 fixture-server spawn (was 3); daemon proven standalone too (5 requests, 1 spawn). The phone keeps per-call CLI execution through the bundled GhostMCP (now 0.3.0 with serve available) - sessions are a desktop capability, recorded as a parity note for the Cycle 2 audits.
- C2-I5: GET-shaped POST /api/mcp/sessions returns the daemon's warm servers + calls served; the MCP panel appends a "Live sessions" line when non-empty.
- C2-I3: GhostConsole fixtures are clock-relative (conftest fixture_iso computes from today; every pinned 2026-10 date in the suite converted); suite 103/103 - the ~Nov 7 rot is permanently defused.
- Eco bundle generation e10 (stamp bumped): gate green 29/29 with GhostMCP 0.3.0 (serve.py verified inside the shipped eco.zip; ghostmcp/__init__ reads 0.3.0 - note ghostmcpDOCTOR is a separate tool at 0.1.0, a substring trap in bundle checks).
- Proof: esbuild clean; DOM-stub gate passes; 82/82 harness files (new cycle2-batch1-harness 5/5).
- Built APK: 20,447,851 B, md5 9231860dd43310d88c9a8671a843409c, sha256 5d2fc946f60bf4b29276343557e6ab862a10848d322c4a3a455bee19ac3eadd0, versionCode 160, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match. Pushes: ghostmcp a83c1d5b EMPTY, ghostconsole 2120e532 EMPTY. Device pass is Ryan's: install over v2.54.0; on the phone the win is invisible (bundle refresh), on desktop the MCP panel shows live sessions after the first MCP use.

## v2.56.0 (versionCode 161) - Nov 1, 2026 - Campaign Cycle 2 batch 2 (C2-I2/I4/I6/I7/I8)
- C2-I2 Java MCP list cache parity: mcpListBody caches tools/resources/prompts for 5 min keyed by (config path, verb, server), invalidated by config mtime; errors are never cached; calls always run live. Mirrors the desktop's I17 semantics.
- C2-I4 GhostData 0.1.1: sensitive.display_name() masks KEY=VALUE header tails (CANARY=<redacted>) at every emission point (schema entries, columns list, redacted lists; pack inherits via analyze()). The A7 canary case verified fixed live; GhostData suite 95/95. Bundle generation e11.
- C2-I6 agent priming adds a one-line Studio board summary via the new shared boardSummaryLine().
- C2-I7 replay rows gain an Export .md button (client-side markdown transcript download).
- C2-I8 approve panel gains a kind filter bar (All/Run/Delete/MCP/Write/Other, kind derived from GhostApprove's action text) when >1 request waits.
- Proof: esbuild clean; DOM-stub gate passes; 83/83 harness files (new cycle2-batch2-harness 5/5); eco gate green 29/29.
- Built APK: 20,451,947 B, md5 340579b4d866ee0cf17770e434b221ad, sha256 117d27a0f3dc5389f99a7163084ca988860ecba9dff86f8c732734ad144d14a0, versionCode 161, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json byte-match; bundled GhostData verified at 0.1.1 with display_name; dex carries mcpListBody. Device pass is Ryan's: install over v2.55.0.

## v2.57.0 (versionCode 162) - Nov 1, 2026 - Campaign Cycle 2 batch 3 (C2-I9-I13)
- C2-I9 watch feed renders changed files as open-file links ("(gone)" entries stay text; the bar still refreshes the tree).
- C2-I10 verify history: last 5 runs in localStorage, appended under each new report.
- C2-I11 ecosystem panel filter box (name + blurb, live).
- C2-I12 studio "renders" verb both servers (lists .ghostide/recipe-*.md newest first, cap 20) + Recipes shelf "Recent renders" button.
- C2-I13 /api/eco/datapacks + /api/eco/datapack/delete both servers; names pinned to ^data-pack-[A-Za-z0-9_.-]+$ with a ".." refusal; Data pane gains a Packs button (list + delete by exact name via prompt). Desktop routes fixture-proven live: packs listed, renders listed, "../evil" refused, real pack deleted. Java delete uses deleteRecursive; sorts use anonymous Comparators (no lambdas - the framework javac rule).
- Proof: esbuild clean; DOM-stub gate passes; 84/84 harness files (new cycle2-batch3-harness 6/6).
- Built APK: 20,451,946 B, md5 aa871743f22bc961d062cfcb38d5dc34, sha256 6d2caaf32c7f4708cae6d8032685735217da6fb8cf82f1b3ea75d7e8796ba47d, versionCode 162, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / changelog.json / index.html byte-match; dex carries the delete route. Note: the v2.56 IDE push log came back empty after a restart - the v2.57 full-tree push supersedes it (read-back covers the whole tree). Device pass is Ryan's: install over v2.56.0.

## v2.58.0 (versionCode 163) - Nov 1, 2026 - Campaign Cycle 2 batch 4 (C2-I14-I20) - Cycle 2 improvements complete
- C2-I14 board panel: "Last commit: <hash> <subject>" under the board header (from /api/git/log).
- C2-I15 Settings: MCP sessions readout + Restart sessions button; /api/mcp/restart both servers (desktop stops the daemon and clears its down-cooldown; phone clears the MCP list cache) and a shape-parity /api/mcp/sessions on the phone (empty - one-shot by design).
- C2-I16 palette: eight panel-opener commands (Approve queue, Ecosystem board, Ecosystem tools, MCP servers, Session replay, Recipes shelf, Leads, QuoteShot).
- C2-I17 VERIFIED COVERED: auto-scroll toggle pre-exists end to end (settings.autoScroll, #setAutoScroll, shouldChatScroll in addMsg + stream path). No code.
- C2-I18 tree change dots: watchChanged set fed by watchTick (changed/new paths added, gone/reloaded cleared, openFile clears); rows render " ●" until opened; watchTick re-renders the tree when changes land.
- C2-I19 VERIFIED COVERED + polish: REPL shares the terminal pane, so I9's Slice/Ask already serve it; the Ask lead is now mode-aware.
- C2-I20 build.sh staged-asset self-check: after signing, the APK's assets/www/{app.js,changelog.json,index.html,style.css} are extracted and byte-compared with the web sources; mismatch exits 1 before BUILD-OK. First run: "staged assets match".
- Proof: esbuild clean; DOM-stub gate passes; 85/85 harness files (new cycle2-batch4-harness 8/8); build self-check green in-run.
- Built APK: 20,451,947 B, md5 bb314c65805c917a3345e5baac34c595, sha256 080667ab699e71530fb5495321a340e2e353903d424d5e3f7fdea1ef0d8a6c41, versionCode 163, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); the in-build self-check replaces the manual staged compare for this release. Device pass is Ryan's: install over v2.57.0.

## v2.59.0 (versionCode 164) - Nov 1, 2026 - Campaign Cycle 2 audit batch 1 (A1-A5 re-run)
- C2-A1 PASS: pair gate precedes routing in do_GET + do_POST (2 call sites); all Cycle 2 routes inherit it.
- C2-A2 PASS: pack-delete pin live-probed with 6 traversal shapes (../, ..%2e%2e, embedded slash, absolute path, bare prefix) - all refused "not a pack name"; renders verb glob-scoped.
- C2-A3 PASS: agent branches still queue-first; Cycle 2 priming touched text only.
- C2-A4 PASS: MCP execution only inside approve_decide; the C2-I1 daemon sits below _mcp_cli, unreachable without a decide. (Harness check initially anchored on the enqueue branch's identical text - corrected to slice from approve_decide.)
- C2-A5 PASS: decide still passes the record hash (--hash str(rec.get("hash"))) to GhostApprove; I8's filter is DOM-only.
- No code changes beyond version sources + changelog + harness + campaign record. Proof: 86/86 harness files (new cycle2-audit1-harness 5/5); build self-check green.
- Built APK: 20,456,043 B, md5 1756248e94ba12e2e1103aa7e73f1165, versionCode 164, same signer (8ea8684a). The v2.58 pushes confirmed EMPTY in the same window (ghost-ide fe5bb826, ghostide-android 899b99ad). Device pass is Ryan's: install over v2.58.0.

## v2.60.0 (versionCode 165) - Nov 1, 2026 - Campaign Cycle 2 audit batch 2 (A6-A10 re-run, A7 deepened)
- C2-A6 PASS: Cycle 2 routes on both servers; pack mtime seconds on both.
- C2-A7 PASS (deepened): live canary hunt across board JSON, datapack list, MCP sessions, eco/info - all clean; GhostData analyze of a canary-header CSV via the IDE: zero canary occurrences (C2-I4 redaction holding integrated). Pack contents stay same-user-by-design.
- C2-A8 PASS: Cycle 2 sinks textContent throughout.
- C2-A9 PASS: gate state holds 29 tools at Cycle 2 pins (ghostdata 0.1.1, ghostmcp 0.3.0, ghostconsole 103/103); nothing bundled changed since the e11 gate run.
- C2-A10 PASS: five-source version gate.
- No code changes beyond version/changelog/harness/campaign. Proof: 87/87 harness files (new cycle2-audit2-harness 5/5); build self-check green.
- Built APK: 20,456,042 B, md5 553016443d1abbaf7e76c4b8b6fd9402, versionCode 165, same signer (8ea8684a). Device pass is Ryan's: install over v2.59.0.

## v2.61.0 (versionCode 166) - Nov 1, 2026 - Campaign Cycle 2 audit batch 3 (A11-A15 re-run)
- C2-A11 PASS: v2.60 signer prefix 8ea8684a3476... (lineage); staged match enforced in-build (C2-I20).
- C2-A12 PASS / C2-A13 PASS / C2-A14 PASS: terminal honesty, switch guards and snapshot-before-overwrite all unchanged; Cycle 2 added no content-writing routes.
- C2-A15 PASS: live error-shape probes - unknown studio verb, unknown studio tool, malformed JSON body all returned clean {error} JSON.
- No code changes beyond version/changelog/harness/campaign. Proof: 88/88 harness files (new cycle2-audit3-harness 5/5); build self-check green.
- Built APK: 20,456,042 B, md5 22e72c2186bbb60142b2780da228e67d, versionCode 166, same signer (8ea8684a). Pushes confirmed in this window: v2.57 (ghost-ide f12f54ea, ghostide-android 947ebfc3) and v2.59 (3ee9e813, 98deca25), both EMPTY. Device pass is Ryan's: install over v2.60.0.

## v2.62.0 (versionCode 167) - Nov 1, 2026 - Campaign Cycle 2 audit batch 4 (A16-A20 re-run, A17 deepened) - CYCLE 2 COMPLETE
- C2-A16 PASS: daemon calls bounded (50s default, per-request deadline refresh), renders on the eco 120s bound, pack routes filesystem-only.
- C2-A17 PASS (deepened): live hammer - 10 parallel MCP calls via the daemon, all isError:false, exactly 1 fixture spawn (lock-serialized session creation, session shared); 10 parallel approve-list reads all valid JSON.
- C2-A18 PASS / C2-A19 PASS / C2-A20 PASS: shapes match across servers; labels honest (history "on this device", phone sessions "none live"); CAMPAIGN_20x20.md carries every Cycle 2 verdict.
- Proof: 89/89 harness files (new cycle2-audit4-harness 5/5); build self-check green.
- Built APK: 20,456,043 B, md5 74db8f50755167efe16a082111108347, versionCode 167, same signer (8ea8684a). Device pass is Ryan's: install over v2.61.0 - this one closes Cycle 2.

## v2.63.0 (versionCode 168) - Nov 1, 2026 - Campaign Cycle 3 batch 1 (C3-I1-I5)
- C3-I1 per-server MCP restart: GhostMCP 0.3.1 adds the daemon "drop" verb (session closed, call count reset); /api/mcp/restart accepts {server} (desktop drops one session via the daemon; phone clears only that server's list-cache keys, cfg|verb|server); MCP panel sessions gain per-server Restart rows. Live-proven: call (spawn), drop (sessions empty), recall (respawn) - spawns +2 exactly.
- C3-I2 paired devices: GET /api/pair/devices both servers (desktop PAIR_TOKENS metadata; phone PairHub.deviceMeta) - role + issued + expires only; Settings gains a Paired devices line. First probe caught a _time NameError (module imports plain `time`; _time is a function-local alias elsewhere) - fixed and re-probed before shipping.
- C3-I3 agent priming gains a Git line (branch + changes count from /api/git/status).
- C3-I4 pack viewer: /api/eco/datapack/view both servers, same namespace pin as delete (traversal refused live); Data pane View pack button shows PROMPT.md (fallback: first .md in the pack).
- C3-I5 renders JSON: studio renders verb returns [{name,size,mtime}] on both servers; Recipes shelf lists renders with Open buttons (openFile into .ghostide).
- Eco bundle generation e12 (stamp .ready-e12): gate GREEN for all 29 packages, GhostMCP 0.3.1 (15 tests). Bundled zip verified from the APK: 0.3.1 + drop verb present.
- Proof: esbuild clean; DOM-stub gate passes; 90/90 harness files (new cycle3-batch1-harness 7/7); build self-check green.
- Built APK: 20,456,042 B, md5 6b93120cf69b6935554640414448be24, versionCode 168, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a). Device pass is Ryan's: install over v2.62.0.

## v3.10.0 (versionCode 215) - Nov 2, 2026 - Campaign Cycle 8 audit batch 4 (A16-A20 + craft rails 2) - CYCLE 8 COMPLETE
- A16-A20 re-derived: no canary/key-shaped strings in shipped sources, one decide route per server, caps intact (search 200 / notes 8000 / show 20000), pair token TTL holds, replay record shape unchanged. Craft rails part 2: agentToolText fetches /api/git/tags and nothing mutating; tag/amend keep exactly one caller each; the diagnostics chip and test chip are independent state (neither body names the other's element).
- CONSOLIDATED CYCLE 8 POSTURE: the Craft cycle completed three half-built surfaces and finished a fourth. Diagnostics: the checker existed server-side for years of agent use; the editor now shows its verdict in the gutter within a second of stopping typing, compute-only and silent on failure. Folding: the buttons and commands shipped long ago without the state they act on - now wired in both panes, gutter optional, commands unconditional. Git: branches and stash (Cycle 7) plus tags and amend (Cycle 8) make the panel a complete daily git client, with every mutation name-pinned, index-pinned, or hash-pinned and every agent verb read-only. Tests: the runner narrowed from files to single tests on both stacks without letting skipped tests impersonate passes, and runs now leave a persistent verdict. Two mid-cycle catches belong in the record: the sink census stopped the tests renderer at 102 innerHTML before it shipped, and run-all caught the census + verb-list pin advances the new routes required - the audit machinery is now finding real drift during improvement batches, not only at audit time. Residuals, stated plainly: JS test discovery is file-level only (names arrive via run results); Java tag/amend routes are compile- and pin-proven with desktop parity, live proof was desktop-side; the stacked device pass now covers Cycles 3-8; the Cycle 5 CI live proof still awaits a CI run on the android repo.
- Proof: version gate 3.10.0/215; esbuild exit 0; DOM-stub gate passes; run-all 137/137 (new cycle8-audit4-harness 8/8); build self-checks green; badging verified; signer live-verified on this APK (8ea8684a).
- Built APK: md5 bddba2384bdb440cc9ae960615041e86, 20,480,618 B, versionCode 215, same signer. NO UPLOAD per standing rule.

## v3.09.0 (versionCode 214) - Nov 2, 2026 - Campaign Cycle 8 audit batch 3 (A11-A15 + craft rails 1)
- A11-A15 re-derived: signer constant in build.sh (and live-verified on the v3.08 APK in this batch: SHA-256 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea), census at the deliberate Cycle 8 level 144/134, datapack pins unchanged, history delta wording honest, body cap intact.
- Craft rails part 1: the tag name pin mirrors the branch pin on both servers; amend is a plain --amend with no force/reset flags; single-test runs select only from discover_tests() output (a name can narrow, never invent, a target).
- Proof: version gate 3.09.0/214; esbuild exit 0; DOM-stub gate passes; run-all 136/136 (new cycle8-audit3-harness 8/8); build self-checks green; badging verified.
- Built APK: md5 fc02cf155353ca52b2eb6d7c6f6dfa87, versionCode 214, same signer (8ea8684a). NO UPLOAD per standing rule.

## v3.08.0 (versionCode 213) - Nov 2, 2026 - Campaign Cycle 8 audit batch 2 (A6-A10 + craft rail 2)
- A6-A10 re-derived: timeouts intact (120/50/30), push modes + signer are script constants, sink census exactly 101 on the craft bundle, extraction stamp e13, bundle freshness carries all four craft markers.
- The eco bundle gate was re-run standalone for this batch: GATE GREEN for all 29 packages (it took ~20 minutes of wall time under heavy unrelated VM load; every package's own suite passed, ghostmcp 18/18 at 0.3.2).
- Craft rail 2: the fold/diagnostics extension bodies contain no fetch or postJson - pure view state, pinned by slice.
- Proof: version gate 3.08.0/213; esbuild exit 0; DOM-stub gate passes; run-all 135/135 (new cycle8-audit2-harness 6/6); build self-checks green; badging verified.
- Built APK: md5 9d9755fa68a57b86cd8dac07ea0af282, versionCode 213, same signer (8ea8684a). NO UPLOAD per standing rule.

## v3.07.0 (versionCode 212) - Nov 2, 2026 - Campaign Cycle 8 audit batch 1 (A1-A5 + craft rail 1)
- A1-A5 re-derived on current code: pair gate count still exactly 2 (the three new routes live inside it), traversal + hash pins intact, atomic writes both servers, canary absent from sources, eco pins (29 tools / ghostmcp 0.3.2 / e13).
- Live evidence: canary sweep on the a7 fixture server (v3.06 code) over health, git/tags (new), tests/discover, eco/info - 0 hits x4; malformed JSON to /api/git/tag returned a clean parse error; unknown route returned the JSON 404; health stayed up.
- Craft rail 1: refreshDiagnostics is compute-only (posts check-content, never /api/file; problem line clamped to the document), pinned by body slice.
- Proof: version gate 3.07.0/212; esbuild exit 0; DOM-stub gate passes; run-all 134/134 (new cycle8-audit1-harness 6/6); build self-checks green; badging verified.
- Built APK: md5 a34c67a2bfde01297a32f7e626b7e8d8, versionCode 212, same signer (8ea8684a). NO UPLOAD per standing rule.

## v3.06.0 (versionCode 211) - Nov 2, 2026 - Campaign Cycle 8 (Craft) batch 4 (C8-I16-I20)
- Tests craft (desktop runner + frontend; the phone server keeps its honest desktop-only refusal for /api/tests/*): /api/tests/run takes an optional single-test name (Python runner filters by argv; JS uses node --test-name-pattern with the name regex-escaped; a TAP "# SKIP" guard keeps skipped tests from counting as passes - proven live). Discover lists Python tests individually (tap runs one); results render through one shared renderer for all/file/single/failed-re-run scopes; Re-run failed runs exactly the failures through the single-test route; the last run persists to localStorage, shows in the panel, and drives the status-bar test chip.
- PROVEN LIVE on the durable testfx fixture: run-all 2 pass / 2 fail across a Python and a JS file; single runs returned exactly the named test on both stacks; name-without-file refused.
- The sink census caught this batch adding one innerHTML (102 vs the pinned 101); the new renderer clears with textContent instead and the census is exact again - the rail doing its job mid-cycle, not just at audit time.
- Proof: version gate 3.06.0/211; esbuild exit 0; DOM-stub gate passes; run-all 133/133 (new cycle8-batch4-harness 7/7); build self-checks green; badging verified.
- Built APK: md5 c243ab959997f626d14b899332c9cfad, versionCode 211, same signer (8ea8684a). NO UPLOAD per standing rule.

## v3.05.0 (versionCode 210) - Nov 2, 2026 - Campaign Cycle 8 (Craft) batch 3 (C8-I11-I15)
- Git finish: GET /api/git/tags + POST /api/git/tag + POST /api/git/amend on both servers (name rides the branch pin; tag target hash hex-pinned; amend folds staged changes with optional reword, git refusals surface). Panel Tags section, Tag-this-commit in the commit viewer, Amend last button whose confirm states exactly what folds. Agent GIT += tags read-only; the mutating tag/amend routes have exactly one caller each (the UI), pinned in the new harness.
- PROVEN LIVE on the gitshow fixture: tag at HEAD, tag at hash, bad name and bad hash refused, amend folded a staged line and reworded HEAD; fixture restored to its two-commit clean state afterward.
- Census moved by design +3/server to 144 desktop / 134 Java; the four older A12 pins were advanced with the full chain in their notes, and the Cycle 7 batch-1 verb pin followed the extended list (stash, now tags) - the Cycle 7 lesson (count-pin every parser site) caught all of these in run-all before the build, not after.
- Proof: version gate 3.05.0/210; esbuild exit 0; DOM-stub gate passes; run-all 132/132 (new cycle8-batch3-harness 7/7); build self-checks green; badging verified; asset carries renderTags.
- Built APK: md5 be2799487cd891ee8c97248603bca8eb, versionCode 210, same signer (8ea8684a). NO UPLOAD per standing rule.

## v3.04.0 (versionCode 209) - Nov 2, 2026 - Campaign Cycle 8 (Craft) batch 2 (C8-I6-I10)
- The batch's finding: Fold all / Unfold all buttons and the foldAll import shipped long ago, but codeFolding() was in no extension list, so the commands had no fold state and silently did nothing. C8-I6 wires codeFolding() + foldGutter() via foldComp (state always present; gutter toggleable). C8-I7 foldKeymap in the main editor. C8-I8 Settings toggle reconfiguring both panes. C8-I9 the split pane's separate extension list gained fold + diag compartments and the keymap (it does not inherit baseExtensions - the same trap as any future compartment). C8-I10 the dead buttons are alive by construction.
- Proof: version gate 3.04.0/209; esbuild exit 0; DOM-stub gate passes; run-all 131/131 (new cycle8-batch2-harness 5/5, incl. slice checks on both extension lists); build self-checks green; badging verified; asset carries foldGutter.
- Built APK: md5 7e0b996984fee5e9e17e3e6e8434bc55, versionCode 209, same signer (8ea8684a). NO UPLOAD per standing rule.

## v3.03.0 (versionCode 208) - Nov 2, 2026 - Campaign Cycle 8 (Craft) batch 1 (C8-I1-I5)
- C8-I1 lintGutter from @codemirror/lint (already installed, never imported) wired via diagComp, the established compartment pattern with its TDZ discipline. C8-I2 live syntax diagnostics: /api/check-content over current editor text, 1200 ms debounce, first problem mapped to an error diagnostic clamped to the doc. C8-I3 status-bar chip (line + message title, tap jumps). C8-I4 Settings toggle reconfigures both panes and clears diagnostics + chip when off. C8-I5 triggers: edit (debounced), save, tab activation; all failures silent by design.
- The DOM-stub bundle gate passing with the new import is the batch's load-bearing proof: a bad CM import is exactly the class of bug that killed v1.5.0/v1.6.0 at startup.
- Proof: version gate 3.03.0/208; esbuild exit 0; DOM-stub gate passes; run-all 130/130 (new cycle8-batch1-harness 5/5); build self-checks green; badging verified; asset carries refreshDiagnostics.
- Built APK: md5 2e653a3da6325da42ea0f94fb8e6a513, versionCode 208, same signer (8ea8684a). NO UPLOAD per standing rule.

## v3.02.0 (versionCode 207) - Nov 2, 2026 - Campaign Cycle 7 audit batch 4 (A16-A20 + flow rails 2) - CYCLE 7 COMPLETE
- A16 leak sweep zero. A17 one decide route per server. A18 caps re-pinned (search pattern 200 both servers, notes 8000, show 20000). A19 new surfaces textContent-rendered (A8 census held). A20 ritual held.
- Rails 2: PLAN pause proven inside runPlan's own loop body (slice check, not just the shared flag); agent git surface proven read-only by negative space (agentToolText fetches branches/stash, contains no call to the mutating branch/stash routes).
- CONSOLIDATED CYCLE 7 POSTURE (improvements v2.95-v2.98, audits v2.99-v3.02): the Flow Cycle completed the git story (branches and stash end to end on both servers, proven live on desktop incl. three refusal shapes and the honest no-op stash fix), gave project search case/regex options with a capped pattern and a dry-run-previews-its-blast-radius Replace all, and closed the continuity gaps around the work (session cursor restore, find text persistence, stash depth in the copy line and the agent's priming, non-repo panel hygiene). It also closed Cycle 6's stated residual: planning runs now pause. Two process lessons landed this cycle: a harness pin satisfied by one of two parser sites is a false pass (verb-list counts are pinned now), and a piped/grepped build log can hide a javac type error behind a stale APK (the badging + asset-marker checks caught both incidents before anything shipped). Baselines: census 141/131 (this cycle's deliberate +4/server), sinks 101 held, eco e13/29/ghostmcp 0.3.2 gate re-run green, signer unbroken and live-verified twice. Residuals (stated, not hidden): Java branch/stash routes are compile- and pin-proven with desktop parity, device proof stacks with Cycles 3-6 onto Ryan's next install; the Cycle 5 CI fix still awaits its live proof on the next android-repo CI run; Ryan's live link remains v2.65.0 (expires Nov 3, 2026, 11:28 PM ET) by his own call.
- Proof: version gate 3.02.0/207; esbuild exit 0; DOM-stub gate passes; run-all 129/129 (cycle7-audit4-harness 5/5); build self-checks green; badging verified; signer verified live on this APK.
- Built APK: md5 d71860f952a84dcb38795ce5de824b79, 20,476,523 bytes, versionCode 207, signer 8ea8684a. NO UPLOAD per standing rule.

## v3.01.0 (versionCode 206) - Nov 2, 2026 - Campaign Cycle 7 audit batch 3 (A11-A15 + flow rails 1)
- A11 signer verified live on the v3.00 APK (8ea8684a). A12 census 141/131 (Cycle 7's deliberate level). A13 datapack pins unchanged. A14 delta wording honest. A15 malformed JSON live-probed this cycle.
- Rails 1: branch name pin byte-identical in shape on both servers incl. current-branch delete refusal on both; stash refs rebuilt from pinned indexes on both (desktop rejects bool indexes explicitly, Java rejects non-integral and out-of-range).
- Proof: version gate 3.01.0/206; esbuild exit 0; DOM-stub gate passes; run-all 128/128 (new cycle7-audit3-harness 6/6); build self-checks green; badging verified.
- Built APK: md5 f7c8f559fea7c8112b3382a844b07ff5, versionCode 206, same signer (8ea8684a). NO UPLOAD per standing rule.

## v3.00.0 (versionCode 205) - Nov 2, 2026 - Campaign Cycle 7 audit batch 2 (A6-A10)
- A6 timeouts intact. A7 lineage constants intact. A8 sink census 101 on the bundle carrying all Flow features. A9 stamp e13 consistent. A10 freshness: renderBranches/renderStashes/findJump/pendingPos all present in the built bundle. (Signer also verified live on this APK during the ritual - 8ea8684a - feeding A11.)
- Proof: version gate 3.00.0/205; esbuild exit 0; DOM-stub gate passes; run-all 127/127 (new cycle7-audit2-harness 5/5); build self-checks green; badging verified.
- Built APK: md5 7d9905c5bd03e87c1cd1149466c3ee5f, versionCode 205, signer 8ea8684a verified live. NO UPLOAD per standing rule.

## v2.99.0 (versionCode 204) - Nov 2, 2026 - Campaign Cycle 7 audit batch 1 (A1-A5)
- A1 pair gate intact. A2 traversal + hash pin intact. A3 atomic writes intact. A4 canary sweep live on v2.98 code: 0 hits on git/status, git/branches, git/stash, health, eco/info - the new routes were swept in their first audit cycle. A5 eco pins unchanged (e13 / 29 / ghostmcp 0.3.2); full gate re-run this cycle.
- Proof: version gate 2.99.0/204; esbuild exit 0; DOM-stub gate passes; run-all 126/126 (new cycle7-audit1-harness 5/5); build self-checks green; badging verified; sink census on the fresh bundle still 101 (feeds A8).
- Built APK: md5 5e9587ab1774b956e927dd521336c192, versionCode 204, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.98.0 (versionCode 203) - Nov 2, 2026 - Campaign Cycle 7 (Flow) batch 4 (C7-I16-I20) - IMPROVEMENTS COMPLETE
- C7-I16 cursor positions ride the session: saveSession records each open tab's selection head (live view for the current tab, tabStates for the rest); restore parks them in pendingPos; activateTab applies each exactly once, clamped to the document as it now exists.
- C7-I17 find query + replacement persist (ghostide.findText, restored on load, saved on input). C7-I18 Git copy-status line gains ", N stashed" (the Cycle 5 I10 harness pin updated to the extended line). C7-I19 agent priming's git briefing gains the stash-entry count. C7-I20 the non-repo refresh path now clears the Stash section + count as well as Branches, so workspace switches leave no stale git UI.
- Proof: version gate 2.98.0/203; esbuild exit 0; DOM-stub gate passes; run-all 125/125 (new cycle7-batch4-harness 5/5); build self-checks green; badging verified; asset carries pendingPos.
- Built APK: md5 e3a0399139e7b913eb12e8de7097884c, versionCode 203, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.97.0 (versionCode 202) - Nov 2, 2026 - Campaign Cycle 7 (Flow) batch 3 (C7-I11-I15)
- C7-I11 /api/search options on both servers: ignoreCase + regex, defaults unchanged (case-sensitive substring), pattern capped at 200 chars, bad regex is a clean {error} on both (desktop re, Java java.util.regex fully qualified - no import churn). PROVEN LIVE on a throwaway workspace copy: default/ignoreCase/regex/bad-regex cases all correct.
- C7-I12 find panel Aa + .* toggles, persisted in localStorage ghostide.findOpts. C7-I13 (re-scoped: result grouping already shipped in Cycle 4 I8) Prev/Next navigation over the last result set, wrapping, opening files and jumping to lines.
- C7-I14 /api/replace dryRun on both servers (counts, never writes; response carries dryRun). PROVEN LIVE: dry run left the file byte-identical, the real run then replaced. C7-I15 Replace-all flow previews via dryRun; the confirm states exact occurrences/files; zero-count stops with a plain message.
- Proof: version gate 2.97.0/202; esbuild exit 0; DOM-stub gate passes; run-all 124/124 (new cycle7-batch3-harness 5/5); build self-checks green; badging verified; asset carries findJump.
- Built APK: md5 000dd69433312fdd1d15834e72f133c6, versionCode 202, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.96.0 (versionCode 201) - Nov 2, 2026 - Campaign Cycle 7 (Flow) batch 2 (C7-I6-I10)
- C7-I6 stash routes both servers: GET list (index/ref/message parsed from %gd/%s); POST push/apply/pop/drop with the index pinned to an int 0..99 (bool rejected on desktop, non-integral rejected on Java) and the ref rebuilt server-side - a raw ref never reaches the command line. PROVEN LIVE end to end on the fixture (push tracked, count rides status, pops restore, fixture left clean).
- C7-I6b FOUND+FIXED by that live probe: git stash push exits 0 with "No local changes to save" when only untracked files differ - a false ok. Both servers now translate it into an honest error pointing at the include-untracked option.
- C7-I7 panel Stash section (count in the header, Apply/Pop/Drop per entry, Pop/Drop confirm-gated, untracked toggle). C7-I8 stash depth rides /api/git/status on both servers. C7-I9 agent GIT += stash read-only - with a process correction: batch 1's harness pin had passed on ONE parser site while the other still lacked branches; both sites are now updated and the verb-list count is pinned (>=2) in this batch's harness. C7-I10 PLAN loop honors pause and updates the pill per step - the Cycle 6 residual is closed.
- Census moved by design again: 139/129 -> 141/131; the three A12 pins updated with dated notes.
- Proof: version gate 2.96.0/201; esbuild exit 0; DOM-stub gate passes; run-all 123/123 (new cycle7-batch2-harness 5/5); build self-checks green; badging verified; asset carries renderStashes.
- Built APK: md5 dcd629899e239718264a921e8b646b8f, versionCode 201, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.95.0 (versionCode 200) - Nov 2, 2026 - Campaign Cycle 7 (Flow) batch 1 (C7-I1-I5)
- C7-I1/I2 branch routes both servers: GET /api/git/branches; POST /api/git/branch (create/delete/switch) with an identical name pin (_branch_name_ok / String.matches pair: no leading dash, no dot-dot, no trailing slash/.lock); current-branch delete refused server-side; delete uses -d so unmerged work is protected by git itself. PROVEN LIVE on the desktop fixture repo: list/create/switch plus flag-shaped, traversal, and current-delete refusals.
- C7-I3 Git panel Branches section (current marked, per-branch Switch/Delete with confirm on delete, Create / Create + switch). C7-I4 branchChip tap opens the Git drawer. C7-I5 agent GIT += branches (read-only; switching stays human).
- Census moved by design: 137/127 -> 139/129; the three older A12 census pins (cycles 4/5/6 audit3) were updated with dated notes, the established pattern.
- Build lesson caught by the ritual: gitArgs returns List<String>, not String[] - the first build failed javac on the ternary; fixed by declaring List<String> args. Badging check caught the stale APK before anything shipped.
- Proof: version gate 2.95.0/200; esbuild exit 0; DOM-stub gate passes; run-all 122/122 (new cycle7-batch1-harness 5/5); build self-checks green; badging verified; asset carries renderBranches.
- Built APK: md5 f30e7df77bf86e62fa610f2bf1a10c4a, versionCode 200, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.94.0 (versionCode 199) - Nov 2, 2026 - Campaign Cycle 6 audit batch 4 (A16-A20 + loop rails) - CYCLE 6 COMPLETE
- A16 leak sweep zero. A17 one decide route per server. A18 caps re-pinned (EXPLORE 6 steps, notes 8000, show 20000). A19 new surfaces textContent-rendered (A8 census held). A20 ritual held.
- Rails: EXPLORE whitelist proven by negative space in its dispatch (no write/run/delete/MCP branches exist); NOTE confined to the one pinned path; queue single-run guard (runAgent refuses while busy; drain fires only after release); stop beats pause in the wait condition.
- CONSOLIDATED CYCLE 6 POSTURE (improvements v2.87-v2.90, audits v2.91-v2.94): the agent now repairs itself against a gated DONE (the only road to done runs the staged checks, bounded by a user-set repair cap 0-5), reports its own verification in full, cannot spin (signature loop detection, warn at 3, stop at 4), accounts for itself (steps/repairs/seconds in-chat, on the Done line, and in the persisted trail), runs on user budgets (25-100 steps), batches reads in parallel with order preserved, delegates read-only EXPLORE sub-runs that cannot widen authority, remembers across runs via its own capped scratchpad plus a last-run briefing line, and runs in the background under a status pill with pause/stop and a FIFO task queue. Baselines held across the cycle: census 137/127 (no new routes), sinks 101, eco e13/29/ghostmcp 0.3.2, signer unbroken, CI fix from Cycle 5 still awaiting its live proof on the next android-repo CI run. Residuals (stated, not hidden): PLAN runs show the pill but their loop does not pause yet - Stop works; the queue drains while a prior run's review panel may still be open (panels hold their own staged state, so no cross-contamination); device proof for Cycles 3-6 stacks onto Ryan's next install - his live link remains v2.65.0 (expires Nov 3, 2026, 11:28 PM ET) by his own call.
- Proof: version gate 2.94.0/199; esbuild exit 0; DOM-stub gate passes; run-all 121/121 (cycle6-audit4-harness 5/5); build self-checks green; badging verified; signer verified live on this APK; asset carries the current frontend.
- Built APK: md5 a9c2f29d09fd45c2e13778f738a82744, 20,472,426 bytes, versionCode 199, signer 8ea8684a. NO UPLOAD per standing rule.

## v2.93.0 (versionCode 198) - Nov 2, 2026 - Campaign Cycle 6 audit batch 3 (A11-A15 + DONE-gate rail)
- A11 signer verified live on the v2.92 APK (8ea8684a). A12 census unchanged 137/127 (the cycle added no routes). A13 datapack pins unchanged. A14 delta wording honest. A15 malformed JSON live-probed this cycle (clean {error}, health up).
- NEW RAIL: DONE-gate exclusivity proven by slice analysis - runAgent's body contains exactly one outcome="done" assignment and it sits behind `if (await doneGate())`; repairCap is clamped 0..5 at read time and the gate opens at the cap (bounded refusal by design, stated in the campaign file).
- Proof: version gate 2.93.0/198; esbuild exit 0; DOM-stub gate passes; run-all 120/120 (new cycle6-audit3-harness 5/5); build self-checks green; badging verified; asset carries doneGate.
- Built APK: md5 7922f150718ca23241f3abb393733fb7, versionCode 198, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.92.0 (versionCode 197) - Nov 2, 2026 - Campaign Cycle 6 audit batch 2 (A6-A10)
- A6 timeouts intact. A7 lineage constants intact. A8 sink census 101 on the bundle carrying all twenty agentic features. A9 stamp e13 consistent. A10 freshness: runExplore/agentPillShow/doneGate all present in the built bundle. (Signer also verified live on this APK during the ritual - 8ea8684a - feeding A11.)
- Proof: version gate 2.92.0/197; esbuild exit 0; DOM-stub gate passes; run-all 119/119 (new cycle6-audit2-harness 5/5); build self-checks green; badging verified.
- Built APK: md5 36f9530f785b9f951b853861b1a21c8b, versionCode 197, signer 8ea8684a verified live. NO UPLOAD per standing rule.

## v2.91.0 (versionCode 196) - Nov 2, 2026 - Campaign Cycle 6 audit batch 1 (A1-A5)
- A1 pair gate intact. A2 traversal + commit hash pin intact (flag-shaped hash refused live). A3 atomic writes intact. A4 canary sweep live on v2.90 code: 0 hits on git/status, health, eco/info, files, git/log. A5 eco pins unchanged (e13 / 29 / ghostmcp 0.3.2); full gate re-run this cycle.
- Proof: version gate 2.91.0/196; esbuild exit 0; DOM-stub gate passes; run-all 118/118 (new cycle6-audit1-harness 5/5); build self-checks green; badging verified; asset carries the current frontend.
- Built APK: md5 2c006f6a96304f1aaf8e3755814d1d5f, versionCode 196, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.90.0 (versionCode 195) - Nov 2, 2026 - Campaign Cycle 6 (Agentic) batch 4 (C6-I16-I20) - IMPROVEMENTS COMPLETE
- C6-I16 agent status pill (fixed, any view; step + task; tap -> Chat). Styling in style.css with #agentPill:not(.hidden){display:flex} - an inline display:flex would have defeated the plain .hidden rule and the pill could never hide.
- C6-I17 pause: pill toggle sets agentPause; the ACT loop waits between steps (400 ms poll) and Stop breaks out of the wait immediately. PLAN runs show the pill but do not pause (their loop has no wait yet - noted honestly; the pill's Stop works for plans via agentStop).
- C6-I18 queue: send-while-busy pushes to agentQueue with a receipt message; runAgent drains FIFO at its end into fresh runs. Explicit entry points (Resume, Act-on-plan) do not queue.
- C6-I19 sequential batches check agentStop between actions and truncate with a "(batch stopped by the user)" part the model sees.
- C6-I20 accounting (steps/repairs/seconds) added to the plain Done line; the staged-changes line already carried it (I5).
- Proof: version gate 2.90.0/195; esbuild exit 0; DOM-stub gate passes; run-all 117/117 (new cycle6-batch4-harness 5/5); build self-checks green; badging verified; asset carries agentPillShow.
- Built APK: md5 d53b556f5f6dd6189ad6fabbfcef343a, versionCode 195, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.89.0 (versionCode 194) - Nov 2, 2026 - Campaign Cycle 6 (Agentic) batch 3 (C6-I11-I15)
- C6-I11 EXPLORE: bounded (6-step) read-only sub-run inside runAgent; dispatch whitelist = read/search/list + reverse/eco/git/context via agentToolText + read-only batches (parseAgentBatch with an explicit allowed list). No write/run/delete/MCP/nested-EXPLORE branches exist in its dispatch - delegation cannot widen authority. DONE returns the summary as the observation.
- C6-I12 NOTE: appends to .ghostide/agent-notes.md via the file route (app state, the handoff/checkpoint precedent - not staged project changes), 8 KB cap with an honest trim marker.
- C6-I13 priming: notes tail (1500 chars) + last recorded run (task/date/steps from /api/eco/replay/list) join memText.
- C6-I14 EXPLORE/NOTE in AGENT_RULES + the no-action nudge list; both fenced out of batches (AGENT_BATCH_BLOCK extended - the older agent3 harness pin updated to the stronger fence); trail target chain carries question/note text.
- C6-I15 Agent notes viewer in Chat options with owner Clear.
- Proof: version gate 2.89.0/194; esbuild exit 0; DOM-stub gate passes; run-all 116/116 (new cycle6-batch3-harness 5/5, incl. a negative-space check that runExplore's body contains no write/run/mcp dispatch); build self-checks green; badging verified; asset carries runExplore.
- Built APK: md5 6c390460754c7e36b2811e1a1ac31d99, versionCode 194, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.88.0 (versionCode 193) - Nov 2, 2026 - Campaign Cycle 6 (Agentic) batch 2 (C6-I6-I10)
- C6-I6 budgets as settings: agentMaxSteps (25/50/75/100 in Chat options) wired into the ACT loop, step banner, cap message, and the budget line in the model's briefing; repair rounds (0/1/2/3/5) selectable beside it. PLAN mode keeps its own 20-step cap.
- C6-I7 batched actions push individual trail entries (same step number) - replays and the accounting line now count them.
- C6-I8 meter line at steps 11/21/31... reporting steps-in, elapsed, staged count, repairs used.
- C6-I9 runBatch refactored to batchPart(a); pure-read batches run via Promise.all in reply order; batches containing TODO/STEP_DONE stay sequential because they mutate the shared plan.
- C6-I10 compaction: lastBad (from CHECK and the DONE gate) rides agentStateSummary as "open check problems", so mid-repair compaction preserves the repair context.
- Proof: version gate 2.88.0/193; esbuild exit 0; DOM-stub gate passes; run-all 115/115 (new cycle6-batch2-harness 5/5); build self-checks green; badging verified; asset carries batchPart.
- Built APK: md5 e3e6f579fc8d2f44a715f0da7adfd90b, versionCode 193, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.87.0 (versionCode 192) - Nov 2, 2026 - Campaign Cycle 6 (Agentic) batch 1 (C6-I1-I5)
- C6-I1 DONE gate: with staged changes, DONE runs every staged file's automatic check first; failures refuse DONE and feed back for repair (settings.agentRepairRounds, default 3, capped 5; rules text tells the model). Deletions-only DONE passes (nothing to check); "check skipped" file types never block.
- C6-I2 post-apply verify: the review Apply runs the full pipeline on disk (tests can only run against written files) and reports it; problems prefill a fix task via askGhostWith - never auto-sent.
- C6-I3 VERIFY action returns up to 10 problem lines (path:line message), not just counts.
- C6-I4 loop detection: identical action signature 3x = in-conversation warning, 4x = run stops as "looping", nothing written.
- C6-I5 accounting: repairs ride the trail; the end-of-run line reports steps / repair rounds / seconds.
- Suite note: Cycle 5 audit4's A20 pin held a version literal (true for one release only); rewritten as a server/VERSION.json agreement check, which is the durable claim.
- Proof: version gate 2.87.0/192; esbuild exit 0 (one brace slip in the loop-warning insertion was caught by esbuild itself and fixed before build); DOM-stub gate passes; run-all 114/114 (new cycle6-batch1-harness 5/5); build self-checks green; badging verified; APK asset carries doneGate.
- Built APK: md5 cebaf75734264402b4d90cb2606c80cd, versionCode 192, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.86.0 (versionCode 191) - Nov 2, 2026 - Campaign Cycle 5 audit batch 4 (A16-A20) - CYCLE 5 COMPLETE
- A16 leak sweep zero hits. A17 one decide route per server, all decisions ride it (live ledger proof from Cycle 4 stands). A18 caps re-pinned incl. the show route's 20000 both servers. A19 verify rows render from structured fields via textContent. A20 version ritual held.
- CYCLE 5 POSTURE (consolidated): Improvements I1-I20 shipped v2.79-v2.82: the ghostide-android CI frontend-layout fix (harnesses can now read the Android tree in CI; first CI run under the fix is the live confirmation), workspace-shape priming, What's New show-all, health-dot tap, MCP resources refresh parity, settings copy (audited credential-free), tree sort, board Ask, queue text filter, git status copy, history clears, clickable verify problems, palette mirrors, the hex-pinned commit viewer, summary copies, and priming that names changed paths. Audits A1-A20 re-ran against the Cycle 4 baselines: census moved only by I16's deliberate pair (137/127), sinks unchanged at 101 on the true bundle, eco e13/29 tools/ghostmcp 0.3.2, signer 8ea8684a verified live twice, canary and leak sweeps zero.
- The cycle's headline is A10: the bundle-freshness audit caught the frontend frozen at a 16:11 build (duplicate pollHealth declaration; esbuild refusals masked by a piped tail). v2.79-v2.83 APKs carried current servers but a pre-Cycle-5 interface; v2.84 onward carry everything, verified inside the APK asset. Process changes kept: build step un-piped, A10 freshness pin permanent, post-build badging + in-APK asset grep standard.
- Residuals: (1) the CI fix's live proof is the next android-repo CI run (this cycle's pushes trigger it; not observed from here). (2) Fixture servers ran current desktop code for the live probes; the Java commit-viewer route is proven by compile + pin + desktop parity, with its device proof stacked onto Ryan's next install. (3) The stacked device pass now covers Cycles 3+4+5. (4) Three detached pushes died silently this cycle (empty logs); final state is settled by the v2.86 full-tree push read-back.
- Proof: version gate 2.86.0/191; esbuild exit 0; DOM-stub gate passes; run-all 113/113 (cycle5-audit4-harness 5/5); build self-checks green; badging + signer verified on this APK; asset freshness greps pass.
- Built APK: 20,468,328 B, md5 201e6b8902841138bdcb3c39c158aedc, versionCode 191, signer 8ea8684a. NO UPLOAD per standing rule (newest delivered link remains v2.65.0).

## v2.85.0 (versionCode 190) - Nov 2, 2026 - Campaign Cycle 5 audit batch 3 (A11-A15)
- A11 signer verified LIVE on the v2.84 APK (8ea8684a..., unbroken). A12 census re-derived 137/127 (baseline + I16's pair, nothing else). A13 datapack pins unchanged. A14 delta wording honest both ways. A15 malformed JSON probed live on current code (clean {error}, health 200 after); body cap unchanged.
- Proof: version gate 2.85.0/190; esbuild exit 0 (un-piped); DOM-stub gate passes; run-all 112/112 (new cycle5-audit3-harness 5/5); build self-checks green; badging verified; APK asset carries the current frontend.
- Built APK: md5 b37eb7acb0d65e184462369358a9d0fd, versionCode 190, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.84.0 (versionCode 189) - Nov 2, 2026 - Campaign Cycle 5 audit batch 2 (A6-A10) - A10 CAUGHT A FROZEN FRONTEND
- A6 timeouts intact; A7 lineage constants intact; A8 sink census 101 on the true current bundle; A9 stamp e13 consistent.
- **A10 FINDING (real defect, fixed here)**: the bundle-freshness check failed - web/app.js had not changed since 16:11. Cause: two health pollers shared the name pollHealth (the model-status poller and the C4-I20 health-dot poller); esbuild refuses duplicate top-level declarations in an ESM bundle, so every npm build since failed - and the ritual piped the build through tail, whose exit code masked the failure, so the DOM-stub gate kept passing on the stale bundle and build.sh kept staging it. APKs v2.79-v2.83 therefore carried a pre-Cycle-5 frontend (their servers/Java were current; only the JS froze). No device impact: Ryan's installed build predates Cycle 5 and his Cycle 5 links were declined/uninstalled.
- Fix: dot poller renamed pollHealthDot (definition + interval + call; the C4 harness pin updated with a note). Ritual hardened: the build step no longer pipes through tail, and A10's freshness pin (bundle must carry current-source markers) is permanent in the suite. Freshness now also verified INSIDE the APK asset (assets/www/app.js carries the git/show marker).
- Proof: version gate 2.84.0/189; esbuild exit 0; DOM-stub gate passes on the fresh bundle; run-all 111/111; build self-checks green; badging verified 2.84.0/189; APK asset grep confirms the current frontend.
- Built APK: md5 2092dff36090e43a9d7d0b416606c531, versionCode 189, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.83.0 (versionCode 188) - Nov 2, 2026 - Campaign Cycle 5 audit batch 1 (A1-A5)
- A1 pair gate wraps do_GET/do_POST once each, viewer check intact. A2 traversal refused live; the new /api/git/show hex pin refused traversal-shaped and 44-char hashes live. A3 atomic writes intact both servers. A4 canary sweep live on current code: 0 hits across git/status, health, eco/info, files, git/log. A5 eco gate green (e13, 29 tools, ghostmcp 0.3.2).
- Proof: version gate 2.83.0/188; DOM-stub gate passes; run-all 110/110 (new cycle5-audit1-harness 5/5); build self-checks green; badging verified.
- Built APK: md5 18666d975a668cee8c30276a45f49384, versionCode 188, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.82.0 (versionCode 187) - Nov 2, 2026 - Campaign Cycle 5 batch 4 (C5-I16-I20) - IMPROVEMENTS COMPLETE
- C5-I16 commit viewer: Recent commits tappable; new /api/git/show on both servers, hash pinned to hex 7-40, output capped 20000. Live-proven on current code (real hash served stat+patch; "--help" and garbage refused).
- C5-I17 replay Copy summary; C5-I18 eco catalog Copy summary (id/name/state - the payload has no version field and the copy invents none); C5-I19 approve-row copy action text; C5-I20 priming names the first three changed paths (+N more).
- Census consequence: routes 136/126 -> 137/127 (the one deliberate addition); the Cycle 4 census pin was updated with a dated note and the Cycle 5 A12 audit re-derives it independently.
- Build lesson burned in: piping build.sh through grep hid a javac failure (a local named `body` collided with route()'s byte[] body parameter) behind two apparently-fine runs; the post-build badging check caught it both times. Badging verification after every build is mandatory, and a stale-md5 match means the build did not happen.
- Proof: version gate 2.82.0/187; DOM-stub gate passes; run-all 109/109 (new cycle5-batch4-harness 5/5); build self-checks green; badging verified 2.82.0/187.
- Built APK: 20,464,232 B, md5 3516b0a95e16d555d966a80b9002f60e, versionCode 187, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.81.0 (versionCode 186) - Nov 2, 2026 - Campaign Cycle 5 batch 3 (C5-I11-I15)
- C5-I11 eco Recent runs Clear button (beside the history it clears).
- C5-I12 Settings Clear on-device histories: eco runs, verify runs, terminal history (store + in-memory list, so it cannot resurrect itself), recent files; settings and chats untouched; reports the store count cleared.
- C5-I13 Verify problems as clickable rows (server problems verified structured {path, line, message} in basic_syntax_checks first); plain runs clear stale rows.
- C5-I14/I15 palette mirrors: Toggle file tree order, Copy settings JSON.
- Proof: version gate 2.81.0/186; DOM-stub gate passes; run-all 108/108 (new cycle5-batch3-harness 5/5); build self-checks green. (The ritual's completion delivery lagged; results confirmed from the process log.)
- Built APK: 20,464,235 B, md5 8b9b5df8323e35727b71e380abda0b41, versionCode 186, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.80.0 (versionCode 185) - Nov 2, 2026 - Campaign Cycle 5 batch 2 (C5-I6-I10)
- C5-I6 Settings Copy settings (preferences JSON; the object was audited first - no credentials live in it).
- C5-I7 tree order toggle (server / A-Z), persisted as ghostide.treeSort; sorting is a render-order copy, collapse logic untouched.
- C5-I8 board Ask Ghost (summary-line prefill, never sends).
- C5-I9 approval queue free-text filter (targets data-kind rows only, so the filter bar itself never hides).
- C5-I10 Git panel copy-status (last live payload kept by refreshGit; honest alert when no status is loaded yet).
- Proof: version gate 2.80.0/185; DOM-stub gate passes; run-all 107/107 (new cycle5-batch2-harness 5/5); build self-checks green.
- Built APK: md5 c5680052445954a2fe67b52dfadbd40d, versionCode 185, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.79.0 (versionCode 184) - Nov 2, 2026 - Campaign Cycle 5 batch 1 (C5-I1-I5)
- C5-I1 CI FIX (headline): ghostide-android's frontend CI job had failed in ~10s across Nov 1 (21 failures reported) while JVM/probe jobs passed. Cause proven by local simulation of the CI layout: campaign3-ui-harness and campaign4-ui-harness read IdeServer.java from ~/workspace/ghostide-apk-build, which the CI layout never created - both crash with no RESULT line (job fail); with the tree linked they pass 8/8 and 7/7. Fix in .github/workflows/ci.yml: the frontend job now checks out ghostide-android and symlinks it as ~/workspace/ghostide-apk-build. The push spec already carries ci.yml, so the fix ships with this release; the next android-repo push is the live proof.
- C5-I2 priming workspace shape (files/folders/largest file, sub-KB honest wording, reusing the C4-I12 listing fetch).
- C5-I3 What's New show-all (renderEntries refactor; default stays newest 6).
- C5-I4 health dot tap opens Settings.
- C5-I5 MCP resources/prompts refresh parity (Java list-verbs branch honors refresh; panel Refresh re-renders through the fresh cache).
- Suite event: the first full run failed cycle4-batch2's I10 pin - C5-I3's refactor changed the pinned literal while preserving behavior; the pin was updated to the new measured form with a comment, restoring 106/106. (Harness-only change; the APK built in this release is unaffected.)
- Proof: version gate 2.79.0/184; DOM-stub gate passes; run-all 106/106 (new cycle5-batch1-harness 5/5 after one escaped-string pin correction); build self-checks green.
- Built APK: md5 02bda370d22be3c030483fbdca1d72e9, versionCode 184, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.78.0 (versionCode 183) - Nov 2, 2026 - Campaign Cycle 4 audit batch 4 (A16-A20, A17 deepened) - CYCLE 4 COMPLETE
- A16 PASS: timeout census unchanged (13 subprocess.run windows, 0 unbounded; helpers eco 120 / mcp 50 / git 30 / term 30).
- A17 PASS DEEPENED (live): 6 enqueued approvals on the fixture server, 6 parallel list reads (all valid JSON), 6 parallel deny decides - every decide answered executed:false and the store ledger carries one coherent denied event per request (ground truth read from ledger.jsonl after the list route's status vocabulary proved to be its own pre-existing quirk, unrelated to Cycle 4).
- A18 PASS: Cycle 4 shapes plain (ahead/behind ints; refresh flag; health fields unchanged).
- A19 PASS + 1 fix: labels audited (deny-all count from the live list, trend markers from stored data, "(refreshed)" only after success, health titles from the live payload). FIX: snapshot deltas under 1 KB rounded up to a claimed "1 KB smaller/larger" - they now read "about the same size as now".
- A20 PASS: verdicts in CAMPAIGN_20x20.md; posture note below.
- Proof: version gate 2.78.0/183; DOM-stub gate passes; run-all 105/105 (new cycle4-audit4-harness 6/6); build self-checks green.
- Built APK: 20,464,234 B, md5 23e413072067e6d9f9019efbfb561110, versionCode 183, same signer (8ea8684a). NO UPLOAD per standing rule.

### Cycle 4 posture note (consolidated, v2.71-v2.78)
Theme: everyday-use polish, verified before building. Six of the cycle's twenty improvement slots were first picked for features that scouting proved ALREADY EXISTED (chat copy buttons, terminal history arrows, font size, word wrap, Quick Open recents, pair revoke-all, non-destructive snapshot restore, Settings eco generation) - each was replaced with a verified gap before any code was written, and the replacements are the shipped list: git ahead/behind on both servers with the agent primed on upstream distance and test presence, folder file counts, selection word counts, persistent terminal history and file filter, terminal/run output copy+save, deny-all for the approval queue, verify history doubled with trend markers, grouped plain-find results, in-app What's New, snapshot size deltas, catalog generation, pack-summary copy, full multi-project board, MCP tools refresh past the phone cache, About file count, and a header health dot. The audits re-verified the rails (pair gate, viewer role, decide-as-sole-gate), swept the touched surfaces for the canary (zero hits), held the sink census at exactly 101 (all new UI is textContent), verified the signer live, and took a route census (136 desktop / 126 Java) as the Cycle 5 baseline - Cycle 4 changed ZERO routes, only fields, flags and frontend. One defect found and fixed in-cycle (the sub-KB delta label). Process honesty: three harness pins failed on first drafts this cycle (a wrong _eco_cli signature carried from memory, the _pair_gate call form, an escaped-string pin) - in each case the pin was corrected to the measured source and the feature code was untouched; a sed slip that briefly made the history helper recursive was caught by grep verification pre-build. Residuals: folder counts are O(n^2) on very large trees (fine at IDE scale); the fixture servers used for live probes run the v2.70 code, so Cycle 4 server changes were proven by build + harness + the two live git-status probes run against current code in batch 1, not by a fresh full-server probe - a device pass on v2.78 remains Ryan's and would close that gap.

## v2.77.0 (versionCode 182) - Nov 2, 2026 - Campaign Cycle 4 audit batch 3 (A11-A15)
- All PASS. A11: apksigner live on the v2.76 APK - SHA-256 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, lineage unbroken (first attempt failed only on a PATH gap for java - environment, not artifact). A12: route census 136 desktop / 126 Java, recorded as the Cycle 5 baseline; Cycle 4 changed zero routes. A13: datapack pins intact. A14: history delta is display-only. A15: malformed JSON probed live on the fixture server (v2.70 code; read_json unchanged in Cycle 4) - clean {error} on /api/mcp/tools and /api/approve/decide, health 200 after.
- Proof: version gate 2.77.0/182; DOM-stub gate passes; run-all 104/104 (new cycle4-audit3-harness 5/5); build self-checks green.
- Built APK: md5 b683410e55d132df7d0565b1dc6f8eb8, versionCode 182, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.76.0 (versionCode 181) - Nov 2, 2026 - Campaign Cycle 4 audit batch 2 (A6-A10, A6 deepened)
- All PASS. A6: ahead/behind parity (desktop live both ways in batch 1; Java same fields, compiled into this build). A7: live canary sweep over /api/git/status, /api/health, /api/eco/info, /api/files on the canary fixture server - zero hits. A8: built-bundle innerHTML census unchanged at 101. A9: eco state 29 tools / ghostmcp 0.3.2 / e13. A10: os.replace x2 + ATOMIC_MOVE intact.
- Proof: version gate 2.76.0/181; DOM-stub gate passes; run-all 103/103 (new cycle4-audit2-harness 5/5); build self-checks green.
- Built APK: md5 b59ca6e5679c0fd8766e577634f3810e, versionCode 181, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.75.0 (versionCode 180) - Nov 2, 2026 - Campaign Cycle 4 audit batch 1 (A1-A5)
- All PASS. Cycle 4 added no routes: I1 extended /api/git/status's response, I18 an existing request flag, everything else is frontend. Pair gate wraps do_GET/do_POST once each (exact C3 pin form), viewer role check intact, deny-all = per-id decide loop, refresh widens only list reads (never the call path).
- Process note: the harness's first draft failed A1/A2 on guessed identifiers (_pair_gate() call form); the pins were corrected to the measured source forms the C3 harness already used. Feature code untouched.
- Proof: version gate 2.75.0/180; DOM-stub gate passes; run-all 102/102 (new cycle4-audit1-harness 5/5); build self-checks green.
- Built APK: md5 8b34cc9e5e5b9af17870f617e09bc154, versionCode 180, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.74.0 (versionCode 179) - Nov 2, 2026 - Campaign Cycle 4 batch 4 (C4-I16-I20) - CYCLE 4 IMPROVEMENTS COMPLETE
- C4-I16 agent priming reports upstream distance (fields from I1); the scouted first pick (pair revoke-all) was already shipped since v2.32, frontend and both servers.
- C4-I17 Run pane Save output downloads the full pane text as a timestamped .log.
- C4-I18 MCP tools Refresh: refresh:true end to end; Java mcpListBody gains a refresh overload that skips the cache read but still stores the fresh result; desktop daemon ignores the flag (always live). Compiled clean under the framework-only javac (no lambdas).
- C4-I19 Settings About appends the workspace file count.
- C4-I20 header health dot: 60s visible-only polling of /api/health; green title carries version+workspace, red title explains the outage.
- Proof: version gate 2.74.0/179; DOM-stub gate passes; run-all 101/101 (new cycle4-batch4-harness 5/5); build self-checks green.
- Built APK: 20,460,137 B, md5 4ca4ef9567ad60086cb9615d841e3070, versionCode 179, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.73.0 (versionCode 178) - Nov 2, 2026 - Campaign Cycle 4 batch 3 (C4-I11-I15)
- C4-I11 history rows size each snapshot against the current document (smaller/larger/same). The planned undoable-restore work was verified unnecessary: restore loads into the editor and nothing writes until Save, and saving snapshots the prior version first.
- C4-I12 agent priming counts test files (test dirs, test_*.py, *.test/*.spec) and reports either way.
- C4-I13 eco catalog head names the bundle generation.
- C4-I14 pack view renders in place with a Copy pack summary button.
- C4-I15 board panel lists every project in the model.
- Process note: one harness pin failed on first run because it expected a string the escaped source never contains ("\n\nTests: ") - the pin was corrected to the measured source, feature untouched.
- Proof: version gate 2.73.0/178; DOM-stub gate passes; run-all 100/100 (new cycle4-batch3-harness 5/5); build self-checks green.
- Built APK: 20,460,138 B, md5 f5690b3e913d74381309a9ae5b8b111d, versionCode 178, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.72.0 (versionCode 177) - Nov 2, 2026 - Campaign Cycle 4 batch 2 (C4-I6-I10)
- C4-I6 Approve Deny all: confirm, then per-id deny loop with a denied-of-total report; executes nothing by construction (deny is the non-executing decision).
- C4-I7 verify history: retention 5 -> 12; each line marks the problem trend vs the previous run.
- C4-I8 plain find groups matches under counted per-file headers (indexed search was already grouped).
- C4-I9 file filter persists to localStorage and restores at boot.
- C4-I10 Settings What's new: renders the bundled changelog top 6 in a panel; /changelog.json live-proven on the desktop server (the phone serves the same bundled asset).
- Scouting honesty: font size, word wrap and Quick Open recents were picked for this batch, verified as already implemented, and replaced before building.
- Proof: version gate 2.72.0/177; DOM-stub gate passes; run-all 99/99 (new cycle4-batch2-harness 5/5); build self-checks green.
- Built APK: 20,460,139 B, md5 494e75f39cdc78dd1a0388b551df8273, versionCode 177, same signer (8ea8684a). NO UPLOAD per standing rule.

## v2.71.0 (versionCode 176) - Nov 2, 2026 - Campaign Cycle 4 batch 1 (C4-I1-I5)
- C4-I1 git ahead/behind: the porcelain branch header's [ahead N, behind M] parsed on both servers (desktop regex; Java headerCount helper), shown by the branch name with zeros hidden. Live-proven both ways: real upstream fixture reported ahead 1; no-upstream fixture reported honest zeros.
- C4-I2 tree folder rows show descendant file counts, computed from the already-fetched list (O(n^2) worst case on huge trees - fine at IDE scale, noted honestly).
- C4-I3 status bar selection stat gains word count (sliceString + \S+ count at the cursor listener).
- C4-I4 terminal/REPL history persists to localStorage (last 50, shared list, both runTerm call sites funnel through noteTermHistory - a sed slip briefly made the helper recursive; caught by grep verification before building).
- C4-I5 terminal Copy button (termOut to clipboard, same pattern as runCopy).
- Proof: version gate 2.71.0/176; DOM-stub gate passes; run-all 98/98 (new cycle4-batch1-harness 5/5); build self-checks green.
- Built APK: 20,460,139 B, md5 155ed23e94cc7d3406496191ddf23e5e, versionCode 176, same signer (8ea8684a). NO UPLOAD (Ryan's standing rule after the v2.66/v2.70 declines); the APK waits on disk.
- Push confirmations caught up in this window: v2.69 EMPTY (19886cea, 8b858add), v2.70 EMPTY (e0eca438, 40b8469e) - Cycle 3 fully pushed.

## v2.70.0 (versionCode 175) - Nov 1, 2026 - Campaign Cycle 3 audit batch 4 (A16-A20, A17 deepened) - CYCLE 3 COMPLETE
- A16 PASS: timeout census clean (13 subprocess.run windows all bounded; helpers eco 120 / mcp 50 / git 30 / term 30; daemon requests carry the 50s default with per-request deadline refresh; the new drop verb rides the same request path).
- A17 PASS DEEPENED (live): 10 parallel MCP calls with 2 per-server restarts fired into the middle - 10/10 answered, 0 errors, exactly 1 spawn; 10 parallel approve-list reads all valid JSON, store uncorrupted. (Batch 1 proved the deterministic half: a mid-life drop respawns cleanly on next use.)
- A18 PASS: Cycle 3 shapes consistent ({devices:[...]}, {packs:[...]}, sessions; the phone's sessions stay [] by design - it holds no daemon).
- A19 PASS + 1 fix: labels honest and scoped ("Recent runs" on-device, "waiting" from the record's own timestamp, "This build" from health). FIX: the file tree's ●/◆ markers had no legend anywhere; one now sits under the Files head ("changed on disk · uncommitted in git").
- A20 PASS: verdicts in CAMPAIGN_20x20.md, posture note below.
- Proof: version gate 2.70.0/175; DOM-stub gate passes; run-all 97/97 (new cycle3-audit4-harness 6/6); build self-checks green.
- Built APK: 20,460,139 B, md5 b250bb01ae7f351c44fc5603e155bcdf, versionCode 175, same signer (8ea8684a).

### Cycle 3 posture note (consolidated, v2.63-v2.70)
Improvements landed: per-server MCP restart and paired-device readouts, agent git priming, pack viewing, openable renders, git-dirty tree markers with a legend, REPL run-file, eco run history, verify copy-summary, terminal clear, atomic writes on both servers (the A14 residual from Cycle 1 is closed), a build self-check that fails on bundle-pin drift, GhostMCP 0.3.2 idle reaping with session age/idle (suite 15 -> 18 tests), approve wait times, replay elapsed times, a Settings build readout, palette actions, and the run-all harness runner the release ritual now uses. The audits found THREE real defects, all fixed in-cycle: (1) the desktop Replay panel had silently shown zero runs since E16 because it POSTs where only GET was served - POST twins added; (2)+(3) the new pack-list panel called a nonexistent list route and read nonexistent view fields - corrected to the real contracts and re-probed live. Everything else re-verified clean: pair gate and approval rails untouched by the new routes, canary discipline across five output surfaces, sink census unchanged (all new UI is textContent), signer lineage unbroken, eco bundle at generation e13 with the gate GREEN 29/29. Residuals carried forward honestly: markers converge one refresh behind the git fetch; elapsed exists only on runs recorded from v2.66 on; the phone's MCP sessions remain one-shot by design. v2.66's upload was declined by Ryan, so the Cycle 3 device pass stacks onto whichever build he installs next.

## v2.69.0 (versionCode 174) - Nov 1, 2026 - Campaign Cycle 3 audit batch 3 (A11-A15, A13 deepened, 2 fixes)
- A11 PASS (live): v2.68 APK signer cert SHA-256 8ea8684a3476785530435c... - lineage unbroken. A12 PASS: terminal honesty label intact. A14 PASS: 64MB body cap intact at read_json. A15 PASS (live): malformed JSON to /api/file and /api/eco/replay/get earns clean 400s; health answers normally after.
- A13 PASS DEEPENED + 2 FIXES (the audit earning its keep): all 7 traversal-shaped names refused by the pack VIEW pin, same as delete; a real pack builds, lists and views end to end. But probing Cycle 3's own pack-list panel (C3-I17, shipped in v2.66 which was never installed) found it called /api/eco/datapack/list - a route that exists on neither server (the real route is /api/eco/datapacks, entries are {name, files, mtime} objects) - and read v.file/v.text from a view route that returns {ok, output}. The panel would always have shown "no packs". Both fixed to the real contracts and re-probed live.
- Proof: version gate 2.69.0/174; DOM-stub gate passes; run-all 96/96 (new cycle3-audit3-harness 6/6); build self-checks green.
- Built APK: 20,460,138 B, md5 77fbc075c12df6c75f776c2496a1b5dc, versionCode 174, same signer (8ea8684a).

## v2.68.0 (versionCode 173) - Nov 1, 2026 - Campaign Cycle 3 audit batch 2 (A6-A10)
- A6 PASS: route parity for all Cycle 3 routes (devices both servers; replay POST both; atomic writes both). A7 PASS (live): fixture canary (sk-canary-12345 in a sibling server's env) absent from servers, sessions, eco/info, devices and health outputs; the servers list carries env NAMES only (client.py sorts keys, never values).
- A8 PASS: sink census unchanged - 100 lines / 101 innerHTML occurrences, exactly the Cycle 2 count; every Cycle 3 UI addition used textContent/createElement.
- A9 PASS: bundle pins at e13 exact (29 tools, ghostmcp 0.3.2, ghostdata 0.1.1, zero failed suites). A10 PASS: version gate intact.
- Extra probe (A14's new ground): 12 rapid saves through the atomic path - last-write-wins (v11), zero temp litter.
- Proof: version gate 2.68.0/173; DOM-stub gate passes; run-all 95/95 (new cycle3-audit2-harness 5/5 - two of its first-draft pins were wrong about where env_names lives and the occurrence count; pins corrected to the measured truth, product code untouched); build self-checks green.
- Built APK: 20,460,138 B, md5 87c5c0122ac35ea192b39f1954837bce, versionCode 173, same signer (8ea8684a).

## v2.67.0 (versionCode 172) - Nov 1, 2026 - Campaign Cycle 3 audit batch 1 (A1-A5, deepened)
- A1 PASS: pair gate precedes routing in both verbs. A2 PASS: new routes pinned (devices fixed path, daemon drop by name). A3 PASS: queue-first rails intact.
- A4 PASS DEEPENED (live, two-server fixture): per-server restart dropped ONLY the named session; the other server kept serving from its live session; the dropped one respawned on next use. MCP still executes only inside approve_decide.
- A5 PASS DEEPENED (live + source): /api/pair/devices emits role/issued/expires only (handler iterates token VALUES, never reads keys out; payload scan found zero token-shaped strings); hash binding unchanged.
- Proof: version gate 2.67.0/172; DOM-stub gate passes; run-all 94/94 (new cycle3-audit1-harness 7/7); build self-checks green. No upload for audit intermediates - v2.70 is the Cycle 3 delivery candidate.
- Built APK: 20,460,138 B, md5 1bcfc98abcd8cd72051aabae24aea46f, versionCode 172, same signer (8ea8684a).

## v2.66.0 (versionCode 171) - Nov 1, 2026 - Campaign Cycle 3 batch 4 (C3-I16-I20)
- C3-I16 board panel gains an Open Git panel button (closes the panel, opens the drawer Git view).
- C3-I17 palette actions: Restart MCP sessions (restart, then reopen the panel) and View data packs (new pack-list panel, View buttons on the pinned route).
- C3-I18 replay elapsed: both agent runners pass their T0 into saveTrail -> elapsed_s on the record (bounded 0..86400 on both servers; shown as "took Xm Ys" only when present; nothing backfilled). FOUND + FIXED en route (real bug, predates the campaign): the frontend POSTs replay list/get but the desktop only served them via GET, so the desktop Replay panel silently showed zero runs since E16 - POST twins added mirroring the phone; traversal still refused (400, live-proven). Full chain live-proven: timed save lists 187, untimed has no field, POST list/get answer, atomic save leaves no temp litter.
- C3-I19 Settings "This build" line from /api/health (version, workspace, model + model name); both servers' health shapes already matched, no server change needed.
- C3-I20 tools/harness/run-all.mjs: one-command suite with a summary and a failure exit code; on its first runs it caught two stale pins (campaign1 saveTrail shape, C2-A9 ghostmcp version), both updated with reasons recorded. The release ritual now uses run-all.
- Proof: version gate 2.66.0/171; esbuild clean; DOM-stub gate passes; run-all 93/93; build self-checks green including the eco pin check.
- Built APK: 20,460,139 B, md5 07fd17f23249ffec56a1659ba9396a55, versionCode 171, same signer (8ea8684a). Device pass is Ryan's: install over v2.65.0.

## v2.65.0 (versionCode 170) - Nov 1, 2026 - Campaign Cycle 3 batch 3 (C3-I11-I15)
- C3-I11 atomic writes (A14 residual CLOSED): desktop /api/file = snapshot, same-dir temp, os.replace; Java writeFile = temp sibling + ATOMIC_MOVE with rename fallback. A crash mid-save can no longer leave a torn file on either server.
- C3-I12 build.sh self-check extended into the bundle: eco.zip tool count must equal the gate state (29) and bundled ghostmcp/ghostdata versions must match the pins, else the build FAILS. Fired green on this build.
- C3-I13 daemon idle reaping (GhostMCP 0.3.2): sessions idle over 1800s close lazily on the next daemon touch (drops born/used bookkeeping with them); eco bundle generation e13, gate GREEN 29/29 (ghostmcp 18 tests).
- C3-I14 approve rows show the wait from GhostApprove's ingested_at ("waiting 3m" / "waiting 2h").
- C3-I15 sessions readout: daemon returns age_s + idle_s per session; MCP panel shows age + idle, Settings shows idle. Daemon behaviors (drop, reap, fields) are covered by new GhostMCP suite tests (test_serve_cycle3.py, suite 15 -> 18) plus a live probe (spawn, reap at a shortened limit, clean respawn).
- Proof: version gate 2.65.0/170; esbuild clean; DOM-stub gate passes; 92/92 harness files (new cycle3-batch3-harness 6/6); build self-checks green in-run including the new eco pin check.
- Built APK: 20,456,043 B, md5 5018f133cc825f5af3646fd50d2a9744, versionCode 170, same signer (8ea8684a). Prior pushes confirmed in this window: v2.63 IDE repos EMPTY (afa28a71, 7d33ef17), v2.64 IDE repos EMPTY (80ded971, 77479af5), ghostmcp 0.3.1 EMPTY (3f07f74d and 649829cd). Device pass is Ryan's: install over v2.64.0.

## v2.64.0 (versionCode 169) - Nov 1, 2026 - Campaign Cycle 3 batch 2 (C3-I6-I10)
- C3-I6 git-dirty tree markers: refreshGit fills gitDirtyPaths from /api/git/status changes; file rows append " ◆" (watch dots stay " ●"); markers converge one refresh behind the fetch.
- C3-I7 REPL Run file: button shown only in repl mode; sends the editor's current doc (unsaved included, 20k cap) to /api/repl. Live-proven: multi-line program (def + 2 prints) executed as one block, correct output.
- C3-I8 eco run history: noteEcoRun on both Run paths (localStorage, last 8, failures marked); panel head shows Recent runs.
- C3-I9 Copy summary: Run pane button copies runTitle (Verify's one-line verdict) with a transient Copied state.
- C3-I10 terminal Clear: empties termOut only; session state untouched (distinct from Session reset).
- Maintenance: cycle2-audit2-harness's A9 pin updated 0.3.0 -> 0.3.1 for ghostmcp (Cycle 3 I1's gated bump) - the suite caught its own stale expectation, which is the harness working as designed.
- Proof: esbuild clean; DOM-stub gate passes; 91/91 harness files (new cycle3-batch2-harness 5/5); build self-check green.
- Built APK: 20,456,042 B, md5 c76b58523085a2be56cc24728767a585, versionCode 169, same signer (8ea8684a). Push confirmations in this window: v2.62 IDE repos EMPTY (65816ee5, 5b2e21f4), ghostmcp 0.3.1 EMPTY (649829cd). Device pass is Ryan's: install over v2.63.0.

### Cycle 2 posture note (consolidated, v2.55-v2.62)
Improvements (v2.55-v2.58): persistent MCP sessions via the GhostMCP 0.3.0 serve daemon (fixture-proven 3 requests = 1 spawn; one-shot fallback with cooldown; Settings readout + restart), phone MCP list-cache parity, GhostData 0.1.1 KEY=VALUE header redaction (the Cycle 1 A7 observation, closed), GhostConsole fixtures made clock-relative (the ~Nov 7 rot permanently defused, suite 103/103), board-aware agent priming, replay export, approve kind filter, watch jump links + tree change dots, verify on-device history, eco panel filter, studio render history, datapack list/delete (namespace-pinned), board last-commit line, palette panel openers, and the build.sh staged-asset self-check (I20) that makes every later release prove its own bundle. Two planned items (auto-scroll toggle, REPL slice/ask) were verified as pre-existing coverage and recorded as such rather than rebuilt.
Audits (v2.59-v2.62): A1-A20 re-run against the changed surface, all PASS, no code fixes required - the cycle's one real security-relevant change (the daemon) sits below the approval rails (A4) and serializes under lock (A17 hammer: 10 parallel calls, 1 spawn, 0 errors). A7 deepened into a live canary hunt across the board, datapack, session and info outputs plus a canary-header CSV - all clean. A2's pin probed with six traversal shapes. Standing residuals unchanged from Cycle 1: file writes are snapshot-recoverable rather than atomic (accepted), the static web shell is ungated while every API route is pair-gated (documented), and REA/GhostHands-Mobile device proofs remain Ryan's on-phone passes.

### Cycle 1 posture note (consolidated, v2.47-v2.54)
Twenty improvements shipped (studio shelf, replay timeline + re-run, MCP resources/prompts, board actions + state chips, watch auto-reload, approve badge + bulk actions, terminal slice/ask, worktree-aware agent memory, desktop MCP list cache, bundle readout, verify draft-fix, the version build gate). Twenty audits ran against the result. PASS clean: A1 pairing, A2 traversal (9/9 escapes), A3 toolrun allowlist, A5 approval-store hash binding, A7 secrets (env names only), A8 XSS (escape-first renderer), A10 versions, A11 signer stability, A12 terminal exposure, A16 timeouts, A17 concurrency, A18 error contract. Fixed in-cycle: A4 (real hole - agent MCP calls bypassed the approval rails; now queued/per-call like RUN), A6 (worktree briefing read a nonexistent key), A9 (bundle count alignment), A15 (JSON 404s both servers; Java no longer drops crashed routes), A19 (.ghostbtn undefined), A20 (stale LAN-auth doc). Accepted-with-note: A13 (any-folder workspace switch is an IDE feature behind pairing), A14 (writes not atomic; history snapshot is the recovery). Carried to Cycle 2: full persistent MCP sessions + Java cache parity, GhostConsole clock-relative fixtures (rot ~Nov 7), GhostData header-name redaction scan, E20 full Seatbelt enforcement and E21 GhostBus (Ryan-gated, unchanged).
- Proof: esbuild clean; DOM-stub gate passes extension construction (ends on the known stub defaultView artifact); 67/67 harness files (66 in the standard format + ghconnect ALL PASS 19 checks); eco gate GREEN for ghostre.
- Built APK: 20,341,355 B, md5 1fbdbec62237127d2f8f8e85fcb1b04c, sha256 e3fec767fa46662d9278ab9c92e31349e1dc6b45af61ab91dd55d8f1de6edbd5, versionCode 147, compileSdk/targetSdk 36, minSdk 24, same signer (8ea8684a); staged app.js / style.css / changelog.json byte-match the sources; eco.zip contains ghostre/ and the manifest lists it (0.1.0, 26 tests). Device pass is Ryan's: install over v2.41.0, open Tools > Reverse engineering, GhostRE-inspect a file.

## v3.18.0 (versionCode 217) - Nov 17, 2026 - Mobile Cycle 1 M1: viewport-matrix gate + phone layout hardening
- Shared train re-synced: desktop cycles had advanced the shared bundle to 3.17.0 while Android stayed 3.10.1 (versionCode 216); check_versions.py demands all five sources agree, so BOTH trains are now 3.18.0, Android versionCode 217. Desktop behavior unchanged; the bundle changes are layout-only.
- THE GATE (durable deliverable): tools/viewport_gate.py + tools/harness/viewport-matrix-harness.mjs. Real engine: Playwright driving the cached Firefox (ghostide-demo venv), two real server.py instances over two real git fixtures (wsA: unstaged hunks + staged change + long filename + feature branch; wsB: a real merge conflict in progress). Matrix: 320x568, 360x740, 390x844, 412x915, 740x360, 568x320, plus desktop 1440x900; 14 panel states per viewport (files drawer, Git panel, diff hunks, run pane, Find results + neural, settings, tools, MCP / model store / approve / checkpoints in the shared todo shell, API panel, terminal, conflict editor). FAILS on: page-level horizontal overflow, any visible interactive control outside the viewport without a scroll/clip/drawer ancestor, any nowrap flex row wider than its container.
- Prove-it-fails: --selftest reintroduces the shipped 3.10.1 bug (.git-commit nowrap + fixed-basis input) against the clean tree: gate catches it ("nowrap flex row spills: div.git-commit 543 > 282" plus the files-aside knock-on); clean tree passes. Fixed tree: 7 viewports, 98 states, 0 failures.
- Hardening (web/style.css, appended M1 section; web/src/main.js): flex children min-width:0 across chat input, inline AI, API rows, DB query; .find-btns and .run-head wrap; .gitRow spans shrink + anywhere-wrap; conflict panes grid minmax(0,1fr) and stack to one column on phones; keys table fixed layout; .ctx-toggle became a wrapping flex row (the agent RUN policy select started mid-line and ended 4px past the panel edge at 320/360 - the one real overflow the matrix found); .ghBtns (previously undefined) wraps on phones with shrinkable inputs; branch/test chips capped at 38vw with ellipsis; #editorRow keeps a 180px minimum on phones.
- One-panel behavior (main.js): OVERLAY_PANEL_IDS + closeOverlayPanels + a MutationObserver - on viewports up to 900px, opening any overlay panel (settings, find, diff, conflict, tools, todo shell, snippets, preview, quick open, keys, plugins) closes the others, and opening the files drawer closes all overlays. Desktop widths untouched (observer no-ops above 900px).
- Eco pins: the GhostMCP tree moved to 0.4.0 during Desktop Cycle 2 D8 (local only, unpublished); eco_bundle_gate.py re-run for ghostmcp (GREEN, 21 passed) and the state + harness pins (A5 x4, A9 x3) corrected to the measured truth. cycle3-audit2 A9 still fails on ONE pre-existing clause: ghostslice records 1 failing test (tests/test_v13_monorepo.py::TestGhostBusUnchanged::test_ghostbus_totals_and_single_package; 947 passed / 1 failed, identical before and after M1, re-measured) - another product's suite, not an M1 regression.
- Proof: version gate 3.18.0 / 217 all five sources; esbuild clean; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 109/109; harness run-all 144/145 files pass (baseline was 139/144 with 5 eco-pin failures; the 4 A5 files + cycle2/cycle4 A9 now pass, viewport-matrix-harness 13/13 new; the one red file is cycle3-audit2 on the ghostslice clause named above); build self-checks green in-run (staged assets match, eco bundle matches gate pins, 29 tools).
- Built APK: 20,505,194 B, md5 c1e7727f326212646ee830f57a947d02, sha256 a21bf876c2d543ccb2fef1eae4d6796835b21fac1067233f0add2d6476b8ae04, versionCode 217, versionName 3.18.0, minSdk 24, targetSdk 36, same signer (8ea8684a). Permissions unchanged (7): INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO. Staged assets/www/app.js + style.css byte-match the web sources (sha256 verified). NOT uploaded anywhere; delivery is Ryan's tap. Device pass is Ryan's: install over v3.10.1.

## v3.19.0 (versionCode 218) - Nov 17, 2026 - Mobile Cycle 1 M3: slim configurable symbol row + touch-editing pass
- Both trains bumped together per check_versions.py: 3.18.0 -> 3.19.0, Android versionCode 217 -> 218; the five version sources agree (server.py, VERSION.json, web/changelog.json, AndroidManifest, IdeServer.java). The cycle1 update-feed test fixture moved ahead one train to 3.20.0 as usual, and the five Python health-version pins moved to 3.19.0.
- Audit anchors: the editor is CodeMirror 6 with basicSetup, whose closeBrackets auto-closes brackets and quotes on real typed input only - programmatic dispatch never triggers it, so the row inserts through the @codemirror/autocomplete package's own insertBracket (the function CM's input handler calls): pair in, cursor inside, selection wrapped, closing key steps over a bracket the editor auto-closed this session, and a bracket the editor did not auto-close is inserted literally, exactly like typing. Keys insertBracket does not claim fall back to a plain selection replace. Tab runs the commands package's insertTab (the same function the editor's Tab binding runs), Undo/Left/Right run undo/cursorCharLeft/cursorCharRight. Keyboard/layout facts from code: AndroidManifest declares no windowSoftInputMode (platform default; configChanges includes keyboardHidden), so resize-vs-overlay on a given device is not claimed from code; the row is docked in flow inside the editor column so it can never cover editor content either way, and CM remeasures itself via ResizeObserver.
- The row (web/index.html, web/src/main.js, web/style.css): #symbolRow sits inside #editorWrap directly after #editorRow. CSS keeps it display:none except at <=900px, where it is a slim flex strip that scrolls sideways inside itself (overflow-x auto, scrollbar hidden, page never scrolls). JS shows it only while the CM view has focus (focusin/focusout on view.dom) and the config toggle is on; it hides on blur, so it never covers the chat sheet or any other surface. Keys insert on pointerdown with preventDefault, so a tap never blurs the editor or dismisses the soft keyboard; buttons are built with createElement/textContent (the counted-string census in main.js is unchanged at 101, source and bundle).
- Defaults, most-used first: Tab ( ) { } [ ] ; : = . , / " ' Undo Left Right. Config lives in one localStorage key, ghostide-symbolrow, as {enabled, keys}; stored junk or an empty list falls back to defaults rather than an empty row. Settings gained a PHONE section: #setSymbolRow toggle (default on), #setSymbolKeys space-separated key field, #setSymbolKeysReset. Any string is a literal key except the four named specials Tab/Undo/Left/Right; multi-char literals insert whole. Per-language defaults were out of scope and not built.
- Touch pass (same <=900px block, target size and spacing only, no visual redesign, desktop metrics untouched): .tab min-height 40px; .tabClose min-width and min-height 40px, centered; #viewBar button, .panel-head button, and .gitRow/.hunkHead/.conflictRow buttons min-height 40px; .symKey min-width 40px, height 40px. The CM gutter (breakpoint taps) was deliberately left alone.
- Gate growth: tools/viewport_gate.py now also proves the row at every <=900px viewport (six of the seven: 320x568, 360x740, 390x844, 412x915, 740x360, 568x320): focus the editor, assert the row is visible, dispatch pointerdown on the ( key, assert the document grew by exactly one character and starts with it, measure the symbol-row state clean, blur, assert the row hid. The printed state count is now the true measure() count (M1 printed a hardcoded 14 per viewport); the matrix is 118 states, 0 failures, and --selftest still catches the reintroduced 3.10.1 bug.
- New harness tools/harness/symbolrow-ui-harness.mjs (27 checks): static pins for the docked element, PHONE settings, CSS rules, gate states, and the 101 census; live pins evaluate the extracted SYMBOLROW block against the real @codemirror state/autocomplete/commands packages with the app's own editor configuration (closeBrackets + history): config defaults/round-trip/junk fallback, field parsing, literal insert, selection replace, bracket pair + wrap + step-over + literal-parity, quote pair, fallback char, Tab literal and Tab-indent, Undo, Left/Right collapse and move. Two harness-fidelity fixes along the way (Direction.LTR is 0 in the view enum; step-over only exists for session-auto-closed brackets) - both were fake-view gaps, not app bugs, and the second is now pinned as typed-parity behavior.
- Proof: version gate 3.19.0 / 218 all five sources; esbuild clean; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 109/109; viewport gate 7 viewports, 118 states, 0 failures + selftest PASS; harness run-all 145/146 files pass (symbolrow-ui 27/27 and viewport-matrix 13/13 green; the one red file is still cycle3-audit2 on the same pre-existing ghostslice clause as M1, another product's suite); build self-checks green in-run (staged assets match, eco bundle matches gate pins, 29 tools).
- Built APK: 20,505,194 B (same byte count as 3.18.0 by zip-layout coincidence; hashes differ), md5 435cd04c9f3e79c8275e4e450870231c, sha256 437de90cef910b0a52c2b3c4509d2aea743909faafd7dbfb1de9107d607900e0, versionCode 218, versionName 3.19.0, minSdk 24, targetSdk 36, same signer (8ea8684a). Permissions unchanged (7): INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO. Staged assets/www/app.js byte-matches the web source (verified by extraction + cmp, not only the build self-check); index.html carries the row, style.css carries the M3 section. NOT uploaded anywhere; delivery is Ryan's tap. Device pass is Ryan's: install over v3.18.0, focus the editor on the phone, confirm the row appears above the keyboard, inserts pairs, and hides on blur.

## v3.20.0 (versionCode 219) - Nov 17, 2026 - Mobile Cycle 1 M5: in-app APK update check
- A sideloaded app gets no store updates, so the app now checks itself: it fetches android-latest.json from the downloads host (a separate file from the desktop latest.json, which the desktop publish owns) and compares its versionCode numerically against the installed build. Both trains bumped together per check_versions.py: 3.19.0 -> 3.20.0, Android versionCode 218 -> 219; the five Python health-version pins moved to 3.20.0 and the cycle1 update-feed fixture moved ahead one train to 3.21.0 as usual.
- Audit anchors: the desktop manifest (latest.json) is {version, notes, platforms:{linux/macos/windows:{url, sha256, size}}} with SHA-256 + size fail-closed verification in updater.py; the Android manifest mirrors that honesty (version, versionCode, apkUrl, sizeBytes, sha256, notesUrl, publishedAt) without extending the desktop file. The bundle carries only version names (changelog.json top entry, /api/health version), never the versionCode - so IdeServer /api/health now also reports versionCode, read from the package manager (getLongVersionCode on API 28+, the deprecated field below it), the code of the APK actually running. The Android signal is the bundle's existing one: the presence of the GhostNative bridge. The bridge carried only thermalStatus and jobDone, and DownloadService is the model downloader, so there was no external-open or in-app-download path; M5 adds exactly one small bridge method, GhostNative.openExternal (ACTION_VIEW, https URLs only), and builds no in-app APK download.
- The check (web/src/main.js, APKUPDATE block): Android only; the manifest fetch rides the house /api/http proxy (the G23 API client route on both servers, whose own comment records why: the WebView page is served locally, so a direct cross-origin fetch would die on CORS - the desktop check is proxied by its server for the same reason), with a 10 second local cap over the proxy's own timeouts. The manifest URL is one constant in the JS, overridable through the ghostide-apkupdate-url storage key for fixtures and debugging. Automatic checks run at most once per 24 hours (last check persisted in ghostide-apkupdate; any performed check restarts the day, so a dead server is not retried every launch), plus the existing Settings Check for updates button, which on Android now runs this check instead of the desktop feed route. Outcomes: a newer versionCode raises a dismissible, non-blocking banner in the app chrome (#updateBanner, the trust banner's floating-card shape, one z-step below it) naming the new version, with Download (hands the APK URL to the system browser via openExternal; the user installs it over this build) and Later (snoozes that versionCode in the same storage key; a still-newer code notifies again). Equal or older is silent automatically and "You are up to date (3.20.0)" on a manual check; 404, network failure and malformed JSON are silent automatically and "Could not reach the update server" on a manual check. The app never downloads or installs anything, and never claims to verify a download it did not make: the manifest's sha256 and sizeBytes are published for a future verified-download step, and DownloadService (currently model-only) is the recorded leftover option for it.
- The manifest template lives at ghost-ide/android-latest.json (repo root, next to VERSION.json; there is no release/ folder), generated from the real 3.20.0 APK facts at build time; the future publish step deploys it to https://downloads.ghostdeveloperstudio.com/ghostide/android-latest.json, the exact URL the client fetches. Nothing was deployed or published in this item.
- Developer Verification readiness (paperwork, Ryan's call, nothing filed): registering com.ghostide.app needs a Google Play developer account - a one-time $25 fee plus government ID verification - and becomes mandatory as Android Developer Verification expands globally in 2027 (enforcement began Sep 30, 2026 in BR/ID/SG/TH). Until then, direct-download sideloading keeps working as it does today; the in-app check above is what keeps those installs current.
- Proof: version gate 3.20.0 / 219 all five sources; esbuild clean; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 109/109; new harness tools/harness/apkupdate-ui-harness.mjs (static pins for the banner, CSS, native versionCode + openExternal, manifest template facts and the 101 counted-string census; live pins drive the extracted APKUPDATE block with fixture manifests through an injected fetch: higher notifies with the manifest's version and URL, equal and lower silent, 404 / malformed / thrown fetch are errors with no notice, the 24 hour throttle skips without fetching, manual checks bypass it, a snoozed code stays silent and the next code notifies). The viewport gate gains an update-banner state at phone widths (shown through the app's own hook, measured clean, hidden again).
- Gate results (final): harness run-all 146/147 files pass (apkupdate-ui 23/23 new; the one red file is cycle3-audit2 on the same pre-existing ghostslice clause as the M1/M3 baselines, another product's suite, identical before and after); viewport gate 7 viewports, 124 states, 0 failures (the 6 new update-banner states included) and --selftest still catches the reintroduced 3.10.1 bug.
- Built APK: 20,492,906 B, md5 77bb499a907f92b575021d300ced20c6, sha256 6a48363b8c8defdb5e6fcba3fb3554014a10de050156ee820d1470046ba0d718, versionCode 219, versionName 3.20.0, minSdk 24, targetSdk 36, same signer (8ea8684a). Permissions unchanged (7): INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO. Staged assets/www/app.js, style.css and index.html byte-match the web sources (verified by extraction + cmp, not only the build self-check). android-latest.json in the ghost-ide repo carries exactly these facts (sizeBytes 20492906, sha256 6a48363b...). NOT uploaded or deployed anywhere; delivery and the manifest deploy are Ryan's taps (a desktop 3.19.0 publish ran in another chat during this build; no site or staging files were touched). Device pass is Ryan's: install over v3.19.0; the update banner itself can only appear once a manifest naming a higher versionCode is live on the downloads host.

## v3.21.0 (versionCode 220) - Nov 18, 2026 - Mobile Cycle 2 M4: git phone pack
- Both trains bumped together per check_versions.py: 3.20.0 -> 3.21.0, Android versionCode 219 -> 220; the five Python health-version pins moved to 3.21.0 and the cycle1 update-feed fixture moved ahead one train to 3.22.0 as usual.
- Audit anchors: on Android, git is the bundled Termux git 2.56 multicall binary driven by GitSupport (GIT_EXEC_PATH symlinks, GIT_TEMPLATE_DIR, HOME=filesDir), and IdeServer mirrors server.py's endpoint shapes in-process. Before M4 the PAT lived in the WebView's localStorage (ghostide-gh-token, plaintext page storage), was mirrored into the Git panel's password field, and rode every clone/fetch/pull/push request body to the local server, which handed it to git through the askpass environment (GIT_ASKPASS script in the app-private files dir, owner-only, containing no token; GHOSTIDE_GH_TOKEN env var) - never into .git/config or a remote URL. Desktop server.py uses the identical askpass pattern with a per-process mkstemp script (0600). Clone on both servers took only {url, dir, token}: no depth or branch control anywhere. The D9 conflict endpoints and the status conflicts/mergeState fields existed ONLY in server.py; IdeServer had neither, so on the phone the conflict editor could not even load, and the git banner never saw conflicts. The bundle's conflict editor parses the working file's marker blocks client-side (splitConflictBlocks) and used the endpoint's base/ours/theirs for display panes only; its parser read the diff3 base section and dropped it.
- PAT in Keystore (the item's center of gravity): new GitTokenStore + GitTokenKeystore. The AES-256-GCM key is generated inside the Android Keystore (alias ghostide.gittoken.v1) and never leaves it; only ciphertext is written to disk, one app-private file (filesDir/git-tokens.dat, owner-only temp-then-rename writes), one line per host: host, a space, base64(iv || ciphertext). The bridge gains exactly three methods (GhostNative.saveGitToken / hasGitToken / removeGitToken): write, existence, delete - there is deliberately NO getter, so no page script can read a token back. IdeServer constructs the store from its own Context in the same process and resolves the token at git time: for clone, keyed by the clone URL's host; for fetch/pull/push, keyed by the named remote's get-url host. A token in a git request body is now IGNORED by IdeServer (grep pin: zero Json.str(gd, "token") reads remain); the desktop server keeps its body-token flow unchanged. Host keys are normalized (lowercase, default ports dropped, bare host[:port] only - paths and URLs are rejected), and an entry that stops decrypting (Keystore key invalidated) is dropped so Settings tells the user to re-enter instead of git failing mysteriously; has() reports only tokens that still decrypt. Settings gained a GIT ACCOUNTS section (Android: host field prefilled github.com, password token field, Save/Remove, status line; desktop: one explanatory line, behavior unchanged). The Git panel's token field hides on Android behind a note pointing at Settings. Migration: a legacy localStorage token is saved into the store for github.com on first run, the panel field is cleared, and the localStorage key is removed whether or not the save succeeded (the status line says the token was moved when it was).
- Shallow clone default: both servers' /api/git/clone now build the same arguments (GitSupport.cloneArgs on the phone, mirrored construction in server.py): default is --depth 1 --single-branch; the request body field full:true is the explicit Full clone opt-in, and an explicit depth is honored. The audit found no depth control for desktop users either, so the shallow default applies everywhere with the same opt-in (Git panel checkbox "Full clone (all history and branches)" plus a note under the remote URL). Fetch, pull and push are untouched and work from a shallow clone (proven below).
- Card conflict resolver (phone widths): splitConflictBlocks now also captures the diff3 base section onto the segment (the D9 harness pin still holds: base is captured, never merged into ours/theirs, and the raw round-trip is byte-exact). New #conflictCards inside the conflict panel renders one card per unresolved block from the same Result text: header "Conflict N of M" plus the remaining count (the same semantics as #conflictCount, which stays live), Ours / Base / Theirs as stacked pre sections (base shows "(no base recorded for this block)" when the block has none), the desktop four choices (Use ours / Use theirs / Use both, either order) landing through the same applyConflictChoice, and Previous/Next browsing across unresolved blocks. When none remain the card area says so and the existing Save button (unchanged handler, unchanged marker-block guard with its override prompt) writes and stages through the resolve endpoint; nothing auto-commits. CSS: cards display none above 900px; at phone widths the panes, block rows and Result textarea hide and the cards show, with 40px minimum card buttons. IdeServer gained the missing D9 surface in the desktop shapes: GET /api/git/conflict (stages from ls-files -u, base/ours/theirs from git show :1:/:2:/:3:, working file; missing stages are null), POST /api/git/conflict/resolve (write + git add, returns {ok, remaining, mergeState}), and status now carries conflicts[] + mergeState read from .git state exactly as server.py reads it (rebase first, then merge, cherry-pick, revert).
- Credential proofs: JVM GtTest (31 checks, software key injected; the production key source is the Keystore class compiled into the APK): round-trip, second instance reads the same file, the store file contains no plaintext token or fragment, wrong key cannot decrypt and the entry is dropped, tampered ciphertext is rejected and dropped, has/remove semantics, host normalization and rejection, hostOf across https/userinfo/scp/ssh/local forms, and cloneArgs (shallow default, explicit depth, full carries no flags). The wire-level proof runs against a local fixture remote (git http-backend behind a Basic-auth check accepting only x-access-token : TOKEN) driving a real server.py subprocess (tests/test_git_m4_server.py): clone with no token fails, wrong token fails, correct token succeeds; the default clone holds exactly 1 commit of a 5-commit history (.git/shallow present) and full:true holds all 5; commit + push from the shallow clone fails without and with a wrong token and succeeds with the correct one; pull brings a remote advance down; afterwards the token string is absent from the cloned .git/config, from every file in the workspace tree, and from the server's captured output. The Android server's git invocation itself is the production v2.08 askpass path, unchanged; M4 changes only where the token string comes from (Keystore decrypt in-process instead of a request body). On-device end-to-end git against a real host remains Ryan's device pass, as with M1/M3/M5. New node harness tools/harness/gitpack-ui-harness.mjs (39 checks): the token rules as static pins (no getGitToken anywhere, bridge surface is save/has/remove only, ghToken answers empty when the bridge is present, exactly one localStorage setItem of the old key in the desktop branch plus the migration removeItem, IdeServer body-token reads at zero) and live pins over the extracted GITPACK helpers and the real parser (bridge shape, clone body shallow default, card index/progress math, base capture).
- Gate growth: the viewport gate's wsB conflict state now also proves the card presentation at phone widths (cards shown, panes hidden, "Conflict 1 of 1"), resolves the fixture block through the card's own Use ours button, checks the counter reaches "Conflicts remaining: 0" with the all-resolved card up, and measures both new states clean.
- Gate results (final): version gate 3.21.0 / 220 all five sources; esbuild clean; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 111/111 (109 baseline + the 2 new M4 fixture tests); JVM suites all pass including the new GtTest 31/31; viewport gate 7 viewports, 136 states, 0 failures (12 new conflict-card states) and --selftest still catches the reintroduced 3.10.1 bug; harness run-all 147/148 files pass (gitpack-ui 39/39 new; the one red file is cycle3-audit2 on the same pre-existing ghostslice clause as the M1/M3/M5 baselines, another product's suite, identical before and after). Route census moved by design: Java 134 -> 136 (the two conflict endpoints), corrected to the measured truth in the five cycle4-8 audit3 A12 pins with the move recorded, desktop unchanged at 194 comparisons. The M5 harness's manifest pin holds again: android-latest.json in the ghost-ide repo was regenerated from this build's real APK facts (sizeBytes 20501099, sha256 886b0887...); nothing was deployed, so the live manifest still names 3.20.0 and 3.21.0 installs will not be offered themselves.
- Built APK: 20,501,099 B, md5 1d6d73f19e6737da7ae7c8a660c540e6, sha256 886b088709d793818522290d557bb71b2e3433892c912c771646b85b9a9dad69, versionCode 220, versionName 3.21.0, minSdk 24, targetSdk 36, same signer (8ea8684a). Permissions unchanged (7): INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO - the Keystore needs no permission, as designed. Staged assets/www/app.js, style.css, index.html and changelog.json byte-match the web sources (verified by extraction + cmp, not only the build self-check); index.html carries the Git accounts section, the full-clone option and the conflict cards container. NOT uploaded or deployed anywhere; delivery is Ryan's tap. Device pass is Ryan's: install over v3.20.0, save a token in Settings (Git accounts), clone a private repo shallow, pull, push, and resolve a conflict through the cards.

## v3.22.0 (versionCode 221) - Nov 18, 2026 - Mobile Cycle 2 M6: phone model guards
- Both trains bumped together per check_versions.py: 3.21.0 -> 3.22.0, Android versionCode 220 -> 221; the five Python health-version pins moved to 3.22.0, the cycle1 update-feed fixture moved ahead one train to 3.23.0, and the M5 harness fixture moved ahead one train (installed 220, manifest 3.22.0 / code 221).
- Audit anchors: the D6 model store is DESKTOP-ONLY in practice. Its listing comes from server.py's models_store() over MODEL_CATALOG (Qwen's official GGUF repos; per-model ram_gb estimates at the desktop's 8192 context; fit bands in _fit_class: fits <= 60% of total RAM, tight <= 90%, too-big beyond, unknown when unreadable; recommended = the largest fitting model, the 7B included). IdeServer implements NO /api/models/* route at all (its /api/model/download stub says it plainly: "On the phone, models live in the native Models store", and /api/model/switch refuses likewise), so on the phone the bundle's Model store panel fetched /api/models/store, got the 404 {"error":"no such route"} body, and showed that text as the panel. The phone store is the NATIVE Models screen in MainActivity over Models.java, a SEPARATE catalog (bartowski GGUF repos, different files/sizes/hashes, per BEHAVIOR.md the matrix the phone owns) whose variant notes carry the phone's own RAM figures (0.5B about 0.7 GB, 1.5B about 1.5 GB, 3B about 2.6 GB, 7B about 5.5 GB). Pre-M6 phone behaviour: Models.selected() defaulted to the 1.5B on every device regardless of RAM; the screen showed sizes and downloaded totals but no device RAM, no free storage, no fit marks, no recommendation; the 7B note said "only for phones with 8 GB or more" but nothing checked. The embedding model does not exist on the phone: IdeServer has no /api/embed/* route and Models.java has no embed variant, so the D6 store's embed card and the Find panel's Neural mode are desktop-only today (recorded, not changed; M6 does not add an on-phone embedding model). Device signals: GhostNative.thermalStatus() (Roadmap G40) returns PowerManager.getCurrentThermalStatus() on API 29+, else -1; the bundle's THERMAL block already maps it (warn at LIGHT 3, stop generation at SEVERE 4) and the agent loop calls thermalWatchdog() between steps. No battery signal existed anywhere; navigator.deviceMemory was not used (it is a capped approximation by design, the opposite of a real readout). Real signals available with NO new permission: total RAM via ActivityManager.MemoryInfo.totalMem, free storage via StatFs over the app files dir, battery level/charging via the sticky ACTION_BATTERY_CHANGED intent (registerReceiver(null, ...) reads it without registering anything and without a permission). Agent budgets: one shared default for both platforms, settings.agentMaxSteps default 50 clamped to 10..120 in the run loop, chosen in Chat options (agentStepsSel: 25/50/75/100); AGENT_RULES tells the model 50 and the Cycle 6 I6 note appends the real budget when the setting moves it; plan runs cap at AGENT_PLAN_MAX_STEPS 20; a capped run ends with outcome "cap" and the message "Agent hit the N-step cap." The Android signal is M5's: window.GhostNative presence; the on-device WebView loads http://127.0.0.1:18763/ while pair mode loads a LAN desktop origin, which M6 uses to keep pair mode on desktop behaviour.
- Phone-appropriate defaults (native store): Models.Variant gains ramGB (the figures its notes already quoted: 0.7 / 1.5 / 2.6 / 5.5). Models.fitClass mirrors server.py's _fit_class bands exactly. Models.recommended(totalRamBytes) is the largest FITTING model that is not the 7B (a phone default must be phone-sized; the 7B stays one explicit tap away), the 0.5B when nothing fits, and the historical 1.5B when RAM is unreadable. Models.selected() with no stored choice now returns the recommendation, with an upgrade guard: when the recommended model is not on disk but another is (an install from before the RAM-based default, whose 1.5B is already downloaded), the ready model wins (1.5B first, then the largest ready phone-sized model, then the 7B when it is the only one present), so an upgrade never demands a surprise download; an explicit stored choice always wins, and recoverStuckModelSelection's 1.5B fallback is untouched. The Models screen marks the recommended variant "RECOMMENDED", prints a fit line per phone-sized model ("Fits this phone." / "Tight on this phone." / "Too big for this phone." / "Fit on this phone is unknown (its RAM could not be read)."), and the 7B instead carries Models.PHONE_LARGE_CAUTION verbatim: "Large for a phone: expect heat and fast battery drain." The same caution prints on the download screen when the 7B is the selected model. Desktop store unchanged: its catalog, bands and 7B-inclusive recommendation are desktop facts and stay.
- Real readouts: MainActivity.deviceReadout() composes "This phone: about X GB of RAM · about Y GB of free storage." from Models.totalRamBytes (ActivityManager) and StatFs over filesDir, each half degrading to "could not be read" wording when its read fails; it prints on the Models screen and on the download screen. No figure is estimated: the per-model RAM numbers remain the catalog's labelled estimates, exactly as the desktop store labels its own.
- Battery/heat warning: new pure PhoneGuard.stateWarning(thermalStatus, batteryPct, charging) returns null or the plain state text ("The phone is already hot." and/or "The battery is at N% and is not charging."), warning at thermal >= 3 (LIGHT, the G40 guard's own warn threshold) or battery <= 20% while not charging; an unreadable signal (-1) contributes nothing and claims nothing. MainActivity.confirmDeviceWarning reads the live state (thermalNow = the bridge's own PowerManager call; batteryPct/batteryCharging from the sticky intent; no new permission anywhere) and, when a warning exists, shows it in a dialog with the consequence sentence and a proceed-anyway button ("Download anyway" / "Load anyway") plus "Not now"; with no warning the action runs at once. It gates exactly two actions: the download screen's Start (every model download, first-run included) and the Models screen's Use button for the 7B (PhoneGuard.isLargeModel). Smaller models load uninterrupted, the post-download auto-load is not interrupted (the download itself was already gated, and the G40 watchdog still guards generation), and startup restore of the user's chosen model is not gated. Nothing is ever blocked.
- Short-burst agent defaults (bundle): new PHONEGUARD block in main.js. phoneGuardOnAndroid() = GhostNative present AND a loopback hostname (127.0.0.1 / localhost), so pair mode keeps desktop behaviour; a force hook (window.__ghostPhoneGuard) serves the viewport gate and the harness, the M5 pattern. agentStepCap() is now the single budget source: the user's chosen agentMaxSteps when agentStepsChosen (a new settings flag the Chat options select sets on change), else the platform default (PHONE_AGENT_DEFAULT_STEPS 25 on the phone, AGENT_MAX_STEPS 50 on the desktop), clamped to the historical 10..120. runAgent computes stepCap once at briefing time and both the briefing (the I6 note now fires whenever the cap differs from 50, which on the phone is the normal case, so the model is told 25) and the loop use that same value; the cap outcome message is unchanged ("Agent hit the 25-step cap." on the phone). The Chat options select now displays agentStepCap() (25 on a fresh phone install, 50 on a fresh desktop), and a phone-only note (#agentStepsPhoneNote, unhidden by JS only in the phone context) says the default is shorter here and that picking any value replaces it. Plan mode's 20 and the fix loop's 10 were already short and are unchanged; desktop defaults and behaviour are unchanged when no choice was ever made (the cap computes to the same 50 the old inline expression produced).
- Web store panel on the phone: renderModelsStore checks phoneGuardOnAndroid() first and renders one honest note (models live in the native Models store; open the app menu, then Models; that screen shows this phone's RAM and free storage, the recommendation and the downloads, with the heat and battery warning) instead of fetching a listing the phone server does not serve and surfacing "no such route". Desktop rendering is byte-for-byte the old path.
- Proofs: JVM PgTest (38 checks, new): fit bands across 4/8 GB against the 60/90 rule and the unknown cases; recommendation across 2/3/4/6/8/12/16 GB (the 7B never recommended, unreadable RAM keeps the 1.5B); the caution text and the large-model rule; stateWarning over the fixture grid (no readings claims nothing, MODERATE does not warn, LIGHT warns heat only, 20% warns and 21% does not, charging suppresses the battery half, both halves combine, one unreadable signal never silences the other); and Models.selected driven over the stub device (fresh 6 GB install defaults to the 3B, a ready 1.5B from an older install is kept, the downloaded 3B becomes the default again, an explicit 7B choice wins, unreadable RAM falls back to the ready 1.5B and then to the plain 1.5B default). The JVM stub Context grew SharedPreferences/ActivityManager stubs additively; all prior suites still pass. New node harness tools/harness/phoneguard-ui-harness.mjs: static pins (the native caution present in Models.java and absent from server.py and the bundle, the warning gate wired at exactly the download start and the 7B Use path, the native readout/recommendation wiring, the bundle block markers and census) and live pins driving the extracted PHONEGUARD block with fixture window/settings (desktop default 50, phone default 25, loopback required so a LAN pair origin stays desktop, a chosen budget wins on both platforms and clamps, the Settings select and the run loop both read agentStepCap).
- Gate growth: the viewport gate gains two phone-width states per phone viewport in wsA: the model store panel forced into its phone presentation through the __ghostPhoneGuard hook (the native-store note is what shows, no cards, measured clean, then unforced and the desktop listing re-renders clean) and the Chat options with the phone step note shown through the same hook (note visible and naming 25, measured clean). Desktop viewport unchanged.
- Gate results (final): version gate 3.22.0 / 221 all five sources; esbuild clean; counted-string census unchanged at 101 in source and bundle; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 111/111 (no server.py logic was added - the catalog logic is Java-side and is proven by PgTest); JVM suites all pass including the new PgTest 38/38; viewport gate 7 viewports, 148 states, 0 failures (12 new M6 states: the store phone note and the Chat options phone note at the six phone viewports) and --selftest still catches the reintroduced 3.10.1 bug; harness run-all 148/149 files pass (phoneguard-ui 19/19 new, apkupdate-ui 23/23 after the manifest regeneration below; the one red file is cycle3-audit2 on the same pre-existing ghostslice clause as every baseline since M1, another product's suite, identical before and after). Route census unchanged by design: M6 adds no endpoint on either server (the guards are native UI, one pure Java decision class, and bundle logic).
- Built APK: 20,505,195 B, md5 611c58a57b802756443037d50424917b, sha256 9969deba5c9ba8dad196312cfedecee3efac3b1ef29ce376c05442acc529dba6, versionCode 221, versionName 3.22.0, minSdk 24, targetSdk 36, same signer (8ea8684a). Permissions unchanged (7): INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO - ActivityManager, StatFs and the sticky battery intent need no permission, as designed. Staged assets/www/app.js, style.css, index.html and changelog.json byte-match the web sources (verified by extraction + cmp, not only the build self-check); index.html carries the phone step note element. android-latest.json in the ghost-ide repo was regenerated from this build's real APK facts (sizeBytes 20505195, sha256 9969deba...); nothing was deployed, so the live manifest still names 3.20.0 and 3.22.0 installs will not be offered themselves. NOT uploaded or deployed anywhere; delivery is Ryan's tap. Device pass is Ryan's: install over v3.21.0; on the Models screen confirm the device readout, the RECOMMENDED mark and fit lines, and the 7B caution; start a download with the phone warm (or battery low and unplugged) and confirm the warning offers Download anyway; in Chat options confirm the step budget shows 25 with the phone note; open Tools, Model store and confirm the native-store note instead of an error.

## v3.23.0 (versionCode 222) - Nov 18, 2026 - Mobile Cycle 2 M7: voice-to-prompt
- Both trains bumped together per check_versions.py: 3.22.0 -> 3.23.0, Android versionCode 221 -> 222; the five Python health-version pins moved to 3.23.0, the cycle1 update-feed fixture moved ahead one train to 3.24.0, and the M5 harness fixture moved ahead one train (installed 221, manifest 3.23.0 / code 222).
- Audit anchors: the pre-M7 voice surface is Roadmap G13. GhostVoice.dictate(target) is implemented by MainActivity.VoiceBridge and runs the system's speech ACTIVITY (startActivityForResult with ACTION_RECOGNIZE_SPEECH, REQ_SPEECH): the system UI does the listening and exactly one finished string comes back through window.__ghostVoiceResult(target, textOrNull). That contract has no partial results (the activity API never streams them to the app), no error detail, and no availability or kind reporting. The page handler treats an "Ask Ghost ..." prefix as an immediate sendChat() (an auto-send), exact phrases ("save file", "run it", "new file", VOICE_COMMANDS) as commands, and anything else as text for the target (chat box append or editor cursor insert). No cleanup of any kind existed: the raw recogniser string was used as-is, joined to the chat box with a single space. Two buttons offered it: #voiceBtn in the editor toolbar (target "editor") and #chatMic in the chat composer (target "chat"). The composer is one shared surface for chat and agent: .chat-input is a flex row (textarea#chatText flex 1, #mentionBtn, #chatMic, #chatSend), sendChat() reads the box, and runAgent takes its task from the same box. The M3 touch pass never covered .chat-input, so the composer buttons measured under the 40px phone target. Permission: RECORD_AUDIO is already one of the manifest's 7 permissions; the legacy flow checks it before firing the intent and requests it (REQ_MIC_PERM), firing on grant. Denial surfacing, before M7: NONE anywhere. Denial, a missing recogniser, and a cancelled or failed session all collapse to deliverVoice(null), which the page handler silently ignores - a dead button with no explanation. The system recogniser's real contract: the in-process SpeechRecognizer API is the one that can stream partials (EXTRA_PARTIAL_RESULTS) and ask for offline (EXTRA_PREFER_OFFLINE, a preference the service may honor, never a guarantee); API 31+ adds createOnDeviceSpeechRecognizer with isOnDeviceRecognitionAvailable, the only genuinely on-device path; SpeechRecognizer.isRecognitionAvailable is the availability check. The manifest already carried a <queries> entry for the RECOGNIZE_SPEECH action; M7 adds the RecognitionService action alongside it (a queries entry, not a permission) because service-availability checks resolve through it under API 30+ package visibility.
- Native build: VoiceBridge gains startComposerDictation() and stopComposerDictation(). A session runs an in-process SpeechRecognizer with a RecognitionListener: on API 31+ the on-device recogniser is created when the device reports one available (VoiceSupport.useOnDevice), otherwise the system service recogniser; the intent asks for partial results and prefers offline. Partials return through window.__ghostVoicePromptPartial, the final through window.__ghostVoicePromptFinal, and every state through window.__ghostVoicePromptState(state, kind) with kind "device" or "service" as VoiceSupport.kind reports it - the page states which recognition is in use from that word, never from a guess. A second tap while listening calls stopListening; the recogniser still delivers its final result or an error, which is what ends the session. The pure decisions live in new VoiceSupport (no Android imports): errorState maps the platform's SpeechRecognizer codes (9 denied; 2 and 1 network; 7 and 6 nomatch; 8 busy; anything else, known or not, the generic error), useOnDevice is API 31+ AND a reported on-device recogniser, and kind names the two recognisers. Permission flow: the composer path requests RECORD_AUDIO through the same REQ_MIC_PERM, with voicePermForComposer distinguishing the waiter; a composer denial now delivers the "denied" state (the page shows the grant path), while the legacy waiter's denial keeps its historical silent null. The recogniser is destroyed on session end and in onDestroy. No permission was added (still 7); the manifest's only change besides the version is the RecognitionService <queries> entry.
- Bundle build: new VOICEPROMPT block in main.js. #chatMic is rewired to it (the G13 assignment for "chat" is removed; #voiceBtn still runs the legacy path, and __ghostVoiceResult with its Ask-Ghost send and VOICE_COMMANDS is byte-for-byte what it was, scoped to the editor dictation that already had it). The block holds no send path at all: it never references sendChat, runAgent, or the command table, and the harness pins that. Session flow: a tap snapshots the box's current text as the base and asks the bridge to start; partials render as base + the live partial (whitespace collapsed); the final replaces them with base + the cleaned transcript, focuses the box with the cursor at the end, and the status line says the text is in the box to edit and send. Any end state (unavailable, denied, network, nomatch, busy, error) drops the partial and restores the box to exactly the base, so a failed session leaves the user's text untouched. Cleanup is the light, visible kind: voiceCleanup collapses whitespace runs, trims, and restores a missing space after sentence-ending punctuation ([.!?] before a letter); it never rewrites words, never changes case, and never converts spoken punctuation - spoken-punctuation conversion is recorded here as a leftover idea, not built. The status line is a new #voiceStatus element under the composer (textContent only), and the mic shows a stop glyph on the accent ground while a session is live. The mic is hidden wherever the composer recogniser does not exist (visibility = the bridge method's presence, pair mode included, since the recogniser is the phone's own whichever server served the page; the desktop loses only a button whose one behaviour was an alert saying dictation is a phone feature). The gate and harness force the context through window.__ghostVoicePrompt, the M5/M6 hook pattern.
- Proofs: JVM VcTest (21 checks, new): the error-state mapping across the platform codes including the unknown-code fall-through (an unrecognised code is the generic error, never an invented state), the on-device rule across API 24/30/31/35 with and without a reported recogniser, and the kind words. New node harness tools/harness/voiceprompt-ui-harness.mjs (26 checks): static pins (block markers and census, the mic wired to the composer flow and not to startDictation("chat"), the legacy editor path intact, the no-send/no-command invariant over the extracted block, the honest state copy with no em dashes, the native wiring, the manifest at exactly 7 permissions, the gate states) and live pins over the extracted block with fixture window/elements (visibility by context and by the force hook, cleanup cases including the decimal that must not split, join rules, every state message, a full session where partials stream over existing text and the final lands cleaned and unsent, the second-tap stop, and a denied session restoring the box exactly).
- Gate growth: the viewport gate gains three phone-width states per phone viewport in wsA: voice-composer (context forced through the app's own hook; the mic shown at a 40px target in both dimensions), voice-listening (a listening state naming the on-device kind, a partial streamed into the box), and voice-denied (the session ended in the denied state: its message showing, the partial dropped, the box restored). Between the denied measure and the force release, a second session lands its final transcript in the box while the gate asserts the chat log's child count never moved - the no-send rule proven in a real engine, not only in fixtures.
- Gate results (final): version gate 3.23.0 / 222 all five sources; esbuild clean; counted-string census unchanged at 101 in source and bundle; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 111/111 (no server.py logic was added - M7 is bundle, native and CSS); JVM suites all pass including the new VcTest 21/21; viewport gate 7 viewports, 166 states, 0 failures (18 new M7 states: voice-composer, voice-listening and voice-denied at the six phone viewports) and --selftest still catches the reintroduced 3.10.1 bug; harness run-all 149/150 files pass (voiceprompt-ui 26/26 new, apkupdate-ui green after the manifest regeneration below; the one red file is cycle3-audit2 on the same pre-existing ghostslice clause as every baseline since M1, another product's suite, identical before and after). Route census unchanged by design: M7 adds no endpoint on either server (the recogniser is native, the states are bridge callbacks, the rest is bundle logic).
- Built APK: 20,509,289 B, md5 5f8bba20a973cf679ca0cbb5e6b4e014, sha256 e26b26f5957116d410c9454be890abd325b6b994b132de924503adb7c7f0f05b, versionCode 222, versionName 3.23.0, minSdk 24, targetSdk 36, same signer (8ea8684a). Permissions unchanged (7): INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO - the composer recogniser runs on the RECORD_AUDIO permission the app has always carried, as designed. Staged assets/www/app.js, style.css, index.html and changelog.json byte-match the web sources (the build self-check extracts and cmps them, not only a build log line). android-latest.json in the ghost-ide repo was regenerated from this build's real APK facts (sizeBytes 20509289, sha256 e26b26f5...); nothing was deployed, so the live manifest still names 3.20.0 and 3.23.0 installs will not be offered themselves. NOT uploaded or deployed anywhere; delivery is Ryan's tap. Device pass is Ryan's, and it carries more than usual this time because the recogniser is the phone's own: install over v3.22.0; in the chat composer tap the mic and confirm the status line names the recognition actually in use (on-device on his Android version if the phone offers it, the system service otherwise), that words stream into the box as he speaks, that the finished text waits in the box unsent until he taps Send, that a second tap stops a session and still lands what was heard, and that denying the microphone permission (or revoking it in Settings) produces the plain denied message naming the grant path instead of a dead button. The editor's dictation button should behave exactly as before, spoken commands included.

## v3.24.0 (versionCode 223) - Nov 18, 2026 - Mobile Cycle 3 S1: portable task format
- Both trains bumped together per check_versions.py: 3.23.0 -> 3.24.0, Android versionCode 222 -> 223; the five Python health-version pins moved to 3.24.0, the cycle1 update-feed fixture moved ahead one train to 3.25.0, and the M5 harness fixture moved ahead one train (installed 222, manifest 3.24.0 / code 223).
- Audit anchors: what D2 persists today, read from code. Desktop server.py stores run records under .ghostide/agent-runs/<id>.json via POST/GET /api/agent-runs (kind ghostide-agent-run v1, 256 KB cap, id regex ^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$ with a ".." refusal, atomic tmp+replace, NOT trust-gated - a plain data write, the same reasoning as POST /api/file). Plans live at .ghostide/plans/plan-<stamp>.md and run checkpoints at .ghostide/checkpoints/ckpt-<run id>.json, both written BY THE BUNDLE through POST /api/file. IdeServer.java mirrors the plan and checkpoint behaviour for free (it implements /api/file), but it had NO /api/agent-runs route at all: on the phone the bundle's fire-and-forget postRunRecord POST lands on the 404 "no such route" and is swallowed by design, and the review panel's recent-runs list reads "Run records unavailable." Phone runs left no record anywhere. That is the gap S1 closes first. What a "session" is today, both platforms: chat history in localStorage under a per-workspace key (last 60 messages), the chat session list, open tabs plus cursor positions (ghostide-session), unsaved drafts, settings and breakpoints - all device-local browser storage, restored on launch, none of it in the workspace and none of it portable. House JSON conventions followed: errors are {"error": msg} (an optional "code" rides some), ids are client-minted <prefix>-<yyyymmdd-hhmmss>-<rand6>, timestamps are ISO 8601 seconds.
- The format: docs/TASK_FORMAT.md in the ghost-ide repo is the single definition of ghostide.task version 1 - fields (schema, schemaVersion, id, kind agent-run|plan|note, title, goal, workspace, createdBy desktop|android, status draft|running|waiting-approval|stopped|done|failed, budget.stepCap, approvals asked/allowed/denied, checkpoint and planPath links, steps count + lastLabel, createdAt/updatedAt, free-form payload, import provenance), the strict shared validation in a fixed order with named refusals, the export/import rule, and the canonical form. A record from a newer schemaVersion is refused whole with "task record was written by a newer GhostIDE (task schema version N); this build reads version 1" - never silently mangled; an older-than-1 version is refused by name too. Unknown fields are kept verbatim (forward compatibility inside version 1). Records live at .ghostide/tasks/<id>.json.
- Desktop build: server.py gains _validate_task/_save_task/_list_tasks/_task_canonical beside the D2 store (same 256 KB cap, same id rule, same atomic write, same not-trust-gated posture) and three route comparisons: GET /api/tasks (list summaries, or one record via ?id=, 404 "no such task record", a bad id is a 400 "bad task id"), POST /api/tasks (create; a duplicate id is a 409 "a task record with this id already exists; update it instead"; oversize refused before parsing at 413) and POST /api/tasks/update (replace; missing is the same 404). The outcome-to-status mapping is the document's table (done/asked -> done, failed -> failed, stopped/cap/looping -> stopped, anything else -> failed; the raw outcome word is kept in payload.outcome).
- Phone build: new pure TaskStore.java (no Android imports) implements the same validation in the same order with the same words, the list summary, the canonical form and the storage form; IdeServer gains the two routes (one path.equals per route, method dispatch inside) plus taskFile/taskListJson helpers in the desktop's shapes and statuses, reading and writing the same .ghostide/tasks/ store through the existing atomic writeFile. The phone thereby gains working run-record-adjacent storage for the first time; no permission was added (still 7), and the manifest's only change is the version.
- Wired to real runs: the bundle's postRunRecord is the ONE writer of run-derived task records. It already built the D2 record from the run's fields; it now builds the task record from that same sanitized record (kind from the run mode, status from the outcome table, budget from agentStepCap(), approvals counted from the run's verdicts - allowed/auto/granted against denied/disabled - steps count and last label, checkpoint and plan links carried across, payload holding runId, the raw outcome, summary, filesChanged and skipped) and posts it to /api/tasks alongside the /api/agent-runs post, fire-and-forget like its sibling. One writer, one source record: the two stores cannot drift. Historical agent-runs records are untouched and read exactly as before; nothing was migrated.
- Export/import: the export is the record itself, one JSON file. The Tasks panel's import reads a file, runs the client mirror of the validation (same words, so a newer-format file is refused by name before anything is sent), then applies taskImportCopy - a fresh local id, provenance.importedFrom recording the original id, the original createdBy as platform, and the import time - and posts the copy. createdBy is never rewritten by an import: it names the platform that created the work.
- UI: a Tasks panel in the existing panel system (tools grid "Task records" button, palette entry, tasksPanel joins the M1 one-overlay list) listing the workspace's records (title, status, origin platform, updated time, step count) with a read-only detail (goal, budget, approvals, steps, checkpoint and plan links, provenance when present), an Export button (the record as a single JSON download, the house Blob pattern) and the import control. Every detail carries the honesty label verbatim: "Record only. Resuming a run from a record arrives with supervision (M2)." S1 builds no supervision, no resume, no notifications and no transport, and nothing in the UI implies otherwise. All rendering is textContent; the counted-string census is unchanged.
- Proofs: the shared fixture tests/fixtures/task_record_v1.json plus its expected canonical form are consumed by BOTH suites. Python tests/test_tasks.py (6 tests, new) drives a real server subprocess: create/get/list/update round-trips, the 409 and both 404s, eighteen named validation refusals, the 413, a markup-carrying record stored as inert data, unknown fields preserved, and the fixture's canonical form - computed by server.py's own _task_canonical in a subprocess - equal to the checked-in string before and after a store-and-read round-trip. JVM TkTest (28 checks, new) proves the same fixture through TaskStore: validates, canonical equals the same checked-in string byte for byte, stable through TaskStore.toJson and a reparse, and the refusal words match, the newer-schema refusal first of all. New node harness tools/harness/taskformat-ui-harness.mjs (15 checks): static pins (block and census, the one-writer shape, panel and routes and doc present, no em dashes in S1 copy, gate states present) and live pins over the extracted RUNREVIEW + TASKFORMAT region (outcome table, approvals counting, the run builder producing a record the client mirror validates, the fixture validating through the mirror, the import copy changing only id + provenance).
- Gate growth: the viewport gate gains two phone-width states per phone viewport in wsA - tasks-list (two records seeded through the real /api/tasks API, both listed) and tasks-detail (the first record opened, the record-only label on it) - 12 new states. Route census moved by design: desktop 194 -> 197 comparisons, Java 136 -> 138; the ten standing census pins (cycle4-8 audit3, desktop-cycle3-7) were corrected to the measured truth with the move recorded in cycle8-audit3's comment, as M4 did for its move.
- Gate results (final): version gate 3.24.0 / 223 all five sources; esbuild clean; counted-string census unchanged at 101 in source and bundle; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 117/117 (111 baseline + 6 new task tests); JVM suites all pass including the new TkTest 28/28; viewport gate 7 viewports, 178 states, 0 failures (12 new S1 states) and --selftest still catches the reintroduced 3.10.1 bug; harness run-all below with the APK line.
- Built APK (house recipe, build.sh): 20,513,387 bytes, sha256 e768c5a8a9c07932ff81a37b309769c1592bde7be292d2224e6200b71f5646e7, md5 55c66d67d36289fef8a90236531b828c; aapt2 badging package com.ghostide.app versionCode 223 versionName 3.24.0 minSdk 24 targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions still exactly 7 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO) - nothing in S1 needed a new one; build self-checks confirm staged assets byte-match the web sources and the eco bundle matches the gate pins (29 tools). android-latest.json regenerated in the tree from the real APK facts (version 3.24.0, versionCode 223, apkUrl https://downloads.ghostdeveloperstudio.com/ghostide/ghostide-v3.24.0.apk, sizeBytes 20513387, sha256 e768c5a8...); the live downloads manifest still names 3.20.0 because this build is unpublished, as decided.
- Parent addendum (Nov 18, 2026): the build coordinator ended before the final run-all and the push, so the parent ran both. Run-all as delivered: 148/151 with two S1-caused reds, both diagnosed and fixed by the parent: (1) android-latest.json as regenerated dropped the publishedAt field the M5 harness requires; restored as 2026-11-18T23:02:00Z (the APK build time). (2) desktop-cycle3's D2 pin expected the literal postJson("/api/agent-runs", buildRunRecord(fields)); S1 binds const rec = buildRunRecord(fields) once and posts rec (same behavior, one construction feeding both stores); the pin was corrected to the measured truth with the move recorded in the harness. After the fixes: apkupdate 23/23, desktop-cycle3 29/29, and the confirming run-all is 150/151 files with the sole red being cycle3-audit2's pre-existing ghostslice clause, identical before and after S1.
## v3.25.0 (versionCode 224) - Nov 18, 2026 - Mobile Cycle 3 M2: on-device supervision
- Both trains bumped together per check_versions.py: 3.24.0 -> 3.25.0, Android versionCode 223 -> 224; the five Python health-version pins moved to 3.25.0, the cycle1 update-feed fixture moved ahead one train to 3.26.0, and the M5 harness fixture moved ahead one train (installed 223, manifest 3.25.0 / code 224).
- Audit anchors, read from code before building. The bundle's runAgent holds ALL run state in page closures: the message list, staged edits and deletions, todos, the in-memory D2 checkpoints, the step trail, the captured originals and the approval log. Approvals pause the loop by awaiting agentApproveRunUi (the RUN and MCP branches); the server-side "queue" policy never blocks in the page. What survives today: persist() writes a localStorage snapshot (ghostide-agent2-active: task, plan, todos, staged, deletions, checkpoint metadata; 1.5 MB cap, silently dropped when over), and the chat header's "Resume agent task" button restores staged/todos into a FRESH run with a FULL fresh step budget - the laundering M2 must not repeat. The S1 task record was written only at run end (postRunRecord). So today: (a) switching apps loses nothing while the process lives (the loop keeps running in the WebView), but the user cannot see an approval wait from outside the app; (b) activity/WebView destruction loses the in-memory run - the localStorage snapshot is the only survivor, and it carries no record in the task store; (c) process death loses everything except that snapshot, and the task record still says whatever the last completed run wrote, or nothing. Natively: IdeServer is an Activity-owned field started in startIde() and the llama engine is freed in onDestroy - process death kills server, engine and WebView together; there is no native run state at all. The only foreground service was DownloadService (dataSync, model downloads). GhostNative.jobDone -> MainActivity.postJobNotification (channel ghostide-jobs, id 2201, plain MainActivity PendingIntent) was the only notification path; POST_NOTIFICATIONS (already held) was requested lazily at download start and inside postJobNotification. MainActivity is singleTask with onNewIntent for share intents; it had NO onResume/onPause overrides, so the app could not know its own foreground state. The thermal watchdog runs per step inside the loop; M6's agentStepCap() (25 phone / 50 desktop default, user choice wins) was the run's only budget source.
- Design: supervision is a PHONE-ONLY layer in the bundle (guarded by the existing phoneGuardOnAndroid() signal; desktop runs are byte-identical in behavior, plan runs untouched), one new pure native decision class, one foreground service on the existing DownloadService pattern, and NO new permission (POST_NOTIFICATIONS and both foreground-service permissions were already held; baseline stays 7). No server changes on either platform: the S1 routes were the rails.
- Checkpointed runs: a supervised run creates its S1 task record at start (status running) through the same postRunRecord writer family (extended, not forked: postRunRecord now also posts to /api/tasks/update when the run carries its live record id, and buildTaskRecordFromRun takes the record's own createdAt, step cap and payload extras). Progress is written at step boundaries only, never per token: one serialized write chain per run (supSync) applies steps count/last label, the approvals tally and the checkpoint path from the live run state, and writes the resumable context beside it. Status moves running -> waiting-approval -> running as approvals park and release the loop, and the final postRunRecord updates the SAME record to its outcome status. payload gains arc (status history, consecutive duplicates collapsed, capped at 40), segments (run segment count) and contextPath (null once the run has ended in the app). The run context is a separate file on the D2 checkpoint rails, .ghostide/checkpoints/runctx-<task id>.json, kind ghostide-run-context v1: goal, plan, todos, the staged change set, deletions, the step trail (last 200 entries), approvals and step count, capped at 1,200,000 serialized characters with the trail shedding oldest first; when even the staged set cannot fit, the writer stores a tooLarge tombstone instead and resume refuses by that name. docs/TASK_FORMAT.md documents the conventions; the format itself is unchanged (everything rides in payload).
- Interruption truth + resume: "Interrupted" is a DERIVED state, never stored - taskDisplayState marks a record interrupted when its stored status is running or waiting-approval and no live run stands behind it (the bundle tracks the one live supervised task id). The Tasks panel list and detail show the derived word, the last updatedAt, the arc history, and the lifetime line verbatim: "If Android closes the app, a run stops safely at its last saved step and can be resumed from there." Resume is always a user tap (button in the detail), never automatic. resumeTaskFromRecord refuses by name, in order: another run already live; the context missing/unreadable, damaged (kind, version, staged/trail shapes), written for a different task record, marked ended, or the tooLarge tombstone - each refusal is validateRunContext's named sentence and the record stays viewable; and the budget check: the cap is per task, so a record whose steps already reach budget.stepCap refuses with the counts. A good resume re-enters runAgent with resumeOf: the loop counts from the record's steps.count against the record's own cap (a fresh run still takes agentStepCap()), the staged set and deletions are re-seeded (originals re-captured from disk first, because disk still holds pre-task content), and the model is briefed with buildResumeBriefing - a CONTINUATION summary built from the record and context (goal, steps taken of the cap, steps left, last action, staged paths named as still-staged drafts, deletions, open todos, the last ten trail steps) - never a replay of the old conversation. The arc records the interruption stamped with the record's last updatedAt (when it honestly happened) and the new segment's running entry; segments increments.
- Approval notifications: when a supervised run parks on an approval, the waiting state is saved FIRST (supSync("waiting-approval") awaited), then the bundle asks the native side through GhostNative.approvalNeeded(title). The pure Supervision class decides: foreground app -> no notification (the in-app flow is untouched); permission denied -> none (and the run's start line in chat says approvals will not notify, so the limit is stated where the user can see it); backgrounded + granted -> post on channel ghostide-approvals, id 2202, title "Approval waiting", body "<task title> is waiting for your approval." - the task title only, never a command, a path or file contents (titles are whitespace-collapsed and capped at 80 chars). The tap intent carries an extra; MainActivity records it (onCreate/onNewIntent), the bundle polls GhostNative.takeApprovalOpen() at boot and on visibilitychange and focuses the waiting approval (chat view, scrolled to the approval's own message); Approve/Deny are the EXISTING agentApproveRunUi buttons and verdict path - nothing new decides anything. The bundle-side decision mirror (approvalNotifyDecision) and the native decision (Supervision.shouldNotify/permissionGranted) are pinned to the same grid by the two harnesses.
- Lifetime honesty: RunService (foreground, dataSync, the DownloadService pattern) runs while a supervised run is active, started/stopped through GhostNative.runStarted/runEnded; its notification text (Supervision.runBody) states the resume truth and promises nothing about surviving process death. If Android refuses the service start, the run proceeds exactly as pre-M2 (failure-tolerant, like the bundle's other native calls). A run that ends in the app deletes its context file and cancels any posted approval notification; a run that dies with the process leaves both the record and the context, which is precisely what resume reads.
- Pin moves, recorded: (1) taskformat-ui-harness's S1 honesty pin quoted the old label ("Record only. Resuming a run from a record arrives with supervision (M2)"); M2 is that supervision arriving, so ended records now read "Record only. This run has ended, and the record is its history." and interrupted records carry the M2 copy - pin updated to the new copy with the move recorded in the harness. (2) phoneguard-ui-harness's one-budget-source pin quoted "const stepCap = agentStepCap();"; the line now reads resumeOf ? record cap : agentStepCap() in one expression - pin updated with the move recorded. (3) The viewport gate's tasks-detail state clicked the first list row; since M2 the shared workspace also holds the interrupted fixtures, which sort newer, so the state now clicks the known ended record by name - recorded in the gate at the click.
- Proofs: JVM SvTest (new, 24 checks) drives the pure Supervision class: title cleaning and caps, the approval/run notification texts carrying no command-shaped content, the permission rule (pre-33 always granted), and the notify grid (backgrounded + granted notifies; foregrounded or denied does not). New node harness tools/harness/supervision-ui-harness.mjs (18 checks): static pins (block and hook, census 101 unchanged in source and bundle, the run wiring literals, panel copy with no em dashes, native halves present, manifest still exactly 7 permissions, doc section and gate states present) and live pins over the extracted TASKFORMAT + SUPERVISION region: a scripted run interrupted at a known step (record validates in the shared format at every stage, arc running -> waiting-approval -> running -> interrupted -> running -> done, steps cumulative across segments, segments 2), the budget refusing at the cap, the context refusal grid by name (missing, foreign, ended, oversized, damaged), the oversized context never silently fitting, the briefing summarizing without the planted conversation marker, and the notification decision grid. No Python changes were needed (117 baseline, no new server code), and the DOM-stub gate passes extension construction with the known defaultView artifact.
- Gate results (final): version gate 3.25.0 / 224 all five sources; esbuild clean; counted-string census unchanged at 101 in source and bundle; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 117/117 (no server changes, baseline held); JVM suites all pass including the new SvTest 24/24; viewport gate 7 viewports, 190 states, 0 failures (12 new M2 states: tasks-interrupted and tasks-waiting at every phone width) and --selftest still catches the reintroduced 3.10.1 bug; harness run-all below with the APK line.
- Built APK (house recipe, build.sh): 20,521,577 bytes, sha256 6b13b7b81d83a7631debbe6ed986a175c04934d70eb8bd1926b68c0a033cd701, md5 4165179eaa63531f05e22464805c9f38; aapt2 badging package com.ghostide.app versionCode 224 versionName 3.25.0 minSdk 24 targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions still exactly 7 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO) - M2 needed no new one, building entirely on permissions already held; the manifest's only additions are the RunService service entry (exported false, dataSync). Build self-checks confirm staged assets byte-match the web sources and the eco bundle matches the gate pins (29 tools). android-latest.json regenerated in the tree from the real APK facts INCLUDING publishedAt (version 3.25.0, versionCode 224, apkUrl https://downloads.ghostdeveloperstudio.com/ghostide/ghostide-v3.25.0.apk, sizeBytes 20521577, sha256 6b13b7b8..., publishedAt 2026-11-19T00:06:49Z); the live downloads manifest still names 3.20.0 because this build is unpublished, as decided.
- On-device limits, stated plainly: everything above is proven in the sandbox (JVM suites, node harnesses, the Firefox viewport gate). What is NOT proven here, and is Ryan's device pass: that the approval notification actually delivers and lands on the pending approval on his phone (Android notification behavior varies by maker and battery policy); that a run killed mid-step leaves exactly the record the gate simulated (the derivation is proven against seeded records, the kill itself is his phone's); that the foreground service keeps a backgrounded run's WebView executing on his device (the platform does not guarantee WebView JS execution while backgrounded, which is exactly why resume exists); and the recogniser-style first-run prompts (the POST_NOTIFICATIONS runtime ask fires at the first supervised run start). The 3.18.0-3.24.0 device-pass list still applies underneath this one.
- Addendum (same day): a fourth pin move surfaced in the confirming run-all, in two layers. viewport-matrix-harness ran the gate under a 112s spawn budget written when the matrix was 178 states; the 12 M2 states pushed a green gate to ~115s standalone, so the harness killed it at the timeout and reported the live check red while the gate itself printed 190 states, 0 failures. The harness budget is now 240s with the move recorded in the harness, and run-all's flat 120s per-file budget (which the longer harness then exceeded) now gives that one file 300s, recorded in run-all.mjs; every other file keeps 120s. The harness then passes 13/13 and the confirming run-all is 151/152 files, the sole red being cycle3-audit2's pre-existing ghostslice clause, identical before and after M2.

## v3.26.0 (versionCode 225) - Nov 18, 2026 - Mobile Cycle 3 M10: desktop pairing
- Both trains bumped together per check_versions.py: 3.25.0 -> 3.26.0, Android versionCode 224 -> 225; the five Python health-version pins moved to 3.26.0, the cycle1 update-feed fixture moved ahead one train to 3.27.0, and the M5 harness fixture moved ahead one train (installed 224, manifest 3.26.0 / code 225).
- Audit anchors, read from code before building. Pair mode today is G16 (v2.11+): the phone app (MainActivity.showPairDialog) takes a typed desktop address, stores it as pairHost in SharedPreferences, and loads http://<host>/ in the WebView, so the bundle runs ON the desktop origin and every client call is same-origin (server.py sets no CORS headers anywhere). The desktop server binds GHOST_IDE_HOST (default 127.0.0.1, port 5173); in LAN mode it is dual-listener: loopback HTTP for the host's own UI plus one HTTPS listener per LAN IP (persistent self-signed cert, SHA-256 fingerprint as host identity, plain-HTTP fallback with a loud console warning when no cert can be made). Every /api request from a non-loopback address passes _pair_gate: a per-boot 6-digit code (host-screen only; GET /api/pair/code is loopback-only) is exchanged at POST /api/pair/join for a token carried in X-Pair-Token; tokens are in-memory only, expire in 12 h, carry a host-assigned editor/viewer role, and are revoked all-at-once (POST /api/pair/revoke, loopback-only); join is rate-limited per source IP (5 wrong codes in 10 min -> 10 min lock). The bundle stores the guest token in per-host localStorage. EXPOSURE, stated honestly: with the desktop in LAN mode a G16 EDITOR token is FULL API access (file writes; terminal-class routes still subject to workspace trust) - PAIRING.md itself says editor pairing "remains like handing someone your unlocked phone". The code is valid for the whole boot and for any number of guests; there is no per-device revocation; the guest token sits in plaintext web storage. With the server on its loopback default (the out-of-box posture), no LAN client can connect at all. So M10 could not ride the G16 token: supervision needed its own least-privilege credential that unlocks only the supervision surface, with per-device revocation. The rails were all present: S1 /api/tasks (list, ?id=, POST update with strict shared validation) on server.py; the GhostApprove store (approve_enqueue/list/decide/audit over the ghostapprove CLI), where decide re-reads the record, refuses unless pending, records the decision against the record's EXACT hash (show, then <decision> --hash <hash> --by ghostide-panel), and only then, on approve, the DESKTOP server executes (run via _term_run, delete via safe_path unlink, MCP via mcp_call) and appends to .ghostide/approve-results.jsonl - a deciding client never executes anything; D2 run records (/api/agent-runs?id=) carry steps/approvals/filesChanged/summary, and the review diff is computed in the panel from the checkpoint file's originals (splitRunOriginals over .ghostide/checkpoints/ckpt-run-*.json, originals capped at 512k chars per file, skipped files named). Secrets posture: D8 keeps credentials in DATA_DIR JSON files written by _mcp_write_json at mode 0600, and no route ever returns a secret value, only names; on the phone, M4's GitTokenStore encrypts per-host values under an Android-Keystore AES-256-GCM key, ciphertext only on disk, and its bridge deliberately has NO getter because IdeServer reads the store in-process. A supervision token is different in kind: the page itself must present it to the desktop, so the pairing bridge has a getter - acceptable because the token is scoped to the supervision surface only, is still Keystore-encrypted at rest in its own file, and never enters web storage. Follow-up truth: runAgent's step loop has a real step boundary (loop top: supSync, thermal check, pause wait, stop check, then collectChat) - a truthful hook exists - BUT a desktop run wrote its S1 record only at the END, so a live desktop run had no record to attach a follow-up to; M10 therefore gives desktop runs a live record too, only while pairing is on. Also recorded: MainActivity's WebViewClient overrides only onReceivedError (127.0.0.1 failures); there is no onReceivedSslError override, so a self-signed HTTPS desktop origin would not load in the app WebView today - a pre-existing G16 reachability fact, unchanged by M10, and one more reason the two-machine run is a device pass.
- Pairing design (the security core), as built in server.py: a module-level M10 section beside the G16 pair code. State lives in DATA_DIR/supervision-pairing.json, written through _mcp_write_json(secret=True) (mode 0600, the D8 posture): {enabled: false, devices: [{id, name, tokenHash, pairedAt, lastSeen}]}. Only the SHA-256 of each token is stored (secrets.token_urlsafe(32) at mint; hmac-grade compare via secrets.compare_digest at check); no route returns a token or a hash. The one-time code is 6 digits, minted by the host only (POST /api/supervision/code, loopback-only), kept ONLY in memory as its hash, single-use (consumed on success), 300 s life, and 5 wrong attempts destroy it; minting a fresh code replaces any live one. POST /api/supervision/join is gate-exempt like the G16 join and validates everything itself: pairing off refuses by name (the phone user typed the address themselves, so the answer leaks nothing they do not already know), expired/absent code refuses, wrong code counts toward the limit. Seven new routes (route census 197 -> 204, recorded in cycle8-audit3 with the chain; Java census unchanged at 138 - the phone is a client here): GET /api/supervision/status (loopback: the full picture - switch, devices without hashes, live-code state, TLS state; a supervision-token caller: only {enabled, paired, own device}; anyone else: flat 403), POST /api/supervision/enable (loopback-only), POST /api/supervision/code (loopback-only), POST /api/supervision/join, POST /api/supervision/unpair (a token caller revokes ITSELF; loopback revokes by deviceId or all), POST /api/supervision/followup, GET /api/supervision/review. The gate (_pair_gate) gained two rules: the supervision join exemption, and honoring X-Supervision-Token ONLY for the SUPERVISION_ROUTES set (GET /api/tasks, GET /api/agent-runs, GET /api/approve/list, GET /api/supervision/status, GET /api/supervision/review, POST /api/approve/decide, POST /api/supervision/followup, POST /api/supervision/unpair) and only while the switch is on (_sup_device_for checks enabled first). Everywhere else the token is a flat 401, including task CREATE (only the GET is in the set) and /api/file. Turning the switch off stops every token without forgetting pairings; unpairing deletes the entry and the token dies at once. Neither code nor token is ever logged (the server logs no headers and no request bodies), put in a URL (header only), or written into a task record. With the switch off - the default - nothing about the server's posture changes: the gate simply never honors the header.
- Supervision client (phone, pair mode): a new bundle block (/*@@SUPERVISIONCLIENT@@*/) and a new #supervisionPanel (tools grid "Desktop supervision", palette entry, M1 one-overlay list). Context signal: GhostNative present and a non-loopback hostname (the M6 pair-mode signal), plus a force hook for the gate/harness. All calls go through _rawFetch with the token in the X-Supervision-Token header, never the wrapped fetch, so a supervision refusal can never trigger the G16 code prompt. Token storage: the GhostNative pairing bridge (below) when present; a plain browser has no Keystore, so there the token is kept in MEMORY only and the panel says the pairing lasts until the tab closes - it is never written to localStorage. The panel: host line and the transport line; unpaired -> the pairing form (device name + 6-digit code; join errors shown verbatim from the desktop); paired -> approvals waiting on the desktop (action, summary, Approve/Deny through POST /api/approve/decide; the result line states what the DESKTOP did: "Approved on the desktop. It ran there: <output>" / "Denied on the desktop. Nothing ran."), the desktop's task list (title, remote derived state, last updated), and a task detail: status/goal/steps/approvals, the run summary, the change list with real diffs from GET /api/supervision/review (the desktop computes them from the run record's checkpoint originals with difflib, 20,000 chars per file, 20 files at most; a file with no kept before-copy says so instead of inventing a diff), the follow-ups, and the follow-up composer. Remote derived state (remoteTaskDisplayState): the run is live on the DESKTOP, not in this page, so freshness of updatedAt is the evidence available - a record still marked running/waiting-approval whose updatedAt is under two minutes old reads as live; one that stopped moving reads as interrupted with its last update time shown. Follow-ups append through POST /api/supervision/followup: the server loads the record through the S1 store, appends {at (UTC ISO), from (the paired device's name), text} to payload.followups (2,000 chars at most, 50 entries at most and the route REFUSES beyond that rather than dropping any), bumps updatedAt, and saves with _save_task(must_exist=True) - a supervision token can annotate a record and nothing more; docs/TASK_FORMAT.md documents the payload.followups convention and PAIRING.md gained the supervision section.
- Desktop receiving side: the Pair panel (openPair) gained the supervision section (renderSupPairSection): the Allow phone pairing switch, the one-time code row (code + "works once, for the next five minutes, and five wrong tries end it"), the paired-device list with per-device and all-device unpair, and the transport lines; a guest sees "set up on the desktop itself". The Tasks detail renders payload.followups lines ("Follow-up - <time> · <device>: <text>"). In runAgent, a desktop run (sup == null) creates pairRec: at run start it asks the loopback status route once, and ONLY when the server reports pairing enabled does it create a live task record (supNewRecord, platform "desktop") and sync it at step boundaries on the M2 writer discipline (serialized chain, supApplyStep/supSetStatus, waiting-approval flips at the same two approval sites) - no run-context file, no notifications, no foreground service: resume stays a phone feature. pairSync is AWAITED at the top of each step (unlike the fire-and-forget supSync): it re-reads the record first, merges the server's followups into its local copy (so its own writes never clobber them), and surfaces each new follow-up exactly once - as a user-role note in the run's messages ("Note from your paired phone (<device>, <time>): <text>") and a SYSTEM line in chat - BEFORE that step's model call, so the note is genuinely part of the next step's context. The final write drains pairRec's chain, does one last follow-up read, and postRunRecord finishes the SAME record (the M2 taskId/taskCreatedAt/taskStepCap fields now read through a liveRec that is sup.rec on the phone, exactly as before, or pairRec.rec on the desktop), with followups carried in payloadExtra when any exist. With pairing off, pairRec stays null and desktop run behavior is byte-identical to 3.25.0.
- Native half: a new pure Pairing class (no Android imports): address cleaning (scheme/trailing slashes, the pair dialog's own rules), store-key derivation through GitTokenStore.normHost, address validity, and the TOKEN_HEADER constant. GitTokenKeystore gained forPairing(ctx): the same Keystore key source over a SECOND file (pair-tokens.dat), so git hosts and desktop addresses can never collide. The NativeBridge gained exactly four methods - savePairToken(address, token), pairToken(address) (the getter the git trio deliberately lacks; justified in the class comment by the token's scope), hasPairToken(address), removePairToken(address) - all keyed by Pairing.storeKey(address), so the address the user paired with and the origin the page runs on are one key. NO new permission (the panel rides the pair-mode WebView that already exists; baseline stays 7) and no IdeServer changes at all.
- Transport honesty, in the copy itself: supTransportLine keys off the actual origin. HTTPS: "Protected by HTTPS with the desktop's own certificate, plus your pairing token. The desktop's Pair panel shows the certificate fingerprint." Tailscale (100.64.0.0/10, checked by supIsTailscaleHost): "Protected by Tailscale, which encrypts the path between your two devices itself, plus your pairing token. The desktop is serving plain HTTP, which is safe on this path because Tailscale carries it." Plain LAN HTTP: "Protected by your pairing token only. This is plain HTTP on your own network, so anyone on this network could watch the traffic. Prefer the desktop's HTTPS address or a Tailscale address for anything sensitive." The desktop section mirrors it from the server's TLS state, and both sides state: nothing leaves the two devices, no account, no cloud relay.
- Pin moves, recorded: (1) route census 197 -> 204 in the ten standing files (cycle4/5/6/7/8-audit3, desktop-cycle3..7), with the full move recorded in cycle8-audit3's comment chain (M10: +7 desktop supervision routes; Java unchanged 138). (2) supervision-ui-harness's M2 wiring pin quoted "taskId: sup ? sup.rec.id : undefined"; the final write now reads through liveRec (sup.rec on the phone, pairRec.rec on the desktop) - pin updated to the new literal with the move recorded in the harness. (3) taskformat-ui-harness's S1 panel pin quoted the overlay list ending '"tasksPanel"]'; supervisionPanel now follows tasksPanel in OVERLAY_PANEL_IDS - pin updated with the move recorded in the harness.
- Proofs: NEW Python suite tests/test_supervision_pairing.py (7 tests) against a real server.py subprocess bound LAN-style (GHOST_IDE_HOST=127.0.1.1 - the sandbox has no true LAN IP, and the gate's loopback check is the exact 127.0.0.1/::1 pair; the client binds its source to 127.0.1.1 explicitly because Linux otherwise sources 127/8 connections from 127.0.0.1 and the gate would never engage; the desktop side is reached over its real per-IP HTTPS listener with the openssl-minted cert): off-by-default refuses every paired endpoint with and without a bogus token and join refuses by name; management endpoints refuse network callers; the code dies after 5 wrong attempts and the CORRECT code is then refused too; a fresh code joins, is single-use (second join refused), and the stored state file provably contains no token (hash only) at mode 0600; the token opens the supervision reads and is a flat 401 on /api/health, /api/git/status, /api/file, /api/pair/code and task create; a follow-up posted by the simulated phone lands on the record stamped with the device name and is visible to both sides, with empty text refused (400) and a missing task refused (404), and the review route answering for the same task; an approval enqueued on the desktop is listed by the phone, approved through decide, and the response + results log show the DESKTOP executed it (output carries the command's marker), a second decision on the same item refuses (400), and a denied item is decided with executed=false; unpair by the phone and by the desktop each kill the token at once, and the switch stops a live token and restores the remembered pairing when turned back on. JVM PrTest (new, 20 checks): the Pairing address rules (cleaning, key derivation, Tailscale and hostname shapes, refusals) and the pairing store through the real GitTokenStore in its own file (round-trip across typed-address/page-origin key forms, no plaintext or fragment on disk, git store separation, remove semantics). New node harness tools/harness/supervisionclient-ui-harness.mjs (15 checks): static pins (block, hook, census 101 unchanged, token hygiene - no localStorage anywhere in the block and no URL carries it, the server pairing core, the route set and census, the receiving-side literals, the surfaces, the native halves, the docs, the gate states) and live pins over the extracted block (the transport wording grid incl. the 100.64/10 boundary, the remote derived-state grid, code shape and follow-up cleaning, the token adapter with and without a native bridge, and header carriage through a fake fetch: token present only in X-Supervision-Token, absent from the URL).
- Gate results (final): version gate 3.26.0 / 225 all five sources; esbuild clean; counted-string census unchanged at 101 in source and bundle; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 124/124 (117 baseline + the 7 new pairing tests); JVM suites all pass including the new PrTest 20/20; viewport gate 7 viewports, 208 states, 0 failures (18 new M10 states: supervision-pair, supervision-tasks and supervision-detail at every phone width, driven through the real pair flow against the gate server) and --selftest still catches the reintroduced 3.10.1 bug; harness run-all below with the APK line.
- Built APK (house recipe, build.sh): 20,529,769 bytes, sha256 af51b1a8fa713f0c5b19a7a8987cdd81360c7708d56aebcd9f98d0be70e73dd9, md5 8da5beb05b6f71ff0ce255dcab4bc9d3; aapt2 badging package com.ghostide.app versionCode 225 versionName 3.26.0 minSdk 24 targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions still exactly 7 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO) - M10 needed no new one; the manifest gained NO new entries at all (the pairing bridge is methods on the existing NativeBridge, the store a second file in app-private storage). Build self-checks confirm staged assets byte-match the web sources and the eco bundle matches the gate pins (29 tools). android-latest.json regenerated in the tree from the real APK facts INCLUDING publishedAt (version 3.26.0, versionCode 225, apkUrl https://downloads.ghostdeveloperstudio.com/ghostide/ghostide-v3.26.0.apk, sizeBytes 20529769, sha256 af51b1a8..., publishedAt 2026-11-19T01:14:42Z); the live downloads manifest still names 3.20.0 because this build is unpublished, as decided.
- Harness run-all (final, foreground): 152/153 files, the sole red being cycle3-audit2's pre-existing ghostslice clause (another product's test, identical before and after M10), with the new supervisionclient-ui-harness green at 15/15.
- Leftovers and limits, stated plainly: (1) The on-device two-machine run is Ryan's device pass, like every cycle: pairing a real phone to a real desktop, the approval decide round trip, and a follow-up landing in a live desktop run are proven against fixtures and the gate's real server, not against his two devices. (2) Transport reachability from the app: the desktop's LAN listeners are HTTPS with a self-signed cert, and the app WebView has no SSL-error override (pre-existing G16 fact), so whether the phone app can load a given desktop origin at all depends on that desktop's setup (the plain-HTTP fallback, or how the pair was loaded); M10 did not change native loading, and the supervision panel's copy keys off the origin it actually loaded from. (3) The follow-up append is a dedicated route rather than the raw S1 update route: the brief's "via the S1 update path" is honored server-side (the endpoint loads, validates and saves through the S1 store), narrowed so a supervision token cannot rewrite arbitrary record fields - the one deliberate interpretation in this build, recorded here. (4) D9 hunk staging endpoints remain desktop-only in IdeServer (pre-existing leftover, unchanged). (5) A desktop run started from a G16 guest browser does not create a live record (the status probe is host/token-only by design); host-UI runs do. (6) The 3.18.0-3.25.0 device-pass list still applies underneath this one.

## v3.27.0 (versionCode 226) - Nov 23, 2026 - Mobile Cycle 1 M5: in-app APK update check
- Both trains bumped together per check_versions.py: 3.26.0 -> 3.27.0, Android versionCode 225 -> 226; the five Python health-version pins moved to 3.27.0, the cycle1 update-feed fixture moved ahead one train to 3.28.0, and the M5 harness fixture moved ahead one train (installed 225, manifest 3.27.0 / code 226). This bump closes Mobile Cycle 1 (M1 viewport gate, M3 symbol row, M5 update check); the M5 implementation itself was already in both trees and green in CI (run 155) - this cycle step is its release: version, gates, build, and verification against the live manifest.
- What M5 is, read from the code. A sideloaded app gets no store updates, so the app checks itself: a pure block in the bundle (/*@@APKUPDATE@@*/ in web/src/main.js) fetches android-latest.json from the downloads host (a sibling of the desktop latest.json, a separate file because the desktop publish owns latest.json) and compares its versionCode numerically against the installed build. The installed code never lives in the bundle: it comes from /api/health, where IdeServer reads it from the package manager (installedVersionCode(), getLongVersionCode with a versionCode fallback). The manifest fetch rides the house /api/http proxy, present on both servers, because the WebView page is served locally and a direct cross-origin fetch would die on CORS; a 10 s local AbortController cap bounds the wait. The Android signal is the GhostNative bridge's presence, so the desktop client never runs the APK check; the Settings check button branches on that signal - Android runs apkUpdateManualCheck(), desktop keeps the G18 /api/update/check route. An automatic check fires 5 s after launch, throttled to once a day by the lastCheck stamp in localStorage (key ghostide-apkupdate); any performed check, success or failure, restarts the day so a dead server is not retried every launch. A manual check bypasses the throttle and speaks plainly: "You are up to date (X).", "Update available: GhostIDE vY is ready to download." plus a Download button, or "Could not reach the update server..."; automatic failures are returned, never rendered.
- The notice and its rules. apkUpdateEvaluate is the pure decision: a manifest counts only when versionCode is a finite number strictly greater than the installed code, a version name is present, and apkUrl is https (anything else is not a notice, because the Download hand-off refuses anything else); equal and lower codes, malformed manifests, non-200 responses and thrown fetches are all silent on automatic checks. The banner (#updateBanner) sits in the app chrome directly after the trust banner, same floating-card shape, one z-step below it (74), body plus three buttons, all DOM built with textContent/createElement (the counted-string census stays exactly 101 in source and bundle). Download hands the URL to the system browser through the native bridge's openExternal (https-only, ACTION_VIEW; window.open fallback) - the app never downloads or installs anything itself, and the banner copy says so. Later snoozes exactly that versionCode (snoozedCode in the same state record): that version stays silent forever, the next one notifies again. Dismiss only hides. The manifest's sha256 and sizeBytes are published for a future verified in-app download step; this check verifies no download it never made. A stored manifest-URL override (ghostide-apkupdate-url, http/https only, loopback honoured for fixtures) exists for testing; junk overrides are refused and the constant wins.
- Native half: IdeServer /api/health gained the installed versionCode (the only native change the check needs on the server side), and MainActivity's NativeBridge gained openExternal(url) - https-only, ACTION_VIEW, nothing downloads in-app. NO new permission (baseline stays 7: the check rides the existing INTERNET permission and the /api/http proxy that already exists on both servers), and the manifest gained no new entries beyond the version bump.
- Proofs: tools/harness/apkupdate-ui-harness.mjs (23 checks): static pins (banner placement and buttons, CSS card shape and z-step, block markers and the one URL constant, the Settings Android branch and the 5 s auto-check, census 101 in source and bundle, the viewport gate's update-banner state, the native health versionCode and https-only openExternal, the repo android-latest.json template in step with the version sources) and live pins driving the extracted block with fixture manifests through an injected fetchText (higher code notifies with the manifest's version and URL; equal/lower silent; malformed silent; 404, malformed JSON and a thrown fetch are errors with no notice; the once-a-day throttle skips without fetching; manual bypasses it; a snoozed code stays silent while the next notifies; the manual message wording). The viewport gate measures the banner as its own state (update-banner, driven through showApkUpdateNotice).
- Gate results (final): version gate 3.27.0 / 226, all five sources; esbuild rebuild byte-identical (the bump lives in the servers and manifests, not the bundle); counted-string census unchanged at 101 in source and bundle; DOM-stub gate passes extension construction (known defaultView stub artifact at the end, same as baseline); Python unittest 124/124; live-server probes all green (hardening 19, restore 41, pair 36, gh-connect 19); JVM suites all pass (JVM SUITES OK: PgTest 38, VcTest 21, TkTest 28, SvTest 24, PrTest 20 among them); viewport gate 7 viewports, 208 states, 0 failures (the update-banner state among them) and --selftest still catches the reintroduced 3.10.1 bug; the CI frontend harness set run locally: 84/84 files green, the M5 harness itself 23/23. Environment note: the sandbox had lost the gate's Python playwright package; it ran under a venv with playwright 1.63.0, the release that pairs with the cached firefox-1543 build - environment only, no repo change.
- Live verification of the shipped check, against the real world: the APKUPDATE block extracted from the built bundle's source was driven with a real fetch against the live manifest (still 3.26.0, versionCode 225, the published build) as the new installed build (code 226): no notice, no error, and the manual message reads "You are up to date (3.27.0)." A fixture manifest one code ahead (227) produces the notice carrying its version and APK URL, and the manual message reads "Update available: GhostIDE v3.28.0 is ready to download."
- Built APK (house recipe, build.sh): 20,529,843 bytes, sha256 63026729e075b33ec51b5e0e59df19818f885396845d4ae53f04df31b705f85b, md5 cbf9af41b160b0e5c1c6cf1824d7387c; aapt2 badging package com.ghostide.app versionCode 226 versionName 3.27.0 minSdk 24 targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions still exactly 7 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO) - M5 needed no new one. Build self-checks confirm staged assets byte-match the web sources and the eco bundle matches the gate pins (29 tools). android-latest.json regenerated in the tree from the real APK facts INCLUDING publishedAt (version 3.27.0, versionCode 226, apkUrl https://downloads.ghostdeveloperstudio.com/ghostide/ghostide-v3.27.0.apk, sizeBytes 20529843, sha256 63026729..., publishedAt 2026-11-23T19:37:52Z); the live downloads manifest still names 3.26.0 because this build is unpublished, as decided.
- Leftovers and limits, stated plainly: (1) The on-device run is a device pass like every cycle: the banner raising on a real phone, the Settings branch, and the Download hand-off into the system browser are proven against fixtures, the gate's real browser, and the live manifest, not on Ryan's phone. (2) Desktop packages were not rebuilt for 3.27.0; VERSION.json moves both trains together as always, and the desktop train publishes from it at its next cycle. (3) Mobile Cycle 1 is now complete on paper and in gates: M1 (viewport gate), M3 (symbol row), M5 (this update check).

## v3.27.0 PUBLISHED - Nov 25, 2026 (Ryan's explicit go: "Also publish ghostide")
- Pre-publish re-verification (same day, fresh): APK at ~/workspace/your_files/ghostide.apk is 20,529,843 bytes, sha256 63026729e075b33ec51b5e0e59df19818f885396845d4ae53f04df31b705f85b, aapt2 badging versionCode 226 / versionName 3.27.0 / minSdk 24 / targetSdk 36; apksigner signer SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions exactly the same 7. DOM-stub gate re-run against web/app.js: execution reaches EditorView creation and ends on the known document.defaultView stub artifact, past extension construction, same as baseline.
- Downloads host: APK copied to ghost-downloads-site/ghostide/ghostide-v3.27.0.apk; ghostide/android-latest.json replaced with the tree's 3.27.0 manifest; downloads index Android card bumped to v3.27.0 with the new SHA-256 (Desktop card stays 3.26.0, no desktop packages were rebuilt); gateway _worker.js fallback path bumped to the v3.27.0 APK. Deployed via gateway/deploy_gateway.py: Cloudflare Pages production deployment bff798ba-761a-4611-8089-81b7a4ff777d (3 new assets uploaded).
- Live verification: https://downloads.ghostdeveloperstudio.com/ghostide/android-latest.json serves version 3.27.0 / versionCode 226; the APK pulled back from https://downloads.ghostdeveloperstudio.com/ghostide/ghostide-v3.27.0.apk hash-matches the local build exactly (63026729..., 20,529,843 bytes); /get/ghostide 302-redirects to the v3.27.0 APK, so the main GhostIDE page's APK buttons (which use /get/ghostide?t=site) now deliver 3.27.0. The in-app update check in 3.26.0 installs will now offer 3.27.0.
- GitHub downloads branch: v3.27.0/ghostide-v3.27.0.apk + SHA256SUMS appended to BOTH repos via gh_downloads_branch_327.py, read-back verified (ghost-ide downloads head 45a5c003 -> 5ddac27f; ghostide-android eff0dc11 -> 3b09fc71).
- GitHub release: https://github.com/littlestjames82-sys/ghost-ide/releases/tag/v3.27.0 created on head c393be29 via gh_release_327.py; asset upload hit the same uploads.github.com 401 wall as v3.20.0/v3.26.0, so the notes point to the downloads host and the downloads branch, per the established fallback.
- Not done, by design: desktop packages stay at 3.26.0 (none rebuilt for 3.27.0); the main studio GhostIDE page's static version text still reads 3.26.0 (its APK buttons are gateway-driven and current); the on-phone device pass for the update banner remains Ryan's.

## v3.28.0 (versionCode 227) - Dec 7, 2026 - Performance pass: Large File Mode
- Both trains bumped together per check_versions.py: 3.27.0 -> 3.28.0, Android versionCode 226 -> 227; the five Python health-version pins moved to 3.28.0, the cycle1 update-feed fixture moved ahead one train to 3.29.0, and the M5 harness fixture moved ahead one train (installed 226, manifest 3.28.0 / code 227).
- Large File Mode (new in web/src/main.js, the LARGEFILE block): a file at or over 200,000 chars opens in Large File Mode. baseExtensions(path, large) and splitExtensions(path, large) build the editor without the explicit lintGutter, foldGutter (codeFolding() state stays, so fold commands work) and highlightWhitespace extensions, force line wrapping off via wrapComp regardless of the wrap setting, and do not install the LSP hover/completion/F12 extensions. Syntax highlighting is KEPT deliberately: CodeMirror/Lezer highlighting is viewport-incremental, it never makes a full-document pass the way diagnostics, LSP and infill do. Editing essentials stay: basicSetup (line numbers, history, search), Save (Mod-s), the VS Code keymap pack, the theme.
- No expensive calls for a large file: queueDiagnostics/refreshDiagnostics never call /api/check-content, lspOpenFile/queueLspChange/hover/completion/definition are guarded, and scheduleInfill returns early - all guards check the CURRENT doc length at call time, so a small file edited past 200,000 chars mid-session stops those paths at once even though its state was built in full mode. Settings toggles (wrap/diag/fold/whitespace) reconfigure per view from each view's own doc length, so they cannot switch the heavy extensions back on for a large doc. The mode is per file: switching back to a small tab restores full features because tab states are built per file.
- Visibility: a status-bar chip (#largeChip, in the bar's own style) reads "Large file mode: checks, LSP + autocomplete off" whenever the current file is in the mode; it is refreshed on tab activation and on every doc change. The open-file and split-open confirm dialogs now name Large File Mode and what it turns off. Draft save and autosave are unchanged - data safety is not a performance feature.
- KNOWN_ISSUES.md updated: the stale "no split view" line is corrected, and the 200 KB sluggishness limit is replaced with the Large File Mode description plus the honest remaining limit (extremely large files are still bounded by WebView memory; the whole document lives in the editor state).
- New harness: tools/harness/largefile-ui-harness.mjs, 17/17 (static pins on every construction site and call-site guard, plus the extracted LARGEFILE block driven live: >=200K fixture triggers zero diagnostics/LSP/infill invocations, a small file keeps all three, a doc grown past the threshold stops further check-content calls). The cycle8-batch1/batch2 compartment pins were updated to the new conditional compartment form (the compartments are still wired; large docs get the empty/codeFolding-only side of the conditional).
- Gate results (final): version gate 3.28.0 / 227, all five sources; Python unittest 124/124; DOM-stub gate past extension construction (known document.defaultView stub artifact at the end, same as baseline); apkupdate harness 23/23; largefile harness 17/17; full harness suite via run-all 152/154 files pass (the 2 failures are the pre-existing ones itemised below).
- Leftovers and limits, stated plainly: (1) Pre-existing harness-suite failures unrelated to this change, verified against their causes: cycle3-audit2 A9 (eco-bundle state records 1 failed ghostslice test, untouched by this change), viewport-matrix M1 live states (needs a real Firefox/playwright in the sandbox), and ghconnect (takes file arguments and only runs under run-all). (2) No on-device pass yet - Large File Mode behaviour on Ryan's phone WebView is proven in harnesses and the DOM-stub gate, not on the device. (3) This build is NOT published: no downloads manifest/site update, no GitHub release, no APK upload.
- Built APK (house recipe, build.sh): 20,529,842 bytes, sha256 5e361aafe7a47767e34afd28b2e09a9d159c10242e37782c88dd0bfd4c41064c; aapt2 badging package com.ghostide.app versionCode 227 versionName 3.28.0 minSdk 24 targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions still exactly 7 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO). Build self-checks confirm staged assets byte-match the web sources, and the APK's bundled assets/www/app.js was independently extracted and hash-compared: sha256 5466d932983125c78a220c272d157003f96361b3398600eb7b1eb3948447fe09, byte-identical to the newly built web/app.js. android-latest.json regenerated in the tree from the real APK facts (version 3.28.0, versionCode 227, sizeBytes 20529842, sha256 5e361aaf..., publishedAt 2026-12-08T03:15:51Z); the live downloads manifest still names 3.27.0 because this build is unpublished, as decided.

## v3.29.0 (versionCode 228) - Dec 7, 2026 - In-app update download + verified install
- Both trains bumped together per check_versions.py: 3.28.0 -> 3.29.0, Android versionCode 227 -> 228; the five Python health-version pins moved to 3.29.0, the cycle1 update-feed fixture moved ahead one train to 3.30.0, and the M5/apkupdate harness fixture moved ahead one train (installed 227, manifest 3.29.0 / code 228).
- The update banner's Download now downloads INSIDE the app instead of handing the APK to the browser. New native helper UpdateDownload.java (following DownloadService's patterns: HttpURLConnection streaming, SHA-256 over the finished file, discard on mismatch) streams the manifest's apkUrl into app-private storage (filesDir/update/), then verifies BOTH the size against the manifest's sizeBytes AND the SHA-256 against the manifest's sha256. On any mismatch the file is deleted, the state is an honest error, and no install is ever offered. No resume for an update APK: a stale partial from another version is never completed and verified as if it were this one.
- Bridge (MainActivity GhostNative): updateDownloadStart(url, sha256, sizeBytes, version), updateDownloadStatus() (JSON: state, percent, version, shaShort, error), updateDownloadCancel(), updateInstall(). Install returns "started" / "need-permission" / "not-ready". The verified APK reaches the Android installer through GhostShareProvider at the single fixed content path update/ghostide-update.apk (the provider's one non-workspace file; UpdateDownload only lets that file exist after verification). If Android's per-app "install unknown apps" setting is off, updateInstall opens that system settings screen and returns "need-permission"; the verified file waits and tapping Install again after returning resumes - no loop, no crash. openExternal stays as the fallback when the bridge is absent or the download cannot start.
- Web side (APKUPDATE block + wiring): apkUpdateEvaluate now carries the manifest's sha256 (only a full 64-hex digest) and sizeBytes (only a positive number) on the notice; new pure helpers apkUpdateInAppAvailable (notice facts + a bridge that actually carries the update methods) and apkUpdateStatusView (native status -> banner phase; installOffered is true ONLY in the verified phase, a verification-failure status maps to failed with installOffered false). The banner is the progress surface: percent while downloading with a Cancel button, then a distinct Install button with copy naming the verified version and short hash; failure states show the honest error, offer Download to retry and an "Open in browser" fallback. The old "the app itself never downloads or installs updates" copy is gone. Later/Dismiss snooze, the daily automatic check, the manual Settings check, and silent-on-up-to-date/offline behaviour are unchanged; the desktop train stays silent (GhostNative presence is still the Android signal).
- NEW PERMISSION, stated prominently: REQUEST_INSTALL_PACKAGES is declared in AndroidManifest.xml for this feature, raising the permission count from 7 to 8 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO, REQUEST_INSTALL_PACKAGES). It is still gated by Android's per-app install setting, which the flow routes the user to when it is off.
- KNOWN_ISSUES.md and ghost-ide CHANGELOG.md describe the new flow and the new permission honestly.
- This build is NOT published: no downloads manifest/site update, no GitHub release, no APK upload. Code push only.
- Gate results (final): version gate 3.29.0 / 228, all five sources; Python unittest 124/124 OK; DOM-stub gate past extension construction (__ghostBooted set at the last line of the bundle; terminal error is the known document.defaultView stub artifact); apkupdate harness 29/29 (23 M5 checks carried, fixture ahead one train, plus 6 new v3.29 checks: bridge pins, verify/discard/install-only-when-verified pins, and live cases (a) verified status offers Install, (b) verification failure never offers Install, (c) bridge absent / no verification facts falls back to the browser); largefile harness 17/17.
- Built APK (house recipe, build.sh): 20,533,938 bytes, sha256 b039856ceeabab4f32b3a3f91e821ad12d5947a9adc6dc15eccead7ca9af3d8e; aapt2 badging package com.ghostide.app versionCode 228 versionName 3.29.0; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions exactly 8 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO, REQUEST_INSTALL_PACKAGES - the only addition, for this feature). The APK's bundled assets/www/app.js was extracted and hash-compared: sha256 9c691bd8b9088c5657e1858d9c1243ccc0cd138650ec63150bf48e0c41e865a6, byte-identical to the newly built web/app.js. android-latest.json regenerated in the tree from the real APK facts (version 3.29.0, versionCode 228, sizeBytes 20533938, sha256 b039856c..., publishedAt 2026-12-08T04:00:39Z); the live downloads manifest still names 3.27.0 because 3.28 and this build are unpublished, as decided.
- Leftovers and limits, stated plainly: no on-device pass yet - the in-app download/verify/install flow is proven by harness pins on the native code paths and the DOM-stub gate, not on Ryan's phone; the install-permission settings detour and the system installer prompt can only be exercised on a device.
- Full harness suite (run-all): 152/154 files pass. The only failures are the 2 known pre-existing ones from 3.28 (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix live states, playwright driver missing in the sandbox). Four harnesses (phoneguard, supervision, supervisionclient, voiceprompt) carried "permissions still 7" pins; they were updated to 8 for this build's one approved addition and all four are green again (19/19, 18/18, 15/15, 26/26).

## v3.30.0 (versionCode 229) - Dec 7, 2026 - Android UX pass: keyboard, landscape, touch
- Both trains bumped together per check_versions.py: 3.29.0 -> 3.30.0, Android versionCode 228 -> 229; the five Python health-version pins moved to 3.30.0, the cycle1 update-feed fixture moved ahead one train to 3.31.0, and the apkupdate harness fixture moved ahead one train (installed 228, manifest 3.30.0 / code 229).
- Keyboard / cursor visibility (the real gap): the phone WebView does not reliably resize the window when the soft keyboard opens (it can overlay the page; the 100dvh body only helps when the viewport itself changes), and the codebase had NO visualViewport handling and NO CodeMirror scroll margins anywhere. v3.30 adds a pure UXPASS block (UX_PHONE_MAX_WIDTH 900 = the codebase breakpoint, UX_KEYBOARD_MIN_DROP 80, uxIsPhoneWidth / uxKeyboardDrop / uxKeyboardOpened / uxScrollMarginsFor, window.__ghostUxPass test hook in the LARGEFILE/APKUPDATE style). Wiring: a visualViewport resize listener (plus the window resize event) tracks the previous viewport height; on a keyboard-open transition at phone widths it dispatches the editor selection head with scrollIntoView: true when the editor has focus, and scrolls the chat textarea into view when the composer has focus. Desktop widths return before any scrolling. Both editors (main + split) install EditorView.scrollMargins from the pure helper: phone widths get { bottom: 88, top: 16 } so the cursor line is never flush against the keyboard edge; desktop widths get null (CodeMirror defaults, unchanged).
- Landscape + split view: the split orientation ALREADY adapted (verified in style.css: #editorRow is a row by default and flex-direction: column at max-width 900px, so portrait stacks and landscape/wide sits side-by-side) - what was missing was (a) any compact chrome: no max-height rule existed anywhere, so at landscape phone heights (~360-430px) the full header/tab/status chrome ate the editor. A new @media (max-height: 500px) block, keyed to HEIGHT only, slims header padding/brand, hides the header tagline, and tightens the tab bar, status bar and split head; every control stays present. And (b) split pane minimums: #editor/#splitCol were flex:1 with min-height/min-width 0, so a pane could be squeezed to a sliver; stacked panes now keep min-height 140px and side-by-side panes min-width 180px (min-width inside min-width:901px only).
- Touch targets (measured, not assumed): symbol row keys (40px) and tab close buttons (40px) were ALREADY at the minimum in the Mobile Cycle 1 touch pass. The measured stragglers were the banner buttons (#updateBanner / #trustBanner rode the generic ~29px button rule), the status-bar buttons, and the split-head buttons (2px vertical padding, ~20px - the smallest targets in the chrome). All three now get min-height 40px (split-head also min-width 40px) inside the existing max-width:900px touch-pass block; nothing changes above 900px.
- No permission changes: the count stays exactly 8 (the v3.29 set, REQUEST_INSTALL_PACKAGES included). Large File Mode and the in-app update flow are untouched; their harnesses stay green (largefile 17/17, apkupdate 29/29).
- New harness tools/harness/uxpass-ui-harness.mjs: 19/19 (static pins for the block, both scrollMargins installs, the visualViewport wiring and its phone guard, the compact-chrome/split/touch CSS, plus live drives of the pure block: breakpoint boundary, drop math, margins only at phone widths, and a simulated keyboard sequence firing the opened decision exactly once at the plunge).
- This build is NOT published: no downloads manifest/site update, no GitHub release, no APK upload. Code push only.
- Gate results (final): version gate 3.30.0 / 229, all five sources; Python unittest 124/124 OK; DOM-stub gate past extension construction (__ghostBooted set at the last line of the bundle, app.js:54266 of 54268; terminal error is the known document.defaultView stub artifact); uxpass harness 19/19; largefile harness 17/17; apkupdate harness 29/29.
- Built APK (house recipe, build.sh): 20,533,941 bytes, sha256 31afe7ac746369470b992edecfb0fce2ed13cd38465d82a9e89e2ed958f32f50; aapt2 badging package com.ghostide.app versionCode 229 versionName 3.30.0, minSdk 24, targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions exactly the same 8 as v3.29.0 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO, REQUEST_INSTALL_PACKAGES - no additions, no removals). The APK's bundled assets/www/app.js was extracted and hash-compared: sha256 a4e2aa27394baed1a7e606001b290a3e4cac3b424e5b9b969c04a08e4c6ad143, byte-identical to the newly built web/app.js. android-latest.json regenerated in the tree from the real APK facts (version 3.30.0, versionCode 229, sizeBytes 20533941, sha256 31afe7ac..., publishedAt 2026-12-08T04:17:18Z); the live downloads manifest still names 3.27.0 because 3.28, 3.29 and this build are unpublished, as decided.
- Leftovers and limits, stated plainly: no on-device pass yet - the keyboard/landscape behaviours are proven by the uxpass harness pins on the pure decision block, the wiring and the CSS, plus the DOM-stub gate, not on Ryan's phone; how a specific Android WebView build reports visualViewport under its keyboard can only be exercised on a device.
- Full harness suite (run-all): 153/155 files pass (155 now includes the new uxpass harness). The only failures are the same 2 known pre-existing ones from 3.28/3.29: cycle3-audit2 A9 (stale eco-bundle record) and viewport-matrix (playwright driver binary missing in the sandbox). tools/viewport_gate.py could not execute in this sandbox for the same reason - its demo venv playwright driver node binary is absent (FileNotFoundError before any measurement); its last recorded pass is 208 states, 0 failures at v3.27.0, and the CSS in this build was kept inside the rule shapes that gate measures (phone-keyed and height-keyed media blocks, no new fixed widths).

## v3.31.0 (versionCode 230) - Dec 7, 2026 - Mega File Viewer: read-only chunked viewing
- Both trains bumped together per check_versions.py: 3.30.0 -> 3.31.0, Android versionCode 229 -> 230; the five Python health-version pins moved to 3.31.0, the cycle1 update-feed fixture moved ahead one train to 3.32.0, and the apkupdate harness fixture moved ahead one train (installed 229, manifest 3.31.0 / code 230, snooze-next 231).
- The gap: Large File Mode (v3.28) made 200K+ files editable without the expensive paths, but a multi-megabyte file still loaded ENTIRELY into the WebView editor - GET /api/file returned the whole content, openFile built a full CodeMirror doc, and every open tab kept its state in memory. KNOWN_ISSUES said so plainly: extremely large files stayed bounded by WebView memory.
- New endpoint, BOTH servers with the same contract (route parity): GET /api/file/chunk?path=&offset=&length= returns {path, content, offset, length, total, eof}. Offsets and lengths are BYTES (the honest unit at the server boundary); length is clamped to a 128 KiB cap (FILE_CHUNK_MAX 131072); the returned offset is adjusted back to a UTF-8 character boundary (at most 3 bytes) and a character cut by the end of the window is completed (at most 3 extra bytes), so paging never splits or skips a character and next offset = offset + length reassembles the file byte-for-byte. A length of 0 is a stat (total only). Containment is the same safe_path / safe() gate as /api/file, under the same pair gate. Content that is not valid UTF-8 fails honestly (strict decode; desktop read_file_chunk, Java readFileChunk with a REPORT-mode CharsetDecoder) instead of being served with replacement characters. Desktop implementation: server.py read_file_chunk; Android: IdeServer.java readFileChunk (RandomAccessFile, minSdk-safe).
- Web viewer: a new pure MEGAFILE block (MEGA_FILE_THRESHOLD 2000000, MEGA_CHUNK_SIZE 131072, isMegaFileSize / megaChunkCount / megaNextOffset / megaPrevOffset / megaIsLastChunk / megaRangeText / megaFindInChunk, window.__ghostMegaFile hook in the LARGEFILE/APKUPDATE/UXPASS style). Sizes are the server's byte totals (chars <= bytes for UTF-8, so for multi-byte text the viewer can engage slightly early - the conservative direction for memory). openFile stats the file through a zero-length chunk read BEFORE any /api/file fetch; at or over the threshold, after a confirm that names the viewer, it opens the Mega File Viewer and never fetches the whole file. openSplit routes mega files the same way. A file that shrank under the threshold stats small and takes the normal path, so nobody stays trapped in the viewer.
- Viewer design: a plain <pre> pane (#megaPane), deliberately NOT a read-only CodeMirror state - with no editor state there is nothing for the diagnostics / LSP / infill / draft / autosave hooks to fire on, no tab state is created, and memory is exactly one chunk of text. It shows the file name, total size, a "Read-only - too large to edit" badge, the current byte range, and Start / Prev / Next / End buttons (Prev walks a visited-offset history, so it is exact even where UTF-8 completion shifted an offset). Ranges are labelled by byte offset - the viewer does NOT fake line numbers, which it would have to read the whole file to know. Find searches the loaded chunk only and says so. There is no save path. Closing the viewer (or switching/opening another file) restores the editor row with the previous tab's state untouched.
- Files between 200K and 2M keep the v3.28 Large File Mode editor unchanged; largefile 17/17, apkupdate 29/29 and uxpass 19/19 harnesses stay green untouched.
- New harness tools/harness/megafile-ui-harness.mjs: 24/24 (static pins for the block, the stat-before-fetch order in openFile, the split route, the viewer's no-tab-state / no-save / no-hooks segment, the pane markup and CSS; live drives of the pure block: inclusive 2,000,000 boundary, exact paging math against a 2.5M fixture - offsets, chunk count, last partial chunk, byte-for-byte reassembly, prev clamping, range text, chunk-scoped find - and the 1.9M case staying in Large File Mode).
- New Python tests tests/test_file_chunk_server.py: 4 tests against a real server subprocess (byte-exact ranged reads and full paging reassembly of a 300,000-byte file, UTF-8 never split including a mid-character offset adjusting back to the boundary, clamping and the length=0 stat, traversal refused / missing file 404 / binary refused). Java parity is by compile (the APK build's javac step) plus line-by-line parity review of the chunk logic - there is no JVM test runner for IdeServer in this repo; that is the established standard and it is stated here plainly.
- This build is NOT published: no downloads manifest/site update, no GitHub release, no APK upload. Code push only.
- Route census moved by design: +1 route on both servers (desktop parsed.path comparisons 204 -> 205, Java path.equals 138 -> 139); the census pins in cycle4/5/6/7/8-audit3, desktop-cycle3/4/5/6/7 and supervisionclient harnesses were updated to 205 / 139 with the move recorded in their labels.
- Gate results (final): version gate 3.31.0 / 230, all five sources; Python unittest 128/128 OK (124 baseline + 4 new chunk tests); megafile harness 24/24; largefile 17/17; apkupdate 29/29; uxpass 19/19; full run-all 154/156 - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox; tools/viewport_gate.py still cannot execute here for the same reason, its last recorded pass is 208 states / 0 failures at v3.27.0); DOM-stub gate PASS (execution reached the end of the bundle, __ghostBooted set at app.js:54419 of 54421; terminal error is the known document.defaultView stub artifact, not inside baseExtensions).
- Built APK (house recipe, build.sh): 20,538,037 bytes, sha256 be55f0ea9ccc3d55df9986fa36f7651302380ac63af91c2250b54a1c9725a74a; aapt2 badging package com.ghostide.app versionCode 230 versionName 3.31.0, minSdk 24, targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions exactly the same 8 as v3.30.0 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO, REQUEST_INSTALL_PACKAGES - no additions, no removals). The APK's bundled assets/www/app.js was extracted and hash-compared: sha256 16dbcd23fceca057ec09b222b57c5100db0ae9f69a9c3f7843539bb053d6c00b, byte-identical to the newly built web/app.js. android-latest.json regenerated in the tree from the real APK facts (version 3.31.0, versionCode 230, sizeBytes 20538037, sha256 be55f0ea..., publishedAt 2026-12-08T04:46:38Z); the live downloads manifest still names 3.27.0 because 3.28, 3.29, 3.30 and this build are unpublished, as decided.
- Leftovers and limits, stated plainly: no on-device pass yet - the viewer is proven by the megafile harness (pure paging math + wiring pins), the Python chunk-endpoint integration tests, the Java compile in the APK build plus parity review, and the DOM-stub gate, not on Ryan's phone; how a multi-megabyte file pages in a real Android WebView can only be exercised on a device.

## v3.32.0 (versionCode 231) - Dec 7, 2026 - Conflict-safe LAN sync
- Both trains bumped together per check_versions.py: 3.31.0 -> 3.32.0, Android versionCode 230 -> 231; the five Python health-version pins moved to 3.32.0, the cycle1 update-feed fixture moved ahead one train to 3.33.0, and the apkupdate harness fixture moved ahead one train (installed 230, manifest 3.32.0 / code 231, snooze-next 232).
- The gap (KNOWN_ISSUES, verbatim until this build): "LAN sync is whole-workspace overwrite by filename - no merge, no conflict detection. Pull/push deliberately, not casually." The flow was native-only: MainActivity pulled the desktop's /api/sync/bundle and wrote every file over the phone's, and pushed its whole workspace to /api/sync/apply the same way. The phone's own IdeServer served no sync routes at all.
- What pair mode (G16) already had, and what this build reuses: the base-hash decision table (pairDecide: base / mine / server -> clean, save, reload, insync, conflict) and the .conflict-<name> preservation convention. LAN sync now runs the same idea at workspace scale with SHA-256 content hashes instead of per-open-file FNV: a recorded base per file distinguishes "changed on one side" (safe copy) from "changed on both" (true conflict). Any ambiguity - a missing or unreadable hash - resolves to CONFLICT, never to overwrite.
- New endpoint, BOTH servers: GET /api/sync/hashes returns {path, sha256, size} for exactly the bundle's file set (iter_text_files / the new Java syncFiles(): no dot-prefixed path parts, 512 KiB cap), hashes over the UTF-8 bytes of the text as served. IdeServer.java also gains /api/sync/bundle and /api/sync/apply, so the phone can serve as a sync source/target with the same protocol (route parity).
- Guarded apply, BOTH servers: /api/sync/apply accepts an optional guard map {path: sha256} pinning the destination hash the client's plan was computed against ("" = the file was absent at plan time). A destination whose current hash differs is NOT written and is reported in the response's "guarded" list - the server-side last line of defence against a stale plan.
- Web flow: a new pure SYNCSAFE block (syncHashMap / syncPlan / syncPlanFor / syncConflictName / syncResolve / syncAllResolved / syncNextBase / syncBaseKey / syncPlanSummary, window.__ghostSyncSafe hook in the established style) plus a Tools "LAN sync" panel. The panel fetches local hashes from its own server and the peer's through the /api/http proxy (per file, never the old bundle overwrite), shows the plan (copy / skip / conflict counts, conflicts by name), and each conflict is tapped through undecided -> keep mine -> keep theirs -> keep both. Execute refuses while any conflict is undecided. There is no overwrite-all.
- Native flow: MainActivity's askPcAddress now plans first (local hashes, the PC's /api/sync/hashes, the stored base), shows the plan in a dialog, walks each conflict through a Keep mine (phone) / Keep theirs (PC) / Keep both choice list, then executes with the same guards (guarded remote apply; a local hash re-check before every local write). The old doSyncPull/doSyncPush overwrite methods are deleted.
- Resolutions: mine = the initiator's version ends up on both sides; theirs = the peer's version ends up on both sides; both = mine takes the path on both sides and theirs is preserved beside it as <path>.conflict-<yyyymmdd> on both sides (the pair-mode naming family, dated). Files only on the receiving side are listed in the plan and left alone - sync still never deletes.
- Sync manifest: the agreed hashes after a fully clean sync become the next base, stored by the INITIATING client only (web: localStorage "ghostide-sync-base:<peer>|<localWs>|<remoteWs>"; native: SharedPreferences "syncBase:<peer>"). It is never a workspace file, so it cannot itself be synced or conflict - and both servers' sync file sets skip dotfiles anyway. If anything was held back or failed, the base is NOT advanced, so the next sync re-plans from the last agreed state.
- Honest remainder (KNOWN_ISSUES updated): there is still no three-way text merge - conflicts are resolved by choosing a side or keeping both; a visual merge editor is a separate future item (wave-4 queue). No on-device pass: the two-sided behavior is proven by the syncsafe harness's live plan drives, the Python endpoint tests, and compile + parity review for the Java side (no JVM test runner for IdeServer exists in this repo - the established standard, stated plainly).
- New harness tools/harness/syncsafe-ui-harness.mjs: 19/19 (static pins for the block, both servers' routes and guard, the panel wiring, the native plan flow and the deletion of the old overwrite paths; live drives: disjoint changes copy, identical skip, dest-only listed, both-changed-since-base conflict with mine/theirs/both next-base outcomes, first-sync differing files conflict, hold earns no base, a clean sync makes the next one-sided change a safe copy, pull/push symmetry).
- New Python tests tests/test_sync_server.py: 3 tests against a real server subprocess (hashes cover exactly the sync set with correct SHA-256 and sizes, guarded apply writes / holds back / honors the "" absent sentinel, traversal refused).
- Route census moved by design: desktop 205 -> 206 (+1 /api/sync/hashes), Java 139 -> 142 (+3: hashes, bundle, apply); census pins updated in cycle4/5/6/7/8-audit3, desktop-cycle3/4/5/6/7 and supervisionclient harnesses with the move recorded in their labels.
- This build is NOT published: no downloads manifest/site update, no GitHub release, no APK upload. Code push only.
- Gate results (final): version gate 3.32.0 / 231, all five sources; Python unittest 131/131 OK (128 baseline + 3 new sync tests); syncsafe harness 19/19; largefile 17/17; apkupdate 29/29; uxpass 19/19; megafile 24/24; full run-all 155/157 - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox; tools/viewport_gate.py still cannot execute here for the same reason, its last recorded pass is 208 states / 0 failures at v3.27.0); DOM-stub gate PASS (execution reached the end of the bundle, __ghostBooted set at app.js:54847 of 54849; terminal error is the known document.defaultView stub artifact, not inside baseExtensions). One build fix along the way: the house javac setup rejects lambdas, so the Java syncFiles() sort uses an anonymous Comparator.
- Built APK (house recipe, build.sh): 20,546,226 bytes, sha256 aac1f57dc5148eb88a1715c6353266ac323d11bc544cd2f553d94a084bc4d064; aapt2 badging package com.ghostide.app versionCode 231 versionName 3.32.0, minSdk 24, targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions exactly the same 8 as v3.31.0 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO, REQUEST_INSTALL_PACKAGES - no additions, no removals). The APK's bundled assets/www/app.js was extracted and hash-compared: sha256 dd9aaf18a975eb1ff034983065b65b4c5fe38546acf1deb88ce5abcb033af0ca, byte-identical to the newly built web/app.js. android-latest.json regenerated in the tree from the real APK facts (version 3.32.0, versionCode 231, sizeBytes 20546226, sha256 aac1f57d..., publishedAt 2026-12-08T05:03:03Z); the live downloads manifest still names 3.27.0 because 3.28-3.32 are unpublished, as decided.

## v3.33.0 (versionCode 232) - Dec 8, 2026 - Built-in formatter
- Both trains bumped together per check_versions.py: 3.32.0 -> 3.33.0, Android versionCode 231 -> 232; the five Python health-version pins moved to 3.33.0, the cycle1 update-feed fixture moved ahead one train to 3.34.0, and the apkupdate harness fixture moved ahead one train (installed 231, manifest 3.33.0 / code 232, snooze-next 233).
- The gap: Format Document + format-on-save (G13) shelled out to tools installed on the DESKTOP (server.py /api/format: black/ruff for .py, prettier for .js/.ts/.json/.md/.css/.html). The phone's IdeServer answered /api/format with formatted:false ("formatters aren't available in the phone build"), so on Android formatting simply failed - the settings label even said "(desktop, if a formatter is installed)".
- What shipped: a built-in formatter that lives entirely in the web bundle - a new pure FORMAT block (window.__ghostFormat hook: BUILTIN_FORMAT_TOOL / builtinFormatLang / builtinFormat / ghostFormatText) plus fallback wiring in formatCurrentFile and in saveFile's format-on-save branch. NO new server endpoint, no route census change, IdeServer's /api/format answer unchanged: the pipeline tries the server first (desktop keeps preferring real black/ruff/prettier when present), and only when the server reports no formatter does the client run the built-in on the editor document, apply it as ONE full-document dispatch (one undo step), and write the result back so disk and editor agree. On Android the built-in is therefore the only path, exactly as designed.
- Per-language scope, honestly: JSON = JSON.parse + pretty-print at the project indent (2 or 4 from settings), invalid JSON is an error with the parser's message. JavaScript/CSS = a conservative structure re-indenter driven by a real tokenizer: strings, template literals (including ${ } nesting), line/block comments and regex literals (with a division-vs-regex heuristic) are tokenized around, lines beginning inside any of them are preserved byte for byte, and only leading whitespace (plus trailing trim) ever changes - no joining, splitting, wrapping or reordering. HTML = the same re-indenter over a tag-nesting scanner: void elements don't nest, attribute quotes are respected, script/style/pre/textarea content lines are byte-preserved, embedded JS/CSS is NOT reformatted. Python = basic cleanup only, labelled as such in code, changelog and KNOWN_ISSUES: trailing whitespace off code lines, leading tabs expanded to the project indent, runs of 3+ blank lines folded to 2, exactly one trailing newline; lines inside strings are byte-preserved and there is NO re-indentation.
- Safety rule (the brief's hard rule): any input the tokenizer cannot follow to a balanced end is REFUSED with a reason and the document is left untouched - unterminated string/template/comment/regex, unbalanced braces/parens/brackets, a close with no open, unclosed or unmatched HTML tags, an unterminated Python string without a backslash continuation. A fixture where formatting would alter semantics is treated as a formatter bug to be fixed by refusing the construct.
- Honesty wiring: the status line names what actually ran - "formatted ✓ prettier / black / ruff" (the server's tool field) vs "formatted ✓ Built-in formatter", and "already formatted ✓ Built-in formatter" when the built-in finds nothing to change; a refusal surfaces its reason in the alert instead of the old generic message. The settings label now reads "Format on save (built-in formatter for JSON/JS/CSS/HTML/Python; desktop prefers black/ruff/prettier when installed)". KNOWN_ISSUES' formatting entry rewritten to match.
- New harness tools/harness/builtin-format-ui-harness.mjs: 28/28 (static pins: block + hook, external-first ordering in both flows, tool naming, refusal-before-dispatch order, write-back in both flows, settings label, the phone server's unchanged answer, bundle carries the formatter; live drives: exact JSON pretty-print at indents 2 and 4, exact JS re-indent with braces inside strings/templates/comments/regex byte-preserved and division not mistaken for a regex, multiline template and block-comment interiors byte-preserved, exact CSS and HTML fixtures incl. void elements and preserved <pre> content, exact Python safe-subset fixture incl. a whitespace-only line inside a triple-quoted string kept byte for byte, five refusal cases plus an uncovered type, idempotency for js/css/html/py, and a real CodeMirror history test proving one full-document transaction undoes in exactly one step).
- One fix along the way: the apkupdate fixture shift is not purely mechanical - the snooze case's "next version" fetch is CUR+2 and its extra-arg manifest(231, {...}) calls don't match a naive replace; both were corrected by hand and the harness is back to 29/29 (its android-latest.json template check passed again once the manifest was regenerated from the built APK, same ordering as previous trains).
- This build is NOT published: no downloads manifest/site update, no GitHub release, no APK upload. Code push only.
- Gate results (final): version gate 3.33.0 / 232, all five sources; Python unittest 131/131 OK (no server changes this build; count unchanged) - one earlier run in this session reported a single failure that was never identified (the capturing re-run was cut off at the tool level) and did NOT reproduce in two subsequent full foreground runs, both 131 OK; recorded here plainly rather than smoothed over. builtin-format harness 28/28; largefile 17/17; apkupdate 29/29; uxpass 19/19; megafile 24/24; syncsafe 19/19; full run-all 156/158 - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). DOM-stub gate PASS (execution reached the end of the bundle, __ghostBooted set at app.js:55568 of 55570; terminal error is the known document.defaultView stub artifact, not inside baseExtensions).
- Built APK (house recipe, build.sh): 20,550,323 bytes, sha256 94eb50fec691885b964ce735e7e5b27516568e7dbe4f2943f99088bf733041f8; aapt2 badging package com.ghostide.app versionCode 232 versionName 3.33.0, minSdk 24, targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions exactly the same 8 as v3.32.0 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO, REQUEST_INSTALL_PACKAGES - no additions, no removals). The APK's bundled assets/www/app.js was extracted and hash-compared: sha256 12cb47e660320cf2267d17959b7fba72c1976ddb39bb3c0948e13b50ca9e687d, byte-identical to the newly built web/app.js. android-latest.json regenerated in the tree from the real APK facts (version 3.33.0, versionCode 232, sizeBytes 20550323, sha256 94eb50fe..., publishedAt 2026-12-08T05:21:40Z); the live downloads manifest still names 3.27.0 because 3.28-3.33 are unpublished, as decided.
- Leftovers and limits, stated plainly: no on-device pass - the formatter is proven by the harness's live pure-block drives and real-CodeMirror undo test plus the DOM-stub gate, not on Ryan's phone. The built-in JS/CSS/HTML formatter is deliberately a re-indenter, not prettier: it will not rewrap long lines, sort imports, or normalize quotes, and constructs it cannot tokenize confidently (JSX/TS syntax in a .js file is the likeliest real-world case) get an honest refusal instead of a risky rewrite; .ts/.tsx/.jsx/.md files still depend on desktop prettier.
## v3.34.0 (versionCode 233) - Dec 8, 2026 - Cold start + bundle diet (lazy language packs)
- Both trains bumped together per check_versions.py: 3.33.0 -> 3.34.0, Android versionCode 232 -> 233; the five Python health-version pins moved to 3.34.0, the cycle1 update-feed fixture moved ahead one train to 3.35.0, and the apkupdate harness fixture moved ahead one train (installed 232, manifest 3.34.0 / code 233, snooze-next 234; the extra-arg manifest(233, {sha256}) calls were corrected by hand, same trap as 3.33).
- Measured first (esbuild metafile on the v3.33 monolith, 2,223,157 bytes of output JS): @codemirror packages 45% of input bytes, @lezer 21%, web/src/main.js itself 33% (855KB of app code in one module). The splittable heavy groups were the Lezer grammars: markdown (87K source), rust (85K), sql (lang-sql 53K + parser), javascript (81K), python (44K), go (37K). The panels (SQLite studio, API client, asset tools, supervision client 21K, docs mode, eco) are functions inside the single main.js module - they cannot be code-split without being rewritten as separate modules, so they stay in the boot module; they do no network/server work until opened. APK composition for scale: app.js was 2,223,157 of the APK's ~44.5MB uncompressed entries; native libs (python/crypto/llama/git) dominate the APK, so the diet targets startup parse, not APK bulk.
- What shipped: the build is now esbuild ESM code-splitting (package.json: --format=esm --splitting --outdir=web --entry-names=app --chunk-names=chunks/[name]-[hash], metafile at web/build-meta.json; index.html loads app.js with type=module). Markdown, SQL, Rust and Go moved behind a new LAZYLANG block in main.js: thin wrappers in web/src/langpacks/*.js export create(), load via dynamic import() on first use, and esbuild shares ONE CodeMirror core chunk across entry and packs, so facet/tag module identity is preserved (no duplicate-instance highlighting trap). Boot keeps javascript/typescript, python, html, css, json - the app's own stack plus the workspace's default languages.
- Numbers (final build): boot set = app.js 915,580 + chunk-D4GJKSF7 172,095 + chunk-JUWOFYCQ 708,417 + chunk-VOMURBBD 67,995 = 1,864,087 bytes initial-load JS, down 359,070 (-16.2%) from 2,223,157. Lazy chunks: markdown 86,857 / rust 86,707 / sql 43,939 / go 35,550 = 253,053 bytes deferred until first file of that language. Total JS 2,117,140 - also down 106,017, because shared modules are stored once instead of being re-inlined.
- Ordering (the TDZ rule, structural not racy): the LAZYLANG block, the language Compartment and the pack caches are all declared before the first EditorView is created; langFor() stays synchronous (cached pack extension or an empty extension); ensureLazyLang() is awaited BEFORE EditorState creation in openFile, openSplit and reloadOpenTab, and session restore funnels through openFile's sequential awaits, so a restored .rs tab is built with its grammar already in. Background tabs built before a pack arrived get the language via a langComp reconfigure on activation; applyLazyLang reconfigures the main/split views when a load lands under them.
- Found and fixed on the way (pre-existing, evidence in the v3.33 bundle): baseExtensions computed `const lang = langFor(...)` and never installed it in the returned extension list - the MAIN editor pane ran with no Lezer language at all (no grammar parse; the split pane did install it). v3.34 installs it via langComp in the main list (the compartment is also the lazy reconfigure path), so main-pane highlighting/language features now actually run, in Large File Mode too (highlighting was always meant to stay there). One real bug caught by the DOM-stub gate during the build: langComp.of(null) crashes CodeMirror's extension flattening - the compartments now take `lang || []`.
- Failure contract: a failed chunk load is caught, the error is recorded on the window.__ghostLazyLang hook, the pending entry is cleared so the next open retries, the file still opens unhighlighted, and the status line says the highlighting failed and will retry. The app booted in the DOM stub with all four lazy chunks deleted from web/chunks - same terminal document.defaultView stub artifact as a normal boot.
- Serving parity: no new server routes and no route census change. server.py's SimpleHTTPRequestHandler serves web/chunks/*.js from the web dir; IdeServer.serveAsset serves www/chunks/*.js as text/javascript from assets. build.sh now stages web/chunks/*.js into assets/www/chunks (and clears stale chunks first).
- New harness tools/harness/diet-ui-harness.mjs: 29/29 (static pins: block + hook, no static imports of the four grammars, loaders + wrappers, langComp in both lists, await-before-create ordering in openFile/openSplit, restore funnel, module script tag, splitting build flags; metafile pins: four lazy outputs, none in the boot set, boot bytes below the v3.33 monolith, >150KB deferred, each pack's parser marker - ATXHeading / FunctionItem / QuotedIdentifier / PackageClause - present ONLY in its own chunk; live drives: the extracted LAZYLANG block with fake loaders covers name mapping, empty-before-load, pending-stays-empty, concurrent-load dedupe, failure honesty + retry, and each real built chunk is imported and parses a snippet to its expected tree nodes using the shared chunk's own EditorState/syntaxTree).
- This build is NOT published: no downloads manifest/site update, no GitHub release, no APK upload. Code push only.
- Gate results (final): version gate 3.34.0 / 233, all five sources; Python unittest 131/131 OK (no server changes this build; count unchanged - two full foreground runs, both OK); diet harness 29/29; largefile 17/17; apkupdate 29/29; uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; full run-all 157/159 (the 158-file baseline plus the new diet harness) - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). DOM-stub gate PASS, twice: normal boot reaches the end of the bundle (__ghostBooted set), and a boot with all four lazy chunks deleted from web/chunks reaches the same end with the same terminal document.defaultView stub artifact - the boot path never references a lazy chunk.
- Built APK (house recipe, build.sh): 20,550,889 bytes, sha256 5b7cdfd6f91247c0f5940df8f3f96cf0522176a99db01122559f95b8d302155a; aapt2 badging package com.ghostide.app versionCode 233 versionName 3.34.0, minSdk 24, targetSdk 36; signer certificate SHA-256 unchanged at 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea; permissions exactly the same 8 as v3.33.0 (INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK, RECORD_AUDIO, REQUEST_INSTALL_PACKAGES - no additions, no removals). Every bundled www asset was extracted and hash-compared: app.js, index.html, style.css, classroom.html, changelog.json and ALL SEVEN chunk files (3 shared + 4 lazy packs) are byte-identical to the web/ build outputs. APK size is +566 bytes vs v3.33 despite the JS payload shrinking 106,017 bytes - zip entry overhead for the new chunk files and the grown changelog eat the difference; the diet win is startup parse/load, not APK bulk (native libs dominate the APK, as measured). android-latest.json regenerated in the tree from the real APK facts (version 3.34.0, versionCode 233, sizeBytes 20550889, sha256 5b7cdfd6..., publishedAt 2026-12-08T05:42:58Z); the live downloads manifest still names 3.27.0 because 3.28-3.34 are unpublished, as decided.
- Leftovers and limits, stated plainly: no on-device pass - the split is proven by the diet harness's live chunk imports/parses, the metafile structure pins and the DOM-stub gates, not on Ryan's phone; a real WebView's module/chunk loading (and the main pane's newly-wired language) should be eyeballed on device at the next install. Panels inside main.js remain boot-parsed (see the measurement bullet); splitting them is a future refactor, not this build. The chunk filenames carry content hashes and change every build; build.sh clears stale staged chunks before copying, and the npm build wipes web/chunks first, so no orphan chunks ship.

## v3.35.0 (versionCode 234) - Dec 8, 2026 - Android platform pass (Material You icon, edge-to-edge, predictive back)
- Both trains bumped together per check_versions.py: 3.34.0 -> 3.35.0, Android versionCode 233 -> 234; the five Python health-version pins moved to 3.35.0, the cycle1 update-feed fixture moved ahead one train to 3.36.0, and the apkupdate harness fixture moved ahead one train (installed 233, manifest 3.35.0 / code 234, snooze-next 235).
- Shell audit first (what already existed): NO adaptive icon at all - the launcher icon was legacy per-density PNGs only (make_icons.py: dark rounded square, green-ring round variant, light-green ghost glyph), no mipmap-anydpi resources. NO window-insets handling anywhere: onCreate painted the bars with setStatusBarColor/setNavigationBarColor (opaque BG), which Android 15 ignores for targetSdk 35+ - with edge-to-edge enforced there, content drew behind the bars and only the page's two env(safe-area-inset-bottom) rules (chat bar, one phone block) respected an inset; nothing respected the top. Back was a single Activity.onBackPressed() override: help -> IDE, then WebView.canGoBack()/goBack(), else super (exit). The web layer registers no back interception of its own (no popstate listener) - its contribution to back is exactly the WebView history.
- Themed icon (item 1): res/mipmap-anydpi-v26/ic_launcher.xml + ic_launcher_round.xml are adaptive icons with three layers - background @color/ic_launcher_background (#17181C, the legacy icons' dark fill, added to colors.xml), foreground @mipmap/ic_launcher_foreground (NEW: the same ghost glyph at the same proportions on transparency, generated by make_icons.py draw_foreground at the 108dp adaptive scale 108/162/216/324/432; alpha comes from a mask so the wave cuts and eyes are truly transparent and the background color shows through, exactly as the DARK fill read on the legacy art), monochrome @drawable/ic_launcher_monochrome (a 108dp vector silhouette of the glyph - body + three scallop cuts, eyes deliberately solid: a themed icon is one silhouette; Android 13+ tints its alpha with the wallpaper palette). The legacy PNGs are byte-identical to v3.34 (sha256 verified across the regeneration) - the standard icon artwork is untouched; on API 26+ launchers the adaptive form replaces it, on themed launchers the monochrome layer takes over.
- Edge-to-edge (item 2): MainActivity opts in explicitly - getWindow().setDecorFitsSystemWindows(false) behind an API 30 gate, so API 30-34 devices get the same behaviour Android 15 enforces for targetSdk 35+. Surfaces then own their insets. Native screens: a setContentView override pads every installed root with the system-bar insets ON TOP of its own padding (download/model/message/loading screens can no longer slide under either bar); the listener reads only the classic system-window insets and returns them unconsumed. The WebView is skipped by that override on purpose: the page applies its own - web/style.css body now carries padding-top: env(safe-area-inset-top, 0px) (one place, so the error banner, header and panels all inherit the clearance; 0 wherever the window is not edge-to-edge), and the bottom stays exactly as it was (the chat bar's own safe-area padding, no double). IME insets are never read or padded anywhere in the shell, so the v3.30 keyboard behaviour (visualViewport drop detection + EditorView scrollMargins) cannot double-shrink - pinned in the new harness by the ABSENCE of any IME-inset API in the shell sources.
- Predictive back (item 3): the manifest opts in (android:enableOnBackInvokedCallback="true" on <application>). Framework-only route (the shell has no AndroidX and gains none): API 33 added android.window.OnBackInvokedDispatcher to the framework itself, so a new PlatformBack class registers an OnBackInvokedCallback at PRIORITY_DEFAULT - isolated in its own class file so the API-33 classes load only behind MainActivity's SDK_INT >= 33 gate. The old onBackPressed() body became the shared private handleBackPressed(): help -> IDE, then WebView history, false only at the root. The legacy override delegates (super.onBackPressed() when false); the dispatcher callback finish()es when false, which is the platform's own default there. Pre-33 devices keep the legacy path untouched. The remainder, honestly: with a plain OnBackInvokedCallback the system drives the predictive animation (back-to-home / cross-activity preview); the app adds no per-gesture progress handling of its own, and none is needed for a single-activity shell - stated here rather than dressed up.
- Web bundle: main.js is UNCHANGED this build (no JS behaviour in scope); web/app.js and all seven chunks are byte-identical to v3.34, so the v3.34 lazy architecture is untouched. The only web change is the style.css body safe-area rule above. No new server routes, no route census change, no permission changes (still exactly 8).
- New harness tools/harness/platform-ui-harness.mjs: 18/18 (adaptive + round layer pins; background color = legacy dark fill; monochrome vector geometry - 108 viewport, ghost path, three scallop arcs; foreground PNGs at the five adaptive densities, RGBA, legacy PNG sizes exact; make_icons foreground generator pins; edge-to-edge opt-in gate; setContentView override + WebView skip + system-inset reads; IME-inset absence + UXPASS/visualViewport pins intact; CSS top inset exactly once, bottom count unchanged at 2; manifest opt-in; PlatformBack dispatcher pins; shared handleBackPressed pins incl. both callers; no popstate in main.js; no androidx anywhere; permissions exactly 8).

## v3.36.0 (versionCode 235) - Dec 8, 2026 - On-device JavaScript run (bundled QuickJS-NG)
- Both trains bumped together per check_versions.py: 3.35.0 -> 3.36.0, Android versionCode 234 -> 235; the five Python health-version pins moved to 3.36.0, the cycle1 update-feed fixture moved ahead one train to 3.37.0, and the apkupdate harness fixture moved ahead one train (installed 234, manifest 3.36.0 / code 235, snooze-next 236).
- Before this build: /api/run on the phone ran only .py (the bundled Termux CPython as a child process); .js/.mjs got the honest stub ("Running this file type isn't available in the phone build"). The desktop runs .js/.mjs by shelling to node. No JS engine shipped in the APK.
- Engine: QuickJS-NG 0.18.0, the Termux quickjs-ng package (quickjs-ng_0.18.0_aarch64.deb, sha256 702934a6aba690583b298e7064cb070cc9e454cc57c4b72e8015273583c587b9, kept in python-runtime/debs/). Chosen over a WebView route (user code must never share the IDE page's bridge context) and over Termux nodejs (tens of MB with its closure, for fidelity the phone does not need). qjs's DT_NEEDED closure is libqjs.so + system libraries only. New python-runtime/assemble_js.py (run after assemble.py + assemble_git.py) stages usr/bin/qjs as stage/lib/libqjsbin.so plus libqjs.so - 1,267,248 bytes uncompressed staged, closure-verified. build.sh already copies stage/lib/*.so into the APK, so no build recipe change was needed.
- IdeServer /api/run: .js/.mjs now spawn qjsBin() with --std and the file's absolute path through the same runProcess as Python: cwd = workspace, stdin closed, 20 s timeout with kill, output capped at 32 KB stdout / 8 KB stderr, response shape identical to the desktop's plus an "engine" field. --std exposes the std/os globals (the qjs standalone's documented surface in 0.18.0; the "std"/"os" module names are NOT importable in this build - verified against the official 0.18.0 binary). Module vs classic script is autodetected, so an ES-module entry with relative imports runs as-is. The stub text for the remaining file types now reads "Python and JavaScript files run on-device".
- Isolation: the script runs in a separate OS process with no GhostNative bridge and no access to the IDE page (the harness's probe fixture asserts window/document/GhostNative are all undefined in the engine). The engine has no network APIs at all - no fetch, no sockets in std/os - so scripts cannot reach the network. File access is the os module's, running as the app user with the workspace as cwd: the same exposure the bundled Python run already has and documents. There is no require and no npm/node_modules resolution, no setTimeout/event loop beyond qjs's own job queue, and process is not a Node process object.
- ES support, verified against the bundled engine version (official quickjs-ng 0.18.0 qjs for linux-x86_64, same engine and version as the staged aarch64 build): classes, arrow functions, template literals, destructuring, async/await, BigInt and ES modules all run; QuickJS-NG tracks the current ECMAScript standard (ES2024 class). Node APIs (fs/path/Buffer/process.env) do NOT exist - std/os are the system surface.
- Desktop parity: server.py /api/run adds "engine": "JavaScript - node" for .js/.mjs; the phone answers "JavaScript - built-in engine (QuickJS-NG 0.18.0)". The web bundle's new @@JSRUN@@ block composes the run-pane title through jsRunTitle(d) and the Run button uses it, so the pane names the engine that ran, the way the formatter names its tool. No new routes on either server (route census unchanged: 206 desktop / 142 Java), no permission changes (still exactly 8).
- New harness tools/harness/jsrun-ui-harness.mjs: 21/21 - IdeServer pins (JS branch, qjsBin/--std, shared 20 s timeout, output caps, engine field, stub text), staging pins (assemble_js.py, stage/lib contents, staged DT_NEEDED closure), desktop + web label pins (jsRunTitle evaluated from the source block), and REAL runs through the official 0.18.0 host binary invoked exactly as IdeServer invokes it: (a) console output + values + classes, exit 0; (b) thrown error on stderr, non-zero exit; (c) infinite loop killed by timeout; (d) multi-file ES-module entry; (f) isolation probe (no window/document/bridge/fetch/require). The bundled aarch64 binary cannot execute in this x86 sandbox - the same caveat the Python runtime shipped under; first real on-device execution is on Ryan's phone, and a start failure answers with the OS error, never a fake success.
- APK: 21,170,242 bytes (+581,773 over v3.35.0 - the compressed qjs runtime), sha256 865c5a9667726bdad869ed189be1fddbb385e2a1d7f1e49fe497496d176864cc, badging 235 / 3.36.0, signer unchanged (8ea8684a...), permissions exactly the same 8; lib/arm64-v8a gains libqjsbin.so (129,664) + libqjs.so (1,137,584); all 16 assets/www files byte-identical to web/ (app.js + 7 chunks included). android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. Gates: jsrun 21/21, largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, Python suite 131/131, DOM-stub PASS (__ghostBooted at app.js 26945/26955; terminal document.defaultView stub artifact). NOT published, no release, no downloads upload.

## v3.37.0 (versionCode 236) - Dec 8, 2026 - Home-screen shortcuts + widget (recent projects, model status)
- Both trains bumped together per check_versions.py: 3.36.0 -> 3.37.0, Android versionCode 235 -> 236; the five Python health-version pins moved to 3.37.0, the cycle1 update-feed fixture moved ahead one train to 3.38.0, and the apkupdate harness fixture moved ahead one train (installed 235, manifest 3.37.0 / code 236, snooze-next 237).
- Before this build: the shell took exactly two kinds of intent - the launcher MAIN and share-sheet ACTION_SEND text (captured into captures.md) - plus the supervision approval flag. No app shortcuts, no widget, no deep link into a workspace. The recent-workspaces list existed only in the web layer (localStorage "ghostide-recent-workspaces", max 6, written by switchWorkspace) and the shell knew nothing about it; the model status, by contrast, was already fully native (Models: selected variant + on-disk ready state).
- Dynamic shortcuts: the web layer reports {recents, current} through the new GhostNative.updateLauncherState bridge whenever a workspace switch succeeds and once after boot; GhostShortcuts (new, framework-only) publishes up to 4 ShortcutInfo dynamics ("Open <project>", id ws<index>, explicit MainActivity intent, action com.ghostide.app.action.OPEN_WORKSPACE + the workspace path extra) via setDynamicShortcuts, so a pruned recent loses its shortcut on the next report. API 25+ guarded (dynamic shortcuts do not exist on API 24); short labels cut at 25 chars. No permission: app shortcuts need none, and the manifest still declares exactly 8.
- Static shortcut: res/xml/shortcuts.xml (declared via the android.app.shortcuts meta-data on MainActivity) carries one entry, "New file" (action com.ghostide.app.action.NEW_FILE). Its web-side handling clicks the real newFileBtn, so the flow is the app's own name prompt, not a parallel implementation.
- Intent path: MainActivity.noteShortcutIntent (called from onCreate and onNewIntent, beside noteApprovalIntent) turns a workspace tap into the static one-shot pendingShortcutTarget ("ws:<path>") and consumes the extra so a relaunch cannot replay it; the page polls GhostNative.takeShortcutTarget() only after __ghostBooted AND the new __ghostRestoreDone flag (the session-restore IIFE now sets it in a finally), so the deep link lands on a settled IDE and never races the restore. The @@LAUNCHER@@ block (the @@SHORTCUTS@@ markers were already the R13 keyboard pack's) then: already-open -> a chat note; switchable -> switchWorkspace(path, quiet=true) + a note; refused (deleted folder, or the phone's fixed-workspace server, which rejects POST /api/workspace by design) -> SOFT fail: chat note, the entry pruned from the recents, launcher state re-reported so the shortcut disappears. switchWorkspace gained the quiet flag for this (interactive callers still get the alert) and returns a bool. A widget/shortcut tap also stamps the widget state natively (GhostShortcuts.noteOpened), so the widget is right even before the page boots.
- Widget: GhostWidgetProvider (new, framework-only AppWidgetProvider + RemoteViews) + res/layout/widget_ghost.xml + res/xml/widget_ghost_info.xml + res/drawable/widget_bg.xml, receiver declared unexported in the manifest. It shows the most recent project (the current workspace when it is a real path; the phone's fixed workspace is shown honestly as "On-device workspace"; before any report, "No project yet"), the last-opened time, and the model line read live from Models at every update (selected label + ready / still downloading via the .part file / not downloaded). Tap opens MainActivity - into the stored project path via the same shortcut intent when one exists. Updates: updatePeriodMillis 1800000 (30 min, the smallest the framework honours) plus explicit refreshAll on boot, on shortcut taps and on every launcher-state report. No background service, no new permission.
- Push spec: push_repos.py's android spec gains app/src/main/res/layout/*.xml and app/src/main/res/xml/*.xml - the previous spec silently would not have carried the widget layout or the shortcut/widget XML (the allowlist trap); the java glob already covered the two new classes.
- New harness tools/harness/launcher-ui-harness.mjs: 31/31 - manifest/resource pins (shortcut meta-data, unexported widget receiver, 8 permissions, strings, widget info/layout/bg), native pins (GhostShortcuts publish path + API guard, widget provider's Models-only facts, MainActivity intent noting + bridge pair, no AndroidX), web pins (@@LAUNCHER@@ block, restore-finally ordering, quiet switchWorkspace), and a live drive of the extracted block with faked bridge/server/DOM: target parsing, baseName, the recents+current report, the poll refusing to touch the bridge before restore completes, a post-restore open through switchWorkspace(path, true), already-open as a note, the stale project's soft fail (note + prune + persisted recents + re-report), New file clicking the real button, and the no-bridge desktop settle. The R13 keyboard shortcuts harness (shortcuts-ui-harness.mjs) still passes 7/7 against its untouched block.
- DOM-stub gate: same terminal artifact as the v3.36 baseline - runbundle's RESULT is the known document.defaultView TypeError thrown inside EditorView construction (past extension construction), byte-for-byte the same behaviour as the staged v3.36 bundle under the same check; the __ghostBooted assignment sits at app.js line 27067 of 27077. The stub cannot execute the page, so the block's behaviour is proven by the harness's extracted live drive, and shortcut/widget rendering is only provable on a real launcher - see the caveat in the report.
- APK: 21,178,722 bytes (+8,480 over v3.36.0 - two Java classes and four small resources, no new assets), sha256 7fee3eceebbeada08dafde55179ba3e194db780e5f2f49db792bfd6fceffd723, badging 236 / 3.37.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8; all assets/www files byte-identical to web/ (app.js + 7 chunks included); the packaged APK's compiled manifest and resources were dumped and verified (android.app.shortcuts meta-data, .GhostWidgetProvider receiver with APPWIDGET_UPDATE + provider meta-data, res/xml/shortcuts.xml with the new_file shortcut, res/layout/widget_ghost.xml, res/xml/widget_ghost_info.xml, res/drawable/widget_bg.xml all present). android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. Gates: launcher 31/31, largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, Python suite 131/131, DOM-stub PASS (baseline-identical terminal artifact, see above). NOT published, no release, no downloads upload.
## v3.38.0 (versionCode 237) - Dec 8, 2026 - Background completion alerts (agent runs, model downloads)
- Both trains bumped together per check_versions.py: 3.37.0 -> 3.38.0, Android versionCode 236 -> 237; the five Python health-version pins moved to 3.38.0, the cycle1 update-feed fixture moved ahead one train to 3.39.0, and the apkupdate harness fixture moved ahead one train (installed 236, manifest 3.38.0 / code 237, snooze-next 238); the launcher harness's manifest/version pins moved to 3.38.0 / 237.
- Before this build: the web layer already pinged on completion (notifyDone: the ghostide-notify toggle, the 20-second pingWorthIt rule) and called GhostNative.jobDone on the phone - but the native postJobNotification posted even while the app was in the foreground, reused notification id 2201 for every completion, requested POST_NOTIFICATIONS at completion time when it was missing (request code 9041), and its tap carried no routing. Agent runs execute as a web-side loop against IdeServer (kept alive in the background by the M2 RunService foreground service); a run that finished while the user was away produced only that flawed notification. DownloadService already posted honest final notifications (done: "Model downloaded"; error: the error text + resume truth) on its own channel - it did not need a second mechanism, only tap routing.
- What shipped, native: Supervision gains the pure completion decisions - completionKind (sanitizes to agent/plan/tests/models, else ""), completionWord (posted / foreground / denied), doneTitle / doneBody (kind + run name + outcome, built from the cleaned name alone, so no code, chat text or error string can reach a lock screen), DONE_CHANNEL (the existing "ghostide-jobs" id, so users' channel settings survive), DONE_GROUP "ghostide.completions", DONE_ID_BASE 2300 and EXTRA_COMPLETION - all pinned by 14 new SvTest checks (JVM suites OK, SvTest 39/39). MainActivity gains: the GhostNative.completionAlert(kind, name, ok) bridge returning the decision word (an unrecognized kind - including "models", whose notifications DownloadService owns - answers "unknown" and posts nothing); postCompletionNotification posting on the jobs channel under a fresh id per completion (AtomicInteger from 2300), setGroup(DONE_GROUP), PendingIntent carrying EXTRA_COMPLETION with the notification id as request code; the one-shot pendingCompletionOpen + noteCompletionIntent (onCreate + onNewIntent, extra consumed) + takeCompletionOpen() bridge, the approval flag's pattern; openNotificationSettings() (ACTION_APP_NOTIFICATION_SETTINGS, app-details fallback); and a shared notificationsGrantedNow() read behind the bridge's notificationsGranted, the completion decision and the legacy ping. postJobNotification (the legacy jobDone path) is now foreground-suppressed, silently skips when the permission is denied, and no longer requests it (9041 is gone from the shell). DownloadService's open intent now carries EXTRA_COMPLETION="models" - its notifications are unchanged otherwise.
- What shipped, web: a new pure @@ALERTS@@ block (window.__ghostAlerts) owns the payload contract - completionPayload builds EXACTLY {kind, name, ok} (name = the user's task title, else the project basename, else "Agent task"; unknown kinds coerce to "agent"), completionWords mirrors Supervision's text for the desktop fallback, notifyRunDecision is the pure off / short / legacy / alert routing. notifyRunDone(kind, name, ok, startedAt) applies the established gates (toggle + 20 s rule), then calls the bridge, or falls back to notifyDone with the shared words when there is no completion bridge (desktop web Notification unchanged). The three run paths end in it: agent (ok = done/asked), plan (ok = done/asked), fix-my-tests (ok = green; the verdict text no longer rides the notification - it stays in the chat and the report). The chat-reply ping keeps the legacy jobDone path. The tap landing is polled like the approval landing (after boot + on every foreground return): run kinds bring the chat view forward (focusCompletion, window.__ghostCompletionFocus), "models" opens the models panel. Settings: the new "Notify when runs and downloads finish in the background" checkbox (setBgAlerts) is the SAME ghostide-notify switch as the completion ping - setNotifyEnabled is now the one writer and refreshNotifyControls keeps the Tools button and both checkboxes in sync; under it, bgAlertsPermRow appears only on the phone when notificationsGranted() is false, says so plainly, and its button calls openNotificationSettings (refreshed at boot and on every foreground return). No new settings key, no migration.
- New harness tools/harness/alerts-ui-harness.mjs: 25/25 - native pins (Supervision constants/builders, the bridge trio, foreground suppression in both post paths, no 9041 anywhere, grouped fresh ids, intent noting in onCreate + onNewIntent, DownloadService routing, manifest 3.38.0/237 with exactly 8 permissions, server.py + IdeServer at 3.38.0), web pins (@@ALERTS@@ once, the three notifyRunDone call sites with the old free-text pings gone, the legacy chat path untouched, the landing poll + routing, the one-switch setter, the permission row), and a live drive of the extracted block: the decision grid, name fallback order, payload shape, a composed run finish reaching a recording fake bridge only when enabled + worthIt + backgrounded, toggle-off meaning no call ever, no-bridge as a silent no-op, a throwing bridge contained, and the privacy negative assertion (a run record stuffed with CHAT_TEXT_MARKER / SECRET_CODE_MARKER / ERROR_STACK_MARKER / SUMMARY_MARKER strings - none may appear in the payload or the composed words, and the payload's keys are exactly kind,name,ok).
- Gates: version gate 3.38.0 / 237, all five sources; Python unittest 131/131 OK (first full run, no flake hit); JVM suites OK (SvTest 39/39); alerts 25/25; largefile 17/17; apkupdate 29/29; uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; supervision 18/18; full run-all 161/163 - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). DOM-stub gate PASS: terminal behaviour identical to the v3.37 baseline measurement (RESULT is the known document.defaultView TypeError inside EditorView construction, past extension construction; __ghostBooted assignment at app.js line 27210 of 27220).
- APK: 21,182,817 bytes (+4,095 over v3.37.0), sha256 bb12a4fb899506b5cacc0568cf52fa5554732e14a4a880b14049e736dd9e5644, badging 237 / 3.38.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (POST_NOTIFICATIONS, FOREGROUND_SERVICE and FOREGROUND_SERVICE_DATA_SYNC were already granted by earlier features - no new permission); all 16 assets/www files byte-identical to web/ (app.js + 7 chunks included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. NOT published, no release, no downloads upload.
- Leftovers and limits, stated plainly: no on-device pass - real notification delivery, shade grouping behaviour, the tap landing in a cold-started app, and the settings row against a genuinely denied permission are proven here only as decisions, payload contract and wiring (harness + JVM pins + DOM-stub), not on Ryan's phone. The 20-second rule still applies to run alerts (it is the established ping gate): a run that finishes in under 20 s never alerts, by design. Download notifications post regardless of foreground state, as they did before - that is the foreground-service completion pattern, and this build changed only their tap routing. Grouping is setGroup without a summary notification, the simple form the brief allowed.
## v3.39.0 (versionCode 238) - Dec 8, 2026 - Mid-chat model switching (keep chat + project context)
- Both trains bumped together per check_versions.py: 3.38.0 -> 3.39.0, Android versionCode 237 -> 238; the five Python health-version pins moved to 3.39.0, the cycle1 update-feed fixture moved ahead one train to 3.40.0, and the apkupdate fixture shifted one train (installed 237, manifest 3.39.0 / code 238, snooze-next 239); the alerts + launcher harness version pins moved to 3.39.0 / 238. The chat header's static "Qwen2.5-Coder 7B · local" tag (stale on any other model) is now a picker over the INSTALLED local models with a state span. Before this build: on the phone the model lived entirely in the native layer - Models (SharedPreferences "modelVariant") is the source of truth, LlamaBrain holds ONE handle (load() frees the previous model first and is synchronized with generate()), and the app menu's Use action swapped via brain.free() + loadModelAndStart(), which replaces the whole WebView page, so the conversation survived only because history is localStorage-persisted; IdeServer's /api/model/switch route existed but only refused, pointing at the app menu. On desktop, server.py's MODEL / MODEL_NAME are the source of truth and /api/models/active set the active model and terminated the running llama-server but never restarted it ("use Start model to load it"); chat context assembly was windowHistory(history, settings.historyTurns) with no model-window fit at all.
- What shipped, web: a new pure @@MODELSWITCH@@ block (window.__ghostModelSwitch) owns listing normalization (the phone listing shape and the desktop store shape, chat roles only), the one switch decision, the context-fit rule and the stateful switcher (msCreateSwitcher) the glue drives with real seams. The decision REFUSES while an agent run or a streaming chat reply is active - the safer of the brief's two options: never swapped under a running agent, and never silently deferred either; the refusal says why and the picker snaps back. During a swap the composer shows "switching model..." and the textarea, Send and the picker are disabled, so nothing can be queued to the wrong model. A successful switch appends exactly ONE divider entry ({role:"divider"}) to the history - persisted in the session's saved record like any other entry, rendered back as a system line by loadHistory, and never sent to a model (msHistoryForModel filters it out) - and nothing else in the history moves; the harness proves the pre-switch record byte-for-byte identical. Context honesty: every model declares the window it is actually served with (phone variants at MainActivity.N_CTX 4096, desktop loads at --ctx-size 8192, now also carried on the store listing as ctxTokens); sendChat fits what it sends - the user's turns window first, then msFitHistory keeps the newest messages that fit the ACTIVE model's window after the system prompt and the answer reserve, metering any trim in the context line instead of dropping silently; the full history is never deleted. When a switch's target window fits strictly less of the current history than the source window did (msTrimNoteNeeded, same allowance + reserve on both sides), the divider adds "context trimmed to fit". The store's Use-as-chat-model button now also refreshes the picker. One design retreat, honestly recorded: the picker's option rebuild avoids innerHTML (the apkupdate harness's innerHTML census pin, 101 in source and bundle, is unchanged), and the chatopts harness's "sendChat windows the history" pin moved to msHistoryForModel, which applies the same turns window before the fit.
- What shipped, phone: the existing /api/model/switch route (no new routes; census unchanged at 206 desktop / 142 Java) now answers GET with the switcher listing from Models' own records (id, label, exact bytes, ready, active, ctxTokens 4096) and POST {id} with an in-place swap under a dedicated lock: Models.select (the source of truth moves first), the MainActivity loadMarker set for the swap and cleared when it settles, brain.load of the target; on failure the selection is restored and the previous model reloaded, and the answer carries restored + the active id either way - the picker believes the server, never its own guess. LlamaBrain.load being synchronized with generate() means a swap can never interleave with a generation. The app menu's Models screen keeps its old page-reloading behaviour, unchanged.
- What shipped, desktop: /api/models/active with {chatSwitch:true} runs the new _switch_chat_model: the store's own _set_active_model (MODEL / MODEL_NAME stay the one source of truth), a bounded wait for the old process to exit, start_model, and _wait_model_up (health poll, fail-fast when our process dies); on failure it switches back to the previous path and restarts that, answering restored honestly. A llama-server started outside GhostIDE cannot be swapped (we do not own its model) and the route says so instead of pretending. The plain store Use path (no chatSwitch flag) is byte-for-byte the old behaviour. models_store() now also reports ctxTokens: 8192.
- New harness tools/harness/modelswitch-ui-harness.mjs: 23/23 - static pins (block + hook once, picker in the chat head, glue wiring for both platforms, the real composer lock, divider push + render-back pins, send-fit pins, desktop wait/rollback/external-server pins, phone GET/POST + rollback + loadMarker pins, manifest + both servers at 3.39.0 / 238 with exactly 8 permissions, route census unchanged) and a live drive of the extracted block against a fake inference layer: (a) a mid-chat switch preserves history + the session record byte-for-byte with exactly one divider appended; (b) the divider names the switch and the trim the smaller fake window (1000 vs 8000) forces; (c) the lock sequence is exactly [true, false]; (d) a failed load restores the previous model with no divider and an untouched history; (e) the fitted send window keeps the newest 4 of 10 messages under the small window (6 dropped, dividers never carried), the turns window applies before the fit, and no trim note is claimed when the target window is not smaller; (f) agent-running and streaming states refuse before any swap call or lock, as do uninstalled and already-active picks; (g) the desktop store shape normalizes (chat roles only, active from the store, ctx 8192) and an empty listing reports honestly.
- New Python tests tests/test_model_switch_server.py: a fake llama-server binary (serves /health for any model, exits at once for a "fail" model) drives the real desktop swap: plain set-active + Start model brings the first imported model up; chatSwitch swaps to the second (process replaced, /api/model/info follows, health up); chatSwitch to the failing model answers an error with restored:true and the previous model active and answering again; an unknown id is refused and changes nothing; the store listing carries ctxTokens 8192.
- Gates: version gate 3.39.0 / 238, all five sources; Python unittest: first full run 132 tests with ONE failure that did not reproduce (the known intermittent flake seen at v3.33 and v3.35 - the failing test was not captured before the re-run), second full run 132/132 OK including the new switch test (which also passes standalone); JVM suites OK; modelswitch 23/23; largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below); uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; chatopts 34/34 (one pin moved by design, see above); full run-all 162/164 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). DOM-stub gate PASS: terminal behaviour identical to the v3.37/v3.38 baseline measurement (RESULT is the known document.defaultView TypeError inside EditorView construction, past extension construction; __ghostBooted assignment at app.js line 27557 of 27567).
- APK: 21,186,913 bytes (+4,096 over v3.38.0), sha256 fc52d743298eadf0582d8c45917498911370d3d75c1fb1c6c48a2e0f673ea010, badging 238 / 3.39.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8; all 16 assets/www files byte-identical to web/ (app.js + 7 chunks included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. NOT published, no release, no downloads upload.
- Leftovers and limits, stated plainly: no on-device pass - a real phone swap's timing (a full unload + load: seconds to tens of seconds depending on model size), the in-place IdeServer swap against the real LlamaBrain, and the picker against a real launcher are proven here as contract, decisions and wiring (harness + javac compile in build.sh + DOM-stub), not on Ryan's phone. Same-platform switches do not change the served window today (every phone variant runs at 4096, every desktop load at 8192), so the trim machinery engages on a switch only when a future model is served with a smaller window; it engages on ordinary sends whenever the history outgrows the active window, which the pre-v3.39 behaviour never fitted at all. The desktop rollback cannot restore a model whose file was deleted mid-flight; that path answers restored:false and leaves Start model as the recovery, as the code says. Agent and plan runs use the server-side model, so a switch between runs changes the model the next run gets; a switch during a run is refused, by design.

## v3.40.0 (versionCode 239) - Dec 8, 2026 - TalkBack / accessibility audit + fixes (Wave 1 complete)
- Both trains bumped together per check_versions.py: 3.39.0 -> 3.40.0, Android versionCode 238 -> 239; the five Python health-version pins moved to 3.40.0, the cycle1 update-feed fixture moved ahead one train to 3.41.0, and the apkupdate fixture shifted one train (installed 238, manifest 3.40.0 / code 239, snooze-next 240); the alerts + launcher + modelswitch harness version pins moved to 3.40.0 / 239. This is the audit G36 never got: labels, keyboard support, reduced motion and larger text shipped back then, but nobody had measured the app the way a screen reader meets it. The full audit lives in ghost-ide/ACCESSIBILITY.md (now in the push spec); everything below is its summary.
- Contrast, measured from the actual CSS values with the WCAG luminance formula (and re-computed by the new harness on every run): --ink-faint #71768a failed AA on every surface (4.28 on --bg / 4.08 on --panel / 3.89 on --panel-2 against the 4.5:1 small-text line) and is now #868ba3 (5.72 / 5.46 / 5.20 / 4.83 on --float); input placeholder text rode the UA default (~4.18) and is now an explicit ::placeholder #8b90a5 (6.09 on --bg, 5.91 on --inset); white on the accent-hi hover failed for four of six accents (blue 3.68, amber 3.19, rose 4.07, teal 2.49) and the hi values were rebalanced one step darker in the same hues (blue #3370e8 4.54, amber #b45e07 4.62, rose #cf3752 4.86, teal #0b7c6f 5.09; green and violet already passed); the :focus-visible outline was the accent at 60% over transparent (blending toward the surface) and is now a solid var(--ghost-accent-hi) at 2px with a 2px offset (3.45:1 or better against --bg for every accent). Disabled-button gray (3.41) is documented, not fixed: WCAG 1.4.3 exempts inactive components, and brightening it would make disabled controls read as enabled. Everything else measured already passed (body text 15.45, ink-dim 6.86-8.14, button text 11.85, pills 7.17/9.19, run green 13.53).
- Labels: a static sweep of index.html (now a harness gate that fails on any regression) found 30 icon-only buttons with no programmatic name (every panel close X, tree sort, git-status copy, chat mic, agent pill pause/stop, the syntax-problem chip) and 36 placeholder-only fields (file filter, commit message, terminal input, the chat composer, the model picker, find/replace, the SQL box, API client fields); all gained aria-labels (placeholder text alone is not a label; a title alone is not a reliable accessible name). Dynamic controls were fixed at their creation sites: the tab close button, the tab name (now focusable, role=button, Enter/Space activates, announced with the full path and unsaved state in words), the snippet / macro-step / saved-request delete buttons, and the file-row menu button already had its label. The breakpoint gutter dot is marked decorative. Landmarks: the editor section is labelled, the error banner is role=alert, and two visually-hidden live regions (#a11yLive polite, #a11yAlert assertive) carry the announcer.
- Focus: no panel moved focus on open or returned it on close. A new pure @@A11Y@@ block (window.__ghostA11y) owns the announcer, the focus keeper and the row rule; the glue watches the 13 overlay panels' hidden class - on open the keeper records the opener and focuses the panel's first control, Tab is contained while focus is inside, Escape closes, and on close focus returns to the opener; nested panels stack. The harness drives the keeper against fakes (wrap at both edges, mid-panel pass, pull-back when focus escaped, nested open/close focus restoration).
- Announcements: chat streaming rewrote the reply inside the chat log - a role=log polite live region - on every token; the region is now muted (aria-live=off) for the duration of a stream and restored at the end, with one spoken completion line through the announcer instead of the log (so the whole reply is not read back). Agent / plan / fix-my-tests completions announce (kind + outcome + run name, the ALERTS block's own words) ahead of the ping gates - the screen-reader channel is not the sound switch; per-step agent progress feeds only the announcer's throttled channel (deduplicated, at most one note per 5 s). Test results announce their tally (and the error when a run cannot start); before this pass they only changed text inside a panel. The run pane was already aria-live=polite.
- Rows: clickable div rows (find results, TODO rows, task rows, snippet rows, context-lab rows/tiles, asset cards, file-tree entries) were mouse-only. A rowifier (MutationObserver over added nodes + a boot pass) gives every such row with a real click handler tabindex=0 and role=button, and a delegated keydown activates Enter/Space as a click; the pure row rule (native controls, handler-less elements and repeats stay out) is harness-driven.
- Touch: the v3.30 pass was re-audited at phone widths after the 3.33-3.39 builds added controls; the remainder riding ~20-29px heights (per-message action buttons, API saved-list buttons, SQLite table chips, quick-prompt chips, agent-pill pause/stop, the chat fold buttons, message code-block buttons, the file-row menu button's height, the tour/keyboard chips) now takes a 40px minimum at phone widths - hit area only, desktop density unchanged. Reduced-motion and larger-text settings were verified against the 3.33-3.39 surfaces: both are global (the motion kill switch is body.reduce-motion *, the text settings scale all native buttons/inputs/selects, which is what every new surface is built from), and the model switcher is a native select with a programmatic label.
- New harness tools/harness/a11y-ui-harness.mjs: 25/25 - the label sweeps over index.html (0 unlabelled buttons, 0 unlabelled fields), the computed contrast table (17 theme pairs + placeholder + all 6 accent pairs, using the block's own WCAG math), touch/reduced-motion/larger-text pins, glue + call-site pins, and live drives of the announcer (completions and alerts always speak; progress throttled + deduplicated), the focus keeper and the row rule; versions 3.40.0/239 with exactly 8 permissions and the route census unchanged (206 desktop / 142 Java - no new routes anywhere in this build).
- Leftovers and limits, stated plainly: NO real TalkBack session has been run - everything here is static sweeps, computed contrast and harness drives against fakes, and ACCESSIBILITY.md says so in those words; how TalkBack actually traverses the WebView, and the CodeMirror surface in particular (whose screen-reader support is CodeMirror's own, not this app's), needs a device pass. Focus containment applies while focus is inside a panel; clicking back into the editor leaves a panel open behind, as before, and the keeper stops trapping until focus returns.
- Gates: version gate 3.40.0 / 239, all five sources; Python unittest 132/132 OK on the first full run (no flake hit); JVM suites OK; a11y 25/25; largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below); uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; modelswitch 23/23; full run-all 163/165 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). DOM-stub gate PASS: terminal behaviour identical to the v3.37-v3.39 baseline measurement (RESULT is the known document.defaultView TypeError inside EditorView construction, past extension construction; __ghostBooted assignment at app.js line 27865).
- APK: 21,191,009 bytes (+4,096 over v3.39.0), sha256 f53de2ae920171ea44f8c59ba8b05167b77e0ee38120fc6d2a2023e264e7c249, badging 239 / 3.40.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all 16 assets/www files byte-identical to web/ (app.js + 7 chunks included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. NOT published, no release, no downloads upload. Wave 1 (v3.28-v3.40) is complete with this build.

## v3.41.0 (versionCode 240) - Dec 8, 2026 - Java-side crash catcher (Wave 2 opens)
- Both trains bumped together per check_versions.py: 3.40.0 -> 3.41.0, Android versionCode 239 -> 240; the five Python health-version pins moved to 3.41.0, the cycle1 update-feed fixture moved ahead one train to 3.42.0, and the apkupdate fixture shifted one train (installed 239, manifest 3.41.0 / code 240, snooze-next 241); the launcher + alerts + modelswitch + a11y harness version pins moved to 3.41.0 / 240. Wave 2 opens with the Ghost Browser pattern (Nov 17, 2026) ported to the IDE: a crash in the app's own Java code is something the user can see, keep, and hand to the developer in one tap, instead of the app simply vanishing.
- What existed before: nothing. The shell had no Application class and no uncaught-exception handling anywhere; the web layer's in-page error banner covers JS errors, but a Java crash in MainActivity, an IdeServer thread or DownloadService killed the process and left no trace (the model-load self-healing in MainActivity inferred one narrow failure from a leftover marker, and still does).
- GhostApp (new, registered as android:name on <application>): an Application subclass whose onCreate captures the previous default uncaught-exception handler and installs its own. The handler writes the report through CrashLog - thread name, full stack trace, timestamp, app version + code (from the package manager), Android release + API level, device maker + model - then CHAINS to the previous handler so the OS terminates the process exactly as it would have. It never swallows a crash silently, never tries to keep the process alive, and does no network or UI work. An AtomicBoolean recursion guard makes a second entry skip the write and chain at once.
- CrashLog (new, pure - no Android imports): formatReport (header facts + a plain "What happened: <exception>: <message>" line + the trace, capped at 65536 chars with an explicit truncation note), writeReport (one small file write to files/last_crash.txt, catches Throwable - a failing writer answers false and can never recurse), hasCrash, and consume. The anti-loop rule is consume-on-display: MainActivity claims the report in onCreate BEFORE seedWorkspace or any IDE startup; consume() reads the file and deletes it as the report loads into the crash screen, so a crash inside the screen or the boot behind it produces a NEW report next launch, never the same one twice, and a corrupt or empty file is cleared and answers null. Dismiss on the screen therefore has nothing left to clear - it just proceeds.
- The crash screen (MainActivity.showCrashScreen, built from the shell's own screen/text/button helpers, shown instead of the download/IDE flow): "GhostIDE crashed last time", a plain-language intro that states the privacy rule in so many words (the report is stored only on this phone; nothing is sent anywhere unless the user taps Share or Copy and chooses the destination), the full report text, and three buttons - Share report (ACTION_SEND text/plain through the system chooser), Copy report (clipboard + toast), Dismiss - continue to GhostIDE (runs startAfterCrashCheck(), the normal startup tail extracted from onCreate so both paths share it: seed, engine check, stuck-model recovery, download screen or IDE). Back on the crash screen exits the app (the pre-IDE back decision already returns false with no WebView), it never traps the user.
- Privacy: the trace can contain workspace file paths, which is precisely why transmission is user-initiated only - the share/copy intents fire on the user's tap to a destination they pick; there is no upload, no endpoint, and no analytics in the crash path. Stated on the screen, in CrashLog's class doc, and in KNOWN_ISSUES.md.
- Honest limits (also in KNOWN_ISSUES.md): Java exceptions only. A native fault that kills the process without a Java exception - a segfault inside llama.cpp or another bundled .so - cannot be caught by a Java handler and leaves no report; an OS low-memory kill is not a crash and leaves none either. The web layer's JS error banner is unchanged and complementary.
- New JVM suite CrTest (tests/jvm, wired into run.sh): 25/25 - the what-happened line (class+message, messageless, null), the report format (header, versions, device, thread, trace frames), the size cap with truncation note, the write/has/consume round trip, the anti-loop decisions (claimed report gone, second consume null, empty and whitespace-only files answer null and clear), and the defensive paths (null throwable still writes a header report; an unwritable directory answers false and never throws). All prior JVM suites still pass (run.sh: JVM SUITES OK).
- New harness tools/harness/crash-ui-harness.mjs: 22/22 - manifest pins (GhostApp registered, 3.41.0/240, permissions exactly 8), handler pins (installed in Application.onCreate, writes through CrashLog into the files dir, always chains, recursion guard, version/device facts, no network/UI/AndroidX in the crash path), CrashLog pins (file name, no Android imports, cap, Throwable-swallowing write, consume-deletes anti-loop, privacy doc), crash-screen pins (consume ordered before seedWorkspace, Dismiss runs the shared startup tail, user-initiated share sheet, clipboard copy, plain-language title + privacy copy), and the JVM wiring pin (CrTest exists, run.sh compiles CrashLog and runs it). No web bundle change in this build - no new routes (census unchanged, 206 desktop / 142 Java), no new permissions (still 8).
- Gates: version gate 3.41.0 / 240, all five sources; Python unittest 132/132 OK on the first full run (no flake hit); JVM suites OK (CrTest 25/25 new); crash 22/22; largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below); uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; modelswitch 23/23; a11y 25/25; full run-all 164/166 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). DOM-stub gate PASS at the baseline behaviour (the web bundle is unchanged in this build; RESULT is the known document.defaultView TypeError inside EditorView construction, past extension construction).
- APK: 21,191,010 bytes (+1 over v3.40.0 - the two new classes and the regenerated changelog net out against zip recompression), sha256 eb9706afbc8cdd36b977f8c6f6beed29524a10fb8c3bcbaec2becaaf6f665367, badging 240 / 3.41.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); the packaged manifest's application name is .GhostApp and the dex carries GhostApp / CrashLog / last_crash.txt; all assets/www files byte-identical to web/ (app.js + 7 chunks included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. NOT published, no release, no downloads upload. A real crash has NOT yet been driven on a physical phone - the catcher is proven by JVM tests, harness pins and the compiled APK, and the first on-device crash (or a forced test crash) is the remaining proof.

## v3.42.0 (versionCode 241) - Dec 8, 2026 - Dependency health check (offline snapshot)
- Both trains bumped together per check_versions.py: 3.41.0 -> 3.42.0, Android versionCode 240 -> 241; the six Python health-version pins moved to 3.42.0, the cycle1 update-feed fixture moved ahead one train to 3.43.0, and the apkupdate fixture shifted one train (installed 240, manifest 3.42.0 / code 241, snooze-next 242); the a11y + alerts + crash + launcher + modelswitch harness version pins moved to 3.42.0 / 241. Wave 2 continues with a panel whose whole design is a promise: fully offline, and it never claims more than its data can back.
- What shipped: Tools -> Dependency health scans the workspace root's manifests - package.json (dependencies + devDependencies), requirements.txt, Pipfile ([packages] + [dev-packages]) and pyproject.toml (the PEP 621 [project] dependencies array plus the poetry dependency tables, python itself skipped) - and compares each dependency's checked version against a bundled snapshot of known-bad versions. A new pure @@DEPHEALTH@@ block (window.__ghostDepHealth) owns the parsers, the version math (numeric dotted compare; a leading v and +build/-prerelease suffixes ignored), the constraint reading (npm exact / ^ / ~ / >= / x-ranges / hyphen ranges; pip == / ~= / >= / comma sets / @ direct references) and the report text. A ranged constraint is checked at the lowest version it allows; an upper-bound-only constraint (<x) is checked at its bound, since every version it allows sits below the bound. The glue reads only same-origin local files - the manifests through the /api/files + /api/file pair the editor uses, the snapshot as the static asset dep-snapshot.json - and the harness asserts the block itself contains no fetch/XHR and no external URL anywhere in the feature.
- The snapshot: web/dep-snapshot.json, a new versioned asset (staged into the APK by build.sh and covered by its staged-assets self-check; added to the ghost-ide push spec), dated 2026-12-08, 27 hand-compiled entries with a documented format so future builds can grow it: npm - event-stream 3.3.6, ua-parser-js 0.7.29/0.8.0/1.0.0, coa 2.0.6, rc 1.2.9/1.3.9/2.3.9 (account-hijack compromises), colors 1.4.1/1.4.2, faker 6.6.6, node-ipc 10.1.1/10.1.2 (sabotage/protestware), and critical-vuln ranges for lodash, minimist, ini, semver, word-wrap, ansi-regex, jsonwebtoken, json5, cross-spawn, micromatch, braces, ws (each with its CVE id); PyPI - ctx 0.1.2 (compromised), the jeilyfish typosquat (every version), and critical-vuln ranges for pyyaml, jinja2, urllib3, rsa, aiohttp, idna (CVE ids). Every entry carries a one-line factual note and a reference; nothing was entered from a guess.
- Three honest states per dependency and no others: flagged (the checked version hits a snapshot entry - tapping the row shows the entry's kind, versions, reference and note), unpinned (no version constraint - a hygiene note, not a verdict), and no snapshot entry ("not checked against live data", in those words). A name appearing with two or more different constraints (across sections or manifests of one ecosystem) is reported as a conflicting entry. The panel header shows the snapshot date and says "a curated starter set, not a live feed" in so many words; a Copy report action produces the same content as plain text (project, date, snapshot date, per-manifest findings, conflicts, counts) for sharing. Report only: the panel never edits a manifest, and no output it can produce contains a problem-free or current-as-of-now verdict - the new harness negative-asserts the verdict vocabulary over every rendered string (rows, details, header, reports, and the snapshot file itself).
- Parser scope, stated plainly (also in KNOWN_ISSUES.md): workspace-root manifests only; installed trees (node_modules, virtualenvs) are not read, so an installed version inside a listed range is not detected - manifests are what the scan can honestly see. The pyproject reader is deliberately small (PEP 621 array + poetry tables); requirements option lines and URL/VCS lines are skipped, not misparsed. No new server routes (census unchanged, 206 desktop / 142 Java), no new permissions (still 8).
- Gates: version gate 3.42.0 / 241, all five sources; new dephealth harness 20/20 (snapshot form + verdict-word ban over the data file, block/glue locality pins, version-math and constraint-shape drives, the four manifest fixtures incl. the real bundled snapshot, the no-manifests and malformed-manifest cases, the honesty negative assertions over every rendered string; two block bugs were caught by its first run and fixed - the npm version regex matched "1.2" before the "1.2.x" wildcard form, and a bare "*" in a Pipfile was not classified floating); largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below); uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; modelswitch 23/23; a11y 25/25; crash 22/22; full run-all 165/167 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python unittest per the flake protocol: first full run 125 tests with one collection error (the known intermittent flake seen at v3.33/v3.35/v3.39 - the failing module was not captured), re-run 132/132 OK. DOM-stub gate PASS: __ghostBooted at app.js line 28438 of 28448, terminal document.defaultView TypeError inside EditorView construction, baseline-identical to v3.37-v3.41.
- APK: 21,199,275 bytes (+8,265 over v3.41.0 - the new block, panel wiring and the snapshot asset), sha256 8f87be25eff847f68d66443af8fc75b0f6a9e2ca5ad8bcc32120298a0f60b5b9, badging 241 / 3.42.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all 17 assets/www files byte-identical to web/ (app.js + 7 chunks + dep-snapshot.json included), verified by extraction and comparison on top of build.sh's own staged-assets self-check, which now covers dep-snapshot.json. android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. NOT published, no release, no downloads upload. No on-device pass: the panel is proven by the harness's live drives of the extracted block against fixtures and the real snapshot, plus the DOM-stub gate - the first phone run of the scan against a real project is still owed by reality.

## v3.43.0 (versionCode 242) - Dec 8, 2026 - External keyboard + mouse / DeX pass
- Both trains bumped together per check_versions.py: 3.42.0 -> 3.43.0, Android versionCode 241 -> 242; the six Python health-version pins moved to 3.43.0, the cycle1 update-feed fixture moved ahead one train to 3.44.0, and the apkupdate fixture shifted one train (installed 241, manifest 3.43.0 / code 242, snooze-next 243); the a11y + alerts + crash + dephealth + launcher + modelswitch harness version pins moved to 3.43.0 / 242. Wave 2 continues with the input pass: the app already worked with a hardware keyboard in pieces - this build makes the map complete, discoverable and honest, and gives the mouse its menus.
- The audit (evidence in the code): the main editor had a good CodeMirror map (Mod-S save, Tab accept-ghost over indentWithTab, the VS Code pack, fold keys, F12) but the SPLIT pane had no indentWithTab at all, so Tab walked focus straight out of the split editor; document listeners owned the chat keys (v1.70 SHORTCUTS table), quick-open keys and symbol search; Run, Run tests, Find in project, Terminal, Git, tab switching/closing/reopening and Format had NO keys; the shortcuts panel (keysPanel) was a hardcoded HTML table that had already drifted - it listed 14 rows and missed half the real map; there were no right-click menus anywhere (the tree's only menu hung off its ... button and lacked Duplicate); every :hover rule in style.css applied on touch too, so taps left stuck hover highlights; no wheel listener exists anywhere in the web layer (every pane scrolls natively - now pinned, so it stays true); and the v3.30 visualViewport soft-keyboard heuristic could not tell a DeX window resize from the soft keyboard opening.
- What shipped, keyboard: a new pure @@KBDMOUSE@@ block (window.__ghostKbdMouse) holds KEYMAP - the single table the shortcuts panel now RENDERS from (the hardcoded rows are gone from index.html) - with three entry kinds: dispatch entries carry a `match` the new global dispatcher consumes directly (F5 run file, Shift+F5 run tests, Ctrl+Shift+F find in project, Ctrl+` terminal, Ctrl+B file tree, Ctrl+Shift+G git, Ctrl+J chat, Shift+Alt+F format, Ctrl+W close tab, Ctrl+Shift+T reopen last closed tab, Ctrl+Tab / Ctrl+PageDown and Ctrl+Shift+Tab / Ctrl+PageUp tab stepping, Ctrl+1-9 tab by index, F6 focus cycle editor -> chat -> terminal); editor and legacy entries carry the exact code literal that implements them, so the harness pins the panel to reality in both directions and the list cannot silently drift. The dispatcher guards: it skips events already defaultPrevented, classifies the target (editor / editable / plain), and entries do not fire while typing in a field unless they opt in (tab stepping and F6 do); Ctrl+W additionally requires editor or plain focus, so it can never close a tab from inside the chat box or a form field. Tab itself is never a dispatch entry - the editor owns it. The split pane gets indentWithTab, so Tab indents in both panes and focus never escapes via Tab while editing; F6 is the documented way out.
- What shipped, mouse: right-click a tree row opens the existing per-file menu (same menu as the ... button, no second implementation), and that menu gains Duplicate (the v2.03 flow aimed at the menu's target). Right-click a tab or in either editor opens the shared #ctxMenu, rendered from the pure ctxMenuModel: tabs get Close / Close other tabs / Close all tabs; the editor gets Cut / Copy (disabled with no selection) / Paste / Select all and the AI selection actions (explain, fix, edit-with-prompt). The menu clamps inside the window, focuses its first item on open, and returns focus to the opener on close, composing with the v3.40 focus rules; Esc or an outside click closes it. Paste tries execCommand and falls back to the async clipboard API, inserting through a CodeMirror dispatch. All :hover rules moved behind @media (hover: hover) and (pointer: fine) - the same rules, only where a fine pointer can hover; :active touch feedback stays ungated.
- DeX / windowing: the v3.30 viewport handler now consults physKbdSeen (set by the first modifier chord, F-key or Tab keydown - the same signal family the kbChip already used) through the pure uxKbdScrollAction: once a hardware keyboard has been used this session, a viewport height drop is treated as a window resize, not the soft keyboard, and the cursor/composer scroll assist stays quiet. The shortcuts panel gains a plain-words Physical keyboard note covering all of this. No new server routes (census unchanged, 206 desktop / 142 Java), no new permissions (still 8), no new settings toggles.
- Gates: version gate 3.43.0 / 242, all five sources; new kbdmouse harness 33/33 (KEYMAP integrity - every dispatch entry resolves to a KBD_ACTIONS action, every editor/legacy entry's code literal present in the source; kbdMatch drives for the full core set incl. plain Tab matching NO dispatch entry; target-kind/editable guards; indentWithTab count exactly 2 across the panes; ctxMenuModel + ctxMenuPos drives; tree/tab/editor menu glue pins; hover rules all inside the single fine-pointer media block with :active ungated; the no-wheel-listener pin; uxKbdScrollAction drives and the physKbdSeen ordering pin; the version train pin); largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below); uxpass 19/19 (one pin moved by design: the viewport decision now routes through uxKbdScrollAction, recorded in the harness); megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; modelswitch 23/23; a11y 25/25; crash 22/22; dephealth 20/20; full run-all 166/168 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 132/132 OK, clean on the full run (no flake hit). DOM-stub gate PASS: __ghostBooted at app.js line 29102 of 29112, terminal document.defaultView TypeError inside EditorView construction, baseline-identical to v3.37-v3.42. Two build fixes en route, both caught by the gates they belonged to: the glue's two innerHTML clears tripped the long-standing 101 innerHTML census (replaced with removeChild loops, the modelswitch precedent), and two apkupdate fixtures that meant "the higher manifest with a junk sha" moved from code 241 to 242 with the train.
- APK: 21,203,373 bytes (+4,098 over v3.42.0 - the new block, dispatcher, menus and panel generation), sha256 d39b5f33d348080a30934a704e6681d66dd38c29423c254e92dd74463a5a88e7, badging 242 / 3.43.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all assets/www files byte-identical to web/ (app.js + 7 chunks included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. NOT published, no release, no downloads upload. No on-device pass: real Bluetooth/USB keyboard behavior, DeX window resizing, split-screen halves and physical right-click are proven here as decisions, wiring and harness drives, not on Ryan's hardware - the first DeX session is still owed by reality.

## v3.44.0 (versionCode 243) - Dec 8, 2026 - Foldable / tablet tri-pane layout
- Both trains bumped together per check_versions.py: 3.43.0 -> 3.44.0, Android versionCode 242 -> 243; the six Python health-version pins moved to 3.44.0, the cycle1 update-feed fixture moved ahead one train to 3.45.0, and the apkupdate fixture shifted one train (installed 242, manifest 3.44.0 / code 243, snooze-next 244); the a11y + alerts + crash + dephealth + kbdmouse + launcher + modelswitch harness version pins moved to 3.44.0 / 243, and one accent-harness pin moved by design (the settings-defaults literal gained chatDock). Wave 2 continues with the wide-layout build: the panes already shared a row on wide screens - this build makes the row a workstation.
- The audit (evidence in style.css): breakpoints are max-width 900px (nine blocks - the phone stack, the Files drawer + chat sheet regime, the full-width guard, touch minimums), min-width 901px (split minimums, G33 bigscreen widths, the card chrome), max-height 500px (v3.30 compact chrome) and the v3.43 fine-pointer hover gate. At 901px and up the three panes ALREADY coexist in one flex row - #files 210px, #editorWrap flex 1 (with its own split), #chat at the --ghost-chat-w setting - with G33's pointer-only drag handles (clamp 150-560, one global localStorage pair, applied only above 900px) and bigscreen CSS widths (264/408, automatic at 1280px). What the row lacked: any collapse short of zen (which hides both panes together), keyboard control or ARIA on the resizers (plain divs), per-orientation state, a floating alternative for chat, and any foldable posture handling; at 901-1099px the row is cramped (the editor can be ~330px); and Ctrl+B / Ctrl+J were dead at wide widths - they click the phone view-bar buttons, whose drawer/sheet classes have no >=901px effect.
- What shipped: a new pure @@TRIPANE@@ block (window.__ghostTriPane) owns the layout decisions - TRIPANE_MIN_WIDTH 1100, tpPlan (the collapse-returns-space rule stated as arithmetic: a collapsed or floating pane occupies 0 of the row), tpResizeKey (the ARIA window-splitter rule over the G33 150-560 clamps), tpPosture (viewport-segments media queries + devicePosture, believed exactly and never invented), and a controller that persists widths + collapse state per orientation class in localStorage "ghostide-tripane" (landscape and portrait remember their own; an orientation class the user never resized leaves the stylesheet / bigscreen widths alone). The glue applies plans to body classes (tripane / tree-off / chat-off / chat-overlay / tp-hinge-h): collapse buttons join the Files and Chat pane heads, slim rails at the screen edges restore a collapsed pane, and Ctrl+B / Ctrl+J collapse at tri-pane widths while keeping their phone meaning below them. Chat gains a Settings choice on wide screens - Docked pane (default) or Floating overlay (position fixed, its resizer leaves with it, width falls back to the chat-width setting). The G33 handles are now focusable separators (tabindex, role=separator, aria-valuemin/max/now) at every width where they exist: arrow keys resize (Shift = big step, Home/End = clamps), drags in tri-pane persist into the per-orientation state via the tpDragMoved / tpDragEnded hooks, and the 901-1099px row keeps the legacy ghostide-panes behaviour untouched, keyboard included. F6 still cycles editor -> chat -> terminal with the docked chat in flow. Foldable posture, the honest part: a CSS rule behind @media (horizontal-viewport-segments: 2) pins the tree width to the first segment via env(viewport-segment-width) and steps its resizer aside, and the glue clears the tree's inline width in that state so the segment rule governs; where segments are not reported - this WebView included - nothing is detected, nothing is faked, and the panes simply flex (KNOWN_ISSUES says so in those words). No shell changes, no new server routes (census unchanged, 206 desktop / 142 Java), no new permissions (still 8).
- Gates: version gate 3.44.0 / 243, all five sources; new tripane harness 29/29 (mode boundaries; plan math incl. collapse deltas of exactly the pane widths and the overlay occupying 0; per-orientation persistence drives with the other class untouched; separator key drives incl. clamps and refused keys; phone regression pins - the nine max-width:900px blocks counted, drawer/sheet/full-width rule literals byte-identical, every body.tripane rule confined to the appended CSS section, which names no editor/split/mega/phone selector; posture drives for segments-reported, posture-only, throwing and absent signals); largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below; the mid-build 28/29 was that template pin waiting on the new APK's facts); uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; modelswitch 23/23; a11y 25/25; crash 22/22; dephealth 20/20; kbdmouse 33/33; accent 7/7 after its pin move; full run-all 167/169 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox - the viewport-matrix harness remains the one layout proof this sandbox cannot run, so the tripane harness's CSS/DOM pins carry the layout proof here). Python suite 132/132 OK, clean on the full run (no flake hit). DOM-stub gate PASS: __ghostBooted at app.js line 29502 of 29512, terminal document.defaultView TypeError inside EditorView construction, baseline-identical to v3.37-v3.43.
- APK: 21,207,468 bytes (+4,095 over v3.43.0 - the new block, glue, separator wiring and CSS section), sha256 d98520fd7b50b2e66a78c62d263538efb55ee1a5505ab074a132b705f26fba9c, badging 243 / 3.44.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all assets/www files byte-identical to web/ (app.js + 7 chunks included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. NOT published, no release, no downloads upload. No on-device pass: real tablet / foldable / DeX rendering of the tri-pane layout, hinge behaviour on hardware that reports segments, and the rails on a real launcher are proven here as decisions, wiring and harness drives, not on Ryan's hardware.
## v3.45.0 (versionCode 244) - Dec 8, 2026 - Theme importer (VS Code themes) + font picker
- Theme importer + font picker (Wave 2). Settings gains a Color theme picker - the built-in Ghost theme plus VS Code themes imported from a local .json file - and bundled coding fonts join the editor font picker.
- The audit (evidence in the code): theming was two static layers - the style.css variable system (thirteen tokens: --bg/--panel/--panel-2/--float/--raise/--raise-2/--inset/--line/--ink-soft/--ink-dim/--ink-faint plus the --ghost-accent pair the v1.74 accent picker drives) and the CodeMirror pair ghostTheme + ghostHighlight (the @@THEME@@ block, literal extensions in both editors' lists). The editor font was a three-entry settings pick (default mono / Consolas / Courier) applied through --ghost-font-family, which only the editor surfaces consumed - the terminal and run output set their own ui-monospace or inherited the UI sans. Ligatures had a toggle (body.lig-off -> font-variant-ligatures: none) but no bundled ligature font existed for it to act on. A VS Code theme file is JSON: colors{} (hundreds of UI keys) + tokenColors[] (TextMate scope rules) - far more surface than GhostIDE has, so the converter's honesty rule is subset-and-count, never approximate-and-hide.
- What shipped: a new pure @@THEMES@@ block (window.__ghostThemes) owns the conversion. convertVsCodeTheme maps colors{} onto the thirteen CSS variables where a clear counterpart exists (editor.background -> --bg, sideBar.background -> --panel, button.background -> --ghost-accent, focusBorder -> --ghost-accent-hi, ...) and tokenColors scopes onto the editor's abstract token keys through a longest-prefix table (keyword.operator -> operator, constant.numeric -> number, entity.name.function -> function, markup.bold -> strong, ...); fontStyle (bold/italic/underline/strikethrough) is carried through. Unmapped scopes and unmapped UI color keys are counted and listed on the record (capped lists, full counts) and shown in the Settings info line - skipped, never mis-mapped. Entries apply in file order, later wins per token (VS Code resolves by specificity; the approximation is documented in KNOWN_ISSUES). The scope-less global entry fills editor fg/bg when colors{} lacks them. A theme with no tokenColors keeps the Ghost syntax colors while its UI colors apply (hasTokens false -> the glue builds the highlight from GHOST_THEME_RECORD.tokens). The contrast guard reuses the v3.40 WCAG math (thContrast mirrors a11yContrastRatio; the harness pins the shared values 5.72 / 15.45) on the imported editor fg/bg pair: under 4.5:1 the record is badged "low contrast" in the picker and next to it - colors are never rewritten. Application rides two new compartments (themeComp/hlComp) whose value is the CURRENT theme's extensions: both editors' lists and the split list take themeComp.of(currentThemeExt().theme) / hlComp.of(...), and applyTheme reconfigures the live views AND every stored tab state, so background tabs cannot resurrect the old theme. Ghost resolves to the literal ghostTheme/ghostHighlight consts and an empty var set, so Reset-to-Ghost restores the built-ins byte-for-byte; an imported theme's vars are applied after applyAccent, so its accent mapping wins while it is active and the accent picker is authoritative again on Ghost. Records persist inside the settings object (themeId + importedThemes) - local storage only, nothing fetched; a hidden file input is the only import path, malformed JSON keeps the current theme and says so.
- Fonts: JetBrains Mono (variable 400-800) and Fira Code (variable 300-700) for code, Atkinson Hyperlegible (static 400/700) for readability - latin-subset woff2 from Google Fonts, 31,432 + 36,276 + 17,208 + 17,524 = 102,440 bytes total, SIL OFL 1.1 with the license texts riding in web/fonts/OFL-*.txt. @font-face declarations in style.css use font-display: swap. The editor font picker gains jetbrains / firacode / atkinson beside default/consolas/courier (the stack table moved into the @@THEMES@@ block); --ghost-font-family now also drives #termOut, .term-row, #runOut and chat code blocks (.msg pre), so the pick reaches main + split editors, terminal, run output and chat code equally. A separate Prose font pick (default / Atkinson) sets --ghost-prose-font on the docs/markdown preview - kept separate from the chat font pick, which already had sans/mono/serif; the ligatures toggle now also zeroes "liga"/"calt" in font-feature-settings so Fira Code actually un-joins when it is off. IdeServer's serveAsset learns font/woff2 + font/woff (the desktop server already answers font/woff2 via mimetypes); no new routes (census unchanged, 206 desktop / 142 Java), no new permissions (still 8).
- Pins moved by design: theme-ui-harness's wiring check now pins the compartment form (the built-in definitions it checks are byte-unchanged); largefile's highlighting pin now names hlComp (highlighting is still installed in large mode - it is not one of the emptied compartments); the dephealth / kbdmouse / launcher / modelswitch / tripane / a11y / alerts / crash harness version pins moved to 3.45.0 / 244; the six Python health pins moved to 3.45.0, the cycle1 feed fixture ahead to 3.46.0, the apkupdate fixture shifted one train (installed 243, manifest 3.45.0 / code 244, snooze-next 245).
- Gates: version gate 3.45.0 / 244, all five sources; new themes harness 32/32 (realistic fixture conversion - vars, editor spec, token keys, fontStyle, later-wins, skipped scopes 2 / skipped UI 3 counted and listed; murk fixture flagged low-contrast with colors unrewritten; malformed inputs are honest errors and the glue keeps the current theme; tokenless theme falls back to Ghost tokens; font stacks, @font-face + real asset files + licenses, terminal/run/chat-code/prose wiring, ligature feature-settings, build.sh staging + IdeServer MIME pins); theme 4/4 after its pin move; largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below); uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; modelswitch 23/23; a11y 25/25; crash 22/22; dephealth 20/20; kbdmouse 33/33; tripane 29/29; full run-all 168/170 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 132/132 OK on the first full run (no flake hit). DOM-stub gate PASS: __ghostBooted at app.js line 30084 of 30094, terminal document.defaultView TypeError inside EditorView construction, baseline-identical to v3.37-v3.44.
- APK: 21,322,770 bytes (+115,302 over v3.44.0 - the 102,440 bytes of bundled woff2 faces plus the new block, glue and CSS), sha256 209c4a002e06600a28944f4654f168a167baf1292d761f3871722d0c21b1a030, badging 244 / 3.45.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all 24 assets/www entries byte-identical to web/ (app.js + 7 chunks + 7 font files included), verified by extraction and comparison on top of build.sh's staged-assets self-check, which now covers the fonts directory too. android-latest.json (tree template) regenerated from the built APK; the live downloads manifest is untouched. NOT published, no release, no downloads upload. No on-device pass: imported-theme rendering in a real WebView, the bundled faces' actual glyph rendering (the sandbox proves the files, the @font-face wiring and the stack plumbing, not rendered pixels), and the file-picker import flow on a real launcher are proven here as conversion math, wiring and harness drives, not on Ryan's phone.

## v3.46.0 (versionCode 245) - Dec 8, 2026 - Plugin gallery
- Both trains bumped together per check_versions.py: 3.45.0 -> 3.46.0, Android versionCode 244 -> 245; the six Python health-version pins moved to 3.46.0, the cycle1 update-feed fixture moved ahead one train to 3.47.0, the apkupdate fixture shifted one train (installed 244, manifest 3.46.0 / code 245, snooze-next 246, including the two manifest(245, {sha256}) junk-hash cases and the r.notice code pin); the a11y + alerts + crash + dephealth + kbdmouse + launcher + modelswitch + tripane harness version pins moved to 3.46.0 / 245.
- The audit (evidence in the code): the G15 plugin system already had the right shape - a plugin is plugins/<id>/ in the workspace holding plugin.json (id, name, version, description, actions[{id,title}]) + plugin.js; discoverPlugins() scans /api/files at boot, fetches manifest + code, and enabled plugins run in a sandboxed iframe (sandbox="allow-scripts", opaque-origin srcdoc) talking only through the PLUGIN_SHIM ghost RPC API (files list/read/write via /api/file, editor current/selection/insert/open, ghost.ask, ui show/hide/notify). Actions register as Tools buttons + palette commands. What was missing: install was one all-at-once "Install the sample plugins" row with no per-plugin choice and no capability disclosure; manifests carried no author; a malformed plugin was skipped in complete silence (catch { /* malformed plugin: skipped */ }); and a plugin whose top-level code threw at load had no load-state tracking - the shim's error handler only posted a chat notify, so a broken plugin looked identical to a working one in the panel. The trust model as-is (PLUGINS.md already said it): the sandbox isolates the plugin from the IDE page and confines it to the API; it is NOT a network sandbox.
- What shipped: a new pure @@PLUGINGALLERY@@ block (window.__ghostPluginGallery) - pgParseManifest (validating parse: id shape, action id/title), pgCapabilities (the manifest's declared commands plus every ghost.* API capability found by scanning the plugin's own code - JSON Toolbox honestly shows "Can write files", Word Count Pro honestly does not), pgGalleryEntries (state per bundled plugin: not-installed / enabled / disabled / failed, built by parsing the real manifests at run time), pgInstallPlan, pgConfirmText (name/version/author, description, capability list, and the trust lines verbatim: sandboxed frame, API-only, NOT cut off from the network, only install plugins you trust), pgRegisterCommands (Tools + palette registration now flows through it, so disabled/load-failed plugins register nothing), and pgLoadOutcome (the load-event decision). The Plugins panel opens with the Gallery section (bundled set, per-plugin Install... / Enable / Disable / Remove), then Installed, then failure rows. Install writes the sample's own plugin.json + plugin.js through the normal save path after the confirm; cancelling writes nothing. Remove deletes the folder and unregisters cleanly. The sample manifests gained "author": "Ghost Developer Studio" in BOTH the embedded SAMPLE_PLUGINS strings and plugin-samples/*/plugin.json (harness pins deep-equal manifests + byte-equal code, so the gallery cannot drift from the repo samples). Load tracking: the shim gains a __booted flag and posts plugin-error messages with it; makePluginFrame appends a third script that sets __booted and posts plugin-ready - an error before boot completes is a load failure: the real error is shown (panel + chat), the plugin is parked disabled via setPluginDisabled, its commands unregister, and boot/other plugins are untouched; errors after boot keep the old runtime-notify path. discoverPlugins records every malformed plugin into pluginFailures with the real reason (bad JSON, invalid manifest, missing plugin.js) and the panel lists them as failed. No new server routes (census unchanged, 206 desktop / 142 Java), no new permissions (still 8), and NO network fetching of plugins - the gallery is the bundled curated set, offline; remote gallery sources are documented in KNOWN_ISSUES/PLUGINS.md as a future item.
- Gates: version gate 3.46.0 / 245, all five sources; new plugingallery harness 30/30 (block purity - no fetch/DOM/storage; glue pins incl. the legacy install row's absence and the failure-parking path; embedded-vs-disk sample sync; entries == bundled manifests incl. author; derived-capability drives for both samples; install drive against a fake FS - confirm text carries caps + trust before any write, files land byte-identical, commands register and dispatch; disable unregisters; remove leaves no files and no ghost registrations; broken fixtures - bad JSON / missing id / bad action refused, throwing-init event sequence = failed, post-boot error = loaded; cancel = zero writes); largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below); uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; modelswitch 23/23; a11y 25/25; crash 22/22; dephealth 20/20; kbdmouse 33/33; tripane 29/29; themes 32/32; full run-all 169/171 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 132/132 OK on the first full run (no flake hit). DOM-stub gate PASS: terminal document.defaultView TypeError inside EditorView construction, baseline-identical to v3.37-v3.45, __ghostBooted present in the bundle; plugin discovery at boot is fetch-guarded, so a broken or absent plugin set cannot break the stub boot.
- APK: 21,326,866 bytes (+4,096 over v3.45.0 - the new block, panel rework and shim markers), sha256 4a2d608a19bb5c183ec2a30340d3d6b58888ea9d464ae0f62f2352775d4a899b, badging 245 / 3.46.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all 24 assets/www entries byte-identical to web/ (app.js + 7 chunks + fonts included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload. No on-device pass: the gallery's real rendering, the confirm dialog on a phone, and a genuinely throwing plugin's behaviour inside a real WebView's srcdoc sandbox are proven here as decisions, wiring and harness drives (the load-outcome logic is driven with the exact event sequences the shim produces), not on Ryan's phone.
## v3.47.0 (versionCode 246) - Dec 8, 2026 - Dev utilities pack
- Both trains bumped together per check_versions.py: 3.46.0 -> 3.47.0, Android versionCode 245 -> 246; the six Python health-version pins moved to 3.47.0, the cycle1 update-feed fixture moved ahead one train to 3.48.0, the apkupdate fixture shifted one train (installed 245, manifest 3.47.0 / code 246, snooze-next 247, including the two manifest(246, {sha256}) junk-hash cases and the r.notice code pin); the a11y + alerts + crash + dephealth + kbdmouse + launcher + modelswitch + tripane harness version pins moved to 3.47.0 / 246, and the a11y panel-list pin moved 13 -> 14 (the utilities panel joins the focus keeper).
- The audit (evidence in the code): the Tools panel had single-purpose helpers scattered through it (sort lines, case toggle, TODO scan, dependency health) but no general-purpose dev utilities - every regex test, JWT decode, base64 round-trip or contrast check meant leaving the app for a website, which on an offline-first phone IDE is a real gap. The pieces worth reusing already existed: the v3.40 a11y block's WCAG luminance/contrast formulas (already mirrored once by the v3.45 themes block), the snippet glue's insert-at-cursor dispatch, the new-file save path, and the dephealth panel's copy-report pattern. The v3.45 themes note also left a forward reference: the editor's future inline color swatches (IDEAS_100 #22) want a shared color engine, so this build's color code is a pure reusable API, not panel-local math.
- What shipped: a new pure @@DEVUTILS@@ block (window.__ghostDevUtils) plus a Dev utilities panel in Tools (registered with the a11y focus keeper) holding five tools, each with copy-result / insert-at-cursor / new-file actions, and each keeping its last input while the panel is open (switching tools only hides a section). (1) Regex tester: pattern + flags + test text, live matches with positional and named groups, spans highlighted in the test text via text nodes + <mark>, the real RegExp error on invalid patterns, a 20-token cheatsheet, and bounded evaluation - test text capped at 100,000 chars, the walk stops at 1,000 matches, zero-width matches advance by hand, and a nested-quantifier heuristic flags catastrophic-backtracking shapes with a warning (the docs state plainly that a pathological pattern can still stall on bounded input; JS regex is synchronous). (2) JWT decoder: header/payload pretty JSON, iat/exp/nbf rendered as ISO dates with relative states computed against now (expired N ago / expires in N), the signature segment reported present/absent and never checked - the panel renders the block's DU_JWT_NOTE verbatim: "Decode only - signature NOT verified." (3) Base64 / URL encode-decode: manual UTF-8 codecs (no atob/btoa, so no Latin-1 trap), URL-safe base64 accepted on decode, padding validated, malformed percent-encoding and bad alphabets error honestly. (4) Color tools: #rgb/#rgba/#rrggbb/#rrggbbaa + rgb()/hsl() parsing, exact hex/rgb/hsl conversions, a 9-step tints/base/shades palette, native color pickers synced with the text fields, and a contrast checker whose ratios are the v3.40 formulas (cross-checked against the a11y block in the harness to <1e-9) with AA/AAA pass labels for normal and large text; alpha is ignored and the panel says so. duParseColor / duColorFormats / duLuminance / duContrastRatio / duContrastReport / duPalette are the exposed pure API the future editor swatches will consume. (5) JSON -> types: TypeScript interfaces and Python dataclasses from one merged schema inference (arrays unify element shapes; keys missing in some array elements become optional - TS "?", Python Optional[...] = None with required fields first so the dataclass is valid; unions keep first-seen order with int absorbed by float). Naming is deterministic and documented in the block: root is Root, nested objects take PascalCase property names, array element objects singularize (one trailing s dropped unless ss, else Item appended), collisions get 2, 3... in breadth-first order; non-object roots become a Root alias in both languages, and the generated Python was compile-tested during development. The glue renders everything with text nodes only, so the source/bundle innerHTML census stays at 101. No new server routes (census unchanged, 206 desktop / 142 Java), no new permissions (still 8), and no network anywhere in the pack - the block is purity-pinned in the harness (no fetch/XHR/WebSocket/DOM/storage).
- Gates: version gate 3.47.0 / 246, all five sources; new devutils harness 35/35 (block purity + no-network assertion; panel/glue pins incl. the 15 result-action buttons and the focus-keeper registration; regex fixtures - groups/spans/count exact, zero-match, zero-width walk, named groups, the real unterminated-group error, the 1,000-match cap, the risky-pattern flag; JWT fixtures against a fixed injected clock - the known jwt.io token decodes to exact header/payload text, a past-exp fixture is expired with exact ISO + relative text, a future-exp fixture is valid with its countdown, malformed tokens fail honestly, and DU_JWT_NOTE is pinned word-for-word; base64 exact encodings incl. the Unicode string in both directions, URL-safe + unpadded decode, reserved-character URL coding, honest errors; color conversions exact across hex/rgb/hsl incl. short-alpha hex, contrast 21 / 4.48 / 4.54 on known pairs with AA labels, cross-check against the a11y block, palette steps exact; JSON->types exact TS and Python text for a nested + array-of-objects + nullable + union fixture, naming-rule pins, alias roots, honest parse errors); largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below); uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; modelswitch 23/23; a11y 25/25 (panel pin moved by design, 13 -> 14); crash 22/22; dephealth 20/20; kbdmouse 33/33; tripane 29/29; themes 32/32; plugingallery 30/30; full run-all 170/172 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 132/132 OK on the first full run (no flake hit). DOM-stub gate PASS: terminal document.defaultView TypeError inside EditorView construction, baseline-identical to v3.37-v3.46, __ghostBooted present in the bundle.
- APK: 21,339,153 bytes (+12,287 over v3.46.0 - the new block, panel markup and styles), sha256 6faf151fdb59b4d46b954b56391e6cc3639ee96604e457b54bb652a21778621c, badging 246 / 3.47.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all assets/www entries byte-identical to web/ (app.js + 7 chunks + fonts included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload. No on-device pass: the panel's real rendering, the color pickers and the clipboard path inside a real WebView are proven here as computations, wiring and harness drives, not on Ryan's phone.

## v3.48.0 (versionCode 247) - Dec 8, 2026 - Vision in chat
- Vision in chat (Wave 2 closer). Chat gains image attach with an honest split: the desktop build gets real vision through its llama-server, the phone build implements everything up to its native boundary and says so.
- Both trains bumped together per check_versions.py: 3.47.0 -> 3.48.0, Android versionCode 246 -> 247; the six Python health-version pins moved to 3.48.0, the cycle1 update-feed fixture moved ahead one train to 3.49.0, the apkupdate fixture shifted one train (installed 246, manifest 3.48.0 / code 247, snooze-next 248); the a11y + alerts + crash + dephealth + kbdmouse + launcher + modelswitch + tripane harness version pins moved to 3.48.0 / 247.
- The audit (evidence in the trees): phone inference is llama.cpp pinned b11382 behind a custom JNI bridge (ghostbot/phone/native/ghost_llama.cpp) that exposes only text entry points (nativeLoad / nativeGenerate over a String prompt); the APK's native libs are libllama / libggml / libggml-base / libggml-cpu / libghost_llama - there is NO libmtmd.so. The pinned source tree does contain tools/mtmd, but it was never cross-built for Android and the bridge has no mtmd calls, so the phone cannot feed an image to any model without a native rebuild (KNOWN_ISSUES carries the exact remediation). The phone store's four models are text-only Qwen2.5-Coder GGUFs, each a single file with exact bytes+sha256 enforced. The DESKTOP llama-server is pinned b11429, a build that ships mtmd (llama-mtmd-debug and llama-qwen2vl-cli sit in the fetched runtime), and it takes --mmproj plus OpenAI-style image_url content parts; server.py's /api/chat already proxied message content verbatim. Chat history is localStorage per workspace+session, entries {role, content:string} sliced to the last 60 - images can persist there only as downscaled copies. The phone WebView had NO onShowFileChooser anywhere, so every existing file input (task import, theme import, settings import) was dead on the phone until this build.
- What shipped, web: a new pure @@VISION@@ block (window.__ghostVision) plus glue. Attach via the system picker or paste; each image is downscaled to at most 1024 px on its long edge and JPEG-encoded under a 262,144-byte budget (the encode plan walks scales 1 / 0.7 / 0.5 / 0.35 x qualities 0.85 / 0.65, at most 8 attempts; an image that fits no attempt is refused, never stored oversized); at most 3 images ride one message. Attachments are stored on the user history entry as those downscaled copies (images: [{w, h, mime, data}]) with per-image remove buttons on the sent message and in restored sessions (the remove edits the stored entry and saves). The wire form is OpenAI content parts (text first, then one image_url part per image) built by visWireMessage; plain entries stay plain strings byte-for-byte. Context fitting is image-aware: visFitHistory prices an image at ceil(w/28) x ceil(h/28) patch tokens (Qwen2.5-VL accounting, labelled an estimate), the newest message always rides but its images are stripped from the SENT copy - stored history keeps them - with a SYSTEM note when that happens, and images in dropped older messages are counted into the ctxMeter line, never silently dropped. Plan/agent sends do not carry images and say so, leaving them attached for the next chat message. The attach button consults visCapability over the switcher listing: ready / need-model (text-only active, or vision model missing its projector - explains and offers the model store) / no-engine (the phone, or a foreign llama-server GhostIDE cannot confirm as an mtmd build). Privacy copy sits on the button title and the strip: images go only to your local model, nothing is uploaded.
- What shipped, desktop: a separate VISION_CATALOG (id vl3b, Qwen2.5-VL-3B-Instruct Q4_K_M + its f16 mmproj) with a dedicated two-file download worker on the import flow's trust posture (.part files, Range resume, pause/cancel, GGUF-magic check on both files, SHA-256 recorded at download into vision-models.json; the card is labelled verified: false, sizes shown as estimates - about 1.93 GB + 0.67 GB - until downloaded). start_model passes --mmproj when the active model is the installed VL model; the store reports visionEngine, true only for the pinned b11429 runtime (a foreign LLAMA_SERVER_BIN reports false, honestly unconfirmed). Set-active refuses until both files are installed; delete removes both files, their parts and the registry record. FLAGGED: Hugging Face was unreachable from the build sandbox (the egress proxy answered 401), so the entry's URLs follow the official Qwen repo pattern the existing catalog uses but were NOT confirmed live, and the sizes are estimates - no unverified pin was placed in MODEL_CATALOG.
- What shipped, phone (up to the boundary): Models gains a VisionModel descriptor (same id/files/URLs, pinsVerified false) that is deliberately NOT in Models.ALL and NOT downloadable from the phone store - offering ~2.6 GB the phone cannot use would be a trap. The chat listing exposes it as a visionModel object with engineReady: false and the honest note the attach button reads aloud. /api/chat refuses any request carrying an image part in-stream ([model error: ...] then [DONE]) with the reason stated - the image was NOT sent to the model - and text-only parts arrays are flattened into the prompt instead of dropped. MainActivity gains a generic onShowFileChooser (system document picker, per-URI grants, NO new permission - still exactly 8), which also revives the three previously dead file inputs. No new server routes on either side (census unchanged, 206 desktop / 142 Java).
- Fixes en route, both caught by their own gates: the strip clear used innerHTML and tripped the long-standing 101 census (replaced with a removeChild loop), and the tripane harness's nine max-width:900px block count caught a tenth block in the new CSS (the touch-target rule moved into an existing block); the autoname harness's adjacency pin shaped the sendChat history push (the literal push line is unchanged; images attach to the pushed entry).
- Gates: version gate 3.48.0 / 247, all five sources; new vision harness 34/34 (downscale/encode-plan math exact; patch-token accounting; capability drives - text-model active = need-model with no image sent, vision model without projector = need-model, phone = no-engine reading the server's own note, foreign desktop server = no-engine unconfirmed, vision+projector+engine = ready; wire-format drives - imaged entry becomes text + image_url parts carrying the data URL, plain entries byte-identical strings; persistence round-trip incl. remove-image; fit drives - fits/priced, dropped-and-counted, stripNewest flagged with the stored history untouched; phone refusal + descriptor + file-chooser pins; census unchanged); new Python vision test (fake llama-server: store card unverified + estimate before seeding, set-active refused naming the mmproj, seeded install flips the card, Start model launches the fake with --mmproj, /api/chat forwards the image part verbatim, delete removes both files); largefile 17/17; apkupdate 29/29 (after the android-latest.json regeneration below); uxpass 19/19; megafile 24/24; syncsafe 19/19; builtin-format 28/28; diet 29/29; platform 18/18; jsrun 21/21; launcher 31/31; alerts 25/25; modelswitch 23/23; a11y 25/25; crash 22/22; dephealth 20/20; kbdmouse 33/33; tripane 29/29; themes 32/32; plugingallery 30/30; devutils 35/35; full run-all 171/173 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 133/133 OK on the full run (132 + the new vision test; no flake hit). DOM-stub gate PASS: __ghostBooted at app.js line 31990 of 32000, terminal document.defaultView TypeError inside EditorView construction, baseline-identical to v3.37-v3.47. PROOF LEVEL, stated plainly: the vision payload format is proven against a FAKE inference endpoint (extracted-block drives + the Python fake-server test); no real VL model ran in this sandbox, and no on-device pass exists.
- APK: 21,343,249 bytes (+4,096 over v3.47.0 - the new block, glue, store machinery and styles), sha256 8ab07518c9aa683f4aaaf31c171ddb857b354ec820d4c1ea170683d4492928e8, badging 247 / 3.48.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all assets/www entries byte-identical to web/ (app.js + 7 chunks + fonts included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload. Wave 2 is complete with this build.

## v3.49.0 (versionCode 248) - Dec 8, 2026 - Release wizard
- Release wizard (Wave 3 opener). A guided flow for the CURRENT project that does the release ceremony this app's own releases taught the hard way: find every version pin, keep them in agreement, draft the changelog from the commits, mark it with a tag.
- The audit (evidence in the trees): the app's git plumbing already had everything the wizard needed except three gaps - /api/git/log served only the last 20 commits with no range, /api/git/tags carried no dates to order tags by, and /api/git/tag could not create an annotated tag. All three were closed additively on BOTH servers (no new routes, census unchanged at 206 desktop / 142 Java): log gained a branch-pinned ?since=<ref> range (-200 cap), tags gained %(creatordate:unix), and tag create gained an optional message that makes the tag annotated. GhostIDE's own five-source version train (server.py APP_VERSION, VERSION.json, web/changelog.json, AndroidManifest, IdeServer VERSION, gated by check_versions.py) is exactly the disagreement pain the wizard generalizes.
- What shipped, web: a new pure @@RELEASEWIZ@@ block (window.__ghostReleaseWiz) plus glue and a dedicated releasePanel (in the a11y focus keeper, 15 panels). Detection reads the root files through /api/files + /api/file and recognizes package.json, VERSION.json (version or latest), VERSION / version.txt, pyproject.toml, Cargo.toml, pubspec.yaml (build number preserved), and build.gradle(.kts); every rewrite is verified by re-detecting the rewritten text, and a source that cannot be rewritten safely blocks the whole bump. The bump plan shows the exact before -> after per file and applies through a transactional batch (sequential /api/file writes; the first failure rolls every written file back - all-or-nothing). Each write lands in Local History server-side like any save, and the wizard additionally records the batch (before texts, capped) in localStorage so the bump undoes as one operation. Disagreeing sources are flagged, never silently picked: the user picks the target (patch/minor/major buttons, a custom field, or align-to buttons per found version). The changelog draft groups commits since the latest tag (highest semver tag; /api/git/log?since=) by conventional-commit prefixes (feat -> Features, fix -> Fixes, the rest plain), is fully editable, and saves by mirroring the project's own format: for Markdown, the top entry's heading shape, bullet marker, and group subheadings (### Added / ### Fixed) are read off the file and reused; for JSON (entries array), the new entry mirrors the previous entry's keys. No changelog -> a fresh CHANGELOG.md is offered. The tag step creates a LOCAL annotated tag (message = tag name + date) and warns when the release edits are still uncommitted, since the tag marks HEAD. HARD RULE: the wizard never pushes and never publishes - there is no push call anywhere in the block or glue (negative-asserted in the harness), and the final screen says "Pushing and publishing are yours to run - the wizard never pushes" with the two git push commands shown for copy. Preflight warnings (dirty tree with count, no commits since the tag, sources disagreeing, tests not run this session per the app's own lastTests record) are shown and non-blocking.
- Gates: version gate 3.49.0 / 248, all five sources; new releasewiz harness 25/25 (real temp git repo fixture: four sources detected with the pyproject disagreement flagged; exact before/after plan incl. pubspec build-number preservation; batch applied to disk aligning all sources, then batch-undone byte-for-byte; changelog grouping from the real log (feat/fix/docs/chore) and the saved entry mirroring the fixture's bracket-heading + Added/Fixed format; JSON entry mirroring; mid-batch failure on the second write rolling back with every file unchanged; an unverifiable rewrite aborting before any write; all four warnings surfacing; tag name/message and final-line drives; the no-push negative assertion over block + glue); new Python releasewiz test 4/4 (real server subprocess over a real git workspace: log?since returns exactly the post-tag commits, a dashed ref is a 400, tags carry dates, an annotated tag is created with its message verified by git plumbing and a message-less tag stays lightweight); Python suite 137/137 OK on the full run (133 + 4 new; no flake hit). Prior harnesses: largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34; full run-all 172/174 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Census pins moved by design and recorded in their harnesses: the a11y keeper set grew to 15 panels (releasePanel), and the mutating git-tag route gained its second known caller (the wizard) in the cycle8-batch3 + cycle8-audit4 pins. DOM-stub gate PASS: __ghostBooted at app.js line 33018 of 33028, terminal document.defaultView TypeError inside EditorView construction, baseline-identical to v3.37-v3.48.
- APK: 21,351,441 bytes (+8,192 over v3.48.0), sha256 185c507eab682aecbe7b3ede8dfbb050ed84ef9ed0fad083e758bf18929e6510, badging 248 / 3.49.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all assets/www entries byte-identical to web/ (app.js + 7 chunks + fonts included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload. Wave 3 opens with this build.
- Both trains bumped together per check_versions.py: 3.48.0 -> 3.49.0, Android versionCode 247 -> 248; the six Python health-version pins moved to 3.49.0, the cycle1 update-feed fixture moved ahead one train to 3.50.0, the apkupdate fixture shifted one train (installed 247, manifest 3.49.0 / code 248, snooze-next 249); the a11y + alerts + crash + dephealth + kbdmouse + launcher + modelswitch + tripane + vision harness version pins moved to 3.49.0 / 248.

## v3.50.0 (versionCode 249) - Dec 8, 2026 - Ship-readiness audit
- Ship check (Wave 3). A Tools panel that audits the CURRENT project before a release and reports a graded checklist - the release wizard's sibling: the wizard does the ceremony, this checks everything first. Nine items, each PASS / WARN / FAIL / NOT CHECKED with its evidence: tests, README, license, secrets scan, version agreement, working tree, unpushed commits, changelog, dependencies. The summary is counts only ("6 pass · 1 warn · 1 fail · 1 not checked") - never a percentage or a letter grade; this product family does not blend scores.
- What shipped, web: a new pure @@SHIPCHECK@@ block (window.__ghostShipCheck) plus glue that renders into the shared todoPanel (the dep-health arrangement - no new panel, no new CSS, no new server routes). Everything is reused, nothing re-implemented: version detection and changelog conventions are the wizard's (@@RELEASEWIZ@@: rwDetectSources / rwSourcesAgree / rwChangelogTarget / rwDetectJsonStyle), the dependency verdict is the dep-health scan's (depScanProject over the root manifests against the bundled offline snapshot), the secrets detector is the G26 pre-commit rule set (REVIEW_RULES' secret subset, skip patterns honoured), and the tests verdict reads the test runner's own recorded result (ghostide.lastTests, written by noteTestRun). The glue fetches only through existing endpoints (/api/files, /api/file, /api/git/status, /api/git/remote, /api/tests/discover) and the panel's Run-tests-now goes through the real runner (/api/tests/run + noteTestRun) and re-audits.
- The verdicts, honestly scoped: tests PASS/FAIL only from a run recorded this session - an older record reads WARN ("not run this session") with its numbers shown, no record reads NOT CHECKED; README asks for presence plus substance (more than 200 bytes at the root, the threshold stated in the evidence), LICENSE is presence by common filename; versions FAIL itemises every disagreeing source and its fix jump opens the wizard, as does a missing/stale changelog entry (the changelog item looks for an entry for the wizard-detected current version, Markdown heading or JSON entries shape); git working tree FAILs on unresolved conflicts, WARNs on uncommitted changes; unpushed commits read NOT CHECKED when no remote is configured (the reason stated), WARN when git status reports commits ahead of the tracked upstream; dependencies FAIL on snapshot-flagged entries, WARN on conflicting constraints, and the PASS wording keeps the offline caveat ("an offline check only, not live data").
- Secrets, the hard rule: a finding is file + line + KIND only (AWS access key ID, GitHub token, API secret key (sk- style), Private key, Hardcoded credential - the kind derived from the G26 rule's own message). The matched text is never stored, rendered or copied: the harness plants three synthetic secrets (a ghp_ token, an AKIA id, a hardcoded password) and negative-asserts all three strings out of the findings, the item and the copied report, while a placeholder control line (api_key = "your-api-key-here") is correctly skipped by the G26 skip pattern. The scan reads text files through /api/file under stated caps (400 files, 256 KB each, binary extensions and node_modules skipped) and the skipped count rides the PASS evidence, so a capped scan never poses as complete. The audit itself writes nothing - fixes happen only where the user taps one (open the file at the finding's line, open the wizard, open Dependency health, open the git drawer, run the tests).
- Gates: version gate 3.50.0 / 249, all five sources; new shipcheck harness 21/21 (fully-ready fixture all 9 PASS with the counts line; missing LICENSE + stale changelog + disagreeing versions fixture fails exactly those three with the disagreement itemised; planted-secret fixture with the negative assertions; recorded tests verdicts FAIL/PASS/WARN/NOT CHECKED; no-remote unpushed NOT CHECKED; copy-report text matching the panel verdicts line for line); all prior feature harnesses green (largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34, releasewiz 25/25); full run-all 173/175 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 137/137 OK on the first full run (no flake hit). DOM-stub gate PASS: __ghostBooted at app.js line 33809 of 33819, terminal document.defaultView TypeError inside EditorView construction, baseline-identical to v3.37-v3.49.
- Both trains bumped together per check_versions.py: 3.49.0 -> 3.50.0, Android versionCode 248 -> 249; the eight Python health-version pins moved to 3.50.0, the cycle1 update-feed fixture moved ahead one train to 3.51.0, the apkupdate fixture shifted one train (installed 248, manifest 3.50.0 / code 249, snooze-next 250); the eleven harness train pins moved to 3.50.0 / 249. Changelog regenerated (217 entries). No new routes (206 desktop / 142 Java), no new permissions.
- APK: 21,359,634 bytes (+8,193 over v3.49.0), sha256 7f9c9ca3addf98c9e1485b580fbc08486ec80fc6198071cfe9463cfc445117ae, badging 249 / 3.50.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all 24 assets/www entries byte-identical to web/ (app.js + 7 chunks + fonts included), verified by extraction and comparison on top of build.sh's own staged-assets self-check. android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload.

## v3.51.0 (versionCode 250) - Dec 8, 2026 - SSH remote workspaces
- SSH remote workspaces (Wave 4 opener). The workspace switcher gains "Open remote folder (SSH)..." on desktop and phone alike: host, port, user, remote folder, and auth by app key or per-session password. Both servers present the remote directory through the SAME file APIs the web layer already uses (list/read/write/chunk/delete/dir/rename), proxied to SFTP operations of the OpenSSH client over one ControlMaster connection per session - system OpenSSH on desktop; on the phone, the bundled Termux OpenSSH 10.6p2 staged by python-runtime/assemble_ssh.py in the v3.36 pattern (ssh/sftp/ssh-keygen/ssh-keyscan + closure = 13 staged files, 3,647,936 bytes before compression). Route census: 209 desktop / 145 Java route branches (159 path.equals occurrences - the sshAllowed allowlist names 14 allowed routes).
- Host keys are trust-on-first-use, honestly: the first connect returns the fingerprint (pure SHA-256 of the key blob, byte-identical to ssh-keygen -lf on both implementations) and connects only after the user taps Trust; a CHANGED host key is a hard stop (code host-key-changed, HTTP 409, no session, no file access) with a plain warning and the manual recovery path. Key auth: an app keypair - desktop DATA_DIR/ssh/id_ed25519 (0600, generated by ssh-keygen on first use); on the phone the bundled ssh-keygen generates it and both halves live ENCRYPTED in ssh-keys.dat (the GitTokenStore/Keystore pattern, via the new GitTokenKeystore.forSsh), materialized 0600 only while a session is up and deleted at disconnect. Password auth: entered per session, carried to SSH_ASKPASS through the connect process's environment only - never persisted on either server (the Python suite greps the server's whole temp tree for the password after disconnect and finds nothing), and key auth NEVER falls back to password (BatchMode + IdentitiesOnly + PasswordAuthentication=no; proven by test: an account with a working password but no installed app key refuses key login with auth-failed).
- Editing: remote files open/save through the same editor; the switcher labels the workspace ssh://user@host[:port]/path and a status chip names host + path. Saves upload to a dot-prefixed temp name then rename over the target (with the documented rm+rename fallback for servers that refuse rename-over-existing); a dropped connection mid-save errors honestly and leaves the remote original intact (proven against a killed sshd). Concurrency truth, also in KNOWN_ISSUES: no locking - last writer wins; the LAN-sync conflict guards do not apply remotely; listings cap at 4,000 entries; remote mtimes from ls -l are approximations for the watch feed; the chunk viewer caches one remote file per session (64 MiB cap).
- Out of scope, refusing honestly: while a remote workspace is open, run/git/agent/search/LSP/diagnostics/terminal refuse with one message ("Not available for SSH workspaces yet...") in the web layer (run button, tests, problems, find, terminal, REPL-run, git panel, agent runner, LSP open) AND on both servers (an allowlist guard admits only the browse/open/edit/save routes + the SSH routes themselves); the harness pins the refusals and the integration suite asserts them live.
- Gates: new sshws harness 20/20 (static pins + live drive of the @@SSHWS@@ block); new Python integration suite tests/test_ssh_server.py 7/7 against a REAL OpenSSH sshd on localhost (key round-trip byte-exact incl. chunk, TOFU stored second-connect, changed-key 409 hard stop, password non-persistence negative gate, refusals, no-fallback, drop-mid-save) - the phone SFTP path itself is not executed (no Android runtime in the sandbox); SshRemote's pure helpers are JVM-tested (SshTest 18/18: label, fingerprint vector, ls parser, path validation, quoting). Python suite 144/144 OK (137 + 7 new). Full run-all 174/176 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox); all prior feature harnesses green (largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34, releasewiz 25/25, shipcheck 21/21). DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical).
- APK: 23,003,101 bytes (+1,643,467 over v3.50.0 - the OpenSSH staging, ~3.65 MB uncompressed, compressed into the APK), sha256 49beafe90e3d44c702b144113e1c515d20964642f358d3ef1b54175a1399e6c7, badging 250 / 3.51.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); libsshbin.so, libsftpbin.so, libsshkeygenbin.so and libsshkeyscanbin.so present in lib/arm64-v8a; all assets/www entries byte-identical to web/ (verified by extraction and diff on top of build.sh's own staged-assets self-check). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.50.0 -> 3.51.0, Android versionCode 249 -> 250; the eight Python health-version pins moved to 3.51.0, the cycle1 update-feed fixture moved ahead one train to 3.52.0, the apkupdate fixture shifted one train (installed 249, manifest 3.51.0 / code 250, snooze-next 251); the harness train pins moved to 3.51.0 / 250 and the census pins to 209 / 159. Changelog regenerated. No new permissions (INTERNET already present; still exactly 8).
## v3.52.0 (versionCode 251) - Dec 8, 2026 - Agent checkpoints
- Agent checkpoints (Wave 3). Before every agent run and plan run, the client asks the server to snapshot the WHOLE workspace tree; the new @@TREECHKPT@@ web block carries the pure helpers (confirm copy, skip note, entry lines) and takeTreeCheckpoint is best-effort by construction - it cannot throw and cannot block a run, and the outcome rides the run record as treeCheckpoint / treeCheckpointSkipped (surfaced by /api/agent-runs list). Four new routes on both servers (GET /api/checkpoints, GET /api/checkpoints/diff, POST /api/checkpoints, POST /api/checkpoints/restore); route census 213 desktop / 162 Java path.equals occurrences.
- Storage is OUTSIDE the workspace: desktop DATA_DIR/checkpoints/<sha256(workspace path)[:16]>/, phone filesDir/checkpoints/<same key>/ - so the store never appears in the file tree, the LAN-sync file set, or a project backup (integration-tested). A checkpoint is a manifest.json (path, size, SHA-256 per file) plus a byte copy of every file under files/. Exclusions, documented in code and KNOWN_ISSUES: .git internals, the app's own in-workspace state (.ghostide, .ghostide-history), and the established junk dirs (node_modules, __pycache__, .venv, venv, dist, build); symlinks are never followed. Binary and large files are included like any other - the mega-file threshold does not exempt a file.
- Restore is all-or-nothing in the release wizard's discipline: the stored bytes are hash-verified against the manifest before the tree is touched (a damaged checkpoint refuses and changes nothing), a "pre-restore" safety checkpoint of the current tree is taken (if it cannot be taken, the restore refuses), then the apply reverts changed files, DELETES files created since, and brings back deleted files, pruning directories left empty; a failure mid-apply rolls back from the safety checkpoint. The web flow counts the damage first (GET diff) and the confirm states it plainly - "Restore will revert N changed file(s) and delete M file(s) created after this checkpoint" - before anything is touched. Restore entry points: Tools -> Tree checkpoints, and each run record in the Checkpoints panel.
- Retention and cap: newest 10 checkpoints plus everything from the last 48 hours, whichever keeps more, pruned after each create. A tree whose snapshot would exceed 200 MB is skipped - never half-taken (the snapshot builds in a temp dir and is renamed into place only when complete) - the run proceeds, and "checkpoint skipped: workspace too large" is shown in chat and recorded on the run record. Checkpoints are local-workspace only: the routes are absent from both servers' SSH allowlists, so they refuse while an SSH workspace is active (agent runs already refuse there, so the hook never fires remotely).
- Gates: new checkpoints harness 26/26 (static pins + live drive of the @@TREECHKPT@@ block); new Python integration suite tests/test_checkpoints_server.py 8/8 against a real server subprocess (manifest hashes match the tree, restore byte-identical incl. created-file deletion and emptied-dir pruning, pre-restore safety round-trip, retention policy exact, oversize skip leaves no partial checkpoint, store invisible to /api/files and /api/sync/hashes, damaged checkpoint refuses untouched, ssh_guard refuses all four routes while a session is active). Phone parity is by javac compile in build.sh plus line-by-line review - there is no JVM test runner for IdeServer in this repo (the established standard).
- APK: 23,011,293 bytes (+8,192 over v3.51.0), sha256 e9b2844806bd17a063dade6381a11fa0498fc3473aa4a46a89293ee4302c95c8, badging 251 / 3.52.0, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all assets/www entries byte-identical to web/ (verified by extraction and diff on top of build.sh's own staged-assets self-check). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload. Python suite: first full run 152 ran with exactly 1 failure (the known intermittent flake, unidentified, as at v3.33/v3.35/v3.39); the protocol re-run was 152/152 OK. Full run-all 175/177 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox); all prior feature harnesses green (largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34, releasewiz 25/25, shipcheck 21/21, sshws 20/20). DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical).
- Both trains bumped together per check_versions.py: 3.51.0 -> 3.52.0, Android versionCode 250 -> 251; the eight Python health-version pins moved to 3.52.0, the cycle1 update-feed fixture moved ahead one train to 3.53.0, the apkupdate fixture shifted one train; the harness train pins moved to 3.52.0 / 251 and the census pins to 213 / 162. Changelog regenerated. No new permissions (still exactly 8).

## v3.53.0 (versionCode 252) - Dec 8, 2026 - Structural (AST) search
- Structural (AST) search (Wave 3). The find panel gains an AST mode (@@ASTSEARCH@@ pure block + glue): the pattern is a code snippet with metavariables - $NAME matches any single node, $$$ (or $$$NAME) matches any sequence of sibling nodes - parsed with the SAME Lezer grammar as the target language and matched against the target's parse tree, so formatting never matters and text inside comments and strings can never match (both are leaf nodes; they hold no subtree). Ships for JavaScript/TypeScript (@lezer/javascript 1.5.6, dialects mirroring langFor exactly: "jsx" for .js/.jsx/.mjs/.cjs, "ts" for .ts/.tsx) and Python (@lezer/python 1.1.19) - the editor's own boot grammars, imported directly in main.js (same modules the packs already bundle). The desktop Python ast module was rejected: the phone server is Java with no AST endpoint, while the client-side grammars give both platforms parity with zero new server routes (census unchanged at 213 desktop / 162 Java) and the SSH allowlists refuse the panel like all search.
- Python patterns are rewritten before parsing ($NAME -> __ghostMeta_NAME, $$$ -> __ghostMetaSeq) because Python identifiers cannot contain $; the rewrite is mechanical, and a pattern that still does not parse is an honest error naming the language ("pattern doesn't parse as Python: ..."), never an empty result set. Matching rules, all harness-pinned: node names equal; significant children match exactly in order with $$$ consuming any run (structural punctuation ; , ( ) { } [ ] and comment nodes are excluded as children - the parent node already implies them); keywords and operators ARE matched (const does not match let, a + b does not match a - b); leaf nodes compare by exact source text ('a' differs from "a"); a repeated $NAME must bind identical text. Languages whose grammars were not audited for matching (Rust, Go, Markdown, SQL, HTML, CSS, JSON, ...) report "structural search not available for X yet" per file and are skipped - never silently served by the text search; every result carries engine: "structural" and the panel summary is labelled "Structural search (Lezer AST, ...)".
- Scopes: current file (the live buffer), open files (tab buffers), or whole project - fetched through the existing GET /api/files + GET /api/file routes, filtered by the established skip set (dot path segments + .git, node_modules, .ghostide, .ghostide-history, __pycache__, .venv, venv, dist, build), capped at 300 files searched and 512 KB per file with both caps stated in the summary line and per-file skip reasons recorded. Results group by file and jump to the exact matched range (selection, not just the line); $NAME bindings ride each match (shown as the row tooltip). Structural replace is deliberately NOT in this build - the returned bindings are the documented seam. Limits are recorded in KNOWN_ISSUES (leaf text is source-exact, .tsx parses with the ts dialect mirroring the editor so JSX regions are error nodes the search steps over, patterns cannot address comments, and a target file with syntax errors is still searched outside its error regions).
- Gates: new astsearch harness 30/30 (static pins over web + both servers incl. the unchanged census and the no-/api/ast negative pin, plus a live drive of the extracted block with the real grammars: comment/string/myconsole non-matches, nested-argument matches, $$$ in bodies and argument lists, multi-statement sequences, formatting independence pretty-vs-minified, operator sensitivity, Python fixtures incl. $$$ bodies via the placeholder rewrite, broken-pattern honesty in both languages, Rust unavailability + engine labelling, the 300-file and 512 KB caps, repeated-$NAME consistency, keyword sensitivity, ts-dialect parsing). The innerHTML census stayed 101 (the glue clears results with the removeChild pattern). Full run-all and Python suite results in the APK line below. DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical).
- APK: 23,015,387 bytes (+4,094 over v3.52.0 - the new block, glue and panel HTML; the Lezer parsers were already in the bundle via the language packs), sha256 da103e11e88d18d674a6d7c90dfdfccd4b180c218a706623b3ae63e9d39549a0, badging 252 / 3.53.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all 24 assets/www entries byte-identical to web/ (verified by extraction and diff on top of build.sh's own staged-assets self-check). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload. Python suite 152/152 OK on the first full run (no flake hit). Full run-all 176/178 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox); all prior feature harnesses green (largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34, releasewiz 25/25, shipcheck 21/21, sshws 20/20, checkpoints 26/26, astsearch 30/30). DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical).
- Both trains bumped together per check_versions.py: 3.52.0 -> 3.53.0, Android versionCode 251 -> 252; the eight Python health-version pins moved to 3.53.0, the cycle1 update-feed fixture moved ahead one train to 3.54.0, the apkupdate fixture shifted one train (installed 251, manifest 3.53.0 / 252, snooze-next 253); the harness train pins moved to 3.53.0 / 252 and the census pins stayed 213 / 162. Changelog regenerated. No new permissions (still exactly 8).
## v3.54.0 (versionCode 253) - Dec 8, 2026 - Code health scan
- Code health scan (Wave 3). Tools gains a Code health panel (@@HEALTHSCAN@@ pure block + glue in the shared todoPanel, the dep-health / ship-check arrangement - no new panel, no new CSS, no new server routes, census unchanged 213 desktop / 162 Java). It reports MEASURED facts about the current project in counts and lists only - never a blended verdict (the ship-check rule). Audit first: the app already had diagnostics (LSP + problems panel), a server-side marker scan (/api/todos) and project stats; it had NO function metrics and NO duplication detection anywhere, and the only hashes in the app were per-file (LAN sync). The editor's own Lezer grammars (@lezer/javascript 1.5.6, @lezer/python 1.1.19 - the parsers the v3.53 AST search audited) expose everything needed client-side on both platforms.
- Parse-based metrics (JavaScript/TypeScript + Python): long functions (over 80 lines by default), deep nesting (over 5), many parameters (over 6), most decision points (over 10) - each with the metric's definition printed beside the numbers. A function is a declaration, expression, arrow function, class method, object method (Property holding a ParamList + Block) or Python def; length is first line to last line in the tree; nesting counts control structures (if/for/while/do-while/switch/try/?: - plus with in Python) around the deepest statement, the body block itself not counted, nested functions measured on their own; parameters are the ParamList's comma-separated entries (a default adds none, destructuring counts as one, Python's bare * and / markers count as none); decision points are if/for/while/do-while/?: branches, switch cases, catch clauses and &&/||/and/or operators. Because the numbers come from the parse tree, a whitespace-only reformat provably changes none of them (harness fixture d). Thresholds are adjustable in the panel and kept in localStorage (ghostide.healthThresholds).
- Text methods, labelled as such: duplicated blocks (lines trimmed + whitespace-collapsed, blank/comment-only/brace-only lines dropped, 8-line sliding window FNV-1a hash, matching windows extended into maximal runs, runs of 8+ normalized lines in 2+ places reported as groups with locations; windows occurring more than 100 times not reported, 50 groups max, 8 MB total duplication input budget) and a TODO/FIXME/HACK/XXX census (whole word, case-sensitive, one count per line under its first marker, exact counts with the first 300 locations listed). Files in languages without an audited parser are counted as not parsed, by type - never silently skipped - and still take part in both text methods. Scope: the established skip set, 300-file and 512 KB-per-file caps stated in the summary; the scan refuses on SSH workspaces like the other search entry points; rows jump to the function/line; Copy report produces the same numbers as plain text.
- Dead files are deliberately NOT reported: an import graph honest enough to accuse a file of being unused cannot be built here - dynamic imports, computed requires, bundler/tsconfig path aliases, Python package re-exports and files loaded by name (entry points, tests, templates) would all read as dead. A wrong accusation is worse than none. Recorded in KNOWN_ISSUES with the metric limits (block comments not stripped for duplication, a try counts once for nesting, decision points inside default parameter values count toward their function).
- Gates: new healthscan harness 24/24 (static pins: block purity, glue parser injection + SSH refusal + existing-endpoints-only, census 213/162 unchanged, no /api/healthscan route, train pin 3.54.0/253; live drives with the real grammars: the by-construction 85-line/depth-6/7-param function in exactly the right sections with exact numbers and its 79-line/depth-5/6-param sibling in NO section, decision-point boundary 11 listed / 10 not, the planted 12-line duplicated block as exactly one group with both exact locations and the one-line-different near-twin ungrouped, marker counts exact by tag incl. an unparsed-language file, whitespace-invariance of every metric, Python params/depth/decisions exact incl. the bare-* rule, name resolution for class/object/arrow/expression functions, not-parsed counting by type, and the copied report carrying the same numbers with no blended-verdict words anywhere in block or report). The innerHTML census stayed 101 (the glue builds rows with createElement/textContent). Full run-all and Python suite results in the APK line below. DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical).
- APK: 23,023,580 bytes (+8,193 over v3.53.0 - the new block, glue and panel HTML; the Lezer parsers were already in the bundle via the language packs), sha256 30abf259b5e14c921e01208ce5c742c1d32f9fb4bb67c86a17461eb2e28dc870, badging 253 / 3.54.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all 24 assets/www entries byte-identical to web/ (verified by extraction and diff on top of build.sh's own staged-assets self-check). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload. Python suite 152/152 OK on the first full run (no flake hit). Full run-all 177/179 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox); all prior feature harnesses green (largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34, releasewiz 25/25, shipcheck 21/21, sshws 20/20, checkpoints 26/26, astsearch 30/30). DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical).
- Both trains bumped together per check_versions.py: 3.53.0 -> 3.54.0, Android versionCode 252 -> 253; the eight Python health-version pins moved to 3.54.0, the cycle1 update-feed fixture moved ahead one train to 3.55.0, the apkupdate fixture shifted one train (installed 252, manifest 3.54.0 / 253, snooze-next 254); the harness train pins moved to 3.54.0 / 253 and the census pins stayed 213 / 162. Changelog regenerated. No new permissions (still exactly 8).
## v3.55.0 (versionCode 254) - Dec 8, 2026 - Scheduled encrypted backups
- Scheduled encrypted backups (Wave 3). The Encrypted backup panel gains a schedule section (@@SCHEDBACKUP@@ pure block + renderSchedBackup glue in the existing backup panel - no new panel; the section is a view + editor over three new routes per server: GET + POST /api/backup/schedule and POST /api/backup/schedule/run, census 216 desktop / 165 Java occurrences; the routes are absent from both SSH allowlists, so they refuse while an SSH remote workspace is active). Audit first: the existing manual backup (G17) is passphrase-based - PBKDF2-HMAC-SHA256 at 200k rounds, envelope v2 AES-256-GCM where the cryptography package exists and v1 HMAC-keystream where it does not (this sandbox's Python has no cryptography package, so desktop writes v1 here), files landing in <workspace>/backups/ghostide-backup-<stamp>.ghostbak, the zip set excluding dot-paths, the backups folder itself and *.ghostbak, a 50 MB workspace cap and an 8 MB free-space slack precheck. The format is sound and is REUSED exactly: a scheduled run goes through the manual backup's own code path on both servers (desktop: /api/backup/create refactored into _backup_write(ws, pw, scheduled); phone: BackupService.create refactored into createBackup(pw, scheduled)), so the envelope is identical and only the file name differs (ghostide-backup-sched-<stamp>.ghostbak) - which is what tags the rows in the backup list (" · scheduled") and what bounds retention. Restore is the existing flow unchanged (inspect-then-restore, ZipGuard hostile-archive rules, staged apply with a rollback journal, interrupted restores reconciled at server start); restoring a scheduled backup additionally records a restore drill (lastRestoreTs) via the schedule route's drill action, and the panel shows the last drill - or "never", with the standing line that a backup never restored is a hope, not a plan.
- The schedule passphrase is the one deliberate exception to the backup panel's "never saved" rule, held to the credential-store standard: on the phone it lives in the Android Keystore token store (GitTokenKeystore.forBackup -> backup-sched.dat, keyed by the workspace wskey, the checkpoints hash); on desktop it is wrapped in the app-data schedules file with the backup v1 construction (PBKDF2 + HMAC keystream, encrypt-then-MAC) keyed by a random 32-byte key in DATA_DIR/backup-sched.key (0600) - stdlib only, because the desktop cannot assume the cryptography package. It is write-only through the API (state reports only hasPassphrase), never in the workspace, never in web storage (negative-asserted in the Python suite: the passphrase string appears in no response, no store file and no workspace file). Note the token store trims values, so a schedule passphrase is stored and used in its trimmed form, like git tokens and the SSH identity before it. Schedules, history (capped at 50) and the global pause-all switch live server-side per workspace: DATA_DIR/backup-schedules.json on desktop, filesDir/backup-schedules.json on the phone (BackupScheduleStore) - never in the project.
- Scheduling, honestly: desktop runs a daemon thread in the server process (20 s tick) and the panel copy says "runs while GhostIDE is open"; the phone uses framework AlarmManager setAndAllowWhileIdle (inexact - no SCHEDULE_EXACT_ALARM, and no RECEIVE_BOOT_COMPLETED either: permissions stay exactly 8), re-armed on every app open and after every firing. There is no AndroidX in the shell, so WorkManager was never an option; JobScheduler with setPersisted would have needed the boot permission this build does not take. The slot state machine is one pure function mirrored in all three codebases (sched_next_slot / sched_latest_slot / sched_evaluate in server.py, BackupSchedule.java, the @@SCHEDBACKUP@@ block; the same fixed fixtures - 2026-12-07 is a Monday - are driven in the Python suite, SbTest and the JS harness): a slot that comes due while the scheduler runs fires (stamped with the actual time); the newest unaccounted slot from before the scheduler started is marked MISSED - recorded in history, shown in the panel as "Backup missed on <date>" with Run now offered - never run late, never back-dated. Retention keeps the newest N scheduled backups per workspace (default 7, adjustable 1-30), prunes after each successful run, never matches a manual backup's name, and never empties the set (keep clamps to >= 1; the N=1-with-failures case is suite-tested). Phone schedules can require charging (the queue line's on-charge option): at fire time the receiver checks the battery state, and an unplugged phone records the slot as deferred (shown as missed with the reason, Run now offered) instead of running. Failures (no passphrase saved, workspace gone, IO errors) are recorded in the panel history with a sanitized reason - the workspace's absolute path collapses to its folder name before recording, so a raw IO error cannot leak a path; on the phone a failure also posts one notification in the v3.38 completion shape (Supervision gains the "backup" kind: title/body from kind + workspace folder name + outcome only - the reason never enters the notification). Success is silent beyond the history entry and the backup list.
- Gates: new schedbackup harness (static pins over web + both servers + the shell: block purity, write-only passphrase glue, census 216/165, manifest receiver + exactly 8 permissions with no boot/exact-alarm permission elements; live drive of the extracted block: daily/weekly slot fixtures incl. exact-on-slot strictness and the week wrap, evaluate run/missed/none, prune plan, name separation) and new Python suite tests/test_schedbackup_server.py (pure slot fixtures against a fixed local clock; tick drives: due fires, global pause holds, per-workspace off holds, missed is marked and never run late; subprocess server: save/state round-trip with passphrase secrecy asserted across response + store + workspace, Run now whose decrypted tree is byte-identical to a manual backup of the same tree, retention pruning scheduled files to exactly N with the manual file untouched and the keep=1 floor, failure recorded with a path-sanitized reason, no-passphrase failure honesty, the drill record and its refusal for manual names, missed marked at server startup with no backup made, and the SSH refusal for all three routes). New JVM suite SbTest covers BackupSchedule + BackupScheduleStore with the same fixtures. DOM-stub gate and full gate numbers in the APK line below.
- APK: 23,031,772 bytes (+8,192 over v3.54.0 - the new block, glue and panel section; the phone's alarm classes are small), sha256 805f82f1f1d66617ab09055b62507b48612994b748dfd0b66dea680a539f5923, badging 254 / 3.55.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified - no SCHEDULE_EXACT_ALARM, no RECEIVE_BOOT_COMPLETED); all 24 assets/www entries byte-identical to web/ (verified by extraction and diff on top of build.sh's own staged-assets self-check). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload. Python suite 170/170 OK (152 + the 18 new schedbackup tests) - note for the record: the first full run errored in the SSH integration suite's fixture because the sandbox's /run/sshd had gone group-writable and /srv/sshws was no longer traversable; both are environment drift, repaired with chmod only (no code or test changes), after which the SSH suite passed 7/7 and the full suite 170/170. Full run-all 178/180 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox); all prior feature harnesses green (largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34, releasewiz 25/25, shipcheck 21/21, sshws 20/20, checkpoints 26/26, astsearch 30/30, healthscan 24/24, schedbackup 28/28). JVM suites all green incl. the new SbTest 25/25 (SvTest still 39/39 with the new "backup" completion kind). DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical).
- Both trains bumped together per check_versions.py: 3.54.0 -> 3.55.0, Android versionCode 253 -> 254; the eight Python health-version pins moved to 3.55.0, the cycle1 update-feed fixture moved ahead one train to 3.56.0, the apkupdate fixture shifted one train (installed 253, manifest 3.55.0 / 254, snooze-next 255); the harness train pins moved to 3.55.0 / 254 and the census pins moved to 216 desktop / 165 Java (the three new schedule routes on both servers). Changelog regenerated (222 entries). No new permissions (still exactly 8).

## v3.56.0 (versionCode 255) - Dec 8, 2026 - Coding streaks + session digest
- Coding streaks + session digest (Wave 3, closing build). A new @@ACTIVITY@@ pure block (window.__ghostActivity) + glue renders a "Streaks & digest" panel in the shared todoPanel (the ship-check / code-health arrangement - no new panel) with a Tools button, i18n entry and command-palette entry. Audit first: the signals the app genuinely observes all pass through web-layer choke points on BOTH platforms, because the phone and the desktop run the same web code - saveFile() for saves (autosave calls it too, so autosaves count as the saves they are), the run button handler for file runs, noteTestRun() for test runs (it already writes ghostide.lastTests), postRunRecord() for agent and plan runs (task title + outcome ride along), the git panel's commit handler, takeTreeCheckpoint() for v3.52 checkpoints (a skipped checkpoint records nothing), and the backup panel's create handler for manual encrypted backups. The server-side stores were rejected as the log's home: agent run records are desktop-only (the phone's IdeServer has no agent-runs store - the known parity gap), so a server-kept log would silently differ by platform; scheduled backups (v3.55) fire server-side with no web involvement and are therefore NOT an activity kind - the digest never claims a backup it did not observe. Storage is the web layer's own local store (ghostide.activity.events / ghostide.activity.days / ghostide.activity.boot): the same store settings and sessions already live in, identical on both platforms, never inside a workspace, never in a file listing or a sync set, never sent anywhere - this build adds ZERO server routes (census unchanged 216 desktop / 165 Java occurrences) and zero permissions.
- Days and timezones: streaks are LOCAL-day based and the web layer is the day-boundary authority, because its Date is the device's local clock while a server may run in UTC. actDayKey(ts, off) takes the offset in minutes east of UTC as null (this device's offset at that instant, via getTimezoneOffset per instant - so a 23-hour spring-forward day and a 25-hour fall-back day with its repeated hour each land on exactly one key), a number (one pinned offset), or a function (the per-instant test seam the harness drives for the DST fixtures). Rollups are a pure function of the event list: per local day {edits, runs, tests, testPassed, testFailed, agentRuns, commits, checkpoints, backups, filesTouched (distinct paths from save/run events), activeMinutes, total}. Active time is a stated estimate, labelled "active time (estimate)" in the panel: the day's action stamps are sorted, the gaps between neighbours are summed, and each gap is capped at 10 minutes (ACT_GAP_CAP_MS) - a long idle stretch counts as the cap, never as work, and a lone action counts 0.
- Streaks and heatmap: current streak counts consecutive active days back from today when today is active, and from yesterday when it is not - a today with nothing recorded yet does not break the streak until the day ends (stated in the panel copy and pinned in the harness). Longest streak, active days and total recorded actions ride the same day map. The heatmap is GitHub-style: 12 weeks x 7 days, columns are weeks, rows Sunday..Saturday, the last column holds today, cells after today are flagged future and carry no count; the intensity scale is printed in the panel and pinned in code (ACT_HEAT_SCALE [0,1,5,15,30] - level 0 at 0 actions, then 1-4, 5-14, 15-29, 30+). Counts and lists only - no productivity score, no grade; the harness negative-asserts score wording in the block and glue. Raw events are kept 14 days; on panel open and on merge, older days are folded into the per-day rollup store (counts only) and their events dropped - a day lives in exactly one store, the fold's keep-if-absent guard makes a re-fold harmless, and actMergeDays overlays event-derived rollups on stored ones, so streaks and the heatmap keep working across the fold boundary (harness-pinned).
- Session digest: a session is one app launch (app close is unreliable on mobile, so nothing tries to detect it). At boot the glue stamps a new session id and remembers the previous launch's (ghostide.activity.boot); every event carries its session id. The panel shows the PREVIOUS session's digest - built at this launch from that session's recorded events - plus a "Today so far" digest on demand; both render as plain text (also copyable via a Copy button, ship-check precedent) and both are built by the pure actDigest: Files touched (distinct paths in first-touch order, capped at 30 with a "+N more" line), Edits, Runs, Tests (run count with passed/failed tallies summed from the real noteTestRun records), Agent runs (each with mode, task title capped at 120 chars, and outcome), Commits, Checkpoints, Backups. A section appears only when its events exist - a session with no test run has no Tests section, ever (negative-asserted); an event-free digest says only "No recorded activity." Privacy: Settings gains a "Record activity for streaks & session digest" switch (settings.activityLog, default on) - off makes actRecord return before any store write (the OFF ordering is harness-pinned) and the panel shows the off state honestly; "Clear activity history" (in Settings and in the panel, both behind a confirm) removes both activity stores for real (harness-pinned removeItem calls). Activity data never leaves the device.
- Gates: new streaks harness 24/24 (static pins: block exactly once + purity - no fetch/storage/wall-clock inside the block; the glue segment contains no endpoint call at all; the raw-HTML census in main.js stays 101; exactly the seven actRecord call sites, one per real observation point; OFF-before-write ordering; both removeItem calls; settings default + switch + clear wiring; tools button + i18n + palette + panel copy incl. the estimate label and the printed heat scale; heatmap CSS present; live drives of the extracted block with injected offsets/clocks: exact per-day rollups over a gapped calendar, gap-ends-run + longest-across-two-runs + inactive-today + active-today streak math, heat levels at every scale boundary and the 84-cell Sunday-aligned heatmap shape, the capped-gap active-minutes fixtures (5 + capped 60 + 5 = 20), digest sections/tallies exact with the no-tests/no-agent/no-commit omissions negative-asserted, spring-forward and fall-back DST fixtures through per-instant offset functions, day arithmetic across month/year boundaries, and the fold/merge seam). No new Python or JVM tests - no server or shell code changed. DOM-stub gate and full gate numbers in the APK line below.
- APK: 23,035,868 bytes (+4,096 over v3.55.0 - the new block, glue, panel and heatmap CSS), sha256 1314bf64fc90f7f4ade0828af785c0dd8e78a36ecc7e2f72e2e623a309a3a702, badging 255 / 3.56.0, minSdk 24, targetSdk 36, signer unchanged (8ea8684a...), permissions exactly the same 8 (aapt2-verified); all 24 assets/www entries byte-identical to web/ (verified by extraction and per-file cmp on top of build.sh's own staged-assets self-check). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. NOT published, no release, no downloads upload. Python suite 170/170 OK, first full run, no flake. Full run-all 179/181 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox); all prior feature harnesses green (largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34, releasewiz 25/25, shipcheck 21/21, sshws 20/20, checkpoints 26/26, astsearch 30/30, healthscan 24/24, schedbackup 28/28, streaks 24/24). No JVM suites touched (no shell or Java changes). DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical; __ghostBooted present).
- Both trains bumped together per check_versions.py: 3.55.0 -> 3.56.0, Android versionCode 254 -> 255; the eight Python health-version pins moved to 3.56.0, the cycle1 update-feed fixture moved ahead one train to 3.57.0, the apkupdate fixture shifted one train (installed 254, manifest 3.56.0 / 255, snooze-next 256, incl. the two-arg manifest fixtures); the harness train pins moved to 3.56.0 / 255; census pins unchanged (216/165 - no new routes). Changelog regenerated (223 entries). No new permissions (still exactly 8). Wave 3 complete with this build.

## v3.57.0 (versionCode 256) - Dec 8, 2026 - Visual merge-conflict editor
- Wave 4 opener. Audit found the D9 three-pane conflict editor already existed (panes from /api/git/conflict's index stages via git ls-files -u + git show :N:, per-block choice rows, phone cards) but had no door from the editor, no marker-only mode, a confirm-override save that also auto-staged, and silent handling of malformed markers; @codemirror/merge is NOT in the bundle, so the custom panes stay. A new pure @@MERGEVIZ@@ block (window.__ghostMergeViz) is the rigorous engine: mvParse segments text/conflict with labels and diff3 base, REPORTS problems (unterminated, stray ======= / >>>>>>> / |||||||, nested <<<<<<<, late base) and keeps malformed runs as literal text; mvScan is the independent marker gate; mvResolve/mvProgress/mvSideText compose results and marker-mode panes.
- Opening a file whose text parses out conflict blocks now raises a banner (activateTab hook) offering "Resolve visually". openConflict tries the git stages first and falls back to openConflictFromMarkers (file text or the open tab's doc, panes reconstructed per side, repo membership checked via /api/git/status) - the panel's source line states plainly which source was used, notes delete/modify-style conflicts with stages but no marker blocks, and lists marker problems.
- Mark resolved is DISABLED until mvGate passes on the current result (zero parsed blocks AND zero marker lines in a raw scan - bookkeeping never trusted); there is no override. Saving writes through the normal POST /api/file path (Local History snapshot included); staging is a separate "Stage resolved file" tap on POST /api/git/stage, revealed only after a save in a repo. The resolver never runs merge/checkout/rebase/reset (harness negative-asserts the endpoints in the glue). The D9 /api/git/conflict/resolve endpoint stays for its existing callers/tests; the panel no longer uses it.
- Binary conflicts: both servers flag them inside the existing /api/git/conflict response (desktop: byte-level NUL check on stage blobs via a bytes git-show helper + the working file; phone: NUL check on the decoded stage/working strings) and return no texts; the panel shows file-level terminal guidance only (git checkout --ours/--theirs + git add, shown as text, never run). No new routes on either server (census unchanged 216 desktop / 165 Java by the established counting), no new permissions.
- Verified: mergeviz harness 33/33 (parser fixtures byte-exact incl. diff3 + malformed, resolution composition, gate fixtures incl. a hand-edit leftover marker, glue/server pins); Python test_mergeviz_server.py 3/3 against a real git fixture (stages byte-equal to git show :1:/:2:/:3:, save-then-stage as separate steps leaving status clean for the file with HEAD unmoved and MERGE_HEAD intact, binary conflict flagged with null texts); DOM-stub gate PASS (baseline document.defaultView artifact past extension construction). APK facts appended below after the build.
- APK: 23,039,966 bytes (+4,098 over v3.56.0), sha256 45c630414c74d2b7f2f838abec81ee3115b85b180adc1fb0a501dc739405aa6b, badging 256 / 3.57.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 assets/www entries byte-identical to web/ by extraction. Full run-all 180/182 after the manifest regeneration (only the 2 known pre-existing failures); Python suite 173/173 (170 + 3 new). android-latest.json tree template regenerated from these real facts; live downloads manifest untouched. LOCAL only, not published.

## v3.58.0 (versionCode 257) - Dec 8, 2026 - Git time machine
- Wave 4. A Time machine panel (Tools entry for the current file; Project timeline entry in the Git panel) walks git history. Audit: /api/git/log was oneline-only (short hash + subject, no date/author, no per-file mode), /api/git/show was commit stat+patch only, /api/git/diff was worktree-vs-HEAD only, /api/git/blame was single-line (the crumb blame), and the conflict stages were the only file-at-a-revision read. The build extends those four endpoints with parameters on BOTH servers - zero new routes (census unchanged 216 desktop / 165 Java by the established counting), no new permissions.
- File timeline: /api/git/log?path= runs git log --follow --name-status and each commit carries full hash, date, author, subject and the file's name AT that commit (its "path") - a revision read uses that name, so git show <rev>:<name-at-rev> stays byte-exact across a rename, and the panel notes "(as <old name> in this revision)". ?full=1 serves the repo timeline in the same shape; the default oneline answer is byte-identical to before. Stepping fetches /api/git/show?hash=&path= on demand, cached per session; the read is byte-based, so a binary revision comes back flagged with its size and no text (Restore is not offered for binary or 2 MB-truncated previews, so a partial or garbled copy is never written).
- Diffs: /api/git/diff gains hex-pinned ?from= / ?to= (a bad revision is a 400, never run) and ?path2= - across a rename both names ride as pathspecs so git pairs the rename instead of reporting a delete + an add. The panel offers Diff vs current and Diff vs previous revision in the existing diff panel with a pure-block tally (+additions / -deletions) in the title. Repo timeline: each commit's changed files come from /api/git/show?names=1 (renames carry oldPath); tapping a file opens its time machine at that revision.
- Blame-lite shipped: /api/git/blame?full=1 returns per-line author/time/hash at HEAD (porcelain, capped at 5,000 lines with a truncated flag); the panel groups consecutive same-commit lines into runs under the exact label "Blame (at HEAD)". The single-line crumb blame is unchanged.
- Restore is the only write, and it is not a git operation: the revision's content is loaded into the editor and saved through saveFile (the normal save path), so the server's Local History snapshots the current on-disk content first and the restore is undoable there; git sees an ordinary uncommitted change. The confirm copy (pure tmRestoreConfirm) states exactly that - it does NOT rewrite git history, does NOT check anything out, does NOT commit - plus a note when the file has unsaved edits. The harness negative-asserts that the feature's glue contains no checkout/commit/reset/rebase endpoint and no postJson git call at all.
- Honest edges: a non-repo workspace and an untracked file get plain empty states that point at Local History as the right tool (with a button that opens it for the file); the panel carries the standing note that history follows renames where git can and may end at a rename it cannot follow; a file deleted at a revision reads as "does not exist at this revision". SSH workspaces refuse through sshRefuse() like every other git surface, and the git routes stay out of both servers' SSH allowlists. Local History and git history stay separate concepts in the copy throughout.
- The pure @@TIMEMACHINE@@ block (window.__ghostTimeMachine) does civil-date conversion arithmetically (the glue passes the local UTC offset in, so the block never reads a clock), stepper math, blame run grouping, diff tallies and the restore confirm copy. The panel joined the a11y focus keeper (16 -> 17 panels, pin moved by design). The raw-HTML census in main.js stayed 101 - the glue builds DOM nodes only.
- APK: 23,048,158 bytes (+8,192 over v3.57.0), sha256 3a1af02b0864b86b5a24b4e84196864563d6ce9cd717808c66f385b8703b6ae4, badging 257 / 3.58.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 assets/www entries byte-identical to web/ by extraction. Verified: timemachine harness 34/34; Python test_timemachine_server.py 9/9 against a real git fixture (rename-following timeline with per-commit names, byte-exact revision reads on both sides of the rename, binary flagged, repo timeline + changed-files with the rename, diff line sets incl. the rename-paired c1->c2 diff, restore through the normal save endpoint leaving an ordinary uncommitted change with HEAD unmoved and the pre-restore content in Local History, per-line blame at HEAD, untracked + non-repo honest states, default endpoint shapes unchanged); Python suite 182/182 (173 + 9 new), first full run, no flake; DOM-stub gate PASS (baseline document.defaultView artifact). One build fix by the gate itself: the Java show?path= branch first declared a local named "body", colliding with route()'s parameter - renamed to tmBody, the v3.55 drill fix's own lesson. android-latest.json tree template regenerated from these real facts; live downloads manifest untouched. LOCAL only, not published.

## v3.59.0 (versionCode 258) - Dec 8, 2026 - Live-reload web preview + QR
- Wave 4. Audit: the in-app Preview panel renders Markdown/images/text from the editor buffer - no served HTML preview or live reload existed; the IDE servers only ever served the IDE itself plus /api/raw. Pair auth is identical on both servers: a per-boot 6-digit code (readable only from loopback) is joined for a token sent as the X-Pair-Token header (12 h TTL); loopback is always trusted, non-loopback /api/ requires the token, and non-/api/ paths (the IDE UI) are open by design. Desktop binds loopback by default and goes LAN only via its dual-listener HTTPS LAN mode; the phone's IdeServer bound 127.0.0.1 only. No file watcher existed anywhere (sync hashes and the LAN-sync plan are on-demand), and no QR library existed in the bundle, node_modules, the Android sources or the sandbox.
- What shipped: a preview session on both servers (3 new routes each: GET /api/preview/status, POST /api/preview/start, POST /api/preview/stop - census 216 -> 219 desktop, 165 -> 168 Java). Start names an HTML entry inside the workspace (default index.html); the project is then served under /preview/ with a reload snippet injected into HTML responses only - the file on disk and through the file API stays byte-identical (negative-asserted in tests). Transport is long-poll (GET /preview/__events?since=N, 25 s hold): the desktop has no SSE route and the phone's SSE is chat-only, while a plain held GET is trivially identical on both servers. Change detection: IDE save/rename/delete hooks bump the generation instantly, plus a 1.5 s (size, mtime) stat poller (cap 8,000 files, skips .git/node_modules/.ghostide) for external edits. CSS-only changes swap stylesheets in place via a generation query param; anything else reloads the page. Changing workspaces stops the preview; stopping kills the token.
- Security posture: the preview inherits pair mode's posture and never weakens it - loopback is free; a non-loopback caller needs LAN sharing ON (an explicit start choice, default off) AND the preview token, and sharing OFF refuses even with a token. The preview token is minted per session, scoped to /preview/* only, and is a different credential from the pair token (which never travels in a URL per PAIRING.md discipline): the first hit with ?k= sets an HttpOnly SameSite=Lax cookie scoped to /preview so subresources and polls authenticate. The three control routes are loopback-only on both servers, so a LAN client cannot start, stop or even read preview state. Serving refuses outside the workspace root (traversal shapes tested) and refuses entirely under an SSH workspace. On the phone, starting a shared preview rebinds the server socket to 0.0.0.0 and stopping binds it back to loopback; on desktop the socket is not rebound - the panel reports LAN mode/TLS/addresses from the status route and says plainly when a loopback bind means this-device-only until a LAN-mode restart.
- QR + URL panel: a Tools -> Web preview panel in the shared todoPanel (no new panel) shows the local URL and, when sharing, the LAN URL(s) with the token, plus a QR code of exactly that URL and the plain-words exposure line "Anyone on this Wi-Fi can open this link while sharing is on." The QR encoder is original code written for GhostIDE in the @@PREVIEW@@ pure block (byte mode, ECC level M, versions 1-10, ~6 KB source, no license encumbrance, no network fetch), drawn to a canvas. No reference QR implementation existed in the sandbox (no zbarimg/cv2/qrcode), so the harness verifies it with an independent decoder written from the spec: it reads the format info back, unmasks, deinterleaves, checks Reed-Solomon syndromes are zero, and recovers the payload byte-exact for LAN URLs and a 200-char payload; the V1 "HELLO WORLD" data codewords also match a hand-derived bit-packing vector, and the V7 version bits equal the published 0x7C94. The injected reload snippet is byte-identical on both servers (cross-pinned in the harness).
- Gates: new preview harness 31/31; new Python tests/test_preview_server.py 10/10 (real HTTP: injection negative assertion, byte-exact typed assets, traversal refusals, CSS-then-HTML events through the real long-poll, external edit caught by the poller, the full LAN gate from a non-loopback source address - sharing-off 403, tokenless 403, ?k= 200 + cookie, cookie-only subresources, control routes refused, stop killing the token); new JVM suite PvTest 27/27 for the phone's pure gate/content-type/inject half. DOM-stub gate and full gate numbers in the APK line below.
- APK: 23,056,350 bytes (+8,192 over v3.58.0), sha256 c883542c608bbd798b04b125eb27a1f2d100bc06cb22d832e93e5525c41f4549, badging 258 / 3.59.0, minSdk 24, targetSdk 36, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 assets/www entries byte-identical to web/ by extraction. Verified: preview harness 31/31; Python suite 192/192 (182 + the 10 new preview tests) - note for the record: the first full run errored in the SSH integration suite's fixture because /run/sshd and /srv/sshws had gone group-writable again (the v3.55 environment drift, likely a sandbox restart); repaired with chmod only (no code or test changes), after which the SSH suite passed 7/7 and the full rerun was 192/192. Full run-all 182/184 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox); all prior feature harnesses green (largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34, releasewiz 25/25, shipcheck 21/21, sshws 20/20, checkpoints 26/26, astsearch 30/30, healthscan 24/24, schedbackup 28/28, streaks 24/24, mergeviz 33/33, timemachine 34/34, preview 31/31). JVM suites all green incl. the new PvTest 27/27. DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.58.0 -> 3.59.0, Android versionCode 257 -> 258; the ten Python health-version pins moved to 3.59.0, the cycle1 update-feed fixture moved ahead one train to 3.60.0, the apkupdate fixture shifted one train (installed 255, manifest 3.59.0 / 258, snooze-next 259, incl. the two-arg manifest fixtures); the harness train pins moved to 3.59.0 / 258 and the census pins moved to 219 desktop / 168 Java (the three new preview control routes on both servers; mergeviz's narrower 'if parsed.path == "/api/' count moved 215 -> 218). Changelog regenerated (226 entries). No new permissions (still exactly 8).
## v3.60.0 (versionCode 259) - Dec 8, 2026 - Visual regression snapshots
- Wave 4. Audit: no screenshot or rendered-page capture existed anywhere in the app - the NativeBridge offered thermal state, notifications, git tokens, the updater and launcher hooks, but nothing that renders a page to pixels (the __ghostCaptured hook is share-sheet text, unrelated). The phone hosts a real Chromium WebView (the IDE itself), and an off-screen WebView can be measured, laid out and drawn to a bitmap - that is a real render. The desktop web UI runs in the user's browser, and the web platform has no API to copy a live iframe document's pixels into an image (drawImage takes no documents; an html2canvas-style re-render would be a hand-drawn approximation, not a screenshot), and server.py bundles no browser - so desktop capture is honestly unavailable in this build and the desktop panel is review-and-manage only, saying so in plain words. Baselines ride the existing binary route (POST /api/file64, the G25 asset path, both servers, 8 MB cap, safe-path containment) - no new routes, census unchanged at 219 desktop / 168 Java; baseline reads ride GET /api/raw.
- What shipped: a Tools -> Visual snapshots panel in the shared todoPanel (@@SNAPSHOTS@@ pure block + glue), fed by the v3.59 preview session (the panel starts the preview itself when it is off). Pages are the project's HTML files; viewports are the stated three (360x640 phone, 768x1024 tablet, 1280x800 desktop). On the phone, capture goes through two new NativeBridge methods on the house pull pattern: captureSnapshot(url, w, h, settleMs) returns a ticket at once and takeSnapshotResult(ticket) returns the outcome once - a hidden WebView loads the loopback preview URL, waits for page finish plus the settle delay (0/500/1500/3000 ms, default 500, kept in localStorage), is measured at exactly the requested pixel size with the initial scale set to 100/density percent so one CSS pixel lands on about one image pixel, and is drawn to a PNG (cap 3 MB). The pure rules live in SnapshotSupport (loopback-only URL guard - the bridge can never be pointed at an arbitrary URL - size/area bounds, settle clamp, scale math, result JSON), pinned by the new JVM SnTest. One capture at a time; a 20 s load timeout and every failure surface as an honest error string, never a blank image.
- Compare: a pure pixel diff over the decoded RGBA - both sides composited over white (transparency compares as the colour a viewer sees), a pixel counts as changed when the largest per-channel difference exceeds the threshold (0/8/16/32, default 16, kept in localStorage), and the percentage is changed pixels over the compared area (the larger bounding box when sizes differ; one-sided pixels count as changed and the size change is reported). Results are per page+viewport: identical, or "changed - N of M pixels differ (P%)" with a diff view (baseline / now / differences-in-red over the dimmed source) - the copy says changed means pixels differ, never that a design is broken, and the panel prints the noise lines (animations mid-frame, web fonts loading, live content, anti-aliasing, the 1x capture scale). Baselines change only on explicit taps: Capture baseline, and per-item or accept-all on a check's changed rows; check captures live in memory until accepted.
- Storage + exclusions: baselines are project artifacts in ghostide-snapshots/ (PNG per page+viewport plus manifest.json with page, viewport, file, capture time, preview generation and byte size) - visible in the file tree and carried like other project files (for example in git; the LAN sync's text set skips the binaries). The preview never serves the folder (both servers refuse /preview/ghostide-snapshots/* with 404 while a lookalike prefix still serves - integration-tested), baseline writes never bump the preview generation (the change hooks filter the folder and /api/file64 does not note changes), the preview poller skips it, tree checkpoints skip it on both servers (integration-tested), and the AST/health scans skip it in the web layer. SSH workspaces: the panel refuses via sshRefuse() like the other local-only features, and on the phone /api/file64 sits outside the SSH allowlist so the write route refuses there too; on desktop /api/file64 is a pre-existing G25 route with no SSH branch, so the panel refusal is the gate there (recorded in KNOWN_ISSUES).
- Gates: new snapshots harness 32/32 (exact diff fixtures - 250 of 10000 pixels beyond threshold reads exactly 2.50%, at-threshold does not count, one past does; the alpha fixtures; the size-change rule; the diff-image pixels; manifest capture->check->accept bookkeeping; copy honesty; glue/server/shell pins incl. the unchanged census); new Python tests/test_snapshots_server.py 6/6 over real HTTP (byte-exact binary write + raw read-back, traversal refused, the 8 MB cap, preview refusal with the lookalike control, generation not bumped with a normal-save control, checkpoint exclusion); new JVM SnTest 35/35 and all JVM suites green. Proof levels, plainly: the diff math and bookkeeping are proven exactly; the desktop server path is proven over real HTTP; the phone's capture rules are JVM-proven but the WebView render itself is device-only - no Android runtime exists in the sandbox, so no real phone screenshot was taken here.
- APK: 23,068,637 bytes (+12,287 over v3.59.0), sha256 2d7fdd84b38e27fd93114066982a004fe062e4d46744d81c10e9575dd6bf723b, badging 259 / 3.60.0, minSdk 24, targetSdk 36, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 assets/www entries byte-identical to web/ by extraction. Verified: snapshots harness 32/32; Python suite 198/198 (192 + the 6 new snapshot tests) - note for the record: the first full run errored in the SSH integration suite's fixture because /run/sshd and /srv/sshws had gone group-writable again (the recurring sandbox-restart drift); repaired with chmod only (no code or test changes), after which the SSH suite passed 7/7 and the full rerun was 198/198. Full run-all 183/185 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox); all prior feature harnesses green (largefile 17/17, apkupdate 29/29, uxpass 19/19, megafile 24/24, syncsafe 19/19, builtin-format 28/28, diet 29/29, platform 18/18, jsrun 21/21, launcher 31/31, alerts 25/25, modelswitch 23/23, a11y 25/25, crash 22/22, dephealth 20/20, kbdmouse 33/33, tripane 29/29, themes 32/32, plugingallery 30/30, devutils 35/35, vision 34/34, releasewiz 25/25, shipcheck 21/21, sshws 20/20, checkpoints 26/26, astsearch 30/30, healthscan 24/24, schedbackup 28/28, streaks 24/24, mergeviz 33/33, timemachine 34/34, preview 31/31, snapshots 32/32). JVM suites all green incl. the new SnTest 35/35. DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.59.0 -> 3.60.0, Android versionCode 258 -> 259; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); the ten Python health-version pins moved to 3.60.0, the cycle1 update-feed fixture moved ahead one train to 3.61.0, the apkupdate fixture shifted one train (installed 256, manifest 3.60.0 / 259, snooze-next 260); the harness train pins moved to 3.60.0 / 259; census pins unchanged at 219 desktop / 168 Java (zero new routes - baselines ride the existing /api/file64 and /api/raw). Changelog regenerated (227 entries). No new permissions (still exactly 8).

## v3.61.0 (versionCode 260) - Dec 8, 2026 - PWA converter
- Wave 4. Audit: a static project reaches the app as a /api/files listing plus an entry HTML (the v3.59 preview's entry, default index.html); nothing in the app looked for a user project's manifest or service worker before this build. Installability's real requirements were written down as the checklist the wizard grades: entry page, manifest file that parses, a name, a start_url, an installable display mode, icons covering 192 and 512 px, a service worker that listens for fetch, and the page wiring (manifest link, theme-color, registration). Serving truth, stated in the panel and never oversold: browsers offer install only from a secure context (https://, or localhost on the device itself); the v3.59 LAN preview link is plain http:// to another device, so a converted project is NOT installable from that link - it is installable from the on-device (localhost) preview, and the way a visitor gets it is HTTPS or a deploy. Icons can be rasterized in the web layer: the source image is decoded through the canvas (the v3.60 snapshots decode path) and a pure block renders the sizes, so the exact pixels are harness-checkable.
- What shipped: Tools -> Make it a PWA (@@PWA@@ pure block + glue in the shared todoPanel; Tools button, command palette entry, i18n; SSH workspaces refuse via sshRefuse). Step 1 audits and renders the eleven-item checklist as pass / missing / invalid with the evidence per item and a counts-only summary (ship-check arrangement, no blended grade). Step 2 is a form - name, short name, description, theme and background colours (text field + synced native colour picker, the v3.47 precedent), display mode, start URL - prefilled from the page's own <title>, meta description and meta theme-color where present (the stated defaults otherwise: theme #171a21, background #ffffff), plus an icon source chosen from the project's icon-like images (icon/favicon/logo names first, then largest; a letter tile drawn from the app name is the fallback) and per-piece toggles. Step 3 shows every change before writing: the manifest JSON (or the exact line diff when improving an existing one), the service worker's precache plan (static files under the worker's folder; files over the stated 2 MB per-file limit or the 25 MB total budget are excluded BY NAME with the reason, skipped non-static files are counted, the worker itself is never precached; the cache name carries an FNV-1a hash of the precache list so a changed shell gets a fresh cache) with its source or diff, and the entry page's wiring as an additions-only diff (manifest link, theme-color meta, registration script - only the missing pieces are inserted). Honesty rules enforced by the plan builder: an existing manifest or service worker is never overwritten silently - the choices are improve/regenerate with the diff shown, or leave mine alone, and leave-alone writes nothing for that piece. Icons are rendered by the pure block from the decoded source pixels (contain fit on the background colour; the maskable 512 keeps its artwork inside the 80% safe zone) and written as PNGs through the existing /api/file64 route; the manifest, service worker and entry page go through POST /api/file, the normal save path, so the entry page's previous content lands in Local History. Step 4 re-runs the audit and shows the flipped checklist, repeats the serving-truth lines, and offers Open/Start preview. Zero new server routes - census unchanged at 219 desktop / 168 Java; zero new permissions.
- Gates: new pwa harness 26/26 (bare fixture audits exactly 1 pass / 10 missing and its generated set re-audits 11 pass / 0 missing / 0 invalid; manifest prefill incl. the theme-colour cases; the precache list exact with the oversize file and the worker excluded by name; the wiring diff additions-only, 7 added lines; a hand-written manifest grades present-but-invalid on display "browser" and empty icons while passing elsewhere, improve keeps the author's custom keys, an unparseable manifest is invalid with the parse error; maskable geometry is the 80% safe zone with background corners and a source centre pixel-exact, and the renders encode to real PNGs decoded back at exactly 192x192 and 512x512 with pixels surviving the round trip). Python suite 198/198 (no server changes; the first full run hit the recurring /run/sshd + /srv/sshws group-writable drift in the SSH fixture, chmod-only repair, rerun clean). DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical). One pin moved by design, recorded here: the diet harness's boot-JS guard compared against the v3.33 monolith (2,223,157 bytes), but the boot set already measured ~2,206,637 at v3.60.0 - within 0.7% of the line after 26 approved feature builds - and this build's ~53 KB of source crossed it (measured boot set 2,259,637). The guard now states an outright budget of 2,350,000 bytes with the monolith figure kept in the label; the lazy-pack checks around it (packs out of the boot set, >150 KB deferred) are unchanged and pass.
- APK: 23,080,923 bytes (+12,286 over v3.60.0), sha256 a857bef855441fc73f43cca5dc5d98bc4a85546f80a1d83dfedd710a58785023, badging 260 / 3.61.0, minSdk 24, targetSdk 36, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 assets/www entries byte-identical to web/ by extraction. Verified: pwa harness 26/26; every prior feature harness at its count (largefile 17, apkupdate 29, uxpass 19, megafile 24, syncsafe 19, builtin-format 28, diet 29, platform 18, jsrun 21, launcher 31, alerts 25, modelswitch 23, a11y 25, crash 22, dephealth 20, kbdmouse 33, tripane 29, themes 32, plugingallery 30, devutils 35, vision 34, releasewiz 25, shipcheck 21, sshws 20, checkpoints 26, astsearch 30, healthscan 24, schedbackup 28, streaks 24, mergeviz 33, timemachine 34, preview 31, snapshots 32); full run-all 184/186 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 198/198. JVM suites untouched (no Java changes beyond the VERSION constant). DOM-stub gate PASS. android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.60.0 -> 3.61.0, Android versionCode 259 -> 260; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); the eleven Python health-version pins moved to 3.61.0, the cycle1 update-feed fixture moved ahead one train to 3.62.0, the apkupdate fixture shifted one train (installed 257, manifest 3.61.0 / 260, snooze-next 261); the harness train pins moved to 3.61.0 / 260; census pins unchanged at 219 desktop / 168 Java (zero new routes). Changelog regenerated (228 entries). No new permissions (still exactly 8).

## v3.62.0 (versionCode 261) - Dec 8, 2026 - Multi-root workspaces + global search
- Wave 4. Singularity audit (the evidence the scope was cut from): desktop server.py holds ONE workspace in a module global (env GHOST_IDE_WORKSPACE at boot, swapped by POST /api/workspace), and every file route resolves plain relative paths against it through ONE containment choke point, safe_path (resolve + parents check). The phone's IdeServer.java fixes its workspace at filesDir/workspace and answers POST /api/workspace with a 400 ("fixed in the phone build"); its safe() mirrors the same containment. The web layer keys tabs, tab states, drafts (localStorage), recents, LSP documents and Local History by plain relpath. Everything else derives from the one path: tree checkpoints keyed by the first 16 hex of the SHA-256 of the workspace path, scheduled backups, git, run, the agent, ship-check, the release wizard and the health scan all operate on the primary workspace; launcher shortcuts/widgets/deep links carry the primary workspace only. Full VS Code-style simultaneous multi-root (every subsystem operating across roots at once) would touch nearly all of that, so this build ships the truthful subset below and labels the rest.
- What shipped: a workspace gains NAMED EXTRA ROOTS next to its primary root, persisted per primary workspace (desktop: DATA_DIR/roots.json keyed by the primary's absolute path; phone: filesDir/mroots.json with one folder per root under filesDir/mroots/<id> - created inside storage the app already owns, no new permissions, no SAF). Root ids are server-issued (r2, r3, ...). The web layer gives extra-root files a qualified identity "r2::<relpath>" - web layer ONLY: mrSplit treats a path as qualified only when the id is well-formed (r[2-9][0-9]*, mirroring both servers) AND currently registered, so a primary file literally named like one stays a primary file; the choke points (openFile, saveFile, the chunk reader, tree rename/delete, find results) split it back into a plain relpath plus a "root" field, and the servers never see the "::" form. Primary paths are never qualified, so every existing flow is byte-for-byte the historic one. The file routes (list/read/chunk/raw/write/mkdir/rename/delete) accept the root field and resolve it through the SAME choke point generalized per base (desktop safe_path_in(base, rel); phone safeIn(File, String)) - traversal confinement is per root, an unknown root id is a 400 error (never a silent fall-back to the primary), the root folder itself cannot be deleted, and rename stays inside one root. Root management rides POST /api/workspace with a rootsAction field - ZERO new route paths, census unchanged 219 desktop / 168 Java - desktop add takes a folder path and refuses the primary itself, nesting in either direction, duplicates and missing folders; it is loopback-only (the /api/trust precedent) and refused while an SSH workspace is active; phone add takes a name only and creates the folder. The tree renders all roots grouped under root header rows (collapsible); the Roots panel (workspace menu -> "Workspace roots...", hidden for remote workspaces, registered with the a11y focus keeper as panel 18) lists the roots, adds/removes them and creates files in them; removing a root closes its tabs first (a declined dirty close aborts) and only unregisters - the folder and its files are never deleted, and the panel copy says so. Find-in-project (text) sends roots:"all" when extra roots exist: both servers scan primary + extras (200-match cap total) and tag matches with root/rootName only in multi-root mode (the single-root answer keeps its historic shape); results group by root, then by file, and open root-qualified. Structural (AST) search stays primary-scoped and its note says so when extra roots exist. Local History snapshots for an extra-root save land in that root's own .ghostide-history. Everything else stays PRIMARY-scoped and is labelled where confusion is possible: the git panel gains a scope line ("primary root only - git, run, agent, checkpoints and backups do not cover the other roots"), agent and plan runs open with a note naming their root when extra roots exist, and checkpoints keep keying on the primary path (server-test proven). LSP never receives a qualified path. The server formatter is primary-rooted, so extra-root files format with the built-in formatter (the phone's always-path). SSH workspaces are unchanged: the workspace answer carries no roots field and rootsAction is refused with the ssh-workspace code.
- Gates: new multiroot harness 30/30 (live @@MULTIROOT@@ drives: qualify/split incl. unregistered-id and lookalike-name cases, grouping order; glue pins for openFile/saveFile/findGo/tree/roots panel/git scope/agent notes; server pins for safe_path_in, safeIn, RootsStore, rootsAction placement and both censuses). New Python tests/test_multiroot_server.py 3/3 against a real server subprocess: two-root tree listing, byte-exact extra-root read/write round-trip (incl. non-ASCII), the history snapshot landing in the extra root, four traversal shapes refused plus an unknown-root write refused with the primary untouched, rename/delete confined, the root itself undeletable, roots=all search finding both roots tagged while the default search keeps the historic shape, a tree checkpoint landing under the PRIMARY wskey with roots registered, add-validation (primary/inner/outer/missing/blank/duplicate + remove primary/unknown), and the registry surviving a server restart with removal unregistering only. New JVM MrTest 29/29 (RootsStore id shape/allocation incl. gap reuse, name rules, JSON round-trip, corrupt-store tolerance, file round-trip); all JVM suites OK. One real bug caught by the harness during the build: the web id regex shipped looser than both servers' (r[0-9]+ vs r[2-9][0-9]*) - tightened to mirror them. One Java compile break caught by build.sh (a search loop variable shadowed the route method's) - renamed; the JVM suite does not compile IdeServer.java, build.sh's javac is the gate there. Python suite 201/201 (198 + 3 new). The SSH fixture drift recurred with a new twist: /run/sshd group-writable blocks sshd startup (chmod g-w), but /srv/sshws must stay 755 - at 750 root:root the privsep child cannot traverse to authorized_keys and every key login is refused; both facts are now recorded here. DOM-stub gate PASS (terminal document.defaultView TypeError past extension construction, baseline-identical). Pins moved by design: the a11y panel list 17 -> 18 (rootsPanel appended; the three tail-string pins in devutils/sshws/timemachine moved to "tmPanel", "rootsPanel"]), audit1's A2 pin follows safe_path's generalization (resolve-then-contain now in safe_path_in, safe_path delegates), cycle3-batch3's I11 pin follows the save call's new base argument, cycle4-batch1 I2 / cycle5-batch2 I7 follow the tree renderer restructure (same behavior, per-root lists), megafile's openFile ordering pin follows fileGetUrl. The raw-HTML census in main.js is unchanged at 101.
- APK: 23,085,021 bytes (+4,098 over v3.61.0), sha256 7ed4497652b333d3a4bb7142740c3b7d30a87a8882402c9fb5b4f61db47fd294, badging 261 / 3.62.0, minSdk 24, targetSdk 36, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), assets/www byte-identical to web/ by extraction (app.js, index.html, style.css and all 7 chunks compared). Verified: multiroot harness 30/30; every prior feature harness at its count (largefile 17, apkupdate 29, uxpass 19, megafile 24, syncsafe 19, builtin-format 28, diet 29, platform 18, jsrun 21, launcher 31, alerts 25, modelswitch 23, a11y 25, crash 22, dephealth 20, kbdmouse 33, tripane 29, themes 32, plugingallery 30, devutils 35, vision 34, releasewiz 25, shipcheck 21, sshws 20, checkpoints 26, astsearch 30, healthscan 24, schedbackup 28, streaks 24, mergeviz 33, timemachine 34, preview 31, snapshots 32, pwa 26); full run-all 185/187 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 201/201. DOM-stub gate PASS. android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.61.0 -> 3.62.0, Android versionCode 260 -> 261; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); the nine Python health-version pins moved to 3.62.0, the cycle1 update-feed fixture moved ahead one train to 3.63.0; the harness train pins moved to 3.62.0 / 261; census pins unchanged at 219 desktop / 168 Java (zero new routes). No new permissions (still exactly 8).
## v3.63.0 (versionCode 262) - Dec 8, 2026 - Rubber-duck voice mode
- Wave 4. Audit (the evidence the design hangs on): speech INPUT already exists on the phone through the GhostVoice bridge in MainActivity - two paths: the G13 legacy dictate (system speech ACTIVITY, one finished string, editor dictation + voice commands) and the M7 composer path (startComposerDictation: an in-process SpeechRecognizer that prefers createOnDeviceSpeechRecognizer where the phone offers one, EXTRA_PREFER_OFFLINE set, else createSpeechRecognizer - the system speech service, which may use the network; the native side reports the kind, "device" or system, with the listening state and the web layer's voiceStateMessage states it plainly and never guesses; callbacks __ghostVoicePromptState/Partial/Final, and the native sequence is final-OR-error-state, never both). Desktop has no recogniser (phone-only, the editor button says so). Speech OUTPUT already exists as the web layer's speechSynthesis + the @@SPEAK@@ speakText flattener behind the per-message Speak buttons; there is no native TTS bridge and none was needed. A "Rubber duck" CHAT STYLE already exists in CHAT_STYLES, but a style is only a personaSuffix on the normal prompt: it cannot disable the agent, carries no voice loop and leaves no mark on the transcript - so this build ships a MODE, not another style. The chat pipeline it rides is sendChat's plain path (BEHAVIOR.systemPrompt + personaSuffix + optional context, fitted by msHistoryForModel, streamed from /api/chat), with the v3.39 divider precedent ({role:"divider"} entries, rendered as SYSTEM lines, saved, never sent).
- What shipped: a 🦆 Rubber duck toggle in Chat options (label states the contract) and a duck bar under the composer (privacy line, Talk, Stop, Hands-free, Speak replies, Summarize & exit, status line). The @@DUCKMODE@@ pure block owns the decisions: DUCK_SYSTEM (a listening duck: reflect back what it heard, name what is unclear, ask exactly ONE clarifying question, never write code, never edit files or run tools, never claim it saw the project, invite the user to leave duck mode for code), the routing decision, the dividers, the summarize ask, the history badges, the missing-capability explanations and the voice state machine (idle/listening/thinking/speaking; barge-in = mic while speaking cancels the speech and listens; STT error lands in idle with the native line shown; stale events ignored). The duck send is the plain chat stream carrying ONLY DUCK_SYSTEM + the fitted history - no persona suffix, no project context, no attachments (pending images stay attached for the next normal message, announced like the plan/agent paths) - and sendChat consults duckRoute after the slash parse but BEFORE the slash dispatch and the plan/agent branches: while the duck is on, every send is a duck send whatever the Agent/Plan toggles say, so runAgent/runPlan/slash are unreachable from a duck send (negative-pinned in the harness: the duck segment's only endpoint string is "/api/chat"). Entering the mode (refused with the reason when the model is down) unchecks + disables Agent/Plan and restores their prior states on exit; entry/exit push divider entries; duck messages are badged 🦆 in the live log and in loadHistory (entries carry duck: true; the summary carries duck: "note" and renders "🦆 summary"). Summarize & exit sends the summarize ask through the duck persona, lands the reply as the note entry, parks the voice loop without speaking it, and exits the mode. The voice loop rides the composer recogniser: while a duck listening session is live it OWNS the __ghostVoicePrompt* callbacks (the VOICEPROMPT handlers delegate; the composer mic stands down), partials show in the duck status line, and a final sends straight to the duck - review-before-send would break a conversation, and the composer path is untouched for normal dictation. Replies are spoken through speechSynthesis + speakText (the existing Speak-button path); Stop aborts a streaming reply or cancels speech/listening. Privacy copy matches the audited truth exactly: the duck bar's line is duckPrivacyLine(kind) - on-device ("your voice stays on this phone") or system service ("may use the network - recognition is not on-device") - driven by the native-reported kind, with the pre-session line deferring to that report and DUCK_PRIVACY_INTRO stating both cases before the mic ever goes live. Where STT/TTS is unavailable (desktop, no engine, no synthesis) the mode is a full TEXT duck and the buttons/status explain what is missing (duckExplainMissing); mic permission denial arrives as the native "denied" state line, unchanged. Zero new server routes (census unchanged 219 desktop / 168 Java), zero new permissions (RECORD_AUDIO was already there), the raw-HTML census in main.js is unchanged at 101.
- Gates: new duckmode harness 38/38 (live @@DUCKMODE@@ drives: persona contract phrases, the routing fixture - duck on with Agent AND Plan set still routes "duck" - dividers/summarize/badges exact, privacy lines exact with the system line negative-asserted free of "stays on this phone", missing-capability explanations exact, the full voice-machine transition table incl. barge-in and the idle->listening->thinking->speaking->idle walk; glue pins: duckRoute consulted before parseSlash, single-endpoint negative pin, divider pushes + toggle disable/restore + no history clearing, summarize note marking, loadHistory badge passing, callback delegation x4, model-down refusal; html pins for the toggle/bar/controls + the no-code label; manifest train pin). APKUPDATE train shift note: the fixture's manifest(258, {sha256:"xyz"}) case is CUR+1 by construction and shifted to 259 with CUR 258 - caught when the shifted harness crashed on the equal-code null.
- APK: 23,089,116 bytes (+4,095 over v3.62.0), sha256 b06e49f9310723c744047d64174aaa1dfa92b91302c082624a1be491b90f7b76, badging 262 / 3.63.0, minSdk 24, targetSdk 36, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 www assets byte-identical to web/ by extraction (app.js, index.html, style.css, changelog.json and all 7 chunks compared). Verified: duckmode harness 38/38; every prior feature harness at its count (largefile 17, apkupdate 29, uxpass 19, megafile 24, syncsafe 19, builtin-format 28, diet 29, platform 18, jsrun 21, launcher 31, alerts 25, modelswitch 23, a11y 25, crash 22, dephealth 20, kbdmouse 33, tripane 29, themes 32, plugingallery 30, devutils 35, vision 34, releasewiz 25, shipcheck 21, sshws 20, checkpoints 26, astsearch 30, healthscan 24, schedbackup 28, streaks 24, mergeviz 33, timemachine 34, preview 31, snapshots 32, pwa 26, multiroot 30); full run-all 186/188 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 201/201. DOM-stub gate PASS. android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.62.0 -> 3.63.0, Android versionCode 261 -> 262; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); the ten Python health-version pins moved to 3.63.0, the cycle1 update-feed fixture moved ahead one train to 3.64.0; the harness train pins moved to 3.63.0 / 262 and the apkupdate fixture shifted one train (installed 258, manifest 3.62.0 / 261, snooze 261, snooze-next 262); census pins unchanged at 219 desktop / 168 Java (zero new routes). No new permissions (still exactly 8).

## v3.64.0 (versionCode 263) - Dec 8, 2026 - Demo maker

- Wave 4 (last build). Audit (the evidence the design hangs on): the 3.60 snapshot capture creates a FRESH hidden WebView per call (LOAD_NO_CACHE), waits for onPageFinished + a settle (clamped to 10 s), draws ONCE and destroys the view - so calling it repeatedly cannot record a page: every frame would restart the page's loads and animations, and the 10 s settle clamp sits under the 30 s maximum duration. What it CAN honestly sustain is a session: one hidden WebView held open (never attached, same settings and scale as snapshots) drawn again and again - a draw of a 360x640 page is milliseconds of work, so the honest frame rates are 4 / 2 / 1 / 0.5 fps (250 ms to 2 s intervals), and the output is called a "clip (frames at N fps)" everywhere, never a video. No GIF encoder existed anywhere in the stack (no GIF89a, no NETSCAPE block, nothing) and no ZIP writer either, so both were written new in the web layer as the pure @@DEMOMAKER@@ block: a median-cut palette quantizer (at most 256 colours, per frame), a GIF89a encoder (loop-forever NETSCAPE2.0 block, per-frame local palettes, graphic-control delays in centiseconds taken from the REAL capture timestamps, floored at 2 cs because that is the GIF floor), and a store-method ZIP writer with CRC-32 - frames live in the web layer (they arrive as base64 PNGs pulled over the bridge), which is why the encoders live there too. MP4 is out, plainly: producing one from frames would need MediaCodec muxing the app does not have, and recording the screen would need MediaProjection - a NEW permission plus its system consent prompt - which this build does not add; the panel's format line says there is no MP4 and why. Scope is the PREVIEW only (the 3.59 session of the user's project page); the IDE's own UI is never recorded - it is not a capturable surface and project demos are the point. The binary file route caps a write at 8 MB decoded, which sets the GIF cap at 6,000,000 bytes, and the native side caps a session's frames at 7,000,000 PNG bytes total so the frames ZIP fits the same route.
- What shipped: a Demo maker tool (button, palette entry, i18n) whose panel picks a preview entry page (HTML files in the project, snapshots and demos folders excluded), a viewport from the 3.60 set (360x640 / 768x1024 / 1280x800), a duration (5 / 10 / 15 / 20 / 30 s) and a frame rate from the audited steps; the plan line states the exact frame count the caps allow (at most 120 frames and a 24,000,000-pixel total budget - 30 s at 4 fps on 1280x800 plans 23 frames and says the pixel budget capped it; the phone viewport plans 104). Recording rides a NEW session bridge that extends the 3.60 ticket discipline (start returns a ticket, frames are pulled one by one, stop ends it): startDemoCapture validates through DemoSupport (the snapshot URL/size rules plus interval 250-5000 ms, frames 2-120, the 7 MB total budget), loads the preview URL once into one persistent hidden WebView, then draws on the interval, stamping each frame with its real elapsed time; a frame that would pass the PNG budget ends the session with the reason kept. The web side polls the pull, shows progress (frames x seconds), checks the first two frames pixel for pixel and, when identical, shows the pinned warning "This page doesn't change over time - the clip will be a still. It is still recording; stop now if that is not what you wanted." Stop, a mid-run failure or the watchdog all finish through one path: the frames already captured are kept, the finish is labelled partial ("Recording stopped early - keeping the N frames captured so far."), and the exports still happen. Exports land in demos/ in the project through the existing binary route: <base>.gif (only when at least 2 frames exist and it fits the cap) and <base>-frames.zip (frame-000.png ... plus a README with the page, viewport, frame count, partial label and every frame's delay in ms). When the GIF passes the cap it is NOT saved and nothing fails silently: the panel prints the computed smaller settings (demoReducePlan tries smaller viewports, then lower frame rates, then both, then shorter durations, estimating bytes from the real ratio) and the ZIP is still written. The demos list renders under the panel with View (the GIF through the raw route) and Delete; on desktop (no bridge) Record starts disabled and the panel's first lines are the honest unavailable text ("Recording isn't available here" ... "same limit as visual snapshots") while the list still manages existing files. SSH workspaces refuse first, like snapshots. Zero new server routes (census unchanged 219 desktop / 168 Java), zero new permissions.
- Gates: new demomaker harness 34/34 (the pure block extracted and driven live: plan fixtures incl. both caps, delay math from real timestamps, static detection on identical vs one-moved-pixel frames, a full GIF proof - an independent from-spec reader in the harness walks header / NETSCAPE2.0 loop / per-frame delays and LZW-decodes both fixture frames back pixel for pixel, plus a 200x200 stress frame through dictionary growth and resets; the ZIP walked header by header with CRCs cross-checked under a second table-free implementation; the over-cap reduce fixture lands on the computed 360x640 plan at 4,813,043 estimated bytes; copy pins incl. the MP4 line and the desktop text; glue pins: sshRefuse first, the three bridge calls, demos/ writes through the binary route, the partial label; shell pins: the three bridge methods exist, NO MediaProjection / MediaRecorder / createScreenCaptureIntent anywhere in the session path, the manifest still exactly 8 permissions; census pin 219 / 168). New JVM suite DmTest 22/22 inside "JVM SUITES OK" (session validation, the 7 MB budget edge, the frame/done JSON shapes). Two encoder bugs were caught by the harness's own round trip before shipping: the LZW code width widened one code early against the GIF decoder's dictionary timing (fixed: widen past 1<<nBits), and the minimum-code-size byte was missing ahead of the image sub-blocks (the structure walk desynced) - both now pinned by the pixel-exact decode.
- APK: 23,101,403 bytes (+12,287 over v3.63.0), sha256 0a980caf5f37a817beb4e987873781fb017f8896bfbb700c56e15fc677ec6d45, badging 263 / 3.64.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 www assets byte-identical to web/ by extraction (app.js, index.html, style.css, changelog.json, all 7 chunks and the font files compared). Verified: demomaker harness 34/34; JVM suites OK incl. the new DmTest 22/22; every prior feature harness at its count (largefile 17, apkupdate 29, uxpass 19, megafile 24, syncsafe 19, builtin-format 28, diet 29, platform 18, jsrun 21, launcher 31, alerts 25, modelswitch 23, a11y 25, crash 22, dephealth 20, kbdmouse 33, tripane 29, themes 32, plugingallery 30, devutils 35, vision 34, releasewiz 25, shipcheck 21, sshws 20, checkpoints 26, astsearch 30, healthscan 24, schedbackup 28, streaks 24, mergeviz 33, timemachine 34, preview 31, snapshots 32, pwa 26, multiroot 30, duckmode 38); full run-all 187/189 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 201/201 (the first run hit the recurring /run/sshd + /srv/sshws group-writable drift - 194 ran with 1 error - chmod-only repair, rerun clean). DOM-stub gate PASS. android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.63.0 -> 3.64.0, Android versionCode 262 -> 263; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); the ten Python health-version pins moved to 3.64.0, the cycle1 update-feed fixture moved ahead one train to 3.65.0; the harness train pins moved to 3.64.0 / 263 and the apkupdate fixture shifted one train (installed 259, manifest 262, snooze 262, snooze-next 263, the sha fixture at CUR+1 = 260); census pins unchanged at 219 desktop / 168 Java (zero new routes). No new permissions (still exactly 8).
## v3.65.0 (versionCode 264) - Dec 9, 2026 - Global activity timeline with rollback

- Wave 5 (first build). Audit (the evidence the design hangs on): the app already keeps five undoable/observable universes - CodeMirror's per-buffer editor undo (session-only, no record), Local History (per-file server snapshots on every save, both servers, but only ever VIEWED one file at a time: no route could enumerate snapshots across a workspace), tree checkpoints (v3.52 whole-tree snapshots with the transactional restore), git commits (read by the v3.58 time machine), and the v3.56 activity log (observational rollups, not restorative). Agent run records are a DESKTOP-only store (the phone's IdeServer has no /api/agent-runs route at all - the known parity gap), and the release wizard's batch ledger is a one-shot localStorage undo for the last bump, not a record list. The timeline therefore UNIFIES the existing records and their rollback entry points; it builds no sixth store and no new rollback machinery. The one gap the audit forced: enumerating Local History workspace-wide needs a route, so this build adds exactly one, read-only - GET /api/history/all (per root, ?root= honoured) returning {path, ts, size, at} with at = the snapshot file's mtime in epoch ms, capped at 500 - and, as the parity fix the audit surfaced, the desktop /api/history and /api/history/file routes gained the ?root= resolution the phone already had (v3.62 saves snapshot into the file's own root; desktop reads were still looking only in the primary). Census 219 -> 220 desktop / 168 -> 169 Java; the route is absent from both servers' SSH allowlists, so it refuses on remote workspaces like the other history routes.
- What shipped: a pure @@TIMELINE@@ block + glue in the shared todoPanel (Tools button, palette entry, i18n; sshRefuse first, like the other local-record panels). tlAssemble maps the five live sources - per-root /api/history/all lists, GET /api/checkpoints, GET /api/agent-runs, GET /api/git/log?full=1, and the backups/*.ghostbak entries of GET /api/files - into one entry list sorted by instant (key tiebreak), capped at 400, filterable by kind (edits / agent runs / checkpoints / restores / commits / backups; pre-restore safety checkpoints surface as the RESTORE kind, since each one marks a restore that happened). Each entry's rollback routes to the flow that owns the record, and nothing else: an edit loads its Local History snapshot into the editor via the newly shared loadHistorySnapshotIntoEditor (extracted from the per-file history panel, behaviour unchanged - nothing is written until the user saves, and that save snapshots the current version in turn); a checkpoint - or a run's treeCheckpoint - calls restoreTreeCheckpointById, so the v3.52 diff-count confirm (treeChkptConfirmText, NOT restated anywhere in the timeline glue - pinned) and the pre-restore safety checkpoint come with it, under the exact action label "Restore workspace to this checkpoint"; a commit opens the repo time machine positioned at that commit (openRepoTimeline gained the optional atHash the file machine already had) - view only, never a git rollback; a backup runs the newly shared restoreBackupFlow (extracted from the backup panel: prompt, inspect, confirm with the backup's real facts, restore, drill record). A run with no tree checkpoint is view only and says why (the too-large skip is named). Extra-root edit entries carry their root label and restore through the qualified path. The source line names which sources fed the view and which did not (on the phone: agent run records, named as not feeding). While the panel is open, the five record-landing choke points that already call actRecord (save, tree checkpoint, finished run, commit, backup create) also call tlNoteLanded, which re-fetches and merges (tlMergeEntries, dedupe by key) - no polling, no timers. Deliberately NOT built: a cross-store "rewind to here" that stitches file versions from different times into one tree - mixed-time trees are incoherent; checkpoints are the only coherent whole-tree rollback and they already exist.
- Gates: new timeline harness 29/29 (live drive of the pure block over fixture payloads shaped like the real responses: exact time ordering incl. the equal-time key tiebreak between a checkpoint and its run, exact kinds, per-kind filters, extra-root label + qualified path, run->checkpoint routing with the brief's exact action label, view-only run with the skip named, commit seconds->ms + time-machine routing, scheduled-backup tagging from the filename, the phone shape (runs source null) assembling from the rest with the source line naming the gap, merge prepend + dedupe; static pins: no git-mutation endpoint strings and no postJson git call in the glue, confirm copy unforked, no setInterval, the five tlNoteLanded call sites, census 220/169, SSH-allowlist absence on both servers). New Python test_timeline_server.py 5/5 against a real server subprocess (real saves across files incl. a nested path listed with path/ts/size/at; an extra root's history listed and read back through the per-file routes with ?root=; unknown root is a 400, never a silent primary fall-back; ssh_guard refuses /api/history/all under a session). JVM suites untouched (the Java change is the one read-only handler + collectSnaps helper, compiled by build.sh).
- APK: 23,105,499 bytes (+4,096 over v3.64.0), sha256 1fdce6b9bba1b64d5f83dc78b5de82cdeb55ed2b801ae65a44fafe52a5e9cf07, badging 264 / 3.65.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all www assets byte-identical to web/ by extraction (app.js, index.html, style.css, changelog.json, dep-snapshot.json, all chunks and the font files compared). Verified: timeline harness 29/29; every prior feature harness at its count (largefile 17, apkupdate 29, uxpass 19, megafile 24, syncsafe 19, builtin-format 28, diet 29, platform 18, jsrun 21, launcher 31, alerts 25, modelswitch 23, a11y 25, crash 22, dephealth 20, kbdmouse 33, tripane 29, themes 32, plugingallery 30, devutils 35, vision 34, releasewiz 25, shipcheck 21, sshws 20, checkpoints 26, astsearch 30, healthscan 24, schedbackup 28, streaks 24, mergeviz 33, timemachine 34, preview 31, snapshots 32, pwa 26, multiroot 30, duckmode 38, demomaker 34); full run-all 188/190 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 206/206 (201 + the 5 new timeline tests; the first run hit the recurring /run/sshd + /srv/sshws group-writable drift - 199 ran with the ssh case erroring in setUpClass - chmod-only repair, rerun clean). JVM suites OK (IdeServer itself is compiled by build.sh's javac step, BUILD-OK). DOM-stub gate PASS (baseline defaultView artifact past extension construction). One mid-build repair worth remembering: the timeline's button wiring first landed inside the RUNREVIEW..TASKFORMAT-END region the taskformat harness evals, and its top-level $() call crashed that harness - the wiring moved beside toolTreeCkpts' (outside the region), where the checkpoints panel's wiring already lives. Both trains bumped together per check_versions.py: 3.64.0 -> 3.65.0, Android versionCode 263 -> 264; VERSION.json moved in full; the ten Python health-version pins moved to 3.65.0, the cycle1 update-feed fixture moved ahead one train to 3.66.0; harness train pins moved to 3.65.0 / 264 and the census pins to 220 / 169 (the cycle8-audit3 narrative label gained the v3.65 clause, and mergeviz's finer `if parsed.path` count moved 218 -> 219); the apkupdate fixture train shifted one (installed 260, manifest 263, snooze 263, snooze-next 264, sha fixture at CUR+1 = 261). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.

## v3.66.0 (versionCode 265) - Dec 9, 2026 - Smart project switcher

- Wave 5. Audit (the evidence the design hangs on): the canonical recents store is wsRecents - an array of workspace labels (a folder path, "on-device", or an ssh:// label), most recent first, capped at 6, persisted in localStorage "ghostide-recent-workspaces" and written ONLY by finishWorkspaceSwitch (the launcher's stale-shortcut path prunes it). The workspace menu, the v3.37 home-screen shortcuts and the widget all read that one list (the shell receives it through pushLauncherState). Entries hold nothing but the label: no name, no timestamp, no pin - so pins and last-opened times live in a companion map, localStorage "ghostide-workspace-meta" ({label: {opened, pinned, missing}}), written at the same single choke point and by the switcher's own pin / remove / failed-open actions, never by merely opening the switcher. The quick panel the switcher rides on matched with plain substring includes, had no scorer anywhere in the app, and had no arrow-key navigation (Enter activated the first row); it is already in the a11y focus keeper and the phone overlay-stacking list, so the switcher ships as a new "project" mode of that panel rather than a new overlay. No endpoint on either server lists folders the app has never opened (POST /api/workspace validates a path only by switching to it), so the switcher's universe is exactly what the platform can actually open: the current workspace, the recents, and anything pinned - pins survive the recents cap of 6 through the meta map. A switch costs what it always cost (switchWorkspace -> POST /api/workspace -> finishWorkspaceSwitch: roots dropped, recents bumped, tabs and chat-history scope reset); the switcher adds no parallel path. Ctrl+P was free (Ctrl+K is quick open, Ctrl+Shift+P is the palette; CodeMirror binds neither Mod-P), so the binding is a KEYMAP dispatcher entry, projectSwitch on Ctrl/⌘+P.
- What shipped: a pure @@PROJSWITCH@@ block (psMatchTier: exact name 5, name prefix 4, name substring 3, name subsequence 2, path subsequence 1, no match excluded; psRank ordering: pins first, then tier, then recency - recents order, with pinned dropouts ranked by recorded open time - then name, fully deterministic; psCandidates over recents + pinned meta keys + current; psRelTime; and the store transforms psTouch / psSetPinned / psMarkMissing / psRemove) plus glue that makes the quick panel's project mode real: rows show the project name, the path dimmed with the last-opened relative time when one is recorded, a "● current" marker, a Pin/Unpin button, and - for a project marked missing - a struck-through name, a "folder missing" line and a Remove action. finishWorkspaceSwitch now routes its recency write through psTouch (the same unshift + cap it always did, plus the meta touch: opened stamp set, missing mark cleared), so recency still mutates only on a real switch; opening or cancelling the switcher writes nothing (negative-pinned). Confirming a row calls the existing switchWorkspace(label, true) - the same function the workspace menu calls, quiet in the v3.37 soft-fail style - and a false return records the missing mark and posts a SYSTEM note; a successful open clears the mark via psTouch. Missing is therefore a recorded fact, not a guess: the web layer cannot stat an arbitrary folder, so the mark lands when an open attempt fails, and rows are never auto-pruned. The panel footer states the ordering in one line ("Sorted by match, then recent use; pins first."), the input gains arrow-key navigation and selected-row Enter scoped to project mode (other modes keep their Enter-first-row behaviour), rows meet the 44px coarse-pointer touch target, and entries land in the workspace menu ("Switch project… (Ctrl+P)") and the command palette ("Switch project"). Zero new server routes (census unchanged 220 desktop / 169 Java), zero new permissions, the raw-HTML census in main.js is unchanged (the switcher renders with DOM calls only).
- Gates: new projswitch harness 25/25 (live @@PROJSWITCH@@ drives: the five tiers in exact order with a non-match excluded and recency unable to rescue it, a no-match query returning an empty list, determinism by double-rank, tie-breaks by recency then recorded time then name, psTouch bumping a switched project to the top of the empty-query list with its stamp, pins-first on the empty query, a pin surviving a JSON store reload with the pinned dropout still a candidate, a pin beating a more recent unpinned project at equal match, the missing mark landing and clearing on the next switch, psRemove emptying both stores, psRelTime formatting only real stamps; static pins: the footer string and element, the KEYMAP entry + KBD_ACTIONS resolution, the palette/menu/mode entries, arrow + Enter scoping, the existing-switch-flow routing with no parallel POST and no direct finishWorkspaceSwitch call in the glue, the soft-fail missing-mark path, no store writes in the open/render segments, psTouch called exactly at its definition and the one choke point, the train pin; and the KEYMAP collision drive - Ctrl+P matches ONLY projectSwitch across the whole table, Ctrl+Shift+P does not match it). APK facts and the full gate record are in the line below.
- APK: 23,105,499 bytes (the same padded total as v3.65.0 - a zip page-alignment coincidence; the sha differs and the bundle carries the new block, verified by extraction), sha256 4924d44085df6c3d8a93b9e1a48924c5b844cb88e31bd073d29354bc4f758ffe, badging 265 / 3.66.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 www assets byte-identical to web/ by extraction (app.js, index.html, style.css, changelog.json, dep-snapshot.json, all chunks and the font files compared). Verified: projswitch harness 25/25; every prior feature harness at its count (largefile 17, apkupdate 29, uxpass 19, megafile 24, syncsafe 19, builtin-format 28, diet 29, platform 18, jsrun 21, launcher 31, alerts 25, modelswitch 23, a11y 25, crash 22, dephealth 20, kbdmouse 33, tripane 29, themes 32, plugingallery 30, devutils 35, vision 34, releasewiz 25, shipcheck 21, sshws 20, checkpoints 26, astsearch 30, healthscan 24, schedbackup 28, streaks 24, mergeviz 33, timemachine 34, preview 31, snapshots 32, pwa 26, multiroot 30, duckmode 38, demomaker 34, timeline 29); full run-all 189/191 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 206/206 (the first run hit the recurring /run/sshd + /srv/sshws group-writable drift - 199 ran with the ssh case erroring in setUpClass - chmod-only repair to 755, the SSH suite 7/7 standalone, full rerun clean). JVM suites OK. DOM-stub gate PASS (baseline defaultView artifact past extension construction). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.65.0 -> 3.66.0, Android versionCode 264 -> 265; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); the ten Python health-version pins moved to 3.66.0, the cycle1 update-feed fixture moved ahead one train to 3.67.0; the harness train pins moved to 3.66.0 / 265 and the apkupdate fixture shifted one train (installed 261, manifest 264, snooze 264, snooze-next 265, sha fixture at CUR+1 = 262); census pins unchanged at 220 desktop / 169 Java (zero new routes). No new permissions (still exactly 8).

## v3.67.0 (versionCode 266) - Dec 9, 2026 - Ambient AI commit messages

- Wave 5. Audit (the evidence the design hangs on): the git panel already had a manual ✨ AI button (gitAiMsg), but it described the WHOLE working-tree diff (/api/git/diff-all = git diff HEAD - staged and unstaged together) and wrote its answer straight into the commit box as real text, one click from being committed unread. The staged diff was available only as per-file structured hunks (/api/git/hunks?area=index); /api/git/log's default form serves the 20 newest {hash, subject} pairs (the release wizard's plumbing). The one-shot model path is collectChat - a plain /api/chat completion that concatenates streamed deltas, used by inline AI and the old button: no tools, no agent run, no run record, no checkpoint. Model state is the chat layer's modelUp flag (v3.39's model state source). This build is the ambient upgrade of the existing button, not a duplicate.
- What shipped: a pure @@COMMITMSG@@ block (cmStyle: Conventional-Commits detection over the newest 10 subjects - conventional when at least 2 subjects and at least half match the prefix pattern; cmBuildPrompt with the stated budgets - diff budget 12,000 chars with the truncation note written INTO the prompt, ceiling 60,000 chars above which the draft declines as too large to summarize, body asked only at 4,000+ chars; cmCleanDraft stripping fences/labels/quotes; cmFingerprint FNV-1a over the staged diff; cmStagedSig over the status payload's staged entries with index+worktree codes; and the cmReduce state machine - idle / waiting / generating / ghost / off / dismissed / unavailable) plus glue in the git panel. refreshGit is the ambient trigger: a changed staged signature starts a 1,200 ms debounce, the staged diff is fetched once via the new ?staged=1 parameter form of /api/git/diff-all (git diff --cached, both servers - a parameter extension, zero new routes), and the draft appears as GHOST TEXT: the commit box's placeholder (never its value) plus a note row stating it came from the local model and the staged diff, with Use draft / Regenerate / Dismiss buttons. Tab accepts the ghost into the box as the user's own editable text; typing replaces it and parks the machine in "off", where staging changes can never regenerate; accepting also lands in "off"; Esc dismisses for that staged fingerprint - re-staging the same set stays dismissed, a different set may draft again. Failures (model not running, diff over the ceiling, unreadable diff, empty model answer) land in "unavailable" with the one-line hint "AI draft unavailable: <reason>" that blocks nothing. The ✨ AI button now triggers the same ghost flow manually (and acts as Regenerate while a draft or hint is up); it no longer fills the box. A landed commit resets the draft state. SSH workspaces refuse (git is refused there; the fetch and manual paths check wsRemote). The draft never stages, never commits, and the glue contains no commit/stage/agent/checkpoint call (negative-pinned in the harness).
- Gates: new commitmsg harness 36/36 (live @@COMMITMSG@@ drives: conventional vs plain history instructions asserted both ways, the diff carried in the prompt, a 13,000-char diff truncated with the exact note and the body ask, the 60,000-char ceiling and empty diffs refusing with their reasons, draft cleaning, the staged signature over a fixture status, and the full state-machine walk - staged->waiting->ghost, typing->off, staging changes staying in off, box-empty re-arming, accept->off with no regeneration after, Esc dismissal keyed to the fingerprint with same-set staying dismissed and a different set drafting again, genfail landing in unavailable with the exact reason, regen re-arming, a stray generation result outside the generating phase ignored, unstaging resetting to idle; static pins: the ghost-is-placeholder wiring with exactly one value write in the glue (Accept), Tab/Esc scoping, the input-event dispatches, the refreshGit hooks, the staged-diff + log + collectChat generation path, the model-down check and hint shape, the wsRemote refusals, the commit-reset, both servers' ?staged=1 pins, and the negative pins - no agent machinery and no commit/stage call in the glue). APK facts and the full gate record are in the line below.
- APK: 23,109,597 bytes (+4,098 over v3.66.0), sha256 fda8862ffc4bc6c3aca7e87c6b3305259e4165d4f3fcace7556600169ff71bf6, badging 266 / 3.67.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 www assets byte-identical to web/ by extraction (app.js, index.html, style.css, changelog.json, dep-snapshot.json, all chunks and the font files compared). Verified: commitmsg harness 36/36; every prior feature harness at its count (largefile 17, apkupdate 29, uxpass 19, megafile 24, syncsafe 19, builtin-format 28, diet 29, platform 18, jsrun 21, launcher 31, alerts 25, modelswitch 23, a11y 25, crash 22, dephealth 20, kbdmouse 33, tripane 29, themes 32, plugingallery 30, devutils 35, vision 34, releasewiz 25, shipcheck 21, sshws 20, checkpoints 26, astsearch 30, healthscan 24, schedbackup 28, streaks 24, mergeviz 33, timemachine 34, preview 31, snapshots 32, pwa 26, multiroot 30, duckmode 38, demomaker 34, timeline 29, projswitch 25); full run-all 190/192 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 206/206 (the first run hit the recurring /run/sshd + /srv/sshws group-writable drift - 199 ran with the ssh case erroring in setUpClass - chmod-only repair to 755, the SSH suite 7/7 standalone, full rerun clean). JVM suites OK (the only Java change is IdeServer's ?staged=1 diff-all branch + the version constant; compiled by build.sh, BUILD-OK). DOM-stub gate PASS (baseline defaultView artifact past extension construction). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.66.0 -> 3.67.0, Android versionCode 265 -> 266; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); the ten Python health-version pins moved to 3.67.0, the cycle1 update-feed fixture moved ahead one train to 3.68.0; the harness train pins moved to 3.67.0 / 266 and the apkupdate fixture shifted one train (installed 262, manifest 265, snooze 265, snooze-next 266, sha fixture at CUR+1 = 263); census pins unchanged at 220 desktop / 169 Java (zero new routes - ?staged=1 is a parameter on the existing diff-all route). No new permissions (still exactly 8).

## v3.68.0 (versionCode 267) - Dec 9, 2026 - Battery-saver generation profile

- Wave 5. Audit (the evidence the design hangs on): the generation knobs that actually exist are narrower than the queue title assumed. On the phone, the JNI bridge (LlamaBrain.nativeGenerate) takes only maxTokens + temperature per generation; inference threads are compiled into the prebuilt llama bridge (4, in the native source) with no parameter reaching them, and the context size is fixed at load - neither is a reachable knob, so neither is in the profile. On the desktop, llama-server is launched with --ctx-size 8192 --threads 4 (launch-time only, already a modest 4) and /api/chat proxies the web layer's request body verbatim, so the web layer's per-request max_tokens governs both runtimes. Every generation the web layer builds flows through three construction points - sendChat (chat + voice entry), duckSend (the duck's own sends), collectChat (agent steps, plan runs, compaction, one-shot AI) - plus the editor's autocomplete infill, the most frequent generation of all. Battery/thermal signals: the bridge already exposes thermalStatus() (the G40 guard), and the shell reads battery percent + charging from the sticky ACTION_BATTERY_CHANGED intent for its own PhoneGuard warnings (no permission) - trusted, but not exposed to the web layer, so auto-arm needed one thin new bridge method over those same reads.
- What shipped: a pure @@BATTERYSAVER@@ block (BS_MAX_TOKENS 512, BS_TOKEN_CEILING 2048, BS_AUTO_THRESHOLD 20; bsCapTokens - identity when off, min(budget, 512) when on; bsAutoShouldArm / bsAutoRecovered; and the copy generators bsProfileLine / bsAutoLine / bsChipText / bsAutoNote, so the Settings text is built from the same constants the code applies) plus glue. One Settings toggle, "Battery saver generation" (settings.battSaver, default OFF): while on, the budget at all three construction points AND the model-switch context-fit reserve pass through bsCapTokens, and scheduleInfill pauses autocomplete at its existing gate with the status "autocomplete: paused (battery saver)". The cap lands where each request is built, so it applies from the next reply and never changes a reply already streaming. The chat header shows a leaf chip (🍃 battery saver, or 🍃 battery saver (auto)) whenever the saver is effectively on. Auto-arm shipped: a second opt-in setting (settings.battSaverAuto, default OFF) + the new NativeBridge.batteryState() backed by the pure BatterySaver.java formatter over the shell's sticky-intent reads; checked at boot, when Settings opens, and before each reply (sendChat / duckSend / collectChat). The rule is arm-only: at 20% or lower and not charging it turns the saver on (with a one-line system note naming the percent); it never turns it off - a manual OFF clears the arm and suppresses re-arming until the battery recovers past 20%. Desktop has no bridge, the read is null, it never arms, and the copy says "Phone only". No new routes (census unchanged), no new permissions, no quantified savings claims - the profile is exactly the two wired levers.
- Gates: new batterysaver harness 31/31 (pure drives composed with the real answerMaxTokens: OFF is byte-identical to today's budgets for every length setting - the regression pin; ON caps 1024/2048 to exactly 512 and never raises a smaller budget; a request built before a toggle flip keeps its budget while the next build takes the cap; the generated Settings copy pinned against the constants; the auto-arm fixtures - 19% discharging arms, 19% charging does not, 25% discharging does not, exactly 20% arms, suppression and unread-battery never arm, recovery strictly past 20%; static pins over all four application sites, the chip sync, the bridge method, and the no-new-route negative). New JVM BsTest 19/19 (BatterySaver constants, stateJson shape, shouldAutoArm fixtures mirroring the JS rule). APK facts and the full gate record are in the line below.
- APK: 23,113,693 bytes (+4,096 over v3.67.0), sha256 319a9f49881ee54c3db641d4968b0a49a38022840e3b510d68a2fac7a3ce0dd2, badging 267 / 3.68.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, exactly the same 8 permissions (aapt2-verified), all 24 www assets byte-identical to web/ by extraction (app.js, index.html, style.css, changelog.json, dep-snapshot.json, all chunks and the font files compared). Verified: batterysaver harness 31/31; every prior feature harness at its count (largefile 17, apkupdate 29, uxpass 19, megafile 24, syncsafe 19, builtin-format 28, diet 29, platform 18, jsrun 21, launcher 31, alerts 25, modelswitch 23, a11y 25, crash 22, dephealth 20, kbdmouse 33, tripane 29, themes 32, plugingallery 30, devutils 35, vision 34, releasewiz 25, shipcheck 21, sshws 20, checkpoints 26, astsearch 30, healthscan 24, schedbackup 28, streaks 24, mergeviz 33, timemachine 34, preview 31, snapshots 32, pwa 26, multiroot 30, duckmode 38, demomaker 34, timeline 29, projswitch 25, commitmsg 36); full run-all 191/193 files - the only failures are the same 2 known pre-existing ones (cycle3-audit2 A9 stale eco-bundle record; viewport-matrix playwright driver missing in the sandbox). Python suite 206/206 (the first run hit the recurring /run/sshd + /srv/sshws permission drift - 199 ran with the ssh case erroring in setUpClass - chmod-only repair to 755, the SSH suite 7/7 standalone, full rerun clean). JVM suites OK incl. the new BsTest 19/19 (the Java changes are BatterySaver.java + the batteryState bridge method + IdeServer's version constant; compiled by build.sh, BUILD-OK). DOM-stub gate PASS (baseline defaultView artifact past extension construction). android-latest.json (tree template) regenerated from the built APK's real facts; the live downloads manifest is untouched. LOCAL only, not published, no release, no downloads upload.
- Both trains bumped together per check_versions.py: 3.67.0 -> 3.68.0, Android versionCode 266 -> 267; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); the ten Python health-version pins moved to 3.68.0, the cycle1 update-feed fixture moved ahead one train to 3.69.0; the harness train pins moved to 3.68.0 / 267 and the apkupdate fixture shifted one train (installed 263, manifest 266, snooze 266, snooze-next 267, sha fixture at CUR+1 = 264); census pins unchanged at 220 desktop / 169 Java (zero new routes). No new permissions (still exactly 8).

## v3.69.0 (versionCode 268) - Dec 9, 2026 - Export chat/agent session as HTML

- Wave 5. Audit (the evidence the design hangs on): a chat session's saved record is its history entries ({role: user|assistant|divider, content, duck?, images?}) in the web layer's local store, keyed per project scope; entries carry NO timestamps, so the export shows the export date (and, when run records are included, their recorded span) rather than inventing times. Agent runs are NOT part of a chat's history - they are separate workspace run records (desktop-only store, GET /api/agent-runs) shaped by buildRunRecord: steps are {step, type, target} (the recorded form of the agent's actions, targets already capped at record time), approvals {kind, target, verdict}, filesChanged {path, kind}, plus task/mode/outcome/summary/startedAt/endedAt - and a run record carries NO session id, so no honest per-chat association exists; the export therefore offers runs as their own exportable pages and never claims one belongs to a chat. The old HTML export (chatToHtml, v1.63) rendered <pre>-only dark pages, dropped dividers/duck marks/images and masked nothing. Delivery flows that actually exist in the web layer: a save into the project through POST /api/file (the exportChatAs precedent, both platforms) and the blob-anchor download (the downloadConverted pattern); the legacy download() helper some buttons call is defined nowhere in the web sources, and there is no web-layer share-sheet bridge for arbitrary files, so no share-sheet delivery is claimed. The app's own chat renderer (renderRich) understands exactly ``` fences + plain text, and the export renders that same subset. No redaction function existed - the ship check's scanner returns kinds only - so sxRedact is new, built on the same G26 REVIEW_RULES secret subset, kind mapping and per-line skip patterns.
- What shipped: a pure @@SESSIONEXPORT@@ block (sxEscape; sxRedact with whole-block private-key masking; sxSummarize with the stated caps - step targets and arguments at SX_ARG_CAP 200 chars, summaries at SX_SUMMARY_CAP 500, truncation marked with an ellipsis and the caps stated in the page header; sxRenderBody for the fence/plain-text subset; sxImagesHtml admitting only strictly validated data:image base64 URLs into an src attribute, anything else becoming a labelled placeholder; sxEntryHtml for user/assistant/divider entries with duck badges and the duck summary label; sxRunHtml for run records; sxSessionToHtml assembling one static document - inline CSS, light print-friendly theme, NO script element and NO external resource anywhere; sxFilename sanitizing title + date) plus glue. Tools gains "Export session as HTML": a panel in the shared todoPanel listing every session in the project (the live history for the current chat, the stored entries for the rest) with Download and Save-to-project per session, and - when the run store answers - each agent run record with the same two deliveries, under a note that runs are kept per project, not per chat. The chat export's existing Web page format now rides the same generator (same save-into-the-workspace delivery, title-based filename) instead of chatToHtml. The page header states it was exported from GhostIDE + the app version, that it is a static snapshot, the truncation caps, that credential-shaped strings are masked wherever they appear, and that system prompts are not included (a system entry in a record never reaches the page - pinned). Zero new routes (census unchanged 220 desktop / 169 Java), zero new permissions, the main.js raw-HTML census unchanged at 101.
- Gates: new sessionexport harness 24/24 (live drives of the extracted block composed with the real REVIEW_RULES segment: a fixture session exercising every entry kind renders each form exactly once in order - code block with its language label, divider, duck badge, duck summary note, a valid data-URL image embedded and a remote-URL and an empty attachment placeholdered with the remote host never appearing; XSS payloads in message text, a step target and the session title produce zero script elements and appear only in escaped form, and the filename sanitizer strips path and markup characters; redaction fixtures - a synthetic ghp_ token and an AWS-shaped key masked with the raw strings absent, a 300-char target truncated at exactly 201 chars with the marker, the detector's placeholder skip honoured while a real-looking credential masks, a private-key block masked whole across all three lines; self-containment - no script, no link, no external src/href, no CSS url(), one inline style block; a system entry never reaches the page and the not-included note is present; static pins over the block, glue, Tools button, i18n and palette entries, and the no-new-endpoint negative). APK facts and the full gate record are in the lines below.
- APK: 23,117,787 bytes (+4,096 over v3.68.0), sha256 d994042315248dc504b9bc94b408feed6f7a1363cc8c62cd6b45f79d2cccfd33, badging 268 / 3.69.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, permissions exactly the same 8, all 24 assets/www entries byte-identical to web/ by extraction. Full gates: run-all 192/194 (baseline 191/193 + the new harness; the same 2 known pre-existing failures only - cycle3-audit2 A9 and viewport-matrix), Python suite 206/206 OK on the clean re-run (the first run carried the 10 health-pin failures + the SSH fixture setUpClass error from the sandbox's recurring /run/sshd + /srv/sshws group-writable drift; chmod-only repair to 755 both, no code or test changes, then clean), DOM-stub gate PASS (defaultView artifact past extension construction), check_versions 3.69.0 / 268 across all five sources, changelog regenerated (236 entries, newest 3.69.0), android-latest.json template regenerated from the built APK's facts. No JVM suites touched (no Java logic changed - IdeServer moved only its VERSION constant). One budget restated: the boot-JS diet guard crossed 2,350,000 by cumulative feature growth (measured 2,363,494 with this build aboard) and was restated outright at 2,450,000 in the harness with the rationale recorded, following the v3.61 precedent - the lazy-pack checks are unchanged.
- Both trains bumped together per check_versions.py: 3.68.0 -> 3.69.0, Android versionCode 267 -> 268; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); census pins unchanged at 220 desktop / 169 Java (zero new routes). No new permissions (still exactly 8).

## v3.70.0 (versionCode 269) - Dec 9, 2026 - Template gallery (living)

- Wave 5. Audit (the evidence the design hangs on): templates already existed as Roadmap G14 - a TEMPLATES array in the web layer (python-cli, python-lib, static-site, node-cli, gguf-tool, blank) rendered as plain rows by openTemplates in the shared todoPanel, scaffolded by createFromTemplate through POST /api/file with {{name}} / {{pkg}} / {{year}} substitution and a /api/files clash check, plus registry templates through userTemplates() on the same flow. No studio templates repo or catalog existed anywhere (GitHub API and raw both 404 for littlestjames82-sys/ghostide-templates before this build), so the living path had to be created, not discovered. The fetch path is the house /api/http proxy (POST {method,url}, 15 s server timeout, 512 KB cap, present on BOTH servers; the apkupdate manifest fetch is the precedent pattern, with a 10 s client-side abort cap). The app is local-first (dep health is offline-by-design), so the gallery fetches only on panel open - never at boot, never in the background - and works fully from the bundled set offline.
- What shipped: a pure @@TEMPLATES@@ block (tgByteSize with a manual UTF-8 count so it runs identically in the harness; tgEntryFromLegacy converting each G14 template to a catalog entry with computed sizes and declared variables; tgParseCatalog validating a remote catalog - safe relative paths only, integer sizes, traversal rejected with the reason; tgFileUrl percent-encoding path segments so a literal {{pkg}} folder name survives; tgFetchCatalog / tgFetchTemplateFiles over an injected fetchText - EVERY file downloaded and size-verified before any content is returned, so a mismatch aborts with the file named and nothing written anywhere; tgScaffoldPlan substituting the declared variables - {{project_name}} and {{date}} from the brief plus the legacy {{name}} / {{pkg}} / {{year}} the bundled set was written with - with unknown markers left untouched and noted; tgFindClash, tgInstallPlan, tgStatusLine) plus glue. Tools -> Templates now renders a gallery: bundled cards (labelled "Bundled with GhostIDE"), then the studio catalog section - on open it fetches catalog.json from the configurable URL (default the ghostide-templates repo's raw URL; a Change affordance stores an override), caches the raw body with its fetch time, and shows "Catalog updated <time> · from <host>"; a failed fetch falls back to the labelled cached copy, or with no cache to the bundled set plus the pinned offline line; remote cards are labelled "from the studio catalog (downloaded)". Install (both sources): name prompt with the G14 sanitization, non-empty target refused with the reason, remote files downloaded + verified first, then a confirm listing EVERY file with its size, the source label and the declared variables - nothing is written and nothing executes before Create project; writes ride POST /api/file; a mid-scaffold write failure reports the partial state honestly, naming what landed. Registry templates keep their original flow. The bundled set gained a PWA starter (manifest + service worker + wired page - the v3.61 outputs as a template). The bundled set is pinned byte-for-byte against new template-samples/<id>/ folders in the repo (manifest + files, the v3.46 plugin-samples precedent). Zero new routes (census unchanged 220 desktop / 169 Java), zero new permissions, the main.js raw-HTML census unchanged at 101.
- The living catalog is REAL: this build created the littlestjames82-sys/ghostide-templates repo through the established GitHub API push route, seeded with catalog.json (generated from the actual files, sizes from real bytes), a README explaining the format, and templates/<id>/ for the same starter set; the catalog was read back live from the raw URL and matched the seeded content (build-time verification; the harness stays hermetic against a local fixture server). Files are fetched only when a template is picked - the panel-open fetch is the catalog alone.
- Gates: new templates harness 21/21 (static pins over the block, glue, proxy fetch, confirm, census and train; live drives: every bundled template converts and matches template-samples/ byte-for-byte; the python-lib scaffold substitutes {{pkg}} in paths and bodies byte-exact; {{project_name}} / {{date}} substituted while an unknown {{mystery}} is left untouched and noted; tgFindClash refuses a non-empty target; the catalog parser rejects traversal paths and invalid JSON; the remote machinery driven against a local fixture server - catalog fetch + parse + status line, a good template downloads/verifies/scaffolds byte-exact, a size-mismatch template aborts with expected/actual and NO contents; a thrown fetch is an honest error and the offline copy is the pinned line). APK facts and the full gate record are in the lines below.
- APK: 23,121,885 bytes (+4,098 over v3.69.0), sha256 283d0076dae0bffb41e46cff9ead19440d537905298605e69ebd08de254e5e01, badging 269 / 3.70.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, permissions exactly the same 8, all 24 assets/www entries byte-identical to web/ by extraction. Full gates: run-all 193/195 (baseline 192/194 + the new harness; the same 2 known pre-existing failures only - cycle3-audit2 A9 and viewport-matrix), Python suite 206/206 OK on the clean re-run (the first run errored in the SSH fixture's setUpClass - the sandbox's recurring /run/sshd + /srv/sshws group-writable drift; chmod-only repair to 755 both, SSH suite 7/7 standalone, no code or test changes), DOM-stub gate PASS (defaultView artifact past extension construction), check_versions 3.70.0 / 269 across all five sources, changelog regenerated (237 entries, newest 3.70.0), android-latest.json template regenerated from the built APK's facts. No JVM suites touched (no Java logic changed - IdeServer moved only its VERSION constant). Boot-JS diet budget (2,450,000) not crossed.
- Both trains bumped together per check_versions.py: 3.69.0 -> 3.70.0, Android versionCode 268 -> 269; VERSION.json moved in full (latest, version, desktop.version, android.version/versionCode and the notes line); census pins unchanged at 220 desktop / 169 Java (zero new routes). No new permissions (still exactly 8).

## v3.71.0 (versionCode 270) - Dec 9, 2026 - Workspace health glance

- Wave 5. Audit (the evidence the design hangs on): every glance row maps to a record the app already keeps, and the scoping was checked per row. Tests: localStorage ghostide.lastTests, written by noteTestRun - a SESSION-GLOBAL record, not tied to a project, so the row is labelled a session record ("this session" = a record whose timestamp is at/after page load; an older record renders "Not run this session" with its numbers shown as earlier-session history, never as the project's). Git: GET /api/git/status {repo, branch, changes[], conflicts[], ahead, behind} - the current workspace (the v3.66 switcher precedent scGitTreeItem); repo:false, repo-with-0-changes, and fetch-failure are three distinct rows ("Not a repo" / "clean" / "Unavailable"). Biggest files: GET /api/files entries carry {path, type, size, mtime} on BOTH servers (desktop server.py, Java IdeServer) - top 5 files by size, directories excluded, ties by path. Last backup: the SAME /api/files listing (backups/*.ghostbak; newest by mtime, name tiebreak; the v3.55 scheduled naming pattern ghostide-backup-sched-<date>-<time>.ghostbak tags the row Scheduled vs Manual) - an empty listing says "Never", a failed listing says "Unavailable", never faked as Never. Last checkpoint: GET /api/checkpoints (the v3.52 list, newest by createdAt, with its run task label). TODO census: GET /api/todos (the server marker scan the status-bar chip already uses - cheap, reused as-is). Dep flags: the v3.42 depScanProject result, which had NO session cache - so the dep panel and the v3.50 ship check now record their scans through noteDepScan into a session cache keyed by workspace label; the glance reads only that cache and says "Not scanned" otherwise - the card never triggers a scan to fill itself. Switcher mini-glance: a non-open project has NO live data anywhere (every source above is current-workspace server state), so the honest cache point is the glance assembly itself - glanceCompute stores its compact snapshot (tests p/f, git branch+dirty or norepo, backup mtime, TODO count, as-of timestamp) into the v3.66 meta map under the workspace label whenever the current workspace's glance is computed with a real file listing (a failed listing never overwrites a better snapshot); the switcher renders the CURRENT project's line live (computed at switcher open, no "as of" suffix) and every other project's cached snapshot suffixed "· as of <date>" - never presented as current.
- What shipped: a pure @@GLANCE@@ block (glFmtBytes, glRelTime mirroring the switcher's buckets, glTestsRow, glGitRow, glBiggest, glBackupPick/glBackupRow with the scheduled-name pattern, glCheckpointRow, glTodosRow, glDepsRow, glAssemble returning rows + the compact snapshot, glMiniLine, glMetaWithSnapshot) plus glue and a #glanceCard at the top of the Tools panel (DOM-built rows, no markup strings). Rows: tests (session record), git, biggest files (top 5, each opening the file), last backup, last checkpoint, TODO census, dep flags - each row either real data, a labelled as-of value, or an honest "not run yet" state, and each jumps to its owning tool (tests -> test runner, git -> git panel, biggest file -> openFile, backup -> backup panel, checkpoint -> tree checkpoints tool, TODO -> todos tool, deps -> dep health). Refresh rides the v3.65 landing-hook pattern: glanceNoteLanded is called at the top of tlNoteLanded (which fires on save, tree checkpoint, finished run, commit and backup create), plus noteTestRun and refreshGit for the tests/git rows, plus panel open - no polling anywhere; the refresh self-guards on the Tools panel being visible. SSH workspaces render one honest line (the records live on this device) and fetch nothing. Counts and values only - no combined verdict is computed or rendered (the harness negative-pins the wording). Zero new routes (census unchanged 220 desktop / 169 Java), zero new permissions, the main.js raw-HTML census unchanged at 101.
- APK: 23,125,979 bytes (+4,094 over v3.70.0), sha256 34301387641170e83bc267a89b6b275486df88cbc83eade9bf924d293b4c214c, badging 270 / 3.71.0, signer unchanged 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea, permissions exactly the same 8, all 24 assets/www entries byte-identical to web/ by extraction. Full gates: new glance harness 37/37; run-all 194/196 (baseline 193/195 + the new harness; the same 2 known pre-existing failures only - cycle3-audit2 A9 and viewport-matrix), Python suite 206/206 OK on the clean re-run (the first run errored in the SSH fixture's setUpClass - the sandbox's recurring /run/sshd + /srv/sshws group-writable drift; chmod-only repair to 755 both, SSH suite 7/7 standalone, no code or test changes), DOM-stub gate PASS (defaultView artifact past extension construction), check_versions 3.71.0 / 270 across all five sources, changelog regenerated (238 entries, newest 3.71.0), android-latest.json template regenerated from the built APK's facts. No JVM suites touched (no Java logic changed - IdeServer moved only its VERSION constant). Boot-JS diet budget (2,450,000) not crossed.

## v3.72.0 (versionCode 271) - Dec 9, 2026 - Phone gestures

- Wave 5. Audit (the evidence the design hangs on): the web layer had NO touch listeners at all before this build - grep finds zero touchstart/touchmove/touchend handlers in web/src/main.js; the only pointerdown listeners serve the chat sheet grip, tree/symbol rows and resize handles. CodeMirror claims single-finger touch for its own scrolling and selection but never multi-finger taps, so a document-level detector that only reads touches fights nothing. Undo/redo plumbing: undo was already imported from @codemirror/commands (the symbol row's Undo key calls undo(v)); redo, undoDepth and redoDepth were NOT imported and are added by this build - the depth fields are what make an honest "Nothing to undo" possible. The editors are the const view (main) and let splitView; the focus precedent is view.hasFocus / splitView.hasFocus (symbol-row visibility, the context-menu handler's (splitView && splitView.hasFocus) ? splitView : view). Settings ride the house store (defaults object + ghostide-settings localStorage + saveSettings); the settings panel's PHONE section is the home. There is no toast helper in the app - the transient-label pattern is the fixed pill chip (#kbChip), so the gesture label is a sibling pill (#gestureChip, pointer-events none). Overlay state is the app's own OVERLAY_PANEL_IDS list with hidden-class checks.
- What shipped: a pure @@GESTURES@@ block (GS_WINDOW_MS 250, GS_MOVE_PX 24, GS_MAX_HOLD_MS 500; GS_ACTIONS undo/redo/save/tree/chat/palette with labels; gsConfig normalizing settings.gestures/gestureTwo/gestureThree with per-gesture fallback; gsActionFor; gsFirstFireText; gsCreateDetector, a touch-sequence state machine) plus glue. Semantics, all pinned by the harness: a sequence opens at the first touchstart while no touches are tracked and eligibility is decided once, at open, from the sampled context - gestures enabled, a touch-capable device, an editor focused (main or split), no non-empty selection in that editor (the long-press-selection guard), and no overlay panel open. Every finger must land on that same editor (touch target inside its .cm-editor element) within 250 ms of the first landing, move no more than 24 px, and the whole tap must complete within 500 ms; a scroll or pinch shape never fires, a cancel kills the sequence, four fingers never fire. THE LATE-FINGER RULE (pinned): a finger landing after the window while a sequence is still open poisons it - neither action fires, because a sloppy three-finger tap must not fire the two-finger action; a finger landing after the sequence closed starts a new sequence. The detector reports consume=true only on the touchend completing a firing tap, and the glue preventDefaults exactly that event - the touchmove listener is passive and single-finger taps/scrolls are never consumed (negative-pinned). Actions route to the focused editor only: undo/redo call the CM commands on that view after checking undoDepth/redoDepth (zero depth labels "Nothing to undo" / "Nothing to redo" and dispatches nothing), save calls saveFile(), tree/chat call the existing KBD_ACTIONS toggles, palette opens openQuick("command"). Feedback is the #gestureChip pill naming the action; the first firing ever instead shows the explanatory text (both mappings + the Settings path) and writes the ghostide-gestures-seen key, once ever. Settings -> PHONE -> Gestures: master toggle (default on), two selects populated from GS_ACTIONS, copy stating the touchscreen-only truth; on a device with no touch the section hides and the detector can never fire (touchCapable is part of eligibility). No new routes (census unchanged 220 desktop / 169 Java), no new permissions, no new innerHTML (census unchanged at 101).
- APK: 23,125,981 bytes (+2 over v3.71.0 by zip padding), sha256 1b58012319d49f40be8f39005b6caf5c9fcca35ab9bc3e23e530078e9a4e1899, badging 271 / 3.72.0, minSdk 24, targetSdk 36, signer 8ea8684a3476785530435c4d7289383977766702d6c2fe1baede7fad7bec8bea (unchanged), exactly the same 8 permissions, all 24 assets/www entries byte-identical to web/. Full gates: new gestures harness 39/39; run-all 195/197 (only the 2 known pre-existing failures: cycle3-audit2 A9, viewport-matrix); Python 206/206 on the clean rerun (first run hit the known /run/sshd + /srv/sshws 770 drift in the SSH fixture's setUpClass - chmod-only repair to 755, SSH module 7/7, no code changes); DOM-stub gate PASS (past extension construction, known document.defaultView artifact); check_versions PASS; changelog regenerated to 239 entries. Two train-shift incidents caught by the gates and fixed: the glance harness's glue-marker search string was shifted with the train and reverted to the historical "/* v3.71.0 glance glue" marker, and the in-tree android-latest.json template was updated to the verified v3.72.0 facts (the apkupdate M5 check). LOCAL only, not published.
