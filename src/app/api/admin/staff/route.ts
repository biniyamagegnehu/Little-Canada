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
  createStaffSchema,
  listStaffQuerySchema,
} from "@/features/staff-management/schemas";
import {
  createAdminStaff,
  listAdminStaff,
} from "@/features/staff-management/service";

export async function GET(request: NextRequest) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.STAFF_MANAGEMENT);
    const searchParams = Object.fromEntries(
      request.nextUrl.searchParams.entries(),
    );
    const query = parseWithSchema(listStaffQuerySchema, searchParams);
    const result = await listAdminStaff(query);
    return jsonSuccess(result, 200);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireRequestRole(
      request,
      ROLE_POLICIES.STAFF_MANAGEMENT,
    );
    const body = await parseJsonBody(request);
    const input = parseWithSchema(createStaffSchema, body);
    const staff = await createAdminStaff(input, actor.id);
    return jsonSuccess({ staff }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
