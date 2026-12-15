#!/usr/bin/env bash
# Start a nested GNOME Shell session (a window inside the current session)
# for extension development on Wayland. The nested shell scans extensions at
# startup, so anything installed in ~/.local/share/gnome-shell/extensions is
# available inside without touching the real session.
#
#   shell log:    /tmp/nested-shell.log
#   bus address:  /tmp/nested-bus-addr
#   pid:          /tmp/nested-shell.pid
set -uo pipefail

rm -f /tmp/nested-bus-addr /tmp/nested-shell.pid

dbus-run-session -- bash -c '
    echo "$DBUS_SESSION_BUS_ADDRESS" > /tmp/nested-bus-addr
    gnome-shell --devkit > /tmp/nested-shell.log 2>&1 &
    echo $! > /tmp/nested-shell.pid
    wait
' &

echo "Nested shell starting (log: /tmp/nested-shell.log)"
