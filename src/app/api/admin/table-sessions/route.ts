import type { NextRequest } from "next/server";
import {
  applyNoCacheHeaders,
  handleApiError,
  jsonSuccess,
  parseJsonBody,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { requireRequestRole } from "@/features/auth/auth";
import { assertSameOrigin } from "@/features/auth/csrf";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import {
  listTableSessionsQuerySchema,
  openTableSessionSchema,
} from "@/features/table-sessions/schemas";
import {
  listTableSessions,
  openTableSession,
} from "@/features/table-sessions/service";

export async function GET(request: NextRequest) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.TABLES_AND_SESSIONS);

    const searchParams = Object.fromEntries(
      request.nextUrl.searchParams.entries(),
    );
    const query = parseWithSchema(listTableSessionsQuerySchema, searchParams);
    const result = await listTableSessions(query);

    return applyNoCacheHeaders(jsonSuccess(result, 200));
  } catch (error) {
    return applyNoCacheHeaders(handleApiError(error));
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const staffUser = await requireRequestRole(
      request,
      ROLE_POLICIES.TABLES_AND_SESSIONS,
    );

    const body = await parseJsonBody(request);
    const input = parseWithSchema(openTableSessionSchema, body);
    const session = await openTableSession(input, staffUser.id);

    return applyNoCacheHeaders(jsonSuccess({ session }, 201));
  } catch (error) {
    return applyNoCacheHeaders(handleApiError(error));
  }
}
