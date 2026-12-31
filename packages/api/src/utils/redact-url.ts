/**
 * URL redaction for log output.
 *
 * Query parameters can carry credentials (tokens, OAuth codes, session ids).
 * Anything written to logs must pass through here so secrets never reach log
 * storage, even if a client mistakenly puts them in the URL.
 */

/** Query parameter names (lowercase) whose values must never appear in logs */
const SENSITIVE_PARAMS = new Set([
  "token",
  "access_token",
  "accesstoken",
  "refresh_token",
  "id_token",
  "sessionid",
  "session_id",
  "code",
  "password",
  "secret",
  "client_secret",
  "api_key",
  "apikey",
  "x-api-key",
  "authorization",
  "auth",
]);

export const REDACTED = "[REDACTED]";

/**
 * Return `path?query` with sensitive parameter values replaced by
 * `[REDACTED]`. Unparseable URLs lose their query string entirely instead
 * of being logged verbatim.
 */
/** Pathname prefix whose next segment is a share-token credential. */
const SHARE_PATH_PREFIX = "/public/share/";

function redactPathname(pathname: string): string {
  if (pathname.startsWith(SHARE_PATH_PREFIX)) {
    const token = pathname.slice(SHARE_PATH_PREFIX.length);
    if (token) {
      return `${SHARE_PATH_PREFIX}${REDACTED}`;
    }
  }
  return pathname;
}

export function sanitizeUrlForLogging(url: string): string {
  try {
    const parsed = new URL(url);
    for (const key of [...parsed.searchParams.keys()]) {
      if (SENSITIVE_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.set(key, REDACTED);
      }
    }
    const search = parsed.search.replaceAll(
      encodeURIComponent(REDACTED),
      REDACTED,
    );
    return `${redactPathname(parsed.pathname)}${search}`;
  } catch {
    return redactPathname(url.split("?")[0]);
  }
}
