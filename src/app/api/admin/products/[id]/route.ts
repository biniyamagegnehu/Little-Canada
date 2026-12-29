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
import { idParamSchema, updateProductSchema } from "@/features/menu/schemas";
import {
  deleteProduct,
  getAdminProductById,
  updateProduct,
} from "@/features/menu/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.MENU_MANAGEMENT);
    const { id: rawId } = await context.params;
    const id = parseWithSchema(idParamSchema, rawId);
    const product = await getAdminProductById(id);

    return jsonSuccess({ product }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    await requireRequestRole(request, ROLE_POLICIES.MENU_MANAGEMENT);

    const { id: rawId } = await context.params;
    const id = parseWithSchema(idParamSchema, rawId);
    const body = await parseJsonBody(request);
    const input = parseWithSchema(updateProductSchema, body);
    const product = await updateProduct(id, input);
    invalidatePublicMenuCache();

    return jsonSuccess({ product }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    await requireRequestRole(request, ROLE_POLICIES.MENU_MANAGEMENT);

    const { id: rawId } = await context.params;
    const id = parseWithSchema(idParamSchema, rawId);
    const result = await deleteProduct(id);
    invalidatePublicMenuCache();

    return jsonSuccess(result, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
