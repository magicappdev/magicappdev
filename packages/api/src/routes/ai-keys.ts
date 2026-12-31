/**
 * AI Keys management routes
 */

import { userAiKeys } from "@magicappdev/database";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";

import type { AppContext } from "../types.js";
import {
  isPlausibleByokApiKey,
  isSupportedByokProvider,
  normalizeByokBaseUrl,
  normalizeByokModelName,
  normalizeByokProvider,
  SUPPORTED_BYOK_PROVIDERS,
} from "../utils/byok-providers.js";
import { encryptApiKey } from "../utils/encryption.js";
import { getEncryptionSecret } from "../utils/secrets.js";

export const aiKeysRoutes = new Hono<AppContext>();

// Get all AI keys for the authenticated user
aiKeysRoutes.get("/", async c => {
  const userId = c.get("userId") as string;
  const db = c.get("db");

  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "User not authenticated" },
      },
      401,
    );
  }

  try {
    const keys = await db
      .select({
        id: userAiKeys.id,
        provider: userAiKeys.provider,
        baseUrl: userAiKeys.baseUrl,
        modelName: userAiKeys.modelName,
        isDefault: userAiKeys.isDefault,
        createdAt: userAiKeys.createdAt,
        updatedAt: userAiKeys.updatedAt,
      })
      .from(userAiKeys)
      .where(eq(userAiKeys.userId, userId));

    return c.json({
      success: true,
      data: { keys },
    });
  } catch (error) {
    console.error("List AI Keys Error:", error);
    return c.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to fetch AI keys",
        },
      },
      500,
    );
  }
});

// Add or update an AI key
aiKeysRoutes.post("/", async c => {
  const userId = c.get("userId") as string;
  const db = c.get("db");

  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "User not authenticated" },
      },
      401,
    );
  }

  const body = await c.req.json<{
    provider: string;
    apiKey: string;
    baseUrl?: string;
    modelName?: string;
    isDefault?: boolean;
  }>();

  const { apiKey, baseUrl, modelName, isDefault = false } = body;
  const provider = normalizeByokProvider(body.provider);

  if (!provider || !apiKey) {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_REQUEST",
          message: "Provider and apiKey are required",
        },
      },
      400,
    );
  }

  if (!isSupportedByokProvider(provider)) {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_PROVIDER",
          message: `Unsupported provider "${provider}". Supported providers: ${SUPPORTED_BYOK_PROVIDERS.join(", ")}`,
        },
      },
      400,
    );
  }

  if (typeof apiKey !== "string" || !isPlausibleByokApiKey(apiKey)) {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_API_KEY",
          message:
            "apiKey must be a single token of at least 8 characters without whitespace",
        },
      },
      400,
    );
  }

  const normalizedBaseUrl =
    baseUrl && baseUrl.trim() ? normalizeByokBaseUrl(baseUrl) : null;
  if (baseUrl && baseUrl.trim() && !normalizedBaseUrl) {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_BASE_URL",
          message:
            "baseUrl must be a valid https URL (http is only allowed for localhost)",
        },
      },
      400,
    );
  }

  const normalizedModelName = normalizeByokModelName(modelName);
  if (modelName && modelName.trim() && !normalizedModelName) {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_MODEL_NAME",
          message: "modelName must be a single token of at most 200 characters",
        },
      },
      400,
    );
  }

  const trimmedApiKey = apiKey.trim();

  try {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const encryptionSecret = getEncryptionSecret(c.env);
    const encryptedApiKey = await encryptApiKey(
      trimmedApiKey,
      encryptionSecret,
    );

    if (isDefault) {
      await db
        .update(userAiKeys)
        .set({ isDefault: false, updatedAt: now })
        .where(eq(userAiKeys.userId, userId));
    }

    await db.insert(userAiKeys).values({
      id,
      userId,
      provider,
      apiKey: encryptedApiKey,
      baseUrl: normalizedBaseUrl,
      modelName: normalizedModelName,
      isDefault,
      createdAt: now,
      updatedAt: now,
    });

    return c.json({
      success: true,
      data: {
        id,
        provider,
        baseUrl: normalizedBaseUrl,
        modelName: normalizedModelName,
        isDefault,
      },
    });
  } catch (error) {
    console.error("Create AI Key Error:", error);
    return c.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to save AI key",
        },
      },
      500,
    );
  }
});

// Delete an AI key
aiKeysRoutes.delete("/:id", async c => {
  const userId = c.get("userId") as string;
  const db = c.get("db");
  const keyId = c.req.param("id");

  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "User not authenticated" },
      },
      401,
    );
  }

  try {
    await db
      .delete(userAiKeys)
      .where(and(eq(userAiKeys.id, keyId), eq(userAiKeys.userId, userId)));

    return c.json({
      success: true,
      data: { message: "AI key deleted successfully" },
    });
  } catch (error) {
    console.error("Delete AI Key Error:", error);
    return c.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to delete AI key",
        },
      },
      500,
    );
  }
});
