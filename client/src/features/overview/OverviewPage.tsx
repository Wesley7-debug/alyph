import { format, isAfter, parseISO, startOfWeek } from "date-fns";
import {
  ArrowUpRight,
  CalendarClock,
  CheckCheck,
  Clock3,
  Link2,
  Plus,
  Rocket,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import type { Platform, PostSummary } from "@alyph/shared";
import { Link } from "react-router-dom";
import { firstName } from "../../lib/utils";
import { useAuthStore } from "../../store/authStore";
import { useBrands } from "../brands/useBrands";
import { useStrategies } from "../core/strategies/useStrategies";
import { overviewModules } from "../dashboard/dashboard.navigation";
import { usePostList } from "../posts/usePosts";
import { useSocialAccountList } from "../social-accounts/useSocialAccounts";

const platformTone: Record<Platform, string> = {
  x: "bg-brand-700 text-white",
  bluesky: "bg-slate-50 text-slate-700",
  linkedin: "bg-brand-600 text-white",
  instagram: "bg-gold-50 text-gold-700",
  tiktok: "bg-brand-700 text-white",
  youtube: "bg-cream-200 text-ink-950/60",
  threads: "bg-brand-700 text-white",
};

const platformLabel: Record<Platform, string> = {
  x: "X",
  bluesky: "Bluesky",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  threads: "Threads",
};

const moduleTones = [
  "bg-slate-50 text-slate-700",
  "bg-sage-50 text-sage-700",
  "bg-gold-50 text-gold-700",
  "bg-brand-600 text-white",
  "bg-brand-50 text-brand-700",
  "bg-cream-200 text-ink-950/60",
];

function PlatformBadge({ platform }: { platform: Platform }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] ${platformTone[platform]}`}
    >
      {platformLabel[platform]}
    </span>
  );
}

function ScheduleRow({ post }: { post: PostSummary }) {
  const scheduled = post.scheduledFor ? parseISO(post.scheduledFor) : null;

  return (
    <Link
      to="/dashboard/posts"
      className="group flex min-w-0 items-start gap-2.5 rounded-2xl border border-cream-300 bg-white p-3 transition hover:border-ink-950/20 hover:shadow-sm sm:gap-3 sm:p-3.5"
    >
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cream-100 text-center sm:h-11 sm:w-11">
        <p className="font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/40">
          {scheduled ? format(scheduled, "MMM") : "--"}
        </p>
        <p className="font-serif text-base leading-none">
          {scheduled ? format(scheduled, "d") : "?"}
        </p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[11px] font-semibold leading-snug text-ink-950 sm:line-clamp-1 sm:text-xs">
          {post.bodyPreview || "Untitled post"}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-ink-950/35">
            {scheduled ? format(scheduled, "EEE · HH:mm") : "No date"}
          </span>
          {post.publications.slice(0, 3).map((publication) => (
            <PlatformBadge
              key={publication.id}
              platform={publication.platform}
            />
          ))}
        </div>
      </div>
      <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-ink-950/20 transition group-hover:text-brand-600" />
    </Link>
  );
}

export function OverviewPage() {
  const user = useAuthStore((state) => state.user);
  const name = firstName(user?.name ?? "there");

  const brandsQuery = useBrands().query;
  const accountsQuery = useSocialAccountList();
  const postsQuery = usePostList({ limit: 50 });
  const strategiesQuery = useStrategies({ limit: 3 });

  const brand = brandsQuery.data?.[0] ?? null;
  const accounts = accountsQuery.data ?? [];
  const posts = postsQuery.data?.items ?? [];
  const strategies = strategiesQuery.data ?? [];
  const latestStrategy =
    [...strategies].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )[0] ?? null;

  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const postsThisWeek = posts.filter((post) =>
    isAfter(new Date(post.createdAt), weekStart),
  ).length;
  const scheduledPosts = posts
    .filter((post) => post.status === "SCHEDULED" && post.scheduledFor)
    .sort(
      (a, b) =>
        new Date(a.scheduledFor ?? 0).getTime() -
        new Date(b.scheduledFor ?? 0).getTime(),
    );
  const needsReview = posts.filter(
    (post) => post.status === "NEEDS_REVIEW",
  ).length;
  const publishableAccounts = accounts.filter(
    (account) => account.canPublish,
  ).length;

  const isLoading =
    postsQuery.isLoading || accountsQuery.isLoading || brandsQuery.isLoading;
  const dataError =
    brandsQuery.isError ||
    accountsQuery.isError ||
    postsQuery.isError ||
    strategiesQuery.isError;

  const stats = [
    {
      label: "Posts this week",
      value: postsThisWeek,
      hint: "Created or scheduled",
      icon: CalendarClock,
      tone: "bg-slate-50 text-slate-700",
    },
    {
      label: "Connected accounts",
      value: accounts.length,
      hint: `${publishableAccounts} publishing enabled`,
      icon: Link2,
      tone: "bg-sage-50 text-sage-700",
    },
    {
      label: "Scheduled",
      value: scheduledPosts.length,
      hint: "In the publishing queue",
      icon: Clock3,
      tone: "bg-gold-50 text-gold-700",
    },
    {
      label: "Needs review",
      value: needsReview,
      hint: needsReview ? "Open the queue to resolve" : "Nothing blocked",
      icon: TriangleAlert,
      tone: "bg-brand-600 text-white",
    },
  ];

  return (
    <div className="animate-fade-up space-y-4 sm:space-y-5">
      {dataError && (
        <div className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-xs text-brand-700">
          <TriangleAlert className="h-4 w-4 shrink-0" />
          Some workspace data couldn&apos;t load. Refresh the page to try again.
        </div>
      )}

      <section className="relative overflow-hidden rounded-[1.8rem] border border-cream-300 bg-cream-50 p-5 sm:rounded-[2.2rem] sm:p-8 lg:p-10">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-[320px] w-[320px] rounded-full bg-brand-200/40 blur-[100px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 grid-paper opacity-60"
          aria-hidden="true"
        />

        <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-[1fr_260px] lg:items-center">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/35">
              Command center · {format(new Date(), "EEEE d MMMM")}
            </p>
            <h1 className="mt-2 text-balance font-serif text-[2.1rem] leading-[0.95] tracking-[-0.03em] sm:mt-3 sm:text-5xl">
              Good to see you,{" "}
              <span className="italic text-brand-600">{name}.</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-950/55">
              {brand
                ? `Here's what's moving across ${brand.name} this week.`
                : "Start with a brand, connect an account, and Alyph will help you publish with less noise."}
            </p>

            <div className="mt-5 flex flex-wrap gap-2 sm:mt-6">
              <Link
                to="/dashboard/posts"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-600 px-3.5 text-[11px] font-semibold text-white transition hover:bg-brand-700 sm:h-10 sm:gap-2 sm:px-4 sm:text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Create a post
              </Link>
              <Link
                to="/dashboard/strategies"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-950/10 bg-white px-3.5 text-[11px] font-semibold text-ink-950/65 transition hover:border-ink-950/25 hover:text-ink-950 sm:h-10 sm:gap-2 sm:px-4 sm:text-xs"
              >
                <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                Plan the week
              </Link>
              {accounts.length === 0 && (
                <Link
                  to="/dashboard/accounts"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-950/10 bg-white px-3.5 text-[11px] font-semibold text-ink-950/65 transition hover:border-ink-950/25 hover:text-ink-950 sm:h-10 sm:gap-2 sm:px-4 sm:text-xs"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Connect an account
                </Link>
              )}
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[1.4rem] border border-brand-100 bg-brand-50 p-4 text-ink-950 sm:rounded-[1.5rem] sm:p-5">
            <div
              className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand-200/40 blur-2xl"
              aria-hidden="true"
            />
            <div className="relative">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-brand-700">
                  Publishing mode
                </p>
                <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
              </div>
              <div className="mt-4 flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-600 text-white">
                  {brand?.autonomyMode === "autopilot" ? (
                    <Rocket className="h-5 w-5" />
                  ) : (
                    <CheckCheck className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <p className="font-serif text-2xl leading-none capitalize">
                    {brand?.autonomyMode ?? "Not set"}
                  </p>
                  <p className="mt-1 text-[10px] text-ink-950/45">
                    {brand
                      ? "One switch for every action"
                      : "Create a brand to choose"}
                  </p>
                </div>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-brand-200 pt-3">
                <span className="truncate pr-2 text-[10px] text-ink-950/45">
                  {brand ? brand.name : "No brand yet"}
                </span>
                <Link
                  to="/dashboard/settings?section=brands"
                  className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-brand-700"
                >
                  Manage
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        {stats.map(({ label, value, hint, icon: Icon, tone }) => (
          <div
            key={label}
            className="group min-w-0 rounded-[1.2rem] border border-cream-300 bg-white p-3.5 transition hover:-translate-y-0.5 hover:shadow-sm sm:rounded-[1.4rem] sm:p-5"
          >
            <div className="flex items-start justify-between">
              <span
                className={`grid h-8 w-8 place-items-center rounded-xl sm:h-9 sm:w-9 ${tone}`}
              >
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.8} />
              </span>
              <span className="hidden font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/20 sm:inline">
                Live
              </span>
            </div>
            <p className="mt-3 font-serif text-3xl leading-none tracking-[-0.03em] sm:mt-5 sm:text-4xl">
              {isLoading ? "—" : value}
            </p>
            <p className="mt-1.5 truncate text-[10px] font-semibold text-ink-950/60 sm:mt-2 sm:text-[11px]">
              {label}
            </p>
            <p className="mt-0.5 line-clamp-1 font-mono text-[8px] uppercase tracking-[0.1em] text-ink-950/30 sm:tracking-[0.14em]">
              {hint}
            </p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
        <section className="min-w-0 rounded-[1.6rem] border border-cream-300 bg-cream-50 p-4 sm:rounded-[1.8rem] sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-ink-950/35 sm:text-[9px]">
                Queue
              </p>
              <h2 className="mt-1 font-serif text-xl tracking-[-0.02em] sm:text-2xl">
                Next up
              </h2>
            </div>
            <Link
              to="/dashboard/posts"
              className="mt-1 inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-ink-950/50 transition hover:text-ink-950 sm:mt-0 sm:text-[11px]"
            >
              Open calendar
              <ArrowUpRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            </Link>
          </div>

          <div className="mt-4 space-y-2 sm:mt-5 sm:space-y-2.5">
            {scheduledPosts.length > 0 ? (
              scheduledPosts.slice(0, 4).map((post) => (
                <ScheduleRow key={post.id} post={post} />
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-ink-950/15 bg-white/60 p-6 text-center">
                <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-cream-100 text-ink-950/40">
                  <CalendarClock className="h-4 w-4" />
                </span>
                <p className="mt-3 text-sm font-semibold">
                  Nothing scheduled yet
                </p>
                <p className="mt-1 text-xs text-ink-950/45">
                  Plan the week or write a post to fill the queue.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Link
                    to="/dashboard/strategies"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-600 px-4 text-[11px] font-semibold text-white"
                  >
                    Plan the week
                    <Sparkles className="h-3 w-3 text-white" />
                  </Link>
                  <Link
                    to="/dashboard/posts"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-950/10 bg-white px-4 text-[11px] font-semibold text-ink-950/60"
                  >
                    Write a post
                    <Plus className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="relative min-w-0 overflow-hidden rounded-[1.6rem] border border-brand-200 border-t-4 border-t-brand-600 bg-white p-4 text-ink-950 sm:rounded-[1.8rem] sm:p-6">
          <div
            className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-brand-100/50 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex h-full flex-col">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-brand-700">
                Latest plan
              </p>
              <Sparkles className="h-4 w-4 text-brand-700" />
            </div>

            {latestStrategy ? (
              <>
                <p className="mt-3 font-serif text-2xl leading-none tracking-[-0.02em] sm:text-3xl">
                  Week of {format(parseISO(latestStrategy.weekOf), "d MMM")}
                </p>
                <p className="mt-2 line-clamp-3 text-[11px] leading-relaxed text-ink-950/55 sm:mt-3 sm:text-xs">
                  {latestStrategy.summary}
                </p>
                <div className="mt-4 flex flex-wrap gap-1.5 sm:mt-5 sm:gap-2">
                  <span className="rounded-full bg-cream-100 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/55 sm:px-2.5 sm:py-1 sm:text-[9px] sm:tracking-[0.1em]">
                    {latestStrategy.slots.length} slots
                  </span>
                  <span className="rounded-full bg-cream-100 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/55 sm:px-2.5 sm:py-1 sm:text-[9px] sm:tracking-[0.1em]">
                    {latestStrategy.status.toLowerCase()}
                  </span>
                  {latestStrategy.platforms.slice(0, 3).map((platform) => (
                    <span
                      key={platform}
                      className="rounded-full bg-sage-50 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-sage-700 sm:px-2.5 sm:py-1 sm:text-[9px] sm:tracking-[0.1em]"
                    >
                      {platformLabel[platform]}
                    </span>
                  ))}
                </div>
                <div className="mt-4 space-y-1.5 sm:mt-5">
                  {latestStrategy.slots.slice(0, 3).map((slot) => (
                    <div
                      key={slot.id}
                      className="flex items-center gap-2 rounded-xl border border-cream-300 bg-cream-50 px-2.5 py-2"
                    >
                      <span className="grid h-6 w-6 place-items-center rounded-lg bg-brand-50 font-mono text-[8px] uppercase text-brand-700">
                        {["M", "T", "W", "T", "F", "S", "S"][slot.dayOfWeek] ??
                          "?"}
                      </span>
                      <span className="truncate text-[10px] text-ink-950/60">
                        {slot.pillar}
                      </span>
                      <span className="ml-auto font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/35">
                        {platformLabel[slot.platform]}
                      </span>
                    </div>
                  ))}
                </div>
                <Link
                  to="/dashboard/strategies"
                  className="mt-auto inline-flex items-center gap-1.5 pt-6 text-[11px] font-semibold text-brand-700"
                >
                  Open the plan
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <>
                <p className="mt-3 font-serif text-3xl leading-none tracking-[-0.02em]">
                  No plan yet.
                </p>
                <p className="mt-3 text-xs leading-relaxed text-ink-950/55">
                  Generate a weekly strategy and Alyph will turn it into
                  scheduled posts.
                </p>
                <div className="mt-5 grid grid-cols-5 gap-1.5">
                  {["M", "T", "W", "T", "F"].map((day, index) => (
                    <div
                      key={`${day}-${index}`}
                      className="rounded-lg border border-dashed border-cream-300 py-2 text-center"
                    >
                      <p className="font-mono text-[7px] uppercase text-ink-950/30">
                        {day}
                      </p>
                      <span className="mx-auto mt-1.5 block h-1 w-1 rounded-full bg-cream-300" />
                    </div>
                  ))}
                </div>
                <Link
                  to="/dashboard/strategies"
                  className="mt-auto inline-flex h-9 w-fit items-center gap-1.5 rounded-full bg-brand-600 px-4 text-[11px] font-semibold text-white"
                >
                  Generate a plan
                  <Sparkles className="h-3 w-3 text-white" />
                </Link>
              </>
            )}
          </div>
        </section>
      </div>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/35">
              The full loop
            </p>
            <h2 className="mt-1 font-serif text-2xl tracking-[-0.02em]">
              Everything else
            </h2>
          </div>
          <p className="max-w-sm text-[11px] leading-relaxed text-ink-950/45 sm:text-xs">
            Manage your brands, content, publishing and performance from one
            calm place.
          </p>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:mt-4 sm:gap-3 xl:grid-cols-3">
          {overviewModules.map(({ label, description, icon: Icon, to }, index) => (
            <Link
              key={to}
              to={to}
              className="group relative min-w-0 overflow-hidden rounded-[1.2rem] border border-cream-300 bg-white p-3.5 transition hover:-translate-y-0.5 hover:border-ink-950/20 hover:shadow-sm sm:rounded-[1.4rem] sm:p-5"
            >
              <div className="flex items-start justify-between">
                <span
                  className={`grid h-9 w-9 place-items-center rounded-xl sm:h-10 sm:w-10 ${
                    moduleTones[index % moduleTones.length]
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.8} />
                </span>
                <span className="font-mono text-[7px] uppercase tracking-[0.14em] text-ink-950/20 sm:text-[8px]">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <h3 className="mt-3 text-xs font-semibold sm:mt-5 sm:text-sm">
                {label}
              </h3>
              <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-ink-950/45 sm:text-xs">
                {description}
              </p>
              <ArrowUpRight className="absolute bottom-3 right-3 hidden h-4 w-4 text-ink-950/15 transition group-hover:text-brand-600 sm:block" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
