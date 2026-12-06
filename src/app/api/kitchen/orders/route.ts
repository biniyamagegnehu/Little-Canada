import type { NextRequest } from "next/server";
import {
  applyNoCacheHeaders,
  handleApiError,
  jsonSuccess,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { requireRequestRole } from "@/features/auth/auth";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { listKitchenOrdersQuerySchema } from "@/features/orders/schemas";
import { listKitchenOrders } from "@/features/orders/kitchen-service";

export async function GET(request: NextRequest) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.ORDERS_VIEW);

    const searchParams = Object.fromEntries(
      request.nextUrl.searchParams.entries(),
    );
    const query = parseWithSchema(listKitchenOrdersQuerySchema, searchParams);
    const result = await listKitchenOrders(query);

    return applyNoCacheHeaders(jsonSuccess(result, 200));
  } catch (error) {
    return applyNoCacheHeaders(handleApiError(error));
  }
}
