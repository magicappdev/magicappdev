# MagicAppDev Roadmap & TODO

## ✅ Completed

- **Authentication**
  - [x] Manual Registration (Email/Password)
  - [x] Manual Login
  - [x] GitHub OAuth Integration
  - [x] Account Linking (Auto-link by email)
- **Backend API**
  - [x] Cloudflare Workers API (`@magicappdev/api`)
  - [x] D1 Database Schema (`users`, `accounts`, `sessions`)
- **AI Agent**
  - [x] `MagicAgent` implementation using Cloudflare Agents SDK
  - [x] Cloudflare AI Model Router (Chat, Complex, Fast, Code models)
  - [x] Template Suggestion Logic
- **Web Frontend**
  - [x] Authentication Pages (Login, Register)
  - [x] Interactive Chat Interface (`ChatPage`) with WebSockets
  - [x] Theme & UI Components (Material 3 / Tailwind)
- **Mobile App**
  - [x] Connect `apps/mobile` to API & Agent
  - [x] Implement Chat UI in React Native
- **CLI**
  - [x] Update CLI to use new Auth & Agent endpoints (Added `chat` command)
- **Admin System**
  - [x] Admin API endpoints (API keys, system logs, global config)
  - [x] Change password endpoint
  - [x] Mobile Admin screens (API keys, logs, config, users, change password)
- **Agent AI Integration**
  - [x] Connected minimal agent to Workers AI (`@cf/meta/llama-3.1-8b-instruct`)
  - [x] Chat persistence with Durable Object SQL storage
  - [x] Conversation history context in AI prompts
  - [x] Clear history functionality (UI + backend)
- **Web Chat Fix**
  - [x] Fixed WebSocket connection to deployed agent (wss:// protocol)
  - [x] Switched to native WebSocket for mobile compatibility

## 🤖 AI Workers

- [x] **MagicAgent**: Main App Builder
- [x] **IssueReviewer**: Auto-review issues (Implemented)
- [x] **FeatureSuggester**: Roadmap generation (Implemented)

---

## ✅ Recently Completed (MCP + Security Hardening)

- [x] **MCP Integration**: Added `magicappdev mcp test` and `mcp list` CLI commands using `@modelcontextprotocol/sdk`
- [x] **Agent MCP WebSocket Handlers**: `mcp_list_servers`, `mcp_connect`, `mcp_remove_server`, `mcp_list_tools` with 30s timeout and per-connection rate limiting (5 ops/10s)
- [x] **Web MCP Settings Tab**: Full MCP server management UI with local storage persistence (300ms debounced)
- [x] **Build System Consolidation**: Fully removed NX — `.nxignore`, `nx.json`, `project.json`, `migrations.json` deleted; `knip.json` updated
- [x] **Docker Removal**: Deleted `Dockerfile.android`, `docker-compose.android.yml`, and `scripts/build-android-*-docker.*` scripts
- [x] **Live Preview CSS Bundling**: `LivePreview.tsx` now bundles CSS files and compiles SCSS client-side
- [x] **MCP Server Persistence**: Web app saves MCP servers to `localStorage` with 300ms debounce so they survive page reloads
- [x] **Web-Beta Auth Hardening**: API accepts Bearer tokens only (query-string `?token=` rejected, mobile ZIP download sends the header); request logs redact sensitive query parameters (token, sessionId, OAuth code, …)
- [x] **Contact Form Removed**: the form only logged submissions and faked success; `POST /contact` now answers 410 and the web contact page links e-mail + GitHub Issues
- [x] **Manual-Only Deploys Documented**: `deploy.yml` is `workflow_dispatch`-only; `packages/api/wrangler.toml.example` and `docs/DEPLOYMENT_GUIDE.md` list all bindings and secrets verified against the code
- [x] **Local production deploy of `c82ab46`** (2026-12-31): `migrate:prod` no-op, then API `c3f026ed-f71b-4b37-8f34-6b57b384fb5d`, agent `cc592174-9f89-4c47-b869-98a6b22a801a`, llmchat `5c3e8714-2c27-4934-82b4-0a7aa64c57c2`, web `6b59fafb-93d0-4605-9b1f-26f49b56e875`. Smoke: `/health` 200, `POST /contact` 410, `/ai/models?token=` 401, live contact page shows e-mail/GitHub Issues. `AI_KEY_ENCRYPTION_SECRET` set after D1 `user_ai_keys` count was 0.

### CLI Chat Connection Fix (P1)

- [x] Replaced `AgentClient` with native `ws` WebSocket library
- [x] Added connection timeout handling (10s)
- [x] Added response timeout handling (60s)
- [x] Added `--debug` flag to chat command for troubleshooting
- [x] Fixed Windows compatibility issue with libuv async handles
- [x] Fixed agent streaming to use `getReader()` pattern
- [x] Added `chat_start` message type for model indication
- [x] Added proper handling of `state:update` messages from agents SDK

### Axiom Logging Integration (P1)

- [x] Created `@magicappdev/axiom-logpush` package
- [x] Updated worker to use environment variables for secrets (`AXIOM_TOKEN`, `AXIOM_DATASET`)
- [x] Fixed ESLint configuration isolation (root: true to prevent typescript-eslint inheritance)
- [x] Created wrangler.toml with proper secret bindings

### Template Generation Fixes (P1)

- [x] Fixed template selection bug (always using "blank")
- [x] Template registry `expo-app` pins Expo SDK 52 (generated templates); `apps/mobile` itself runs Expo SDK 58 / React Native 0.88
- [x] Added auto-install after project creation
- [x] Fixed Handlebars `{{{{raw}}}}` blocks for JSX escaping

### Security Vulnerabilities (P2)

- [x] Added dependency overrides for `esbuild>=0.25.0` and `jsondiffpatch>=0.6.0` (now via Bun overrides)
- [x] Updated vulnerable transitive dependencies

### CLI Enhancements (P3)

- [x] Added `-V, --version` flag (displays version)
- [x] Added `-d, --debug` flag (enables debug logging)
- [x] Added update notifier (checks npm registry for new versions)
- [x] Fixed `promptMultiSelect` for preferences (was using wrong prompts type)
- [x] Added Ctrl+C / SIGINT handling for graceful exit

### Mobile Version Management (P4)

- [x] Added `version:patch` script (bumps patch version)
- [x] Added `version:minor` script (bumps minor version)
- [x] Added `version:major` script (bumps major version)
- [x] Created `scripts/sync-version.js` to sync package.json → app.json
- [x] Auto-increments iOS buildNumber and Android versionCode

---

## 🔥 Priority 1: Critical Bug Fixes

### CLI Chat Connection Issue

**Status:** ✅ Fixed

- Replaced `AgentClient` with native `ws` WebSocket
- Added proper timeout and error handling

---

## 🔒 Priority 2: Security Vulnerabilities

**Status:** ✅ Fixed

- Added dependency overrides for vulnerable packages

---

## 🛠️ Priority 3: CLI Enhancements

### 3.1 Add Standard CLI Flags

- [x] Add `--version` / `-V` flag
- [x] Add `--debug` / `-d` flag for verbose logging
- [ ] Add `--help` improvements with examples

### 3.2 Update Available Notifier

- [x] Implement update notifier (checks npm registry)
- [x] Display message if newer version available
- [ ] Add `--no-update-check` flag to skip

### 3.3 Template Selection Bug

**Problem:** CLI always uses Expo Router template even when React Native is selected

**Tasks:**

- [x] Investigate template selection logic in init command
- [x] Fix template mapping to respect user selection
- [ ] Add tests for template selection
- [ ] Create separate GitHub repo for templates (`magicappdev/templates`)
- [ ] Implement GitHub template download mechanism

### 3.4 Tabs Template Helper Issue

**Error:** `✗ Missing helper: "headerShown:"`

**Tasks:**

- [x] Review Handlebars template helpers registration
- [x] Add missing `headerShown` helper
- [ ] Test all template options end-to-end

---

## 📱 Priority 4: Mobile App Version Management

**Status:** 📋 Not implemented (verified against `apps/mobile/package.json`)

There are no `version:*` scripts and no `scripts/sync-version.js` in
`apps/mobile` today; the version lives in `apps/mobile/package.json`
(`0.1.0`) and `apps/mobile/app.json`.

- [ ] Add `version:patch` / `version:minor` / `version:major` scripts that sync `package.json` → `app.json`
- [ ] Auto-increment iOS `buildNumber` and Android `versionCode`
- [ ] Document version bump workflow
- [ ] Integrate with the mobile release workflow (`.github/workflows/mobile-release.yml`, tag-triggered)

---

## 🔐 Priority 5: Discord OAuth Integration

### Web Authentication Enhancement

- [ ] Create Discord OAuth app in Discord Developer Portal (account-side; then set `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` as API secrets — see `docs/DEPLOYMENT_GUIDE.md`)
- [x] Add `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` / `DISCORD_REDIRECT_URI` to the API env reads (`packages/api/src/types.ts`)
- [x] Implement `/auth/discord/callback` endpoint in API (plus `/auth/login/discord`)
- [x] Add Discord OAuth button to web login/register pages
- [x] Add Discord account linking in user settings (`/auth/link/*`, web settings page)
- [x] Database schema supports Discord accounts (generic `provider` column on `accounts`)

---

## 🎨 Priority 6: UI/UX Improvements

### Fix Dark Mode Issues

- [ ] Audit all screens for dark mode support
- [ ] Fix text contrast issues
- [ ] Ensure consistent theme switching

### Fix Project Tab/Creating/Editing

- [ ] Review project creation flow
- [ ] Fix project editing functionality
- [ ] Add proper form validation
- [ ] Improve error messaging

---

## 📋 Priority 7: Production Readiness

### End-to-End Testing (Playwright)

- [x] Set up Playwright in `apps/web` (`playwright.config.ts`, specs under `apps/web/e2e/`)
- [x] Create test fixtures for authentication (`apps/web/e2e/mock-agent-server.mjs`)
- [ ] Write tests for:
  - [x] Login/Register flows (`auth.spec.ts`: login page, GitHub/Discord buttons)
  - [ ] Chat interface (wizard navigation covered in `wizard.spec.ts`; full chat flows open)
  - [ ] Project management
  - [ ] Admin panel
- [x] Add to CI/CD pipeline (`.github/workflows/ci.yml` runs `test:e2e`)

### API Documentation

- [ ] Generate OpenAPI/Swagger spec from Hono routes
- [ ] Create interactive API documentation page
- [ ] Document authentication flows
- [ ] Add example requests/responses

### Cloudflare CLI

- [ ] Migrate Wrangler → `cf` CLI (`cf` 1.4.0 is installed globally via Bun and authenticated). Keep `wrangler.toml` / `wrangler.jsonc` until a worker deploys via `cf` and smokes green. Dry-run findings from 2026-12-31 (`cf migrate --dry-run`, nothing written):
  - `packages/api/wrangler.toml`: would write `cloudflare.config.ts`, `package.json`, root `bun.lock`; install `cf` + `@cloudflare/vite-plugin`; Hono 5.0.7 is not officially supported. **Pilot #3 run 2026-12-31 on branch `cursor/cf-api-pilot`:** `cf migrate` detected Framework Hono, warned Hono 5.0.7 unsupported, generated `cloudflare.config.ts` + `vite.config.mts` and installed `@cloudflare/vite-plugin`. Stripped the Vite plugin and generated Vite config (API build is `tsc`; Wrangler bundles `src/index.ts`). Removed literal `accountId` and D1 id (kept name `magicappdev-db`). KV cannot bind by name — empty `bindings.kv({})` left the namespace unresolved and `cf deploy` would auto-provision a new one, so the existing `RATE_LIMIT_KV` id from gitignored `wrangler.toml` was kept in `cloudflare.config.ts` (identifier, not a credential). `cf build` delegated to Wrangler; `cf deploy --dry-run` matched Wrangler (434.51 KiB upload; DB/KV/AI + all `[vars]`). Real `cf deploy --tag cf-api-pilot` prod version `b0b3171f-0c61-4a27-b92f-64c72e1d293a`; smoke green (`/health` 200, `/ai/models` no-auth and `?token=` 401 `AUTH_UNAUTHORIZED` not 500, `POST /contact` 410). `wrangler.toml` kept as rollback; `deploy`/`dev` scripts still Wrangler.
  - `packages/agent/wrangler.toml`: detected as Static (not Agents); Durable Object bindings `MagicAgent` / `IssueReviewer` / `FeatureSuggester` need `cloudflare:workers` exports follow-up. **Pilot #4 run 2026-12-31 on branch `cursor/cf-agent-pilot`:** `cf migrate` detected Framework Static but kept `entrypoint: "src/index.ts"` (no assets, no Vite plugin). Stripped literal `accountId` and D1 id (kept name `magicappdev-db`). KV `AI_CACHE` keeps the existing namespace id from gitignored `wrangler.toml` (identifier, not a credential). The three SQLite Durable Object classes are declared as `exports.durableObject({ storage: "sqlite" })` plus `bindings.durableObject({ worker, exportName })`; worker code still uses `env.MagicAgent` / `env.IssueReviewer` / `env.FeatureSuggester`. `cf build` delegated to Wrangler; `cf deploy --dry-run` matched Wrangler (3182.34 KiB / gzip 615.06 KiB; DO/KV/D1/AI + `ENVIRONMENT`). Real `cf deploy --tag cf-agent-pilot` prod version `0292d2e0-1581-4e94-aeaa-0855ca5973a4`; smoke green (`GET /` 200, `GET /api/reviewer/global` 200, WebSocket `/agents/magic-agent/default` 101, `POST /api/suggester/global` 200 JSON). After an `exports` deploy, Cloudflare does not allow returning to the legacy `migrations` array, so rollback is `bunx wrangler rollback` to the previous version. `tsconfig.json` does not include `.cloudflare/types`: generated `Env` types the custom `WorkerAi.run` binding as `Ai` and `ENVIRONMENT` as the literal `"development"`, which fails the existing agent typecheck. `wrangler.toml` kept locally; `deploy`/`dev` scripts still Wrangler.
  - `packages/llmchat/wrangler.jsonc`: would also write `wrangler.config.ts`; package `build` would become `cf build`. **Pilot run 2026-12-31 on branch `cursor/cf-llmchat-pilot`:** `cf migrate` generated `cloudflare.config.ts` + `wrangler.config.ts` and a `cf build` script (`cf` devDependency); `cf deploy --dry-run` matched Wrangler exactly (8.68 KiB upload, DB/Analytics/AI/Assets bindings); real `cf deploy --tag cf-pilot` prod version `8c12e11f-bb8e-4b4e-bee7-29d43b0b8796`; smoke green (assets 200, GET `/api/chat` 405, POST SSE streams Workers AI). Literal `accountId` was removed from the committed config (cf falls back to `CLOUDFLARE_ACCOUNT_ID` / the signed-in account). `wrangler.jsonc` kept locally as rollback until the pilot merges; `deploy`/`dev` scripts still use Wrangler.
  - `apps/web/wrangler.toml`: misdetected as Hono (root Hono dep); would install `@cloudflare/vite-plugin`. **Pilot #2 run 2026-12-31 on branch `cursor/cf-web-pilot`:** `cf migrate` generated an assets-only `cloudflare.config.ts` but with a wrong `entrypoint: "./src/index.tsx"` (Hono misdetect) — removed entrypoint + literal `accountId`, leaving name/compat/observability/SPA `notFoundHandling` matching `wrangler.toml`; `vite.config.ts` gained `cloudflare()` plugin. `cf deploy --dry-run` matched Wrangler (18 asset files, no bindings); real `cf deploy --tag cf-web-pilot` prod `app` version `6b9ca6cb-04e8-46d7-8340-8614e39d9848`; smoke green (`/`/`/contact`/SPA-route/`manifest.json` 200, served bundle contains canonical API + agent URLs, no `agent-minimal`). Note: plugin builds chunk differently than plain `vite build` (different hashes), but `dist/` shape is preserved so Wrangler rollback still works. `wrangler.toml` kept as rollback; `deploy` script still Wrangler.
  - `packages/database/wrangler.toml`: dry-run exit 1 — `d1_databases.0.migrations_dir` requires manual migration. Database package is not a Worker; do not rewrite its `migrate:*` scripts to `cf deploy`/`cf dev`.
- [x] Fixed `scripts/deploy.ps1` (2026-12-31): added the llmchat deploy step and `llmchat` to the `-Only` ValidateSet, and reordered steps to match `.github/workflows/deploy.yml` (migrations → API → agent → llmchat → web) so `bun run deploy:all` matches the workflow.
- [x] Pointed Worker package scripts at `bunx wrangler` instead of `npx wrangler` (2026-12-31) — root `devEngines.packageManager` is Bun, so `npx` fails with `EBADDEVENGINES`. Covers `deploy`/`dev`/`migrate:*`/`check:all` scripts in api, agent, llmchat, web, and database, plus the live docs/snippets (`docs/DEPLOYMENT_GUIDE.md`, `README.md`, `wrangler.toml.example`, `DeployModal.tsx`); historical docs/plans were left untouched.

---

## 🚀 Priority 8: Agent Enhancements

### Tool Use for Agent

Tool schemas and file-operation implementations already exist
(`packages/agent/src/tools.ts` `AGENT_TOOLS`, `executeToolAction` in
`packages/agent/src/index.ts`, D1-backed with path validation):

- [x] Define tool schema for file operations
- [x] Implement file write/read tools
- [x] Add project scaffold generation
- [x] Implement code generation tools
- [x] Backend approval workflow (`approve_tool`/`reject_tool`/`get_pending_approvals`)
- [x] File versioning writes (`file_history` on API write paths)
- [x] Add approval/confirmation UI in web and mobile chat
- [x] Add file rollback (restore from `file_history`)
- [x] Record `file_history` on agent-side `upsertProjectFile` writes
- [x] Add test coverage for `packages/agent` (vitest harness + 29 tests)

### Human-in-the-Loop Flows

- [x] Design confirmation UI for critical actions
- [ ] Implement approval workflow for:
  - [ ] File modifications
  - [ ] Dependency installations
  - [ ] Configuration changes
- [ ] Add rollback capabilities

---

## 📚 Priority 9: Documentation

### User Guides

- [x] Getting Started guide (`docs/getting-started.md`)
- [ ] Template creation tutorial
- [x] CLI reference documentation (`docs/cli-reference.md`)
- [x] Mobile app usage guide (`apps/mobile/README.md`)

### Developer Documentation

- [ ] Architecture overview
- [ ] Contributing guide
- [ ] API endpoint reference
- [ ] Database schema documentation

---

## 📊 Implementation Timeline

| Priority | Items               | Status                                    |
| -------- | ------------------- | ----------------------------------------- |
| P1       | CLI Chat Bug        | ✅ Done                                   |
| P2       | Security Fixes      | ✅ Done                                   |
| P3       | CLI Enhancements    | ✅ Done                                   |
| P4       | Mobile Version Mgmt | 📋 Not implemented (see Priority 4 above) |
| P5       | Discord OAuth       | ✅ Code done (OAuth app is account-side)  |
| P6       | UI/UX Fixes         | 📋 Backlog                                |
| P7       | E2E Testing         | 🚧 In Progress (setup, CI, auth specs)    |
| P8       | Agent Enhancements  | 📋 Backlog                                |
| P9       | Documentation       | 🚧 In Progress                            |

**Legend:** ✅ Done | 🚧 In Progress | 📋 Backlog

---

## Quick Reference: Next Actions

1. **Immediate:** Test web chat code generation (chat → template → generate → view code)
2. **This Week:** Fix broken routes/buttons in web and mobile apps
3. **Next:** Create the Discord OAuth app (account-side) and set its credentials as API secrets; Discord OAuth code is already implemented
4. **Ongoing:** UI/UX fixes, E2E testing, Documentation

---

## ✅ Just Completed

### Agent Code Generation (Core Feature)

- [x] Added `generate_project` message handler to agent
- [x] Added `list_templates` message handler
- [x] Implemented in-memory code generation from templates
- [x] Agent now sends `generation_file` messages for each file
- [x] Agent sends `generation_complete` with dependencies

### Web Chat UI Enhancement

- [x] Added generated project display with file browser
- [x] Files are collapsible with syntax highlighting
- [x] Shows dependencies from template
- [x] Download button for generated code
- [x] Loading state during generation
