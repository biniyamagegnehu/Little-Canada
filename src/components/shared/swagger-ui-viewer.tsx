"use client";

import { useEffect, useRef } from "react";
import "swagger-ui-dist/swagger-ui.css";

export function SwaggerUiViewer() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function mountSwagger() {
      const container = containerRef.current;
      if (!container || !isMounted) return;

      const { default: SwaggerUIBundle } = await import(
        "swagger-ui-dist/swagger-ui-es-bundle.js"
      );

      if (!isMounted || !containerRef.current) return;

      SwaggerUIBundle({
        domNode: containerRef.current,
        url: "/api/openapi.json",
        deepLinking: true,
        withCredentials: true,
        persistAuthorization: false,
        requestInterceptor: (request) => {
          request.credentials = "include";
          return request;
        },
      });
    }

    void mountSwagger();

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <div ref={containerRef} />
    </div>
  );
}
