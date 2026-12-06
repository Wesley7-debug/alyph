import type { RequestHandler } from "express";
import {
  getMonitoringOverview,
  runWorkerHealthCheck,
} from "./monitoring.service";

export const getMonitoringOverviewHandler: RequestHandler = async (
  _req,
  res,
) => {
  res.json(await getMonitoringOverview());
};

export const verifyMonitoringHandler: RequestHandler = async (_req, res) => {
  await runWorkerHealthCheck({ source: "manual" });
  res.json(await getMonitoringOverview());
};
