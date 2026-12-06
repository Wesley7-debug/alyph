import type { PostStatus } from "@alyph/shared";
import { cn } from "../../../lib/utils";
import { postStatusLabel, postStatusStyle } from "../posts-ui";

export function PostStatusBadge({
  status,
  className,
}: {
  status: PostStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em]",
        postStatusStyle(status),
        className,
      )}
    >
      {postStatusLabel(status)}
    </span>
  );
}
