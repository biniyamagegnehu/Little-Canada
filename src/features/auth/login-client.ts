import { staffLoginSchema, type StaffLoginInput } from "@/features/auth/schemas";
import type { SafeStaffUser } from "@/features/auth/types";

export interface LoginFieldErrors {
  email?: string;
  password?: string;
}

export type LoginValidationResult =
  | { valid: true; data: StaffLoginInput }
  | { valid: false; fieldErrors: LoginFieldErrors };

export type LoginFlowResult =
  | { ok: true; user: SafeStaffUser }
  | { ok: false; message: string };

interface ApiErrorPayload {
  success?: false;
  error?: {
    message?: string;
  };
}

interface ApiUserPayload {
  success?: true;
  data?: {
    user?: SafeStaffUser;
  };
}

/**
 * Validates login form inputs using the shared Zod schema before network submission.
 */
export function validateLoginFields(
  email: string,
  password: string,
): LoginValidationResult {
  const result = staffLoginSchema.safeParse({ email, password });
  if (result.success) {
    return { valid: true, data: result.data };
  }

  const fieldErrors: LoginFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (field === "email" && !fieldErrors.email) {
      fieldErrors.email = issue.message;
    } else if (field === "password" && !fieldErrors.password) {
      fieldErrors.password = issue.message;
    }
  }

  return { valid: false, fieldErrors };
}

/**
 * Authenticates via `POST /api/auth/login` (letting the backend set the HttpOnly cookie)
 * and verifies the active session via `GET /api/auth/me`.
 */
export async function loginAndVerifyStaff(
  credentials: StaffLoginInput,
  fetchFn: typeof fetch = fetch,
): Promise<LoginFlowResult> {
  try {
    const loginRes = await fetchFn("/api/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(credentials),
    });

    const loginJson = (await loginRes.json().catch(() => null)) as
      | ApiErrorPayload
      | ApiUserPayload
      | null;

    if (!loginRes.ok) {
      const errorMessage =
        loginJson && "error" in loginJson && loginJson.error?.message
          ? loginJson.error.message
          : "Unable to sign in. Please try again.";
      return { ok: false, message: errorMessage };
    }

    const meRes = await fetchFn("/api/auth/me", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });

    const meJson = (await meRes.json().catch(() => null)) as
      | ApiErrorPayload
      | ApiUserPayload
      | null;

    if (!meRes.ok || !meJson || !("data" in meJson) || !meJson.data?.user) {
      return {
        ok: false,
        message: "Session verification failed. Please try signing in again.",
      };
    }

    return { ok: true, user: meJson.data.user };
  } catch {
    return {
      ok: false,
      message: "Network error. Please check your connection and try again.",
    };
  }
}

/**
 * Signs out the current staff session via `POST /api/auth/logout`.
 */
export async function logoutStaff(
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const res = await fetchFn("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
    return res.ok;
  } catch {
    return false;
  }
}
