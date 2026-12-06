import type { ListeningKeyword } from "@alyph/shared";
import { Trash2 } from "lucide-react";
import { cn } from "../../../../lib/utils";
import { keywordKindLabels, platformLabel } from "../listening-ui";

interface KeywordListProps {
  keywords: ListeningKeyword[];
  updatingId: string | null;
  deletingId: string | null;
  onToggle: (keyword: ListeningKeyword, isActive: boolean) => void;
  onDelete: (keyword: ListeningKeyword) => void;
}

export function KeywordList({
  keywords,
  updatingId,
  deletingId,
  onToggle,
  onDelete,
}: KeywordListProps) {
  if (keywords.length === 0) {
    return (
      <p className="mt-4 rounded-xl border border-dashed border-cream-300 bg-cream-50 px-3 py-4 text-center text-xs text-ink-950/45">
        No keywords yet. Add one above so Alyph knows what to listen for.
      </p>
    );
  }

  return (
    <ul className="mt-4 divide-y divide-cream-200 overflow-hidden rounded-xl border border-cream-200">
      {keywords.map((keyword) => {
        const busy =
          updatingId === keyword.id || deletingId === keyword.id;

        return (
          <li
            key={keyword.id}
            className="flex flex-wrap items-center gap-2 bg-white px-3 py-2.5"
          >
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                keyword.isActive
                  ? "border-brand-200 bg-brand-50 text-brand-700"
                  : "border-slate-200 bg-slate-50 text-slate-400",
              )}
            >
              {keywordKindLabels[keyword.kind]}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-sm",
                keyword.isActive
                  ? "font-medium text-ink-950"
                  : "text-ink-950/40 line-through",
              )}
            >
              {keyword.value}
            </span>
            <span className="text-[10px] text-ink-950/35">
              {keyword.platforms.length === 0
                ? "All platforms"
                : keyword.platforms.map(platformLabel).join(", ")}
            </span>
            <button
              type="button"
              onClick={() => onToggle(keyword, !keyword.isActive)}
              disabled={busy}
              className="rounded-lg px-2 py-1 text-[10px] font-semibold text-ink-950/45 transition hover:bg-cream-100 hover:text-ink-950 disabled:opacity-40"
            >
              {keyword.isActive ? "Pause" : "Resume"}
            </button>
            <button
              type="button"
              onClick={() => onDelete(keyword)}
              disabled={busy}
              className="rounded-lg p-1.5 text-ink-950/30 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
              aria-label={`Delete ${keyword.value}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
