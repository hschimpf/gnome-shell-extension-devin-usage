# Development notes

Hard-won facts about developing this extension on GNOME 51 / Wayland.
Read this before iterating.

## Dev loop

```sh
./scripts/nested-shell.sh    # starts a nested test shell in a window
./scripts/reload-nested.sh   # copies files + reloads the extension inside it
```

- The nested shell is `gnome-shell --devkit` inside `dbus-run-session`
  (GNOME 51 removed `--nested`; bare `--wayland` goes display-server mode
  and fails with EBUSY).
- Nested shell log: `/tmp/nested-shell.log` — grep it for
  `devin-usage` after every reload.
- Nested session bus address: `/tmp/nested-bus-addr` — export it as
  `DBUS_SESSION_BUS_ADDRESS` to run `gnome-extensions`/`gdbus` against the
  nested shell instead of the real session.
- Restarting the nested shell is cheap and always works: kill the pid in
  `/tmp/nested-shell.pid` plus `pkill -f mutter-devkit`, then re-run
  `nested-shell.sh`. Prefer this when the extension is in ERROR state.

## Reload machinery quirks (GNOME 51)

- `gnome-extensions enable` is a **no-op if the uuid is already in
  `enabled-extensions`** — it does not reload code.
- `org.gnome.Shell.Extensions.ReloadExtension` exists but answers
  "deprecated and does not work".
- An extension in **ERROR state does not disable/reload cleanly** — remove
  the uuid from `enabled-extensions`, wait ~3 s (the change handler is
  idle-queued; rapid remove+add nets out to no diff), re-add it. When in
  doubt: restart the nested shell.
- `org.gnome.Shell.Eval` requires the shell to be started with
  `--unsafe-mode`; there is no runtime switch. Not available in production
  sessions. (`development-tools` gsettings key does NOT unlock it.)

## Installation quirks

- **Never symlink** the dev tree into `~/.local/share/gnome-shell/extensions`:
  `gnome-extensions install/uninstall` recursively deletes the target and
  follows symlinks — it wiped the source tree once (restored from git).
  Always copy files (`install.sh`/`reload-nested.sh` do this).
- `gnome-extensions install <zip>` is broken in this environment:
  `~/.cache` and `~/.local/share` are different filesystems, and the
  CLI's move/copy fallback fails with `G_IO_ERROR_WOULD_RECURSE`
  ("Can't recursively copy directory"). Copy files manually instead.
- The real session shell scans the extensions dir **only at login** — a
  newly copied extension is invisible until then. Test in the nested shell;
  the real session picks the extension up at the user's next login
  (it is already in `enabled-extensions`).

## API/protocol facts

- Subclassing shell classes (`PanelMenu.Button`, `PopupBaseMenuItem`):
  must use `GObject.registerClass` + the `_init` protocol
  (`super._init(0.0, 'Name')`). Plain ES6 `constructor`/`super()` fails with
  "Tried to construct an object without a GType".
- `St.BoxLayout` has **no `vertical` property in GNOME 51** — use
  `orientation: Clutter.Orientation.VERTICAL`.
- GJS property access needs underscore names or getter methods
  (`message.get_request_headers()`, not `message.requestHeaders`).

## Quota endpoint

`POST {api_server_url}/exa.seat_management_pb.SeatManagementService/GetUserStatus`
with JSON body `{"metadata": {"apiKey": ..., "ideName": "devin", ...}}`,
headers `connect-protocol-version: 1` + JSON content type. Response is
protojson: int64s are strings, zero-valued scalars are omitted — an
exhausted quota window arrives as a reset timestamp with no
`*RemainingPercent` field (= 100% used). Verified live: daily/weekly
remaining percent + reset unix, `overageBalanceMicros` (USD micros),
plan name, billing-cycle start/end.

## Status at last commit (2026-12-15)

Working: credentials reader, API parser (unit-verified in gjs against the
live response shape), formatting helpers, install/nested/reload scripts.

Unverified/in-progress: the extension UI itself. Bugs fixed so far in
nested testing: `_init` protocol, `orientation` vs `vertical` — the fix
for `vertical` is committed **untested**. Next steps when resuming:

1. `./scripts/nested-shell.sh`, watch `/tmp/nested-shell.log` for
   `devin-usage` errors, iterate until state is ENABLED/ACTIVE.
2. Verify the panel pill renders (icon + bars + optional %) — ask the user
   to look at the nested window, or screenshot via the nested bus.
3. Check the menu layout, then alerts (threshold logic is in
   `lib/alerter.js`).
4. Check soup request works from within the shell (network + parse).
