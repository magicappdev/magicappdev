/**
 * Central model registry for Workers AI and BYOK providers.
 *
 * IDs were verified against live catalogs in December 2026:
 * - Workers AI: https://developers.cloudflare.com/workers-ai/models/
 * - OpenAI: gpt-6.2-sol
 * - Anthropic: claude-sonnet-5-6
 * - DeepSeek: deepseek-flash
 * - Groq: openai/gpt-oss-120b
 *
 * Default Workers AI routes stay on models that support streaming and
 * function calling without requiring Workers Paid billing.
 */

export const WORKERS_AI_ROUTES = [
  "fast",
  "chat",
  "complex",
  "code",
  "reasoning",
] as const;

export type WorkersAiRoute = (typeof WORKERS_AI_ROUTES)[number];

/** Default Workers AI model IDs keyed by MagicAgent route. */
export const WORKERS_AI_MODELS = {
  fast: "@cf/zai-org/glm-4.7-flash",
  chat: "@cf/google/gemma-4-26b-a4b-it",
  complex: "@cf/qwen/qwen3.8-27b",
  code: "@cf/qwen/qwen3.8-27b",
  reasoning: "@cf/zai-org/glm-4.7-flash",
} as const satisfies Record<WorkersAiRoute, string>;

/** Default BYOK model IDs when the user has not saved a modelName. */
export const BYOK_DEFAULT_MODELS = {
  openai: "gpt-6.2-sol",
  anthropic: "claude-sonnet-5-6",
  deepseek: "deepseek-flash",
  groq: "openai/gpt-oss-120b",
  openrouter: "openai/gpt-4o-mini",
  gemini: "gemini-2.5-flash",
} as const;

export type ByokProvider = keyof typeof BYOK_DEFAULT_MODELS;

/**
 * Providers accepted on the BYOK key endpoints. `opencode` and `custom`
 * stay accepted for backwards compatibility even though they have no
 * registry default model of their own.
 */
export const SUPPORTED_BYOK_PROVIDERS = [
  "openai",
  "anthropic",
  "deepseek",
  "groq",
  "openrouter",
  "gemini",
  "opencode",
  "custom",
] as const;

export type SupportedByokProvider = (typeof SUPPORTED_BYOK_PROVIDERS)[number];

/** Default OpenAI-compatible (or native) base URLs per BYOK provider. */
export const BYOK_PROVIDER_BASE_URLS = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  deepseek: "https://api.deepseek.com/v1",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  opencode: "https://zen.opencode.ai/v1",
} as const satisfies Partial<Record<SupportedByokProvider, string>>;

/** Text embedding model used by POST /ai/embeddings. */
export const EMBEDDING_MODEL = "@cf/baai/bge-large-en-v1.5";

/** Default Workers AI chat model for API and llmchat fallbacks. */
export const DEFAULT_WORKERS_AI_CHAT_MODEL = WORKERS_AI_MODELS.chat;

export interface ModelCatalogEntry {
  id: string;
  name: string;
  provider: string;
  description: string;
}

/**
 * Public catalog served by GET /ai/models.
 * Paid-only Workers AI models are listed so pickers can show them, but
 * they are not used as automatic defaults.
 */
export const MODEL_CATALOG: ModelCatalogEntry[] = [
  {
    id: WORKERS_AI_MODELS.fast,
    name: "GLM 4.7 Flash",
    provider: "workers-ai",
    description: "Fast multilingual model with multi-turn tool calling",
  },
  {
    id: WORKERS_AI_MODELS.chat,
    name: "Gemma 4 26B",
    provider: "workers-ai",
    description: "Efficient chat model with vision, reasoning, and tools",
  },
  {
    id: WORKERS_AI_MODELS.complex,
    name: "Qwen 3.8 27B",
    provider: "workers-ai",
    description: "General-purpose agentic model with tools and vision",
  },
  {
    id: "@cf/qwen/qwen2.5-coder-32b-instruct",
    name: "Qwen 2.5 Coder 32B",
    provider: "workers-ai",
    description: "Code-specialized 32B instruct model",
  },
  {
    id: "@cf/zai-org/glm-5.3",
    name: "GLM 5.3 (Paid)",
    provider: "workers-ai",
    description: "Flagship agentic coding model; requires Workers Paid",
  },
  {
    id: "@cf/deepseek-ai/deepseek-v4.1-flash-1214",
    name: "DeepSeek V4.1 Flash (Paid)",
    provider: "workers-ai",
    description: "Frontier multimodal model; requires Workers Paid",
  },
  {
    id: "opencode-zen-default",
    name: "Opencode Zen (Auto-Fetch)",
    provider: "opencode",
    description: "Opencode Zen smart proxy and aggregator (BYOK)",
  },
  {
    id: BYOK_DEFAULT_MODELS.openai,
    name: "GPT-6.2 Sol (BYOK)",
    provider: "openai",
    description: "OpenAI everyday coding and agent model",
  },
  {
    id: BYOK_DEFAULT_MODELS.anthropic,
    name: "Claude Sonnet 5.6 (BYOK)",
    provider: "anthropic",
    description: "Anthropic Sonnet model for speed and intelligence",
  },
  {
    id: BYOK_DEFAULT_MODELS.deepseek,
    name: "DeepSeek Flash (BYOK)",
    provider: "deepseek",
    description: "DeepSeek V4.1 Flash served as deepseek-flash",
  },
  {
    id: BYOK_DEFAULT_MODELS.groq,
    name: "GPT OSS 120B (BYOK)",
    provider: "groq",
    description: "Groq production GPT-OSS 120B model",
  },
  {
    id: BYOK_DEFAULT_MODELS.openrouter,
    name: "GPT-4o Mini via OpenRouter (BYOK)",
    provider: "openrouter",
    description: "OpenRouter aggregator model (vendor/model id)",
  },
  {
    id: BYOK_DEFAULT_MODELS.gemini,
    name: "Gemini 2.5 Flash (BYOK)",
    provider: "gemini",
    description: "Google Gemini via the OpenAI-compatible endpoint",
  },
];

/** Legacy web/agent picker values mapped onto registry routes. */
export const MODEL_ROUTE_ALIASES: Record<string, WorkersAiRoute> = {
  "cloudflare-llama-3.3": "complex",
  "deepseek-r1": "reasoning",
  "openai-gpt-4o": "complex",
  "anthropic-claude-3.5": "complex",
  [WORKERS_AI_MODELS.fast]: "fast",
  [WORKERS_AI_MODELS.chat]: "chat",
  [WORKERS_AI_MODELS.complex]: "complex",
  "@cf/qwen/qwen2.5-coder-32b-instruct": "code",
  "@cf/zai-org/glm-5.3": "code",
  "@cf/deepseek-ai/deepseek-v4.1-flash-1214": "complex",
};

export function isWorkersAiRoute(value: string): value is WorkersAiRoute {
  return (WORKERS_AI_ROUTES as readonly string[]).includes(value);
}

export function getByokDefaultModel(provider: string): string {
  switch (provider.toLowerCase()) {
    case "anthropic":
      return BYOK_DEFAULT_MODELS.anthropic;
    case "deepseek":
      return BYOK_DEFAULT_MODELS.deepseek;
    case "groq":
      return BYOK_DEFAULT_MODELS.groq;
    case "openrouter":
      return BYOK_DEFAULT_MODELS.openrouter;
    case "gemini":
      return BYOK_DEFAULT_MODELS.gemini;
    case "openai":
    case "custom":
    case "opencode":
      return BYOK_DEFAULT_MODELS.openai;
    default:
      return BYOK_DEFAULT_MODELS.openai;
  }
}

export function getByokBaseUrl(provider: string): string | undefined {
  const urls: Partial<Record<SupportedByokProvider, string>> =
    BYOK_PROVIDER_BASE_URLS;
  return urls[provider.toLowerCase() as SupportedByokProvider];
}

export function resolveWorkersAiModel(
  userSelectedModel: string | undefined,
  routed: WorkersAiRoute,
  envOverride?: string,
): string {
  if (envOverride) {
    return envOverride;
  }
  if (userSelectedModel?.startsWith("@cf/")) {
    return userSelectedModel;
  }
  const aliasRoute = userSelectedModel
    ? MODEL_ROUTE_ALIASES[userSelectedModel]
    : undefined;
  return WORKERS_AI_MODELS[aliasRoute ?? routed];
}

/**
 * Extract assistant text from a Workers AI JSON payload.
 * Older models emit `{ response }`; Gemma 4 / GLM streams use OpenAI-style
 * `choices[0].delta.content` (and non-stream `choices[0].message.content`).
 */
export function extractWorkersAiText(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return "";
  }
  const data = payload as Record<string, unknown>;
  if (typeof data.response === "string" && data.response.length > 0) {
    return data.response;
  }
  const choices = data.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const choice = choices[0] as Record<string, unknown>;
    const delta = choice.delta;
    if (delta && typeof delta === "object") {
      const content = (delta as Record<string, unknown>).content;
      if (typeof content === "string") {
        return content;
      }
    }
    const message = choice.message;
    if (message && typeof message === "object") {
      const content = (message as Record<string, unknown>).content;
      if (typeof content === "string") {
        return content;
      }
    }
  }
  return "";
}
