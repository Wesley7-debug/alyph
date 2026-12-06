import { Upload } from "lucide-react";
import { Button } from "../../../components/ui/Button";

interface ContentUploadHeaderProps {
  assetCount: number;
  hasData: boolean;
  uploading: boolean;
  onChooseFiles: () => void;
}

export function ContentUploadHeader({
  assetCount,
  hasData,
  uploading,
  onChooseFiles,
}: ContentUploadHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-medium text-ink-950/45">Library</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.04em]">
          Content library
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-950/55">
          Upload images and videos once, tag them, then reuse them across posts
          and weekly strategies.
        </p>
      </div>

      <div className="flex items-center gap-2">
        {hasData ? (
          <span className="rounded-full border border-cream-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-ink-950/50">
            {assetCount} {assetCount === 1 ? "file" : "files"}
          </span>
        ) : null}
        <Button
          type="button"
          onClick={onChooseFiles}
          disabled={uploading}
          className="h-10 bg-brand-600 text-white hover:bg-brand-700"
        >
          <Upload className="h-4 w-4" />
          Upload files
        </Button>
      </div>
    </header>
  );
}
