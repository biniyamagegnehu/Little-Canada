import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { getPublicMenu } from "@/features/menu/service";

export async function GET() {
  try {
    const menu = await getPublicMenu();
    const response = jsonSuccess(menu, 200);
    response.headers.set(
      "Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
