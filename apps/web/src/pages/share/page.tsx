import type { PublicSharedProject } from "@magicappdev/shared/api";
import { AlertCircle, FileCode2, Loader2, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { Card } from "@/components/ui/Card";
import { Typography } from "@/components/ui/Typography";
import { api } from "@/lib/api";

/**
 * Public read-only view of a shared project. No login required and no
 * editing controls: the data comes from the secret-free snapshot served
 * by `GET /public/share/:token`.
 */
export default function SharedProjectPage() {
  const { token } = useParams<{ token: string }>();
  const [snapshot, setSnapshot] = useState<PublicSharedProject | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadSnapshot() {
      if (!token) {
        setError("This share link is invalid.");
        setIsLoading(false);
        return;
      }
      try {
        const data = await api.getPublicSharedProject(token);
        setSnapshot(data);
      } catch {
        setError(
          "This share link is not available. It may have been disabled or rotated.",
        );
      } finally {
        setIsLoading(false);
      }
    }
    void loadSnapshot();
  }, [token]);

  if (isLoading) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <Typography>Loading shared project…</Typography>
      </main>
    );
  }

  if (error || !snapshot) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
        <AlertCircle className="h-10 w-10 text-error" />
        <Typography variant="title">Link not available</Typography>
        <Typography variant="body" className="text-foreground/60">
          {error ?? "This share link is not available."}
        </Typography>
      </main>
    );
  }

  const { project, files } = snapshot;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm text-foreground/60">
          <Share2 size={16} className="text-primary" />
          <span>Shared project · read-only</span>
        </div>
        <Typography variant="headline">{project.name}</Typography>
        {project.description && (
          <Typography variant="body" className="text-foreground/60">
            {project.description}
          </Typography>
        )}
        <div className="flex flex-wrap gap-2 pt-1 text-xs text-foreground/50">
          <span className="rounded-full bg-primary/10 px-2 py-0.5 font-bold uppercase text-primary">
            {project.status}
          </span>
          <span className="rounded-full bg-surface-variant px-2 py-0.5">
            {project.framework}
          </span>
          <span>{project.slug}</span>
        </div>
      </div>

      <Card className="p-6 space-y-4">
        <Typography variant="title">Files</Typography>
        {files.length === 0 ? (
          <Typography variant="body" className="text-foreground/50">
            No files are included in this shared snapshot.
          </Typography>
        ) : (
          <div className="space-y-4">
            {files.map(file => (
              <div key={file.path} className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <FileCode2 size={14} className="text-primary" />
                  <span className="font-mono">{file.path}</span>
                  <span className="text-xs text-foreground/40">
                    {file.language} · {file.size} bytes
                  </span>
                </div>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-variant/40 p-4 font-mono text-xs">
                  {file.content}
                </pre>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Typography variant="body" className="text-xs text-foreground/40">
        This is a read-only snapshot shared by the project owner. Secrets and
        private configuration are not included.
      </Typography>
    </main>
  );
}
