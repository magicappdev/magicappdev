import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { projectsRoutes } from "../routes/projects.js";
import { publicShareRoutes } from "../routes/public-share.js";
import type { AppContext } from "../types.js";
import {
  hashShareToken,
  isSensitiveSharePath,
  redactSensitiveContent,
} from "../utils/project-share.js";

vi.mock("@magicappdev/database", () => ({
  and: (...args: unknown[]) => args,
  desc: (value: unknown) => value,
  eq: (column: unknown, value: unknown) => ({ column, value }),
  like: (column: unknown, value: unknown) => ({ column, value }),
  or: (...args: unknown[]) => args,
  PROJECT_STATUS: ["draft", "active", "archived", "deployed"],
  projects: {
    id: "id",
    userId: "userId",
    shareEnabled: "shareEnabled",
    shareTokenHash: "shareTokenHash",
    shareTokenCreatedAt: "shareTokenCreatedAt",
    name: "name",
    description: "description",
    slug: "slug",
    updatedAt: "updatedAt",
  },
  projectFiles: {
    projectId: "projectId",
    path: "path",
    updatedAt: "updatedAt",
  },
}));

interface StoredProject {
  id: string;
  userId: string;
  name: string;
  slug: string;
  description: string | null;
  status: string;
  framework: string;
  config: Record<string, unknown>;
  githubUrl: string | null;
  deploymentUrl: string | null;
  shareEnabled: boolean;
  shareTokenHash: string | null;
  shareTokenCreatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const baseProject = (): StoredProject => ({
  id: "project-1",
  userId: "owner-1",
  name: "Demo App",
  slug: "demo-app",
  description: "A demo project",
  status: "active",
  framework: "expo",
  config: { typescript: true, apiKey: "sk-live-secret-config-value" },
  githubUrl: "https://github.com/example/private-repo",
  deploymentUrl: "https://demo.example.com",
  shareEnabled: false,
  shareTokenHash: null,
  shareTokenCreatedAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});

const baseFiles = () => [
  {
    id: "file-1",
    projectId: "project-1",
    path: "src/index.ts",
    content: 'export const greeting = "hello";',
    language: "typescript",
    size: 36,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "file-2",
    projectId: "project-1",
    path: "src/config.ts",
    content: 'export const apiKey = "sk-live-in-source";\nexport const ok = 1;',
    language: "typescript",
    size: 64,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "file-3",
    projectId: "project-1",
    path: ".env.local",
    content: "OPENAI_API_KEY=sk-live-env-secret",
    language: "text",
    size: 33,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "file-4",
    projectId: "project-1",
    path: "certs/server.pem",
    content: "-----BEGIN PRIVATE KEY-----",
    language: "text",
    size: 27,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

let storedProject: StoredProject;
let storedFiles: ReturnType<typeof baseFiles>;

function buildApp(userId: string | undefined) {
  const mockDb = {
    query: {
      projects: {
        findFirst: async () => (storedProject ? { ...storedProject } : null),
        findMany: async () => [{ ...storedProject }],
      },
      projectFiles: {
        findMany: async () => storedFiles.map(file => ({ ...file })),
        findFirst: async () => null,
      },
    },
    update: () => ({
      set: (values: Partial<StoredProject>) => ({
        where: () => ({
          returning: () => ({
            get: async () => {
              Object.assign(storedProject, values);
              return { ...storedProject };
            },
          }),
        }),
      }),
    }),
  };

  const app = new Hono<AppContext>();
  app.use("*", async (c, next) => {
    c.set("db", mockDb as unknown as AppContext["Variables"]["db"]);
    if (userId) {
      c.set("userId", userId);
    }
    c.env = {
      DB: {} as AppContext["Bindings"]["DB"],
      AI: {} as AppContext["Bindings"]["AI"],
      ENVIRONMENT: "test",
      JWT_SECRET: "test-jwt",
    } as AppContext["Bindings"];
    await next();
  });
  app.route("/projects", projectsRoutes);
  app.route("/public/share", publicShareRoutes);
  return app;
}

describe("project share helpers", () => {
  it("hashes tokens with SHA-256 and never stores the plaintext", async () => {
    const hash = await hashShareToken("a-share-token");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain("a-share-token");
  });

  it("flags env files, keys and credential stores as sensitive", () => {
    expect(isSensitiveSharePath(".env")).toBe(true);
    expect(isSensitiveSharePath("apps/web/.env.production")).toBe(true);
    expect(isSensitiveSharePath("certs/server.pem")).toBe(true);
    expect(isSensitiveSharePath("id_ed25519")).toBe(true);
    expect(isSensitiveSharePath(".git/config")).toBe(true);
    expect(isSensitiveSharePath("src/index.ts")).toBe(false);
  });

  it("redacts secret assignments but keeps normal code intact", () => {
    const redacted = redactSensitiveContent(
      'const apiKey = "sk-live";\nconst password: "hunter2"\nconst ok = 1;',
    );
    expect(redacted).not.toContain("sk-live");
    expect(redacted).not.toContain("hunter2");
    expect(redacted).toContain("[REDACTED]");
    expect(redacted).toContain("const ok = 1;");
  });
});

describe("project sharing links", () => {
  beforeEach(() => {
    storedProject = baseProject();
    storedFiles = baseFiles();
  });

  it("defaults to disabled and reports status without any token", async () => {
    const app = buildApp("owner-1");
    const res = await app.request("/projects/project-1/share");
    const json = (await res.json()) as {
      success: boolean;
      data: { enabled: boolean; hasShareToken: boolean };
    };
    expect(res.status).toBe(200);
    expect(json.data).toEqual({
      enabled: false,
      hasShareToken: false,
      shareTokenCreatedAt: null,
    });
  });

  it("enabling returns the token once and stores only its hash", async () => {
    const app = buildApp("owner-1");
    const res = await app.request("/projects/project-1/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    const json = (await res.json()) as {
      success: boolean;
      data: {
        enabled: boolean;
        shareToken: string;
        sharePath: string;
      };
    };

    expect(res.status).toBe(200);
    expect(json.data.enabled).toBe(true);
    expect(json.data.shareToken.length).toBeGreaterThanOrEqual(32);
    expect(json.data.sharePath).toBe(`/share/${json.data.shareToken}`);
    expect(storedProject.shareEnabled).toBe(true);
    expect(storedProject.shareTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedProject.shareTokenHash).not.toBe(json.data.shareToken);
    expect(await hashShareToken(json.data.shareToken)).toBe(
      storedProject.shareTokenHash,
    );

    const statusRes = await app.request("/projects/project-1/share");
    const statusText = await statusRes.text();
    expect(statusText).not.toContain(json.data.shareToken);
    expect(statusText).not.toContain(storedProject.shareTokenHash ?? "");
  });

  it("serves a public read-only snapshot without auth and without secrets", async () => {
    const ownerApp = buildApp("owner-1");
    const enableRes = await ownerApp.request("/projects/project-1/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    const { shareToken } = (
      (await enableRes.json()) as {
        data: { shareToken: string };
      }
    ).data;

    // No userId is set on this app instance: the public route must not
    // depend on authentication at all.
    const publicApp = buildApp(undefined);
    const res = await publicApp.request(`/public/share/${shareToken}`);
    expect(res.status).toBe(200);

    const text = await res.text();
    const json = JSON.parse(text) as {
      success: boolean;
      data: {
        readOnly: boolean;
        project: Record<string, unknown>;
        files: Array<{ path: string; content: string }>;
      };
    };
    expect(json.success).toBe(true);
    expect(json.data.readOnly).toBe(true);
    expect(json.data.project.name).toBe("Demo App");
    expect(json.data.files.map(f => f.path)).toEqual([
      "src/index.ts",
      "src/config.ts",
    ]);

    // No secrets or private fields anywhere in the public payload.
    expect(text).not.toContain("sk-live-secret-config-value");
    expect(text).not.toContain("sk-live-env-secret");
    expect(text).not.toContain("sk-live-in-source");
    expect(text).not.toContain("BEGIN PRIVATE KEY");
    expect(text).not.toContain("owner-1");
    expect(text).not.toContain("github.com/example/private-repo");
    expect(text).not.toContain("shareTokenHash");
    expect(text).not.toContain(shareToken);
    expect(text).toContain("hello");

    const configFile = json.data.files.find(f => f.path === "src/config.ts");
    expect(configFile?.content).toContain("[REDACTED]");
  });

  it("returns the same 404 for wrong tokens and after disabling", async () => {
    const app = buildApp("owner-1");
    const enableRes = await app.request("/projects/project-1/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    const { shareToken } = (
      (await enableRes.json()) as { data: { shareToken: string } }
    ).data;

    const wrong = await app.request("/public/share/not-the-token");
    expect(wrong.status).toBe(404);
    expect(
      ((await wrong.json()) as { error: { code: string } }).error.code,
    ).toBe("SHARE_NOT_FOUND");

    const disableRes = await app.request("/projects/project-1/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: false }),
    });
    expect(disableRes.status).toBe(200);
    expect(storedProject.shareTokenHash).toBeNull();

    const afterDisable = await app.request(`/public/share/${shareToken}`);
    expect(afterDisable.status).toBe(404);
  });

  it("rotation invalidates the old link and rejects rotation while disabled", async () => {
    const app = buildApp("owner-1");

    const earlyRotate = await app.request("/projects/project-1/share/rotate", {
      method: "POST",
      body: JSON.stringify({}),
    });
    expect(earlyRotate.status).toBe(400);

    const enableRes = await app.request("/projects/project-1/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    const firstToken = (
      (await enableRes.json()) as { data: { shareToken: string } }
    ).data.shareToken;

    const rotateRes = await app.request("/projects/project-1/share/rotate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const secondToken = (
      (await rotateRes.json()) as { data: { shareToken: string } }
    ).data.shareToken;
    expect(secondToken).not.toBe(firstToken);

    expect((await app.request(`/public/share/${firstToken}`)).status).toBe(404);
    expect((await app.request(`/public/share/${secondToken}`)).status).toBe(
      200,
    );
  });

  it("forbids non-owners from toggling sharing and validates the body", async () => {
    const strangerApp = buildApp("someone-else");
    const forbidden = await strangerApp.request("/projects/project-1/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    expect(forbidden.status).toBe(403);
    expect(storedProject.shareEnabled).toBe(false);

    const ownerApp = buildApp("owner-1");
    const invalid = await ownerApp.request("/projects/project-1/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: "yes" }),
    });
    expect(invalid.status).toBe(400);
  });

  it("strips the share token hash from owner project responses", async () => {
    storedProject.shareEnabled = true;
    storedProject.shareTokenHash = "a".repeat(64);
    const app = buildApp("owner-1");
    const res = await app.request("/projects/project-1");
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toContain("shareTokenHash");
    expect(text).not.toContain("a".repeat(64));
  });
});
