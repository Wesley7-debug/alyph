import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";

const log = logger.child({ module: "avatar-storage" });
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const allowedTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

let client: S3Client | null = null;

function getClient(): S3Client {
  if (!client) {
    client = new S3Client({
      region: env.AWS_REGION ?? "us-east-1",
      // Neon Object Storage requires path-style addressing. Native AWS S3
      // uses its own default endpoint and virtual-hosted addressing.
      ...(env.AWS_ENDPOINT_URL_S3
        ? { endpoint: env.AWS_ENDPOINT_URL_S3, forcePathStyle: true }
        : {}),
    });
  }

  return client;
}

function hasExpectedSignature(contentType: string, body: Buffer): boolean {
  if (contentType === "image/jpeg") {
    return (
      body.length >= 3 &&
      body[0] === 0xff &&
      body[1] === 0xd8 &&
      body[2] === 0xff
    );
  }

  if (contentType === "image/png") {
    return (
      body.length >= 8 &&
      body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    );
  }

  if (contentType === "image/webp") {
    return (
      body.length >= 12 &&
      body.toString("ascii", 0, 4) === "RIFF" &&
      body.toString("ascii", 8, 12) === "WEBP"
    );
  }

  return false;
}

export async function uploadAvatar(
  userId: string,
  contentType: string | undefined,
  body: unknown,
): Promise<{ key: string; contentType: string }> {
  if (!Buffer.isBuffer(body) || body.length === 0) {
    throw new HttpError(400, "Choose an image to upload.", "INVALID_AVATAR");
  }

  if (body.length > MAX_AVATAR_BYTES) {
    throw new HttpError(
      413,
      "Avatar images must be 5 MB or smaller.",
      "AVATAR_TOO_LARGE",
    );
  }

  const extension = contentType ? allowedTypes.get(contentType) : undefined;

  if (!contentType || !extension || !hasExpectedSignature(contentType, body)) {
    throw new HttpError(
      415,
      "Upload a valid JPEG, PNG, or WebP image.",
      "UNSUPPORTED_AVATAR_TYPE",
    );
  }

  const key = `avatars/${userId}/${randomUUID()}.${extension}`;

  try {
    await getClient().send(
      new PutObjectCommand({
        Bucket: env.AVATAR_S3_BUCKET,
        Key: key,
        Body: body,
        ContentLength: body.length,
        ContentType: contentType,
        CacheControl: "private, max-age=31536000, immutable",
      }),
    );
  } catch (error) {
    log.error("Avatar upload failed", {
      userId,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    throw new HttpError(
      502,
      "Avatar could not be uploaded. Please try again.",
      "AVATAR_UPLOAD_FAILED",
    );
  }

  return { key, contentType };
}

export async function deleteAvatar(key: string): Promise<void> {
  await getClient().send(
    new DeleteObjectCommand({
      Bucket: env.AVATAR_S3_BUCKET,
      Key: key,
    }),
  );
}

export function isStoredAvatar(userId: string, avatarUrl: string): boolean {
  return avatarUrl.startsWith(`avatars/${userId}/`);
}

export async function signAvatarUrl(key: string): Promise<string> {
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({
      Bucket: env.AVATAR_S3_BUCKET,
      Key: key,
    }),
    { expiresIn: 60 * 60 },
  );
}

export { MAX_AVATAR_BYTES };
