package com.ghostide.app;

/**
 * v3.59.0: live-reload web preview - the pure half.
 *
 * The desktop server (server.py) carries the same
 * logic; this class is the phone mirror, kept free of
 * Android and socket types so PvTest can drive it on a
 * plain JVM. IdeServer owns the state and the sockets;
 * everything decidable without them lives here: the
 * gate decision, the content-type table, the reload
 * snippet injection, and the percent-decoding of
 * preview paths (urllib.parse.unquote semantics: %XX
 * only, '+' stays a plus).
 *
 * Posture (identical on both servers): the pair token
 * is a header credential and never travels in a URL,
 * so the preview mints its OWN token, scoped to
 * /preview/* only, born at start and dead at stop.
 * Loopback needs no token (the standing trust
 * boundary). A non-loopback caller is served only
 * while LAN sharing is on AND it presents the preview
 * token (the ?k= link, then the cookie the first hit
 * sets).
 */
final class PreviewSupport {

    private PreviewSupport() {}

    /** The injected reload client, byte-identical to
     * the desktop server's PREVIEW_SNIPPET (the harness
     * cross-pins the two). __GEN__ is replaced with the
     * generation at serve time so a fresh load does not
     * reload itself; the token is never in the script -
     * the cookie set by the first ?k= hit authenticates
     * the polls, and loopback needs nothing. */
    static final String SNIPPET =
        "<script>/* GhostIDE live preview */"
        + "(function(){var gen=__GEN__;"
        + "function poll(){"
        + "fetch(\"/preview/__events?since=\"+gen,"
        + "{credentials:\"same-origin\"})"
        + ".then(function(r){return r.json();})"
        + ".then(function(d){"
        + "if(d&&typeof d.gen===\"number\"&&d.gen!==gen){"
        + "if(d.cssOnly){"
        + "var ls=document.querySelectorAll("
        + "\"link[rel=stylesheet]\");"
        + "for(var i=0;i<ls.length;i++){"
        + "var h=ls[i].getAttribute(\"href\");"
        + "if(h)ls[i].setAttribute(\"href\","
        + "h.split(\"?\")[0]+\"?__pv=\"+d.gen);}"
        + "gen=d.gen;setTimeout(poll,300);"
        + "}else{location.reload();}"
        + "}else{setTimeout(poll,300);}})"
        + ".catch(function(){setTimeout(poll,2000);});}"
        + "poll();})();</script>";

    /** Insert the reload snippet before the last
     * </body>, or append it when the page has none.
     * Mirrors server.py's _preview_inject. */
    static String inject(String text, int gen) {
        String snip = SNIPPET.replace(
            "__GEN__", String.valueOf(gen));
        int i = text.toLowerCase(java.util.Locale.US)
            .lastIndexOf("</body>");
        if (i >= 0)
            return text.substring(0, i) + snip
                + text.substring(i);
        return text + snip;
    }

    /** The /preview/* gate as a pure decision:
     * {status, error} with status 0 = allowed. Mirrors
     * server.py's _preview_gate. */
    static String[] gate(boolean isLoopback,
                         boolean active, boolean share,
                         String expectedToken,
                         String givenToken) {
        if (!active)
            return new String[]{"404",
                "web preview is off"};
        if (isLoopback)
            return new String[]{"0", null};
        if (!share)
            return new String[]{"403",
                "LAN sharing is off for this preview"};
        if (expectedToken == null
                || expectedToken.isEmpty()
                || givenToken == null
                || givenToken.isEmpty())
            return new String[]{"403",
                "a valid preview link is required"};
        // Constant-time compare, like the desktop's
        // secrets.compare_digest.
        byte[] a = expectedToken.getBytes(
            java.nio.charset.StandardCharsets.UTF_8);
        byte[] b = givenToken.getBytes(
            java.nio.charset.StandardCharsets.UTF_8);
        if (!java.security.MessageDigest.isEqual(a, b))
            return new String[]{"403",
                "a valid preview link is required"};
        return new String[]{"0", null};
    }

    static String contentType(String name) {
        String n = name.toLowerCase(
            java.util.Locale.US);
        int dot = n.lastIndexOf('.');
        String ext = dot >= 0 ? n.substring(dot) : "";
        switch (ext) {
            case ".html": case ".htm":
                return "text/html; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".js": case ".mjs":
                return "text/javascript; charset=utf-8";
            case ".json": case ".map":
                return "application/json";
            case ".svg": return "image/svg+xml";
            case ".png": return "image/png";
            case ".jpg": case ".jpeg":
                return "image/jpeg";
            case ".gif": return "image/gif";
            case ".webp": return "image/webp";
            case ".ico": return "image/x-icon";
            case ".bmp": return "image/bmp";
            case ".woff": return "font/woff";
            case ".woff2": return "font/woff2";
            case ".ttf": return "font/ttf";
            case ".otf": return "font/otf";
            case ".txt": case ".md":
                return "text/plain; charset=utf-8";
            case ".xml": return "text/xml; charset=utf-8";
            case ".mp4": return "video/mp4";
            case ".webm": return "video/webm";
            case ".mp3": return "audio/mpeg";
            case ".wav": return "audio/wav";
            case ".pdf": return "application/pdf";
            default: return "application/octet-stream";
        }
    }

    /** Percent-decode a preview path segment string
     * (unquote semantics). Returns null on a malformed
     * escape or a decoded control character - the
     * caller refuses the request. Decoding happens
     * BEFORE the canonical containment check in
     * IdeServer.safe, so %2e%2e shapes meet the same
     * refusal as literal ones. */
    static String decodeRel(String raw) {
        if (raw == null) return null;
        java.io.ByteArrayOutputStream bytes =
            new java.io.ByteArrayOutputStream();
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (c == '%') {
                if (i + 2 >= raw.length()) return null;
                int hi = Character.digit(
                    raw.charAt(i + 1), 16);
                int lo = Character.digit(
                    raw.charAt(i + 2), 16);
                if (hi < 0 || lo < 0) return null;
                bytes.write((hi << 4) | lo);
                i += 2;
            } else if (c < 128) {
                bytes.write(c);
            } else {
                byte[] u = String.valueOf(c).getBytes(
                    java.nio.charset.StandardCharsets.UTF_8);
                bytes.write(u, 0, u.length);
            }
        }
        String out = new String(bytes.toByteArray(),
            java.nio.charset.StandardCharsets.UTF_8);
        for (int i = 0; i < out.length(); i++) {
            char c = out.charAt(i);
            if (c < 32 || c == 127) return null;
        }
        return out;
    }

    /** v3.60.0: visual snapshot baselines live in the
     * project's ghostide-snapshots/ folder - tool
     * artifacts, not site content, so the preview never
     * serves them. Mirrors server.py's
     * _preview_is_snapshot_path. */
    static boolean isSnapshotPath(String rel) {
        if (rel == null) return false;
        String r = rel.replace('\\', '/');
        return r.equals("ghostide-snapshots")
            || r.startsWith("ghostide-snapshots/");
    }

    /** Pull the ghostpreview cookie value out of a
     * Cookie header, or null. */
    static String cookieToken(String cookieHeader) {
        if (cookieHeader == null) return null;
        for (String part : cookieHeader.split(";")) {
            String p = part.trim();
            if (p.startsWith("ghostpreview="))
                return p.substring("ghostpreview=".length());
        }
        return null;
    }
}
