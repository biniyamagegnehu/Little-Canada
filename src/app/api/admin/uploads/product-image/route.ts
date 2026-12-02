import type { NextRequest } from "next/server";
import { AppError } from "@/lib/errors/app-error";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { requireRequestRole } from "@/features/auth/auth";
import { assertSameOrigin } from "@/features/auth/csrf";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { saveProductImageFile } from "@/features/menu/upload";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireRequestRole(request, ROLE_POLICIES.MENU_MANAGEMENT);

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new AppError("Invalid multipart form data.", "BAD_REQUEST", 400);
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError("An image file is required.", "BAD_REQUEST", 400);
    }

    const result = await saveProductImageFile(file);
    return jsonSuccess(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
