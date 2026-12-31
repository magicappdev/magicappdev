import { describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import type { AppContext } from "../types.js";

function testEnv(): AppContext["Bindings"] {
  return {
    DB: {},
    AI: {},
    ENVIRONMENT: "test",
    JWT_SECRET: "test-jwt-secret",
  } as unknown as AppContext["Bindings"];
}

describe("POST /contact", () => {
  it("honestly reports the removed form with 410 instead of faking success", async () => {
    const app = createApp();

    const res = await app.request(
      "/contact",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Jane Doe",
          email: "jane@example.com",
          subject: "Hello",
          message: "This must not be pretended to be delivered.",
        }),
      },
      testEnv(),
    );

    expect(res.status).toBe(410);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string; message: string };
    };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("CONTACT_FORM_REMOVED");
    expect(body.error.message).toContain("contact page");
  });

  it("keeps the health endpoint available", async () => {
    const app = createApp();

    const res = await app.request("/health", {}, testEnv());

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ status: "healthy" });
  });
});
