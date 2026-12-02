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
  createTableSchema,
  listTablesQuerySchema,
} from "@/features/tables/schemas";
import { createTable, listAdminTables } from "@/features/tables/service";

export async function GET(request: NextRequest) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.TABLES_AND_SESSIONS);

    const searchParams = Object.fromEntries(
      request.nextUrl.searchParams.entries(),
    );
    const query = parseWithSchema(listTablesQuerySchema, searchParams);
    const result = await listAdminTables(query);

    return jsonSuccess(result, 200);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireRequestRole(request, ROLE_POLICIES.TABLES_AND_SESSIONS);

    const body = await parseJsonBody(request);
    const input = parseWithSchema(createTableSchema, body);
    const table = await createTable(input);

    return jsonSuccess({ table }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
