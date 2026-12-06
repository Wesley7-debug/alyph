import { cn, initials } from "../../lib/utils";

const palettes = [
  "bg-emerald-100 text-emerald-700",
  "bg-sky-100 text-sky-700",
  "bg-amber-100 text-amber-700",
  "bg-violet-100 text-violet-700",
  "bg-rose-100 text-rose-700",
  "bg-teal-100 text-teal-700",
];

const sizes = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
};

export function Avatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const index =
    Array.from(name).reduce((sum, character) => {
      return sum + character.charCodeAt(0);
    }, 0) % palettes.length;

  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-semibold",
        palettes[index],
        sizes[size],
        className,
      )}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
