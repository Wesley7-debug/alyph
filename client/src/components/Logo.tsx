import { cn } from "../lib/utils";

export function Logo({
  className,
  markOnly = false,
  size = "md",
}: {
  className?: string;
  markOnly?: boolean;
  size?: "sm" | "md";
}) {
  if (markOnly) {
    return (
      <span
        className={cn(
          "grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600 font-display text-sm font-extrabold text-white shadow-lg shadow-brand-600/20",
          className,
        )}
        aria-hidden="true"
      >
        A
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-baseline font-display font-extrabold leading-none tracking-[-0.07em]",
        size === "sm" ? "text-[20px]" : "text-[1.7rem]",
        className,
      )}
    >
      Alyph
      <span className="text-brand-500">.</span>
    </span>
  );
}
