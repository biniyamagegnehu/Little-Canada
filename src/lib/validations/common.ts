import type { z } from "zod";
import { AppError } from "@/lib/errors/app-error";
import type { ApiErrorDetail } from "@/types/api";

/**
 * Maps a ZodError into a consistent list of field-level error details.
 */
export function formatZodIssues(error: z.ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join(".") : undefined,
    message: issue.message,
  }));
}

/**
 * Validates unknown input against a Zod schema and throws a structured
 * `AppError` (`VALIDATION_ERROR`) if validation fails.
 */
export function parseWithSchema<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  input: unknown,
): z.infer<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AppError(
      "Request validation failed.",
      "VALIDATION_ERROR",
      400,
      formatZodIssues(result.error),
    );
  }
  return result.data;
}
