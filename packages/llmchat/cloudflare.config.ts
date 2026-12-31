import { bindings, defineConfig } from "cf/config";

/**
 * Secret-like files were detected but not read or migrated: .env. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

export default defineConfig({
  worker: {
    name: "magicappllmchat",
    compatibilityDate: "2026-12-30",
    compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
    entrypoint: "src/index.ts",
    observability: {
      enabled: true,
    },
    env: {
      MAGICAPPDEV_ENGINE: bindings.analyticsEngineDataset({
        name: "MAGICAPPDEV_EVENTS",
      }),
      DB: bindings.d1({
        name: "magicappdev-db",
      }),
      AI: bindings.ai({}),
      ASSETS: bindings.assets(),
    },
  },
});
