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
import { idempotencyKeySchema } from "@/features/orders/schemas";
import { recordPaymentSchema } from "@/features/payments/schemas";
import {
  getSessionPaymentAndBill,
  recordSessionPayment,
} from "@/features/payments/service";
import { sessionIdParamSchema } from "@/features/table-sessions/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.PAYMENTS_AND_CLOSING);

    const { id: rawId } = await context.params;
    const sessionId = parseWithSchema(sessionIdParamSchema, rawId);
    const bill = await getSessionPaymentAndBill(sessionId);

    return applyNoCacheHeaders(jsonSuccess({ bill }, 200));
  } catch (error) {
    return applyNoCacheHeaders(handleApiError(error));
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const staffUser = await requireRequestRole(
      request,
      ROLE_POLICIES.PAYMENTS_AND_CLOSING,
    );

    const { id: rawId } = await context.params;
    const sessionId = parseWithSchema(sessionIdParamSchema, rawId);

    const rawIdempotencyKey = request.headers.get("idempotency-key");
    const idempotencyKey =
      rawIdempotencyKey !== null
        ? parseWithSchema(idempotencyKeySchema, rawIdempotencyKey)
        : undefined;

    const body = await parseJsonBody(request);
    const input = parseWithSchema(recordPaymentSchema, body);

    const result = await recordSessionPayment(
      sessionId,
      input,
      staffUser.id,
      idempotencyKey,
    );

    return applyNoCacheHeaders(
      jsonSuccess(
        {
          payment: result.payment,
          bill: result.bill,
        },
        result.replayed ? 200 : 201,
      ),
    );
  } catch (error) {
    return applyNoCacheHeaders(handleApiError(error));
  }
}
