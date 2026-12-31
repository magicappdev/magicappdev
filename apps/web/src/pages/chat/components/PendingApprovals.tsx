import { Check, CheckCircle2, ShieldAlert, X, XCircle } from "lucide-react";

import { cn } from "@/lib/utils.js";

/**
 * Mirrors the agent's PendingApproval WS payload (see packages/agent).
 * `summary`/`affectedFiles`/`command`/`contentPreview` are sent by newer
 * agents; older payloads without them are derived from `parameters` below.
 */
export interface PendingApproval {
  id: string;
  tool: string;
  parameters: Record<string, unknown>;
  description: string;
  timestamp: number;
  status?: "pending" | "approved" | "rejected";
  summary?: string;
  affectedFiles?: string[];
  command?: string;
  contentPreview?: string;
  approvedBy?: string;
  approvedAt?: number;
}

export type CompletedApproval = PendingApproval & {
  status: "approved" | "rejected";
};

interface PendingApprovalsProps {
  approvals: PendingApproval[];
  /** Recently decided approvals, rendered read-only with their final status. */
  completedApprovals?: CompletedApproval[];
  respondingIds: Set<string>;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}

const CONTENT_PREVIEW_LIMIT = 1500;

function ageLabel(timestamp: number): string {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ago`;
}

function stringParam(
  parameters: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = parameters[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function deriveAffectedFiles(approval: PendingApproval): string[] {
  if (approval.affectedFiles && approval.affectedFiles.length > 0) {
    return approval.affectedFiles;
  }
  if (Array.isArray(approval.parameters.files)) {
    const fromBatch = (approval.parameters.files as Array<{ path?: unknown }>)
      .map(f => (typeof f?.path === "string" ? f.path : undefined))
      .filter((p): p is string => Boolean(p));
    if (fromBatch.length > 0) return fromBatch;
  }
  const single =
    stringParam(approval.parameters, "path") ??
    stringParam(approval.parameters, "filePath");
  return single ? [single] : [];
}

function deriveCommand(approval: PendingApproval): string | undefined {
  if (approval.command) return approval.command;
  const command = stringParam(approval.parameters, "command");
  if (!command) return undefined;
  const cwd = stringParam(approval.parameters, "cwd");
  return cwd ? `${command}  (in ${cwd})` : command;
}

function deriveContentPreview(approval: PendingApproval): string | undefined {
  const raw =
    approval.contentPreview ??
    stringParam(approval.parameters, "content") ??
    stringParam(approval.parameters, "errorMessage");
  if (!raw) {
    if (Array.isArray(approval.parameters.files)) {
      const joined = (
        approval.parameters.files as Array<{
          path?: unknown;
          content?: unknown;
        }>
      )
        .map(f =>
          typeof f?.path === "string"
            ? `--- ${f.path} ---\n${typeof f.content === "string" ? f.content : ""}`
            : "",
        )
        .filter(Boolean)
        .join("\n\n");
      return joined || undefined;
    }
    return undefined;
  }
  return raw;
}

function truncate(text: string): string {
  return text.length > CONTENT_PREVIEW_LIMIT
    ? `${text.slice(0, CONTENT_PREVIEW_LIMIT)}\n… (truncated)`
    : text;
}

function ApprovalDetails({ approval }: { approval: PendingApproval }) {
  const files = deriveAffectedFiles(approval);
  const command = deriveCommand(approval);
  const content = deriveContentPreview(approval);
  const headline = approval.summary || approval.description;

  return (
    <>
      <p className="text-xs text-zinc-300 leading-relaxed mb-2 break-words">
        {headline}
      </p>
      {files.length > 0 && (
        <div className="mb-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
            Affected files
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {files.map(file => (
              <li
                key={file}
                className="px-2 py-0.5 rounded-md bg-zinc-800 border border-zinc-700 text-[11px] font-mono text-zinc-200 break-all"
              >
                {file}
              </li>
            ))}
          </ul>
        </div>
      )}
      {command && (
        <div className="mb-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
            Command
          </p>
          <pre className="px-2.5 py-2 rounded-lg bg-black/60 border border-zinc-800 text-[11px] font-mono text-green-300 overflow-x-auto whitespace-pre-wrap break-all">
            {command}
          </pre>
        </div>
      )}
      {content && (
        <div className="mb-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
            Content preview
          </p>
          <pre className="px-2.5 py-2 rounded-lg bg-black/60 border border-zinc-800 text-[11px] font-mono text-zinc-300 overflow-auto max-h-40 whitespace-pre-wrap break-words">
            {truncate(content)}
          </pre>
        </div>
      )}
    </>
  );
}

function CompletedApprovalCard({ approval }: { approval: CompletedApproval }) {
  const approved = approval.status === "approved";
  const decidedAt = approval.approvedAt ?? approval.timestamp;
  return (
    <div
      className={cn(
        "rounded-xl border px-4 py-3 opacity-80",
        approved
          ? "border-green-500/30 bg-green-500/5"
          : "border-red-500/30 bg-red-500/5",
      )}
      aria-label={`Approval ${approved ? "approved" : "rejected"}`}
    >
      <div className="flex items-center gap-2 mb-1">
        {approved ? (
          <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />
        ) : (
          <XCircle className="w-4 h-4 text-red-400 shrink-0" />
        )}
        <span className="text-sm font-semibold text-zinc-200">
          {approval.tool}
        </span>
        <span
          className={cn(
            "text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ml-auto",
            approved
              ? "bg-green-500/20 text-green-300"
              : "bg-red-500/20 text-red-300",
          )}
        >
          {approved ? "Approved" : "Rejected"}
        </span>
        <span className="text-[11px] text-zinc-500 shrink-0">
          decided {ageLabel(decidedAt)}
        </span>
      </div>
      <ApprovalDetails approval={approval} />
      <p className="text-[11px] text-zinc-500">
        {approved
          ? "This tool was approved and executed by the agent."
          : "This tool was rejected and was not executed."}
      </p>
    </div>
  );
}

export function PendingApprovals({
  approvals,
  completedApprovals = [],
  respondingIds,
  onApprove,
  onReject,
}: PendingApprovalsProps) {
  const pending = approvals.filter(a => !a.status || a.status === "pending");
  // Decided entries may arrive inline (status set) or via completedApprovals.
  const inlineCompleted = approvals.filter(
    (a): a is CompletedApproval =>
      a.status === "approved" || a.status === "rejected",
  );
  const completedById = new Map<string, CompletedApproval>();
  for (const a of inlineCompleted) completedById.set(a.id, a);
  for (const a of completedApprovals) completedById.set(a.id, a);
  const completed = [...completedById.values()];

  if (pending.length === 0 && completed.length === 0) return null;

  return (
    <section className="mb-3 space-y-2" aria-label="Pending approvals">
      {pending.map(approval => {
        const responding = respondingIds.has(approval.id);
        return (
          <div
            key={approval.id}
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3"
          >
            <div className="flex items-center gap-2 mb-1">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-sm font-semibold text-amber-200">
                {approval.tool}
              </span>
              <span className="text-[11px] text-amber-200/60 ml-auto shrink-0">
                needs approval · {ageLabel(approval.timestamp)}
              </span>
            </div>
            <ApprovalDetails approval={approval} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onApprove(approval.id)}
                disabled={responding}
                className={cn(
                  "px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors",
                  responding
                    ? "bg-green-700/40 text-green-200/60 cursor-wait"
                    : "bg-green-600 text-white hover:bg-green-500",
                )}
              >
                <span className="inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Approve
                </span>
              </button>
              <button
                type="button"
                onClick={() => onReject(approval.id)}
                disabled={responding}
                className={cn(
                  "px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors",
                  responding
                    ? "border-red-800 text-red-300/60 cursor-wait"
                    : "border-red-500/50 text-red-300 hover:bg-red-500/20",
                )}
              >
                <span className="inline-flex items-center gap-1">
                  <X className="w-3.5 h-3.5" />
                  Reject
                </span>
              </button>
            </div>
          </div>
        );
      })}

      {completed.map(approval => (
        <CompletedApprovalCard key={approval.id} approval={approval} />
      ))}
    </section>
  );
}
