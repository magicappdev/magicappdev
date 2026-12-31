# Getting Started with MagicAppDev

Welcome to **MagicAppDev** — the AI-powered, fullstack application building platform inspired by Expo and deployed entirely on Cloudflare Workers.

---

## 🚀 Quick Start

### 1. Prerequisites

- **Bun** (required `^1.5.0`, per the root `package.json` engines/`devEngines`)
- **Node.js** (v22+)
- **Wrangler CLI** (`bun add -g wrangler`)

### 2. Clone and Install

```bash
git clone https://github.com/magicappdev/magicappdev.git
cd magicappdev
bun install
```

### 3. Run Development Servers

Build all workspaces once, then start the dev servers you need:

```bash
bun run build
```

```bash
# Start Backend API (Hono on Cloudflare Workers, :8787)
cd packages/api && bun run dev

# Start Agent worker (:8788)
cd packages/agent && bun run dev

# Start Web Frontend (Vite + React, :3100)
cd apps/web && bun run dev

# Start Mobile (Expo SDK 58)
cd apps/mobile && bun run dev
```

For API secrets locally, copy `packages/api/.env.example` values into
`packages/api/.dev.vars`; production secrets are set with
`wrangler secret put` — see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

### 4. Seed Local Database

MagicAppDev uses Cloudflare D1 for persistence. To populate your local database with demo data:

```bash
cd packages/database
bun run seed
```

To wipe all data and reseed from scratch:

```bash
cd packages/database
bun run seed --reset
```

This creates demo users, projects, chat sessions, AI keys, tickets, project files, and system logs for local development and E2E testing.

---

## 🏗️ Architecture Overview

- **`packages/api`**: Hono backend running on Cloudflare Workers, handling authentication, sessions, and AI routing.
- **`packages/database`**: Drizzle ORM schemas and migrations targeting Cloudflare D1.
- **`packages/agent`**: Stateful Cloudflare Agents SDK integration for autonomous coding loops.
- **`packages/templates`**: Handlebars-based code generation templates.
- **`packages/cli`**: `create-magicappdev-app` CLI tool published on npm.
- **`apps/web`**: Vite + React Router web application dashboard and AI chat interface.
- **`apps/mobile`**: Expo SDK 58 cross-platform mobile application.
