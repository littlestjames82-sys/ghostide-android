package android.system;

import java.nio.file.Files;
import java.nio.file.Paths;

/* JVM stub for GitSupport compilation. symlink/readlink
   are functional (real filesystem) so GtTest can prove
   the stale native-link repair; chmod stays a stub. */
public class Os {
    public static void symlink(String oldPath, String newPath)
            throws Exception {
        Files.createSymbolicLink(Paths.get(newPath),
            Paths.get(oldPath));
    }

    public static String readlink(String path)
            throws Exception {
        return Files.readSymbolicLink(Paths.get(path))
            .toString();
    }

    /* v3.51.0: SshRemote compilation. */
    public static void chmod(String path, int mode)
            throws Exception {
        throw new Exception("stub");
    }
}
