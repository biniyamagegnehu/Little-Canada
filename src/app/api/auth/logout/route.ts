import type { NextRequest } from "next/server";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/features/auth/cookies";
import { assertSameOrigin } from "@/features/auth/csrf";
import { revokeStaffSessionByToken } from "@/features/auth/session";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);

    const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (rawToken) {
      await revokeStaffSessionByToken(rawToken);
    }

    const response = jsonSuccess({ loggedOut: true }, 200);
    response.headers.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private",
    );
    response.cookies.set(SESSION_COOKIE_NAME, "", {
      ...getSessionCookieOptions(new Date(0)),
      maxAge: 0,
    });
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
