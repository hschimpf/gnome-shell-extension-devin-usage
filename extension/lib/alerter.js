import {formatReset} from './format.js';

/**
 * Fires desktop notifications when a quota window's consumption crosses the
 * configured thresholds. Alerts are keyed by the window's reset instant, so
 * each level fires once per quota window and re-arms automatically after the
 * reset. State lives in memory only: a shell restart may repeat an alert.
 */
export class UsageAlerter {
    /**
     * @param {(title: string, body: string, level: string) => void} notifyFn
     */
    constructor(notifyFn) {
        this._notify = notifyFn;
        this._fired = new Map(); // `${window}:${resetUnix}` -> highest level fired
    }

    /**
     * @param {object} snapshot parsed usage snapshot
     * @param {{warnAt: number, criticalAt: number}} thresholds percent used,
     *        0 disables that level
     */
    check(snapshot, {warnAt, criticalAt}) {
        for (const [name, window] of [['daily', snapshot.daily], ['weekly', snapshot.weekly]]) {
            if (!window)
                continue;

            const key = `${name}:${window.resetsAt ? window.resetsAt.getTime() : 'none'}`;
            const level = this._levelFor(window.usedPct, warnAt, criticalAt);
            if (!level)
                continue;

            const fired = this._fired.get(key);
            if (fired && LEVEL_RANK[fired] >= LEVEL_RANK[level])
                continue;

            this._fired.set(key, level);
            const [title, body] = this._message(name, level, window, snapshot);
            this._notify(title, body, level);
        }
    }

    _levelFor(usedPct, warnAt, criticalAt) {
        if (usedPct >= 100)
            return 'exhausted';
        if (criticalAt > 0 && usedPct >= criticalAt)
            return 'critical';
        if (warnAt > 0 && usedPct >= warnAt)
            return 'warn';
        return null;
    }

    _message(name, level, window, snapshot) {
        const label = name === 'daily' ? 'Daily' : 'Weekly';
        const remaining = 100 - window.usedPct;

        if (level === 'exhausted') {
            const overage = snapshot.overageDollars !== null
                ? ` — usage now draws on your $${snapshot.overageDollars.toFixed(2)} overage balance`
                : '';
            return [
                `Devin ${label.toLowerCase()} quota exhausted`,
                `Your ${label.toLowerCase()} quota is fully used${overage}.`,
            ];
        }

        return [
            `Devin ${label.toLowerCase()} quota at ${window.usedPct}%`,
            `${remaining}% of your ${label.toLowerCase()} quota is left` +
                (window.resetsAt ? ` — resets ${formatReset(window.resetsAt)}` : '') + '.',
        ];
    }
}

const LEVEL_RANK = {warn: 1, critical: 2, exhausted: 3};
