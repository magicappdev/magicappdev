/**
 * Project sharing helpers.
 *
 * Share tokens are credentials: only their SHA-256 hash is stored, the
 * plaintext token is returned exactly once (on enable / rotate) to the
 * project owner. Public snapshots are built from an explicit allow-list
 * of project fields and filtered/redacted file contents, so secrets,
 * user ids, tokens and private configuration never leave the API.
 */

interface ShareableProject {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status: string;
  framework: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

interface ShareableFile {
  path: string;
  content: string;
  language: string;
  size: number;
  [key: string]: unknown;
}

/** Generate a random URL-safe share token (256 bits of entropy). */
export function generateShareToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** SHA-256 hash (hex) of a share token — the only form stored in the DB. */
export async function hashShareToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return [...new Uint8Array(digest)]
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** Length-independent string comparison for token hashes. */
export function shareTokenHashMatches(
  storedHash: string | null | undefined,
  presentedHash: string,
): boolean {
  if (!storedHash || storedHash.length !== presentedHash.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < storedHash.length; i++) {
    diff |= storedHash.charCodeAt(i) ^ presentedHash.charCodeAt(i);
  }
  return diff === 0;
}

const SENSITIVE_BASENAMES = new Set([
  ".netrc",
  ".npmrc",
  ".pypirc",
  "credentials",
  "credentials.json",
  "id_dsa",
  "id_ecdsa",
  "id_ed25519",
  "id_rsa",
]);

const SENSITIVE_EXTENSIONS = [".key", ".p12", ".pem", ".pfx"];

/**
 * True for files that must never appear in a public snapshot: env files,
 * private keys/certificates, credential stores and VCS internals.
 */
export function isSensitiveSharePath(path: string): boolean {
  const segments = path
    .split("/")
    .map(segment => segment.trim().toLowerCase())
    .filter(Boolean);
  if (segments.length === 0) {
    return true;
  }
  if (segments.includes(".git")) {
    return true;
  }
  const base = segments[segments.length - 1];
  if (base.startsWith(".env")) {
    return true;
  }
  if (SENSITIVE_BASENAMES.has(base)) {
    return true;
  }
  return SENSITIVE_EXTENSIONS.some(ext => base.endsWith(ext));
}

const SECRET_ASSIGNMENT =
  /((?:api[_-]?key|access[_-]?token|auth[_-]?token|secret|password|passwd|client[_-]?secret)\s*[:=]\s*)(["'])[^"'\n]*\2/gi;
const BEARER_TOKEN = /(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi;

/** Redact obvious secret values from otherwise shareable file content. */
export function redactSensitiveContent(content: string): string {
  return content
    .replace(SECRET_ASSIGNMENT, `$1$2[REDACTED]$2`)
    .replace(BEARER_TOKEN, "$1[REDACTED]");
}

/**
 * Build the public, read-only snapshot for a shared project.
 * Project fields are allow-listed; `config`, `userId`, GitHub/deployment
 * URLs, share hashes and any other private columns are dropped.
 */
export function toPublicSharedProject(
  project: ShareableProject,
  files: ShareableFile[],
) {
  return {
    project: {
      name: project.name,
      slug: project.slug,
      description: project.description,
      status: project.status,
      framework: project.framework,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    },
    files: files
      .filter(file => !isSensitiveSharePath(file.path))
      .map(file => ({
        path: file.path,
        language: file.language,
        size: file.size,
        content: redactSensitiveContent(file.content),
      })),
    readOnly: true as const,
  };
}
