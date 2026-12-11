import type { RequestHandler } from "express";
import {
  approveAgentAction,
  getAgentCharacter,
  getAgentStatus,
  listAgentActions,
  rejectAgentAction,
  triggerAgentTask,
  updateAgentPolicy,
} from "./agent.service";
import {
  parseAgentActionFilters,
  parseAgentActionId,
  parseAgentPolicyUpdate,
  parseAgentTriggerInput,
} from "./agent.validators";

export const getAgentStatusHandler: RequestHandler = async (req, res) => {
  res.json(await getAgentStatus(req.user!.id));
};

export const getAgentCharacterHandler: RequestHandler = async (req, res) => {
  res.json(await getAgentCharacter(req.user!.id));
};

export const updateAgentPolicyHandler: RequestHandler = async (req, res) => {
  const input = parseAgentPolicyUpdate(req.body);
  res.json(await updateAgentPolicy(req.user!.id, input));
};

export const listAgentActionsHandler: RequestHandler = async (req, res) => {
  const filters = parseAgentActionFilters(
    req.query as Record<string, unknown>,
  );
  res.json(await listAgentActions(req.user!.id, filters));
};

export const approveAgentActionHandler: RequestHandler = async (req, res) => {
  const actionId = parseAgentActionId(req.params.actionId);
  res.json(await approveAgentAction(req.user!.id, actionId));
};

export const rejectAgentActionHandler: RequestHandler = async (req, res) => {
  const actionId = parseAgentActionId(req.params.actionId);
  res.json(await rejectAgentAction(req.user!.id, actionId));
};

export const triggerObserveHandler: RequestHandler = async (req, res) => {
  const input = parseAgentTriggerInput(req.body);
  res.status(202).json(
    await triggerAgentTask(req.user!.id, "observe", input.reason),
  );
};

export const triggerAnalyzeHandler: RequestHandler = async (req, res) => {
  const input = parseAgentTriggerInput(req.body);
  res.status(202).json(
    await triggerAgentTask(req.user!.id, "analyze", input.reason),
  );
};

export const triggerDiscoverHandler: RequestHandler = async (req, res) => {
  const input = parseAgentTriggerInput(req.body);
  res.status(202).json(
    await triggerAgentTask(req.user!.id, "discover", input.reason),
  );
};

export const triggerCharacterHandler: RequestHandler = async (req, res) => {
  const input = parseAgentTriggerInput(req.body);
  res.status(202).json(
    await triggerAgentTask(req.user!.id, "character", input.reason),
  );
};
