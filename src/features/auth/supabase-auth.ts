import "server-only";
import { getServerEnv } from "@/lib/config/env";
import { AppError } from "@/lib/errors/app-error";

const DEFAULT_TIMEOUT_MS = 10_000;
const BAN_DURATION_INDEFINITE = "876000h"; // ~100 years
const BAN_DURATION_NONE = "none";

export interface SupabaseAuthConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export interface SupabaseAuthRequestOptions {
  config?: SupabaseAuthConfig;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  logWarning?: (message: string) => void;
}

export interface SupabaseVerifiedIdentity {
  supabaseAuthUserId: string;
  email: string;
}

export type CreateSupabaseAuthUserInput =
  | {
      email: string;
      passwordHash: string;
      emailConfirm?: boolean;
      banned?: boolean;
    }
  | {
      email: string;
      password: string;
      emailConfirm?: boolean;
      banned?: boolean;
    };

export interface UpdateSupabaseAuthUserInput {
  email?: string;
  emailConfirm?: boolean;
  password?: string;
  banned?: boolean;
}

export interface SupabaseAuthUserSummary {
  supabaseAuthUserId: string;
  email: string;
}

export type DeleteSupabaseAuthUserResult = "deleted" | "missing";

/**
 * Reads server-only Supabase Auth configuration from validated env vars.
 * Throws a safe `AppError` if any required variable is missing.
 */
export function getRequiredSupabaseAuthConfig(
  override?: SupabaseAuthConfig,
): SupabaseAuthConfig {
  if (override) {
    const url = override.url.trim().replace(/\/+$/, "");
    if (!url || !override.anonKey.trim() || !override.serviceRoleKey.trim()) {
      throw new AppError(
        "Supabase Auth is not properly configured.",
        "INTERNAL_ERROR",
        500,
      );
    }
    return {
      url,
      anonKey: override.anonKey.trim(),
      serviceRoleKey: override.serviceRoleKey.trim(),
    };
  }

  const env = getServerEnv();
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new AppError(
      "Supabase Auth is not configured on this server.",
      "INTERNAL_ERROR",
      500,
    );
  }

  return {
    url: env.SUPABASE_URL.replace(/\/+$/, ""),
    anonKey: env.SUPABASE_ANON_KEY,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

function buildAuthUrl(baseUrl: string, path: string): string {
  return `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      // Important: on timeout, the remote server may have already processed the request.
      throw new AppError(
        "Authentication service request timed out. Operation status is unknown.",
        "INTERNAL_ERROR",
        504,
      );
    }
    throw new AppError(
      "Authentication service is temporarily unavailable.",
      "INTERNAL_ERROR",
      503,
    );
  } finally {
    clearTimeout(timer);
  }
}

async function parseJsonObject(
  response: Response,
): Promise<Record<string, unknown>> {
  let raw: unknown;
  try {
    raw = await response.json();
  } catch {
    throw new AppError(
      "Received malformed response from authentication service.",
      "INTERNAL_ERROR",
      502,
    );
  }

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new AppError(
      "Received unexpected response format from authentication service.",
      "INTERNAL_ERROR",
      502,
    );
  }

  return raw as Record<string, unknown>;
}

function extractSafeUserSummary(
  payload: Record<string, unknown>,
): SupabaseAuthUserSummary {
  const id = payload.id;
  const email = payload.email;
  if (typeof id !== "string" || id.length === 0 || typeof email !== "string") {
    throw new AppError(
      "Authentication service response is missing required user fields.",
      "INTERNAL_ERROR",
      502,
    );
  }
  return { supabaseAuthUserId: id, email };
}

function translateHttpError(status: number, context: string): AppError {
  if (status === 400 || status === 401 || status === 403) {
    return new AppError(
      `Authentication request rejected (${context}).`,
      status === 401 ? "UNAUTHORIZED" : "BAD_REQUEST",
      status,
    );
  }
  if (status === 404) {
    return new AppError("Authentication user not found.", "NOT_FOUND", 404);
  }
  if (status === 409 || status === 422) {
    return new AppError(
      `Authentication account conflict or validation error (${context}).`,
      "CONFLICT",
      status === 422 ? 409 : status,
    );
  }
  if (status === 429) {
    return new AppError(
      "Too many authentication requests. Please try again later.",
      "BAD_REQUEST",
      429,
    );
  }
  return new AppError(
    `Authentication service failed (${context}).`,
    "INTERNAL_ERROR",
    status >= 500 ? 502 : status,
  );
}

/**
 * Best-effort local logout of the temporary Supabase GoTrue session created
 * during server-side password verification.
 * Never throws, never persists tokens, and never prints sensitive values.
 */
async function revokeTemporarySupabaseSession(
  config: SupabaseAuthConfig,
  accessToken: string,
  fetchFn: typeof fetch,
  timeoutMs: number,
  logWarning: (msg: string) => void,
): Promise<void> {
  try {
    const response = await fetchWithTimeout(
      fetchFn,
      buildAuthUrl(config.url, "/auth/v1/logout?scope=local"),
      {
        method: "POST",
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${accessToken}`,
        },
      },
      timeoutMs,
    );
    if (!response.ok) {
      logWarning(`Temporary Supabase session logout returned HTTP ${response.status}.`);
    }
  } catch {
    logWarning("Temporary Supabase session logout failed (cleanup only).");
  }
}

/**
 * Verifies email + password against Supabase Auth (`POST /auth/v1/token?grant_type=password`).
 * - Returns ONLY `{ supabaseAuthUserId, email }` (never exposes provider tokens).
 * - Immediately attempts best-effort local logout of the temporary Supabase session.
 * - Returns `null` for invalid credentials (HTTP 400/401) to prevent leaking details.
 */
export async function verifyPasswordWithSupabase(
  email: string,
  password: string,
  options: SupabaseAuthRequestOptions = {},
): Promise<SupabaseVerifiedIdentity | null> {
  const config = getRequiredSupabaseAuthConfig(options.config);
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const logWarning =
    options.logWarning ?? ((msg: string) => console.warn(`[supabase-auth] ${msg}`));

  const response = await fetchWithTimeout(
    fetchFn,
    buildAuthUrl(config.url, "/auth/v1/token?grant_type=password"),
    {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    },
    timeoutMs,
  );

  if (response.status === 400 || response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw translateHttpError(response.status, "verifyPassword");
  }

  const json = await parseJsonObject(response);
  const rawUser = json.user;
  if (typeof rawUser !== "object" || rawUser === null || Array.isArray(rawUser)) {
    throw new AppError(
      "Authentication service response is missing user object.",
      "INTERNAL_ERROR",
      502,
    );
  }

  const identity = extractSafeUserSummary(rawUser as Record<string, unknown>);
  const accessToken =
    typeof json.access_token === "string" ? json.access_token : null;

  if (accessToken) {
    await revokeTemporarySupabaseSession(
      config,
      accessToken,
      fetchFn,
      timeoutMs,
      logWarning,
    );
  }

  return identity;
}

/**
 * Creates a staff user in Supabase Auth via Admin API (`POST /auth/v1/admin/users`).
 * Supports either direct Argon2id `passwordHash` import OR plaintext `password`.
 */
export async function createSupabaseAuthUser(
  input: CreateSupabaseAuthUserInput,
  options: SupabaseAuthRequestOptions = {},
): Promise<SupabaseAuthUserSummary> {
  const config = getRequiredSupabaseAuthConfig(options.config);
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const body: Record<string, unknown> = {
    email: input.email,
    email_confirm: input.emailConfirm ?? true,
    ...(input.banned ? { ban_duration: BAN_DURATION_INDEFINITE } : {}),
  };

  if ("passwordHash" in input) {
    body.password_hash = input.passwordHash;
  } else {
    body.password = input.password;
  }

  const response = await fetchWithTimeout(
    fetchFn,
    buildAuthUrl(config.url, "/auth/v1/admin/users"),
    {
      method: "POST",
      headers: {
        apikey: config.serviceRoleKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
    timeoutMs,
  );

  if (!response.ok) {
    throw translateHttpError(response.status, "createUser");
  }

  const json = await parseJsonObject(response);
  return extractSafeUserSummary(json);
}

/**
 * Updates explicitly supported attributes on a Supabase Auth user via Admin API
 * (`PUT /auth/v1/admin/users/:id`).
 */
export async function updateSupabaseAuthUser(
  supabaseAuthUserId: string,
  input: UpdateSupabaseAuthUserInput,
  options: SupabaseAuthRequestOptions = {},
): Promise<SupabaseAuthUserSummary> {
  if (!supabaseAuthUserId.trim()) {
    throw new AppError("Supabase Auth user ID is required.", "BAD_REQUEST", 400);
  }

  const body: Record<string, unknown> = {};
  if (input.email !== undefined) body.email = input.email;
  if (input.emailConfirm !== undefined) body.email_confirm = input.emailConfirm;
  if (input.password !== undefined) body.password = input.password;
  if (input.banned !== undefined) {
    body.ban_duration = input.banned
      ? BAN_DURATION_INDEFINITE
      : BAN_DURATION_NONE;
  }

  if (Object.keys(body).length === 0) {
    throw new AppError(
      "At least one supported update field is required.",
      "BAD_REQUEST",
      400,
    );
  }

  const config = getRequiredSupabaseAuthConfig(options.config);
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const response = await fetchWithTimeout(
    fetchFn,
    buildAuthUrl(
      config.url,
      `/auth/v1/admin/users/${encodeURIComponent(supabaseAuthUserId)}`,
    ),
    {
      method: "PUT",
      headers: {
        apikey: config.serviceRoleKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
    timeoutMs,
  );

  if (!response.ok) {
    throw translateHttpError(response.status, "updateUser");
  }

  const json = await parseJsonObject(response);
  return extractSafeUserSummary(json);
}

/**
 * Deletes a Supabase Auth user via Admin API (`DELETE /auth/v1/admin/users/:id`).
 * Treats HTTP 404 as harmless (`"missing"`).
 */
export async function deleteSupabaseAuthUser(
  supabaseAuthUserId: string,
  options: SupabaseAuthRequestOptions = {},
): Promise<DeleteSupabaseAuthUserResult> {
  if (!supabaseAuthUserId.trim()) {
    throw new AppError("Supabase Auth user ID is required.", "BAD_REQUEST", 400);
  }

  const config = getRequiredSupabaseAuthConfig(options.config);
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const response = await fetchWithTimeout(
    fetchFn,
    buildAuthUrl(
      config.url,
      `/auth/v1/admin/users/${encodeURIComponent(supabaseAuthUserId)}`,
    ),
    {
      method: "DELETE",
      headers: {
        apikey: config.serviceRoleKey,
      },
    },
    timeoutMs,
  );

  if (response.status === 404) {
    return "missing";
  }

  if (!response.ok) {
    throw translateHttpError(response.status, "deleteUser");
  }

  return "deleted";
}

/**
 * Bans or unbans a Supabase Auth user using centralized `ban_duration` values.
 * - `banned = true`: `"876000h"` (~100 years)
 * - `banned = false`: `"none"`
 */
export async function setSupabaseAuthBanStatus(
  supabaseAuthUserId: string,
  banned: boolean,
  options: SupabaseAuthRequestOptions = {},
): Promise<SupabaseAuthUserSummary> {
  return updateSupabaseAuthUser(supabaseAuthUserId, { banned }, options);
}
