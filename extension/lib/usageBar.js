import Clutter from 'gi://Clutter';
import St from 'gi://St';

const COLOR_CLASSES = ['du-safe', 'du-warning', 'du-critical', 'du-exhausted', 'du-muted'];

/**
 * A horizontal quota bar: a dim track with a coloured fill whose width is
 * the fraction of quota still remaining. 'panel' is a fixed-width mini bar
 * for the top pill; 'menu' expands horizontally inside the dropdown.
 */
export class UsageBar {
    constructor(variant) {
        this._fraction = 0;
        this._colorClass = 'du-muted';

        this._fill = new St.Widget({
            style_class: 'du-bar-fill du-muted',
            y_expand: true,
            x_align: Clutter.ActorAlign.START,
        });

        this._track = new St.BoxLayout({
            style_class: `du-bar-track du-${variant}-bar-track`,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: variant === 'menu',
        });
        this._fill.style_class += variant === 'menu' ? ' du-menu-bar-fill' : '';
        this._track.add_child(this._fill);
        this._track.add_child(new St.Widget({x_expand: true}));

        this._track.connect('notify::width', () => this._syncFill());
        this.actor = this._track;
    }

    /**
     * @param {number|null} fraction 0..1 of quota remaining; null = no data
     * @param {string} colorClass one of du-safe/du-warning/du-critical/du-exhausted
     */
    update(fraction, colorClass) {
        this._fraction = fraction !== null ? Math.max(0, Math.min(1, fraction)) : 0;
        this._colorClass = fraction !== null ? colorClass : 'du-muted';

        for (const cls of COLOR_CLASSES)
            this._fill.remove_style_class_name(cls);
        this._fill.add_style_class_name(this._colorClass);

        this._syncFill();
    }

    _syncFill() {
        this._fill.width = Math.round(this._track.width * this._fraction);
    }
}

/**
 * Severity colour for a usage-consumed percentage against the configured
 * thresholds.
 */
export function colorForUsage(usedPct, warnAt, criticalAt) {
    if (usedPct >= 100)
        return 'du-exhausted';
    if (criticalAt > 0 && usedPct >= criticalAt)
        return 'du-critical';
    if (warnAt > 0 && usedPct >= warnAt)
        return 'du-warning';
    return 'du-safe';
}
