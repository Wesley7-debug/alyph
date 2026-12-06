import type { RequestHandler } from "express";
import {
  createBlueskyAuthorization,
  disconnectBluesky,
  getBlueskyConnectionStatus,
} from "./bluesky-oauth.service";
import {
  createXAuthorization,
  disconnectX,
  getXConnectionStatus,
} from "./x-oauth.service";
import {
  parseBlueskyConnectInput,
  parseConnectedPlatform,
  parsePermissionsInput,
} from "./social-accounts.validators";
import { updateSocialAccountPermissions } from "./social-accounts.permissions.service";
import { listSocialAccounts } from "./social-accounts.service";

export const listConnectedSocialAccounts: RequestHandler = async (
  req,
  res,
) => {
  res.json(await listSocialAccounts(req.user!.id));
};

export const initiateBlueskyConnection: RequestHandler = async (req, res) => {
  const input = parseBlueskyConnectInput(req.body);
  res.json(await createBlueskyAuthorization(req.user!.id, input.identifier));
};

export const getBlueskyStatus: RequestHandler = async (req, res) => {
  res.json(await getBlueskyConnectionStatus(req.user!.id));
};

export const deleteBlueskyConnection: RequestHandler = async (req, res) => {
  await disconnectBluesky(req.user!.id);
  res.status(204).end();
};

export const initiateXConnection: RequestHandler = async (req, res) => {
  res.json(await createXAuthorization(req.user!.id));
};

export const getXStatus: RequestHandler = async (req, res) => {
  res.json(await getXConnectionStatus(req.user!.id));
};

export const deleteXConnection: RequestHandler = async (req, res) => {
  await disconnectX(req.user!.id);
  res.status(204).end();
};

export const updatePermissions: RequestHandler = async (req, res) => {
  const platform = parseConnectedPlatform(req.params.platform);
  const input = parsePermissionsInput(req.body);
  res.json(
    await updateSocialAccountPermissions(req.user!.id, platform, input),
  );
};
