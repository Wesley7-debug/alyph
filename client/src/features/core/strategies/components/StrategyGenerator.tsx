import { useState } from "react";
import type { FormEvent } from "react";
import type {
  Platform,
  SocialAccountSummary,
  WeeklyStrategy,
} from "@alyph/shared";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { cn } from "../../../../lib/utils";
import { useGenerateStrategy } from "../useStrategies";
import {
  platformLabel,
  strategyErrorMessage,
  weekLabel,
} from "../strategies-ui";

const STRATEGY_PLATFORMS: Platform[] = ["x", "bluesky", "linkedin"];

export function StrategyGenerator({
  brandName,
  accounts,
  existing,
  onGenerated,
}: {
  brandName: string | null;
  accounts: SocialAccountSummary[];
  existing: WeeklyStrategy | null;
  onGenerated: (strategy: WeeklyStrategy) => void;
}) {
  const connectedPlatforms = [
    ...new Set(
      accounts
        .filter(
          (account) =>
            account.status === "CONNECTED" &&
            account.canPublish &&
            STRATEGY_PLATFORMS.includes(account.platform),
        )
        .map((account) => account.platform),
    ),
  ];
  const [weekOf, setWeekOf] = useState(existing?.weekOf ?? "");
  const [focus, setFocus] = useState(existing?.focus ?? "");
  const [postsPerWeek, setPostsPerWeek] = useState(
    existing?.recommendedFrequency || 5,
  );
  const [platforms, setPlatforms] = useState<Platform[]>(
    existing?.platforms.filter((platform) =>
      connectedPlatforms.includes(platform),
    ) ??
      connectedPlatforms,
  );
  const mutation = useGenerateStrategy();

  function togglePlatform(platform: Platform) {
    setPlatforms((current) =>
      current.includes(platform)
        ? current.filter((item) => item !== platform)
        : [...current, platform],
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    mutation.mutate(
      {
        ...(weekOf ? { weekOf } : {}),
        ...(focus.trim() ? { focus: focus.trim() } : {}),
        postsPerWeek,
        platforms,
        ...(existing ? { regenerate: true } : {}),
      },
      {
        onSuccess: (strategy) => onGenerated(strategy),
      },
    );
  }

  const disabled = !brandName || connectedPlatforms.length === 0;

  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-950/35">
            Weekly intelligence
          </p>
          <h2 className="mt-1 font-display text-lg font-bold tracking-[-0.03em]">
            {existing ? "Regenerate this week" : "Plan the next week"}
          </h2>
        </div>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700">
          <Sparkles className="h-4 w-4" />
        </span>
      </div>

      {!brandName ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
          Create your brand profile first. Alyph needs the business context to
          plan useful content.{" "}
          <Link to="/dashboard/settings?section=brands" className="font-semibold underline">
            Open brand settings
          </Link>
        </div>
      ) : null}

      {brandName && connectedPlatforms.length === 0 ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
          Turn on “Publish posts” for at least one connected account before
          generating a plan.{" "}
          <Link to="/dashboard/accounts" className="font-semibold underline">
            Open accounts
          </Link>
        </div>
      ) : null}

      <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="strategy-week"
              className="mb-1.5 block text-xs font-semibold text-ink-950/60"
            >
              Week starting
            </label>
            <input
              id="strategy-week"
              type="date"
              value={weekOf}
              onChange={(event) => setWeekOf(event.target.value)}
              disabled={disabled || mutation.isPending}
              className="h-10 w-full rounded-lg border border-cream-300 bg-white px-3 text-sm text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:bg-cream-100"
            />
            <p className="mt-1 text-[11px] text-ink-950/40">
              Leave blank for next Monday.
            </p>
          </div>

          <div>
            <label
              htmlFor="strategy-frequency"
              className="mb-1.5 block text-xs font-semibold text-ink-950/60"
            >
              Posts this week
            </label>
            <input
              id="strategy-frequency"
              type="number"
              min={1}
              max={21}
              value={postsPerWeek}
              onChange={(event) =>
                setPostsPerWeek(
                  Math.max(1, Math.min(21, Number(event.target.value) || 1)),
                )
              }
              disabled={disabled || mutation.isPending}
              className="h-10 w-full rounded-lg border border-cream-300 bg-white px-3 text-sm text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:bg-cream-100"
            />
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-ink-950/60">
            Platforms
          </span>
          <div className="flex flex-wrap gap-2">
            {connectedPlatforms.map((platform) => {
              const selected = platforms.includes(platform);

              return (
                <button
                  key={platform}
                  type="button"
                  onClick={() => togglePlatform(platform)}
                  disabled={disabled || mutation.isPending}
                  aria-pressed={selected}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                    selected
                      ? "border-brand-500 bg-brand-50 text-brand-800"
                      : "border-cream-300 bg-white text-ink-950/45 hover:border-cream-400",
                  )}
                >
                  {platformLabel(platform)}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-950/40">
            Every generated post is delivered to all connected accounts with
            “Publish posts” turned on. Turn an account off to exclude it.
          </p>
        </div>

        <div>
          <label
            htmlFor="strategy-focus"
            className="mb-1.5 block text-xs font-semibold text-ink-950/60"
          >
              Optional campaign or update
          </label>
          <textarea
            id="strategy-focus"
            value={focus}
            onChange={(event) => setFocus(event.target.value)}
            placeholder="Leave blank and Alyph will choose what to post from your brand, media library and past results. Add a launch or event only if you want it prioritised."
            rows={3}
            maxLength={500}
            disabled={disabled || mutation.isPending}
            className="w-full rounded-lg border border-cream-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:bg-cream-100"
          />
        </div>

        <div className="rounded-xl bg-cream-50 p-3 text-[11px] leading-relaxed text-ink-950/45">
              You do not need to provide post ideas. Alyph uses your brand
              profile, content library, recent delivery outcomes and connected
              platforms to decide what to publish. It does not invent engagement
          metrics, and media is selected deterministically from unused and
          underused relevant assets. Generated posts go to every account with
          “Publish posts” on, so one plan can cover all of your channels.
        </div>

        {mutation.error ? (
          <p className="text-xs leading-relaxed text-red-600" role="alert">
            {strategyErrorMessage(mutation.error)}
          </p>
        ) : null}

        <Button
          type="submit"
          className="h-10 w-full"
          loading={mutation.isPending}
          disabled={disabled || platforms.length === 0}
        >
          <Sparkles className="h-4 w-4" />
          {existing ? "Regenerate week" : "Generate weekly plan"}
        </Button>

        {existing ? (
          <p className="text-center text-[11px] text-ink-950/35">
            Replacing the plan for {weekLabel(existing.weekOf)}. Existing posts
            are never deleted.
          </p>
        ) : null}
      </form>
    </section>
  );
}
