import { useEffect, useState } from "react";
import { cn, initials } from "../lib/utils";

/**
 * Avatar for the signed-in account. Falls back to initials when there is no
 * image or the signed URL has expired, and resets after a new upload.
 */
export function UserAvatar({
  name,
  avatarUrl,
  className,
}: {
  name: string;
  avatarUrl: string | null;
  className?: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !imageFailed) {
    return (
      <img
        src={avatarUrl}
        alt=""
        onError={() => setImageFailed(true)}
        className={cn("shrink-0 object-cover", className)}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center font-bold", className)}
    >
      {initials(name)}
    </span>
  );
}
