"""Build vassal/CampaignStaffLink.vmdx, the VASSAL plugin that lets the app move counters, from vassal/campaignstaff/Link.java.

    python tools/build_vassal_link.py ["C:/Program Files/VASSAL-3.8.4"]

It needs VASSAL but no Java kit: VASSAL brings Java and a small compiler with it.
"""
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "vassal" / "CampaignStaffLink.vmdx"
VERSION = "2.0"
COMPILE = """import java.io.*; import java.util.*;
public class Compile { public static void main(String[] a) throws Exception {
  org.codehaus.janino.SimpleCompiler c = new org.codehaus.janino.SimpleCompiler(); c.setParentClassLoader(Compile.class.getClassLoader()); c.setSourceVersion(8); c.setTargetVersion(8); c.cookFile(new File(a[0]));
  for (Iterator i = c.getBytecodes().entrySet().iterator(); i.hasNext();) { Map.Entry e = (Map.Entry) i.next(); FileOutputStream o = new FileOutputStream(new File(a[1], e.getKey() + ".class")); o.write((byte[]) e.getValue()); o.close(); } } }
"""
MODULE = "Campaign for North Africa"
BUILD = f"""<?xml version="1.0" encoding="UTF-8"?>
<VASSAL.build.module.ModuleExtension anyModule="true" description="Link to Campaign Staff" extensionId="cstaff" module="{MODULE}" moduleVersion="2.1.0" nextPieceSlotId="0" vassalVersion="3.7.15" version="{VERSION}">
  <VASSAL.build.module.ExtensionElement target=""><campaignstaff.Link/></VASSAL.build.module.ExtensionElement>
</VASSAL.build.module.ModuleExtension>
"""
DATA = f"""<?xml version="1.0" encoding="UTF-8"?>
<data version="1"><version>{VERSION}</version><VassalVersion>3.7.15</VassalVersion><description>Link to Campaign Staff</description><module>{MODULE}</module><moduleVersion>2.1.0</moduleVersion></data>
"""


def main():
    homes = [Path(a) for a in sys.argv[1:]] or sorted(Path("C:/Program Files").glob("VASSAL*"), reverse=True)
    home = next((h for h in homes if (h / "lib" / "Vengine.jar").exists()), None)
    if not home:
        sys.exit("VASSAL was not found. Give its folder.")
    with tempfile.TemporaryDirectory() as tmp:
        tool = Path(tmp) / "Compile.java"
        tool.write_text(COMPILE, encoding="utf-8")
        classes = Path(tmp) / "classes"
        classes.mkdir()
        run = subprocess.run([str(home / "jre/bin/java"), "-cp", str(home / "lib" / "*"), "org.codehaus.janino.SimpleCompiler", str(tool), "Compile",
                              str(ROOT / "vassal/campaignstaff/Link.java"), str(classes)], capture_output=True, text=True)
        found = sorted(classes.glob("*.class"))
        if run.returncode or not found:
            sys.exit(run.stderr or "Nothing was compiled")
        with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
            put = lambda name, data: z.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), data)      # a fixed date: the same source gives the same file
            put("buildFile.xml", BUILD)
            put("extensiondata", DATA)
            for f in found:
                put(f.name.replace(".", "/", f.name.count(".") - 1), f.read_bytes())
    print(f"{OUT.relative_to(ROOT)}: {len(found)} classes, {OUT.stat().st_size} bytes, with {home.name}")


main()
