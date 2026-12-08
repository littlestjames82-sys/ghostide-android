package com.ghostide.app;

/** JVM proof suite for v3.59 live-reload web preview:
    the pure half (PreviewSupport) - the gate matrix
    (the same decisions the Python suite asserts over
    real HTTP), the content-type table, the reload
    snippet injection, the percent-decoder the
    traversal refusal stands on, and the cookie
    parser. Run via run.sh. */
public class PvTest {
    static int ok = 0, fail = 0;
    static void check(boolean c, String label) {
        if (c) { ok++; System.out.println("  PASS " + label); }
        else { fail++; System.out.println("  FAIL " + label); }
    }

    static boolean gateIs(String[] g, String status) {
        return g[0].equals(status);
    }

    public static void main(String[] args) {
        // ---------- the gate matrix ----------
        check(gateIs(PreviewSupport.gate(
                true, false, false, null, null), "404"),
            "gate: preview off refuses everyone (404)");
        check(gateIs(PreviewSupport.gate(
                true, true, false, "tok", null), "0"),
            "gate: loopback needs no token");
        check(gateIs(PreviewSupport.gate(
                false, true, false, "tok", "tok"), "403"),
            "gate: LAN source + sharing off refuses "
            + "even with the token");
        check(gateIs(PreviewSupport.gate(
                false, true, true, "tok", null), "403"),
            "gate: sharing on, no token refuses");
        check(gateIs(PreviewSupport.gate(
                false, true, true, "tok", "wrong"), "403"),
            "gate: sharing on, wrong token refuses");
        check(gateIs(PreviewSupport.gate(
                false, true, true, "tok", "tok"), "0"),
            "gate: sharing on + the token serves");
        check("web preview is off".equals(
                PreviewSupport.gate(
                    false, false, true, "t", "t")[1]),
            "gate: the off error is the honest one");
        check("LAN sharing is off for this preview"
                .equals(PreviewSupport.gate(
                    false, true, false, "t", "t")[1]),
            "gate: the sharing error names the cause");

        // ---------- content types ----------
        check(PreviewSupport.contentType("index.html")
                .startsWith("text/html"), "ct: html");
        check(PreviewSupport.contentType("STYLE.CSS")
                .startsWith("text/css"),
            "ct: css, case-insensitive");
        check(PreviewSupport.contentType("app.mjs")
                .startsWith("text/javascript"), "ct: mjs");
        check(PreviewSupport.contentType("img.PNG")
                .equals("image/png"), "ct: png");
        check(PreviewSupport.contentType("icon.svg")
                .equals("image/svg+xml"), "ct: svg");
        check(PreviewSupport.contentType("data.bin")
                .equals("application/octet-stream"),
            "ct: unknown is octet-stream");

        // ---------- injection ----------
        String inj = PreviewSupport.inject(
            "<body>hi</body>", 7);
        check(inj.contains("var gen=7;"),
            "inject: the serve-time generation rides in");
        check(inj.indexOf("GhostIDE live preview")
                < inj.indexOf("</body>"),
            "inject: the snippet lands before </body>");
        String inj2 = PreviewSupport.inject("no body", 3);
        check(inj2.startsWith("no body")
                && inj2.contains("var gen=3;"),
            "inject: no </body> appends at the end");
        String inj3 = PreviewSupport.inject(
            "<BODY>x</BODY>", 1);
        check(inj3.indexOf("GhostIDE live preview")
                < inj3.indexOf("</BODY>"),
            "inject: the </body> search is case-insensitive");

        // ---------- the decoder traversal stands on --
        check("../secret.txt".equals(
                PreviewSupport.decodeRel(
                    "%2e%2e%2fsecret.txt")),
            "decode: %2e%2e%2f decodes to ../ (and the "
            + "canonical containment check refuses it)");
        check("a+b.txt".equals(
                PreviewSupport.decodeRel("a+b.txt")),
            "decode: '+' stays a plus (unquote, not "
            + "form decoding)");
        check("sub/page.html".equals(
                PreviewSupport.decodeRel("sub%2Fpage.html")),
            "decode: %2F decodes to a separator");
        check(PreviewSupport.decodeRel("%zz") == null,
            "decode: a malformed escape is refused");
        check(PreviewSupport.decodeRel("a%00b") == null,
            "decode: a decoded NUL is refused");
        check(PreviewSupport.decodeRel("trail%") == null,
            "decode: a dangling % is refused");

        // ---------- cookie ----------
        check("abc123".equals(PreviewSupport.cookieToken(
                "other=1; ghostpreview=abc123; x=2")),
            "cookie: the preview token is picked out");
        check(PreviewSupport.cookieToken(
                "other=1") == null,
            "cookie: absent token reads as null");
        check(PreviewSupport.cookieToken(null) == null,
            "cookie: no header reads as null");

        System.out.println("PvTest: " + ok + " passed, "
            + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
