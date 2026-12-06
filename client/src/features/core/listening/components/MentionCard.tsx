import type {
  ListeningMention,
  ListeningMentionStatus,
} from "@alyph/shared";
import {
  Archive,
  Check,
  ExternalLink,
  Inbox,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../../../../components/ui/Button";
import { cn } from "../../../../lib/utils";
import {
  actionLabels,
  analysisStatusLabels,
  decisionLabels,
  decisionStyles,
  intentLabels,
  mentionStatusLabels,
  mentionStatusStyles,
  platformLabel,
  relativeTime,
  sentimentLabels,
  sentimentStyles,
  urgencyLabels,
  urgencyStyles,
} from "../listening-ui";

export function MentionCard({
  mention,
  busy,
  analyzing,
  onStatus,
  onAnalyze,
}: {
  mention: ListeningMention;
  busy: boolean;
  analyzing: boolean;
  onStatus: (status: ListeningMentionStatus) => void;
  onAnalyze: () => void;
}) {
  const analysis = mention.analysis;
  const recommendation = mention.recommendation;

  return (
    <article className="rounded-xl border border-cream-300 bg-white p-4 transition hover:border-cream-400">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-cream-300 bg-cream-50 px-2 py-0.5 text-[10px] font-semibold text-ink-950/60">
          {platformLabel(mention.platform)}
        </span>
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
            sentimentStyles[mention.sentiment],
          )}
        >
          {sentimentLabels[mention.sentiment]}
        </span>
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
            mentionStatusStyles[mention.status],
          )}
        >
          {mentionStatusLabels[mention.status]}
        </span>
        {analysis ? (
          <>
            <span className="rounded-full border border-cream-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-ink-950/55">
              {intentLabels[analysis.intent]}
            </span>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                urgencyStyles[analysis.urgency],
              )}
            >
              {urgencyLabels[analysis.urgency]}
            </span>
            {analysis.requiresHuman ? (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                Human review
              </span>
            ) : null}
          </>
        ) : (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
            {analysisStatusLabels[mention.analysisStatus]}
          </span>
        )}
        <span className="ml-auto text-[10px] text-ink-950/35">
          {relativeTime(mention.postedAt)}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <p className="text-sm font-semibold text-ink-950">{mention.author}</p>
        {mention.authorHandle ? (
          <p className="text-xs text-ink-950/40">@{mention.authorHandle}</p>
        ) : null}
      </div>

      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-950/70">
        {mention.text}
      </p>

      {analysis ? (
        <div className="mt-3 space-y-2 rounded-xl border border-cream-200 bg-cream-50/70 p-3">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold text-ink-950/45">
            <Sparkles className="h-3 w-3" />
            {analysis.source === "ai" ? "AI analysis" : "Validated analysis"}
            <span>·</span>
            <span>
              Relevance {Math.round(analysis.relevance * 100)}%
            </span>
            <span>·</span>
            <span>
              Opportunity {Math.round(analysis.opportunityScore * 100)}%
            </span>
            {recommendation ? (
              <>
                <span>·</span>
                <span>{actionLabels[recommendation.action as keyof typeof actionLabels] ?? recommendation.action}</span>
              </>
            ) : null}
          </div>
          {analysis.opportunitySummary ? (
            <p className="text-xs leading-relaxed text-ink-950/60">
              {analysis.opportunitySummary}
            </p>
          ) : null}
          <p className="text-[11px] leading-relaxed text-ink-950/45">
            {analysis.reasoning}
          </p>
          {recommendation ? (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  decisionStyles[recommendation.autonomyDecision],
                )}
              >
                {decisionLabels[recommendation.autonomyDecision]}
              </span>
              {recommendation.policyReason ? (
                <span className="text-[10px] leading-relaxed text-ink-950/45">
                  {recommendation.policyReason}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold text-brand-700">
            Matched “{mention.matchedKeyword}”
          </span>
          <span className="text-[10px] text-ink-950/35">
            {mention.metrics.likes} likes · {mention.metrics.replies} replies ·{" "}
            {mention.metrics.reposts} reposts
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {mention.engagementItemId ? (
            <Link
              to={`/dashboard/engagement?item=${mention.engagementItemId}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-50 px-2 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-100"
            >
              <Inbox className="h-3 w-3" />
              Inbox
            </Link>
          ) : null}

          {mention.url ? (
            <a
              href={mention.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-ink-950/50 transition hover:bg-cream-100 hover:text-ink-950"
            >
              Open
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : null}

          {mention.analysisStatus !== "ANALYZED" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-2.5 text-[11px]"
              loading={analyzing}
              disabled={busy || analyzing}
              onClick={onAnalyze}
            >
              {!analyzing ? <Sparkles className="h-3 w-3" /> : null}
              Analyze
            </Button>
          ) : null}

          {mention.status === "NEW" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-2.5 text-[11px]"
              disabled={busy}
              onClick={() => onStatus("REVIEWED")}
            >
              <Check className="h-3 w-3" />
              Reviewed
            </Button>
          ) : null}

          {mention.status === "REVIEWED" ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-2.5 text-[11px]"
              disabled={busy}
              onClick={() => onStatus("NEW")}
            >
              <RotateCcw className="h-3 w-3" />
              Reopen
            </Button>
          ) : null}

          {mention.status === "ARCHIVED" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-2.5 text-[11px]"
              disabled={busy}
              onClick={() => onStatus("NEW")}
            >
              <RotateCcw className="h-3 w-3" />
              Restore
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-2.5 text-[11px] text-ink-950/45"
              disabled={busy}
              onClick={() => onStatus("ARCHIVED")}
            >
              <Archive className="h-3 w-3" />
              Archive
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
