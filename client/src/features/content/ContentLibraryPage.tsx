import { useEffect, useState } from "react";
import type { ContentAssetKind } from "@alyph/shared";
import { ContentGrid } from "./components/ContentGrid";
import { ContentPreview } from "./components/ContentPreview";
import { ContentToolbar } from "./components/ContentToolbar";
import { ContentUploadPanel } from "./components/ContentUploadPanel";
import { validateUploadFiles } from "./content-upload";
import { useContentAssets } from "./useContentAssets";

function messageOf(error: unknown): string | null {
  return error instanceof Error && error.message ? error.message : null;
}

export function ContentLibraryPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [kind, setKind] = useState<"all" | ContentAssetKind>("all");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      300,
    );

    return () => window.clearTimeout(timer);
  }, [search]);

  const filters = {
    q: debouncedSearch || undefined,
    kind: kind === "all" ? undefined : kind,
    limit: 100,
  };
  const { query, uploadMutation, updateMutation, deleteMutation } =
    useContentAssets(filters);

  const assets = query.data ?? [];
  const selected = assets.find((asset) => asset.id === selectedId) ?? null;
  const hasFilters = Boolean(debouncedSearch) || kind !== "all";
  const isEmptyLibrary =
    !query.isPending &&
    !query.isError &&
    assets.length === 0 &&
    !hasFilters;
  const showToolbar = assets.length > 0 || hasFilters;
  const totalBytes = assets.reduce((sum, asset) => sum + asset.sizeBytes, 0);
  const uploadingCount = uploadMutation.variables?.length ?? 0;

  function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const { valid, error } = validateUploadFiles(Array.from(fileList));
    setUploadError(error);

    if (valid.length > 0) {
      uploadMutation.mutate(valid, {
        onSuccess: () => setUploadError(null),
      });
    }
  }

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setKind("all");
  }

  const activeUploadError =
    uploadError ??
    (uploadMutation.isError ? messageOf(uploadMutation.error) : null);

  return (
    <div className="animate-fade-up space-y-5">
      <ContentUploadPanel
        assetCount={assets.length}
        hasData={Boolean(query.data)}
        isEmptyLibrary={isEmptyLibrary}
        uploading={uploadMutation.isPending}
        uploadingCount={uploadingCount}
        uploadError={activeUploadError}
        onFiles={handleFiles}
      />

      {showToolbar ? (
        <ContentToolbar
          search={search}
          kind={kind}
          hasFilters={hasFilters}
          assetCount={assets.length}
          totalBytes={totalBytes}
          fetching={query.isFetching}
          onSearchChange={setSearch}
          onKindChange={setKind}
          onClearFilters={clearFilters}
        />
      ) : null}

      <ContentGrid
        assets={assets}
        pending={query.isPending}
        error={query.error}
        hasFilters={hasFilters}
        onRetry={() => void query.refetch()}
        onClearFilters={clearFilters}
        onOpen={setSelectedId}
      />

      {selected ? (
        <ContentPreview
          key={selected.id}
          asset={selected}
          saving={updateMutation.isPending}
          saveError={
            updateMutation.isError ? messageOf(updateMutation.error) : null
          }
          deleting={deleteMutation.isPending}
          deleteError={
            deleteMutation.isError ? messageOf(deleteMutation.error) : null
          }
          onSave={(input) =>
            updateMutation.mutate({ assetId: selected.id, input })
          }
          onDelete={() =>
            deleteMutation.mutate(selected.id, {
              onSuccess: () => setSelectedId(null),
            })
          }
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </div>
  );
}
