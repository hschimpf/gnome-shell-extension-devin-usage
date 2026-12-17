import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {UsageClient} from './lib/api.js';
import {readCredentials} from './lib/credentials.js';
import {DevinIndicator} from './lib/indicator.js';
import {UsageAlerter} from './lib/alerter.js';

// Manual refresh is always allowed, but the menu-open auto refresh backs off
// so flipping the menu open and closed cannot hammer the quota endpoint.
const MENU_OPEN_MIN_REFETCH_MS = 60 * 1000;

export default class DevinUsageExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._client = new UsageClient();
        this._cancellable = new Gio.Cancellable();
        this._timerId = 0;
        this._refreshing = null;
        this._lastFetchEndedAt = 0;
        this._settingsSignals = [];

        this._notificationSource = new MessageTray.Source({title: 'Devin Usage'});
        Main.messageTray.add(this._notificationSource);

        this._alerter = new UsageAlerter((title, body, level) => {
            const notification = new MessageTray.Notification({
                source: this._notificationSource,
                title,
                body,
            });
            // Warnings stay ordinary banners, but a quota nearing or at
            // exhaustion deserves a sticky critical banner that interrupts
            // even when notification banners are muted (Do Not Disturb).
            if (level === 'critical' || level === 'exhausted')
                notification.urgency = MessageTray.Urgency.CRITICAL;
            this._notificationSource.addNotification(notification);
        });

        this._indicator = new DevinIndicator(this._extensionInterface(), this._settings, {
            onMenuOpen: () => this._onMenuOpen(),
            onRefresh: () => this._refresh(),
        });
        Main.panel.addToStatusArea(this.uuid, this._indicator, 0, this._settings.get_string('panel-position'));

        for (const key of ['panel-bars', 'panel-percentage', 'warn-threshold', 'critical-threshold',
                           'color-safe', 'color-warning', 'color-critical', 'color-exhausted']) {
            this._settingsSignals.push(
                this._settings.connect(`changed::${key}`, () => {
                    this._indicator.updateDisplaySettings();
                    // Repaint with the data already at hand; no network needed
                    this._repaint();
                }),
            );
        }
        this._settingsSignals.push(
            this._settings.connect('changed::refresh-interval', () => this._restartTimer()),
        );
        this._settingsSignals.push(
            this._settings.connect('changed::panel-position', () => this._recreateIndicator()),
        );

        this._refresh();
        this._restartTimer();
    }

    disable() {
        if (this._timerId) {
            GLib.Source.remove(this._timerId);
            this._timerId = 0;
        }
        this._cancellable?.cancel();
        this._cancellable = null;

        for (const id of this._settingsSignals)
            this._settings.disconnect(id);
        this._settingsSignals = [];

        this._indicator?.destroy();
        this._indicator = null;
        this._notificationSource?.destroy();
        this._notificationSource = null;
        this._settings = null;
        this._client = null;
        this._alerter = null;
        this._snapshot = null;
    }

    _extensionInterface() {
        return {
            path: this.path,
            openPreferences: () => this.openPreferences(),
        };
    }

    _restartTimer() {
        if (this._timerId)
            GLib.Source.remove(this._timerId);
        const interval = Math.max(30, this._settings.get_int('refresh-interval'));
        this._timerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, interval, () => {
            this._refresh();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _onMenuOpen() {
        const stale = Date.now() - this._lastFetchEndedAt > MENU_OPEN_MIN_REFETCH_MS;
        if (stale && !this._refreshing)
            this._refresh();
    }

    /** Rebuild the indicator so it lands in the configured panel box. */
    _recreateIndicator() {
        this._indicator?.destroy();
        this._indicator = new DevinIndicator(this._extensionInterface(), this._settings, {
            onMenuOpen: () => this._onMenuOpen(),
            onRefresh: () => this._refresh(),
        });
        Main.panel.addToStatusArea(this.uuid, this._indicator, 0, this._settings.get_string('panel-position'));
        this._repaint();
    }

    _repaint() {
        this._indicator?.setSnapshot(this._snapshot ?? null, {
            syncError: this._syncError ?? null,
            hasCredentials: this._hasCredentials ?? true,
        });
    }

    async _refresh() {
        if (this._refreshing)
            return this._refreshing;

        this._refreshing = this._doRefresh().finally(() => {
            this._refreshing = null;
            this._lastFetchEndedAt = Date.now();
        });
        return this._refreshing;
    }

    async _doRefresh() {
        const overrideKey = this._settings.get_string('api-key');
        const credentials = await readCredentials();
        if (overrideKey)
            credentials.apiKey = overrideKey;

        if (!credentials.apiKey) {
            this._snapshot = null;
            this._syncError = null;
            this._hasCredentials = false;
            this._repaint();
            return;
        }
        this._hasCredentials = true;

        try {
            const snapshot = await this._client.fetchUsage(credentials, this._cancellable);
            this._snapshot = snapshot;
            this._syncError = null;
            this._repaint();
            this._alerter.check(snapshot, {
                warnAt: this._settings.get_int('warn-threshold'),
                criticalAt: this._settings.get_int('critical-threshold'),
            });
        } catch (e) {
            if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                return;
            console.error(`devin-usage: quota sync failed: ${e.message}`);
            this._syncError = e.message;
            this._repaint();
        }
    }
}
