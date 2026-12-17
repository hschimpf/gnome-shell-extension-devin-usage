import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import Gdk from 'gi://Gdk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const COLOR_KEYS = [
    ['color-safe', 'Safe', 'Usage below both thresholds'],
    ['color-warning', 'Warning', 'Usage past the warning threshold'],
    ['color-critical', 'Critical', 'Usage past the critical threshold'],
    ['color-exhausted', 'Exhausted', 'Quota window fully used'],
];

function rgbaToHex(rgba) {
    const hex = v => Math.round(v * 255).toString(16).padStart(2, '0');
    return `#${hex(rgba.red)}${hex(rgba.green)}${hex(rgba.blue)}`;
}

const POSITION_OPTIONS = ['left', 'center', 'right'];
const POSITION_LABELS = ['Left', 'Center', 'Right'];

const PANEL_BAR_OPTIONS = ['both', 'daily', 'weekly'];
const PANEL_BAR_LABELS = ['Daily and weekly', 'Daily only', 'Weekly only'];
const PERCENT_OPTIONS = ['off', 'daily', 'weekly', 'both'];
const PERCENT_LABELS = ['Hidden', 'Daily', 'Weekly', 'Both'];

export default class DevinUsagePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        const page = new Adw.PreferencesPage({
            title: 'General',
            icon_name: 'preferences-system-symbolic',
        });
        window.add(page);

        // --- Display ----------------------------------------------------
        const displayGroup = new Adw.PreferencesGroup({title: 'Panel'});
        page.add(displayGroup);

        const positionRow = new Adw.ComboRow({
            title: 'Position',
            subtitle: 'Where in the top panel the indicator appears',
            model: new Gtk.StringList({strings: POSITION_LABELS}),
        });
        positionRow.selected = POSITION_OPTIONS.indexOf(settings.get_string('panel-position'));
        positionRow.connect('notify::selected', () => {
            const value = POSITION_OPTIONS[positionRow.selected];
            if (value)
                settings.set_string('panel-position', value);
        });
        displayGroup.add(positionRow);

        const barsRow = new Adw.ComboRow({
            title: 'Quota bars',
            subtitle: 'Which usage windows appear as mini bars in the top panel',
            model: new Gtk.StringList({strings: PANEL_BAR_LABELS}),
        });
        barsRow.selected = PANEL_BAR_OPTIONS.indexOf(settings.get_string('panel-bars'));
        barsRow.connect('notify::selected', () => {
            const value = PANEL_BAR_OPTIONS[barsRow.selected];
            if (value)
                settings.set_string('panel-bars', value);
        });
        displayGroup.add(barsRow);

        const percentRow = new Adw.ComboRow({
            title: 'Percentage text',
            subtitle: 'Quota percentage shown next to the bars in the top panel',
            model: new Gtk.StringList({strings: PERCENT_LABELS}),
        });
        percentRow.selected = PERCENT_OPTIONS.indexOf(settings.get_string('panel-percentage'));
        percentRow.connect('notify::selected', () => {
            const value = PERCENT_OPTIONS[percentRow.selected];
            if (value)
                settings.set_string('panel-percentage', value);
        });
        displayGroup.add(percentRow);

        const refreshRow = new Adw.SpinRow({
            title: 'Refresh interval',
            subtitle: 'Seconds between quota syncs (30–3600)',
            adjustment: new Gtk.Adjustment({
                lower: 30, upper: 3600, step_increment: 30, page_increment: 300,
                value: settings.get_int('refresh-interval'),
            }),
        });
        refreshRow.connect('notify::value', () => {
            settings.set_int('refresh-interval', Math.round(refreshRow.value));
        });
        displayGroup.add(refreshRow);

        // --- Alerts -------------------------------------------------------
        const alertsGroup = new Adw.PreferencesGroup({
            title: 'Usage alerts',
            description: 'Get notified when usage crosses a threshold. Set a threshold to 0 to disable it.',
        });
        page.add(alertsGroup);

        const warnRow = new Adw.SpinRow({
            title: 'Warning at % used',
            adjustment: new Gtk.Adjustment({
                lower: 0, upper: 100, step_increment: 5, page_increment: 10,
                value: settings.get_int('warn-threshold'),
            }),
        });
        warnRow.connect('notify::value', () => {
            settings.set_int('warn-threshold', Math.round(warnRow.value));
        });
        alertsGroup.add(warnRow);

        const criticalRow = new Adw.SpinRow({
            title: 'Critical at % used',
            adjustment: new Gtk.Adjustment({
                lower: 0, upper: 100, step_increment: 5, page_increment: 10,
                value: settings.get_int('critical-threshold'),
            }),
        });
        criticalRow.connect('notify::value', () => {
            settings.set_int('critical-threshold', Math.round(criticalRow.value));
        });
        alertsGroup.add(criticalRow);

        // --- Colors -----------------------------------------------------
        const colorsGroup = new Adw.PreferencesGroup({
            title: 'Colors',
            description: 'Bar and percentage colors per severity level.',
        });
        page.add(colorsGroup);

        for (const [key, title, subtitle] of COLOR_KEYS) {
            const row = new Adw.ActionRow({title, subtitle});
            const button = new Gtk.ColorDialogButton({
                dialog: new Gtk.ColorDialog({with_alpha: false}),
                valign: Gtk.Align.CENTER,
            });
            const initial = new Gdk.RGBA();
            initial.parse(settings.get_string(key));
            button.rgba = initial;
            button.connect('notify::rgba', () => {
                settings.set_string(key, rgbaToHex(button.rgba));
            });
            row.add_suffix(button);
            row.activatable_widget = button;
            colorsGroup.add(row);
        }

        // --- Account ----------------------------------------------------
        const accountGroup = new Adw.PreferencesGroup({
            title: 'Account',
            description: 'By default the extension reuses your Devin CLI login ' +
                '(~/.local/share/devin/credentials.toml), read-only. Only set a key here if you ' +
                'do not use the Devin CLI.',
        });
        page.add(accountGroup);

        const keyRow = new Adw.PasswordEntryRow({title: 'API key override'});
        keyRow.set_text(settings.get_string('api-key'));
        keyRow.connect('notify::text', () => {
            settings.set_string('api-key', keyRow.get_text().trim());
        });
        accountGroup.add(keyRow);
    }
}
