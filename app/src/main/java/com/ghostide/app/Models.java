package com.ghostide.app;

import android.app.ActivityManager;
import android.content.Context;

import java.io.File;

/**
 * The model store (Phase 3.1 matrix, expanded by Roadmap G12):
 * Qwen2.5-Coder-Instruct Q4_K_M variants the app can download,
 * switch between, and delete. Sizes and SHA-256 values come
 * from the Hugging Face LFS metadata of the bartowski GGUF
 * repos and are enforced by DownloadService after every
 * download (exact-size gate, then SHA-256).
 */
public final class Models {

    public static final class Variant {
        public final String id;
        public final String label;
        public final String fileName;
        public final String url;
        public final long bytes;
        public final String sha256;
        public final String note;
        /* Mobile Cycle 2 (M6): the estimated RAM the
           model needs while running on a phone, in GB.
           The same figures the variant notes quote;
           estimates, labelled as such wherever shown. */
        public final double ramGB;

        Variant(String id, String label, String fileName, String url,
                long bytes, String sha256, String note,
                double ramGB) {
            this.id = id;
            this.label = label;
            this.fileName = fileName;
            this.url = url;
            this.bytes = bytes;
            this.sha256 = sha256;
            this.note = note;
            this.ramGB = ramGB;
        }

        public int mb() { return (int) (bytes / 1048576); }
    }

    /* Mobile Cycle 2 (M6): the plain caution the 7B
       carries on a phone instead of a fit mark. It stays
       in the store and stays downloadable; the guard is
       honest labelling plus a phone-sized default. */
    public static final String PHONE_LARGE_CAUTION =
        "Large for a phone: expect heat and fast battery drain.";

    public static final Variant V05 = new Variant(
        "0.5b",
        "Qwen2.5-Coder-0.5B",
        "qwen2.5-coder-0.5b-q4_k_m.gguf",
        "https://huggingface.co/bartowski/Qwen2.5-Coder-0.5B-Instruct-GGUF"
            + "/resolve/main/Qwen2.5-Coder-0.5B-Instruct-Q4_K_M.gguf",
        397808288L,
        "0128e77564e43d40682f82d7ebe8a9abdf0c24c8f55fa85629f8cc156b1b6560",
        "Sprinter - fastest replies and autocomplete, about "
            + "0.7 GB RAM. Fine for small edits and questions; "
            + "rough edges on hard code.",
        0.7);

    public static final Variant V15 = new Variant(
        "1.5b",
        "Qwen2.5-Coder-1.5B",
        "qwen2.5-coder-1.5b-q4_k_m.gguf",
        "https://huggingface.co/bartowski/Qwen2.5-Coder-1.5B-Instruct-GGUF"
            + "/resolve/main/Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf",
        986048800L,
        "f530705d447660a4336c329981af164b471b60b974b1d808d57e8ec9fe23b239",
        "Balanced - about 1.5 GB RAM, suits any modern phone",
        1.5);

    public static final Variant V3 = new Variant(
        "3b",
        "Qwen2.5-Coder-3B",
        "qwen2.5-coder-3b-q4_k_m.gguf",
        "https://huggingface.co/bartowski/Qwen2.5-Coder-3B-Instruct-GGUF"
            + "/resolve/main/Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf",
        1929903360L,
        "3da3afe6cf5c674ac195803ea0dd6fee7e1c228c2105c1ce8c66890d1d4ab460",
        "Smarter - about 2.6 GB RAM, best on phones with 6 GB or more",
        2.6);

    public static final Variant V7 = new Variant(
        "7b",
        "Qwen2.5-Coder-7B",
        "qwen2.5-coder-7b-q4_k_m.gguf",
        "https://huggingface.co/bartowski/Qwen2.5-Coder-7B-Instruct-GGUF"
            + "/resolve/main/Qwen2.5-Coder-7B-Instruct-Q4_K_M.gguf",
        4683074336L,
        "1664fccab734674a50763490a8c6931b70e3f2f8ec10031b54806d30e5f956b6",
        "Max - the desktop-class model. About 5.5 GB RAM while "
            + "running, so only for phones with 8 GB or more. "
            + "Slow, but the smartest brain in this store.",
        5.5);

    /* Abliterated (refusal-removed) variants of the
       3B and 7B, same Q4_K_M quantizer and ChatML
       format as the stock entries, from the bartowski
       abliterated GGUF repos (huihui-ai abliteration).
       Explicit opt-in only: never the recommendation
       or the default (see recommended()/selected()). */
    public static final Variant V3A = new Variant(
        "3b-abl",
        "Qwen2.5-Coder-3B abliterated (uncensored)",
        "qwen2.5-coder-3b-abliterated-q4_k_m.gguf",
        "https://huggingface.co/bartowski/Qwen2.5-Coder-3B-Instruct-abliterated-GGUF"
            + "/resolve/main/Qwen2.5-Coder-3B-Instruct-abliterated-Q4_K_M.gguf",
        1929903488L,
        "d5c108dfbdac44c738e45a84d5624716cfb8522d1410f46a7108167ee4bd0cac",
        "Smarter, uncensored - the 3B with its refusal "
            + "direction removed (abliterated). About "
            + "2.6 GB RAM, best on phones with 6 GB or more",
        2.6);

    public static final Variant V7A = new Variant(
        "7b-abl",
        "Qwen2.5-Coder-7B abliterated (uncensored)",
        "qwen2.5-coder-7b-abliterated-q4_k_m.gguf",
        "https://huggingface.co/bartowski/Qwen2.5-Coder-7B-Instruct-abliterated-GGUF"
            + "/resolve/main/Qwen2.5-Coder-7B-Instruct-abliterated-Q4_K_M.gguf",
        4683074400L,
        "fdf02c16fb654ff60b2c30f1e91573ebc603a7084df3449df89120dca2b18170",
        "Max, uncensored - the desktop-class 7B with "
            + "its refusal direction removed "
            + "(abliterated). About 5.5 GB RAM while "
            + "running, so only for phones with 8 GB "
            + "or more. Slow, but the smartest brain "
            + "in this store.",
        5.5);

    public static final Variant[] ALL =
        { V05, V15, V3, V7, V3A, V7A };

    public static boolean isAbliterated(Variant v) {
        return v == V3A || v == V7A;
    }

    /* v3.48.0: the vision model descriptor. A VL
       model is TWO files - the model GGUF plus its
       mmproj projector - so it is NOT a Variant and
       deliberately NOT in ALL: the chat store, the
       RAM recommendation and the switcher only ever
       see text models, and DownloadService's exact
       size+SHA-256 discipline cannot describe a pair
       whose pins GhostIDE has not verified.
       The sizes below are ESTIMATES from the model's
       public specs (labelled as such wherever they
       are shown); there are no pins. The URLs follow
       the store's existing source pattern (the
       official Qwen Hugging Face repos).
       Why it is not downloadable from the phone: the
       on-device llama.cpp build in this app has no
       multimodal (mtmd) library - libllama loads the
       model, but nothing in the JNI bridge can feed
       it an image (see KNOWN_ISSUES). Offering a
       ~2.6 GB download the phone cannot use would be
       a trap, so the phone store does not offer it;
       the desktop build's store carries the same
       entry as a working download. The descriptor
       exists so the phone can name the model, its
       size and the exact reason, in the chat listing
       (IdeServer's visionModel object). */
    public static final class VisionModel {
        public final String id;
        public final String label;
        public final String fileName;
        public final String url;
        public final String mmprojFileName;
        public final String mmprojUrl;
        public final long estBytes;
        public final long estMmprojBytes;
        public final boolean pinsVerified;

        VisionModel(String id, String label,
                String fileName, String url,
                String mmprojFileName, String mmprojUrl,
                long estBytes, long estMmprojBytes,
                boolean pinsVerified) {
            this.id = id;
            this.label = label;
            this.fileName = fileName;
            this.url = url;
            this.mmprojFileName = mmprojFileName;
            this.mmprojUrl = mmprojUrl;
            this.estBytes = estBytes;
            this.estMmprojBytes = estMmprojBytes;
            this.pinsVerified = pinsVerified;
        }
    }

    public static final VisionModel VISION = new VisionModel(
        "vl3b",
        "Qwen2.5-VL-3B (vision)",
        "Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf",
        "https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct-GGUF"
            + "/resolve/main/Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf",
        "mmproj-Qwen2.5-VL-3B-Instruct-f16.gguf",
        "https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct-GGUF"
            + "/resolve/main/mmproj-Qwen2.5-VL-3B-Instruct-f16.gguf",
        1930000000L,
        670000000L,
        false);

    public static Variant byId(String id) {
        for (Variant v : ALL) if (v.id.equals(id)) return v;
        return V15;
    }

    /* Mobile Cycle 2 (M6): machine-fit guidance with the
       desktop store's bands (server.py _fit_class):
       "fits" when the estimated need is at most 60% of
       total RAM, "tight" up to 90%, "too-big" beyond,
       "unknown" when either number is missing. Guidance
       only; nothing is ever blocked by it. */
    public static String fitClass(double ramGB,
            long totalRamBytes) {
        if (ramGB <= 0 || totalRamBytes <= 0) return "unknown";
        double totalGB = totalRamBytes / (double) (1024L * 1024L * 1024L);
        if (ramGB <= 0.6 * totalGB) return "fits";
        if (ramGB <= 0.9 * totalGB) return "tight";
        return "too-big";
    }

    /* Mobile Cycle 2 (M6): the phone recommendation: the
       largest model that FITS this phone's RAM, never
       the 7B (a phone default must be phone-sized; the
       7B stays one explicit tap away in the store). When
       nothing fits, the smallest model; when the RAM
       cannot be read, the historical default, the 1.5B. */
    public static Variant recommended(long totalRamBytes) {
        if (totalRamBytes <= 0) return V15;
        Variant best = null;
        for (Variant v : ALL) {
            /* The 7B is never a phone default, and the
               abliterated variants are explicit opt-in
               only - never recommended. */
            if (v == V7 || isAbliterated(v)) continue;
            if ("fits".equals(fitClass(v.ramGB, totalRamBytes)))
                best = v;
        }
        return best != null ? best : V05;
    }

    /* Total physical RAM from the activity manager, or
       -1 when it cannot be read. Never estimated. */
    public static long totalRamBytes(Context c) {
        try {
            ActivityManager am = (ActivityManager)
                c.getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return -1;
            ActivityManager.MemoryInfo mi =
                new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            return mi.totalMem > 0 ? mi.totalMem : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    private static final String PREFS = "ghostide";

    public static Variant selected(Context c) {
        String id = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString("modelVariant", null);
        if (id != null) return byId(id);
        /* No model was ever chosen on this install.
           Mobile Cycle 2 (M6): the default is the phone
           recommendation for this device's real RAM. If
           that model is not on disk but another one is
           (an install from before the RAM-based default,
           whose 1.5B is already downloaded), keep the
           ready model rather than demanding a new
           download: the 1.5B first, then the largest
           ready phone-sized model, then the 7B when it
           is the only one present. */
        Variant rec = recommended(totalRamBytes(c));
        if (ready(c, rec)) return rec;
        if (ready(c, V15)) return V15;
        Variant largestReady = null;
        for (Variant v : ALL) {
            if (v != V7 && !isAbliterated(v) && ready(c, v))
                largestReady = v;
        }
        if (largestReady != null) return largestReady;
        if (ready(c, V7)) return V7;
        /* An abliterated model already on disk (the
           download flow selects before downloading, so
           this is only a fallback) beats demanding a
           fresh download. */
        for (Variant v : ALL) {
            if (isAbliterated(v) && ready(c, v)) return v;
        }
        return rec;
    }

    public static void select(Context c, String id) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString("modelVariant", id).apply();
    }

    public static File dir(Context c) {
        return new File(c.getFilesDir(), "model");
    }

    public static File file(Context c, Variant v) {
        return new File(dir(c), v.fileName);
    }

    public static File part(Context c, Variant v) {
        // The 1.5B keeps its legacy part name so a partial download
        // from v1.0.x still resumes after this update.
        if (v == V15) return new File(dir(c), "model.gguf.part");
        return new File(dir(c), "model-" + v.id + ".part");
    }

    public static boolean ready(Context c, Variant v) {
        File f = file(c, v);
        return f.exists() && f.length() == v.bytes;
    }

    private Models() {}
}
