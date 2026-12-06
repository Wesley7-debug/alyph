import type { RequestHandler } from "express";
import {
  getAccountSettings,
  removeAccountAvatar,
  updateAccountAvatar,
  updateAccountPreferences,
  updateAccountProfile,
} from "./settings.service";
import {
  parsePreferencesUpdate,
  parseProfileUpdate,
} from "./settings.validators";

export const getSettings: RequestHandler = async (req, res) => {
  res.json(await getAccountSettings(req.user!.id));
};

export const patchProfile: RequestHandler = async (req, res) => {
  const input = parseProfileUpdate(req.body);
  res.json(await updateAccountProfile(req.user!.id, input));
};

export const patchPreferences: RequestHandler = async (req, res) => {
  const input = parsePreferencesUpdate(req.body);
  res.json(await updateAccountPreferences(req.user!.id, input));
};

export const putAvatar: RequestHandler = async (req, res) => {
  const contentType =
    typeof req.headers["content-type"] === "string"
      ? req.headers["content-type"].split(";")[0]?.trim().toLowerCase()
      : undefined;

  res.json(await updateAccountAvatar(req.user!.id, contentType, req.body));
};

export const deleteAvatar: RequestHandler = async (req, res) => {
  res.json(await removeAccountAvatar(req.user!.id));
};
