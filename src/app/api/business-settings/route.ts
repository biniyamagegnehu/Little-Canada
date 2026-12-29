import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { getPublicBusinessSettings } from "@/features/business-settings/service";

export async function GET() {
  try {
    const settings = await getPublicBusinessSettings();
    const response = jsonSuccess({ settings }, 200);
    response.headers.set(
      "Cache-Control",
      "public, s-maxage=120, stale-while-revalidate=600",
    );
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
