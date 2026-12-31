# MagicAppDev Roadmap

> **Scope:** Revival + feature work after the December 2026 modernization.
> **Mode:** Local checks first. Production deploys are manual only (no auto-deploy on push).
> **Last updated:** 2026-12-31

This file supersedes the August 2026 Phases A–C tracker. Completed items from
that tracker are preserved below.

---

## Preserved completed work

- [x] **A2** Build system consolidation — Turborepo is the single source of truth.
- [x] **A1** Rate limiting + structured request logging on the API Worker.
- ⚠️ **B1** Docker Compose quickstart cancelled. Local setup is `bun install` plus package `dev` scripts.
- [x] **B3** Database seeding utilities (`packages/database` `seed` / `--reset`).
- [x] **C1** MCP tool integration in `@magicappdev/agent`.
- [x] **C2** Lightweight Live Preview with iframe relay, CSS/SCSS bundling, and hot reload.

---

## Now (revival)

### Phase 0 — Baseline and hygiene

- [x] Resolve dirty lockfile and `bun install`.
- [x] Align Wrangler on `^4.177.0` and bump Worker `compatibility_date` values to `2026-12-30`.
- [x] Truth-up stack claims that web is Vite and mobile is Expo.
- [x] TypeScript `7.1.2` across root, packages, web, and mobile (the earlier `5.9.3` / Expo-pin split no longer applies).

### Phase 1 — Package updates

- [x] Patch/minor sweep across workspace packages.
- [x] Targeted majors that the graph required (including Expo SDK 58 peers).

### Phase 2 — Model registry

- [x] Verify live Workers AI and BYOK catalogs before hardcoding IDs.
- [x] Central registry in `packages/shared/src/constants/models.ts`.
- [x] Rewire API `/ai/models`, MagicAgent routing, llmchat, web/mobile pickers, and seed defaults.
- [x] Registry, `/ai/models` contract, and ModelRouter tests.

### Phase 3 — Expo SDK 58 + EAS

- [x] Upgrade with `bunx expo install --fix` to Expo `~58.1.5`, React Native `0.88.2`, React `19.3.0`.
- [x] Add `expo-asset`, `eas.json`, EAS Update URL, and `runtimeVersion`.
- [x] Reconcile root mobile GitHub workflows with nested `apps/mobile/.github/workflows/`.
- [ ] User-run device smoke: dev build, `magicappdev://` auth callback, SecureStore session, chat streaming.

### Phase 4 — Production revival

- [x] Local and production D1 migrations (`migrate:local` / `migrate:prod`).
- [x] `wrangler deploy --dry-run` then deploy API, agent, llmchat, and web.
- [x] CI gates: format check, Expo dependency check, mobile `check`, llmchat deploy.
- [x] Production smoke: GitHub OAuth, `/ai/models` registry payload, `/ai/chat`, llmchat SSE, agent WebSocket.
- [ ] BYOK write round-trip on an account that has a real provider key (GET currently returns an empty list).
- [x] 2026-12-31 local full-parity deploy of `c82ab46` (build → `migrate:prod` no-op → API/agent/llmchat/web). Smoke: `/health` 200, `POST /contact` 410, query-string token on `/ai/models` 401, live `/contact` shows e-mail and GitHub Issues. Authenticated `/ai/models` and chat/codegen remain user-run.

### Docs

- [x] Rewrite this roadmap with Now / Next / Later.
- [x] Truth-up `AGENTS.md`, `README.md`, and `docs/getting-started.md`.

### Web-Beta hardening

- [x] API auth accepts Bearer tokens only — query-string tokens rejected (mobile ZIP download sends the header); request logs redact sensitive query parameters, with tests.
- [x] Fake contact form removed: `POST /contact` answers 410, web contact page links e-mail and GitHub Issues.
- [x] Manual-only deployment documented: `deploy.yml` is `workflow_dispatch`-only, `packages/api/wrangler.toml.example` completed, secrets table in `docs/DEPLOYMENT_GUIDE.md`.

---

## Next

- [x] Visual builder polish on LivePreview plus agent tool-approval UX (`packages/agent/src/tools.ts`).
- [ ] CLI `generate` end-to-end against the templates registry (old B2) plus `templates sync`.
- [ ] Global search across projects and templates.
- [x] Project sharing links: opt-in read-only public snapshots (`/share/:token`, hash-only tokens) without leaking secrets.
- [ ] Embeddings/RAG over project files on `@cf/baai/bge-large-en-v1.5`.
- [x] BYOK expansion: OpenRouter and Gemini providers (registry defaults, encrypted storage, dispatch) in API and web settings.
- [ ] Mobile: Expo push notifications, offline project cache, Android deep-link reliability.
- [x] Production `AI_KEY_ENCRYPTION_SECRET` set on 2026-12-31 after a read-only D1 count showed zero `user_ai_keys` rows (safe vs the JWT fallback). `TURNSTILE_SECRET_KEY` left unset.
- [ ] Set production `AI_GATEWAY_ID` if Workers AI gateway routing is wanted (optional; unset = call Workers AI directly).
- [ ] Migrate Wrangler → `cf` CLI after evaluating the 2026-12-31 `cf migrate --dry-run` spike (`cf` 1.4.0 global via Bun). Keep Wrangler canonical until a worker deploys via `cf` and smokes green; database `migrations_dir` needs a manual path.
- [x] Production web `VITE_AGENT_URL` points at `https://magicappdev-agent.magicappdev.workers.dev`.

---

## Later

- [ ] Template marketplace / discovery; team collaboration and comments.
- [ ] Discord bot on the interactions endpoint in `AGENTS.md` (needs a real domain first).
- [ ] i18n in shared; D1 backup/restore automation (`backup.ts` exists).
- [ ] Onboarding analytics funnel.
- [ ] Mobile E2E coverage.

---

## Verification

- `bun run check:all`
- `turbo build --filter=@magicappdev/<pkg>`
- Vitest suites and Playwright web e2e
- `wrangler deploy --dry-run` for API, agent, llmchat, and web
- `bunx expo install --check`, `expo-doctor`, Android/web `expo export`
- Production smoke listed in Phase 4
