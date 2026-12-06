import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import type { ContentAssetKind } from "@alyph/shared";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";

const log = logger.child({ module: "content-storage" });

export const MAX_CONTENT_BYTES = 50 * 1024 * 1024;
export const CONTENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
];

const allowedTypes = new Map<
  string,
  { extension: string; kind: ContentAssetKind }
>([
  ["image/jpeg", { extension: "jpg", kind: "image" }],
  ["image/png", { extension: "png", kind: "image" }],
  ["image/webp", { extension: "webp", kind: "image" }],
  ["image/gif", { extension: "gif", kind: "image" }],
  ["video/mp4", { extension: "mp4", kind: "video" }],
  ["video/webm", { extension: "webm", kind: "video" }],
  ["video/quicktime", { extension: "mov", kind: "video" }],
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
      body
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    );
  }

  if (contentType === "image/webp") {
    return (
      body.length >= 12 &&
      body.toString("ascii", 0, 4) === "RIFF" &&
      body.toString("ascii", 8, 12) === "WEBP"
    );
  }

  if (contentType === "image/gif") {
    if (body.length < 6) return false;
    const header = body.toString("ascii", 0, 6);
    return header === "GIF87a" || header === "GIF89a";
  }

  if (contentType === "video/webm") {
    return (
      body.length >= 4 &&
      body[0] === 0x1a &&
      body[1] === 0x45 &&
      body[2] === 0xdf &&
      body[3] === 0xa3
    );
  }

  if (contentType === "video/mp4" || contentType === "video/quicktime") {
    // ISO base media files (MP4/MOV) carry the `ftyp` box at offset 4.
    return body.length >= 8 && body.toString("ascii", 4, 8) === "ftyp";
  }

  return false;
}

export async function uploadContentObject(
  userId: string,
  contentType: string | undefined,
  body: unknown,
): Promise<{
  key: string;
  kind: ContentAssetKind;
  contentType: string;
  sizeBytes: number;
}> {
  const type = contentType ? allowedTypes.get(contentType) : undefined;

  if (!contentType || !type) {
    throw new HttpError(
      415,
      "Upload a JPEG, PNG, WebP, GIF, MP4, WebM or MOV file.",
      "UNSUPPORTED_CONTENT_TYPE",
    );
  }

  if (!Buffer.isBuffer(body) || body.length === 0) {
    throw new HttpError(
      400,
      "Choose an image or video to upload.",
      "INVALID_CONTENT",
    );
  }

  if (body.length > MAX_CONTENT_BYTES) {
    throw new HttpError(
      413,
      "Files must be 50 MB or smaller.",
      "CONTENT_TOO_LARGE",
    );
  }

  if (!hasExpectedSignature(contentType, body)) {
    throw new HttpError(
      415,
      "That file does not look like a valid image or video.",
      "INVALID_CONTENT_SIGNATURE",
    );
  }

  const key = `content/${userId}/${randomUUID()}.${type.extension}`;

  try {
    await getClient().send(
      new PutObjectCommand({
        Bucket: env.CONTENT_S3_BUCKET,
        Key: key,
        Body: body,
        ContentLength: body.length,
        ContentType: contentType,
        CacheControl: "private, max-age=31536000, immutable",
      }),
    );
  } catch (error) {
    log.error("Content upload failed", {
      userId,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    throw new HttpError(
      502,
      "That file could not be uploaded. Please try again.",
      "CONTENT_UPLOAD_FAILED",
    );
  }

  return {
    key,
    kind: type.kind,
    contentType,
    sizeBytes: body.length,
  };
}

/**
 * Loads the raw bytes of a private content object for a provider call.
 * Publishing must use bytes, not signed URLs: X and Bluesky upload the file
 * themselves and private storage URLs may not be reachable from their servers.
 */
export async function readContentObject(key: string): Promise<Buffer> {
  try {
    const response = await getClient().send(
      new GetObjectCommand({
        Bucket: env.CONTENT_S3_BUCKET,
        Key: key,
      }),
    );

    if (!response.Body) {
      throw new Error("Object body was empty");
    }

    return Buffer.from(await response.Body.transformToByteArray());
  } catch (error) {
    log.error("Content read failed", {
      key,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    throw new HttpError(
      502,
      "That file could not be loaded for publishing. Please try again.",
      "CONTENT_READ_FAILED",
    );
  }
}

export async function deleteContentObject(key: string): Promise<void> {
  try {
    await getClient().send(
      new DeleteObjectCommand({
        Bucket: env.CONTENT_S3_BUCKET,
        Key: key,
      }),
    );
  } catch (error) {
    log.error("Content delete failed", {
      key,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    throw new HttpError(
      502,
      "That file could not be deleted. Please try again.",
      "CONTENT_DELETE_FAILED",
    );
  }
}

export async function signContentUrls(
  keys: string[],
): Promise<Map<string, string>> {
  try {
    const entries = await Promise.all(
      keys.map(async (key) => {
        const url = await getSignedUrl(
          getClient(),
          new GetObjectCommand({
            Bucket: env.CONTENT_S3_BUCKET,
            Key: key,
          }),
          { expiresIn: 60 * 60 * 6 },
        );

        return [key, url] as const;
      }),
    );

    return new Map(entries);
  } catch (error) {
    log.error("Content URL signing failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    throw new HttpError(
      502,
      "Your content library is temporarily unavailable. Please try again.",
      "CONTENT_SIGNING_FAILED",
    );
  }
}
