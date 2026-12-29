import type { NextRequest } from "next/server";
import { invalidatePublicMenuCache } from "@/lib/cache/public-cache";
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
  createCategorySchema,
  listCategoriesQuerySchema,
} from "@/features/menu/schemas";
import {
  createCategory,
  listAdminCategories,
} from "@/features/menu/service";

export async function GET(request: NextRequest) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.MENU_MANAGEMENT);

    const searchParams = Object.fromEntries(
      request.nextUrl.searchParams.entries(),
    );
    const query = parseWithSchema(listCategoriesQuerySchema, searchParams);
    const result = await listAdminCategories(query);

    return jsonSuccess(result, 200);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireRequestRole(request, ROLE_POLICIES.MENU_MANAGEMENT);

    const body = await parseJsonBody(request);
    const input = parseWithSchema(createCategorySchema, body);
    const category = await createCategory(input);
    invalidatePublicMenuCache();

    return jsonSuccess({ category }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
