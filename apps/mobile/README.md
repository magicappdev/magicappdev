# MagicAppDev Mobile

Expo SDK 58 (beta-era pin: `expo ~58.1.5`, React Native `0.88.2`,
React `19.3.0`) app for MagicAppDev, built with Expo Router. It mirrors
the web app: GitHub/Discord OAuth and email/password auth via deep link,
project list and editor, streaming AI chat, BYOK provider settings, and
ZIP export download.

`apps/mobile` is its own workflow surface inside the monorepo: install
from the repo root, keep this directory as your working root for mobile
work, and note the nested `.github/workflows/mobile-ci.yml` next to the
root `.github/workflows/mobile.yml` (both run typecheck/lint; the root
CI additionally exports Android and web bundles).

## Stack

- Expo SDK 58 with Expo Router (`src/app/`, file-based routes)
- React Native 0.88.2, React 19.3.0, TypeScript 7
- `@magicappdev/shared` for the API client, model catalog, and utilities
- `expo-secure-store` for the session token, `expo-file-system/legacy`
  for the ZIP download (the token is sent as an `Authorization` header —
  the API does not accept query-string tokens)

## Get started

Install once from the monorepo root (Bun workspaces):

```bash
bun install
```

Then, from this directory:

```bash
bun run dev               # expo start
bun run android           # expo run:android (dev build)
bun run ios               # expo run:ios
```

Auth returns via the `magicappdev://auth/callback` deep link
(`MOBILE_REDIRECT_URI` on the API). The API base URL and agent URL are
configured in `src/lib/api.ts` / `src/lib/agent-websocket.ts`.

## Checks

```bash
bun run typecheck
bun run lint
bunx expo install --check
bun run check:all   # lint:fix + typecheck + expo install check + expo-doctor (non-blocking)
```

## Notes

- There is no `reset-project` script and no template starter app left in
  this directory — this README replaces the old `create-expo-app`
  template text.
- Device commands (`adb install`, `adb shell monkey`,
  `adb shell am start`, …) are run manually by the developer on their
  own physical device; do not automate them against a device in use.
- Android builds: `bun run build` exports the Android bundle
  (`expo export`); the release workflow builds a debug APK from tags.
  Store submission is handled via EAS (`eas.json`) and is not part of
  the web beta.
