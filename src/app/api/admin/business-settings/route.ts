import type { NextRequest } from "next/server";
import { invalidatePublicBusinessSettingsCache } from "@/lib/cache/public-cache";
import {
  handleApiError,
  jsonSuccess,
  parseJsonBody,
} from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { requireRequestRole } from "@/features/auth/auth";
import { assertSameOrigin } from "@/features/auth/csrf";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { updateBusinessSettingsSchema } from "@/features/business-settings/schemas";
import {
  getOrSeedBusinessSettings,
  updateBusinessSettings,
} from "@/features/business-settings/service";

export async function GET(request: NextRequest) {
  try {
    await requireRequestRole(request, ROLE_POLICIES.SYSTEM_ADMIN);
    const settings = await getOrSeedBusinessSettings();
    return jsonSuccess({ settings }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireRequestRole(
      request,
      ROLE_POLICIES.SYSTEM_ADMIN,
    );
    const body = await parseJsonBody(request);
    const input = parseWithSchema(updateBusinessSettingsSchema, body);
    const settings = await updateBusinessSettings(input, actor.id);

    invalidatePublicBusinessSettingsCache();

    return jsonSuccess({ settings }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
