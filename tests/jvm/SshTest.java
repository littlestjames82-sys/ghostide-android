package com.ghostide.app;

/* v3.51.0: JVM suite for SshRemote's pure helpers -
   the workspace label, the OpenSSH SHA256 fingerprint
   format, the sftp `ls -l` line parser, remote path
   validation and batch quoting. The live SFTP path is
   proven by the desktop server's real-sshd tests
   (tests/test_ssh_server.py in ghost-ide) and the
   shared protocol design; these pins keep the phone
   mirror honest. */
public class SshTest {
    static int passed = 0;

    static void ok(boolean cond, String name) {
        if (!cond) throw new AssertionError(name);
        passed++;
    }

    public static void main(String[] args) throws Exception {
        // Label: default port omitted, custom port shown.
        ok(SshRemote.label("ryan", "example.com", 22, "/srv/x")
            .equals("ssh://ryan@example.com/srv/x"), "label-22");
        ok(SshRemote.label("ryan", "example.com", 2222, "/srv/x")
            .equals("ssh://ryan@example.com:2222/srv/x"),
            "label-2222");

        // Fingerprint: OpenSSH SHA256 format, no padding.
        ok(SshRemote.fingerprint(
                "Z2hvc3RpZGUtc3NoLXRlc3QtYmxvYi0wMTIzNDU2Nzg5")
            .equals("SHA256:nnc6/kYb+vh7kQvtfOnyXEsJNsWZHHp25zLVhmUwNrg"),
            "fingerprint-vector");

        // ls -l parsing.
        long now = System.currentTimeMillis();
        SshRemote.Entry dir = SshRemote.parseLsLine(
            "drwxr-xr-x    2 sshtest  sshtest       4096 "
            + "Dec  8 10:00 sub", now);
        ok(dir != null && dir.dir && dir.name.equals("sub"),
            "ls-dir");
        SshRemote.Entry file = SshRemote.parseLsLine(
            "-rw-r--r--    1 sshtest  sshtest         11 "
            + "Dec  8 09:41 hello.txt", now);
        ok(file != null && !file.dir && file.size == 11
            && file.name.equals("hello.txt")
            && file.mtime > 0, "ls-file");
        SshRemote.Entry year = SshRemote.parseLsLine(
            "-rw-r--r--    1 sshtest  sshtest        123 "
            + "Jan 15  2024 old.txt", now);
        ok(year != null && year.size == 123
            && year.name.equals("old.txt"), "ls-year");
        SshRemote.Entry spaced = SshRemote.parseLsLine(
            "-rw-r--r--    1 sshtest  sshtest          5 "
            + "Nov 30 23:59 my file.txt", now);
        ok(spaced != null
            && spaced.name.equals("my file.txt"), "ls-spaces");
        ok(SshRemote.parseLsLine("garbage line", now) == null,
            "ls-garbage");
        ok(SshRemote.parseLsLine(
            "drwxr-xr-x    2 sshtest  sshtest       4096 "
            + "Dec  8 10:00 .", now) == null, "ls-dot");

        // Path validation.
        ok(SshRemote.rel("a/b/c.txt").equals("a/b/c.txt"),
            "rel-ok");
        ok(SshRemote.rel("a/./b//c").equals("a/b/c"),
            "rel-normalize");
        ok(SshRemote.rel("").equals(""), "rel-empty");
        boolean threw = false;
        try {
            SshRemote.rel("../escape");
        } catch (SshRemote.SshError e) {
            threw = true;
        }
        ok(threw, "rel-escape-refused");
        threw = false;
        try {
            SshRemote.rel("a/../../b");
        } catch (SshRemote.SshError e) {
            threw = true;
        }
        ok(threw, "rel-escape2-refused");

        // Batch quoting escapes backslash and quote.
        ok(SshRemote.q("/a b/c").equals("\"/a b/c\""),
            "q-plain");
        ok(SshRemote.q("/a\"b").equals("\"/a\\\"b\""),
            "q-quote");
        ok(SshRemote.q("/a\\b").equals("\"/a\\\\b\""),
            "q-backslash");

        // The refusal text names the feature set plainly.
        ok(SshRemote.REFUSAL.contains(
            "Not available for SSH workspaces yet"),
            "refusal-text");

        System.out.println("SshTest OK " + passed + "/" + passed);
    }
}
