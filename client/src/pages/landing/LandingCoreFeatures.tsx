import { Palette, Recycle, Sparkles } from "lucide-react";

const memoryTags = [
  "Voice: direct, warm, never corporate",
  "Audience: founders and small teams",
  "Never say: synergy, disrupt, leverage",
];

const mediaTiles = [
  "bg-[linear-gradient(135deg,#eff2f5,#ffffff)]",
  "bg-[linear-gradient(135deg,#7a1e33,#a83a50)]",
  "bg-[linear-gradient(135deg,#f8f1e5,#ffffff)]",
];

export function LandingCoreFeatures() {
  return (
    <section id="features" className="relative px-5 py-20 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-brand-600">
              One system
            </p>
            <h2 className="mt-4 text-balance font-serif text-5xl leading-[0.95] tracking-[-0.03em] sm:text-6xl">
              Less posting.{" "}
              <span className="italic text-ink-950/40">More momentum.</span>
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-ink-950/50">
            Most tools give you a scheduler and leave the thinking to you. Alyph
            owns the loop: remember, plan, create, publish, learn.
          </p>
        </div>

        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          <article className="group relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-ink-950/10 bg-white p-7 text-ink-950 transition duration-300 hover:-translate-y-1">
            <div
              className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand-100/40 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-brand-700">
                01 / Weekly strategy
              </span>
              <Sparkles className="h-4 w-4 text-brand-700" />
            </div>
            <h3 className="relative mt-5 font-serif text-3xl leading-[1] tracking-[-0.02em]">
              A plan every week, not a blank page.
            </h3>
            <p className="relative mt-3 text-sm leading-relaxed text-ink-950/50">
              Alyph turns brand memory and last week&apos;s performance into
              themes, formats and a publishing rhythm across every connected
              account.
            </p>

            <div className="relative mt-auto pt-7">
              <div className="rounded-2xl border border-cream-300 bg-cream-50 p-4">
                <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/40">
                  <span>This week</span>
                  <span className="text-gold-700">5 slots</span>
                </div>
                <div className="mt-3 grid grid-cols-5 gap-1.5">
                  {["M", "T", "W", "T", "F"].map((day, index) => {
                    const active = index === 1 || index === 3;

                    return (
                      <div
                        key={`${day}-${index}`}
                        className={`rounded-xl px-2 py-2.5 text-center ${
                          active
                            ? "bg-brand-600 text-white"
                            : "bg-cream-100 text-ink-950/40"
                        }`}
                      >
                        <p className="font-mono text-[8px] uppercase">{day}</p>
                        <span
                          className={`mx-auto mt-2 block h-1.5 w-1.5 rounded-full ${
                            active ? "bg-white" : "bg-cream-400"
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </article>

          <article className="group relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-ink-950/10 bg-white p-7 transition duration-300 hover:-translate-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-brand-600">
                02 / Brand memory
              </span>
              <Palette className="h-4 w-4 text-brand-600" />
            </div>
            <h3 className="mt-5 font-serif text-3xl leading-[1] tracking-[-0.02em]">
              A brain that remembers your brand.
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-ink-950/50">
              Voice, audience, offers, content pillars and the things you would
              never say. Every prompt starts from that memory, so posts sound
              like you.
            </p>

            <div className="mt-auto space-y-2 pt-7">
              {memoryTags.map((tag, index) => (
                <div
                  key={tag}
                  className="flex items-center gap-2 rounded-xl border border-cream-300 bg-cream-50 px-3 py-2.5 text-[10px] font-medium text-ink-950/55"
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      ["bg-brand-500", "bg-sage-500", "bg-gold-500"][index]
                    }`}
                  />
                  {tag}
                </div>
              ))}
            </div>

            <span
              className="pointer-events-none absolute -bottom-10 -right-6 font-serif text-[9rem] leading-none text-ink-950/[0.04]"
              aria-hidden="true"
            >
              A
            </span>
          </article>

          <article className="group relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-ink-950/10 bg-white p-7 transition duration-300 hover:-translate-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-gold-700">
                03 / Content recycling
              </span>
              <Recycle className="h-4 w-4 text-gold-700" />
            </div>
            <h3 className="mt-5 font-serif text-3xl leading-[1] tracking-[-0.02em]">
              Your best work keeps working.
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-ink-950/50">
              Images and videos live in one library. Alyph selects what fits each
              slot, rotates assets and avoids repeating the same post too soon.
            </p>

            <div className="mt-auto grid grid-cols-3 gap-2 pt-7">
              {mediaTiles.map((tone, index) => (
                <div
                  key={tone}
                  className={`relative aspect-[4/5] overflow-hidden rounded-2xl ${tone}`}
                >
                  <span
                    className={`absolute left-2 top-2 font-mono text-[8px] uppercase tracking-[0.12em] ${
                      index === 1 ? "text-white/70" : "text-ink-950/40"
                    }`}
                  >
                    0{index + 1}
                  </span>
                  <span
                    className={`absolute inset-x-2 bottom-2 rounded-lg px-2 py-1 text-[8px] font-semibold backdrop-blur ${
                      index === 1
                        ? "bg-white/15 text-white"
                        : "bg-white/75 text-ink-950/60"
                    }`}
                  >
                    Reuse {92 - index * 7}%
                  </span>
                </div>
              ))}
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
