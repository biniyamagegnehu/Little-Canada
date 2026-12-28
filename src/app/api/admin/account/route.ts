import type { NextRequest } from "next/server";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { requireRequestRole } from "@/features/auth/auth";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { getAccountProfile } from "@/features/account-settings/service";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireRequestRole(request, ROLE_POLICIES.SYSTEM_ADMIN);
    const account = await getAccountProfile(actor.id);
    return jsonSuccess({ account }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
