import { Palette, Recycle, Sparkles } from "lucide-react";

const coreFeatures = [
  {
    icon: Palette,
    tag: "Brand memory",
    title: "A brain that remembers your brand.",
    description:
      "Voice, audience, offers, content pillars and the things you would never say. Every prompt starts from that memory, so posts sound like you.",
    tone: "bg-peach text-amber-900",
  },
  {
    icon: Sparkles,
    tag: "Weekly strategy",
    title: "A plan every week, not a blank page.",
    description:
      "Alyph turns brand memory and last week's performance into themes, formats and a publishing rhythm across every connected account.",
    tone: "bg-sky text-brand-800",
  },
  {
    icon: Recycle,
    tag: "Content recycling",
    title: "Your best work keeps working.",
    description:
      "Images and videos live in one library. Alyph selects what fits each slot, rotates assets and avoids repeating the same post too soon.",
    tone: "bg-mint text-emerald-800",
  },
];

export function LandingCoreFeatures() {
  return (
    <section id="features" className="px-5 py-20 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
            One system
          </p>
          <h2 className="mt-4 text-balance font-display text-4xl font-bold leading-[1.02] tracking-[-0.055em] sm:text-5xl">
            Less posting. More momentum.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-ink-950/50">
            Most tools give you a scheduler and leave the thinking to you. Alyph
            owns the loop: remember, plan, create, publish, learn.
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {coreFeatures.map(({ icon: Icon, tag, title, description, tone }) => (
            <div
              key={tag}
              className="rounded-[24px] border border-cream-300 bg-white p-6 sm:p-7"
            >
              <span
                className={`grid h-12 w-12 place-items-center rounded-2xl ${tone}`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-950/35">
                {tag}
              </p>
              <h3 className="mt-1.5 font-display text-xl font-bold tracking-[-0.04em]">
                {title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-950/50">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
