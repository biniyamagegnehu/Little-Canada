import type { UserRole } from "@/generated/prisma/enums";

/**
 * Safe representation of an authenticated staff user.
 * Never includes sensitive fields such as `passwordHash`.
 */
export interface AuthenticatedStaffUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

/**
 * Returned only when creating a new session so the caller can set the HttpOnly cookie.
 * `rawToken` must never be returned in JSON API responses or logged.
 */
export interface CreatedStaffSession {
  sessionId: string;
  rawToken: string;
  expiresAt: Date;
}

/**
 * Result of validating a session token against the database.
 */
export interface ValidatedStaffSession {
  sessionId: string;
  expiresAt: Date;
  user: AuthenticatedStaffUser;
}
