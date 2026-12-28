import type { NextRequest } from "next/server";
import {
  handleApiError,
  jsonSuccess,
  parseJsonBody,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { requireRequestRole } from "@/features/auth/auth";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/features/auth/cookies";
import { assertSameOrigin } from "@/features/auth/csrf";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { changePasswordSchema } from "@/features/account-settings/schemas";
import { changeAccountPassword } from "@/features/account-settings/service";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireRequestRole(request, ROLE_POLICIES.SYSTEM_ADMIN);
    const body = await parseJsonBody(request);
    const input = parseWithSchema(changePasswordSchema, body);
    const result = await changeAccountPassword(actor.id, input);
    const response = jsonSuccess(result, 200);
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
