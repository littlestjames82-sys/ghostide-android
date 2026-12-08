#!/usr/bin/env python3
"""Stage the Termux QuickJS-NG tree for the GhostIDE APK
(v3.36.0, on-device JavaScript run).

Run AFTER assemble.py and assemble_git.py (assemble.py
rebuilds stage/ from scratch for Python; this adds into
the same stage/lib):
  lib/libqjsbin.so   the qjs interpreter executable
                     (usr/bin/qjs from the quickjs-ng deb)
  lib/libqjs.so      the engine library it links against

qjs's DT_NEEDED closure is just libqjs.so plus system
libraries (libc/libm/libdl), and libqjs.so's SONAME
already ends in .so, so no dynstr renaming is needed;
patch_dynstr is still applied with an empty map for
symmetry with the other assemblers. The closure over
the two staged files is verified before declaring OK.

On-device, IdeServer runs scripts with the staged
interpreter as a child process (LD_LIBRARY_PATH =
nativeLibraryDir), exactly the way the bundled Python
runs: separate process, no bridge, 20 s timeout, capped
output. Engine: QuickJS-NG 0.18.0 (Termux package
quickjs-ng_0.18.0_aarch64.deb, sha256
702934a6aba690583b298e7064cb070cc9e454cc57c4b72e801527
3583c587b9).
"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from assemble import SYSTEM, USR, STAGE, elf_info, patch_dynstr


def main():
    seeds = [USR / "bin/qjs"]

    by_soname = {}
    for p in sorted((USR / "lib").glob("*.so*")):
        target = p.resolve()
        if not target.is_file():
            continue
        _, soname = elf_info(target)
        key = soname or p.name
        if key not in by_soname:
            by_soname[key] = target

    queue = []
    for s in seeds:
        needed, _ = elf_info(s)
        queue.extend(needed)
    reachable = set()
    while queue:
        name = queue.pop(0)
        if name in reachable or name in SYSTEM:
            continue
        reachable.add(name)
        target = by_soname.get(name)
        if target is not None:
            needed, _ = elf_info(target)
            queue.extend(needed)

    def stage_elf(src, dest_name):
        data = patch_dynstr(pathlib.Path(src).read_bytes(), {})
        dest = STAGE / "lib" / dest_name
        if dest.exists():
            if dest.read_bytes() != data:
                print(f"WARNING: {dest_name} already staged with "
                      "different bytes - keeping the existing one")
            return
        dest.write_bytes(data)

    stage_elf(USR / "bin/qjs", "libqjsbin.so")
    for soname in sorted(reachable):
        target = by_soname.get(soname)
        if target is not None:
            stage_elf(target, soname)

    # Closure check over the two files this assembler owns.
    staged_names = {p.name for p in (STAGE / "lib").glob("*")}
    missing = []
    for name in ["libqjsbin.so", "libqjs.so"]:
        needed, _ = elf_info(STAGE / "lib" / name)
        for n in needed:
            if n not in SYSTEM and n not in staged_names:
                missing.append(f"{name} needs {n}")
    if missing:
        print("CLOSURE FAIL:")
        for m in missing:
            print("  " + m)
        return 1
    total = sum((STAGE / "lib" / n).stat().st_size
                for n in ["libqjsbin.so", "libqjs.so"])
    print(f"staged qjs: libqjsbin.so + libqjs.so "
          f"({total} bytes uncompressed)")
    print("closure OK: every non-system dependency is staged")
    return 0


if __name__ == "__main__":
    sys.exit(main())
