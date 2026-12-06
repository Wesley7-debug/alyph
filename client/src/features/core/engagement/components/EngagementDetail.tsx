import { useEffect, useState } from "react";
import type { EngagementConversation } from "@alyph/shared";
import {
  Check,
  Clock,
  ExternalLink,
  MessageSquareReply,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { cn } from "../../../../lib/utils";
import {
  actionLabels,
  approvalStateLabels,
  decisionLabels,
  decisionStyles,
  engagementKindLabels,
  engagementStatusLabels,
  engagementStatusStyles,
  engagementTime,
  intentLabels,
  platformLabel,
  priorityLabels,
  priorityStyles,
  replyStatusLabels,
  urgencyLabels,
  urgencyStyles,
} from "../engagement-ui";

const textareaClass =
  "w-full rounded-lg border border-cream-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-cream-100";

export function EngagementDetail({
  item,
  loading,
  generating,
  saving,
  approving,
  rejecting,
  publishing,
  ignoring,
  reopening,
  onGenerateDraft,
  onSaveDraft,
  onApprove,
  onReject,
  onPublish,
  onIgnore,
  onReopen,
}: {
  item: EngagementConversation | null;
  loading: boolean;
  generating: boolean;
  saving: boolean;
  approving: boolean;
  rejecting: boolean;
  publishing: boolean;
  ignoring: boolean;
  reopening: boolean;
  onGenerateDraft: () => void;
  onSaveDraft: (text: string) => void;
  onApprove: () => void;
  onReject: () => void;
  onPublish: () => void;
  onIgnore: () => void;
  onReopen: () => void;
}) {
  const [draft, setDraft] = useState(() => item?.aiDraft ?? "");

  useEffect(() => {
    setDraft(item?.aiDraft ?? "");
  }, [item?.id, item?.aiDraft]);

  if (loading) {
    return (
      <section className="h-80 animate-pulse rounded-2xl border border-cream-300 bg-white" />
    );
  }

  if (!item) {
    return (
      <section className="grid min-h-80 place-items-center rounded-2xl border border-dashed border-cream-300 bg-white p-6 text-center">
        <div className="max-w-xs">
          <MessageSquareReply className="mx-auto h-6 w-6 text-ink-950/20" />
          <p className="mt-2 text-sm font-semibold text-ink-950/55">
            Select a conversation
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/40">
            Pick an item from the inbox to read the analysis, draft a reply and
            publish it through the platform.
          </p>
        </div>
      </section>
    );
  }

  const savedDraft = item.aiDraft ?? "";
  const latestReply = item.replies.at(-1) ?? null;
  const hasUncertainPublish = item.replies.some(
    (reply) => reply.status === "PUBLISHING",
  );
  const dirty = draft.trim() !== savedDraft.trim();
  const closed = item.status === "REPLIED" || item.status === "IGNORED";
  const canGenerate = !closed && !hasUncertainPublish && !generating;
  const canSave =
    !closed && !hasUncertainPublish && dirty && draft.trim().length > 0 && !saving;
  const canApprove =
    item.status !== "APPROVED" &&
    !closed &&
    !hasUncertainPublish &&
    savedDraft.trim().length > 0 &&
    !dirty &&
    !approving;
  const canPublish =
    item.status === "APPROVED" &&
    !closed &&
    savedDraft.trim().length > 0 &&
    !dirty &&
    !hasUncertainPublish &&
    !saving;
  const publishedReply =
    [...item.replies].reverse().find((reply) => reply.status === "PUBLISHED") ??
    null;

  return (
    <section className="rounded-2xl border border-cream-300 bg-white">
      <header className="border-b border-cream-200 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink-950">
                {item.author}
              </h2>
              {item.authorHandle ? (
                <span className="text-xs text-ink-950/40">
                  @{item.authorHandle}
                </span>
              ) : null}
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[9px] font-semibold",
                  priorityStyles[item.priority],
                )}
              >
                {priorityLabels[item.priority]}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-ink-950/40">
              {platformLabel(item.platform)}
              {" · "}
              {engagementKindLabels[item.kind]}
              {" · "}
              {engagementTime(item.createdAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded-full border px-2.5 py-1 text-[10px] font-semibold",
                engagementStatusStyles[item.status],
              )}
            >
              {engagementStatusLabels[item.status]}
            </span>
            {item.sourceUrl ? (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-ink-950/50 transition hover:bg-cream-100 hover:text-ink-950"
              >
                Open
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
        </div>

        <blockquote className="mt-4 rounded-xl border border-cream-200 bg-cream-50 p-3.5 text-sm leading-relaxed text-ink-950/75">
          {item.message}
        </blockquote>
      </header>

      <div className="space-y-4 p-4 sm:p-5">
        <div className="rounded-xl border border-cream-200 bg-cream-50/70 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-cream-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-ink-950/55">
              {intentLabels[item.intent]}
            </span>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                urgencyStyles[item.urgency],
              )}
            >
              {urgencyLabels[item.urgency]}
            </span>
            {item.recommendation ? (
              <span className="rounded-full border border-cream-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-ink-950/55">
                {actionLabels[item.recommendation.action]}
              </span>
            ) : null}
            {item.policyDecision ? (
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  decisionStyles[item.policyDecision],
                )}
              >
                {decisionLabels[item.policyDecision]}
              </span>
            ) : null}
            <span className="text-[10px] text-ink-950/35">
              Relevance {Math.round(item.relevance * 100)}%
            </span>
          </div>

          {item.analysisSummary ? (
            <p className="mt-2 text-xs leading-relaxed text-ink-950/60">
              {item.analysisSummary}
            </p>
          ) : null}
          {item.recommendation?.rationale ? (
            <p className="mt-1 text-[11px] leading-relaxed text-ink-950/45">
              {item.recommendation.rationale}
            </p>
          ) : null}
          {item.recommendation?.policyReason ? (
            <p className="mt-1 text-[11px] font-medium leading-relaxed text-amber-700">
              {item.recommendation.policyReason}
            </p>
          ) : null}
        </div>

        {item.status === "REPLIED" ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-700">
              Published reply
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-emerald-900">
              {item.replyText}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] text-emerald-700/70">
              {item.repliedAt ? (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {engagementTime(item.repliedAt)}
                </span>
              ) : null}
              {publishedReply?.externalUrl ? (
                <a
                  href={publishedReply.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline"
                >
                  View on {platformLabel(item.platform)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
          </div>
        ) : item.status === "IGNORED" ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-sm font-semibold text-slate-700">
              This conversation is ignored
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              It stays out of the active queue until you reopen it.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-3"
              loading={reopening}
              onClick={onReopen}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reopen
            </Button>
          </div>
        ) : (
          <>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="engagement-draft"
                  className="text-xs font-semibold text-ink-950/60"
                >
                  Reply draft
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 text-[11px]"
                  loading={generating}
                  disabled={!canGenerate}
                  onClick={onGenerateDraft}
                >
                  {!generating ? (
                    <Sparkles className="h-3.5 w-3.5" />
                  ) : null}
                  Generate with AI
                </Button>
              </div>

              <textarea
                id="engagement-draft"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write the reply, or generate a contextual draft in your brand voice."
                rows={4}
                maxLength={2800}
                className={`mt-2 ${textareaClass}`}
                disabled={saving || publishing || hasUncertainPublish}
              />

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-ink-950/40">
                  {dirty
                    ? "Save your edits before approving or publishing."
                    : latestReply?.approvalState === "PENDING"
                      ? "This draft is waiting for approval."
                      : "Draft is saved. Publishing sends it to the platform."}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2.5 text-[11px] text-ink-950/45"
                    loading={ignoring}
                    disabled={ignoring || publishing}
                    onClick={onIgnore}
                  >
                    <X className="h-3.5 w-3.5" />
                    Ignore
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2.5 text-[11px] text-ink-950/45"
                    loading={rejecting}
                    disabled={rejecting || !latestReply}
                    onClick={onReject}
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject draft
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 text-[11px]"
                    loading={saving}
                    disabled={!canSave}
                    onClick={() => onSaveDraft(draft.trim())}
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 text-[11px]"
                    loading={approving}
                    disabled={!canApprove}
                    onClick={onApprove}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {item.status === "APPROVED" ? "Approved" : "Approve"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 px-2.5 text-[11px]"
                    loading={publishing}
                    disabled={!canPublish}
                    onClick={onPublish}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Publish reply
                  </Button>
                </div>
              </div>
            </div>

            {item.replies.length > 0 ? (
              <div className="border-t border-cream-200 pt-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/40">
                  Reply versions
                </p>
                <ul className="mt-2 space-y-2">
                  {item.replies.map((reply) => (
                    <li
                      key={reply.id}
                      className="rounded-lg border border-cream-200 bg-cream-50/50 p-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-ink-950/40">
                        <span className="font-semibold text-ink-950/60">
                          v{reply.version}
                        </span>
                        <span>
                          {reply.source === "ai"
                            ? "AI"
                            : reply.source === "rules"
                              ? "Alyph"
                              : "You"}
                        </span>
                        <span>·</span>
                        <span>{replyStatusLabels[reply.status]}</span>
                        <span>·</span>
                        <span>{approvalStateLabels[reply.approvalState]}</span>
                        <span>·</span>
                        <span>{engagementTime(reply.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-950/70">
                        {reply.text}
                      </p>
                      {reply.publishError ? (
                        <p className="mt-1 text-[10px] text-red-600">
                          {reply.publishError}
                        </p>
                      ) : null}
                      {reply.externalUrl ? (
                        <a
                          href={reply.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-brand-700 underline"
                        >
                          View published reply
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}

        {item.auditEvents.length > 0 ? (
          <div className="border-t border-cream-200 pt-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/40">
              Audit trail
            </p>
            <ul className="mt-2 space-y-1.5">
              {item.auditEvents.slice(0, 12).map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap items-baseline gap-2 text-[11px] leading-relaxed text-ink-950/50"
                >
                  <span className="font-mono text-[10px] text-ink-950/35">
                    {event.action}
                  </span>
                  <span>{event.summary}</span>
                  <span className="text-[10px] text-ink-950/30">
                    {engagementTime(event.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
