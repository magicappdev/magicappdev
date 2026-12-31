import { describe, expect, it } from "vitest";

import {
  BYOK_DEFAULT_MODELS,
  BYOK_PROVIDER_BASE_URLS,
  DEFAULT_WORKERS_AI_CHAT_MODEL,
  EMBEDDING_MODEL,
  extractWorkersAiText,
  getByokBaseUrl,
  getByokDefaultModel,
  MODEL_CATALOG,
  resolveWorkersAiModel,
  SUPPORTED_BYOK_PROVIDERS,
  WORKERS_AI_MODELS,
  WORKERS_AI_ROUTES,
} from "../constants/models";

describe("model registry", () => {
  it("exposes every Workers AI route", () => {
    for (const route of WORKERS_AI_ROUTES) {
      expect(WORKERS_AI_MODELS[route]).toMatch(/^@cf\//);
    }
  });

  it("keeps default chat on a catalog Workers AI id", () => {
    expect(DEFAULT_WORKERS_AI_CHAT_MODEL).toBe(WORKERS_AI_MODELS.chat);
    expect(
      MODEL_CATALOG.some(entry => entry.id === DEFAULT_WORKERS_AI_CHAT_MODEL),
    ).toBe(true);
  });

  it("lists verified BYOK defaults", () => {
    expect(BYOK_DEFAULT_MODELS).toEqual({
      openai: "gpt-6.2-sol",
      anthropic: "claude-sonnet-5-6",
      deepseek: "deepseek-flash",
      groq: "openai/gpt-oss-120b",
      openrouter: "openai/gpt-4o-mini",
      gemini: "gemini-2.5-flash",
    });
    expect(getByokDefaultModel("anthropic")).toBe("claude-sonnet-5-6");
    expect(getByokDefaultModel("groq")).toBe("openai/gpt-oss-120b");
    expect(getByokDefaultModel("openrouter")).toBe("openai/gpt-4o-mini");
    expect(getByokDefaultModel("Gemini")).toBe("gemini-2.5-flash");
  });

  it("exposes OpenRouter and Gemini base URLs and catalog entries", () => {
    expect(SUPPORTED_BYOK_PROVIDERS).toContain("openrouter");
    expect(SUPPORTED_BYOK_PROVIDERS).toContain("gemini");
    expect(BYOK_PROVIDER_BASE_URLS.openrouter).toBe(
      "https://openrouter.ai/api/v1",
    );
    expect(BYOK_PROVIDER_BASE_URLS.gemini).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai",
    );
    expect(getByokBaseUrl("OpenRouter")).toBe("https://openrouter.ai/api/v1");
    expect(MODEL_CATALOG.some(entry => entry.provider === "openrouter")).toBe(
      true,
    );
    expect(MODEL_CATALOG.some(entry => entry.provider === "gemini")).toBe(true);
  });

  it("uses a current embedding model id", () => {
    expect(EMBEDDING_MODEL).toBe("@cf/baai/bge-large-en-v1.5");
  });

  it("resolves legacy aliases and Workers AI ids", () => {
    expect(resolveWorkersAiModel("cloudflare-llama-3.3", "chat")).toBe(
      WORKERS_AI_MODELS.complex,
    );
    expect(resolveWorkersAiModel("@cf/zai-org/glm-4.7-flash", "complex")).toBe(
      "@cf/zai-org/glm-4.7-flash",
    );
    expect(resolveWorkersAiModel(undefined, "code", "override-model")).toBe(
      "override-model",
    );
  });

  it("reads both legacy and OpenAI-style Workers AI payloads", () => {
    expect(extractWorkersAiText({ response: "pong" })).toBe("pong");
    expect(
      extractWorkersAiText({
        choices: [{ delta: { content: "pong" } }],
      }),
    ).toBe("pong");
    expect(
      extractWorkersAiText({
        choices: [{ delta: { reasoning: "thinking" } }],
      }),
    ).toBe("");
    expect(
      extractWorkersAiText({
        choices: [{ message: { content: "pong" } }],
      }),
    ).toBe("pong");
  });
});
