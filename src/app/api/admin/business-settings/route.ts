import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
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

const PUBLIC_PATHS_TO_REVALIDATE = [
  "/",
  "/menu",
  "/about",
  "/gallery",
  "/contact",
] as const;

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

    try {
      for (const path of PUBLIC_PATHS_TO_REVALIDATE) {
        revalidatePath(path);
      }
    } catch {
      // No Next.js static generation store when invoked outside Next runtime (e.g. node:test)
    }

    return jsonSuccess({ settings }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
