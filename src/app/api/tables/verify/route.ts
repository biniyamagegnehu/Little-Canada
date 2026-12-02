import type { NextRequest } from "next/server";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { parseWithSchema } from "@/lib/validations/common";
import { verifyTableQuerySchema } from "@/features/tables/schemas";
import { verifyPublicTable } from "@/features/tables/service";

export async function GET(request: NextRequest) {
  try {
    const qrToken =
      request.nextUrl.searchParams.get("qrToken") ??
      request.nextUrl.searchParams.get("qr") ??
      "";
    const query = parseWithSchema(verifyTableQuerySchema, { qrToken });
    const verification = await verifyPublicTable(query.qrToken);

    return jsonSuccess(verification, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
