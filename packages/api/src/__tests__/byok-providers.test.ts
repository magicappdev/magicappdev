import type { userAiKeys } from "@magicappdev/database";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { aiKeysRoutes } from "../routes/ai-keys.js";
import { aiRoutes } from "../routes/ai.js";
import type { AppContext } from "../types.js";
import { encryptApiKey } from "../utils/encryption.js";

type StoredAiKey = typeof userAiKeys.$inferInsert;

vi.mock("@magicappdev/database", () => ({
  userAiKeys: {
    id: "id",
    userId: "userId",
    provider: "provider",
    apiKey: "apiKey",
    baseUrl: "baseUrl",
    modelName: "modelName",
    isDefault: "isDefault",
    createdAt: "createdAt",
    updatedAt: "updatedAt",
  },
}));

describe("OpenRouter / Gemini BYOK", () => {
  let app: Hono<AppContext>;
  let storedKeys: StoredAiKey[] = [];
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    storedKeys = [];
    const mockDb = {
      select: () => ({
        from: () => ({
          where: async () => storedKeys,
        }),
      }),
      insert: () => ({
        values: async (val: StoredAiKey) => {
          storedKeys.push(val);
          return true;
        },
      }),
      update: () => ({
        set: () => ({
          where: async () => true,
        }),
      }),
      delete: () => ({
        where: async () => true,
      }),
    };

    app = new Hono<AppContext>();
    app.use("*", async (c, next) => {
      c.set("db", mockDb as unknown as AppContext["Variables"]["db"]);
      c.set("userId", "test-user-id");
      c.env = {
        DB: {} as AppContext["Bindings"]["DB"],
        AI: {} as AppContext["Bindings"]["AI"],
        ENVIRONMENT: "test",
        JWT_SECRET: "test-jwt",
        AI_KEY_ENCRYPTION_SECRET: "test-secret",
      } as AppContext["Bindings"];
      await next();
    });
    app.route("/ai-keys", aiKeysRoutes);
    app.route("/ai", aiRoutes);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  async function postKey(body: Record<string, unknown>) {
    return app.request("/ai-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("stores an OpenRouter key encrypted with the normalized provider", async () => {
    const res = await postKey({
      provider: "OpenRouter",
      apiKey: "sk-or-v1-1234567890abcdef",
      isDefault: true,
    });

    expect(res.status).toBe(200);
    expect(storedKeys).toHaveLength(1);
    expect(storedKeys[0].provider).toBe("openrouter");
    expect(storedKeys[0].apiKey).not.toBe("sk-or-v1-1234567890abcdef");
    expect(storedKeys[0].apiKey).not.toContain("sk-or-v1-");
  });

  it("stores a Gemini key encrypted and strips a trailing-slash base URL", async () => {
    const res = await postKey({
      provider: "gemini",
      apiKey: "AIzaSy-test-gemini-key-123456",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    });

    expect(res.status).toBe(200);
    expect(storedKeys[0].provider).toBe("gemini");
    expect(storedKeys[0].baseUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai",
    );
    expect(storedKeys[0].apiKey).not.toContain("AIzaSy-");
  });

  it("rejects unknown providers, short keys and unsafe base URLs", async () => {
    const unknown = await postKey({
      provider: "not-a-provider",
      apiKey: "sk-1234567890",
    });
    expect(unknown.status).toBe(400);
    expect(
      ((await unknown.json()) as { error: { code: string } }).error.code,
    ).toBe("INVALID_PROVIDER");

    const short = await postKey({ provider: "openrouter", apiKey: "sk-x" });
    expect(short.status).toBe(400);
    expect(
      ((await short.json()) as { error: { code: string } }).error.code,
    ).toBe("INVALID_API_KEY");

    const http = await postKey({
      provider: "gemini",
      apiKey: "AIzaSy-test-gemini-key-123456",
      baseUrl: "http://generativelanguage.googleapis.com/v1beta/openai",
    });
    expect(http.status).toBe(400);
    expect(
      ((await http.json()) as { error: { code: string } }).error.code,
    ).toBe("INVALID_BASE_URL");

    expect(storedKeys).toHaveLength(0);
  });

  it("dispatches chat to the OpenRouter OpenAI-compatible endpoint", async () => {
    const encrypted = await encryptApiKey(
      "sk-or-v1-1234567890abcdef",
      "test-secret",
    );
    storedKeys.push({
      id: "key-1",
      userId: "test-user-id",
      provider: "openrouter",
      apiKey: encrypted,
      baseUrl: null,
      modelName: null,
      isDefault: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: "Hello from OpenRouter!" } }],
      }),
    } as unknown as Response);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await app.request("/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "openrouter",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      data: { message: { content: string } };
    };
    expect(json.data.message.content).toBe("Hello from OpenRouter!");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(calledUrl).toBe("https://openrouter.ai/api/v1/chat/completions");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-or-v1-1234567890abcdef");
    const sentBody = JSON.parse(String(init.body)) as { model: string };
    expect(sentBody.model).toBe("openai/gpt-4o-mini");
  });

  it("dispatches chat to the Gemini OpenAI-compatible endpoint", async () => {
    const encrypted = await encryptApiKey(
      "AIzaSy-test-gemini-key-123456",
      "test-secret",
    );
    storedKeys.push({
      id: "key-1",
      userId: "test-user-id",
      provider: "gemini",
      apiKey: encrypted,
      baseUrl: null,
      modelName: null,
      isDefault: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: "Hello from Gemini!" } }],
      }),
    } as unknown as Response);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await app.request("/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "Gemini",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      data: { message: { content: string } };
    };
    expect(json.data.message.content).toBe("Hello from Gemini!");

    const [calledUrl, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(calledUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    );
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer AIzaSy-test-gemini-key-123456");
    const sentBody = JSON.parse(String(init.body)) as { model: string };
    expect(sentBody.model).toBe("gemini-2.5-flash");
  });

  it("returns a provider error instead of crashing when the BYOK upstream fails", async () => {
    const encrypted = await encryptApiKey(
      "sk-or-v1-1234567890abcdef",
      "test-secret",
    );
    storedKeys.push({
      id: "key-1",
      userId: "test-user-id",
      provider: "openrouter",
      apiKey: encrypted,
      baseUrl: null,
      modelName: "openai/gpt-4o-mini",
      isDefault: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      text: async () => "invalid api key",
    } as unknown as Response) as unknown as typeof fetch;

    const res = await app.request("/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "openrouter",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });

    expect(res.status).toBe(400);
    const json = (await res.json()) as {
      success: boolean;
      error: { code: string; message: string };
    };
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("BYOK_API_ERROR");
    expect(json.error.message).not.toContain("sk-or-v1-");
  });
});
