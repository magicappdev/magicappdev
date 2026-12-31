# MagicAppDev Monorepo Implementation Plan

## Overview

Develop a comprehensive monorepo-based fullstack app building platform inspired by Expo, utilizing Turborepo for efficient monorepo management. The platform will include a CLI tool, web interface, mobile app, API, database, and deployment services, enabling rapid development, customization, and deployment of apps across web and mobile.

## Core Components

- **Monorepo Structure**: Use Turborepo with Bun for package management, including local/remote caching, TypeScript, and Node.js/JS as preferred languages. Framework: Vite + React for the web app (`apps/web`).
- **CLI Tool**: Named `npx create-magicappdev-app`, similar to Ignite CLI. Features:
  - Generate/manage app code, components, packages.
  - Component generators for existing apps.
  - Package updater (dependency fixer).
  - Icon, splash image, and theme generators.
  - UI with chalk.
  - Integration with MCP (Model Context Protocol).
  - Doctor command for diagnostics.
  - Build local apps.
- **Webpage**: Hosted at `*.magicappdev.workers.dev` (Cloudflare Workers).
  - Interactive AI Chat for app creation: Prompt completion, hot reload preview, prompt suggestions.
  - Auto lint and type error fixing in chat.
  - Support for custom AI providers (API keys) or built-in.
  - GitHub repo integration, inits, deploys, CI management.
  - Theme/UI component library generator (Material/Flat, responsive designs).
  - App build manager for deployments to various providers.
  - Based on Vite + React + React Router.
- **Mobile App (Android/iOS)**: React Native-based, mirroring webpage features.
  - Includes optional packages: DevTools, Reanimated, Expo, Metro, test setups.
  - Component generators, package updater, icon/splash/theme generators.
  - MCP integration.
- **API & Database**: Deploy to Cloudflare.
  - API for backend services.
  - Database integration.
- **Shared Packages/Apps**:
  - `@magicappdev/cli`
  - `@magicappdev/mobile`
  - `@magicappdev/web`
  - `@magicappdev/api`
  - `@magicappdev/templates`
  - `@magicappdev/database`
  - `@magicappdev/shared`

## Key Features

- **Customization & Extensibility**: Highly customizable with plugins, good debugging utilities, easy deployments (Workers).
- **AI Integration**: AI-powered code generation, error fixing, and suggestions.
- **Deployment**: Seamless deploys to Cloudflare, with support for multiple providers.
- **Development Tools**: Hot reload, linting, type checking, testing setups.
- **Package Management**: Bun + Turborepo with caching.

## Repository & Publishing

- GitHub: <https://github.com/magicappdev>
- NPM: <https://www.npmjs.com/org/magicappdev>

## Project Status (December 2026)

- **Monorepo**: Fully established with Bun + Turborepo. NX fully removed — `.nxignore`, `Dockerfile.android`, `docker-compose.android.yml`, `nx.json`, `migrations.json`, and `nx-mcp` MCP references all cleaned up. `knip.json` updated to drop `nx` plugin.
- **API**: Functional Hono-based API on Cloudflare Workers with D1/Drizzle integration for Auth, Projects, and AI. Rate limiting uses Workers Rate Limiting bindings; KV is only used for OAuth sessions.
- **Auth System**: Comprehensive GitHub OAuth + Discord OAuth system implemented for Web, Mobile, and CLI. JWT and session management with signed OAuth state. Tokens are accepted as `Authorization: Bearer` headers only (no query-string tokens), and sensitive query parameters are redacted from logs.
- **Web**: Modern Vite + React application with real-time AI Chat streaming, full Project management, and live iframe-based preview with CSS/SCSS bundling.
- **Mobile**: Expo SDK 58 app with GitHub/Discord Auth, Projects listing, streaming AI Chat, Dark Mode, and native (non-Docker) Android builds.
- **CI/CD**: GitHub Actions run automated checks (format, typecheck, lint, build, tests, Expo checks) on push/PR. Production deploys are manual only — `.github/workflows/deploy.yml` is `workflow_dispatch`-only. The former contact form was removed (it only logged submissions); the contact page now links e-mail and GitHub Issues.
- **Agent**: MagicAgent deployed to Cloudflare Workers with MCP server integration (connect, call tools, remove), rate limiting on MCP WebSocket handlers, and 30s connection timeout. Self-healing `patchError` tool auto-patches preview/runtime errors. CLI `mcp test` and `mcp list` commands added for server health checks.

### Prompt → Fully-Featured App Pipeline ✅ (Completed)

#### The Problem (Fixed)

Previously, typing "Build a compound interest calculator" returned raw markdown text/code snippets — not a real exportable app.

#### Root Cause

`handleChat()` in `packages/agent/src/index.ts` parsed `SUGGEST_TEMPLATE:` from AI output but never called `handleGenerateProject()`. The frontend WebSocket event handlers (`generation_start/file/complete`) were already wired — they just never fired from the chat path.

#### What Was Built

**New App Templates** (`packages/templates/src/templates/`):

- `react-spa` — React 18 + Vite + TypeScript + Tailwind, deploys to Cloudflare Pages
- `next-app` — Next.js 14 App Router + `@cloudflare/next-on-pages` adapter
- `cf-workers-api` — Hono REST API on Cloudflare Workers + D1
- `expo-app` — Expo SDK 52 + Expo Router tab navigation (generated template; `apps/mobile` itself runs Expo SDK 58)

**Agent Wiring** (`packages/agent/src/index.ts`):

- Updated system prompts with `GENERATE: <slug> "<name>"` directive
- `handleChat()` now parses `GENERATE:` from streamed content and immediately calls `handleGenerateProject()`
- `inferTemplateSlug()` maps user intent to template slug
- `extractProjectName()` extracts a meaningful project name from the prompt
- Fallback: any message containing build/create/make intent triggers `react-spa` generation

**Download & Export** (`apps/web/src/pages/chat/page.tsx`):

- "Download ZIP" button uses real `jszip` to package all generated files
- "Push to GitHub" modal calls `POST /github/create-repo` with the user's stored OAuth token

**GitHub API Route** (`packages/api/src/routes/github.ts`):

- `POST /github/create-repo` — creates a repo and pushes all files via GitHub Contents API
- Uses the user's GitHub OAuth token from the `accounts` table
- Returns `{ repoUrl, cloneUrl, failedFiles }`

### Recent Improvements (September 2026)

#### Mobile App Bug Fixes ✅

- **Invalid hook call**: Fixed duplicate React resolution by adding `resolver.extraNodeModules` to `metro.config.js` and moving `useAgentMessages` out of `useEffect` in chat screen
- **Theme persistence**: Rewrote settings screen to use `ThemeContext` instead of local state; hacker theme now persists via `expo-secure-store`
- **Navigation**: Fixed back gesture handling in hidden tab screens (`settings/profile`, `settings/ai-provider`) to return to `/settings` instead of popping stack
- **OpenCode endpoint**: Corrected URL from `zen.opencode.ai/v1` to `opencode.ai/zen/v1` in AI provider settings
- **Profile settings**: Added "Open MagicAppDev Website" button linking to `app.magicappdev.workers.dev`
- **Async cleanup**: Added `AbortController`/cancellation flags in `index.tsx`, `chat.tsx`, and `settings.tsx` to prevent state updates on unmounted components
- **Removed conflicting hook**: Deleted `src/hooks/use-theme.ts` which shadowed the context hook and caused hook collisions

#### Mobile App Enhancements ✅

- **Dark Mode**: Implemented full dark mode support with Light/Dark/Auto theme modes
- **App Icons**: Converted all icons from JPG to PNG with transparency support
- **Metro Bundler**: Fixed SHA-1 errors and file watching issues on Windows
- **Android Build**: Fixed CMake path length issues (205→~180 chars)
- **Theme System**: Created comprehensive theme constants and ThemeProvider context

#### CLI Enhancements ✅

- **Shell Completions**: Added completions command for bash, zsh, fish, and pwsh
- **Note**: Build cache issue needs investigation for compiled output

### Known Issues & Optimizations Needed

#### Build System ✅ Consolidated

- NX fully removed; Turborepo is the single source of truth.
- `.nxignore`, `nx.json`, `project.json` files, and `migrations.json` deleted.
- `nx-mcp` removed from all MCP configs.

#### Mobile CI/CD Gaps 📱

- Mobile CI exists (`.github/workflows/mobile.yml`): typecheck, lint, Expo checks, and Android/web bundle exports; `.github/workflows/mobile-release.yml` builds a debug APK on manual `v*.*.*` tags.
- Missing: app store deployment automation (EAS) and mobile E2E/device smoke in CI (device steps stay manual by design).

#### Recommended Next Steps 🎯

1. Add EAS/app-store deployment automation for mobile releases
2. Add a user-run device smoke checklist to CI documentation (never automated against a device in use)
3. Set up E2E testing with Playwright for mobile web export

## Implementation Steps

1. [x] Set up Turborepo monorepo (NX fully removed).
2. [x] Develop CLI tool with core generators and management features.
3. [x] Build Vite + React webpage with AI chat and deployment tools.
4. [x] Create React Native app with shared features.
5. [x] Implement API and database on Cloudflare.
6. [x] Add GitHub OAuth + Discord OAuth authentication system.
7. [x] Set up CI/CD pipelines.
8. [x] Add MCP integration across components (CLI `mcp` command + agent WebSocket handlers + web settings tab).
9. [ ] Ensure extensibility with plugin system.

todoo:

- [x] apps/web packages/database wrangler configuration and linking.
- [x] Building apps/mobile - react-native app with expo-router.
- [x] Implement Settings/Profile Menu in Mobile.
- [x] Implement real AI backend logic with streaming.
- [x] Implement actual code generation in CLI and Web chat (prompt → full project).
- [x] MCP integration for developer tools (CLI + agent + web).
- [x] Update the .devcontainer.
- [x] Set up CI/CD GitHub Actions.
- [x] Fix mobile app Android build path length issues.
- [x] Fix Metro bundler SHA-1 errors on Windows.
- [x] Implement dark mode support in mobile app.
- [x] Convert app icons to PNG format.
- [x] Add shell completions command to CLI.
- [x] Consolidate build system — fully on Turborepo, NX removed.
- [x] Remove Docker-based Android build (not needed).
- [x] Fix Invalid hook call / duplicate React in mobile app.
- [x] Fix hacker theme persistence via expo-secure-store.
- [x] Fix back navigation for hidden tab screens in mobile app.
- [x] Fix OpenCode endpoint URL in mobile AI provider settings.
- [x] Add website link button in mobile profile settings.
- [x] Add `registry.generate()` method for in-memory template generation.
- [x] Wire up web app Live Preview page with real project file rendering.
- [x] Add Playwright E2E tests to main CI workflow.
- [x] Add mobile CI/CD workflows (typecheck, lint, export, release APK).
- [ ] Discord Bot for Community Server
- [ ] Add Github App Support to install MagicAppDev on User Accounts to initialize Repos, Setup Workflows.
- [ ] Add mobile app store deployment automation
- [ ] Implement plugin system for agent tools

## ADD URL endpoints for @magicappdev/web/#Agents.md

Interactions Endpoint URL
You can optionally configure an interactions endpoint to receive interactions via HTTP POSTs rather than over Gateway with a bot user.
<https://nice-example.local/api/interactions>
Linked Roles Verification URL
You can configure a verification URL to enable your application as a requirement in a server role's Links settings
<https://nice-example.local/verify-user>
Terms of Service URL
A link to your application's Terms of Service
<https://my-cool-app.com/terms-of-service>
Privacy Policy URL
A link to your application's Privacy Policy
<https://my-cool-app.com/privacy-policy>
