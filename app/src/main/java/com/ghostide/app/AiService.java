package com.ghostide.app;

import android.app.Service;
import android.content.Intent;
import android.os.Binder;
import android.os.IBinder;
import android.os.Parcel;
import android.os.RemoteException;

import com.ghostbot.app.LlamaBrain;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/** Phase 2: the model in its own :ai_local process.
 *  Bound-only (never startService), exported=false, same UID.
 *  Owns the only LlamaBrain when the aiLocalProcess flag is on;
 *  main process never loads the native libs in that mode.
 *  Writes no prefs (loadMarker stays main-process-owned),
 *  touches no Keystore/workspace/git. Phase 3: client owns
 *  idle timer/pins; trim here frees + stopSelf (client
 *  unbind makes the process actually exit). */
public final class AiService extends Service {

    private final LlamaBrain brain = new LlamaBrain();
    private final ExecutorService exec =
        Executors.newSingleThreadExecutor();
    private final AtomicBoolean generating =
        new AtomicBoolean(false);
    private final AtomicLong activeRequest = new AtomicLong(0);
    private volatile String loadedPath = "";
    private volatile long lastUsedMs = 0;

    @Override public IBinder onBind(Intent intent) {
        return binder;
    }

    @Override public boolean onUnbind(Intent intent) {
        /* Bound-only: last client gone = no orphan model
         * process. Free on executor (may wait out a stopped
         * generation), then stopSelf. */
        brain.requestStop();
        exec.execute(new Runnable() {
            @Override public void run() {
                brain.free();
                loadedPath = "";
                stopSelf();
            }
        });
        return false;
    }

    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (AiLifecycle.shouldTrimUnload(level,
                generating.get())) {
            exec.execute(new Runnable() {
                @Override public void run() {
                    if (!generating.get()) {
                        brain.free();
                        loadedPath = "";
                        /* Bound stopSelf is deferred until
                         * client unbinds (its own trim
                         * handler does); still correct if
                         * client is already gone. */
                        stopSelf();
                    }
                }
            });
        }
    }

    @Override public void onDestroy() {
        brain.requestStop();
        exec.shutdownNow();
        brain.free();
        super.onDestroy();
    }

    private void callback(IBinder cb, int code, long requestId,
                          String text, int flag) {
        if (cb == null) return;
        Parcel data = Parcel.obtain();
        try {
            data.writeInterfaceToken(
                AiProtocol.CALLBACK_DESCRIPTOR);
            data.writeLong(requestId);
            data.writeInt(flag);
            data.writeString(text);
            cb.transact(code, data, null,
                IBinder.FLAG_ONEWAY);
        } catch (RemoteException e) {
            /* Client binder dead = main process dying.
             * Stop burning CPU on a generation nobody
             * will read. */
            brain.requestStop();
        } finally {
            data.recycle();
        }
    }

    private final Binder binder = new Binder() {
        @Override protected boolean onTransact(int code,
                Parcel data, Parcel reply, int flags)
                throws RemoteException {
            data.enforceInterface(AiProtocol.DESCRIPTOR);
            switch (code) {
            case AiProtocol.TX_PING:
                reply.writeInt(AiProtocol.VERSION);
                return true;
            case AiProtocol.TX_STATUS:
                reply.writeInt(brain.isLoaded() ? 1 : 0);
                reply.writeInt(generating.get() ? 1 : 0);
                reply.writeString(loadedPath);
                reply.writeLong(lastUsedMs);
                reply.writeInt(LlamaBrain.LIBS_LOADED ? 1 : 0);
                reply.writeString(LlamaBrain.LIBS_ERROR);
                reply.writeString(brain.loadError());
                return true;
            case AiProtocol.TX_STOP: {
                long id = data.readLong();
                if (id == 0 || id == activeRequest.get())
                    brain.requestStop();
                if (reply != null) reply.writeInt(1);
                return true;
            }
            case AiProtocol.TX_FREE: {
                brain.requestStop();
                final CountDownLatch done =
                    new CountDownLatch(1);
                exec.execute(new Runnable() {
                    @Override public void run() {
                        brain.free();
                        loadedPath = "";
                        done.countDown();
                    }
                });
                try {
                    done.await(15, TimeUnit.SECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                if (reply != null)
                    reply.writeInt(brain.isLoaded() ? 0 : 1);
                return true;
            }
            case AiProtocol.TX_LOAD: {
                final long id = data.readLong();
                final String path = data.readString();
                final int nCtx = data.readInt();
                final IBinder cb = data.readStrongBinder();
                exec.execute(new Runnable() {
                    @Override public void run() {
                        boolean ok = path != null
                            && brain.load(path, nCtx);
                        loadedPath = ok ? path : "";
                        lastUsedMs = System.currentTimeMillis();
                        callback(cb, AiProtocol.CB_ON_LOAD, id,
                            ok ? null : brain.loadError(),
                            ok ? 1 : 0);
                    }
                });
                return true;
            }
            case AiProtocol.TX_GENERATE: {
                final long id = data.readLong();
                final String prompt = data.readString();
                final int maxTokens = data.readInt();
                final float temp = data.readFloat();
                final IBinder cb = data.readStrongBinder();
                String perr = AiProtocol.promptError(prompt);
                if (perr != null) {
                    callback(cb, AiProtocol.CB_ON_DONE, id,
                        perr, 0);
                    return true;
                }
                if (!generating.compareAndSet(false, true)) {
                    /* One generation at a time (today's
                     * invariant); second caller gets a
                     * plain busy error, never a queue. */
                    callback(cb, AiProtocol.CB_ON_DONE, id,
                        AiProtocol.ERR_BUSY, 0);
                    return true;
                }
                activeRequest.set(id);
                exec.execute(new Runnable() {
                    @Override public void run() {
                        String err;
                        try {
                            err = brain.generate(prompt,
                                maxTokens, temp, null,
                                new LlamaBrain.PieceSink() {
                                    @Override public void
                                            onPiece(String p) {
                                        sendPiece(cb, id, p);
                                    }
                                });
                        } catch (Throwable t) {
                            err = String.valueOf(t.getMessage());
                        } finally {
                            generating.set(false);
                            activeRequest.set(0);
                            lastUsedMs =
                                System.currentTimeMillis();
                        }
                        callback(cb, AiProtocol.CB_ON_DONE,
                            id, err, err == null ? 1 : 0);
                    }
                });
                return true;
            }
            default:
                return super.onTransact(code, data, reply,
                    flags);
            }
        }
    };

    private void sendPiece(IBinder cb, long id, String piece) {
        if (piece == null || piece.isEmpty()) return;
        int n = AiProtocol.pieceChunks(piece.length());
        for (int i = 0; i < n; i++) {
            int from = i * AiProtocol.MAX_PIECE_CHARS;
            int to = Math.min(piece.length(),
                from + AiProtocol.MAX_PIECE_CHARS);
            callback(cb, AiProtocol.CB_ON_PIECE, id,
                piece.substring(from, to), 0);
        }
    }
}
