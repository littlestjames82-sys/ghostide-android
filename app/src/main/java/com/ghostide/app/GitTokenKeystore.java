package com.ghostide.app;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import java.io.File;
import java.security.KeyStore;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/**
 * Mobile Cycle 2 (M4): the production key source for
 * GitTokenStore. The AES-256 key is generated inside the
 * Android Keystore under one alias and never leaves it;
 * encrypt and decrypt run through the Cipher API with the
 * key referenced, not extracted. Split from the store so
 * the store's crypto and file format stay testable on a
 * plain JVM with a software key.
 */
final class GitTokenKeystore {
    private static final String ALIAS = "ghostide.gittoken.v1";

    static GitTokenStore forApp(Context ctx) {
        return forFile(ctx, "git-tokens.dat");
    }

    /* Mobile Cycle 3 (M10): the pairing store. Same
       key, same crypto, its own file, so a desktop
       address can never collide with a git host key
       and unpairing touches nothing else. */
    static GitTokenStore forPairing(Context ctx) {
        return forFile(ctx, "pair-tokens.dat");
    }

    /* v3.51.0: the SSH identity store (ssh-keys.dat) -
       holds the app's generated private key and its
       public half, encrypted exactly like git tokens. */
    static GitTokenStore forSsh(Context ctx) {
        return forFile(ctx, "ssh-keys.dat");
    }

    /* v3.55.0: the scheduled-backup passphrase store
       (backup-sched.dat) - one passphrase per
       workspace, keyed by the workspace's wskey,
       encrypted exactly like git tokens. The web
       layer can save one and ask whether one exists;
       only the server reads it back, at backup time. */
    static GitTokenStore forBackup(Context ctx) {
        return forFile(ctx, "backup-sched.dat");
    }

    /* DevDen Companion Phase 1: the companion hub's
       persisted record (companion-devices.dat) - the
       enabled/sharing settings plus paired-device
       token HASHES (CompanionHub never persists a
       plaintext token), encrypted exactly like git
       tokens under the same Keystore key, in its own
       file so revoking a TV touches nothing else. */
    static GitTokenStore forCompanion(Context ctx) {
        return forFile(ctx, "companion-devices.dat");
    }

    private static GitTokenStore forFile(Context ctx,
            String name) {
        return new GitTokenStore(
            new File(ctx.getFilesDir(), name),
            new GitTokenStore.KeySource() {
                @Override public SecretKey key()
                        throws Exception {
                    return keystoreKey();
                }
            });
    }

    private static SecretKey keystoreKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) {
            SecretKey k = (SecretKey) ks.getKey(ALIAS, null);
            if (k != null) return k;
        }
        KeyGenerator gen = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,
            KeyProperties.PURPOSE_ENCRYPT
                | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(
                KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return gen.generateKey();
    }
}
