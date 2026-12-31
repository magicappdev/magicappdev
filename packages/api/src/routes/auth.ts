/**
 * Authentication routes
 */

import { accounts, profiles, sessions, users } from "@magicappdev/database";
import { verifyTurnstile } from "../utils/turnstile.js";
import { eq, and, desc } from "@magicappdev/database";
import type { AppContext } from "../types.js";
import { sign, verify } from "hono/jwt";
import bcrypt from "bcryptjs";
import { Hono } from "hono";

export const authRoutes = new Hono<AppContext>();

// KV-backed OAuth session storage.
// Using KV ensures sessions are accessible across all Cloudflare Worker instances,
// which is required because the callback worker (that stores the session) and the
// check-session worker (that reads it) may be different instances.
const KV_SESSION_PREFIX = "oauth_session:";
const OAUTH_SESSION_TTL_SECONDS = 120; // 2 minutes

// Local dev fallback for when KV is not available (e.g. unit tests without wrangler)
const _localSessionFallback = new Map<
  string,
  { accessToken: string; refreshToken: string }
>();

async function setOAuthSession(
  kv: KVNamespace | undefined,
  sessionId: string,
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  if (kv) {
    await kv.put(
      `${KV_SESSION_PREFIX}${sessionId}`,
      JSON.stringify({ accessToken, refreshToken }),
      { expirationTtl: OAUTH_SESSION_TTL_SECONDS },
    );
  } else {
    _localSessionFallback.set(sessionId, { accessToken, refreshToken });
    setTimeout(
      () => _localSessionFallback.delete(sessionId),
      OAUTH_SESSION_TTL_SECONDS * 1000,
    );
  }
}

async function getOAuthSession(
  kv: KVNamespace | undefined,
  sessionId: string,
): Promise<{ accessToken: string; refreshToken: string } | null> {
  if (kv) {
    const raw = await kv.get(`${KV_SESSION_PREFIX}${sessionId}`);
    if (!raw) return null;
    return JSON.parse(raw) as { accessToken: string; refreshToken: string };
  }
  return _localSessionFallback.get(sessionId) ?? null;
}

async function deleteOAuthSession(
  kv: KVNamespace | undefined,
  sessionId: string,
): Promise<void> {
  if (kv) {
    await kv.delete(`${KV_SESSION_PREFIX}${sessionId}`);
  } else {
    _localSessionFallback.delete(sessionId);
  }
}

// Check session endpoint for mobile polling
authRoutes.get("/check-session", async c => {
  const sessionId = c.req.query("sessionId");
  if (!sessionId) {
    return c.json({ success: false, error: "Missing session ID" }, 400);
  }

  const session = await getOAuthSession(c.env.RATE_LIMIT_KV, sessionId);
  if (session) {
    // Return tokens and delete session
    await deleteOAuthSession(c.env.RATE_LIMIT_KV, sessionId);
    return c.json({
      success: true,
      data: {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
      },
    });
  }

  return c.json({ success: false, pending: true });
});

// Manual Register
authRoutes.post("/register", async c => {
  const { email, password, name, turnstileToken } = await c.req.json<{
    email?: string;
    password?: string;
    name?: string;
    turnstileToken?: string;
  }>();
  if (!email || !password || !name) {
    return c.json(
      {
        success: false,
        error: { code: "MISSING_FIELDS", message: "Missing required fields" },
      },
      400,
    );
  }

  if (
    c.env.TURNSTILE_SECRET_KEY &&
    !(await verifyTurnstile(turnstileToken, c.env.TURNSTILE_SECRET_KEY))
  ) {
    return c.json(
      {
        success: false,
        error: {
          code: "CAPTCHA_FAILED",
          message: "CAPTCHA verification failed",
        },
      },
      400,
    );
  }

  const db = c.var.db;

  // Check if user exists
  const existingUser = await db.query.users.findFirst({
    where: eq(users.email, email),
  });

  if (existingUser) {
    return c.json(
      {
        success: false,
        error: { code: "USER_EXISTS", message: "User already exists" },
      },
      400,
    );
  }

  const userId = crypto.randomUUID();
  const passwordHash = await bcrypt.hash(password, 10);

  await db.insert(users).values({
    id: userId,
    email,
    name,
    passwordHash,
    role: "user",
    emailVerified: false,
    isPro: false,
    plan: "free",
  });

  await db.insert(profiles).values({
    id: crypto.randomUUID(),
    userId,
  });

  return c.json({ success: true, message: "User registered successfully" });
});

// Manual Login
authRoutes.post("/login", async c => {
  const { email, password, turnstileToken } = await c.req.json<{
    email?: string;
    password?: string;
    turnstileToken?: string;
  }>();
  if (!email || !password) {
    return c.json(
      {
        success: false,
        error: {
          code: "MISSING_FIELDS",
          message: "Email and password required",
        },
      },
      400,
    );
  }

  if (
    c.env.TURNSTILE_SECRET_KEY &&
    !(await verifyTurnstile(turnstileToken, c.env.TURNSTILE_SECRET_KEY))
  ) {
    return c.json(
      {
        success: false,
        error: {
          code: "CAPTCHA_FAILED",
          message: "CAPTCHA verification failed",
        },
      },
      400,
    );
  }

  const db = c.var.db;

  const user = await db.query.users.findFirst({
    where: eq(users.email, email),
  });

  if (!user || !user.passwordHash) {
    return c.json(
      {
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials" },
      },
      401,
    );
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    return c.json(
      {
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials" },
      },
      401,
    );
  }

  // Create Session
  const jwtSecret = c.env.JWT_SECRET;
  if (!jwtSecret) {
    return c.json(
      {
        success: false,
        error: {
          code: "SERVER_ERROR",
          message: "Server configuration error: missing JWT secret",
        },
      },
      500,
    );
  }
  const accessToken = await sign(
    {
      sub: user.id,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + 60 * 60,
    },
    jwtSecret,
    "HS256",
  );

  const refreshToken = crypto.randomUUID();
  await db.insert(sessions).values({
    id: crypto.randomUUID(),
    userId: user.id,
    refreshToken,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    userAgent: c.req.header("User-Agent"),
    ipAddress: c.req.header("CF-Connecting-IP"),
  });

  return c.json({
    success: true,
    data: {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    },
  });
});

// Login - Redirect to GitHub
interface GitHubUser {
  id: number;
  login: string;
  name: string;
  email: string | null;
  avatar_url: string;
  bio: string | null;
  location: string | null;
  blog: string | null;
}

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
  visibility: string | null;
}

interface DiscordUser {
  id: string;
  username: string;
  discriminator: string;
  global_name: string | null;
  avatar: string | null;
  email: string | null;
  verified: boolean;
}

// Login - Redirect to Discord
authRoutes.get("/login/discord", async c => {
  const clientId = c.env.DISCORD_CLIENT_ID;
  const platform = c.req.query("platform") || "web";
  const clientRedirectUri = c.req.query("redirect_uri");

  if (clientRedirectUri) {
    try {
      const parsedUrl = new URL(clientRedirectUri);
      if (
        parsedUrl.protocol !== "https:" &&
        parsedUrl.protocol !== "magicappdev:"
      ) {
        return c.json(
          {
            error:
              "Invalid redirect_uri protocol. Allowed: https:, magicappdev:",
          },
          400,
        );
      }
    } catch {
      return c.json({ error: "Malformed redirect_uri" }, 400);
    }
  }

  const apiRedirectUri =
    c.env.DISCORD_REDIRECT_URI ||
    new URL(c.req.url).origin + "/auth/callback/discord";

  if (!clientId) {
    return c.json(
      {
        success: false,
        error: {
          code: "NOT_CONFIGURED",
          message: "Discord OAuth not configured",
        },
      },
      500,
    );
  }

  const jwtSecret = c.env.JWT_SECRET;
  if (!jwtSecret) {
    return c.json({ error: "OAuth not configured" }, 500);
  }

  const statePayload = {
    platform,
    redirect_uri: clientRedirectUri,
    nonce: crypto.randomUUID(),
  };
  const state = await sign(statePayload, jwtSecret);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: apiRedirectUri,
    response_type: "code",
    scope: "identify email",
    state,
  });

  return c.redirect(
    `https://discord.com/api/oauth2/authorize?${params.toString()}`,
  );
});

// Callback - Handle Discord response
authRoutes.get("/callback/discord", async c => {
  const code = c.req.query("code");
  const error = c.req.query("error");
  const stateStr = c.req.query("state");

  const jwtSecret = c.env.JWT_SECRET;
  if (!jwtSecret) {
    return c.json({ error: "Server configuration error" }, 500);
  }

  type DiscordStatePayload = {
    platform: string;
    redirect_uri?: string;
    nonce: string;
    action?: string;
    userId?: string;
    webRedirectOrigin?: string;
  };

  let statePayload: DiscordStatePayload;
  try {
    statePayload = (
      stateStr
        ? await verify(stateStr, jwtSecret, "HS256")
        : { platform: "web", nonce: crypto.randomUUID() }
    ) as DiscordStatePayload;
  } catch {
    return c.json({ error: "Invalid state parameter" }, 400);
  }

  const platform = statePayload.platform || "web";
  const clientRedirectUri = statePayload.redirect_uri;
  const webRedirectOrigin = statePayload.webRedirectOrigin;
  const linkUserId =
    statePayload.action === "link" ? statePayload.userId : undefined;

  if (error || !code) {
    return c.json(
      {
        success: false,
        error: {
          code: "DISCORD_AUTH_ERROR",
          message: error || "No code provided",
        },
      },
      400,
    );
  }

  const clientId = c.env.DISCORD_CLIENT_ID;
  const clientSecret = c.env.DISCORD_CLIENT_SECRET;

  const redirectUri =
    c.env.DISCORD_REDIRECT_URI ||
    new URL(c.req.url).origin + "/auth/callback/discord";

  if (!clientId || !clientSecret) {
    return c.json(
      {
        success: false,
        error: {
          code: "NOT_CONFIGURED",
          message: "Missing Discord credentials",
        },
      },
      500,
    );
  }

  try {
    // 1. Exchange code for access token
    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenResponse.ok) {
      return c.json(
        {
          success: false,
          error: {
            code: "TOKEN_EXCHANGE_FAILED",
            message: "Failed to exchange code for token",
          },
        },
        400,
      );
    }

    const tokenData = (await tokenResponse.json()) as {
      access_token: string;
      token_type: string;
      error?: string;
    };

    if (tokenData.error || !tokenData.access_token) {
      return c.json(
        {
          success: false,
          error: {
            code: "TOKEN_EXCHANGE_FAILED",
            message: tokenData.error || "Failed to get access token",
          },
        },
        400,
      );
    }

    // 2. Fetch User Info
    const userResponse = await fetch("https://discord.com/api/users/@me", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });

    if (!userResponse.ok) {
      return c.json(
        {
          success: false,
          error: {
            code: "DISCORD_USER_FETCH_FAILED",
            message: "Failed to fetch user info from Discord",
          },
        },
        400,
      );
    }

    const discordUser = (await userResponse.json()) as DiscordUser;

    const db = c.var.db;

    let userId = "";

    // Handle Account Linking
    if (linkUserId) {
      const targetUser = await db.query.users.findFirst({
        where: eq(users.id, linkUserId),
      });

      if (!targetUser) {
        return c.json(
          {
            success: false,
            error: {
              code: "USER_NOT_FOUND",
              message: "Target user for linking not found",
            },
          },
          404,
        );
      }

      const existingAccount = await db.query.accounts.findFirst({
        where: and(
          eq(accounts.provider, "discord"),
          eq(accounts.providerAccountId, discordUser.id),
        ),
      });

      if (existingAccount) {
        if (existingAccount.userId !== linkUserId) {
          return c.json(
            { error: "Discord account already linked to another user" },
            400,
          );
        }
        // Already linked to this user, just proceed to login
        userId = linkUserId;
      } else {
        // Link it
        await db.insert(accounts).values({
          id: crypto.randomUUID(),
          userId: linkUserId,
          type: "oauth",
          provider: "discord",
          providerAccountId: discordUser.id,
          access_token: tokenData.access_token,
        });
        userId = linkUserId;
      }
    } else {
      // Normal Login Flow
      const email = discordUser.email;
      if (!email || !discordUser.verified) {
        return c.json(
          {
            success: false,
            error: {
              code: "NO_EMAIL",
              message: "Discord account must have a verified email",
            },
          },
          400,
        );
      }

      // 3. Find or Create User
      const existingAccount = await db.query.accounts.findFirst({
        where: and(
          eq(accounts.provider, "discord"),
          eq(accounts.providerAccountId, discordUser.id),
        ),
      });

      if (existingAccount) {
        userId = existingAccount.userId;
      } else {
        const existingUser = await db.query.users.findFirst({
          where: eq(users.email, email),
        });

        if (existingUser) {
          userId = existingUser.id;

          // Build Discord avatar URL
          const avatarUrl = discordUser.avatar
            ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
            : null;

          await db
            .update(users)
            .set({
              name:
                existingUser.name ||
                discordUser.global_name ||
                discordUser.username,
              avatarUrl: existingUser.avatarUrl || avatarUrl,
            })
            .where(eq(users.id, userId));
        } else {
          userId = crypto.randomUUID();

          const avatarUrl = discordUser.avatar
            ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
            : null;

          await db.insert(users).values({
            id: userId,
            email,
            name: discordUser.global_name || discordUser.username,
            avatarUrl,
            emailVerified: true,
            role: "user",
            isPro: false,
            plan: "free",
          });

          await db.insert(profiles).values({
            id: crypto.randomUUID(),
            userId,
          });
        }

        await db.insert(accounts).values({
          id: crypto.randomUUID(),
          userId,
          type: "oauth",
          provider: "discord",
          providerAccountId: discordUser.id,
          access_token: tokenData.access_token,
        });
      }
    }

    // 4. Create Session
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    const jwtSecret = c.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error("JWT_SECRET is not configured");
    }
    const accessToken = await sign(
      {
        sub: userId,
        role: user?.role || "user",
        exp: Math.floor(Date.now() / 1000) + 60 * 60, // 1 hour
      },
      jwtSecret,
      "HS256",
    );

    const refreshToken = crypto.randomUUID();
    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000,
    ).toISOString(); // 7 days

    await db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId,
      refreshToken,
      expiresAt,
      userAgent: c.req.header("User-Agent"),
      ipAddress: c.req.header("CF-Connecting-IP"),
    });

    // 5. Redirect back to app
    if (platform === "mobile") {
      // Generate a session ID for secure token retrieval via polling
      const sessionId = crypto.randomUUID();
      await setOAuthSession(
        c.env.RATE_LIMIT_KV,
        sessionId,
        accessToken,
        refreshToken,
      );

      const mobileUri =
        clientRedirectUri ||
        c.env.MOBILE_REDIRECT_URI ||
        "magicappdev://auth/callback";

      // Include tokens directly in deep link so the client doesn't depend on KV
      // propagation (KV has eventual consistency across Cloudflare DCs)
      const deeplinkUrl = `${mobileUri}?sessionId=${sessionId}&accessToken=${encodeURIComponent(accessToken)}&refreshToken=${encodeURIComponent(refreshToken)}`;

      // Create Android Intent URL for Chrome Custom Tabs compatibility.
      // Chrome 83+ silently blocks custom-scheme (magicappdev://) navigation
      // without a user gesture; intent:// is the official Android mechanism
      // that works inside Chrome Custom Tabs without requiring a gesture.
      const intentUrl = `intent://auth/callback?sessionId=${encodeURIComponent(sessionId)}&accessToken=${encodeURIComponent(accessToken)}&refreshToken=${encodeURIComponent(refreshToken)}#Intent;scheme=magicappdev;package=com.magicappdev;S.browser_fallback_url=${encodeURIComponent(deeplinkUrl)};end`;

      // For mobile OAuth, we need to handle the deep link specially
      // Chrome Custom Tabs block custom scheme redirects, so we return a page
      // that attempts to close the browser and trigger the deep link
      return c.html(`
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Authentication Successful</title>
            <style>
              * { margin: 0; padding: 0; box-sizing: border-box; }
              body {
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                display: flex;
                flex-direction: column;
                justify-content: center;
                align-items: center;
                min-height: 100vh;
                padding: 20px;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                text-align: center;
              }
              .success-icon {
                width: 80px;
                height: 80px;
                background: white;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                margin-bottom: 24px;
              }
              .success-icon svg {
                width: 48px;
                height: 48px;
                fill: #667eea;
              }
              h1 {
                font-size: 28px;
                margin-bottom: 12px;
              }
              p {
                font-size: 16px;
                opacity: 0.9;
                margin-bottom: 24px;
                max-width: 320px;
              }
              #open-btn {
                display: inline-block;
                padding: 14px 32px;
                background: white;
                color: #667eea;
                text-decoration: none;
                border-radius: 8px;
                font-weight: bold;
                font-size: 16px;
                margin-bottom: 16px;
                transition: transform 0.2s, background 0.2s;
              }
              #open-btn:hover {
                background: #f0f0f0;
                transform: scale(1.05);
              }
              #open-btn:active {
                transform: scale(0.98);
              }
              .fallback {
                font-size: 14px;
                opacity: 0.8;
              }
              #deeplink-iframe {
                display: none;
              }
            </style>
          </head>
          <body>
            <div class="success-icon">
              <svg viewBox="0 0 24 24">
                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/>
              </svg>
            </div>
            <h1>Authentication Successful!</h1>
            <p>You can close this window and return to the app.</p>
            <a id="open-btn" href="${intentUrl}">Open App</a>
            <p class="fallback">If the app doesn't open automatically, tap the button above</p>
            <iframe id="deeplink-iframe"></iframe>
            <script>
              (function() {
                const deeplinkUrl = "${deeplinkUrl}";
                const intentUrl = "${intentUrl}";
                // Chrome 83+ silently blocks custom-scheme (magicappdev://) auto-navigation
                // without a user gesture. Use intent:// on Android (works in Chrome Custom
                // Tabs without a gesture) and fall back to the custom scheme on iOS/other.
                const isAndroid = /Android/.test(navigator.userAgent);
                const redirectUrl = isAndroid ? intentUrl : deeplinkUrl;
                console.log('Attempting redirect to:', redirectUrl);

                setTimeout(function() {
                  try {
                    window.location.replace(redirectUrl);
                  } catch(e) {
                    console.log('Redirect failed, trying fallback:', e);
                    try { window.location.replace(deeplinkUrl); } catch(e2) {}
                  }
                }, 100);

                // Close the browser window after a delay as a last resort
                setTimeout(function() {
                  try {
                    window.close();
                  } catch(e) {
                    console.log('Window close failed:', e);
                  }
                }, 3000);
              })();
            </script>
          </body>
        </html>
      `);
    }

    const frontendUrl =
      c.env.FRONTEND_URL ||
      (c.env.ENVIRONMENT === "development"
        ? "http://localhost:3100"
        : "https://app.magicappdev.workers.dev");

    // If the OAuth originated from the mobile app running in a browser, redirect
    // back to that origin so AuthContext's URL-param fallback can pick up tokens.
    const isTrustedOrigin = (origin: string) =>
      origin.startsWith("http://localhost") ||
      origin.startsWith("http://127.0.0.1") ||
      origin === "https://app.magicappdev.workers.dev" ||
      origin === "https://magicappdev.pages.dev";

    const redirectBase =
      webRedirectOrigin && isTrustedOrigin(webRedirectOrigin)
        ? webRedirectOrigin
        : frontendUrl;

    const webSessionId = crypto.randomUUID();
    await setOAuthSession(
      c.env.RATE_LIMIT_KV,
      webSessionId,
      accessToken,
      refreshToken,
    );
    return c.redirect(
      `${redirectBase}/auth/callback?sessionId=${webSessionId}`,
    );
  } catch {
    return c.json(
      {
        success: false,
        error: {
          code: "DISCORD_ERROR",
          message: "Discord authentication failed",
        },
      },
      500,
    );
  }
});

// Login - Redirect to GitHub
authRoutes.get("/login/github", async c => {
  const clientId = c.env.GITHUB_CLIENT_ID;
  const platform = c.req.query("platform") || "web";
  const clientRedirectUri = c.req.query("redirect_uri");
  const clientState = c.req.query("state"); // Original state from CLI/mobile

  if (clientRedirectUri) {
    try {
      const parsedUrl = new URL(clientRedirectUri);
      if (
        parsedUrl.protocol !== "https:" &&
        parsedUrl.protocol !== "magicappdev:"
      ) {
        return c.json(
          {
            success: false,
            error: {
              code: "INVALID_REDIRECT",
              message:
                "Invalid redirect_uri protocol. Allowed: https:, magicappdev:",
            },
          },
          400,
        );
      }
    } catch {
      return c.json(
        {
          success: false,
          error: {
            code: "INVALID_REDIRECT",
            message: "Malformed redirect_uri",
          },
        },
        400,
      );
    }
  }

  const apiRedirectUri =
    c.env.GITHUB_REDIRECT_URI ||
    new URL(c.req.url).origin + "/auth/callback/github";

  if (!clientId) {
    return c.json(
      {
        success: false,
        error: {
          code: "NOT_CONFIGURED",
          message: "GitHub OAuth not configured",
        },
      },
      500,
    );
  }

  const jwtSecret = c.env.JWT_SECRET;
  if (!jwtSecret) {
    return c.json(
      {
        success: false,
        error: { code: "NOT_CONFIGURED", message: "OAuth not configured" },
      },
      500,
    );
  }

  // Sign state with JWT to prevent CSRF
  const statePayload = {
    platform,
    redirect_uri: clientRedirectUri,
    clientState,
    nonce: crypto.randomUUID(),
  };
  const state = await sign(statePayload, jwtSecret);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: apiRedirectUri,
    scope: "user:email read:user",
    state,
  });

  return c.redirect(
    `https://github.com/login/oauth/authorize?${params.toString()}`,
  );
});

// Callback - Handle GitHub response
authRoutes.get("/callback/github", async c => {
  const code = c.req.query("code");
  const error = c.req.query("error");
  const stateStr = c.req.query("state");

  const jwtSecret = c.env.JWT_SECRET;
  if (!jwtSecret) {
    return c.json(
      {
        success: false,
        error: { code: "SERVER_ERROR", message: "Server configuration error" },
      },
      500,
    );
  }

  type GitHubStatePayload = {
    platform: string;
    redirect_uri?: string;
    clientState?: string;
    nonce: string;
    action?: string;
    userId?: string;
    webRedirectOrigin?: string;
  };

  let statePayload: GitHubStatePayload;
  try {
    statePayload = (
      stateStr
        ? await verify(stateStr, jwtSecret, "HS256")
        : { platform: "web", nonce: crypto.randomUUID() }
    ) as GitHubStatePayload;
  } catch {
    return c.json(
      {
        success: false,
        error: { code: "INVALID_STATE", message: "Invalid state parameter" },
      },
      400,
    );
  }

  const platform = statePayload.platform || "web";
  const clientRedirectUri = statePayload.redirect_uri;
  const clientState = statePayload.clientState;
  const webRedirectOrigin = statePayload.webRedirectOrigin;
  const linkUserId =
    statePayload.action === "link" ? statePayload.userId : undefined;

  if (error || !code) {
    return c.json(
      {
        success: false,
        error: {
          code: "GITHUB_AUTH_ERROR",
          message: error || "No code provided",
        },
      },
      400,
    );
  }

  const clientId = c.env.GITHUB_CLIENT_ID;
  const clientSecret = c.env.GITHUB_CLIENT_SECRET;

  const redirectUri =
    c.env.GITHUB_REDIRECT_URI ||
    new URL(c.req.url).origin + "/auth/callback/github";

  if (!clientId || !clientSecret) {
    return c.json(
      {
        success: false,
        error: {
          code: "NOT_CONFIGURED",
          message: "Missing GitHub credentials",
        },
      },
      500,
    );
  }

  try {
    // 1. Exchange code for access token
    const tokenResponse = await fetch(
      "https://github.com/login/oauth/access_token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
      },
    );

    if (!tokenResponse.ok) {
      return c.json(
        {
          success: false,
          error: {
            code: "TOKEN_EXCHANGE_FAILED",
            message: "Failed to exchange code for token",
          },
        },
        400,
      );
    }

    const tokenData = (await tokenResponse.json()) as {
      access_token: string;
      error?: string;
    };

    if (tokenData.error || !tokenData.access_token) {
      return c.json(
        {
          success: false,
          error: {
            code: "TOKEN_EXCHANGE_FAILED",
            message: tokenData.error || "Failed to get access token",
          },
        },
        400,
      );
    }

    // 2. Fetch User Info
    const userResponse = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "User-Agent": "MagicAppDev",
      },
    });

    if (!userResponse.ok) {
      return c.json(
        {
          success: false,
          error: {
            code: "GITHUB_USER_FETCH_FAILED",
            message: "Failed to fetch user info from GitHub",
          },
        },
        400,
      );
    }

    const githubUser = (await userResponse.json()) as GitHubUser;

    const db = c.var.db;

    let userId = "";

    // Handle Account Linking
    if (linkUserId) {
      const targetUser = await db.query.users.findFirst({
        where: eq(users.id, linkUserId),
      });

      if (!targetUser) {
        return c.json(
          {
            success: false,
            error: {
              code: "USER_NOT_FOUND",
              message: "Target user for linking not found",
            },
          },
          404,
        );
      }

      const existingAccount = await db.query.accounts.findFirst({
        where: and(
          eq(accounts.provider, "github"),
          eq(accounts.providerAccountId, String(githubUser.id)),
        ),
      });

      if (existingAccount) {
        if (existingAccount.userId !== linkUserId) {
          return c.json(
            {
              success: false,
              error: {
                code: "ACCOUNT_LINKED",
                message: "GitHub account already linked to another user",
              },
            },
            400,
          );
        }
        userId = linkUserId;
      } else {
        await db.insert(accounts).values({
          id: crypto.randomUUID(),
          userId: linkUserId,
          type: "oauth",
          provider: "github",
          providerAccountId: githubUser.id.toString(),
          access_token: tokenData.access_token,
        });
        userId = linkUserId;
      }
    } else {
      // Normal Login Flow
      // 3. Fetch Email if missing
      let email = githubUser.email;
      if (!email) {
        const emailsResponse = await fetch(
          "https://api.github.com/user/emails",
          {
            headers: {
              Authorization: `Bearer ${tokenData.access_token}`,
              "User-Agent": "MagicAppDev",
            },
          },
        );

        if (emailsResponse.ok) {
          const emails = (await emailsResponse.json()) as GitHubEmail[];
          const primary = emails.find(
            (e: GitHubEmail) => e.primary && e.verified,
          );
          if (primary) email = primary.email;
        }
      }

      if (!email) {
        return c.json(
          {
            success: false,
            error: { code: "NO_EMAIL", message: "No verified email found" },
          },
          400,
        );
      }

      // 4. Find or Create User
      const existingAccount = await db.query.accounts.findFirst({
        where: and(
          eq(accounts.provider, "github"),
          eq(accounts.providerAccountId, String(githubUser.id)),
        ),
      });

      if (existingAccount) {
        userId = existingAccount.userId;
      } else {
        const existingUser = await db.query.users.findFirst({
          where: eq(users.email, email),
        });

        if (existingUser) {
          userId = existingUser.id;
          await db
            .update(users)
            .set({
              name: existingUser.name || githubUser.name || githubUser.login,
              avatarUrl: existingUser.avatarUrl || githubUser.avatar_url,
            })
            .where(eq(users.id, userId));
        } else {
          userId = crypto.randomUUID();
          await db.insert(users).values({
            id: userId,
            email,
            name: githubUser.name || githubUser.login,
            avatarUrl: githubUser.avatar_url,
            emailVerified: true,
            role: "user",
            isPro: false,
            plan: "free",
          });

          await db.insert(profiles).values({
            id: crypto.randomUUID(),
            userId,
            bio: githubUser.bio,
            location: githubUser.location,
            website: githubUser.blog,
            githubUsername: githubUser.login,
          });
        }

        await db.insert(accounts).values({
          id: crypto.randomUUID(),
          userId,
          type: "oauth",
          provider: "github",
          providerAccountId: githubUser.id.toString(),
          access_token: tokenData.access_token,
        });
      }
    }

    // 5. Create Session
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    const accessToken = await sign(
      {
        sub: userId,
        role: user?.role || "user",
        exp: Math.floor(Date.now() / 1000) + 60 * 60, // 1 hour
      },
      jwtSecret,
      "HS256",
    );

    const refreshToken = crypto.randomUUID();
    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000,
    ).toISOString(); // 7 days

    await db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId,
      refreshToken,
      expiresAt,
      userAgent: c.req.header("User-Agent"),
      ipAddress: c.req.header("CF-Connecting-IP"),
    });

    // 6. Redirect back to app
    const stateForRedirect = clientState || "";

    if (platform === "mobile") {
      const sessionId = crypto.randomUUID();
      await setOAuthSession(
        c.env.RATE_LIMIT_KV,
        sessionId,
        accessToken,
        refreshToken,
      );

      const mobileUri =
        clientRedirectUri ||
        c.env.MOBILE_REDIRECT_URI ||
        "magicappdev://auth/callback";

      // Include tokens directly in deep link so the client doesn't depend on KV
      // propagation (KV has eventual consistency across Cloudflare DCs)
      const deeplinkUrl = `${mobileUri}?sessionId=${sessionId}&accessToken=${encodeURIComponent(accessToken)}&refreshToken=${encodeURIComponent(refreshToken)}&state=${encodeURIComponent(stateForRedirect)}`;

      // Create Android Intent URL for Chrome Custom Tabs compatibility.
      // Chrome 83+ silently blocks custom-scheme (magicappdev://) navigation
      // without a user gesture; intent:// is the official Android mechanism
      // that works inside Chrome Custom Tabs without requiring a gesture.
      const intentUrl = `intent://auth/callback?sessionId=${encodeURIComponent(sessionId)}&accessToken=${encodeURIComponent(accessToken)}&refreshToken=${encodeURIComponent(refreshToken)}&state=${encodeURIComponent(stateForRedirect)}#Intent;scheme=magicappdev;package=com.magicappdev;S.browser_fallback_url=${encodeURIComponent(deeplinkUrl)};end`;

      console.log("Redirecting to mobile URI:", mobileUri);

      // For mobile OAuth, we need to handle the deep link specially
      // Chrome Custom Tabs block custom scheme redirects, so we return a page
      // that attempts to close the browser and trigger the deep link

      return c.html(`
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Authentication Successful</title>
            <style>
              * { margin: 0; padding: 0; box-sizing: border-box; }
              body {
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                display: flex;
                flex-direction: column;
                justify-content: center;
                align-items: center;
                min-height: 100vh;
                padding: 20px;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                text-align: center;
              }
              .success-icon {
                width: 80px;
                height: 80px;
                background: white;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                margin-bottom: 24px;
              }
              .success-icon svg {
                width: 48px;
                height: 48px;
                fill: #667eea;
              }
              h1 {
                font-size: 28px;
                margin-bottom: 12px;
              }
              p {
                font-size: 16px;
                opacity: 0.9;
                margin-bottom: 24px;
                max-width: 320px;
              }
              #open-btn {
                display: inline-block;
                padding: 14px 32px;
                background: white;
                color: #667eea;
                text-decoration: none;
                border-radius: 8px;
                font-weight: bold;
                font-size: 16px;
                margin-bottom: 16px;
                transition: transform 0.2s, background 0.2s;
              }
              #open-btn:hover {
                background: #f0f0f0;
                transform: scale(1.05);
              }
              #open-btn:active {
                transform: scale(0.98);
              }
              .fallback {
                font-size: 14px;
                opacity: 0.8;
              }
              #deeplink-iframe {
                display: none;
              }
            </style>
          </head>
          <body>
            <div class="success-icon">
              <svg viewBox="0 0 24 24">
                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/>
              </svg>
            </div>
            <h1>Authentication Successful!</h1>
            <p>You can close this window and return to the app.</p>
            <a id="open-btn" href="${intentUrl}">Open App</a>
            <p class="fallback">If the app doesn't open automatically, tap the button above</p>
            <iframe id="deeplink-iframe"></iframe>
            <script>
              (function() {
                var deeplinkUrl = "${deeplinkUrl}";
                var intentUrl = "${intentUrl}";
                var isAndroid = /Android/.test(navigator.userAgent);
                var redirectUrl = isAndroid ? intentUrl : deeplinkUrl;

                setTimeout(function() {
                  try {
                    window.location.replace(redirectUrl);
                  } catch(e) {
                    try { window.location.replace(deeplinkUrl); } catch(e2) {}
                  }
                }, 100);

                setTimeout(function() {
                  try { window.close(); } catch(e) {}
                }, 3000);
              })();
            </script>
          </body>
        </html>
      `);
    }

    const frontendUrl =
      c.env.FRONTEND_URL ||
      (c.env.ENVIRONMENT === "development"
        ? "http://localhost:3100"
        : "https://app.magicappdev.workers.dev");

    const isTrustedOrigin = (origin: string) =>
      origin.startsWith("http://localhost") ||
      origin.startsWith("http://127.0.0.1") ||
      origin === "https://app.magicappdev.workers.dev" ||
      origin === "https://magicappdev.pages.dev";

    const redirectBase =
      webRedirectOrigin && isTrustedOrigin(webRedirectOrigin)
        ? webRedirectOrigin
        : frontendUrl;

    const webSessionId = crypto.randomUUID();
    await setOAuthSession(
      c.env.RATE_LIMIT_KV,
      webSessionId,
      accessToken,
      refreshToken,
    );

    // Preserve CLI state via session polling URL if present
    const sessionParam = stateForRedirect
      ? `&state=${encodeURIComponent(stateForRedirect)}`
      : "";
    return c.redirect(
      `${redirectBase}/auth/callback?sessionId=${webSessionId}${sessionParam}`,
    );
  } catch {
    return c.json(
      {
        success: false,
        error: {
          code: "GITHUB_ERROR",
          message: "GitHub authentication failed",
        },
      },
      500,
    );
  }
});

// Refresh Token
authRoutes.post("/refresh", async c => {
  const { refreshToken } = await c.req.json<{ refreshToken: string }>();
  if (!refreshToken) {
    return c.json(
      {
        success: false,
        error: { code: "MISSING_TOKEN", message: "Missing refresh token" },
      },
      400,
    );
  }

  const db = c.var.db;

  const session = await db.query.sessions.findFirst({
    where: eq(sessions.refreshToken, refreshToken),
  });

  if (!session || new Date(session.expiresAt) < new Date()) {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_SESSION",
          message: "Invalid or expired session",
        },
      },
      401,
    );
  }

  const user = await db.query.users.findFirst({
    where: eq(users.id, session.userId),
  });

  const jwtSecret = c.env.JWT_SECRET;
  if (!jwtSecret) {
    return c.json(
      {
        success: false,
        error: { code: "SERVER_ERROR", message: "Server configuration error" },
      },
      500,
    );
  }
  const accessToken = await sign(
    {
      sub: session.userId,
      role: user?.role || "user",
      exp: Math.floor(Date.now() / 1000) + 60 * 60,
    },
    jwtSecret,
    "HS256",
  );

  return c.json({ success: true, data: { accessToken } });
});

// Logout
authRoutes.post("/logout", async c => {
  const { refreshToken } = await c.req.json<{ refreshToken: string }>();
  if (!refreshToken) return c.json({ success: true }); // Silent fail

  const db = c.var.db;

  await db.delete(sessions).where(eq(sessions.refreshToken, refreshToken));

  return c.json({ success: true });
});

// Get current user (Protected)
authRoutes.get("/me", async c => {
  const userId = c.var.userId;
  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }

  const db = c.var.db;

  try {
    // Use simple select to avoid relation issues for now
    const user = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .get();

    if (!user) {
      return c.json(
        {
          success: false,
          error: { code: "USER_NOT_FOUND", message: "User not found" },
        },
        404,
      );
    }

    // Fetch profile separately
    const userProfile = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .get();

    return c.json({
      success: true,
      data: {
        ...user,
        hasPassword: !!user.passwordHash,
        profile: userProfile,
      },
    });
  } catch {
    return c.json(
      {
        success: false,
        error: { code: "DB_ERROR", message: "Failed to fetch user" },
      },
      500,
    );
  }
});

// Change Password
authRoutes.post("/change-password", async c => {
  const userId = c.var.userId;
  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }

  const { currentPassword, newPassword } = await c.req.json<{
    currentPassword?: string;
    newPassword: string;
  }>();

  if (!newPassword) {
    return c.json(
      {
        success: false,
        error: { code: "MISSING_FIELDS", message: "New password is required" },
      },
      400,
    );
  }

  if (newPassword.length < 6) {
    return c.json(
      {
        success: false,
        error: {
          code: "WEAK_PASSWORD",
          message: "New password must be at least 6 characters",
        },
      },
      400,
    );
  }

  const db = c.var.db;

  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });

  if (!user) {
    return c.json(
      {
        success: false,
        error: { code: "USER_NOT_FOUND", message: "User not found" },
      },
      404,
    );
  }

  // If user already has a password, verify current one
  if (user.passwordHash) {
    if (!currentPassword) {
      return c.json(
        {
          success: false,
          error: {
            code: "MISSING_FIELDS",
            message: "Current password is required",
          },
        },
        400,
      );
    }
    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      return c.json(
        {
          success: false,
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Current password is incorrect",
          },
        },
        401,
      );
    }
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 10);

  await db
    .update(users)
    .set({ passwordHash: newPasswordHash, updatedAt: new Date().toISOString() })
    .where(eq(users.id, userId));

  return c.json({ success: true, message: "Password updated successfully" });
});

// Update Profile
authRoutes.put("/profile", async c => {
  const userId = c.var.userId;
  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }

  const { name, bio, region } = await c.req.json<{
    name?: string;
    bio?: string;
    region?: string;
  }>();

  const db = c.var.db;

  try {
    // Update user name if provided
    if (name !== undefined) {
      await db
        .update(users)
        .set({ name, updatedAt: new Date().toISOString() })
        .where(eq(users.id, userId));
    }

    // Update profile bio/region if provided
    if (bio !== undefined || region !== undefined) {
      const updates: Record<string, unknown> = {
        updatedAt: new Date().toISOString(),
      };
      if (bio !== undefined) updates.bio = bio;
      if (region !== undefined) updates.region = region;

      await db
        .update(profiles)
        .set(updates)
        .where(eq(profiles.userId, userId))
        .run();
    }

    return c.json({ success: true, message: "Profile updated successfully" });
  } catch (err) {
    console.error("Error updating profile:", err);
    return c.json(
      {
        success: false,
        error: {
          code: "UPDATE_FAILED",
          message:
            err instanceof Error ? err.message : "Failed to update profile",
        },
      },
      500,
    );
  }
});

// ==================== User API Keys ====================

import { adminApiKeys } from "@magicappdev/database";

// Generate a random API key (Local helper)
const generateUserApiKey = async () => {
  const uuid = crypto.randomUUID();
  const encoder = new TextEncoder();
  const data = encoder.encode(uuid);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  return hash;
};

// Get user API keys
authRoutes.get("/api-keys", async c => {
  const userId = c.var.userId;
  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }
  const db = c.var.db;

  try {
    const keys = await db
      .select({
        id: adminApiKeys.id,
        name: adminApiKeys.name,
        keyPrefix: adminApiKeys.keyPrefix,
        isActive: adminApiKeys.isActive,
        createdAt: adminApiKeys.createdAt,
        lastUsedAt: adminApiKeys.lastUsedAt,
      })
      .from(adminApiKeys)
      .where(eq(adminApiKeys.createdBy, userId || ""))
      .orderBy(desc(adminApiKeys.createdAt))
      .all();

    return c.json({ success: true, data: keys });
  } catch {
    return c.json(
      {
        success: false,
        error: { code: "FETCH_FAILED", message: "Failed to fetch API keys" },
      },
      500,
    );
  }
});

// Create a new API key
authRoutes.post("/api-keys", async c => {
  const userId = c.var.userId;
  const db = c.var.db;

  try {
    const { name } = await c.req.json<{ name: string }>();
    if (!name) {
      return c.json(
        {
          success: false,
          error: { code: "MISSING_FIELDS", message: "Name is required" },
        },
        400,
      );
    }

    const apiKey = await generateUserApiKey();
    const keyPrefix = apiKey.substring(0, 8);

    const newKey = await db
      .insert(adminApiKeys)
      .values({
        id: crypto.randomUUID(),
        name,
        key: apiKey,
        keyPrefix,
        description: "User API Key",
        scopes: JSON.stringify(["read", "write"]), // Standard user scopes
        createdBy: userId || "",
        isActive: 1,
      })
      .returning()
      .get();

    return c.json({
      success: true,
      data: {
        ...newKey,
        key: apiKey, // Return full key ONLY ONCE during creation
      },
    });
  } catch {
    return c.json(
      {
        success: false,
        error: { code: "CREATE_FAILED", message: "Failed to create API key" },
      },
      500,
    );
  }
});

// Delete an API key
authRoutes.delete("/api-keys/:id", async c => {
  const userId = c.var.userId;
  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }
  const db = c.var.db;
  const keyId = c.req.param("id");

  try {
    // Ensure user owns the key
    const key = await db
      .select()
      .from(adminApiKeys)
      .where(
        and(eq(adminApiKeys.id, keyId), eq(adminApiKeys.createdBy, userId)),
      )
      .get();

    if (!key) {
      return c.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "API key not found" },
        },
        404,
      );
    }

    await db.delete(adminApiKeys).where(eq(adminApiKeys.id, keyId));

    return c.json({ success: true });
  } catch {
    return c.json(
      {
        success: false,
        error: { code: "DELETE_FAILED", message: "Failed to delete API key" },
      },
      500,
    );
  }
});

// Delete Account
authRoutes.delete("/account", async c => {
  const userId = c.var.userId;
  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }

  const db = c.var.db;

  try {
    // Delete in order: sessions, accounts, profiles, then users
    await db.delete(sessions).where(eq(sessions.userId, userId));

    await db.delete(accounts).where(eq(accounts.userId, userId));

    await db.delete(profiles).where(eq(profiles.userId, userId));

    await db.delete(users).where(eq(users.id, userId));

    return c.json({ success: true, message: "Account deleted successfully" });
  } catch (err) {
    console.error("Error deleting account:", err);
    return c.json(
      {
        success: false,
        error: {
          code: "DELETE_FAILED",
          message:
            err instanceof Error ? err.message : "Failed to delete account",
        },
      },
      500,
    );
  }
});

// Get Linked Accounts
authRoutes.get("/accounts", async c => {
  const userId = c.var.userId;

  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }

  const db = c.var.db;

  try {
    const linkedAccounts = await db
      .select({
        id: accounts.id,
        provider: accounts.provider,
        providerAccountId: accounts.providerAccountId,
        createdAt: accounts.createdAt,
      })
      .from(accounts)
      .where(eq(accounts.userId, userId));

    // Format dates as ISO strings for frontend
    const formattedAccounts = linkedAccounts.map(account => ({
      ...account,
      createdAt: account.createdAt
        ? new Date(account.createdAt).toISOString()
        : new Date().toISOString(),
    }));

    return c.json({ success: true, data: formattedAccounts });
  } catch (err) {
    console.error("Error fetching linked accounts:", err);
    return c.json(
      {
        success: false,
        error: {
          code: "FETCH_FAILED",
          message:
            err instanceof Error ? err.message : "Failed to fetch accounts",
        },
      },
      500,
    );
  }
});

// Unlink OAuth Account
authRoutes.delete("/accounts/:provider", async c => {
  const userId = c.var.userId;
  const provider = c.req.param("provider");

  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }

  const db = c.var.db;

  try {
    // Check if user has a password set (can't unlink all OAuth if no password)
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    const linkedAccounts = await db
      .select()
      .from(accounts)
      .where(eq(accounts.userId, userId));

    // Prevent unlinking if it's the only auth method
    if (!user?.passwordHash && linkedAccounts.length <= 1) {
      return c.json(
        {
          success: false,
          error: {
            code: "CANNOT_UNLINK",
            message:
              "Cannot unlink the only authentication method. Set a password first.",
          },
        },
        400,
      );
    }

    await db
      .delete(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.provider, provider)));

    return c.json({
      success: true,
      message: `\${provider} account unlinked successfully`,
    });
  } catch (err) {
    console.error("Error unlinking account:", err);
    return c.json(
      {
        success: false,
        error: {
          code: "UNLINK_FAILED",
          message:
            err instanceof Error ? err.message : "Failed to unlink account",
        },
      },
      500,
    );
  }
});

// Link OAuth Account (for already logged in users)
authRoutes.get("/link/:provider", c => {
  const userId = c.var.userId;
  const provider = c.req.param("provider");

  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }

  // Encode userId and action in state for the callback
  const state = JSON.stringify({
    action: "link",
    userId,
  });

  if (provider === "github") {
    const clientId = c.env.GITHUB_CLIENT_ID;
    const redirectUri =
      c.env.GITHUB_REDIRECT_URI ||
      new URL(c.req.url).origin + "/auth/callback/github";

    if (!clientId) {
      return c.json(
        {
          success: false,
          error: {
            code: "NOT_CONFIGURED",
            message: "GitHub OAuth not configured",
          },
        },
        500,
      );
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: "user:email read:user",
      state,
    });

    return c.redirect(
      `https://github.com/login/oauth/authorize?${params.toString()}`,
    );
  }

  if (provider === "discord") {
    const clientId = c.env.DISCORD_CLIENT_ID;
    const redirectUri =
      c.env.DISCORD_REDIRECT_URI ||
      new URL(c.req.url).origin + "/auth/callback/discord";

    if (!clientId) {
      return c.json(
        {
          success: false,
          error: {
            code: "NOT_CONFIGURED",
            message: "Discord OAuth not configured",
          },
        },
        500,
      );
    }

    const discordParams = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "identify email",
      state,
    });

    return c.redirect(
      `https://discord.com/api/oauth2/authorize?${discordParams.toString()}`,
    );
  }

  return c.json(
    {
      success: false,
      error: { code: "INVALID_PROVIDER", message: "Invalid provider" },
    },
    400,
  );
});
