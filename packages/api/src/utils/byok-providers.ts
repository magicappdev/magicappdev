import {
  getByokBaseUrl,
  SUPPORTED_BYOK_PROVIDERS,
  type SupportedByokProvider,
} from "@magicappdev/shared/constants";

export { SUPPORTED_BYOK_PROVIDERS, type SupportedByokProvider };

/** Normalize a user-supplied provider name (`OpenRouter` -> `openrouter`). */
export function normalizeByokProvider(
  provider: string | undefined | null,
): string {
  return (provider ?? "").trim().toLowerCase();
}

export function isSupportedByokProvider(
  provider: string,
): provider is SupportedByokProvider {
  return (SUPPORTED_BYOK_PROVIDERS as readonly string[]).includes(provider);
}

/**
 * Validate a stored or user-supplied BYOK base URL.
 *
 * HTTPS is required, except for loopback hosts used in local development
 * and tests. Returns the URL without a trailing slash, or `null` when the
 * value is not an acceptable absolute URL.
 */
export function normalizeByokBaseUrl(
  value: string | undefined | null,
): string | null {
  const trimmed = (value ?? "").trim();
  if (!trimmed) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  const isLoopback =
    parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (
    parsed.protocol === "https:" ||
    (parsed.protocol === "http:" && isLoopback)
  ) {
    return trimmed.replace(/\/+$/, "");
  }
  return null;
}

/** Resolve the endpoint to call: stored base URL wins, then the registry. */
export function resolveByokBaseUrl(
  provider: string,
  storedBaseUrl?: string | null,
): string {
  const normalized = normalizeByokBaseUrl(storedBaseUrl);
  if (normalized) {
    return normalized;
  }
  return (
    getByokBaseUrl(normalizeByokProvider(provider)) ??
    getByokBaseUrl("openai") ??
    "https://api.openai.com/v1"
  );
}

/** A BYOK key must be a non-trivial single token (no whitespace / controls). */
export function isPlausibleByokApiKey(apiKey: string): boolean {
  const trimmed = apiKey.trim();
  return trimmed.length >= 8 && !/\s/.test(trimmed);
}

export function normalizeByokModelName(
  value: string | undefined | null,
): string | null {
  const trimmed = (value ?? "").trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > 200 || /\s/.test(trimmed)) {
    return null;
  }
  return trimmed;
}
