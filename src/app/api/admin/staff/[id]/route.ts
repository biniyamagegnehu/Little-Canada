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
  staffIdParamSchema,
  updateStaffSchema,
} from "@/features/staff-management/schemas";
import {
  getAdminStaffById,
  updateAdminStaff,
} from "@/features/staff-management/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.STAFF_MANAGEMENT);
    const { id: rawId } = await context.params;
    const id = parseWithSchema(staffIdParamSchema, rawId);
    const staff = await getAdminStaffById(id);
    return jsonSuccess({ staff }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const actor = await requireRequestRole(
      request,
      ROLE_POLICIES.STAFF_MANAGEMENT,
    );
    const { id: rawId } = await context.params;
    const id = parseWithSchema(staffIdParamSchema, rawId);
    const body = await parseJsonBody(request);
    const input = parseWithSchema(updateStaffSchema, body);
    const staff = await updateAdminStaff(id, input, actor.id);
    return jsonSuccess({ staff }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
