export function LandingPlatformStrip() {
  return (
    <section className="border-b border-cream-300 bg-cream-50 px-5 py-5 sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-950/40 sm:text-xs">
        <span className="text-ink-950/30">Publishing to</span>
        {["X", "Bluesky", "LinkedIn"].map((platform) => (
          <span key={platform} className="text-ink-950/65">
            {platform}
          </span>
        ))}
        <span className="text-ink-950/25">
          Instagram · TikTok · YouTube next
        </span>
      </div>
    </section>
  );
}
