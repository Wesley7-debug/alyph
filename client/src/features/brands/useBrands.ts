import { toast } from "sonner";
import type {
  Brand,
  BrandInput,
  BrandUpdateInput,
} from "@alyph/shared";
import { queryStore, useMutation, useQuery } from "../../store/query";
import { brandsApi } from "./brands-api";

export const brandsKey = ["brands"] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}

export function useBrands() {
  const query = useQuery(brandsKey, brandsApi.list);

  const createMutation = useMutation(
    (input: BrandInput) => brandsApi.create(input),
    {
      onSuccess: (brand) => {
        queryStore.setQueryData<Brand[]>(brandsKey, () => [brand]);
        toast.success(`${brand.name} created`);
      },
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  const updateMutation = useMutation(
    ({
      brandId,
      input,
    }: {
      brandId: string;
      input: BrandUpdateInput;
    }) => brandsApi.update(brandId, input),
    {
      onSuccess: (brand) => {
        queryStore.setQueryData<Brand[]>(brandsKey, (current) =>
          current
            ? current.map((item) => (item.id === brand.id ? brand : item))
            : [brand],
        );
        toast.success("Brand saved");
      },
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  const deleteMutation = useMutation(
    (brandId: string) => brandsApi.remove(brandId),
    {
      onSuccess: (_data, brandId) => {
        queryStore.setQueryData<Brand[]>(brandsKey, (current) =>
          current?.filter((brand) => brand.id !== brandId) ?? [],
        );
        toast.success("Brand deleted");
      },
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  return { query, createMutation, updateMutation, deleteMutation };
}
