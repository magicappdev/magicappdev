import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  rateLimitMiddleware,
  shouldSkipRateLimit,
} from "../middlewares/rate-limit.js";
import type { AppContext } from "../types.js";

type MockRateLimit = {
  limit: ReturnType<typeof vi.fn>;
};

type MockKV = {
  get: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
};

function createMockKV(): MockKV {
  return {
    get: vi.fn(),
    put: vi.fn(),
  };
}

function createMockRateLimiters(limits: {
  default: number;
  auth: number;
  admin: number;
}) {
  const makeLimiter = (max: number): MockRateLimit => {
    const counts = new Map<string, number>();
    return {
      limit: vi.fn(async ({ key }: { key: string }) => {
        const next = (counts.get(key) ?? 0) + 1;
        counts.set(key, next);
        return { success: next <= max };
      }),
    };
  };

  return {
    RATE_LIMITER: makeLimiter(limits.default),
    RATE_LIMITER_AUTH: makeLimiter(limits.auth),
    RATE_LIMITER_AI: makeLimiter(limits.default),
    RATE_LIMITER_PROJECTS: makeLimiter(limits.default),
    RATE_LIMITER_ADMIN: makeLimiter(limits.admin),
  };
}

function setupApp(
  overrides: Record<string, unknown> = {},
  options: { withRateLimiters?: boolean } = { withRateLimiters: true },
) {
  const mockKv = createMockKV();
  const mockLimiters = createMockRateLimiters({
    default: 100,
    auth: 10,
    admin: 30,
  });

  const app = new Hono<AppContext>();

  app.use("*", async (c, next) => {
    c.env = {
      DB: {} as AppContext["Bindings"]["DB"],
      AI: {} as AppContext["Bindings"]["AI"],
      ENVIRONMENT: "test",
      JWT_SECRET: "test-jwt",
      RATE_LIMIT_KV:
        mockKv as unknown as AppContext["Bindings"]["RATE_LIMIT_KV"],
      ADMIN_API_KEYS: "",
      ...(options.withRateLimiters
        ? {
            RATE_LIMITER:
              mockLimiters.RATE_LIMITER as unknown as AppContext["Bindings"]["RATE_LIMITER"],
            RATE_LIMITER_AUTH:
              mockLimiters.RATE_LIMITER_AUTH as unknown as AppContext["Bindings"]["RATE_LIMITER_AUTH"],
            RATE_LIMITER_AI:
              mockLimiters.RATE_LIMITER_AI as unknown as AppContext["Bindings"]["RATE_LIMITER_AI"],
            RATE_LIMITER_PROJECTS:
              mockLimiters.RATE_LIMITER_PROJECTS as unknown as AppContext["Bindings"]["RATE_LIMITER_PROJECTS"],
            RATE_LIMITER_ADMIN:
              mockLimiters.RATE_LIMITER_ADMIN as unknown as AppContext["Bindings"]["RATE_LIMITER_ADMIN"],
          }
        : {}),
      ...overrides,
    } as AppContext["Bindings"];
    await next();
  });

  app.use("*", rateLimitMiddleware);
  app.get("/", c => c.json({ status: "ok" }));
  app.get("/health", c => c.json({ status: "healthy" }));
  app.get("/test", c => c.json({ success: true }));
  app.post("/auth/login", c => c.json({ success: true }));
  app.get("/admin/test", c => c.json({ success: true }));

  return { app, mockKv, mockLimiters };
}

describe("rateLimitMiddleware", () => {
  const FIXED_NOW = 1_700_000_000_000;

  beforeAll(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(FIXED_NOW));
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  it("allows requests under the limit", async () => {
    const { app } = setupApp();
    const res = await app.request("/test", {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });
    expect(res.status).toBe(200);
  });

  it("blocks requests over the default limit", async () => {
    const { app } = setupApp();
    for (let i = 0; i < 100; i++) {
      const res = await app.request("/test", {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      if (i < 99) {
        expect(res.status).toBe(200);
      }
    }

    const blocked = await app.request("/test", {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

    expect(blocked.status).toBe(429);
    const json = (await blocked.json()) as {
      success: boolean;
      error: { code: string };
    };
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("RATE_LIMIT_EXCEEDED");
  });

  it("returns rate limit headers", async () => {
    const { app } = setupApp();
    const res = await app.request("/test", {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

    expect(res.headers.get("X-RateLimit-Limit")).toBe("100");
    expect(res.headers.get("X-RateLimit-Reset")).not.toBeNull();
  });

  it("omits X-RateLimit-Remaining when enforcing via binding (no isolate counter)", async () => {
    const { app } = setupApp();
    for (let i = 0; i < 50; i++) {
      const res = await app.request("/test", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": `203.0.113.${i}`,
        },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("X-RateLimit-Remaining")).toBeNull();
    }
  });

  it("sets X-RateLimit-Remaining to 0 when blocked", async () => {
    const { app } = setupApp();
    for (let i = 0; i < 100; i++) {
      await app.request("/test", {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
    }

    const blocked = await app.request("/test", {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("X-RateLimit-Remaining")).toBe("0");
  });

  it("does not write rate-limit counters to KV", async () => {
    const { app, mockKv } = setupApp();
    await app.request("/test", {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

    expect(mockKv.put).not.toHaveBeenCalled();
    expect(mockKv.get).not.toHaveBeenCalled();
  });

  it("skips rate limiting for /health", async () => {
    const { app, mockLimiters } = setupApp();
    for (let i = 0; i < 200; i++) {
      const res = await app.request("/health", { method: "GET" });
      expect(res.status).toBe(200);
    }
    expect(mockLimiters.RATE_LIMITER.limit).not.toHaveBeenCalled();
  });

  it("skips rate limiting for OPTIONS requests", async () => {
    const { app, mockLimiters } = setupApp();
    const res = await app.request("/test", { method: "OPTIONS" });
    expect(res.status).toBe(404);
    expect(mockLimiters.RATE_LIMITER.limit).not.toHaveBeenCalled();
  });

  it("uses Cache API fallback when bindings are missing", async () => {
    const { app } = setupApp({}, { withRateLimiters: false });
    const res = await app.request("/test", {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(200);
  });

  it("applies lower limits to auth routes", async () => {
    const { app } = setupApp();
    for (let i = 0; i < 10; i++) {
      const res = await app.request("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (i < 9) {
        expect(res.status).toBe(200);
      }
    }

    const blocked = await app.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    expect(blocked.status).toBe(429);
  });

  it("bypasses rate limiting for admin API keys", async () => {
    const { app } = setupApp({ ADMIN_API_KEYS: "valid-admin-key" });
    for (let i = 0; i < 50; i++) {
      const res = await app.request("/admin/test", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": "valid-admin-key",
        },
      });
      expect(res.status).toBe(200);
    }
  });
});

describe("shouldSkipRateLimit", () => {
  it("returns true for health and root paths", () => {
    const c = {
      req: {
        method: "GET",
        path: "/health",
        url: "http://localhost/health",
      },
    } as Parameters<typeof shouldSkipRateLimit>[0];

    expect(shouldSkipRateLimit(c)).toBe(true);
  });
});
