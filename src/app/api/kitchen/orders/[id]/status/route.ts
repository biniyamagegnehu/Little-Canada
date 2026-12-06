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
  orderIdParamSchema,
  updateOrderStatusSchema,
} from "@/features/orders/schemas";
import { updateKitchenOrderStatus } from "@/features/orders/kitchen-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const staffUser = await requireRequestRole(
      request,
      ROLE_POLICIES.KITCHEN_OPERATIONS,
    );

    const { id: rawId } = await context.params;
    const orderId = parseWithSchema(orderIdParamSchema, rawId);
    const body = await parseJsonBody(request);
    const input = parseWithSchema(updateOrderStatusSchema, body);

    const order = await updateKitchenOrderStatus(orderId, input, staffUser.id);

    return applyNoCacheHeaders(jsonSuccess({ order }, 200));
  } catch (error) {
    return applyNoCacheHeaders(handleApiError(error));
  }
}
