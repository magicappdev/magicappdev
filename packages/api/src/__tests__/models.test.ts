import { MODEL_CATALOG } from "@magicappdev/shared/constants";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";

import { aiRoutes } from "../routes/ai.js";
import type { AppContext } from "../types.js";

describe("GET /ai/models", () => {
  it("returns the shared model catalog contract", async () => {
    const app = new Hono<AppContext>();
    app.route("/ai", aiRoutes);

    const res = await app.request("/ai/models");
    const json = (await res.json()) as {
      success: boolean;
      data: { models: Array<{ id: string; name: string; provider: string }> };
    };

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.models.map(model => model.id)).toEqual(
      MODEL_CATALOG.map(model => model.id),
    );
    expect(json.data.models.some(model => model.id.includes("llama-3"))).toBe(
      false,
    );
  });
});
