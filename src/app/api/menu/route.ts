import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { getPublicMenu } from "@/features/menu/service";

export async function GET() {
  try {
    const menu = await getPublicMenu();
    return jsonSuccess(menu, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
