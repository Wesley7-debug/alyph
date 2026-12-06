import { toast } from "sonner";
import { queryStore, useMutation, useQuery } from "../../store/query";
import { monitoringApi } from "./monitoring-api";

export const monitoringKey = ["admin", "monitoring"] as const;

export function useMonitoring() {
  const query = useQuery(monitoringKey, monitoringApi.getOverview, {
    refetchInterval: 15_000,
    staleTime: 5_000,
  });

  const verify = useMutation(() => monitoringApi.verify(), {
    onSuccess: (data) => {
      queryStore.setQueryData(monitoringKey, data);
      toast.success("Health check completed");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "The health check could not run.",
      );
    },
  });

  return { query, verify };
}
