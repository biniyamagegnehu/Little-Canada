import type { NextRequest } from "next/server";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { requireRequestAuth } from "@/features/auth/auth";
import { toSafeStaffUser } from "@/features/auth/types";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

function applyNoCacheHeaders<T extends Response>(response: T): T {
  Object.entries(NO_CACHE_HEADERS).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireRequestAuth(request);
    return applyNoCacheHeaders(
      jsonSuccess({ user: toSafeStaffUser(user) }, 200),
    );
  } catch (error) {
    return applyNoCacheHeaders(handleApiError(error));
  }
}
