/**
 * Rate limiting middleware
 * Uses Cloudflare Workers Rate Limiting bindings (no KV on the hot path).
 */

import { createMiddleware } from "hono/factory";
import type { AppContext } from "../types.js";
import type { Env } from "../types.js";
import type { Context } from "hono";

interface RateLimitConfig {
  requests: number;
  window: number; // in seconds
}

const DEFAULT_LIMITS: Record<string, RateLimitConfig> = {
  default: { requests: 100, window: 60 }, // 100 requests per minute
  auth: { requests: 10, window: 60 }, // 10 auth requests per minute
  ai: { requests: 20, window: 60 }, // 20 AI requests per minute
  projects: { requests: 50, window: 60 }, // 50 project requests per minute
  admin: { requests: 30, window: 60 }, // 30 admin requests per minute
};

const CACHE_NAME = "magicappdev-api-rate-limit";

type RateLimitResult = {
  allowed: boolean;
  /** Exact remaining count; null when enforcement cannot report it (e.g. binding). */
  remaining: number | null;
  reset: number;
};

function getEndpointKey(url: string): string {
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    // ignore parse errors
  }

  if (path.startsWith("/auth")) return "auth";
  if (path.startsWith("/ai")) return "ai";
  if (path.startsWith("/projects")) return "projects";
  if (path.startsWith("/admin")) return "admin";
  return "default";
}

function getClientIdentifier(
  c: Context<AppContext, string, Record<string, unknown>>,
): string {
  const apiKey = c.req.header("X-API-Key");
  if (apiKey) {
    const adminKeys = c.env.ADMIN_API_KEYS?.split(",") || [];
    if (adminKeys.includes(apiKey)) {
      return "admin-bypass";
    }
  }

  const userId = c.get("userId");
  if (userId) {
    return userId;
  }

  const ip =
    c.req.header("CF-Connecting-IP") ||
    c.req.header("X-Forwarded-For") ||
    "unknown";
  return ip;
}

function windowEndMs(config: RateLimitConfig, now = Date.now()): number {
  const windowMs = config.window * 1000;
  const windowStart = Math.floor(now / windowMs) * windowMs;
  return windowStart + windowMs;
}

function getRateLimiter(env: Env, endpointKey: string): RateLimit | undefined {
  switch (endpointKey) {
    case "auth":
      return env.RATE_LIMITER_AUTH;
    case "ai":
      return env.RATE_LIMITER_AI;
    case "projects":
      return env.RATE_LIMITER_PROJECTS;
    case "admin":
      return env.RATE_LIMITER_ADMIN;
    default:
      return env.RATE_LIMITER;
  }
}

async function checkRateLimitWithBinding(
  limiter: RateLimit,
  rateLimitKey: string,
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  const reset = windowEndMs(config);
  const { success } = await limiter.limit({ key: rateLimitKey });
  return {
    allowed: success,
    remaining: success ? null : 0,
    reset,
  };
}

async function checkRateLimitWithCache(
  config: RateLimitConfig,
  storageKey: string,
): Promise<RateLimitResult> {
  const now = Date.now();
  const reset = windowEndMs(config, now);

  if (typeof caches === "undefined") {
    return {
      allowed: true,
      remaining: null,
      reset,
    };
  }

  const cache = await caches.open(CACHE_NAME);
  const request = new Request(`https://rate-limit.local/${storageKey}`);
  const cached = await cache.match(request);
  const count = cached ? parseInt(await cached.text(), 10) : 0;

  if (count >= config.requests) {
    return {
      allowed: false,
      remaining: 0,
      reset,
    };
  }

  const newCount = count + 1;
  await cache.put(
    request,
    new Response(newCount.toString(), {
      headers: {
        "Cache-Control": `max-age=${config.window}`,
      },
    }),
  );

  return {
    allowed: true,
    remaining: Math.max(0, config.requests - newCount),
    reset,
  };
}

function applyRateLimitHeaders(
  c: Context<AppContext, string, Record<string, unknown>>,
  config: RateLimitConfig,
  result: RateLimitResult,
): void {
  c.header("X-RateLimit-Limit", config.requests.toString());
  if (result.remaining !== null) {
    c.header("X-RateLimit-Remaining", result.remaining.toString());
  }
  c.header("X-RateLimit-Reset", result.reset.toString());
}

export function shouldSkipRateLimit(
  c: Context<AppContext, string, Record<string, unknown>>,
): boolean {
  if (c.req.method === "OPTIONS") {
    return true;
  }

  let path = c.req.path;
  try {
    path = new URL(c.req.url).pathname;
  } catch {
    // keep c.req.path
  }

  return path === "/" || path === "/health";
}

export const rateLimitMiddleware = createMiddleware<AppContext>(
  async (c, next) => {
    if (shouldSkipRateLimit(c)) {
      return await next();
    }

    const endpointKey = getEndpointKey(c.req.url);
    const config = DEFAULT_LIMITS[endpointKey] ?? DEFAULT_LIMITS.default;

    const apiKey = c.req.header("X-API-Key");
    if (apiKey) {
      const adminKeys = c.env.ADMIN_API_KEYS?.split(",") || [];
      if (adminKeys.includes(apiKey)) {
        console.log("[Rate Limit] Admin API key bypass");
        c.header("X-RateLimit-Limit", config.requests.toString());
        c.header("X-RateLimit-Remaining", config.requests.toString());
        c.header("X-RateLimit-Reset", windowEndMs(config).toString());
        return await next();
      }
    }

    const clientKey = getClientIdentifier(c);
    const rateLimitKey = `${endpointKey}:${clientKey}`;
    const windowIndex = Math.floor(Date.now() / (config.window * 1000));

    const limiter = getRateLimiter(c.env, endpointKey);
    let result: RateLimitResult;

    if (limiter) {
      result = await checkRateLimitWithBinding(limiter, rateLimitKey, config);
    } else {
      console.warn(
        "[Rate Limit] Rate Limit binding not configured, using Cache API fallback",
      );
      const storageKey = `ratelimit:${rateLimitKey}:${windowIndex}`;
      result = await checkRateLimitWithCache(config, storageKey);
    }

    applyRateLimitHeaders(c, config, result);

    if (!result.allowed) {
      console.log(
        `[Rate Limit] Blocked request from ${clientKey} to ${c.req.url}`,
      );
      return c.json(
        {
          success: false,
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many requests. Please try again later.",
          },
        },
        429,
      );
    }

    const remainingLog =
      result.remaining === null
        ? "n/a"
        : `${result.remaining}/${config.requests}`;
    console.log(
      `[Rate Limit] Allowed request from ${clientKey} to ${c.req.url} (${remainingLog} remaining)`,
    );

    return await next();
  },
);

export { DEFAULT_LIMITS };
export type { RateLimitConfig };
