import type { NextRequest } from "next/server";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { trackingTokenParamSchema } from "@/features/orders/schemas";
import { trackCustomerOrderByToken } from "@/features/orders/kitchen-service";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { token: rawToken } = await context.params;
    const token = parseWithSchema(trackingTokenParamSchema, rawToken);
    const order = await trackCustomerOrderByToken(token);

    return jsonSuccess({ order }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
