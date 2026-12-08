const items = [
  "Brand memory",
  "Weekly strategy",
  "Content recycling",
  "Human approval",
  "X",
  "Bluesky",
  "LinkedIn",
  "Instagram · next",
];

export function LandingPlatformStrip() {
  return (
    <section
      className="overflow-hidden border-y border-brand-200 bg-cream-100 py-4 text-ink-950"
      aria-label="Publishing platforms and capabilities"
    >
      <div className="marquee-mask flex w-max animate-marquee">
        {[0, 1].map((copy) => (
          <div
            key={copy}
            className="flex items-center gap-8 pr-8"
            aria-hidden={copy === 1}
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-ink-950/40">
              Publishing to
            </span>
            {items.map((item, index) => (
              <span
                key={item}
                className="flex items-center gap-8 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-950/70"
              >
                {item}
                <span
                  className={
                    ["text-brand-500", "text-gold-500", "text-sage-500"][
                      index % 3
                    ]
                  }
                >
                  ✳
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
