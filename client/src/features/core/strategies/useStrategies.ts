import { toast } from "sonner";
import type {
  GenerateStrategyInput,
  StrategyFilters,
} from "@alyph/shared";
import { queryStore, useMutation, useQuery } from "../../../store/query";
import { strategiesApi } from "./strategies-api";
import { strategyErrorMessage, weekLabel } from "./strategies-ui";

export const strategiesKey = ["strategies"] as const;

export function useStrategies(filters: StrategyFilters = {}) {
  return useQuery(
    ["strategies", "list", filters],
    () => strategiesApi.list(filters),
    { keepPreviousData: true },
  );
}

function useStrategyInvalidation() {
  return () => {
    queryStore.invalidateQueries({ queryKey: strategiesKey });
    queryStore.invalidateQueries({ queryKey: ["posts"] });
  };
}

export function useGenerateStrategy() {
  const invalidate = useStrategyInvalidation();

  return useMutation(
    (input: GenerateStrategyInput) => strategiesApi.generate(input),
    {
      onSuccess: (strategy) => {
        invalidate();
        toast.success(`Plan for ${weekLabel(strategy.weekOf)} generated`);
      },
      onError: (error) => {
        toast.error(strategyErrorMessage(error));
      },
    },
  );
}

export function useApproveStrategy() {
  const invalidate = useStrategyInvalidation();

  return useMutation(
    (strategyId: string) => strategiesApi.approve(strategyId),
    {
      onSuccess: ({ planning }) => {
        invalidate();

        const created = planning.created;
        const scheduled = planning.scheduled;
        const drafts = planning.drafts;

        if (created === 0) {
          toast("Plan approved", {
            description:
              planning.warnings[0] ??
              "No posts were created. Check your connected accounts.",
          });
        } else {
          toast.success("Plan approved", {
            description: `${created} post${created === 1 ? "" : "s"} created · ${scheduled} scheduled · ${drafts} draft${drafts === 1 ? "" : "s"}.`,
          });
        }

        if (planning.warnings.length > 0) {
          toast("A few slots need attention", {
            description: planning.warnings.slice(0, 3).join(" "),
          });
        }
      },
      onError: (error) => {
        toast.error(strategyErrorMessage(error));
      },
    },
  );
}

export function usePlanStrategy() {
  const invalidate = useStrategyInvalidation();

  return useMutation(
    (strategyId: string) => strategiesApi.plan(strategyId),
    {
      onSuccess: (planning) => {
        invalidate();

        if (planning.created === 0) {
          toast("Nothing new to create", {
            description:
              planning.warnings[0] ??
              "Every slot already has a post or needs attention.",
          });
        } else {
          toast.success(
            `${planning.created} post${planning.created === 1 ? "" : "s"} created`,
            {
              description: `${planning.scheduled} scheduled · ${planning.drafts} draft${planning.drafts === 1 ? "" : "s"}.`,
            },
          );
        }

        if (planning.warnings.length > 0) {
          toast("Some slots were left as drafts or skipped", {
            description: planning.warnings.slice(0, 3).join(" "),
          });
        }
      },
      onError: (error) => {
        toast.error(strategyErrorMessage(error));
      },
    },
  );
}
