import type { NextRequest } from "next/server";
import { AppError } from "@/lib/errors/app-error";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { getCurrentUser } from "@/features/auth/auth";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import { toSafeStaffUser } from "@/features/auth/types";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

export async function GET(request: NextRequest) {
  try {
    const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
    const user = await getCurrentUser(undefined, rawToken);

    if (!user) {
      const errorResponse = handleApiError(
        new AppError("Authentication required.", "UNAUTHORIZED", 401),
      );
      Object.entries(NO_CACHE_HEADERS).forEach(([key, value]) => {
        errorResponse.headers.set(key, value);
      });
      return errorResponse;
    }

    const response = jsonSuccess({ user: toSafeStaffUser(user) }, 200);
    Object.entries(NO_CACHE_HEADERS).forEach(([key, value]) => {
      response.headers.set(key, value);
    });
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
