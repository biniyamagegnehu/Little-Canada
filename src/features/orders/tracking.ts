import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { getServerEnv } from "@/lib/config/env";
import { AppError } from "@/lib/errors/app-error";

const TRACKING_TOKEN_BYTES = 32; // 256 bits of CSPRNG entropy
const AES_GCM_IV_BYTES = 12;

export interface EncryptedTrackingTokenPayload {
  iv: string;
  tag: string;
  ciphertext: string;
}

/**
 * Generates a readable, collision-resistant public order reference.
 */
export function generateOrderNumber(now: Date = new Date()): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `ORD-${datePart}-${randomPart}`;
}

/**
 * Generates a cryptographically secure private customer tracking token.
 */
export function generateTrackingToken(): string {
  return randomBytes(TRACKING_TOKEN_BYTES).toString("base64url");
}

/**
 * Computes a deterministic SHA-256 hex digest of a raw tracking token for storage/lookup.
 */
export function hashTrackingToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function deriveIdempotencyEncryptionKey(): Buffer {
  const env = getServerEnv();
  const baseSecret =
    env.AUTH_SECRET ??
    (env.NODE_ENV !== "production" ? env.DATABASE_URL : undefined);

  if (!baseSecret) {
    throw new AppError(
      "Server encryption secret is not configured.",
      "INTERNAL_ERROR",
      500,
    );
  }

  return createHash("sha256")
    .update(`little-canada:idempotency-tracking-token:${baseSecret}`)
    .digest();
}

/**
 * Encrypts a raw tracking token with AES-256-GCM so idempotent replays can
 * restore it without storing plaintext tracking tokens in PostgreSQL.
 */
export function encryptTrackingTokenForIdempotency(
  rawToken: string,
): EncryptedTrackingTokenPayload {
  const key = deriveIdempotencyEncryptionKey();
  const iv = randomBytes(AES_GCM_IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(rawToken, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return {
    iv: iv.toString("base64url"),
    tag: tag.toString("base64url"),
    ciphertext: ciphertext.toString("base64url"),
  };
}

/**
 * Decrypts a tracking token previously encrypted for idempotent replay.
 */
export function decryptTrackingTokenFromIdempotency(
  payload: EncryptedTrackingTokenPayload,
): string {
  const key = deriveIdempotencyEncryptionKey();
  const iv = Buffer.from(payload.iv, "base64url");
  const tag = Buffer.from(payload.tag, "base64url");
  const ciphertext = Buffer.from(payload.ciphertext, "base64url");

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}
