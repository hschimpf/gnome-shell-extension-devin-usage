#!/usr/bin/env bash
# Copy the extension into the user's extensions directory, compile the
# schemas, and enable it.
#
# NOTE: files are copied, never symlinked. gnome-extensions install/uninstall
# deletes the target directory recursively and follows symlinks while doing
# so, which would wipe the source tree if it were symlinked.
set -euo pipefail

UUID="devin-usage@hds-solutions.net"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../extension" && pwd)"
TARGET="$HOME/.local/share/gnome-shell/extensions/$UUID"

glib-compile-schemas "$SRC/schemas"

mkdir -p "$TARGET"
# Copy content (not the directory itself) so repeated runs just refresh files
cp -r "$SRC/." "$TARGET/"

if gnome-extensions info "$UUID" &>/dev/null; then
    gnome-extensions disable "$UUID" 2>/dev/null || true
    gnome-extensions enable "$UUID"
    echo "Installed and reloaded $UUID"
else
    echo "Files copied to $TARGET"
    echo "GNOME Shell has not registered the extension yet this session."
    echo "Install once from a zip to register it:"
    echo "  cd $SRC && zip -qr /tmp/$UUID.zip . && gnome-extensions install /tmp/$UUID.zip && gnome-extensions enable $UUID"
fi
