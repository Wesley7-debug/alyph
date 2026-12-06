import { toast } from "sonner";
import type {
  ContentAsset,
  ContentAssetFilters,
  ContentAssetUpdateInput,
} from "@alyph/shared";
import { queryStore, useMutation, useQuery } from "../../store/query";
import { contentApi } from "./content-api";

const contentKey = ["content"] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}

export function useContentAssets(filters: ContentAssetFilters) {
  const query = useQuery(
    ["content", filters],
    () => contentApi.list(filters),
    { keepPreviousData: true },
  );

  const uploadMutation = useMutation(
    async (files: File[]) => {
      const uploaded: ContentAsset[] = [];

      for (const file of files) {
        uploaded.push(await contentApi.upload(file));
      }

      return uploaded;
    },
    {
      onSuccess: (assets) => {
        queryStore.invalidateQueries({ queryKey: contentKey });

        toast.success(
          assets.length === 1
            ? `${assets[0]?.originalName ?? "File"} uploaded`
            : `${assets.length} files uploaded`,
        );
      },
      onError: (error) => {
        // A batch can fail after some files have already reached storage.
        queryStore.invalidateQueries({ queryKey: contentKey });
        toast.error(errorMessage(error));
      },
    },
  );

  const updateMutation = useMutation(
    ({
      assetId,
      input,
    }: {
      assetId: string;
      input: ContentAssetUpdateInput;
    }) => contentApi.update(assetId, input),
    {
      onSuccess: (asset) => {
        queryStore.setQueriesData<ContentAsset[]>(
          { queryKey: contentKey },
          (current) =>
            current?.map((item) => (item.id === asset.id ? asset : item)),
        );
        toast.success("Details saved");
      },
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  const deleteMutation = useMutation(
    (assetId: string) => contentApi.remove(assetId),
    {
      onSuccess: (_data, assetId) => {
        queryStore.setQueriesData<ContentAsset[]>(
          { queryKey: contentKey },
          (current) => current?.filter((item) => item.id !== assetId),
        );
        toast.success("File deleted");
      },
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  return { query, uploadMutation, updateMutation, deleteMutation };
}
