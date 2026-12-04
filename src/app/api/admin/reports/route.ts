import type { NextRequest } from "next/server";
import {
  applyNoCacheHeaders,
  handleApiError,
  jsonSuccess,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { requireRequestRole } from "@/features/auth/auth";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { reportQuerySchema } from "@/features/reports/schemas";
import { getAdminReport } from "@/features/reports/service";

export async function GET(request: NextRequest) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.REPORTS_VIEW);

    const searchParams = Object.fromEntries(
      request.nextUrl.searchParams.entries(),
    );
    const query = parseWithSchema(reportQuerySchema, searchParams);
    const report = await getAdminReport(query);

    return applyNoCacheHeaders(jsonSuccess({ report }, 200));
  } catch (error) {
    return applyNoCacheHeaders(handleApiError(error));
  }
}
