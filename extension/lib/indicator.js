import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {UsageBar, levelForUsage} from './usageBar.js';
import * as Format from './format.js';

/**
 * The panel indicator: a compact pill with the Devin icon, one or two mini
 * quota bars and an optional percentage label, plus a dropdown menu with the
 * detailed quota windows, overage balance and billing cycle.
 *
 * Wrapped in GObject.registerClass: plain ES6 subclassing of the shell's
 * registered classes fails to produce a GType at construction time.
 */
export const DevinIndicator = GObject.registerClass(
class DevinIndicator extends PanelMenu.Button {
    /**
     * @param {object} extension the Extension instance (path, openPreferences)
     * @param {Gio.Settings} settings extension settings
     * @param {object} callbacks {onMenuOpen, onRefresh, webappUrl}
     */
    _init(extension, settings, callbacks) {
        super._init(0.0, 'Devin Usage');

        this._extension = extension;
        this._settings = settings;
        this._callbacks = callbacks;
        this._snapshot = null;
        this._syncError = null;
        this._hasCredentials = true;

        // --- Panel pill -------------------------------------------------
        this._pill = new St.BoxLayout({
            style_class: 'du-pill',
            y_align: Clutter.ActorAlign.CENTER,
        });

        // Icon and mini bars form one tight visual unit inside the pill
        this._meterBox = new St.BoxLayout({
            style_class: 'du-pill-meter',
            y_align: Clutter.ActorAlign.CENTER,
        });
        const iconFile = Gio.File.new_for_path(`${extension.path}/devin-symbolic.svg`);
        this._meterBox.add_child(new St.Icon({
            gicon: new Gio.FileIcon({file: iconFile}),
            style_class: 'du-pill-icon system-status-icon',
        }));

        this._barsBox = new St.BoxLayout({
            style_class: 'du-panel-bars',
            orientation: Clutter.Orientation.VERTICAL,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._dailyPanelBar = new UsageBar('panel');
        this._weeklyPanelBar = new UsageBar('panel');
        this._meterBox.add_child(this._barsBox);
        this._pill.add_child(this._meterBox);

        this._percentLabel = new St.Label({
            style_class: 'du-panel-percent',
            y_align: Clutter.ActorAlign.CENTER,
            text: '',
        });
        this._pill.add_child(this._percentLabel);

        this.add_child(this._pill);

        this.menu.connect('open-state-changed', (menu, isOpen) => {
            if (isOpen) {
                this._rebuildMenu();
                this._callbacks.onMenuOpen();
            }
        });

        this._layoutPanel();
        this._syncPanel();
        this._rebuildMenu();
    }

    /** Re-render after panel display settings changed. */
    updateDisplaySettings() {
        this._layoutPanel();
        this._syncPanel();
    }

    /**
     * @param {object|null} snapshot parsed quota snapshot, null when unknown
     * @param {{syncError?: string|null, hasCredentials?: boolean}} meta
     */
    setSnapshot(snapshot, meta = {}) {
        this._snapshot = snapshot;
        this._syncError = meta.syncError ?? null;
        this._hasCredentials = meta.hasCredentials ?? true;
        this._syncPanel();
        this._rebuildMenu();
    }

    /** Configured CSS color for a quota window, or null without data. */
    _colorForWindow(window) {
        if (!window)
            return null;
        const warnAt = this._settings.get_int('warn-threshold');
        const criticalAt = this._settings.get_int('critical-threshold');
        const level = levelForUsage(window.usedPct, warnAt, criticalAt);
        return this._settings.get_string(`color-${level}`);
    }

    // --- Panel -----------------------------------------------------------

    _layoutPanel() {
        this._barsBox.remove_all_children();
        const bars = this._settings.get_string('panel-bars');
        if (bars === 'daily' || bars === 'both')
            this._barsBox.add_child(this._dailyPanelBar.actor);
        if (bars === 'weekly' || bars === 'both')
            this._barsBox.add_child(this._weeklyPanelBar.actor);
    }

    _syncPanel() {
        const syncBar = (bar, window) => {
            if (!window) {
                bar.update(null);
                return;
            }
            bar.update(window.usedPct / 100, this._colorForWindow(window));
        };

        syncBar(this._dailyPanelBar, this._snapshot?.daily ?? null);
        syncBar(this._weeklyPanelBar, this._snapshot?.weekly ?? null);

        const pctSource = this._settings.get_string('panel-percentage');
        const daily = this._snapshot?.daily ?? null;
        const weekly = this._snapshot?.weekly ?? null;

        let text = null;
        if (pctSource === 'daily' && daily)
            text = `${daily.usedPct}%`;
        else if (pctSource === 'weekly' && weekly)
            text = `${weekly.usedPct}%`;
        else if (pctSource === 'both' && daily && weekly)
            text = `${daily.usedPct}% / ${weekly.usedPct}%`;

        if (pctSource === 'off') {
            this._percentLabel.visible = false;
            this._percentLabel.text = '';
        } else if (text !== null) {
            this._percentLabel.visible = true;
            this._percentLabel.text = text;
        } else {
            // Configured but no data yet: show the loading placeholder only
            // while there is no snapshot at all.
            this._percentLabel.visible = this._snapshot === null;
            this._percentLabel.text = this._percentLabel.visible ? '…' : '';
        }
    }

    // --- Menu ------------------------------------------------------------

    _rebuildMenu() {
        this.menu.removeAll();

        const tier = this._snapshot?.planName ?? null;
        this._addTitleRow(tier);
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        if (!this._hasCredentials) {
            this._addMessageRow(
                'No Devin login found',
                'Run “devin auth login” in a terminal, or set an API key in the preferences.',
            );
        } else if (!this._snapshot) {
            this._addMessageRow(
                this._syncError ? 'Sync failed' : 'Waiting for quota data…',
                this._syncError ?? '',
            );
        } else {
            this._addWindowSection('Daily', this._snapshot.daily);
            this._addWindowSection('Weekly', this._snapshot.weekly);

            const rows = [];
            if (this._snapshot.overageDollars !== null)
                rows.push(['Overage balance', Format.formatDollars(this._snapshot.overageDollars)]);
            const cycle = Format.formatBillingCycle(this._snapshot.planStart, this._snapshot.planEnd);
            if (cycle)
                rows.push(['Billing cycle', cycle]);

            if (rows.length > 0) {
                this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
                for (const [label, value] of rows)
                    this._addInfoRow(label, value);
            }

            if (this._syncError) {
                this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
                this._addMessageRow('Sync failed — showing last data', this._syncError, true);
            }
        }

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._addFooterRow();
    }

    _addTitleRow(tier) {
        const {item, box} = this._menuRow();
        box.add_child(new St.Label({text: 'Devin Usage', style_class: 'du-menu-title'}));
        box.add_child(new St.Widget({x_expand: true}));
        if (tier) {
            box.add_child(new St.Label({
                text: tier,
                style_class: 'du-menu-tier',
                y_align: Clutter.ActorAlign.CENTER,
            }));
        }
        this.menu.addMenuItem(item);
    }

    _addWindowSection(label, window) {
        // One tightly-stacked item: title row, usage bar, reset caption
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false});
        const block = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'du-menu-bar-block',
            x_expand: true,
        });

        const headBox = new St.BoxLayout({style_class: 'du-menu-row', x_expand: true});
        headBox.add_child(new St.Label({text: label, style_class: 'du-menu-window-label'}));
        headBox.add_child(new St.Widget({x_expand: true}));

        const color = this._colorForWindow(window);
        if (window) {
            headBox.add_child(new St.Label({
                text: `${window.usedPct}% used`,
                style_class: 'du-menu-remaining',
                style: `color: ${color};`,
            }));
        }
        block.add_child(headBox);

        if (!window) {
            block.add_child(new St.Label({text: 'no data', style_class: 'du-menu-dim'}));
            item.add_child(block);
            this.menu.addMenuItem(item);
            return;
        }

        const bar = new UsageBar('menu');
        bar.update(window.usedPct / 100, color);
        block.add_child(bar.actor);

        const resetBox = new St.BoxLayout({x_expand: true});
        resetBox.add_child(new St.Widget({x_expand: true}));
        resetBox.add_child(new St.Label({
            text: `resets ${Format.formatReset(window.resetsAt)}`,
            style_class: 'du-menu-dim',
        }));
        block.add_child(resetBox);

        item.add_child(block);
        this.menu.addMenuItem(item);
    }

    _addInfoRow(label, value) {
        const {item, box} = this._menuRow();
        box.add_child(new St.Label({text: label, style_class: 'du-menu-dim'}));
        box.add_child(new St.Widget({x_expand: true}));
        box.add_child(new St.Label({text: value, style_class: 'du-menu-value'}));
        this.menu.addMenuItem(item);
    }

    _addMessageRow(title, subtitle, isError = false) {
        const {item, box} = this._menuRow();
        const column = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
        column.add_child(new St.Label({
            text: title,
            style_class: isError ? 'du-menu-error' : 'du-menu-window-label',
        }));
        if (subtitle) {
            const sub = new St.Label({text: subtitle, style_class: 'du-menu-dim'});
            sub.clutter_text.line_wrap = true;
            column.add_child(sub);
        }
        box.add_child(column);
        this.menu.addMenuItem(item);
    }

    _addFooterRow() {
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false});
        const box = new St.BoxLayout({style_class: 'du-menu-footer', x_expand: true});

        const updated = this._snapshot?.fetchedAt
            ? `Updated ${Format.formatClock(this._snapshot.fetchedAt)}`
            : '';
        box.add_child(new St.Label({
            text: updated,
            style_class: 'du-menu-dim',
            y_align: Clutter.ActorAlign.CENTER,
        }));
        box.add_child(new St.Widget({x_expand: true}));

        box.add_child(this._iconButton('view-refresh-symbolic', () => this._callbacks.onRefresh()));
        box.add_child(this._iconButton('emblem-system-symbolic', () => {
            this.menu.close();
            this._extension.openPreferences();
        }));

        item.add_child(box);
        this.menu.addMenuItem(item);
    }

    _iconButton(iconName, onClicked) {
        const button = new St.Button({
            style_class: 'du-menu-icon-button',
            can_focus: true,
            child: new St.Icon({icon_name: iconName, style_class: 'du-icon-small'}),
        });
        button.connect('clicked', onClicked);
        return button;
    }

    _menuRow() {
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false});
        const box = new St.BoxLayout({style_class: 'du-menu-row', x_expand: true});
        item.add_child(box);
        return {item, box};
    }
});
