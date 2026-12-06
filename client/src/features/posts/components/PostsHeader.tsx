import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../../../components/ui/Button";

interface PostsHeaderProps {
  showPublishWarning: boolean;
  onNewPost: () => void;
}

export function PostsHeader({
  showPublishWarning,
  onNewPost,
}: PostsHeaderProps) {
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-950/45">Publishing</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.04em]">
            Posts &amp; calendar
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-950/55">
            Write once, choose the accounts, and keep every scheduled,
            published or failed delivery on one calendar.
          </p>
        </div>

        <Button type="button" onClick={onNewPost} className="h-10">
          <Plus className="h-4 w-4" />
          New post
        </Button>
      </header>

      {showPublishWarning ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>
            No connected account can publish yet. Enable “Publish posts” and
            reconnect if your platform requires new permissions.
          </span>
          <Link to="/dashboard/accounts" className="font-semibold underline">
            Open accounts
          </Link>
        </div>
      ) : null}
    </>
  );
}
