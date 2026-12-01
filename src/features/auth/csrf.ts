import "server-only";
import { AppError } from "@/lib/errors/app-error";

const SAFE_HTTP_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Verifies that state-changing cookie-authenticated requests originate from the same host.
 * Complements `SameSite=Lax` cookies as defense-in-depth against CSRF.
 */
export function assertSameOrigin(request: Request): void {
  if (SAFE_HTTP_METHODS.has(request.method.toUpperCase())) {
    return;
  }

  const originHeader = request.headers.get("origin");
  const hostHeader =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  if (!originHeader || !hostHeader) {
    throw new AppError("Missing request origin.", "FORBIDDEN", 403);
  }

  let originHost: string;
  try {
    originHost = new URL(originHeader).host;
  } catch {
    throw new AppError("Invalid request origin.", "FORBIDDEN", 403);
  }

  if (originHost !== hostHeader) {
    throw new AppError("Cross-origin request rejected.", "FORBIDDEN", 403);
  }
}
