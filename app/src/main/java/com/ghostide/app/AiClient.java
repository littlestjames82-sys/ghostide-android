package com.ghostide.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Binder;
import android.os.IBinder;
import android.os.Parcel;
import android.os.RemoteException;

import com.ghostbot.app.LlamaBrain;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;

/** Facade over the on-device model; IdeServer/MainActivity
 *  talk only to this class, routes/frontend unchanged.
 *  Default: in-process LlamaBrain (Phase 1 behavior).
 *  aiLocalProcess pref ON (Phase 2, default OFF): lazy bind
 *  to AiService in :ai_local over hand-written Binder.
 *  LlamaBrain referenced only in in-process paths, never
 *  static init, so flag-on main process loads no native
 *  libs. Never call load/generate on the UI thread.
 *  Phase 3 (flag on only): 60s idle unload (pref
 *  aiLocalIdleSeconds, 0=never) pinned during agent runs,
 *  free+unbind so :ai_local exits; next generate lazily
 *  reloads last model with an honest loading line. */
public final class AiClient {
    public interface PieceSink { void onPiece(String piece); }

    /* Plain fields, NOT LlamaBrain statics: reading them
     * must not load native libs in main process. In-process
     * refreshes on first brain creation; remote leaves
     * LIBS_LOADED true, service reports real lib state via
     * load error/STATUS. */
    public static volatile boolean LIBS_LOADED = true;
    public static volatile String LIBS_ERROR = null;

    private final AiLifecycle lifecycle = new AiLifecycle();
    private volatile boolean aiLocalProcess = false;
    private volatile Context appCtx;
    private volatile LlamaBrain brain; // flag-off only
    /* Serializes load/generate (today's brain-synchronized
     * invariant; also protects the single pending slot).
     * requestStop/free/death never take it. */
    private final ReentrantLock opLock = new ReentrantLock();
    private volatile String lastPath;
    private volatile int lastCtx;
    private volatile long idleMs = AiLifecycle.DEFAULT_IDLE_MS;
    private final ScheduledExecutorService idleExec =
        Executors.newSingleThreadScheduledExecutor(
            new ThreadFactory() {
                @Override public Thread newThread(Runnable r) {
                    Thread t = new Thread(r, "ai-idle");
                    t.setDaemon(true);
                    return t;
                }
            });
    private volatile ScheduledFuture<?> idleFuture;

    private volatile IBinder remote;
    private volatile boolean bound;
    private volatile boolean loadedCache;
    private volatile String loadErrorCache = "";
    private volatile boolean crashLoopTripped;
    private final AtomicLong nextId = new AtomicLong(1);
    private volatile long activeRequest;
    private volatile Pending pendingLoad;
    private volatile Pending pendingGenerate;
    private volatile CountDownLatch bindLatch;

    private static final class Pending {
        final long id;
        final CountDownLatch done = new CountDownLatch(1);
        volatile boolean ok;
        volatile String error;
        volatile StringBuilder out;
        volatile PieceSink sink;
        Pending(long id) { this.id = id; }
    }

    public AiLifecycle lifecycle() { return lifecycle; }
    public boolean aiLocalProcess() { return aiLocalProcess; }
    public void setAiLocalProcess(boolean v) {
        aiLocalProcess = v;
    }

    /** Once, before load. Reads aiLocalProcess pref
     *  (default off). Binding is lazy: editing-only
     *  sessions never spawn :ai_local. */
    public void init(Context ctx) {
        if (ctx == null) return;
        appCtx = ctx.getApplicationContext();
        aiLocalProcess = appCtx.getSharedPreferences(
                "ghostide", Context.MODE_PRIVATE)
            .getBoolean("aiLocalProcess", false);
        idleMs = AiLifecycle.idleMsForSeconds(appCtx
            .getSharedPreferences("ghostide",
                Context.MODE_PRIVATE)
            .getInt("aiLocalIdleSeconds", 60));
        /* Flag off = today's boot behavior: create brain
         * now so LIBS_LOADED/LIBS_ERROR are real for
         * MainActivity's check. Flag on: create nothing,
         * main process loads no native libs. */
        if (!aiLocalProcess) brain();
    }

    private LlamaBrain brain() {
        LlamaBrain b = brain;
        if (b == null) synchronized (this) {
            if (brain == null) {
                brain = new LlamaBrain();
                LIBS_LOADED = LlamaBrain.LIBS_LOADED;
                LIBS_ERROR = LlamaBrain.LIBS_ERROR;
            }
            b = brain;
        }
        return b;
    }

    public boolean load(String path, int nCtx) {
        opLock.lock();
        try { return loadLocked(path, nCtx); }
        finally { opLock.unlock(); }
    }

    /** Agent-run pin: no idle unload between run steps. */
    public void pin() { lifecycle.pin(); }
    public void unpin() {
        lifecycle.unpin();
        scheduleIdle();
    }
    public long idleMs() { return idleMs; }

    private boolean loadLocked(String path, int nCtx) {
        if (!aiLocalProcess) {
            lifecycle.bound(); lifecycle.loading();
            boolean ok = brain().load(path, nCtx);
            if (ok) { lastPath = path; lastCtx = nCtx;
                lifecycle.loaded(System.currentTimeMillis()); }
            else lifecycle.freed();
            return ok;
        }
        /* Explicit load = user/model-switch action: clears
         * crash-loop guard. loadMarker/rollback stay with
         * caller, exactly as in-process. */
        crashLoopTripped = false;
        lifecycle.loading();
        if (!ensureBound()) {
            loadErrorCache = AiProtocol.ERR_NOT_BOUND;
            lifecycle.freed();
            return false;
        }
        Pending p = new Pending(nextId.getAndIncrement());
        pendingLoad = p;
        Parcel data = Parcel.obtain();
        try {
            data.writeInterfaceToken(AiProtocol.DESCRIPTOR);
            data.writeLong(p.id);
            data.writeString(path);
            data.writeInt(nCtx);
            data.writeStrongBinder(callbackBinder);
            remote.transact(AiProtocol.TX_LOAD, data, null,
                IBinder.FLAG_ONEWAY);
        } catch (RemoteException e) {
            onRemoteDeath();
            loadErrorCache = AiProtocol.ERR_DIED;
            lifecycle.freed();
            return false;
        } finally { data.recycle(); }
        await(p, 300);
        pendingLoad = null;
        loadedCache = p.ok;
        loadErrorCache = p.ok ? "" : (p.error == null
            ? "model failed to load" : p.error);
        if (p.ok) {
            lastPath = path; lastCtx = nCtx;
            lifecycle.loaded(System.currentTimeMillis());
            scheduleIdle();
        } else lifecycle.freed();
        return p.ok;
    }

    public String loadError() {
        return aiLocalProcess ? loadErrorCache
                              : brain().loadError();
    }

    public boolean isLoaded() {
        /* Cached remote: status callers never block on IPC.
         * Updated on load/free/death. */
        return aiLocalProcess ? loadedCache
                              : brain().isLoaded();
    }

    public String generate(String prompt, int maxTokens,
            float temp, StringBuilder out,
            final PieceSink sink) {
        opLock.lock();
        try {
            return generateLocked(prompt, maxTokens, temp,
                out, sink);
        } finally { opLock.unlock(); }
    }

    private String generateLocked(String prompt,
            int maxTokens, float temp, StringBuilder out,
            final PieceSink sink) {
        if (!aiLocalProcess) {
            lifecycle.generating();
            try {
                return brain().generate(prompt, maxTokens,
                    temp, out, sink == null ? null
                        : new LlamaBrain.PieceSink() {
                            @Override public void onPiece(
                                    String p) {
                                sink.onPiece(p);
                            }
                        });
            } finally {
                lifecycle.generated(
                    System.currentTimeMillis());
            }
        }
        String perr = AiProtocol.promptError(prompt);
        if (perr != null) return perr;
        if (crashLoopTripped)
            return AiProtocol.ERR_CRASH_LOOP;
        if (!loadedCache) {
            /* Idle/trim unload (or death) since last use:
             * lazily reload the same model, honestly. */
            if (lastPath == null) return "model not loaded";
            if (sink != null)
                sink.onPiece("[loading model\u2026]\n");
            if (!loadLocked(lastPath, lastCtx))
                return loadErrorCache == null
                    || loadErrorCache.isEmpty()
                    ? "model failed to load" : loadErrorCache;
        }
        if (!ensureBound()) return AiProtocol.ERR_NOT_BOUND;
        Pending p = new Pending(nextId.getAndIncrement());
        p.out = out;
        p.sink = sink;
        pendingGenerate = p;
        activeRequest = p.id;
        lifecycle.generating();
        Parcel data = Parcel.obtain();
        try {
            data.writeInterfaceToken(AiProtocol.DESCRIPTOR);
            data.writeLong(p.id);
            data.writeString(prompt);
            data.writeInt(maxTokens);
            data.writeFloat(temp);
            data.writeStrongBinder(callbackBinder);
            remote.transact(AiProtocol.TX_GENERATE, data,
                null, IBinder.FLAG_ONEWAY);
        } catch (RemoteException e) {
            onRemoteDeath();
            pendingGenerate = null;
            activeRequest = 0;
            lifecycle.generated(System.currentTimeMillis());
            return AiProtocol.ERR_DIED;
        } finally { data.recycle(); }
        await(p, 0); // death callback fails the latch
        pendingGenerate = null;
        activeRequest = 0;
        lifecycle.generated(System.currentTimeMillis());
        scheduleIdle();
        return p.error;
    }

    public void requestStop() {
        if (!aiLocalProcess) {
            LlamaBrain b = brain;
            if (b != null) b.requestStop();
            return;
        }
        IBinder r = remote;
        if (r == null) return; // never bind just to stop
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(AiProtocol.DESCRIPTOR);
            data.writeLong(activeRequest);
            r.transact(AiProtocol.TX_STOP, data, reply, 0);
        } catch (RemoteException ignored) {
        } finally { data.recycle(); reply.recycle(); }
    }

    public void free() {
        cancelIdle();
        if (!aiLocalProcess) {
            LlamaBrain b = brain;
            if (b != null) b.free();
            lifecycle.freed();
            return;
        }
        IBinder r = remote;
        loadedCache = false;
        lifecycle.freed();
        if (r == null) return; // never bind just to free
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(AiProtocol.DESCRIPTOR);
            r.transact(AiProtocol.TX_FREE, data, reply, 0);
        } catch (RemoteException ignored) {
        } finally { data.recycle(); reply.recycle(); }
    }

    /** Activity teardown: free + unbind so :ai_local
     *  exits (bound-only, no orphan). In-process = free. */
    public void shutdown() {
        cancelIdle();
        free();
        unbindRemote();
    }

    /** Free + unbind: bound-only service then exits,
     *  guaranteeing the PSS floor (free-only may retain
     *  native arenas). Next AI call rebinds + reloads. */
    private void unloadRemote() {
        cancelIdle();
        free();
        unbindRemote();
    }

    private void unbindRemote() {
        Context ctx = appCtx;
        if (aiLocalProcess && bound && ctx != null) {
            bound = false;
            remote = null;
            loadedCache = false;
            try {
                ctx.unbindService(connection);
            } catch (IllegalArgumentException ignored) {}
            lifecycle.absent();
        }
    }

    /** Memory pressure (main process): unload now unless
     *  generating/loading. tryLock: never block UI thread
     *  behind a generation. Flag off = no-op (today). */
    public void onTrimMemory(int level) {
        if (!aiLocalProcess) return;
        boolean active = pendingGenerate != null
            || pendingLoad != null;
        if (!AiLifecycle.shouldTrimUnload(level, active))
            return;
        if (!opLock.tryLock()) return;
        try {
            if (pendingGenerate == null
                    && pendingLoad == null
                    && loadedCache)
                unloadRemote();
        } finally { opLock.unlock(); }
    }

    private void cancelIdle() {
        ScheduledFuture<?> f = idleFuture;
        idleFuture = null;
        if (f != null) f.cancel(false);
    }

    /** (Re)arm idle timer from lifecycle state. No wake
     *  lock: device sleep just delays the unload. */
    private void scheduleIdle() {
        if (!aiLocalProcess) return;
        cancelIdle();
        long delay = lifecycle.idleCheckDelayMs(
            System.currentTimeMillis(), idleMs);
        if (delay < 0) return;
        idleFuture = idleExec.schedule(new Runnable() {
            @Override public void run() {
                opLock.lock();
                try {
                    if (lifecycle.idleDue(
                            System.currentTimeMillis(),
                            idleMs) && loadedCache)
                        unloadRemote();
                    else
                        scheduleIdle();
                } finally { opLock.unlock(); }
            }
        }, delay, TimeUnit.MILLISECONDS);
    }

    private void await(Pending p, long timeoutSec) {
        try {
            if (timeoutSec > 0) {
                if (!p.done.await(timeoutSec,
                        TimeUnit.SECONDS)) {
                    p.ok = false;
                    p.error = "model load timed out";
                    requestStop();
                }
            } else {
                p.done.await();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            p.ok = false;
            p.error = "interrupted";
            requestStop();
        }
    }

    private synchronized boolean ensureBound() {
        if (remote != null) return true;
        Context ctx = appCtx;
        if (ctx == null) return false;
        CountDownLatch latch = new CountDownLatch(1);
        bindLatch = latch;
        boolean ok;
        try {
            ok = ctx.bindService(
                new Intent(ctx, AiService.class),
                connection, Context.BIND_AUTO_CREATE);
        } catch (Throwable t) { return false; }
        if (!ok) return false;
        bound = true;
        try {
            latch.await(15, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        if (remote == null) return false;
        /* Version gate: mismatch = plain failure. */
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(AiProtocol.DESCRIPTOR);
            remote.transact(AiProtocol.TX_PING, data, reply,
                0);
            if (reply.readInt() != AiProtocol.VERSION) {
                loadErrorCache =
                    "model process protocol mismatch";
                return false;
            }
        } catch (RemoteException e) {
            onRemoteDeath();
            return false;
        } finally { data.recycle(); reply.recycle(); }
        lifecycle.bound();
        return true;
    }

    private final ServiceConnection connection =
        new ServiceConnection() {
            @Override public void onServiceConnected(
                    ComponentName name, IBinder service) {
                remote = service;
                try {
                    service.linkToDeath(deathRecipient, 0);
                } catch (RemoteException e) {
                    onRemoteDeath();
                }
                CountDownLatch l = bindLatch;
                if (l != null) l.countDown();
            }
            @Override public void onServiceDisconnected(
                    ComponentName name) {
                onRemoteDeath();
            }
        };

    private final IBinder.DeathRecipient deathRecipient =
        new IBinder.DeathRecipient() {
            @Override public void binderDied() {
                onRemoteDeath();
            }
        };

    /** Death (OOM/crash/OEM kill): fail in-flight exactly
     *  once, mark unloaded, feed crash-loop guard (idle
     *  death does not count). Next load rebinds; no
     *  immediate retry loop. */
    private void onRemoteDeath() {
        cancelIdle();
        boolean wasActive = pendingLoad != null
            || pendingGenerate != null;
        remote = null;
        loadedCache = false;
        if (lifecycle.recordDeath(
                System.currentTimeMillis(), wasActive))
            crashLoopTripped = true;
        Pending pl = pendingLoad;
        if (pl != null) {
            pl.ok = false;
            pl.error = AiProtocol.ERR_DIED;
            pl.done.countDown();
        }
        Pending pg = pendingGenerate;
        if (pg != null) {
            pg.ok = false;
            pg.error = AiProtocol.ERR_DIED;
            pg.done.countDown();
        }
        CountDownLatch l = bindLatch;
        if (l != null) l.countDown();
    }

    private final Binder callbackBinder = new Binder() {
        @Override protected boolean onTransact(int code,
                Parcel data, Parcel reply, int flags) {
            data.enforceInterface(
                AiProtocol.CALLBACK_DESCRIPTOR);
            long id = data.readLong();
            int flag = data.readInt();
            String text = data.readString();
            Pending p;
            switch (code) {
            case AiProtocol.CB_ON_PIECE:
                p = pendingGenerate;
                if (p != null && p.id == id
                        && text != null) {
                    if (p.out != null) p.out.append(text);
                    if (p.sink != null) p.sink.onPiece(text);
                }
                return true;
            case AiProtocol.CB_ON_DONE:
                p = pendingGenerate;
                if (p != null && p.id == id) {
                    p.ok = flag != 0;
                    p.error = text;
                    p.done.countDown();
                }
                return true;
            case AiProtocol.CB_ON_LOAD:
                p = pendingLoad;
                if (p != null && p.id == id) {
                    p.ok = flag != 0;
                    p.error = text;
                    p.done.countDown();
                }
                return true;
            default:
                return false;
            }
        }
    };
}
