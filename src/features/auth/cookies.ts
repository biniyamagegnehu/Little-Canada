import "server-only";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "lc_staff_session";

/**
 * 12-hour session lifetime: covers a full café shift without requiring
 * mid-service re-authentication while limiting stale session exposure.
 */
export const SESSION_TTL_SECONDS = 60 * 60 * 12;

export interface SessionCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge: number;
  expires?: Date;
}

/**
 * Builds consistent server-side cookie options for staff authentication sessions.
 */
export function getSessionCookieOptions(expiresAt?: Date): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

/**
 * Stores the raw session token in an HttpOnly cookie.
 */
export async function setSessionCookie(
  rawToken: string,
  expiresAt?: Date,
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(
    SESSION_COOKIE_NAME,
    rawToken,
    getSessionCookieOptions(expiresAt),
  );
}

/**
 * Clears the staff session cookie on logout or invalidation.
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    ...getSessionCookieOptions(new Date(0)),
    maxAge: 0,
  });
}

/**
 * Reads the raw session token from incoming request cookies.
 */
export async function getSessionTokenFromCookies(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return token && token.length > 0 ? token : null;
}
