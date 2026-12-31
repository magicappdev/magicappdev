import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Link2,
  Loader2,
  RefreshCw,
  Settings,
  Share2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Typography } from "@/components/ui/Typography";
import { api } from "@/lib/api";

export default function ProjectSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [shareEnabled, setShareEnabled] = useState(false);
  const [isLoadingShare, setIsLoadingShare] = useState(true);
  const [isUpdatingShare, setIsUpdatingShare] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [oneTimeSharePath, setOneTimeSharePath] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadShareStatus = useCallback(async () => {
    if (!id) return;
    setIsLoadingShare(true);
    setShareError(null);
    try {
      const status = await api.getProjectShare(id);
      setShareEnabled(status.enabled);
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : "Failed to load sharing status",
      );
    } finally {
      setIsLoadingShare(false);
    }
  }, [id]);

  useEffect(() => {
    void loadShareStatus();
  }, [loadShareStatus]);

  const handleToggleShare = async (enabled: boolean) => {
    if (!id) return;
    setIsUpdatingShare(true);
    setShareError(null);
    setCopied(false);
    try {
      const result = await api.setProjectShareEnabled(id, enabled);
      setShareEnabled(result.enabled);
      setOneTimeSharePath(result.sharePath ?? null);
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : "Failed to update sharing",
      );
    } finally {
      setIsUpdatingShare(false);
    }
  };

  const handleRotateShare = async () => {
    if (!id) return;
    setIsUpdatingShare(true);
    setShareError(null);
    setCopied(false);
    try {
      const result = await api.rotateProjectShareToken(id);
      setShareEnabled(result.enabled);
      setOneTimeSharePath(result.sharePath ?? null);
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : "Failed to rotate share link",
      );
    } finally {
      setIsUpdatingShare(false);
    }
  };

  const shareUrl = oneTimeSharePath
    ? `${window.location.origin}${oneTimeSharePath}`
    : null;

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      setShareError("Could not copy the link — copy it manually instead.");
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate(`/projects/${id}`)}
          className="flex items-center text-sm text-foreground/50 hover:text-primary transition-colors"
        >
          <ArrowLeft size={14} className="mr-1" /> Back to Project
        </button>
      </div>

      <div className="flex items-center gap-3">
        <Settings size={24} className="text-primary" />
        <Typography variant="headline">Project Settings</Typography>
      </div>

      <Card className="p-6 space-y-4 max-w-2xl">
        <div className="flex items-center gap-3">
          <Share2 size={20} className="text-primary" />
          <Typography variant="title">Public Share Link</Typography>
        </div>
        <Typography variant="body" className="text-sm text-foreground/60">
          Anyone with the link can view a read-only snapshot of this project
          without signing in. Secrets, API keys and private configuration are
          never included. Sharing is off by default; turning it off or rotating
          the link invalidates previous links immediately.
        </Typography>

        {shareError && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400">
            <AlertCircle size={16} />
            <span>{shareError}</span>
          </div>
        )}

        {isLoadingShare ? (
          <div className="flex items-center gap-2 text-sm text-foreground/60">
            <Loader2 size={16} className="animate-spin" /> Loading sharing
            status…
          </div>
        ) : (
          <>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                aria-label="Enable public share link"
                checked={shareEnabled}
                disabled={isUpdatingShare}
                onChange={e => void handleToggleShare(e.target.checked)}
                className="h-4 w-4 rounded border-outline/30 text-primary focus:ring-primary"
              />
              <span className="text-sm font-medium">
                Enable read-only share link
              </span>
            </label>

            <p className="text-sm text-foreground/60">
              Status:{" "}
              <span className="font-medium">
                {shareEnabled ? "Sharing enabled" : "Sharing disabled"}
              </span>
            </p>

            {shareEnabled && shareUrl && (
              <div className="space-y-2 rounded-xl border border-outline/10 bg-surface-variant/30 p-4">
                <p className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
                  <Link2 size={14} />
                  Copy this link now — for security it is only shown once.
                  Rotate the link if you lose it.
                </p>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded bg-surface px-3 py-2 font-mono text-xs">
                    {shareUrl}
                  </code>
                  <Button
                    type="button"
                    variant="outlined"
                    size="sm"
                    onClick={() => void handleCopyShareUrl()}
                  >
                    {copied ? (
                      <>
                        <Check size={14} className="mr-1" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy size={14} className="mr-1" /> Copy link
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {shareEnabled && !shareUrl && (
              <p className="text-sm text-foreground/60">
                A link was issued earlier and cannot be displayed again. Rotate
                it to get a fresh link.
              </p>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              {shareEnabled && (
                <Button
                  type="button"
                  variant="outlined"
                  size="sm"
                  disabled={isUpdatingShare}
                  onClick={() => void handleRotateShare()}
                >
                  {isUpdatingShare ? (
                    <Loader2 size={14} className="mr-2 animate-spin" />
                  ) : (
                    <RefreshCw size={14} className="mr-2" />
                  )}
                  Rotate link
                </Button>
              )}
              {shareEnabled && (
                <Button
                  type="button"
                  variant="outlined"
                  size="sm"
                  disabled={isUpdatingShare}
                  onClick={() => void handleToggleShare(false)}
                >
                  Disable sharing
                </Button>
              )}
            </div>
          </>
        )}
      </Card>

      <div className="max-w-2xl">
        <Typography variant="body" className="text-foreground/60">
          More project settings (deployment, team permissions) are coming soon.
        </Typography>
      </div>
    </div>
  );
}
