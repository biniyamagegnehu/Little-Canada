import "server-only";
import { randomBytes } from "node:crypto";
import { publicEnv } from "@/lib/config/env";

const QR_TOKEN_BYTES = 18; // 144 bits -> 24 URL-safe base64url chars

/**
 * Generates a cryptographically secure, non-sequential public QR identifier.
 */
export function generatePublicQrToken(): string {
  return randomBytes(QR_TOKEN_BYTES).toString("base64url");
}

/**
 * Builds the permanent customer-facing QR destination URL using `NEXT_PUBLIC_APP_URL`.
 */
export function buildTableQrUrl(qrToken: string): string {
  const baseUrl = publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  return `${baseUrl}/t/${encodeURIComponent(qrToken)}`;
}
