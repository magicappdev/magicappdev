# MagicAppDev Monorepo

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Version](https://img.shields.io/badge/version-0.0.0-orange.svg)

A comprehensive monorepo-based fullstack app building platform inspired by Expo, utilizing Turborepo for efficient monorepo management. MagicAppDev enables rapid development, customization, and deployment of apps across web and mobile platforms.

## Table of Contents

- [Project Title & Brief Description](#project-title--brief-description)
- [Key Features](#key-features)
- [Installation & Setup](#installation--setup)
- [Usage & Examples](#usage--examples)
- [Configuration & Customization](#configuration--customization)
- [Project Structure](#project-structure)
- [API Documentation](#api-documentation)
- [Contributing Guidelines](#contributing-guidelines)
- [Testing](#testing)
- [Deployment](#deployment)
- [Troubleshooting & FAQ](#troubleshooting--faq)
- [License & Attribution](#license--attribution)
- [Roadmap & Future Plans](#roadmap--future-plans)
- [Contact & Support](#contact--support)

## Project Title & Brief Description

**MagicAppDev** is a monorepo-based fullstack app building platform designed to streamline the development, customization, and deployment of web and mobile applications. It leverages Turborepo for efficient monorepo management and provides a suite of tools, including a CLI, web interface, mobile app, API, and database services.

### Target Audience

- Developers looking to rapidly build and deploy fullstack applications.
- Teams requiring a scalable and customizable platform for app development.
- Organizations needing seamless integration with AI-powered tools for code generation and error fixing.

## Key Features

- **Monorepo Structure**: Utilizes Turborepo with Bun for package management, including local/remote caching, TypeScript, and Node.js/JS as preferred languages.
- **CLI Tool**: Generate and manage app code, components, and packages with ease.
- **Template Gallery**: Built-in templates for React Native + Expo Router and Hono + Drizzle API, with client-side preview and ZIP download in the admin console.
- **Web Interface**: Interactive AI chat for app creation, hot reload preview, and prompt suggestions.
- **Mobile App**: Expo SDK 58 app with interactive AI chat, deep link authentication, and shared model picker data from `GET /ai/models`.
- **API & Database**: High-performance backend on Cloudflare Workers/D1 with integrated AI model routing, provider support, and secure Bring Your Own Key (BYOK) storage using application-layer AES-GCM encryption.
- **AI Integration**: Real-time streaming AI chat using Cloudflare Workers AI and BYOK custom providers (OpenAI, Anthropic, DeepSeek, Groq, OpenRouter, Gemini, Custom).
- **Extensibility**: Highly customizable with plugins and good debugging utilities.

## Installation & Setup

### Prerequisites

- Node.js (v22 or higher)
- Bun (v1.5 or higher; the build toolchain requires ^1.5 via `devEngines`)
- Git

### Step-by-Step Installation

1. **Clone the Repository**:

   ```bash
   git clone https://github.com/magicappdev/magicappdev.git
   cd magicappdev
   ```

2. **Install Dependencies**:

   ```bash
   bun install
   ```

3. **Set Up Environment Variables**:

   Copy package examples instead of a single root `.env`: `apps/web/.env.example` and `packages/api/.env.example`. Refer to the [Configuration & Customization](#configuration--customization) section for local development, and [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for production Cloudflare secrets.

4. **Build the Project**:

   ```bash
   bun run build
   ```

5. **Run local servers**:

   ```bash
   cd packages/api && bun run dev     # API on :8787
   cd packages/agent && bun run dev   # Agent on :8788
   cd apps/web && bun run dev         # Web on :3100
   cd apps/mobile && bun run dev      # Expo
   ```

### OS-Specific Notes

- **Windows**: Ensure that you have the latest version of Node.js and Bun installed. Use PowerShell or Git Bash for running commands.
- **macOS/Linux**: Ensure that your system has the necessary permissions for installing global packages and running scripts.

## Usage & Examples

### CLI Tool

The CLI tool, `npx create-magicappdev-app`, allows you to generate and manage app code, components, and packages. Here are some examples:

- **Generate a New App**:

  ```bash
  npx create-magicappdev-app my-app
  ```

- **Generate a Component**:

  ```bash
  npx create-magicappdev-app generate component my-component
  ```

- **Run Doctor Command for Diagnostics**:

  ```bash
  npx create-magicappdev-app doctor
  ```

### Web Interface

The web interface is hosted at `*.magicappdev.workers.dev` (Cloudflare Workers). It provides an interactive AI chat for app creation, hot reload preview, and prompt suggestions.

### Mobile App

The mobile app is built with Expo SDK 58 and Expo Router, and mirrors the features of the web interface.

> `apps/mobile` is treated as its own repo/workflow surface. For mobile-only work, use `apps/mobile` as the working root. Mobile workflow files live under `apps/mobile/.github/workflows/` in this repository and should not be confused with the root `.github/workflows/`.

## Configuration & Customization

### Environment Variables

Environment variables are configured per app/package instead of through a
single root `.env` file.

- `apps/web/.env.example` documents the public Vite variables used by the web
  app.
- `packages/api/.env.example` documents the auth-related API variables,
  including the secrets required for GitHub, Discord, and JWT signing.
- In production the API reads secrets from Cloudflare
  (`wrangler secret put`), never from the repo. `packages/api/wrangler.toml.example`
  lists them — `JWT_SECRET` and `AI_KEY_ENCRYPTION_SECRET` are required,
  `AI_GATEWAY_ID` and `TURNSTILE_SECRET_KEY` are optional. See
  [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md).

The web app only needs `VITE_*` variables. OAuth client secrets and
`JWT_SECRET` belong to `@magicappdev/api`.

### Settings

- **CLI Settings**: Configure the CLI tool by modifying the `packages/cli/src/config.ts` file.
- **Web Interface Settings**: Configure user profile and Bring Your Own Key (BYOK) AI providers via the web settings dashboard (`/settings`).
- **Mobile App Settings**: Configure user profile and BYOK settings using the mobile settings submenu and AI provider screen (`/settings/ai-provider` and `/settings/profile`).

## Project Structure

```plaintext
magicappdev/
├── .github/
├── .vscode/
├── apps/
│   ├── web/
│   └── mobile/
├── packages/
│   ├── agent/
│   ├── api/
│   ├── axiom-cloudflare-workers/
│   ├── cli/
│   ├── database/
│   ├── llmchat/
│   ├── shared/
│   └── templates/
├── docs/
├── scripts/
├── package.json
├── bun.lock
└── README.md
```

### Key Directories and Files

- **`apps/web`**: Vite + React Router web interface.
- **`apps/mobile`**: Expo SDK 58 mobile app with its own repo/workflow surface.
- **`packages/cli`**: CLI tool for generating and managing app code.
- **`packages/api`**: Hono API on Cloudflare Workers with D1 (auth, projects, AI, admin).
- **`packages/agent`**: Cloudflare Agents SDK worker (AI app builder over WebSocket).
- **`packages/llmchat`**: Standalone LLM chat worker with SSE streaming.
- **`packages/database`**: Drizzle schema and migrations for Cloudflare D1.
- **`packages/shared`**: Shared API client, model registry, utilities, and types.
- **`packages/templates`**: Template registry for generating components and apps.

## API Documentation

The API worker serves routes at the root (no `/api` prefix). Protected
route groups (`authMiddleware`): `/auth/*` (session-scoped paths),
`/projects*`, `/chat*`, `/search*`, `/ai*`, `/ai-keys*`, `/tickets*`,
`/admin*`, `/analytics*`, and `/github*`. Public endpoints: `GET /`,
`GET /health`. Responses use the envelope
`{ "success": true, "data": … }` or
`{ "success": false, "error": { "code": "…", "message": "…" } }`.

### Request/Response Examples

- **List projects** (requires a Bearer token, see below):

  ```bash
  curl https://magicappdev-api.<your-subdomain>.workers.dev/projects \
    -H "Authorization: Bearer <access-token>"
  ```

  **Response**:

  ```json
  {
    "success": true,
    "data": []
  }
  ```

### Authentication

Authentication supports email/password plus GitHub and Discord OAuth,
with JWT sessions stored in Cloudflare D1.

1. **Web/Mobile**: Use the GitHub or Discord buttons, or email/password.
2. **CLI**: Run `magicappdev auth login` to authenticate your local environment.
3. **API clients**: Send the access token as an
   `Authorization: Bearer <token>` header. Query-string tokens
   (`?token=…`) are rejected — URLs leak into logs and browser history.
   Sensitive query parameters are redacted from request logs.

## Contributing Guidelines

### Submitting Issues

1. **Search Existing Issues**: Before submitting a new issue, search the [issue tracker](https://github.com/magicappdev/magicappdev/issues) to ensure it hasn't been reported already.
2. **Create a New Issue**: If the issue doesn't exist, create a new one with a clear title and description.

### Submitting Pull Requests

1. **Fork the Repository**: Fork the repository and create a new branch for your changes.
2. **Make Changes**: Implement your changes and ensure they adhere to the coding standards.
3. **Test Your Changes**: Run the test suite to ensure your changes don't break existing functionality.
4. **Submit a Pull Request**: Submit a pull request with a clear title and description of your changes.

### Coding Standards

- Follow the existing code style and conventions.
- Use TypeScript for type safety.
- Write clear and concise commit messages.

### Testing Protocols

- Ensure all tests pass before submitting a pull request.
- Write new tests for any new functionality.
- Update existing tests if necessary.

## Testing

### Running Tests

1. **Unit Tests** (Vitest via Turborepo):

   ```bash
   bun run test
   ```

2. **Typecheck, Lint, and Format**:

   ```bash
   bun run typecheck
   bun run lint
   bun run format:check
   ```

3. **Web End-to-End Tests** (Playwright, requires installed browsers):

   ```bash
   bun run --filter=@magicappdev/web test:e2e
   ```

4. **Mobile Checks**:

   ```bash
   bun run --filter=@magicappdev/mobile check:all
   ```

## Deployment

MagicAppDev runs on Cloudflare Workers (free tier). **Deploys are manual
only** — the `.github/workflows/deploy.yml` workflow is
`workflow_dispatch`-only and never runs on push; CI and Mobile CI run
checks automatically but do not deploy. There is no Docker deployment.

### API & Database

```bash
cd packages/api
cp wrangler.toml.example wrangler.toml   # fill in account-specific IDs
bun run deploy
```

Set the required secrets (`JWT_SECRET`, `AI_KEY_ENCRYPTION_SECRET`, …)
with `bunx wrangler secret put <NAME>` — see
[docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for the full list,
bindings, verification, and rollback steps.

### Web Application

```bash
cd apps/web
bun run deploy
```

## Troubleshooting & FAQ

### Common Pitfalls

- **Dependency Issues**: Ensure all dependencies are installed correctly. Run `bun install` if you encounter dependency-related errors.
- **Environment Variables**: Local values live in `.dev.vars` (from `.env.example` files); production API secrets live in Cloudflare (`wrangler secret put`), not in a committed `.env`.
- **Build Errors**: Ensure your code adheres to the project's coding standards and TypeScript types.

### Error Messages and Solutions

- **`AUTH_CONFIG_ERROR`**: `JWT_SECRET` is not set on the API worker. Run `bunx wrangler secret put JWT_SECRET` in `packages/api`.
- **D1 binding missing in production**: Copy `packages/api/wrangler.toml.example` to `wrangler.toml`, fill in the D1/KV IDs, and redeploy. There is no `DATABASE_URL` — the database is the `DB` D1 binding.
- **`Error: Build Failed`**: Check the console output for specific errors and address them accordingly.

### FAQ

**Q: How do I update the CLI tool?**

A: Run `bun update` to update all dependencies, including the CLI tool.

**Q: Can I use MagicAppDev with other package managers?**

A: MagicAppDev is optimized for Bun, but you can use other package managers like npm or yarn with some adjustments.

**Q: How do I contribute to the project?**

A: Follow the [Contributing Guidelines](#contributing-guidelines) section for detailed instructions.

## License & Attribution

### License

MagicAppDev is licensed under the [MIT License](LICENSE).

### Attribution

- **Turborepo**: For efficient monorepo management.
- **Bun**: For fast and disk-space-efficient package management.
- **Vite + React Router**: For the web interface.
- **Expo / React Native**: For the mobile app.
- **Cloudflare**: For API and database hosting.

## Roadmap & Future Plans

### Upcoming Features

See [docs/roadmap.md](docs/roadmap.md) for the current Now / Next / Later list.

### Milestones

- **v1.0.0**: Initial release with core features.
- **v2.0.0**: Enhanced plugin system and additional templates.
- **v3.0.0**: Improved AI integration and performance optimizations.

### Known Limitations

- **Windows Support**: Some features may not work as expected on Windows due to path and permission issues.
- **Mobile App**: The mobile app is currently in beta and may have some bugs.

## Contact & Support

### Issue Tracker

For bug reports and feature requests, please use the [issue tracker](https://github.com/magicappdev/magicappdev/issues) (or [open a new issue](https://github.com/magicappdev/magicappdev/issues/new)). The in-app `/contact` page links the same real channels — there is no contact form.

### E-Mail

Direct inquiries: [dev.magicapp@gmail.com](mailto:dev.magicapp@gmail.com)

### Community Channels

- **Discord**: Join our [Discord server](https://discord.gg/PpmKS8ZTPt) for community support and discussions

### Maintainer Contact

For direct inquiries, you can contact the maintainer at [involvex](https://github.com/involvex).

## Supporting and Donating

[Sponsors](https://github.com/sponsors/involvex)
[Paypal](https://paypal.me/involvex)
