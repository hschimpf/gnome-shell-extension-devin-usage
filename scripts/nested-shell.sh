#!/usr/bin/env bash
# Start a nested GNOME Shell session (a window inside the current session)
# for extension development on Wayland.
#
# ISOLATION: the nested session runs with its own XDG_DATA_HOME so it scans
# extensions from /tmp/devin-usage-nested — NEVER the real user extensions
# dir. Dev copies therefore cannot corrupt the real session's extension
# state. (A schema/code mismatch in the shared dir crashed gnome-shell
# twice on 2026-12-16, taking the whole session down: a missing schema key
# is process-fatal to the shell, uncatchable from JS.)
#
#   shell log:    /tmp/nested-shell.log
#   bus address:  /tmp/nested-bus-addr
#   pid:          /tmp/nested-shell.pid
set -uo pipefail

NESTED_XDG="/tmp/devin-usage-nested/xdg-data"

rm -f /tmp/nested-bus-addr /tmp/nested-shell.pid
mkdir -p "$NESTED_XDG/gnome-shell/extensions"

dbus-run-session -- bash -c "
    echo \"\$DBUS_SESSION_BUS_ADDRESS\" > /tmp/nested-bus-addr
    export XDG_DATA_HOME='$NESTED_XDG'
    gnome-shell --devkit > /tmp/nested-shell.log 2>&1 &
    echo \$! > /tmp/nested-shell.pid
    wait
" &

echo "Nested shell starting (log: /tmp/nested-shell.log)"
