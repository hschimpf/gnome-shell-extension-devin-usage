#!/usr/bin/env bash
# Copy the extension into the user extensions dir and reload it inside the
# nested test shell (started by nested-shell.sh).
#
# gnome-extensions enable is a no-op when the uuid is already in
# enabled-extensions, so the reload removes and re-adds the uuid with a gap
# long enough for the shell's idle change handler to process both steps.
set -euo pipefail

UUID="devin-usage@hds-solutions.net"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../extension" && pwd)"
TARGET="$HOME/.local/share/gnome-shell/extensions/$UUID"

glib-compile-schemas "$SRC/schemas"
mkdir -p "$TARGET"
cp -r "$SRC/." "$TARGET/"

python3 - "$UUID" <<'EOF'
import subprocess, sys, time
uuid = sys.argv[1]

def getlist():
    return eval(subprocess.check_output(
        ['gsettings', 'get', 'org.gnome.shell', 'enabled-extensions'], text=True).strip())

def setlist(items):
    subprocess.run(['gsettings', 'set', 'org.gnome.shell', 'enabled-extensions', str(items)],
                   check=True, capture_output=True)

items = getlist()
if uuid in items:
    setlist([x for x in items if x != uuid])
    time.sleep(3)
setlist([x for x in getlist() if x != uuid] + [uuid])
EOF

echo "Reloaded $UUID in nested shell (watch /tmp/nested-shell.log)"
