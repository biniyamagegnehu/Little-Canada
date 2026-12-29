import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  handleApiError,
  jsonSuccess,
  parseJsonBody,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { assertSameOrigin } from "@/features/auth/csrf";
import { completeAdminPasswordReset } from "@/features/auth/password-reset";
import { staffPasswordSchema } from "@/features/staff-management/schemas";

const resetPasswordBodySchema = z
  .object({
    token: z.string().trim().min(10, "Invalid reset token.").max(300),
    password: staffPasswordSchema,
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await parseJsonBody(request);
    const input = parseWithSchema(resetPasswordBodySchema, body);
    const result = await completeAdminPasswordReset(
      input.token,
      input.password,
    );
    return jsonSuccess(result, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
