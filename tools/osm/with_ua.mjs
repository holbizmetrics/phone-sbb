// Node's default client name is refused by the map mirrors; a browser sends its own. Add one for this harness only.
const realFetch = globalThis.fetch;
globalThis.fetch = (url, options = {}) => realFetch(url, { ...options, headers: { ...(options.headers || {}), "User-Agent": "osm-coverage-probe/1.0" }, signal: AbortSignal.timeout(60000) });
