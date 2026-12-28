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
import {
  resetStaffPasswordSchema,
  staffIdParamSchema,
} from "@/features/staff-management/schemas";
import { resetAdminStaffPassword } from "@/features/staff-management/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const actor = await requireRequestRole(
      request,
      ROLE_POLICIES.STAFF_MANAGEMENT,
    );
    const { id: rawId } = await context.params;
    const id = parseWithSchema(staffIdParamSchema, rawId);
    const body = await parseJsonBody(request);
    const input = parseWithSchema(resetStaffPasswordSchema, body);
    const result = await resetAdminStaffPassword(id, input.password, actor.id);
    return jsonSuccess(result, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
