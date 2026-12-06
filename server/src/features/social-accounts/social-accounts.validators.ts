import type {
  BlueskyConnectInput,
  SocialAccountPermissionsUpdate,
} from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";

const HANDLE_PATTERN =
  /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;
const DID_PATTERN = /^did:[a-z]+:[a-zA-Z0-9._:%-]+$/;

function invalid(message: string, field?: string): never {
  throw new HttpError(
    400,
    message,
    "VALIDATION_ERROR",
    field ? { field } : undefined,
  );
}

export function parseBlueskyConnectInput(body: unknown): BlueskyConnectInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    invalid("We couldn't read that request. Please try again.");
  }

  const value = (body as Record<string, unknown>).identifier;

  if (typeof value !== "string") {
    invalid("Enter your Bluesky handle.", "identifier");
  }

  let identifier = value.trim();

  if (identifier.startsWith("@")) {
    identifier = identifier.slice(1);
  }

  if (!identifier || identifier.length > 253) {
    invalid("Enter a valid Bluesky handle or DID.", "identifier");
  }

  if (identifier.startsWith("did:")) {
    if (!DID_PATTERN.test(identifier)) {
      invalid("Enter a valid atproto DID.", "identifier");
    }
  } else {
    identifier = identifier.toLowerCase();

    if (!HANDLE_PATTERN.test(identifier)) {
      invalid(
        "Enter a valid Bluesky handle, for example alice.bsky.social.",
        "identifier",
      );
    }
  }

  return { identifier };
}

const PERMISSION_KEYS = ["publishing", "comments", "analytics"] as const;

export function parsePermissionsInput(
  body: unknown,
): SocialAccountPermissionsUpdate {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    invalid("We couldn't read that request. Please try again.");
  }

  const input = body as Record<string, unknown>;
  const update: SocialAccountPermissionsUpdate = {};

  for (const key of PERMISSION_KEYS) {
    const value = input[key];

    if (value === undefined) continue;

    if (typeof value !== "boolean") {
      invalid("Permission values must be true or false.", key);
    }

    update[key] = value;
  }

  if (Object.keys(update).length === 0) {
    invalid("Choose at least one permission to update.");
  }

  return update;
}

const CONNECTED_PLATFORMS = ["bluesky", "x"] as const;

export type ConnectedPlatform = (typeof CONNECTED_PLATFORMS)[number];

export function parseConnectedPlatform(value: unknown): ConnectedPlatform {
  if (
    typeof value !== "string" ||
    !CONNECTED_PLATFORMS.includes(value as ConnectedPlatform)
  ) {
    throw new HttpError(
      404,
      "That social platform is not supported yet.",
      "SOCIAL_PLATFORM_UNKNOWN",
    );
  }

  return value as ConnectedPlatform;
}
