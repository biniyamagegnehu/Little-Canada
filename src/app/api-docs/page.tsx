import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SwaggerUiViewer } from "@/components/shared/swagger-ui-viewer";

export const metadata: Metadata = {
  title: "API Documentation",
  description: "Interactive OpenAPI / Swagger UI for Little Canada",
};

export default function ApiDocsPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <SwaggerUiViewer />;
}
