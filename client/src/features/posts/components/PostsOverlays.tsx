import type {
  Brand,
  Post,
  SocialAccountSummary,
} from "@alyph/shared";
import { PostComposer } from "./PostComposer";
import { PostDetailPanel } from "./PostDetailPanel";

export interface ComposerState {
  key: string;
  post: Post | null;
  initialDayKey?: string | null;
}

interface PostsOverlaysProps {
  timezone: string;
  brands: Brand[];
  accounts: SocialAccountSummary[];
  selectedPostId: string | null;
  detail: {
    post: Post | null;
    loading: boolean;
    error: string | null;
  };
  composer: ComposerState | null;
  onRefreshDetail: () => void;
  onCloseDetail: () => void;
  onEdit: (post: Post) => void;
  onCloseComposer: () => void;
}

export function PostsOverlays({
  timezone,
  brands,
  accounts,
  selectedPostId,
  detail,
  composer,
  onRefreshDetail,
  onCloseDetail,
  onEdit,
  onCloseComposer,
}: PostsOverlaysProps) {
  return (
    <>
      {selectedPostId ? (
        <PostDetailPanel
          post={detail.post}
          loading={detail.loading}
          error={detail.error}
          timezone={timezone}
          onClose={onCloseDetail}
          onRefresh={onRefreshDetail}
          onEdit={onEdit}
        />
      ) : null}

      {composer ? (
        <PostComposer
          key={composer.key}
          post={composer.post}
          brands={brands}
          accounts={accounts}
          defaultTimezone={timezone}
          initialDayKey={composer.initialDayKey}
          onClose={onCloseComposer}
        />
      ) : null}
    </>
  );
}
