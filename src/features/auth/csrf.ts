import "server-only";
import { publicEnv } from "@/lib/config/env";
import { AppError } from "@/lib/errors/app-error";

const SAFE_HTTP_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function getConfiguredAppHost(): string | null {
  try {
    return new URL(publicEnv.NEXT_PUBLIC_APP_URL).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Verifies that state-changing cookie-authenticated requests originate from the same host.
 * Never blindly trusts client-supplied `X-Forwarded-Host` headers unless they match
 * the `Host` header or the configured `NEXT_PUBLIC_APP_URL` host.
 */
export function assertSameOrigin(request: Request): void {
  if (SAFE_HTTP_METHODS.has(request.method.toUpperCase())) {
    return;
  }

  const originHeader = request.headers.get("origin");
  const hostHeader = request.headers.get("host")?.toLowerCase();
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  if (!originHeader || !hostHeader) {
    throw new AppError("Missing request origin.", "FORBIDDEN", 403);
  }

  let originHost: string;
  try {
    originHost = new URL(originHeader).host.toLowerCase();
  } catch {
    throw new AppError("Invalid request origin.", "FORBIDDEN", 403);
  }

  const configuredAppHost = getConfiguredAppHost();

  // Reject forged X-Forwarded-Host headers that do not match Host or configured app host
  if (
    forwardedHost &&
    forwardedHost !== hostHeader &&
    forwardedHost !== configuredAppHost
  ) {
    throw new AppError("Untrusted forwarded host.", "FORBIDDEN", 403);
  }

  const expectedHost =
    forwardedHost && forwardedHost === configuredAppHost
      ? configuredAppHost
      : hostHeader;

  if (originHost !== expectedHost) {
    throw new AppError("Cross-origin request rejected.", "FORBIDDEN", 403);
  }
}
