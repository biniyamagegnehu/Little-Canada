import type { NextRequest } from "next/server";
import { AppError } from "@/lib/errors/app-error";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { authenticateStaffCredentials } from "@/features/auth/auth";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/features/auth/cookies";
import { assertSameOrigin } from "@/features/auth/csrf";
import { staffLoginSchema } from "@/features/auth/schemas";
import { createStaffSession } from "@/features/auth/session";
import { toSafeStaffUser } from "@/features/auth/types";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new AppError("Invalid JSON request body.", "BAD_REQUEST", 400);
    }

    const credentials = parseWithSchema(staffLoginSchema, body);
    const user = await authenticateStaffCredentials(
      credentials.email,
      credentials.password,
    );
    const session = await createStaffSession(user.id);

    const response = jsonSuccess({ user: toSafeStaffUser(user) }, 200);
    response.headers.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private",
    );
    response.cookies.set(
      SESSION_COOKIE_NAME,
      session.rawToken,
      getSessionCookieOptions(session.expiresAt),
    );
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
