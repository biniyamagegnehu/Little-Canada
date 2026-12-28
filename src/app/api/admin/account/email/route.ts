import type { NextRequest } from "next/server";
import {
  handleApiError,
  jsonSuccess,
  parseJsonBody,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { requireRequestRole } from "@/features/auth/auth";
import { assertSameOrigin } from "@/features/auth/csrf";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { changeEmailSchema } from "@/features/account-settings/schemas";
import { changeAccountEmail } from "@/features/account-settings/service";

export async function PATCH(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireRequestRole(request, ROLE_POLICIES.SYSTEM_ADMIN);
    const body = await parseJsonBody(request);
    const input = parseWithSchema(changeEmailSchema, body);
    const account = await changeAccountEmail(actor.id, input);
    return jsonSuccess({ account }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
