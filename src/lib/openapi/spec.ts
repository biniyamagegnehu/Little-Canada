import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/constants/app";

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: `${APP_NAME} API`,
    version: "0.1.0",
    description: `${APP_DESCRIPTION}\n\n**Cookie Authentication Note:** Staff authentication uses the \`${SESSION_COOKIE_NAME}\` \`HttpOnly\` cookie. Because it is \`HttpOnly\`, Swagger UI JavaScript cannot read or manually inject the raw token. Execute \`POST /api/auth/login\` directly from Swagger UI on the same origin to establish the browser cookie, then call protected endpoints such as \`GET /api/auth/me\` and \`POST /api/auth/logout\`.`,
  },
  servers: [
    {
      url: "/",
      description: "Current origin (same-origin requests)",
    },
  ],
  tags: [
    {
      name: "Authentication",
      description: "Staff authentication and session management endpoints",
    },
  ],
  components: {
    securitySchemes: {
      staffSessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: SESSION_COOKIE_NAME,
        description:
          "HttpOnly, SameSite=Lax session cookie set by POST /api/auth/login and cleared by POST /api/auth/logout. Managed automatically by the browser.",
      },
    },
    schemas: {
      UserRole: {
        type: "string",
        enum: ["ADMIN", "STAFF", "KITCHEN"],
      },
      SafeStaffUser: {
        type: "object",
        required: ["id", "name", "email", "role"],
        properties: {
          id: { type: "string", example: "cm1abc123def456" },
          name: { type: "string", example: "Cafe Staff" },
          email: {
            type: "string",
            format: "email",
            example: "staff@littlecanada.ca",
          },
          role: { $ref: "#/components/schemas/UserRole" },
        },
      },
      StaffLoginRequest: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: {
            type: "string",
            format: "email",
            example: "staff@littlecanada.ca",
          },
          password: {
            type: "string",
            format: "password",
            minLength: 1,
            maxLength: 128,
            example: "your-password",
          },
        },
      },
      ApiErrorDetail: {
        type: "object",
        required: ["message"],
        properties: {
          field: { type: "string", example: "email" },
          message: {
            type: "string",
            example: "Please enter a valid email address.",
          },
        },
      },
      ApiErrorResponse: {
        type: "object",
        required: ["success", "error"],
        properties: {
          success: { type: "boolean", enum: [false], example: false },
          error: {
            type: "object",
            required: ["code", "message"],
            properties: {
              code: { type: "string", example: "UNAUTHORIZED" },
              message: {
                type: "string",
                example: "Invalid email or password.",
              },
              details: {
                type: "array",
                items: { $ref: "#/components/schemas/ApiErrorDetail" },
              },
            },
          },
        },
      },
    },
  },
  paths: {
    "/api/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Staff login",
        description:
          "Authenticates staff email and password, creates a database-backed session, and sets the HttpOnly `lc_staff_session` cookie. Enforces same-origin CSRF verification.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/StaffLoginRequest" },
            },
          },
        },
        responses: {
          "200": {
            description:
              "Authenticated successfully. Sets `lc_staff_session` HttpOnly cookie.",
            headers: {
              "Set-Cookie": {
                description:
                  "HttpOnly, SameSite=Lax, Path=/ session cookie (`lc_staff_session`).",
                schema: { type: "string" },
              },
            },
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["user"],
                      properties: {
                        user: { $ref: "#/components/schemas/SafeStaffUser" },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": {
            description: "Malformed JSON body or Zod validation failure.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ApiErrorResponse" },
              },
            },
          },
          "401": {
            description:
              "Generic invalid credentials response (wrong password, unknown email, or inactive user).",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ApiErrorResponse" },
              },
            },
          },
          "403": {
            description: "Cross-origin or missing-origin CSRF rejection.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ApiErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Authentication"],
        summary: "Staff logout",
        description:
          "Revokes the current database-backed staff session (if present) and clears the `lc_staff_session` cookie. Safe to call when unauthenticated or when the session is already expired/revoked. Enforces same-origin CSRF verification.",
        security: [{ staffSessionCookie: [] }, {}],
        responses: {
          "200": {
            description:
              "Logged out and session cookie cleared (`Max-Age=0`).",
            headers: {
              "Set-Cookie": {
                description: "Clears `lc_staff_session` cookie.",
                schema: { type: "string" },
              },
            },
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["loggedOut"],
                      properties: {
                        loggedOut: { type: "boolean", example: true },
                      },
                    },
                  },
                },
              },
            },
          },
          "403": {
            description: "Cross-origin or missing-origin CSRF rejection.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ApiErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get current authenticated staff user",
        description:
          "Requires an active authenticated staff session (`ADMIN`, `STAFF`, or `KITCHEN`). Validates the `lc_staff_session` HttpOnly cookie against the database and returns the authenticated staff user. Responses include `Cache-Control: no-store` headers.",
        security: [{ staffSessionCookie: [] }],
        responses: {
          "200": {
            description: "Authenticated staff user.",
            headers: {
              "Cache-Control": {
                description: "no-store, no-cache, must-revalidate, private",
                schema: { type: "string" },
              },
            },
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["user"],
                      properties: {
                        user: { $ref: "#/components/schemas/SafeStaffUser" },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": {
            description:
              "Unauthenticated, expired, revoked, or inactive user session.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ApiErrorResponse" },
              },
            },
          },
          "403": {
            description:
              "Forbidden — returned by role-restricted staff endpoints when the authenticated user lacks a permitted role (`ADMIN`, `STAFF`, or `KITCHEN`).",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ApiErrorResponse" },
              },
            },
          },
        },
      },
    },
  },
} as const;
