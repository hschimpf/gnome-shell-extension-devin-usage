#!/usr/bin/env bash
# Symlink the extension into the user's extensions directory so live edits
# are picked up on every disable/enable cycle, compile the schemas, and
# enable the extension.
set -euo pipefail

UUID="devin-usage@hds-solutions.net"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../extension" && pwd)"
TARGET="$HOME/.local/share/gnome-shell/extensions/$UUID"

glib-compile-schemas "$SRC/schemas"

mkdir -p "$(dirname "$TARGET")"
ln -sfn "$SRC" "$TARGET"

gnome-extensions enable "$UUID" 2>/dev/null || true

echo "Installed $UUID -> $SRC"
echo "Reload the shell to activate: on Wayland use 'gnome-extensions disable/enable',"
echo "or log out and back in."
