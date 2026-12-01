import { NextResponse } from "next/server";
import { openApiSpec } from "@/lib/openapi/spec";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "API documentation is disabled in production.",
        },
      },
      { status: 404 },
    );
  }

  return NextResponse.json(openApiSpec, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
