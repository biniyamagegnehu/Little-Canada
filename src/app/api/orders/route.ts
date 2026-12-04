import type { NextRequest } from "next/server";
import {
  handleApiError,
  jsonSuccess,
  parseJsonBody,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { assertSameOrigin } from "@/features/auth/csrf";
import {
  createOrderSchema,
  idempotencyKeySchema,
} from "@/features/orders/schemas";
import { submitCustomerOrder } from "@/features/orders/service";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);

    const rawIdempotencyKey = request.headers.get("idempotency-key") ?? "";
    const idempotencyKey = parseWithSchema(
      idempotencyKeySchema,
      rawIdempotencyKey,
    );

    const body = await parseJsonBody(request);
    const input = parseWithSchema(createOrderSchema, body);

    const result = await submitCustomerOrder(input, idempotencyKey);

    return jsonSuccess(
      { order: result.order },
      result.replayed ? 200 : 201,
    );
  } catch (error) {
    return handleApiError(error);
  }
}
