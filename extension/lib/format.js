const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n) {
    return n.toString().padStart(2, '0');
}

/** "16:40" in 24h local time */
export function formatClock(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** "Dec 20" / "Dec 20, 15:33" */
export function formatDate(date, withTime = false) {
    const base = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
    return withTime ? `${base}, ${formatClock(date)}` : base;
}

/**
 * Human countdown to a reset instant: "in 42m", "in 7h 32m", "in 4d 2h".
 * Returns null when the instant is missing or already in the past.
 */
export function formatCountdown(target, now = new Date()) {
    if (!target)
        return null;
    const diffMs = target.getTime() - now.getTime();
    if (diffMs <= 0)
        return null;

    const totalMinutes = Math.floor(diffMs / 60000);
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;

    if (days > 0)
        return `in ${days}d ${hours}h`;
    if (hours > 0)
        return `in ${hours}h ${minutes}m`;
    return `in ${Math.max(1, minutes)}m`;
}

/** Reset line helper: countdown plus absolute clock, e.g. "in 4d 2h (Dec 20, 15:33)" */
export function formatReset(target, now = new Date()) {
    const countdown = formatCountdown(target, now);
    if (!countdown)
        return 'resetting soon';
    const sameDay = target.toDateString() === now.toDateString();
    const absolute = sameDay ? formatClock(target) : formatDate(target, true);
    return `${countdown} (${absolute})`;
}

/** "Nov 18 – Dec 18" */
export function formatBillingCycle(start, end) {
    if (!start || !end)
        return null;
    return `${formatDate(start)} – ${formatDate(end)}`;
}

/** Micro-dollars to "$10.51" */
export function formatDollars(dollars) {
    if (dollars === null || dollars === undefined)
        return null;
    return `$${dollars.toFixed(2)}`;
}
