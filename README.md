# Devin Usage

A GNOME Shell extension that tracks your [Devin](https://devin.ai) quota usage
from the top panel: a compact pill with one or two mini bars plus an optional
percentage label, and a dropdown with the full picture — daily and weekly
quota, reset countdowns, overage balance and billing cycle — with desktop
alerts when usage crosses configurable thresholds.

## How it works

The extension reuses your existing **Devin CLI login**
(`~/.local/share/devin/credentials.toml`, read-only — it never writes or copies
the key anywhere) and polls the same seat-management endpoint the Devin CLI
itself authenticates against. The key travels only in the request body to your
account's own API origin; redirect responses are treated as errors and never
followed. If you don't use the Devin CLI, you can paste an API key in the
preferences instead.

Reported data comes from the `GetUserStatus` quota endpoint:

- daily / weekly quota remaining + reset time
- overage balance
- plan name and billing-cycle dates

## Install (development)

```sh
./scripts/install.sh
```

This symlinks `extension/` into
`~/.local/share/gnome-shell/extensions/devin-usage@hds-solutions.net`, compiles
the settings schema and enables the extension. On Wayland, reload the code
after edits with:

```sh
gnome-extensions disable devin-usage@hds-solutions.net
gnome-extensions enable devin-usage@hds-solutions.net
```

## Settings

| Key | Default | What it does |
| --- | --- | --- |
| `panel-bars` | `both` | Which quota windows show as panel bars: `both`, `daily` or `weekly` |
| `panel-percentage` | `daily` | Percentage label in the panel: `daily`, `weekly` or `off` |
| `refresh-interval` | `300` | Seconds between quota syncs (30–3600) |
| `warn-threshold` | `80` | Alert when a window's usage reaches this % (0 disables) |
| `critical-threshold` | `95` | Critical alert threshold in % used (0 disables) |
| `api-key` | *(empty)* | API key override; empty = use Devin CLI credentials |

## Notes

- Supported shells: GNOME 45–51.
- Bars show the quota **remaining**, coloured green → amber → red as usage
  crosses the alert thresholds.
- The Devin logo in `extension/devin-symbolic.svg` originates from
  [ai-usagebar](https://github.com/akitaonrails/ai-usagebar) (MIT). Devin is a
  trademark of Cognition AI; this extension is not affiliated with or endorsed
  by Cognition.
