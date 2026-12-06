import type { AnalyticsPeriod } from "@alyph/shared";
import { toast } from "sonner";
import { queryStore, useMutation, useQuery } from "../../store/query";
import { analyticsApi } from "./analytics-api";

export const analyticsKey = (period: AnalyticsPeriod) =>
  ["analytics", period] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Analytics could not be refreshed.";
}

export function useAnalytics(period: AnalyticsPeriod) {
  const query = useQuery(
    analyticsKey(period),
    () => analyticsApi.getOverview(period),
    {
      staleTime: 60_000,
      keepPreviousData: true,
    },
  );

  const refresh = useMutation(() => analyticsApi.refresh(period), {
    onSuccess: (data) => {
      queryStore.setQueryData(analyticsKey(period), data);

      const { postsUpdated, accountsUpdated, errors } = data.refresh;

      if (errors.length > 0) {
        toast.message("Analytics partially refreshed", {
          description: errors.slice(0, 2).join(" · "),
        });
        return;
      }

      toast.success(
        `Refreshed ${postsUpdated} post${postsUpdated === 1 ? "" : "s"} and ${accountsUpdated} account${accountsUpdated === 1 ? "" : "s"}.`,
      );
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return { query, refresh };
}
