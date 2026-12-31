import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requestLoggerMiddleware } from "../middlewares/request-logger.js";
import type { AppContext } from "../types.js";
import { REDACTED, sanitizeUrlForLogging } from "../utils/redact-url.js";

describe("sanitizeUrlForLogging", () => {
  it("redacts sensitive query parameters and keeps benign ones", () => {
    const url =
      "https://api.example.com/projects?page=2&token=SECRET&q=hello&sessionId=SID&code=AUTHCODE&access_token=AT";

    const sanitized = sanitizeUrlForLogging(url);

    expect(sanitized).toContain("/projects");
    expect(sanitized).toContain("page=2");
    expect(sanitized).toContain("q=hello");
    expect(sanitized).not.toContain("SECRET");
    expect(sanitized).not.toContain("SID");
    expect(sanitized).not.toContain("AUTHCODE");
    expect(sanitized).not.toContain("AT");
    expect(sanitized).toContain(`token=${REDACTED}`);
    expect(sanitized).toContain(`sessionId=${REDACTED}`);
    expect(sanitized).toContain(`code=${REDACTED}`);
    expect(sanitized).toContain(`access_token=${REDACTED}`);
  });

  it("matches parameter names case-insensitively", () => {
    const sanitized = sanitizeUrlForLogging(
      "https://api.example.com/x?TOKEN=SECRET&Api_Key=KEY",
    );

    expect(sanitized).not.toContain("SECRET");
    expect(sanitized).not.toContain("KEY");
  });

  it("leaves URLs without sensitive parameters untouched", () => {
    expect(
      sanitizeUrlForLogging("https://api.example.com/search?q=hi&page=1"),
    ).toBe("/search?q=hi&page=1");
  });

  it("redacts share tokens in the pathname", () => {
    const sanitized = sanitizeUrlForLogging(
      "https://api.example.com/public/share/super-secret-token-123?page=1",
    );
    expect(sanitized).toContain("/public/share/");
    expect(sanitized).toContain(REDACTED);
    expect(sanitized).not.toContain("super-secret-token-123");
    expect(sanitized).toContain("page=1");
  });

  it("drops the query string for unparseable URLs", () => {
    expect(sanitizeUrlForLogging("not a url?token=SECRET")).toBe("not a url");
  });
});

describe("requestLoggerMiddleware", () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it("never logs credential query parameters", async () => {
    const app = new Hono<AppContext>();
    app.use("*", requestLoggerMiddleware);
    app.get("/projects/:id/export/zip", c => c.json({ success: true }));

    const res = await app.request(
      "/projects/proj-1/export/zip?token=SECRET&code=AUTHCODE&page=2",
    );

    expect(res.status).toBe(200);
    const logged = logSpy.mock.calls
      .map((call: unknown[]) => String(call[0]))
      .join("\n");
    expect(logged).not.toContain("SECRET");
    expect(logged).not.toContain("AUTHCODE");
    expect(logged).toContain(`token=${REDACTED}`);
    expect(logged).toContain("page=2");
  });
});
