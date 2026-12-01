declare module "swagger-ui-dist/swagger-ui-es-bundle.js" {
  interface SwaggerUIBundleOptions {
    domNode: HTMLElement;
    url: string;
    deepLinking?: boolean;
    withCredentials?: boolean;
    persistAuthorization?: boolean;
    requestInterceptor?: (request: {
      credentials?: RequestCredentials;
      [key: string]: unknown;
    }) => {
      credentials?: RequestCredentials;
      [key: string]: unknown;
    };
  }

  const SwaggerUIBundle: (options: SwaggerUIBundleOptions) => unknown;
  export default SwaggerUIBundle;
}
