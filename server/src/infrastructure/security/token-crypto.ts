import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

export function decodeEncryptionKey(value: string): Buffer {
  const trimmed = value.trim();

  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }

  const normalized = trimmed.replace(/-/g, "+").replace(/_/g, "/");

  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY must be base64/base64url or 64-character hex.",
    );
  }

  const key = Buffer.from(normalized, "base64");

  if (key.length !== 32) {
    throw new Error("TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes.");
  }

  return key;
}

/**
 * Encrypts an arbitrary JSON value with AES-256-GCM. The payload format is
 * versioned so key/format changes can be handled explicitly later.
 */
export function encryptJson(value: unknown, key: Buffer): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from(VERSION));

  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);

  return [
    VERSION,
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptJson<T>(payload: string, key: Buffer): T {
  const [version, ivPart, tagPart, ciphertextPart] = payload.split(".");

  if (
    version !== VERSION ||
    !ivPart ||
    !tagPart ||
    !ciphertextPart
  ) {
    throw new Error("Encrypted OAuth payload has an unsupported format.");
  }

  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(ivPart, "base64url"),
  );
  decipher.setAAD(Buffer.from(VERSION));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));

  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextPart, "base64url")),
    decipher.final(),
  ]);

  return JSON.parse(plaintext.toString("utf8")) as T;
}
