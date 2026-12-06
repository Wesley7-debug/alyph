import type { StrategySlot } from "@alyph/shared";
import { Film, ImageOff } from "lucide-react";
import { Link } from "react-router-dom";
import {
  FORMAT_LABELS,
  SLOT_STATUS_LABELS,
  SLOT_STATUS_STYLES,
  dayLabel,
  platformLabel,
} from "../strategies-ui";

export function StrategySlotCard({ slot }: { slot: StrategySlot }) {
  return (
    <article className="rounded-xl border border-cream-300 bg-white p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/35">
            {dayLabel(slot.dayOfWeek)} · {slot.scheduledTime}
          </p>
          <h4 className="mt-1 text-sm font-semibold leading-snug text-ink-950">
            {slot.topic}
          </h4>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-cream-300 bg-cream-50 px-2 py-0.5 text-[10px] font-semibold text-ink-950/55">
            {platformLabel(slot.platform)}
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${SLOT_STATUS_STYLES[slot.status]}`}
          >
            {SLOT_STATUS_LABELS[slot.status]}
          </span>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-ink-950/45">
        <span className="rounded-full bg-cream-100 px-2 py-0.5">
          {FORMAT_LABELS[slot.format]}
        </span>
        {slot.pillar ? (
          <span className="rounded-full bg-cream-100 px-2 py-0.5">
            {slot.pillar}
          </span>
        ) : null}
        {slot.objective ? (
          <span className="rounded-full bg-cream-100 px-2 py-0.5">
            {slot.objective}
          </span>
        ) : null}
      </div>

      {slot.angle ? (
        <p className="mt-2 text-[11px] italic leading-relaxed text-ink-950/45">
          {slot.angle}
        </p>
      ) : null}

      <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-ink-950/70">
        {slot.caption || "No copy yet."}
      </p>

      {slot.hashtags.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {slot.hashtags.map((hashtag) => (
            <span
              key={hashtag}
              className="text-[11px] font-medium text-brand-700"
            >
              #{hashtag}
            </span>
          ))}
        </div>
      ) : null}

      {slot.media.length > 0 ? (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {slot.media.map((item) => (
            <div
              key={item.assetId}
              className="relative aspect-square overflow-hidden rounded-lg bg-cream-100"
            >
              {item.asset.kind === "image" && item.asset.url ? (
                <img
                  src={item.asset.url}
                  alt={item.asset.altText ?? item.asset.originalName}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : item.asset.kind === "video" ? (
                <span className="grid h-full w-full place-items-center text-ink-950/35">
                  <Film className="h-4 w-4" />
                </span>
              ) : (
                <span className="grid h-full w-full place-items-center text-ink-950/35">
                  <ImageOff className="h-4 w-4" />
                </span>
              )}
            </div>
          ))}
        </div>
      ) : null}

      {slot.planningNote ? (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800">
          {slot.planningNote}
        </p>
      ) : null}

      {slot.postId ? (
        <Link
          to="/dashboard/posts"
          className="mt-3 inline-flex text-[11px] font-semibold text-brand-700 hover:text-brand-800"
        >
          Post created · open posts
        </Link>
      ) : null}
    </article>
  );
}
