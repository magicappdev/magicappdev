# Agents.md - Comprehensive Documentation

## Overview

This document provides detailed documentation for each package in the MagicAppDev project, covering architecture, dependencies, usage guidelines, and integration points. MagicAppDev is a comprehensive monorepo-based fullstack app building platform inspired by Expo, utilizing Turborepo for efficient monorepo management, enabling rapid development, customization, and deployment of apps across web and mobile with no-code capabilities.

## Mobile Repo Boundary

- Treat `apps/mobile` as its own independent repo/workflow surface inside this repository.
- When a task is scoped to mobile, interpret paths, commands, and docs relative to `apps/mobile` unless the task explicitly says it spans the root workspace.
- Mobile GitHub Actions live under `apps/mobile/.github/workflows/` in this repository. When operating as the mobile repo, treat that directory as the workflow root rather than the monorepo root `.github/workflows/`.
- Do not assume root-only commands, root `.env` files, or root workflow paths apply to mobile-only work.

## Tech Stack Overview

- **Monorepo Management**: Turborepo with Bun for package management, including local/remote caching
- **Backend**: Cloudflare Workers with Hono framework
- **Database**: Cloudflare D1 with Drizzle ORM
- **Frontend (Web)**: Vite 8 + React Router 7 + Tailwind CSS 4 with TypeScript
- **Frontend (Mobile)**: Expo SDK 58 (`expo ~58.1.5`, React Native `0.88.2`, React `19.3.0`) with Expo Router
- **Authentication**: Email/password + GitHub/Discord OAuth with JWT Bearer session management
- **AI Integration**: Shared model registry in `packages/shared/src/constants/models.ts`, served by `GET /ai/models`
- **Build System**: Turborepo with Bun workspaces
- **Testing**: Vitest for unit tests, Playwright for web E2E tests
- **Deployment**: Cloudflare Workers platform; GitHub Actions runs checks (CI/Mobile CI) automatically, production deploys are manual-only (`deploy.yml` is `workflow_dispatch`). See `docs/DEPLOYMENT_GUIDE.md`

## Discord Bot Configuration

For the community Discord server, configure the following bot settings:

- **Interactions Endpoint URL**: <https://nice-example.local/api/interactions>
  - Used to receive interactions via HTTP POSTs rather than over Gateway with a bot user.
- **Linked Roles Verification URL**: <https://nice-example.local/verify-user>
  - Configured to enable the application as a requirement in a server role's Links settings.
- **Terms of Service URL**: <https://my-cool-app.com/terms-of-service>
  - A link to the application's Terms of Service.
- **Privacy Policy URL**: <https://my-cool-app.com/privacy-policy>
  - A link to the application's Privacy Policy.

## Packages

### 1. @magicappdev/database

#### Description

Database utilities with Drizzle ORM for Cloudflare D1, providing the foundation for data persistence across all applications.

#### Architecture

- **ORM**: Drizzle ORM
- **Database**: Cloudflare D1
- **Schema Management**: Drizzle Kit
- **Tables**: `users`, `accounts` (OAuth), `sessions`, `profiles`, `projects`, `admin-api-keys`, `user_ai_keys` (for BYOK secure storage)

#### Current Status (September 2026)

- ✅ Database schema fully implemented with all core tables
- ✅ Migration system in place for both local development and production
- ✅ Integration with Cloudflare D1 completed
- ✅ Admin API keys schema added for enhanced security

#### Usage Guidelines

- Use Drizzle ORM for database operations.
- Ensure proper schema management using Drizzle Kit (`bun run generate`).
- Use `migrate:prod` to apply migrations to Cloudflare D1.
- Relations are currently handled manually via joined queries in the API to ensure stability in the Worker environment.

#### Next Steps

- [ ] Implement proper relation handling in Drizzle ORM
- [ ] Add database seeding utilities
- [ ] Implement database backup and recovery procedures

### 2. @magicappdev/shared

#### Description

Shared utilities, types, and constants for MagicAppDev, providing a consistent foundation across all packages and applications.

#### Architecture

- **API Client**: Unified `ApiClient` with support for JWT authentication, token refreshing, and Server-Sent Events (SSE) streaming.
- **Types**: Unified application types (User, Project, AiMessage) and API request/response contracts.
- **Utilities**: Logger, validation, and standard string manipulation tools.
- **Constants**: Theme constants, default configurations, shared values, and the Workers AI / BYOK model registry.

#### Current Status (September 2026)

- ✅ API Client with full authentication support
- ✅ Comprehensive type definitions for all core entities
- ✅ Utility functions for common operations
- ✅ Theme constants for mobile application
- ✅ Validation schemas using Zod
- ✅ Central model registry (`WORKERS_AI_MODELS`, `BYOK_DEFAULT_MODELS`, `MODEL_CATALOG`)

#### Integration Points

- **Web & Mobile**: Both applications use the shared `ApiClient` for all backend communication.
- **CLI**: Utilizes shared types and utilities for consistent behavior.
- **Templates**: Leverages shared types and schemas for template generation.

#### Next Steps

- [ ] Add more utility functions for common operations
- [ ] Implement internationalization support
- [ ] Add performance monitoring utilities

### 3. @magicappdev/api

#### Description

Backend API built with Hono and deployed on Cloudflare Workers, providing the core backend functionality for all applications.

#### Architecture

- **Framework**: Hono for lightweight HTTP handling
- **Authentication**: Email/password + GitHub/Discord OAuth2 flow with JWT session management. Only `Authorization: Bearer` headers are accepted (no query-string tokens); sensitive URL parameters are redacted from logs.
- **AI Gateway & BYOK**: Routing through Cloudflare AI Gateway, plus support for user-configured custom AI providers (OpenAI, Anthropic, DeepSeek, Groq, OpenRouter, Gemini, Custom) using application-layer AES-GCM encryption for stored API keys.
- **Security**: Robust CORS configuration and `authMiddleware` for protecting sensitive endpoints.
- **Streaming**: Real-time streaming capabilities for AI responses.

#### Current Status (September 2026)

- ✅ Full authentication system with GitHub OAuth
- ✅ JWT session management with refresh tokens
- ✅ AI integration with streaming responses
- ✅ Project management endpoints
- ✅ Admin API endpoints with key-based authentication
- ✅ CORS configuration for web application
- ✅ Cloudflare AI Gateway integration

#### Usage Guidelines

- All endpoints should use the `authMiddleware` for authentication where required.
- Use streaming endpoints for AI responses to provide real-time feedback.
- Implement proper error handling and logging for all endpoints.

#### Next Steps

- [x] Add rate limiting to prevent abuse (Workers Rate Limiting bindings)
- [x] Implement request/response logging for debugging (structured JSON, sensitive query parameters redacted)
- [ ] Add more comprehensive API documentation

### 4. @magicappdev/cli

#### Description

Command-line interface tool for creating and managing MagicAppDev apps, providing a no-code experience for developers to quickly scaffold applications.

#### Architecture

- **Framework**: Commander.js for CLI argument parsing
- **Generators**: Template-based code generation
- **UI**: Chalk for colored terminal output
- **Completions**: Shell completion support for bash, zsh, fish, and pwsh

#### Current Status (September 2026)

- ✅ Basic CLI structure with command parsing
- ✅ Shell completions for major shells
- ✅ Project scaffolding capabilities
- ✅ Package management utilities
- ✅ Version 0.0.8 published to npm

#### Usage Guidelines

- Use the CLI to create new projects with `npx create-magicappdev-app`.
- Leverage shell completions for improved developer experience.
- Use the doctor command for diagnostics and troubleshooting.

#### Templates Command

The `templates` command manages app templates fetched from the standalone `magicappdev/templates` GitHub repo:

```bash
magicappdev templates list              # List available templates
magicappdev templates info <name>       # Show template details
magicappdev templates download <name>   # Download and cache a template
magicappdev templates sync              # Refresh local template index
magicappdev templates status            # Show cache status
magicappdev templates delete <name>     # Remove cached template
```

Templates are cached at `~/.magicappdev/templates/`. The GitHub API client (`packages/cli/src/lib/github.ts`) fetches template index, metadata, and files from `raw.githubusercontent.com/magicappdev/templates/main`.

#### Next Steps

- [ ] Implement actual code generation in CLI
- [ ] Add MCP integration for developer tools
- [ ] Implement more comprehensive project templates
- [ ] Add interactive project configuration wizard

### 5. @magicappdev/templates

#### Description

App templates and generators for MagicAppDev, providing the foundation for no-code application generation.

#### Architecture

- **Templates**: Handlebars-based templates for apps, components, and screens
- **Generators**: Template generation utilities
- **Registry**: Template registry for management

#### Dependencies

- `@magicappdev/shared`: Shared utilities and types
- `handlebars`: Templating engine
- `tslib`: Runtime library for TypeScript

#### Dev Dependencies

- `@types/node`: Type definitions for Node.js
- `typescript`: TypeScript compiler
- `vitest`: Testing framework

#### Current Status (September 2026)

- ✅ Basic template structure in place
- ✅ Handlebars-based templating system
- ✅ Template registry for management
- ✅ Integration with shared utilities
- ✅ React Native + Expo Router template with postInstall hints
- ✅ Hono + Drizzle API template with drizzle.config.ts, sample schema, and parameterized compatibility_date

#### Usage Guidelines

- Use Handlebars for template generation.
- Leverage shared utilities for consistent functionality.
- Ensure proper template management using the registry.

#### Integration Points

- **Shared Package**: Utilizes shared utilities and types from `@magicappdev/shared`.
- **CLI**: Designed to work with CLI for template generation.
- **Apps**: Designed to generate templates for apps, components, and screens.

#### Next Steps

- [ ] Expand template library with more app types
- [ ] Implement component-level templates
- [ ] Add template validation and testing

### 6. @magicappdev/agent

#### Description

AI agent integration using Cloudflare Agents SDK, providing intelligent code generation and project management capabilities.

#### Architecture

- **AI Framework**: Cloudflare Agents SDK
- **Deployment**: Cloudflare Workers
- **Integration**: Connected to AI Gateway for model routing
- **State Management**: Durable Objects for persistent state

#### Current Status (September 2026)

- ✅ Basic agent structure implemented
- ✅ Cloudflare Workers deployment setup
- ✅ Integration with AI Gateway
- ✅ Minimal and test deployment configurations

#### Usage Guidelines

- Use the agent for intelligent code generation and project management.
- Leverage Durable Objects for maintaining state across sessions.
- Implement proper error handling for AI operations.

#### Next Steps

- [ ] Implement advanced agent capabilities
- [ ] Add more sophisticated tool use
- [ ] Implement agent-led project setup wizard

### 7. @magicappdev/llmchat

#### Description

LLM chat integration for AI-powered conversations within applications, providing the foundation for the no-code chat interface.

#### Architecture

- **Chat Framework**: WebSocket-based real-time communication
- **AI Integration**: Connected to AI Gateway for model access
- **Deployment**: Cloudflare Workers
- **Streaming**: Real-time streaming of AI responses

#### Current Status (September 2026)

- ✅ Basic chat functionality implemented
- ✅ WebSocket-based real-time communication
- ✅ AI Gateway integration
- ✅ Streaming responses for real-time feedback

#### Usage Guidelines

- Use the chat component for AI-powered conversations.
- Implement proper error handling for AI operations.
- Leverage streaming for improved user experience.

#### Next Steps

- [ ] Add more sophisticated conversation management
- [ ] Implement conversation history
- [ ] Add context-aware responses

## Applications

### 1. @magicappdev/web

#### Description

Vite + React Router web application providing the primary user interface for MagicAppDev, including AI chat, project management, and no-code app generation capabilities.

#### Architecture

- **Framework**: Vite 8 with React Router 7 and TypeScript
- **UI**: Tailwind CSS 4 for styling
- **State Management**: React Context API
- **Authentication**: GitHub OAuth with JWT
- **Real-time**: WebSocket connection for AI chat
- **Deployment**: Cloudflare Workers (static assets SPA)

#### Current Status (December 2026)

- ✅ Modern Vite + React Router application structure
- ✅ Real-time AI Chat with streaming
- ✅ Project management interface
- ✅ GitHub OAuth integration
- ✅ Responsive design with Tailwind CSS
- ✅ Admin interface for management
- ✅ Comprehensive settings page including User Profile management and BYOK AI Provider configuration

#### Usage Guidelines

- Use the web application as the primary interface for MagicAppDev.
- Leverage the AI chat for code generation and project assistance.
- Use the project management interface for organizing and tracking projects.

#### Next Steps

- [ ] Add real-time UI preview for generated code
- [ ] Implement more sophisticated project management features
- [ ] Add collaborative features for teams

### 2. @magicappdev/mobile

#### Description

Expo Router mobile application mirroring the web interface features, providing on-the-go access to MagicAppDev capabilities.

#### Architecture

- **Framework**: Expo SDK 58 with Expo Router and React Native 0.88
- **UI**: React Native components with custom styling
- **State Management**: React Context API
- **Authentication**: GitHub OAuth with JWT
- **Real-time**: WebSocket connection for AI chat
- **Themes**: Light/Dark/Auto theme support

#### Current Status (December 2026)

- ✅ Expo Router with Expo development builds
- ✅ GitHub Auth integration
- ✅ Projects listing interface
- ✅ Streaming AI Chat
- ✅ Dark Mode support with Light/Dark/Hacker themes
- ✅ Theme persistence via expo-secure-store
- ✅ App icons converted to PNG with transparency
- ✅ Metro bundler fixes for Windows
- ✅ Android build path length issues resolved
- ✅ Settings submenu with User Profile management and BYOK AI Provider configuration
- ✅ Invalid hook call / duplicate React resolution fixed
- ✅ Back navigation fixed for hidden tab screens
- ✅ OpenCode endpoint corrected to opencode.ai/zen/v1
- ✅ Website link added in profile settings
- ✅ Expo SDK 58, EAS Build profiles in `apps/mobile/eas.json`, and EAS Update channels
- ✅ Chat and BYOK settings read the shared model registry / `GET /ai/models`

#### Usage Guidelines

- Use the mobile application for on-the-go access to MagicAppDev.
- Leverage the AI chat for code generation and project assistance.
- Use the theme system for a consistent user experience.

#### Next Steps

- [ ] Implement more sophisticated mobile-specific features
- [ ] Add offline capabilities
- [ ] Implement push notifications

## CI/CD & Infrastructure

### GitHub Actions

- **ci.yml**: Formatting check, lint, typecheck, build, tests, Expo dependency check, mobile `check:all`, Playwright, knip, audit.
- **deploy.yml**: D1 production migrations, then API, agent, llmchat, and web deploys on merge to `main`.
- **mobile.yml** / **mobile-release.yml**: Root monorepo mobile CI, export, optional EAS Build/Update when `EXPO_TOKEN` is set.
- Nested `apps/mobile/.github/workflows/` stays the workflow root when operating as the mobile repo.

### Build System

- **Turborepo**: Primary build system with caching
- **Bun**: Package management with workspaces

### Current Issues & Optimizations Needed

#### Mobile CI/CD Gaps 📱

- Device smoke tests remain a manual step
- EAS jobs skip cleanly until `EXPO_TOKEN` is configured in GitHub secrets

#### E2E Testing Gaps 🧪

- Missing mobile app E2E tests

#### Integration Gaps 🔗

- Agent MCP tools are implemented; broader product MCP surfaces are still incomplete
- Code generation not fully implemented in CLI
- Docker-Compose quickstart not available

#### Community Features 🚀

- Discord bot not implemented for community server

## 🚀 Development Roadmap

### Phase 1: Foundation (Completed)

- Monorepo setup, Database schema, Core API, Basic Auth.

### Phase 2: AI Orchestration (In Progress)

- [x] Stateful MagicAgent with Cloudflare Agents SDK.
- [x] Model Routing (Fast/Complex/Code).
- [x] Real-time streaming AI responses.
- [x] Agent-driven template selection.
- [x] Agent-led project setup wizard.

### Phase 3: No-Code Capabilities (In Progress)

- [x] Basic project scaffolding.
- [x] AI-powered code generation.
- [x] Real-time UI preview.
- [ ] Visual app builder interface.
- [ ] Template marketplace.

### Phase 4: Automation & Scaling (Upcoming)

- [x] AI Issue Reviewer Agent.
- [ ] Automated code fixers.
- [ ] Advanced CI/CD pipelines.
- [ ] Mobile app store deployment automation.
- [ ] E2E testing with Playwright.

## 📝 TODO List

### High Priority

- [x] Implement `MagicAgent` tool calling for `registry.generate()`.
- [x] Add real-time UI preview in Web app using the generated code.
- [ ] Consolidate Nx and Turborepo build systems. // already removed
- [x] Implement E2E testing suite with Playwright.
- [x] Add automated mobile app deployment to CI/CD.

### Medium Priority

- [ ] Enhance mobile deep-link reliability on Android.
- [ ] Implement global search across templates and projects.
- [ ] Add Docker-Compose Quickstart for App Developing.
- [ ] Implement Discord bot with interactions endpoint and linked roles verification.

### Low Priority

- [ ] Add more comprehensive API documentation.
- [x] Implement database seeding utilities.
- [ ] Add internationalization support.
- [ ] Implement offline capabilities for mobile app.

## Commands

Always run from the repo root with Bun:

- `bun install`
- `bun run check:all`
- `bun run build`
- `bun run typecheck`
- `bun run test`
- `bun run expo:check`
- `cd packages/api && bun run dev`
- `cd packages/agent && bun run dev`
- `cd apps/web && bun run dev`
- `cd apps/mobile && bun run dev`

## Layout

- `apps/web` — Vite + React Router
- `apps/mobile` — Expo Router (own workflow surface)
- `packages/api`, `packages/agent`, `packages/llmchat` — Cloudflare Workers
- `packages/shared` — types, ApiClient, model registry
- `packages/database` — Drizzle / D1
- `docs/roadmap.md` — Now / Next / Later

## Conventions

- Local TypeScript imports use explicit `.js` extensions, except `@magicappdev/shared` source, which stays extensionless because Metro bundles it.
- Workspace packages use the `@magicappdev/` prefix.
- Model IDs come from `packages/shared/src/constants/models.ts`.

## Gotchas

- Use `bunx expo install --fix`, not `npx expo install --fix` (`devEngines` is Bun).
- Local Worker deploys should use PATH `wrangler` or `bunx wrangler`; `npx wrangler` fails with `EBADDEVENGINES` because the package manager is Bun.
- `expo-doctor` npm-explain checks fail in this Bun workspace; treat those three failures as non-blocking.
- Mobile lint ignores live in root `bunfig.toml` `[lint]`: `dist/`, `dist-web/`, `dist-android/`, `android/`, and `.expo`.
- `bun fmt`, `bun lint`, and `bun check` require Bun 1.5+. CI pins `1.5.0`.
- Root, mobile, and llmchat aggregate scripts are `check:all` so `bun check` is the typechecker.
- Workspace TypeScript is `7.1.2`. Expo SDK 58 still expects `typescript@~6.0.3`, so `apps/mobile/package.json` excludes `typescript` from `expo install --check`.
- Shared `scripts/fix-imports.js` must rewrite both `./` and `../` dist imports to `.js` so Node ESM can load `@magicappdev/shared/api`.
- Production web chat must target `magicappdev-agent`, not `magicappdev-agent-minimal`.
- Wrangler config files under `packages/*` and `apps/*` are gitignored.
- After `packages/agent` is deployed with cf Durable Object `exports`, do not roll back with `wrangler.toml` (`migrations` and `exports` are mutually exclusive). Use `bunx wrangler rollback` to the previous version.
- `@magicappdev/llmchat` needs `"type": "module"` in `package.json`; without it, `cf build` emits `MODULE_TYPELESS_PACKAGE_JSON` when Node loads `cloudflare.config.ts`.
- Root `.gitattributes` pins `eol=lf`. On Windows, `core.autocrlf=true` without that file produces phantom `modified` files with empty `git diff`.

## Current work

See `docs/roadmap.md`. Revival phases 0–4 landed and `c82ab46` was deployed locally on 2026-12-31; remaining Now items are user-run device smoke and a BYOK write round-trip. Wrangler → `cf` CLI pilots #1–#4 (llmchat, web, API, agent) have deployed and smoked green; merge of the agent PR and switching deploy scripts to `cf` remain.

## Learned preferences

- User runs ADB / physical-device installs themselves.
- Do not print secret values, tokens, or account IDs in chat.

## Learned workspace facts

- Web is Vite 8 + React Router 7.
- Mobile is Expo SDK 58.
- Default Workers AI chat model is `@cf/google/gemma-4-26b-a4b-it`.
- `/ai*` API routes require auth.

## Conclusion

This document provides a comprehensive overview of the architecture, dependencies, usage guidelines, and integration points for each package and application in the MagicAppDev project. Use this documentation to ensure consistency and maintainability across all components. The project is focused on building a full-stack framework for people to build mobile and web apps with no-code capabilities, including a website with agent chat, mobile app, and CLI to generate code setups, all hosted on Cloudflare Workers and designed to be free-tier compatible.

## Development Guidelines for Agentic Coding

### 1. Build, Lint, and Quality Commands

Always run these commands from the root directory using Bun.

- **Build Everything**: `bun run build` (uses Turborepo)
- **Build Package**: `turbo build --filter=@magicappdev/<package-name>`
- **Format Code**: `bun run format` (runs `bun fmt`)
- **Fix Linting**: `bun run lint:fix` (runs `bun lint --fix`)
- **Typecheck All**: `bun run typecheck` (Turborepo + `bun check`)
- **Full Check**: `bun run check:all` (turbo build+lint+typecheck+test, then mobile check:all)

### 2. Code Style Guidelines

#### Formatting (`bun fmt`)

Adhere to the `[fmt]` section in `bunfig.toml`:

- **Width**: 80 characters
- **Indentation**: 2 spaces (no tabs)
- **Semicolons**: Required
- **Quotes**: Double quotes
- **Trailing Commas**: All (arrays, objects, imports)
- **Arrow Functions**: Avoid parentheses for single parameters (`x => x`)

#### Imports & Modules

- **Extensions**: Always use explicit `.js` extensions for local imports in TypeScript files (e.g., `import { foo } from "./foo.js"`).
- **Organization**: Imports are automatically sorted by `bun fmt` (`sortImports`).
- **Workspace Packages**: Use `@magicappdev/` prefix for internal dependencies.

#### TypeScript & Types

- **Strict Mode**: `strict: true` is enabled. Avoid `any` unless absolutely necessary.
- **Inference**: Use Type Inference for local variables.
- **Schema Types**: Export inferred types from Drizzle schemas:
  ```typescript
  export type User = typeof users.$inferSelect;
  export type NewUser = typeof users.$inferInsert;
  ```
- **Interfaces**: Prefer `interface` for public APIs and props.
- **Utility Types**: Use `Record<string, unknown>` for generic objects instead of `object` or `any`.

#### Naming Conventions

- **Variables/Functions**: `camelCase`
- **Components/Types/Interfaces**: `PascalCase`
- **Files**: `kebab-case.ts` or `kebab-case.tsx`
- **Constants**: `UPPER_SNAKE_CASE`
- **Database Tables/Columns**: `snake_case`

#### Error Handling

- **API Requests**: Always check `response.ok` before parsing JSON.
- **Error Extraction**: Parse error messages from the backend response:
  ```typescript
  const errorData = await response.json().catch(() => ({}));
  const message = errorData.error?.message || "Request failed";
  throw new Error(message);
  ```
- **API Format**: Backend errors follow `{ success: false, error: { code, message } }`.
- **Validation**: Use Zod schemas for request body validation.

#### React Patterns (Web & Mobile)

- **Components**: Use functional components with hooks.
- **Ref Forwarding**: Use `forwardRef` for UI components:
  ```typescript
  export const Button = forwardRef<HTMLButtonElement, ButtonProps>(...)
  ```
- **Styling**:
  - **Web**: Tailwind CSS utility classes with `cn()` helper. Avoid inline styles.
  - **Mobile**: `StyleSheet.create()` for native components. Use theme constants from `@magicappdev/shared`.
- **Context**: Use React Context for global state (Auth, Theme).

#### Database & API (Cloudflare)

- **Drizzle**: Define schemas in `packages/database/src/schema/`. Export the combined schema object in `index.ts`.
- **Hono API**: Use the middleware pattern for auth: `app.use("/path/*", authMiddleware)`.
- **Auth**: Access the authenticated user via `c.get("userId")` in Hono.
- **Environment**: Access variables through `c.env` (e.g., `c.env.DB`, `c.env.JWT_SECRET`).

#### Comments

- **Minimalism**: Write self-documenting code. Use comments only for "why", not "what".
- **JSDoc**: Use sparingly for complex exported utilities.

### 3. Testing and Quality Assurance

- **Framework**: Vitest is used for unit and integration tests.
- **Execution**: Run `bun run test` to execute all tests in the workspace.
- **Continuous Integration**: GitHub Actions runs linting, typechecking, and tests on every push.
- **Pre-commit Workflow**: Husky and lint-staged ensure code quality before commits.
