import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

const CREDENTIALS_PATH = GLib.build_filenamev([
    GLib.get_home_dir(), '.local', 'share', 'devin', 'credentials.toml',
]);

const DEFAULT_API_ORIGIN = 'https://server.codeium.com';
const DEFAULT_WEBAPP = 'https://app.devin.ai';

function loadContentsAsync(file) {
    return new Promise((resolve, reject) => {
        file.load_contents_async(null, (f, res) => {
            try {
                resolve(f.load_contents_finish(res));
            } catch (e) {
                reject(e);
            }
        });
    });
}

/**
 * Reads the Devin CLI credentials file (read-only, never written).
 * The file is a flat TOML document of `key = "value"` pairs written by the
 * official Devin CLI login; only the fields needed for quota lookup are
 * extracted. Async throughout: shell code must never block on file IO.
 *
 * @returns {Promise<{apiKey: string|null, apiOrigin: string, webappHost: string}>}
 */
export async function readCredentials() {
    const result = {
        apiKey: null,
        apiOrigin: DEFAULT_API_ORIGIN,
        webappHost: DEFAULT_WEBAPP,
    };

    const file = Gio.File.new_for_path(CREDENTIALS_PATH);

    let contents;
    try {
        const [, bytes] = await loadContentsAsync(file);
        contents = new TextDecoder().decode(bytes);
    } catch (e) {
        // A missing file just means the user has no CLI login; anything
        // else is worth a log line.
        if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
            console.error(`devin-usage: failed to read credentials file: ${e.message}`);
        return result;
    }

    const fields = {};
    for (const line of contents.split('\n')) {
        const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*"([^"]*)"\s*$/);
        if (match)
            fields[match[1]] = match[2];
    }

    // The CLI writes the key as windsurf_api_key for historical reasons
    // (Codeium/Windsurf lineage); accept api_key as a fallback shape.
    result.apiKey = fields.windsurf_api_key || fields.api_key || null;

    if (fields.api_server_url)
        result.apiOrigin = fields.api_server_url.replace(/\/+$/, '');

    if (fields.devin_webapp_host) {
        result.webappHost = fields.devin_webapp_host.startsWith('http')
            ? fields.devin_webapp_host
            : `https://${fields.devin_webapp_host}`;
    }

    return result;
}
