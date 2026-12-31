import {
  resolveWorkersAiModel,
  WORKERS_AI_MODELS,
} from "@magicappdev/shared/constants";
import { describe, expect, it } from "vitest";

import { ModelRouter } from "../lib/model-router.js";

describe("ModelRouter", () => {
  it("routes short prompts to the fast model", () => {
    expect(ModelRouter.route("hi")).toBe("fast");
    expect(resolveWorkersAiModel(undefined, ModelRouter.route("hi"))).toBe(
      WORKERS_AI_MODELS.fast,
    );
  });

  it("routes code generation prompts to the code model", () => {
    const prompt = "Please write a function that validates API schema";
    expect(ModelRouter.route(prompt)).toBe("code");
    expect(resolveWorkersAiModel(undefined, ModelRouter.route(prompt))).toBe(
      WORKERS_AI_MODELS.code,
    );
  });

  it("honors a user-selected Workers AI id and env override", () => {
    expect(
      resolveWorkersAiModel("@cf/google/gemma-4-26b-a4b-it", "complex"),
    ).toBe("@cf/google/gemma-4-26b-a4b-it");
    expect(
      resolveWorkersAiModel("cloudflare-llama-3.3", "chat", "env-model"),
    ).toBe("env-model");
  });
});
