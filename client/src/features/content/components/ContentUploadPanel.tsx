import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { AlertCircle, Loader2, Upload, UploadCloud } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";
import { UPLOAD_TYPES } from "../content-upload";
import { ContentUploadHeader } from "./ContentUploadHeader";

interface ContentUploadPanelProps {
  assetCount: number;
  hasData: boolean;
  isEmptyLibrary: boolean;
  uploading: boolean;
  uploadingCount: number;
  uploadError: string | null;
  onFiles: (files: FileList | null) => void;
}

export function ContentUploadPanel({
  assetCount,
  hasData,
  isEmptyLibrary,
  uploading,
  uploadingCount,
  uploadError,
  onFiles,
}: ContentUploadPanelProps) {
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragActive(false);
    onFiles(event.dataTransfer.files);
  }

  return (
    <>
      <ContentUploadHeader
        assetCount={assetCount}
        hasData={hasData}
        uploading={uploading}
        onChooseFiles={() => fileInputRef.current?.click()}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={UPLOAD_TYPES.join(",")}
        onChange={(event) => {
          onFiles(event.target.files);
          event.target.value = "";
        }}
        className="sr-only"
        aria-label="Upload images or videos"
      />
      <section
        onDragEnter={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
            return;
          }

          setDragActive(false);
        }}
        onDrop={handleDrop}
        className={cn(
          "rounded-2xl border border-dashed transition",
          isEmptyLibrary ? "p-6 sm:p-10" : "p-4 sm:p-5",
          dragActive
            ? "border-brand-500 bg-brand-50/60"
            : "border-cream-300 bg-white",
        )}
      >
        {isEmptyLibrary ? (
          <div className="flex flex-col items-center text-center">
            <span
              className={cn(
                "grid h-14 w-14 place-items-center rounded-2xl",
                dragActive
                  ? "bg-brand-100 text-brand-700"
                  : "bg-cream-100 text-ink-950/55",
              )}
            >
              <UploadCloud className="h-6 w-6" />
            </span>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-[-0.04em]">
              {dragActive ? "Drop to upload" : "Start your content library"}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-950/55">
              Add the images and videos you reuse most. Alt text and tags make
              them easy for Alyph to find, plan and recycle.
            </p>
            <Button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="mt-5 h-10 bg-brand-600 text-white hover:bg-brand-700"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {uploading
                ? `Uploading ${uploadingCount} ${
                    uploadingCount === 1 ? "file" : "files"
                  }…`
                : "Choose files"}
            </Button>
            <p className="mt-3 text-[11px] leading-relaxed text-ink-950/40">
              JPEG, PNG, WebP, GIF, MP4, WebM or MOV · up to 50 MB each.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-ink-950/40">
              <span>Images and video</span>
              <span aria-hidden="true">·</span>
              <span>Alt text and tags</span>
              <span aria-hidden="true">·</span>
              <span>Private storage</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
                  dragActive
                    ? "bg-brand-100 text-brand-700"
                    : "bg-cream-100 text-ink-950/55",
                )}
              >
                <UploadCloud className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink-950">
                  {uploading
                    ? `Uploading ${uploadingCount} ${
                        uploadingCount === 1 ? "file" : "files"
                      }…`
                    : dragActive
                      ? "Drop to upload"
                      : "Drop images and videos here"}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-950/45">
                  JPEG, PNG, WebP, GIF, MP4, WebM or MOV · up to 50 MB each.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {uploading ? (
                <span className="flex items-center gap-1.5 text-xs text-ink-950/45">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Working…
                </span>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                <Upload className="h-4 w-4" />
                Choose files
              </Button>
            </div>
          </div>
        )}

        {uploading ? (
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-cream-100">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-brand-500" />
          </div>
        ) : null}
        {uploadError ? (
          <p
            className={cn(
              "flex items-start gap-1.5 text-xs leading-relaxed text-red-600",
              isEmptyLibrary ? "mt-4 justify-center" : "mt-3",
            )}
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {uploadError}
          </p>
        ) : null}
      </section>
    </>
  );
}
