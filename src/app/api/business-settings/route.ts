import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { getPublicBusinessSettings } from "@/features/business-settings/service";

export async function GET() {
  try {
    const settings = await getPublicBusinessSettings();
    const response = jsonSuccess({ settings }, 200);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
