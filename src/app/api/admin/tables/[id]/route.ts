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
  tableIdParamSchema,
  updateTableSchema,
} from "@/features/tables/schemas";
import {
  deleteTable,
  getAdminTableById,
  updateTable,
} from "@/features/tables/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.TABLES_AND_SESSIONS);
    const { id: rawId } = await context.params;
    const id = parseWithSchema(tableIdParamSchema, rawId);
    const table = await getAdminTableById(id);

    return jsonSuccess({ table }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    await requireRequestRole(request, ROLE_POLICIES.TABLES_AND_SESSIONS);

    const { id: rawId } = await context.params;
    const id = parseWithSchema(tableIdParamSchema, rawId);
    const body = await parseJsonBody(request);
    const input = parseWithSchema(updateTableSchema, body);
    const table = await updateTable(id, input);

    return jsonSuccess({ table }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    await requireRequestRole(request, ROLE_POLICIES.TABLES_AND_SESSIONS);

    const { id: rawId } = await context.params;
    const id = parseWithSchema(tableIdParamSchema, rawId);
    const result = await deleteTable(id);

    return jsonSuccess(result, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
