import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

const USER_STATUS_PATH = '/exa.seat_management_pb.SeatManagementService/GetUserStatus';
const CLIENT_VERSION = '3000.14.30821';
const HTTP_TIMEOUT_MS = 10000;

/**
 * Parse a protojson scalar that may be a number or a string (int64 fields
 * are serialized as strings in Connect-RPC JSON).
 */
function numericValue(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw))
        return raw;
    if (typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw)))
        return Number(raw);
    return null;
}

/**
 * Quota window semantics of the GetUserStatus endpoint, mirrored from the
 * observed live responses: protojson omits zero-valued scalars, so an
 * exhausted window arrives as a reset timestamp with no remaining percent.
 * A reset without a percentage therefore means 0% remaining (100% used),
 * while a window with neither field is genuinely absent.
 */
function parseWindow(planStatus, remainingField, resetField) {
    const hasReset = planStatus[resetField] !== undefined && planStatus[resetField] !== null;
    const remainingRaw = numericValue(planStatus[remainingField]);

    if (remainingRaw === null && !hasReset)
        return null;

    const remainingPct = remainingRaw !== null ? Math.round(remainingRaw) : 0;
    const resetUnix = numericValue(planStatus[resetField]);

    return {
        usedPct: Math.max(0, Math.min(100, 100 - remainingPct)),
        resetsAt: resetUnix !== null ? new Date(resetUnix * 1000) : null,
    };
}

/**
 * Project the parts of the GetUserStatus response the extension displays.
 */
export function parseUserStatus(jsonText) {
    const root = JSON.parse(jsonText);
    const planStatus = root?.userStatus?.planStatus;
    if (!planStatus || typeof planStatus !== 'object')
        throw new Error('response omitted planStatus');

    const daily = parseWindow(planStatus, 'dailyQuotaRemainingPercent', 'dailyQuotaResetAtUnix');
    const weekly = parseWindow(planStatus, 'weeklyQuotaRemainingPercent', 'weeklyQuotaResetAtUnix');

    if (!daily && !weekly)
        throw new Error('response contained no recognized quota fields');

    const overageMicros = numericValue(planStatus.overageBalanceMicros);
    const planInfo = planStatus.planInfo ?? {};

    return {
        daily,
        weekly,
        overageDollars: overageMicros !== null ? overageMicros / 1e6 : null,
        planName: typeof planInfo.planName === 'string' ? planInfo.planName : null,
        accountDisplayName: typeof planInfo.devinInfo?.accountDisplayName === 'string'
            ? planInfo.devinInfo.accountDisplayName
            : null,
        planStart: typeof planStatus.planStart === 'string' ? new Date(planStatus.planStart) : null,
        planEnd: typeof planStatus.planEnd === 'string' ? new Date(planStatus.planEnd) : null,
        fetchedAt: new Date(),
    };
}

/**
 * Client for the seat-management quota endpoint. The CLI key travels only in
 * the request body to the account's own API origin (the same host the Devin
 * CLI authenticates with), never to a redirect target: 3xx responses are
 * treated as errors instead of being followed.
 */
export class UsageClient {
    constructor() {
        this._session = new Soup.Session({timeout: HTTP_TIMEOUT_MS / 1000});
    }

    /**
     * @param {{apiKey: string, apiOrigin: string}} credentials
     * @param {Gio.Cancellable|null} cancellable
     * @returns {Promise<object>} parsed status from parseUserStatus
     */
    async fetchUsage(credentials, cancellable = null) {
        const url = `${credentials.apiOrigin}${USER_STATUS_PATH}`;
        const message = Soup.Message.new('POST', url);
        const headers = message.get_request_headers();
        headers.append('accept', 'application/json');
        headers.append('connect-protocol-version', '1');

        const body = JSON.stringify({
            metadata: {
                apiKey: credentials.apiKey,
                ideName: 'devin',
                ideVersion: CLIENT_VERSION,
                extensionVersion: CLIENT_VERSION,
                locale: 'en',
            },
        });
        message.set_request_body_from_bytes(
            'application/json',
            new GLib.Bytes(new TextEncoder().encode(body)),
        );

        const bytes = await new Promise((resolve, reject) => {
            this._session.send_and_read_async(
                message, GLib.PRIORITY_DEFAULT, cancellable,
                (session, result) => {
                    try {
                        resolve(session.send_and_read_finish(result));
                    } catch (e) {
                        reject(e);
                    }
                });
        });

        const status = message.get_status();
        if (status < 200 || status >= 300) {
            // Never copy the response body into the error: a rejection from a
            // key-bearing endpoint may echo account details.
            throw new Error(`quota endpoint returned HTTP ${status}`);
        }

        return parseUserStatus(new TextDecoder().decode(bytes.get_data()));
    }
}
