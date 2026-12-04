import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError } from "@/lib/errors/app-error";
import { formatZodIssues } from "@/lib/validations/common";
import type { ApiErrorResponse, ApiSuccessResponse } from "@/types/api";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

/**
 * Applies `no-store` cache-control headers to sensitive staff/session responses.
 */
export function applyNoCacheHeaders<T extends Response>(response: T): T {
  Object.entries(NO_CACHE_HEADERS).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

/**
 * Safely parses a JSON request body, throwing `BAD_REQUEST` (400) on malformed JSON.
 */
export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("Invalid JSON request body.", "BAD_REQUEST", 400);
  }
}

/**
 * Returns a consistent JSON success response from an API Route Handler.
 */
export function jsonSuccess<T>(
  data: T,
  status = 200,
): NextResponse<ApiSuccessResponse<T>> {
  return NextResponse.json({ success: true, data }, { status });
}

/**
 * Returns a consistent JSON error response from an API Route Handler.
 */
export function jsonError(
  error: AppError,
): NextResponse<ApiErrorResponse> {
  return NextResponse.json(
    {
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    },
    { status: error.statusCode },
  );
}

/**
 * Converts any thrown error inside a Route Handler into a structured JSON error response.
 */
export function handleApiError(error: unknown): NextResponse<ApiErrorResponse> {
  if (error instanceof AppError) {
    return jsonError(error);
  }

  if (error instanceof z.ZodError) {
    return jsonError(
      new AppError(
        "Request validation failed.",
        "VALIDATION_ERROR",
        400,
        formatZodIssues(error),
      ),
    );
  }

  console.error("[API Error]", error);
  return jsonError(
    new AppError("Internal server error.", "INTERNAL_ERROR", 500),
  );
}
