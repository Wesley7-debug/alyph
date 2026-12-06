import type { RequestHandler } from "express";
import {
  approveStrategy,
  generateStrategy,
  getStrategy,
  listStrategies,
  planStrategy,
} from "./strategies.service";
import {
  parseGenerateStrategyInput,
  parseStrategyFilters,
  parseStrategyId,
} from "./strategies.validators";

export const listStrategiesHandler: RequestHandler = async (req, res) => {
  const filters = parseStrategyFilters(req.query as Record<string, unknown>);
  res.json(await listStrategies(req.user!.id, filters));
};

export const generateStrategyHandler: RequestHandler = async (req, res) => {
  const input = parseGenerateStrategyInput(req.body);
  res.status(201).json(await generateStrategy(req.user!.id, input));
};

export const getStrategyHandler: RequestHandler = async (req, res) => {
  const strategyId = parseStrategyId(req.params.strategyId);
  res.json(await getStrategy(req.user!.id, strategyId));
};

export const approveStrategyHandler: RequestHandler = async (req, res) => {
  const strategyId = parseStrategyId(req.params.strategyId);
  res.json(await approveStrategy(req.user!.id, strategyId));
};

export const planStrategyHandler: RequestHandler = async (req, res) => {
  const strategyId = parseStrategyId(req.params.strategyId);
  res.json(await planStrategy(req.user!.id, strategyId));
};
