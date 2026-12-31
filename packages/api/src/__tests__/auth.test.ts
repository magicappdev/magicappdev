import { Hono } from "hono";
import { sign } from "hono/jwt";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authMiddleware } from "../middlewares/auth.js";
import type { AppContext } from "../types.js";

const SECRET = "test-jwt-secret";

function setupApp(envOverrides: Record<string, unknown> = {}) {
  const app = new Hono<AppContext>();

  app.use("*", async (c, next) => {
    c.env = {
      ENVIRONMENT: "test",
      JWT_SECRET: SECRET,
      ...envOverrides,
    } as AppContext["Bindings"];
    await next();
  });

  app.use("*", authMiddleware);
  app.get("/projects/:id/export/zip", c =>
    c.json({ success: true, userId: c.get("userId") ?? null }),
  );
  app.get("/protected", c =>
    c.json({ success: true, userId: c.get("userId") ?? null }),
  );

  return app;
}

async function validToken(secret = SECRET): Promise<string> {
  return sign(
    {
      sub: "user-1",
      role: "user",
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
    secret,
  );
}

describe("authMiddleware", () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  function loggedText(): string {
    return [...logSpy.mock.calls, ...errorSpy.mock.calls]
      .map(call => call.map((arg: unknown) => String(arg)).join(" "))
      .join("\n");
  }

  it("accepts a valid Bearer token from the Authorization header", async () => {
    const app = setupApp();
    const token = await validToken();

    const res = await app.request("/protected", {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      success: true,
      userId: "user-1",
    });
    expect(loggedText()).not.toContain(token);
  });

  it("rejects requests without a token", async () => {
    const app = setupApp();

    const res = await app.request("/protected");

    expect(res.status).toBe(401);
    const body = (await res.json()) as {
      error: { code: string };
    };
    expect(body.error.code).toBe("AUTH_UNAUTHORIZED");
  });

  it("rejects query-string tokens even for the ZIP export route", async () => {
    const app = setupApp();
    const token = await validToken();

    const res = await app.request(`/projects/proj-1/export/zip?token=${token}`);

    expect(res.status).toBe(401);
    const body = (await res.json()) as {
      error: { code: string };
    };
    expect(body.error.code).toBe("AUTH_UNAUTHORIZED");
    expect(loggedText()).not.toContain(token);
  });

  it("rejects an invalid Bearer token without logging it", async () => {
    const app = setupApp();
    const token = await validToken("wrong-secret");

    const res = await app.request("/protected", {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(401);
    const body = (await res.json()) as {
      error: { code: string };
    };
    expect(body.error.code).toBe("AUTH_INVALID_TOKEN");
    expect(loggedText()).not.toContain(token);
  });

  it("rejects a non-Bearer Authorization header", async () => {
    const app = setupApp();
    const token = await validToken();

    const res = await app.request("/protected", {
      headers: { Authorization: token },
    });

    expect(res.status).toBe(401);
    expect(loggedText()).not.toContain(token);
  });

  it("returns 500 when JWT_SECRET is not configured, without logging the token", async () => {
    const app = setupApp({ JWT_SECRET: undefined });
    const token = await validToken();

    const res = await app.request("/protected", {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(500);
    const body = (await res.json()) as {
      error: { code: string };
    };
    expect(body.error.code).toBe("AUTH_CONFIG_ERROR");
    expect(loggedText()).not.toContain(token);
  });
});
