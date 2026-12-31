import { bindings, defineConfig } from "cf/config";

/**
 * Secret-like files were detected but not read or migrated: .env, .env.example. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

export default defineConfig({
  worker: {
    name: "magicappdev-api",
    compatibilityDate: "2026-12-30",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/index.ts",
    observability: {
      enabled: true,
    },
    env: {
      ENVIRONMENT: bindings.text("production"),
      GITHUB_CLIENT_ID: bindings.text("Ov23liPcwE31JQjyBQbq"),
      GITHUB_REDIRECT_URI: bindings.text(
        "https://magicappdev-api.magicappdev.workers.dev/auth/callback/github",
      ),
      DISCORD_CLIENT_ID: bindings.text("1464231678846308362"),
      DISCORD_REDIRECT_URI: bindings.text(
        "https://magicappdev-api.magicappdev.workers.dev/auth/callback/discord",
      ),
      FRONTEND_URL: bindings.text("https://app.magicappdev.workers.dev"),
      MOBILE_REDIRECT_URI: bindings.text("magicappdev://auth/callback"),
      DB: bindings.d1({
        name: "magicappdev-db",
      }),
      RATE_LIMIT_KV: bindings.kv({
        id: "680add713b07490883354b4c8f0e78e3",
      }),
      AI: bindings.ai({}),
    },
  },
});
