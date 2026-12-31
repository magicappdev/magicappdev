import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
  worker: {
    name: "magicappdev-agent",
    compatibilityDate: "2026-12-30",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/index.ts",
    observability: {
      enabled: true,
    },
    env: {
      ENVIRONMENT: bindings.text("development"),
      DB: bindings.d1({
        name: "magicappdev-db",
      }),
      AI_CACHE: bindings.kv({
        id: "680add713b07490883354b4c8f0e78e3",
      }),
      MagicAgent: bindings.durableObject({
        worker: "magicappdev-agent",
        exportName: "MagicAgent",
      }),
      IssueReviewer: bindings.durableObject({
        worker: "magicappdev-agent",
        exportName: "IssueReviewer",
      }),
      FeatureSuggester: bindings.durableObject({
        worker: "magicappdev-agent",
        exportName: "FeatureSuggester",
      }),
      AI: bindings.ai({}),
    },
    exports: {
      MagicAgent: exports.durableObject({
        storage: "sqlite",
      }),
      IssueReviewer: exports.durableObject({
        storage: "sqlite",
      }),
      FeatureSuggester: exports.durableObject({
        storage: "sqlite",
      }),
    },
  },
});
