package com.ghostide.app;
import java.io.File;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/* v3.62.0: RootsStore pure rules - id shape and
   allocation, name validation, the JSON round-trip,
   corrupt-store tolerance, and the load/save file
   round-trip the IdeServer glue relies on. */
public class MrTest {
    static int ok = 0, fail = 0;
    static void check(boolean c, String l) {
        if (c) ok++; else { fail++; System.out.println("  FAIL " + l); }
    }
    static Map<String, Object> entry(String id, String name) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("id", id);
        e.put("name", name);
        return e;
    }
    public static void main(String[] x) throws Exception {
        // Id shape: r2+ only; "primary" and junk refused.
        check(RootsStore.isRootId("r2"), "r2 is a root id");
        check(RootsStore.isRootId("r23"), "r23 is a root id");
        check(!RootsStore.isRootId("primary"), "primary is not an extra id");
        check(!RootsStore.isRootId("r"), "bare r refused");
        check(!RootsStore.isRootId("r2x"), "r2x refused");
        check(!RootsStore.isRootId(""), "empty refused");
        check(!RootsStore.isRootId(null), "null refused");

        // Allocation: first free from r2, gaps reused.
        List<Map<String, Object>> es = new ArrayList<>();
        check(RootsStore.nextId(es).equals("r2"), "first id is r2");
        es.add(entry("r2", "Docs"));
        check(RootsStore.nextId(es).equals("r3"), "next is r3");
        es.add(entry("r4", "Media"));
        check(RootsStore.nextId(es).equals("r3"), "gap r3 reused");
        es.add(entry("r3", "Code"));
        check(RootsStore.nextId(es).equals("r5"), "r5 after r2,r3,r4");

        // Names: trimmed, 1..60 chars.
        check("Docs".equals(RootsStore.checkName("  Docs ")), "name trimmed");
        check(RootsStore.checkName("") == null, "empty name refused");
        check(RootsStore.checkName("   ") == null, "blank name refused");
        check(RootsStore.checkName(null) == null, "null name refused");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 61; i++) sb.append('a');
        check(RootsStore.checkName(sb.toString()) == null, "61 chars refused");
        check(RootsStore.checkName(sb.substring(0, 60)) != null, "60 chars ok");

        // JSON round-trip preserves ids + names.
        List<Map<String, Object>> reg = new ArrayList<>();
        reg.add(entry("r2", "Docs"));
        reg.add(entry("r3", "My Code"));
        String json = RootsStore.toJson(reg);
        List<Map<String, Object>> back = RootsStore.parse(json);
        check(back.size() == 2, "round-trip keeps 2 entries");
        check(Json.str(back.get(0), "id", "").equals("r2"), "round-trip id 1");
        check(Json.str(back.get(1), "name", "").equals("My Code"),
            "round-trip name 2");

        // Corrupt / foreign shapes read as empty or are
        // dropped entry-wise - never an exception.
        check(RootsStore.parse("not json").isEmpty(), "garbage -> empty");
        check(RootsStore.parse("{}").isEmpty(), "object -> empty");
        check(RootsStore.parse("").isEmpty(), "empty -> empty");
        check(RootsStore.parse(null).isEmpty(), "null -> empty");
        List<Map<String, Object>> mixed = RootsStore.parse(
            "[{\"id\":\"bogus\",\"name\":\"X\"},"
            + "{\"id\":\"r7\",\"name\":\"Keep\"},"
            + "{\"id\":\"r8\",\"name\":\"\"}]");
        check(mixed.size() == 1
            && Json.str(mixed.get(0), "id", "").equals("r7"),
            "bad entries dropped, good kept");

        // File round-trip through a temp filesDir.
        File dir = new File("/tmp/mrtest/files");
        dir.mkdirs();
        new File(dir, "mroots.json").delete();
        check(RootsStore.load(dir).isEmpty(), "no file -> empty registry");
        RootsStore.save(dir, reg);
        List<Map<String, Object>> loaded = RootsStore.load(dir);
        check(loaded.size() == 2
            && Json.str(loaded.get(1), "name", "").equals("My Code"),
            "save/load round-trip");
        check(RootsStore.rootDir(dir, "r2")
            .equals(new File(new File(dir, "mroots"), "r2")),
            "root folder derives from the id");
        check(RootsStore.fileIn(dir)
            .equals(new File(dir, "mroots.json")), "registry file name");

        System.out.println("MRTEST: " + ok + " passed, " + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
