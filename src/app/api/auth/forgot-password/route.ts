import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  handleApiError,
  jsonSuccess,
  parseJsonBody,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { assertSameOrigin } from "@/features/auth/csrf";
import { requestAdminPasswordReset } from "@/features/auth/password-reset";
import { emailSchema } from "@/features/auth/schemas";

const forgotPasswordBodySchema = z.object({
  email: emailSchema,
});

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await parseJsonBody(request);
    const input = parseWithSchema(forgotPasswordBodySchema, body);
    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "local";

    const result = await requestAdminPasswordReset(input.email, clientIp);

    // Return honest status when email provider is not configured, without leaking account existence
    return jsonSuccess(
      {
        message: result.message,
        emailConfigured: result.emailConfigured,
        emailSent: result.emailSent,
      },
      200,
    );
  } catch (error) {
    return handleApiError(error);
  }
}
