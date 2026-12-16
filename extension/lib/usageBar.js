import Clutter from 'gi://Clutter';
import St from 'gi://St';

const MUTED_COLOR = 'rgba(255, 255, 255, 0.25)';

/**
 * A horizontal quota bar: a dim track with a coloured fill whose width is
 * the fraction of quota consumed. 'panel' is a fixed-width mini bar
 * for the top pill; 'menu' expands horizontally inside the dropdown.
 */
export class UsageBar {
    constructor(variant) {
        this._fraction = 0;

        this._fill = new St.Widget({
            style_class: 'du-bar-fill',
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
     * @param {number|null} fraction 0..1 of quota consumed; null = no data
     * @param {string|null} color CSS color for the fill; null falls back to muted
     */
    update(fraction, color) {
        this._fraction = fraction !== null ? Math.max(0, Math.min(1, fraction)) : 0;
        const effective = fraction !== null && color ? color : MUTED_COLOR;
        this._fill.style = `background-color: ${effective};`;

        this._syncFill();
    }

    _syncFill() {
        this._fill.width = Math.round(this._track.width * this._fraction);
    }
}

/**
 * Severity level for a usage-consumed percentage against the configured
 * thresholds.
 */
export function levelForUsage(usedPct, warnAt, criticalAt) {
    if (usedPct >= 100)
        return 'exhausted';
    if (criticalAt > 0 && usedPct >= criticalAt)
        return 'critical';
    if (warnAt > 0 && usedPct >= warnAt)
        return 'warning';
    return 'safe';
}
