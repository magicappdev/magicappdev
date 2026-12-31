# Deployment Guide

MagicAppDev deploys to Cloudflare Workers (free tier) and runs only
automated checks in GitHub Actions. **Nothing deploys automatically on
push**: the deploy workflow is manual-only (see
[GitHub Actions](#github-actions-manual-deploys) below). No paid services
are required at any step.

Stack, verified against the code: Vite + React web app (`apps/web`),
Hono API on Cloudflare Workers with D1 (`packages/api`), Cloudflare
Agents worker (`packages/agent`), llmchat worker (`packages/llmchat`),
and the Expo SDK 58 mobile app (`apps/mobile`, developed and smoked on a
physical device by the developer — never from CI).

## Prerequisites

- Bun `^1.5.0` and Node.js 22 (`bun install` at the repo root)
- A Cloudflare account with Workers, D1, KV, and Workers AI enabled
  (all available on the free plan)
- Wrangler: `bunx wrangler login`

## 1. Cloudflare resources

Create the D1 database and the KV namespace once per account:

```bash
bunx wrangler d1 create magicappdev-db
bunx wrangler kv namespace create RATE_LIMIT_KV
```

Then apply the Drizzle migrations from `packages/database` (it uses its
own gitignored `wrangler.toml` with the `DB` D1 binding):

```bash
cd packages/database
bun run migrate:local   # local state under ../../.wrangler/state
bun run migrate:prod    # remote production database
```

## 2. API (`packages/api`)

```bash
cd packages/api
cp wrangler.toml.example wrangler.toml   # fill in account-specific IDs
```

`wrangler.toml.example` already declares everything the code binds:
Workers AI (`AI`), D1 (`DB`), KV (`RATE_LIMIT_KV`, OAuth sessions only),
and the five Workers Rate Limiting bindings (`RATE_LIMITER`,
`RATE_LIMITER_AUTH`, `RATE_LIMITER_AI`, `RATE_LIMITER_PROJECTS`,
`RATE_LIMITER_ADMIN`). Non-secret configuration (`ENVIRONMENT`,
`FRONTEND_URL`, OAuth client IDs and redirect URIs) goes in `[vars]`.

### Secrets

Secrets are never stored in `wrangler.toml` or the repo. Set each one
with `bunx wrangler secret put <NAME>` (from `packages/api`). This list is
verified against `packages/api/src/types.ts` and the actual `c.env.*`
reads in the API source:

| Secret                                                                 | Required?              | Effect                                                                                                                                           |
| ---------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `JWT_SECRET`                                                           | **Yes**                | Signs auth tokens. Auth middleware answers `500 AUTH_CONFIG_ERROR` without it.                                                                   |
| `AI_KEY_ENCRYPTION_SECRET`                                             | **Yes for BYOK**       | Encrypts user-provided AI keys (AES-GCM). Falls back to `JWT_SECRET` when unset — set a distinct value so JWT rotation cannot break stored keys. |
| `AI_GATEWAY_ID`                                                        | No                     | Workers AI gateway routing. Unset = call Workers AI directly. It is an identifier, not a credential, so `[vars]` is fine too.                    |
| `TURNSTILE_SECRET_KEY`                                                 | No (set in production) | When set, auth flows require a valid Turnstile token. When unset the check is skipped.                                                           |
| `ADMIN_API_KEYS`                                                       | No                     | Comma-separated admin keys (admin routes + rate-limit bypass).                                                                                   |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` / `GITHUB_REDIRECT_URI`    | No                     | GitHub OAuth. Client ID/redirect may live in `[vars]`; the secret must not.                                                                      |
| `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` / `DISCORD_REDIRECT_URI` | No                     | Discord OAuth, same split as GitHub.                                                                                                             |

`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_AI_API_KEY`, and
`OPENROUTER_API_KEY` are declared in the `Env` type but currently never
read at runtime — users bring their own provider keys (BYOK), stored
encrypted in D1. Do not set them.

Local development: copy the values from `packages/api/.env.example`
into `packages/api/.dev.vars` (gitignored) and run `bun run dev`.

### Deploy

```bash
cd packages/api
bunx wrangler deploy --dry-run   # validate first
bun run deploy
```

## 3. Web, agent, and llmchat

Each worker deploys from its own directory with its gitignored
`wrangler.toml`/`wrangler.jsonc` filled in for your account:

```bash
cd apps/web && bun run deploy
cd ../../packages/agent && bun run deploy
cd ../llmchat && bun run deploy
```

Production web builds need the public Vite variables from
`apps/web/.env.example` (`VITE_API_URL`, `VITE_AGENT_URL`) pointing at
the deployed workers.

## 4. GitHub Actions (manual deploys)

- `.github/workflows/ci.yml` and `.github/workflows/mobile.yml` run
  automatically on pushes and pull requests. They only check: format,
  typecheck, lint, build, tests, Expo checks, `knip`, and the security
  audit. **They never deploy.**
- `.github/workflows/deploy.yml` is **manual-only**
  (`workflow_dispatch`). Automatic deployment on push to `main` is
  intentionally disabled. To deploy from GitHub: _Actions → Deploy → Run
  workflow_. It expects the repository secrets `CLOUDFLARE_API_TOKEN`
  and `CLOUDFLARE_ACCOUNT_ID`, then runs database migrations and deploys
  API, agent, llmchat, and web.
- `.github/workflows/mobile-release.yml` builds a debug APK only when a
  `v*.*.*` tag is pushed manually — tagging is always an explicit act.

Prefer deploying locally with the commands above when you already have
Wrangler authenticated; use the manual workflow only as a clean-room
alternative.

`scripts/deploy.ps1` (`bun run deploy:all`) matches `deploy.yml`: D1
migrations, then API, agent, llmchat, and web. Use
`-Only <api|agent|llmchat|web>` to deploy a single worker.

On this Bun workspace, `npx wrangler` fails because root
`devEngines.packageManager` is Bun, so the package scripts call
`bunx wrangler` (the pinned `wrangler` dependency) instead.

### Pending: Wrangler → cf CLI migration

`cf` 1.4.0 is installed globally via Bun and authenticated. A read-only
`cf migrate --dry-run` spike ran on 2026-12-31 for the API, agent,
llmchat, web, and database configs. Wrangler `4.177.0` remains the
canonical deploy CLI until a worker is migrated, deployed via `cf`, and
smoked green. Do not drop the gitignored Wrangler files yet. The
database dry-run exited because D1 `migrations_dir` needs a manual
migration; `packages/database` is not a Worker.

llmchat pilot (2026-12-31, branch `cursor/cf-llmchat-pilot`): `cf migrate`
generated `cloudflare.config.ts`/`wrangler.config.ts` and a `cf build`
script; `cf deploy --dry-run` matched Wrangler (same upload size and
bindings), a real `cf deploy` (tag `cf-pilot`) replaced prod, and smoke
passed (assets 200, chat SSE streaming). The generated config carries no
`accountId` — cf falls back to `CLOUDFLARE_ACCOUNT_ID` or the signed-in
account. `wrangler.jsonc` remains the rollback path (`bunx wrangler deploy
-c wrangler.jsonc` in `packages/llmchat`) until the pilot merges.

Web pilot #2 (2026-12-31, branch `cursor/cf-web-pilot`): `cf migrate`
misdetected the Vite SPA as Hono and generated a wrong
`entrypoint: "./src/index.tsx"`; removing the entrypoint (assets-only,
matching `wrangler.toml`: `dist` + SPA fallback) and the literal
`accountId` gave a `cloudflare.config.ts` equivalent to Wrangler, with
`cloudflare()` added to `vite.config.ts`. `cf deploy --dry-run` matched
Wrangler (18 files, no bindings); a real `cf deploy` (tag `cf-web-pilot`)
replaced prod and smoke passed, including canonical API/agent URLs in the
served bundle. Rollback remains `bunx wrangler deploy -c wrangler.toml` in
`apps/web` (`dist/` output shape is unchanged by the plugin build).

API pilot #3 (2026-12-31, branch `cursor/cf-api-pilot`): `cf migrate`
warned that Hono 5.0.7 is not officially supported and installed
`@cloudflare/vite-plugin`. The plugin and generated `vite.config.mts`
were removed because the API is not a Vite app (`tsc` build; Wrangler
bundles `src/index.ts`). `cf build` delegated to Wrangler, which is why
the unsupported-Hono warning was treated as a verification gate rather
than a blocker. `cloudflare.config.ts` keeps the worker name, entrypoint,
`nodejs_compat`, observability, D1 by name, AI, and the non-secret
`[vars]`; `accountId` is omitted. KV bindings require the existing
namespace id to target `RATE_LIMIT_KV` (name is not supported; omitting
the id would auto-provision a new namespace on `cf deploy`). Dry-run
matched Wrangler (same upload size, bindings, and vars). A real
`cf deploy` (tag `cf-api-pilot`) replaced prod; smoke passed, including
unauthenticated `/ai/models` returning 401 (JWT secret intact on the new
version). Rollback remains `bunx wrangler rollback` or
`bunx wrangler deploy -c wrangler.toml` in `packages/api`.

Agent pilot #4 (2026-12-31, branch `cursor/cf-agent-pilot`): `cf migrate`
detected Framework Static, but the generated `cloudflare.config.ts` kept
`entrypoint: "src/index.ts"` with no assets and no Vite plugin. Literal
`accountId` and the D1 id were removed (D1 stays bound by name
`magicappdev-db`). KV `AI_CACHE` keeps the existing namespace id because
cf cannot bind KV by name. Durable Objects are expressed as sqlite
`exports` for `MagicAgent`, `IssueReviewer`, and `FeatureSuggester`, with
matching `bindings.durableObject` entries so existing `env.*` routing
keeps working. `cf build` delegated to Wrangler. Dry-run matched Wrangler
(3182.34 KiB / gzip 615.06 KiB upload; same DO, KV, D1, AI, and
`ENVIRONMENT` bindings). A real `cf deploy` (tag `cf-agent-pilot`)
replaced prod; smoke passed (`GET /` 200, `GET /api/reviewer/global` 200,
WebSocket `/agents/magic-agent/default` 101). After a Worker is deployed
with Durable Object `exports`, Cloudflare rejects a later deploy that
uses the legacy `migrations` array, so rollback is
`bunx wrangler rollback` to the previous version rather than
`bunx wrangler deploy -c wrangler.toml`. Agent `tsconfig.json`
does not include generated `.cloudflare/types`, because those types
conflict with the existing custom `WorkerAi` `Env` binding.

## 5. Verification

Run the same gates CI runs, from the repo root:

```bash
bun run format:check
bun run typecheck
bun run lint
bun run build
bun run test
bun run expo:check
bun run --filter=@magicappdev/mobile check:all
```

After an API deploy, smoke-test the public and authenticated surfaces:

```bash
curl https://magicappdev-api.<your-subdomain>.workers.dev/health
curl -H "Authorization: Bearer <user-access-token>" \
  https://magicappdev-api.<your-subdomain>.workers.dev/ai/models
```

## 6. Rollback

- Single worker: `bunx wrangler rollback` in that worker's directory.
- Code change: `git revert <commit>` on `main`, then redeploy manually
  as above. Never force-push to `main`.
- Database: migrations are additive; fix forward with a new migration
  instead of editing D1 by hand.

## 7. Mobile

`apps/mobile` runs on Expo SDK 58 (`expo ~58.1.5`, React Native
`0.88.2`). From the repo root after `bun install`:

```bash
cd apps/mobile
bun run dev                # Expo dev server
bun run typecheck
bun run lint
bunx expo install --check
```

Device steps (`adb install`, `adb shell monkey`, `am start`, …) are run
by the developer on their own physical device; automation must not
interfere with a device that is in active use. Store submission uses
EAS (`apps/mobile/eas.json`) and is out of scope for the web beta.
