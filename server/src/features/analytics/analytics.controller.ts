import type { RequestHandler } from "express";
import { getAnalyticsOverview, refreshAnalytics } from "./analytics.service";
import {
  parseAnalyticsPeriod,
  parseAnalyticsRefreshPeriod,
} from "./analytics.validators";

export const getAnalyticsOverviewHandler: RequestHandler = async (
  req,
  res,
) => {
  const period = parseAnalyticsPeriod(req.query.period);
  res.json(await getAnalyticsOverview(req.user!.id, period));
};

export const refreshAnalyticsHandler: RequestHandler = async (req, res) => {
  const period = parseAnalyticsRefreshPeriod(req.body);
  res.json(await refreshAnalytics(req.user!.id, period));
};
