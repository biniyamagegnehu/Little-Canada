import type { NextRequest } from "next/server";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { requireRequestRole } from "@/features/auth/auth";
import { assertSameOrigin } from "@/features/auth/csrf";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { sessionIdParamSchema } from "@/features/table-sessions/schemas";
import { closeTableSession } from "@/features/table-sessions/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const staffUser = await requireRequestRole(
      request,
      ROLE_POLICIES.TABLES_AND_SESSIONS,
    );

    const { id: rawId } = await context.params;
    const id = parseWithSchema(sessionIdParamSchema, rawId);
    const session = await closeTableSession(id, staffUser.id);

    return jsonSuccess({ session }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
