import type { NextRequest } from "next/server";
import {
  applyNoCacheHeaders,
  handleApiError,
  jsonSuccess,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { requireRequestRole } from "@/features/auth/auth";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { sessionIdParamSchema } from "@/features/table-sessions/schemas";
import { getTableSessionById } from "@/features/table-sessions/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.TABLES_AND_SESSIONS);

    const { id: rawId } = await context.params;
    const id = parseWithSchema(sessionIdParamSchema, rawId);
    const session = await getTableSessionById(id);

    return applyNoCacheHeaders(jsonSuccess({ session }, 200));
  } catch (error) {
    return applyNoCacheHeaders(handleApiError(error));
  }
}
