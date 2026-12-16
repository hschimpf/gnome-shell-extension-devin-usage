#!/usr/bin/env bash
# Copy the extension into the ISOLATED nested extensions dir and restart the
# nested test shell so the new code is loaded fresh.
#
# A full restart is the only reliable reload: gnome-extensions enable is a
# no-op when the uuid is already enabled, ReloadExtension is deprecated,
# and ERROR-state extensions don't recover. The nested shell starts in
# ~10s, so this is the iteration loop.
#
# The target dir is /tmp/devin-usage-nested (see nested-shell.sh) — dev
# copies NEVER go to the real user extensions dir.
set -euo pipefail

UUID="devin-usage@hds-solutions.net"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../extension" && pwd)"
NESTED_XDG="/tmp/devin-usage-nested/xdg-data"
TARGET="$NESTED_XDG/gnome-shell/extensions/$UUID"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

glib-compile-schemas "$SRC/schemas"
mkdir -p "$TARGET"
cp -r "$SRC/." "$TARGET/"

# Stop the previous nested shell if any
kill "$(cat /tmp/nested-shell.pid 2>/dev/null)" 2>/dev/null || true
pkill -f "gnome-shell --devkit" 2>/dev/null || true
sleep 1
pkill -9 -f "mutter-devkit" 2>/dev/null || true
sleep 1

"$HERE/nested-shell.sh" >/dev/null 2>&1

# Wait for the shell to come up and the extension to settle
for i in $(seq 1 20); do
    sleep 1
    if grep -q "GNOME Shell started" /tmp/nested-shell.log 2>/dev/null; then
        break
    fi
done

echo "--- extension errors (if any) ---"
grep -A6 "devin-usage" /tmp/nested-shell.log 2>/dev/null | grep -vE "a11y|systemd1" | head -10 || true
echo "--- state ---"
export DBUS_SESSION_BUS_ADDRESS
DBUS_SESSION_BUS_ADDRESS=$(cat /tmp/nested-bus-addr 2>/dev/null) || true
if [ -n "${DBUS_SESSION_BUS_ADDRESS:-}" ]; then
    gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Extensions.GetExtensionErrors "$UUID" 2>/dev/null | head -c 300 || true
    echo
fi
