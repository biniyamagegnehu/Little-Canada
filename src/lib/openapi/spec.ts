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
    {
      name: "Public Menu",
      description: "Customer-facing published menu endpoint (no authentication required)",
    },
    {
      name: "Admin Categories",
      description: "Menu category management (ADMIN role required)",
    },
    {
      name: "Admin Products",
      description: "Menu product management (ADMIN role required)",
    },
    {
      name: "Admin Tables",
      description:
        "Café table and permanent QR identity management (ADMIN or STAFF role required)",
    },
    {
      name: "Public Tables",
      description:
        "Public QR table verification endpoint (no authentication required)",
    },
    {
      name: "Public Orders",
      description:
        "Public customer order submission endpoint (no staff authentication required)",
    },
    {
      name: "Kitchen",
      description:
        "Kitchen order retrieval (ORDERS_VIEW) and status updates (KITCHEN_OPERATIONS)",
    },
    {
      name: "Admin Table Sessions",
      description:
        "Dining table session lifecycle management (ADMIN or STAFF role required)",
    },
    {
      name: "Admin Payments",
      description:
        "Table session bill calculation, offline payment recording, and payment retrieval (PAYMENTS_AND_CLOSING: ADMIN or STAFF)",
    },
    {
      name: "Admin Reports",
      description:
        "Revenue, payment-method, order, and table-session analytics (REPORTS_VIEW: ADMIN only)",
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
      PaginationMeta: {
        type: "object",
        required: ["page", "pageSize", "total", "totalPages"],
        properties: {
          page: { type: "integer", example: 1 },
          pageSize: { type: "integer", example: 20 },
          total: { type: "integer", example: 42 },
          totalPages: { type: "integer", example: 3 },
        },
      },
      AdminCategory: {
        type: "object",
        required: [
          "id",
          "name",
          "description",
          "sortOrder",
          "isActive",
          "productCount",
          "createdAt",
          "updatedAt",
        ],
        properties: {
          id: { type: "string" },
          name: { type: "string", example: "Burgers" },
          description: { type: "string", nullable: true },
          sortOrder: { type: "integer", example: 1 },
          isActive: { type: "boolean", example: true },
          productCount: { type: "integer", example: 5 },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      CreateCategoryRequest: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 80 },
          description: { type: "string", nullable: true, maxLength: 500 },
          sortOrder: { type: "integer", minimum: 0, default: 0 },
          isActive: { type: "boolean", default: true },
        },
      },
      UpdateCategoryRequest: {
        type: "object",
        properties: {
          name: { type: "string", minLength: 1, maxLength: 80 },
          description: { type: "string", nullable: true, maxLength: 500 },
          sortOrder: { type: "integer", minimum: 0 },
          isActive: { type: "boolean" },
        },
      },
      AdminProduct: {
        type: "object",
        required: [
          "id",
          "categoryId",
          "categoryName",
          "name",
          "description",
          "price",
          "imageUrl",
          "isActive",
          "isAvailable",
          "sortOrder",
          "createdAt",
          "updatedAt",
        ],
        properties: {
          id: { type: "string" },
          categoryId: { type: "string" },
          categoryName: { type: "string" },
          name: { type: "string" },
          description: { type: "string", nullable: true },
          price: { type: "string", example: "14.50" },
          imageUrl: { type: "string", nullable: true },
          isActive: { type: "boolean" },
          isAvailable: { type: "boolean" },
          sortOrder: { type: "integer" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      CreateProductRequest: {
        type: "object",
        required: ["categoryId", "name", "price"],
        properties: {
          categoryId: { type: "string" },
          name: { type: "string", minLength: 1, maxLength: 120 },
          description: { type: "string", nullable: true, maxLength: 1000 },
          price: {
            oneOf: [{ type: "number" }, { type: "string" }],
            example: "14.50",
          },
          imageUrl: { type: "string", format: "uri", nullable: true },
          isActive: { type: "boolean", default: true },
          isAvailable: { type: "boolean", default: true },
          sortOrder: { type: "integer", minimum: 0, default: 0 },
        },
      },
      UpdateProductRequest: {
        type: "object",
        properties: {
          categoryId: { type: "string" },
          name: { type: "string", minLength: 1, maxLength: 120 },
          description: { type: "string", nullable: true, maxLength: 1000 },
          price: { oneOf: [{ type: "number" }, { type: "string" }] },
          imageUrl: { type: "string", format: "uri", nullable: true },
          isActive: { type: "boolean" },
          isAvailable: { type: "boolean" },
          sortOrder: { type: "integer", minimum: 0 },
        },
      },
      PublicMenuProduct: {
        type: "object",
        required: [
          "id",
          "name",
          "description",
          "price",
          "imageUrl",
          "isAvailable",
          "sortOrder",
        ],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          description: { type: "string", nullable: true },
          price: { type: "string", example: "14.50" },
          imageUrl: { type: "string", nullable: true },
          isAvailable: { type: "boolean" },
          sortOrder: { type: "integer" },
        },
      },
      PublicMenuCategory: {
        type: "object",
        required: ["id", "name", "description", "sortOrder", "products"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          description: { type: "string", nullable: true },
          sortOrder: { type: "integer" },
          products: {
            type: "array",
            items: { $ref: "#/components/schemas/PublicMenuProduct" },
          },
        },
      },
      AdminTable: {
        type: "object",
        required: [
          "id",
          "tableNumber",
          "qrToken",
          "qrUrl",
          "isActive",
          "sessionCount",
          "createdAt",
          "updatedAt",
        ],
        properties: {
          id: { type: "string" },
          tableNumber: { type: "string", example: "Table 1" },
          qrToken: { type: "string", example: "abc123def456..." },
          qrUrl: {
            type: "string",
            example: "http://localhost:3000/t/abc123def456...",
          },
          isActive: { type: "boolean", example: true },
          sessionCount: { type: "integer", example: 0 },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      CreateTableRequest: {
        type: "object",
        required: ["tableNumber"],
        properties: {
          tableNumber: {
            type: "string",
            minLength: 1,
            maxLength: 40,
            example: "Table 1",
          },
          isActive: { type: "boolean", default: true },
        },
      },
      UpdateTableRequest: {
        type: "object",
        properties: {
          tableNumber: { type: "string", minLength: 1, maxLength: 40 },
          isActive: { type: "boolean" },
        },
      },
      PublicTableVerification: {
        type: "object",
        required: [
          "tableNumber",
          "isActive",
          "hasOpenSession",
          "canOrder",
          "canProceed",
          "status",
          "message",
        ],
        properties: {
          tableNumber: { type: "string", example: "Table 1" },
          isActive: { type: "boolean", example: true },
          hasOpenSession: { type: "boolean", example: true },
          canOrder: { type: "boolean", example: true },
          canProceed: { type: "boolean", example: true },
          status: {
            type: "string",
            enum: ["AVAILABLE", "NO_OPEN_SESSION", "INACTIVE"],
          },
          message: {
            type: "string",
            example: "Table is ready for ordering.",
          },
        },
      },
      CreateOrderRequest: {
        type: "object",
        required: ["qrToken", "items"],
        additionalProperties: false,
        properties: {
          qrToken: { type: "string", minLength: 10, maxLength: 128 },
          items: {
            type: "array",
            minItems: 1,
            maxItems: 50,
            items: {
              type: "object",
              required: ["productId", "quantity"],
              additionalProperties: false,
              properties: {
                productId: { type: "string", minLength: 1, maxLength: 64 },
                quantity: { type: "integer", minimum: 1, maximum: 50 },
              },
            },
          },
          notes: { type: "string", maxLength: 500 },
        },
      },
      CustomerOrderSummary: {
        type: "object",
        required: [
          "orderNumber",
          "tableNumber",
          "status",
          "notes",
          "items",
          "totalAmount",
          "createdAt",
          "trackingToken",
        ],
        properties: {
          orderNumber: { type: "string", example: "ORD-20261203-A4F9C2" },
          tableNumber: { type: "string", example: "Table 1" },
          status: {
            type: "string",
            enum: ["RECEIVED", "PREPARING", "READY", "SERVED", "CANCELLED"],
          },
          notes: { type: "string", nullable: true },
          items: {
            type: "array",
            items: {
              type: "object",
              required: ["productName", "quantity", "unitPrice", "lineTotal"],
              properties: {
                productName: { type: "string", example: "Maple Latte" },
                quantity: { type: "integer", example: 2 },
                unitPrice: { type: "string", example: "5.50" },
                lineTotal: { type: "string", example: "11.00" },
              },
            },
          },
          totalAmount: { type: "string", example: "11.00" },
          createdAt: { type: "string", format: "date-time" },
          trackingToken: {
            type: "string",
            description:
              "Private bearer credential returned only when the order is issued (or on safe idempotent replay).",
          },
        },
      },
      CustomerOrderTracking: {
        type: "object",
        required: [
          "orderNumber",
          "tableNumber",
          "status",
          "items",
          "totalAmount",
          "createdAt",
          "updatedAt",
          "servedAt",
          "cancelledAt",
        ],
        properties: {
          orderNumber: { type: "string", example: "ORD-20261204-A1B2C3" },
          tableNumber: { type: "string", example: "Table 1" },
          status: {
            type: "string",
            enum: ["RECEIVED", "PREPARING", "READY", "SERVED", "CANCELLED"],
          },
          items: {
            type: "array",
            items: {
              type: "object",
              required: ["productName", "quantity"],
              properties: {
                productName: { type: "string", example: "Maple Latte" },
                quantity: { type: "integer", example: 2 },
              },
            },
          },
          totalAmount: { type: "string", example: "11.00" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
          servedAt: { type: "string", format: "date-time", nullable: true },
          cancelledAt: { type: "string", format: "date-time", nullable: true },
        },
      },
      KitchenOrderSummary: {
        type: "object",
        required: [
          "id",
          "orderNumber",
          "tableNumber",
          "status",
          "notes",
          "items",
          "createdAt",
          "updatedAt",
          "servedAt",
          "cancelledAt",
        ],
        properties: {
          id: { type: "string" },
          orderNumber: { type: "string", example: "ORD-20261204-A1B2C3" },
          tableNumber: { type: "string", example: "Table 1" },
          status: {
            type: "string",
            enum: ["RECEIVED", "PREPARING", "READY", "SERVED", "CANCELLED"],
          },
          notes: { type: "string", nullable: true },
          items: {
            type: "array",
            items: {
              type: "object",
              required: ["productName", "quantity"],
              properties: {
                productName: { type: "string", example: "Maple Latte" },
                quantity: { type: "integer", example: 2 },
              },
            },
          },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
          servedAt: { type: "string", format: "date-time", nullable: true },
          cancelledAt: { type: "string", format: "date-time", nullable: true },
        },
      },
      UpdateOrderStatusRequest: {
        type: "object",
        required: ["status"],
        additionalProperties: false,
        properties: {
          status: {
            type: "string",
            enum: ["RECEIVED", "PREPARING", "READY", "SERVED", "CANCELLED"],
          },
          reason: { type: "string", minLength: 1, maxLength: 300 },
        },
      },
      OpenTableSessionRequest: {
        type: "object",
        required: ["tableId"],
        properties: {
          tableId: { type: "string", minLength: 1 },
        },
      },
      AdminTableSessionSummary: {
        type: "object",
        required: [
          "id",
          "tableId",
          "tableNumber",
          "tableIsActive",
          "status",
          "openedAt",
          "closedAt",
          "openedBy",
          "closedBy",
          "orderCount",
          "payment",
        ],
        properties: {
          id: { type: "string" },
          tableId: { type: "string" },
          tableNumber: { type: "string" },
          tableIsActive: { type: "boolean" },
          status: { type: "string", enum: ["OPEN", "CLOSED"] },
          openedAt: { type: "string", format: "date-time" },
          closedAt: { type: "string", format: "date-time", nullable: true },
          openedBy: {
            type: "object",
            nullable: true,
            properties: {
              id: { type: "string" },
              name: { type: "string" },
            },
          },
          closedBy: {
            type: "object",
            nullable: true,
            properties: {
              id: { type: "string" },
              name: { type: "string" },
            },
          },
          orderCount: { type: "integer" },
          payment: {
            type: "object",
            nullable: true,
            properties: {
              id: { type: "string" },
              amount: { type: "string", example: "25.00" },
              method: {
                type: "string",
                enum: ["CASH", "CARD", "MOBILE_TRANSFER", "OTHER"],
              },
              status: {
                type: "string",
                enum: ["PENDING", "PAID", "FAILED", "REFUNDED"],
              },
              paidAt: { type: "string", format: "date-time", nullable: true },
            },
          },
        },
      },
      RecordPaymentRequest: {
        type: "object",
        required: ["method"],
        additionalProperties: false,
        properties: {
          method: {
            type: "string",
            enum: ["CASH", "CARD", "MOBILE_TRANSFER", "OTHER"],
            example: "CARD",
          },
          reference: {
            type: "string",
            nullable: true,
            maxLength: 120,
            example: "POS-TERM-0419",
          },
        },
      },
      RecordedPayment: {
        type: "object",
        required: [
          "id",
          "tableSessionId",
          "amount",
          "method",
          "status",
          "reference",
          "recordedBy",
          "paidAt",
          "createdAt",
        ],
        properties: {
          id: { type: "string", example: "cm_pay_example123" },
          tableSessionId: { type: "string", example: "cm_sess_example123" },
          amount: { type: "string", example: "31.50" },
          method: {
            type: "string",
            enum: ["CASH", "CARD", "MOBILE_TRANSFER", "OTHER"],
            example: "CARD",
          },
          status: {
            type: "string",
            enum: ["PENDING", "PAID", "FAILED", "REFUNDED"],
            example: "PAID",
          },
          reference: {
            type: "string",
            nullable: true,
            example: "POS-TERM-0419",
          },
          recordedBy: {
            type: "object",
            required: ["id", "name"],
            properties: {
              id: { type: "string", example: "cm_staff_example123" },
              name: { type: "string", example: "Alex Staff" },
            },
          },
          paidAt: { type: "string", format: "date-time", nullable: true },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      BillOrderItem: {
        type: "object",
        required: ["id", "productName", "quantity", "unitPrice", "lineTotal"],
        properties: {
          id: { type: "string", example: "cm_item_example123" },
          productName: { type: "string", example: "Classic Poutine" },
          quantity: { type: "integer", example: 2 },
          unitPrice: { type: "string", example: "10.50" },
          lineTotal: { type: "string", example: "21.00" },
        },
      },
      BillOrderSummary: {
        type: "object",
        required: [
          "id",
          "orderNumber",
          "status",
          "notes",
          "itemCount",
          "totalAmount",
          "includedInBill",
          "items",
          "createdAt",
          "servedAt",
          "cancelledAt",
        ],
        properties: {
          id: { type: "string", example: "cm_ord_example123" },
          orderNumber: { type: "string", example: "ORD-20261204-A1B2C3" },
          status: {
            type: "string",
            enum: ["RECEIVED", "PREPARING", "READY", "SERVED", "CANCELLED"],
            example: "SERVED",
          },
          notes: { type: "string", nullable: true },
          itemCount: { type: "integer", example: 2 },
          totalAmount: { type: "string", example: "31.50" },
          includedInBill: { type: "boolean", example: true },
          items: {
            type: "array",
            items: { $ref: "#/components/schemas/BillOrderItem" },
          },
          createdAt: { type: "string", format: "date-time" },
          servedAt: { type: "string", format: "date-time", nullable: true },
          cancelledAt: { type: "string", format: "date-time", nullable: true },
        },
      },
      SessionBillSummary: {
        type: "object",
        required: [
          "tableSessionId",
          "tableId",
          "tableNumber",
          "tableIsActive",
          "sessionStatus",
          "openedAt",
          "closedAt",
          "orders",
          "payableOrderCount",
          "cancelledOrderCount",
          "unfinishedOrderCount",
          "totalAmountDue",
          "paymentStatus",
          "canRecordPayment",
          "canCloseSession",
          "payment",
        ],
        properties: {
          tableSessionId: { type: "string", example: "cm_sess_example123" },
          tableId: { type: "string", example: "cm_tbl_example123" },
          tableNumber: { type: "string", example: "Table 04" },
          tableIsActive: { type: "boolean", example: true },
          sessionStatus: {
            type: "string",
            enum: ["OPEN", "CLOSED"],
            example: "OPEN",
          },
          openedAt: { type: "string", format: "date-time" },
          closedAt: { type: "string", format: "date-time", nullable: true },
          orders: {
            type: "array",
            items: { $ref: "#/components/schemas/BillOrderSummary" },
          },
          payableOrderCount: { type: "integer", example: 1 },
          cancelledOrderCount: { type: "integer", example: 0 },
          unfinishedOrderCount: { type: "integer", example: 0 },
          totalAmountDue: { type: "string", example: "31.50" },
          paymentStatus: {
            type: "string",
            enum: ["UNPAID", "PENDING", "PAID", "FAILED", "REFUNDED"],
            example: "UNPAID",
          },
          canRecordPayment: { type: "boolean", example: true },
          canCloseSession: { type: "boolean", example: false },
          payment: {
            allOf: [{ $ref: "#/components/schemas/RecordedPayment" }],
            nullable: true,
          },
        },
      },
      AdminReportSummary: {
        type: "object",
        required: [
          "period",
          "revenue",
          "dailyRevenue",
          "paymentMethods",
          "orders",
          "sessions",
        ],
        properties: {
          period: {
            type: "object",
            required: [
              "preset",
              "startDate",
              "endDate",
              "endDateInclusive",
              "dayCount",
              "timezone",
              "timezoneSource",
              "utcStart",
              "utcEndExclusive",
            ],
            properties: {
              preset: {
                type: "string",
                enum: ["daily", "weekly", "monthly", "custom"],
                example: "custom",
              },
              startDate: { type: "string", format: "date", example: "2026-12-01" },
              endDate: { type: "string", format: "date", example: "2026-12-04" },
              endDateInclusive: { type: "boolean", enum: [true], example: true },
              dayCount: { type: "integer", example: 4 },
              timezone: { type: "string", example: "America/Toronto" },
              timezoneSource: {
                type: "string",
                enum: ["configured", "default"],
                example: "default",
              },
              utcStart: { type: "string", format: "date-time" },
              utcEndExclusive: { type: "string", format: "date-time" },
            },
          },
          revenue: {
            type: "object",
            required: [
              "dateBasis",
              "totalRevenue",
              "paidPaymentCount",
              "averagePaymentAmount",
            ],
            properties: {
              dateBasis: {
                type: "string",
                example: "Payment.paidAt (PAID payments only)",
              },
              totalRevenue: { type: "string", example: "125.50" },
              paidPaymentCount: { type: "integer", example: 4 },
              averagePaymentAmount: {
                type: "string",
                nullable: true,
                example: "31.38",
              },
            },
          },
          dailyRevenue: {
            type: "array",
            items: {
              type: "object",
              required: ["date", "paymentCount", "revenue"],
              properties: {
                date: { type: "string", format: "date", example: "2026-12-01" },
                paymentCount: { type: "integer", example: 2 },
                revenue: { type: "string", example: "60.00" },
              },
            },
          },
          paymentMethods: {
            type: "array",
            items: {
              type: "object",
              required: [
                "method",
                "paymentCount",
                "totalAmount",
                "percentageOfRevenue",
              ],
              properties: {
                method: {
                  type: "string",
                  enum: ["CASH", "CARD", "MOBILE_TRANSFER", "OTHER"],
                },
                paymentCount: { type: "integer", example: 3 },
                totalAmount: { type: "string", example: "100.00" },
                percentageOfRevenue: { type: "string", example: "79.68" },
              },
            },
          },
          orders: {
            type: "object",
            required: [
              "dateBasis",
              "totalOrders",
              "servedOrders",
              "cancelledOrders",
              "byStatus",
              "daily",
            ],
            properties: {
              dateBasis: { type: "string" },
              totalOrders: { type: "integer", example: 6 },
              servedOrders: { type: "integer", example: 4 },
              cancelledOrders: { type: "integer", example: 1 },
              byStatus: {
                type: "object",
                additionalProperties: { type: "integer" },
              },
              daily: {
                type: "array",
                items: {
                  type: "object",
                  required: [
                    "date",
                    "orderCount",
                    "servedCount",
                    "cancelledCount",
                  ],
                  properties: {
                    date: { type: "string", format: "date" },
                    orderCount: { type: "integer" },
                    servedCount: { type: "integer" },
                    cancelledCount: { type: "integer" },
                  },
                },
              },
            },
          },
          sessions: {
            type: "object",
            required: [
              "periodDateBasis",
              "openedCount",
              "closedCount",
              "currentlyOpenCount",
              "averageDurationMinutes",
              "daily",
            ],
            properties: {
              periodDateBasis: { type: "string" },
              openedCount: { type: "integer", example: 4 },
              closedCount: { type: "integer", example: 3 },
              currentlyOpenCount: { type: "integer", example: 1 },
              averageDurationMinutes: {
                type: "number",
                nullable: true,
                example: 42.5,
              },
              daily: {
                type: "array",
                items: {
                  type: "object",
                  required: ["date", "openedCount", "closedCount"],
                  properties: {
                    date: { type: "string", format: "date" },
                    openedCount: { type: "integer" },
                    closedCount: { type: "integer" },
                  },
                },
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
    "/api/menu": {
      get: {
        tags: ["Public Menu"],
        summary: "Get published customer menu",
        description:
          "Public endpoint (no authentication required). Returns active categories and active products ordered by `sortOrder` and `name`, including `isAvailable` status.",
        responses: {
          "200": {
            description: "Published menu categories and products.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["categories"],
                      properties: {
                        categories: {
                          type: "array",
                          items: {
                            $ref: "#/components/schemas/PublicMenuCategory",
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/admin/categories": {
      get: {
        tags: ["Admin Categories"],
        summary: "List categories (ADMIN)",
        description:
          "Requires `ADMIN` role (`MENU_MANAGEMENT`). Supports search, `isActive` filter, and pagination.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          { name: "search", in: "query", schema: { type: "string" } },
          {
            name: "isActive",
            in: "query",
            schema: { type: "string", enum: ["true", "false"] },
          },
          {
            name: "page",
            in: "query",
            schema: { type: "integer", minimum: 1, default: 1 },
          },
          {
            name: "pageSize",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          },
        ],
        responses: {
          "200": { description: "Paginated category list." },
          "400": { description: "Invalid query parameters." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN role required)." },
        },
      },
      post: {
        tags: ["Admin Categories"],
        summary: "Create category (ADMIN)",
        description:
          "Requires `ADMIN` role (`MENU_MANAGEMENT`) and same-origin CSRF header.",
        security: [{ staffSessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateCategoryRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Category created." },
          "400": { description: "Validation error or malformed JSON." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "409": { description: "Duplicate category name." },
        },
      },
    },
    "/api/admin/categories/{id}": {
      get: {
        tags: ["Admin Categories"],
        summary: "Get category by ID (ADMIN)",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Category details." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN role required)." },
          "404": { description: "Category not found." },
        },
      },
      patch: {
        tags: ["Admin Categories"],
        summary: "Update category (ADMIN)",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateCategoryRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Category updated." },
          "400": { description: "Validation error." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Category not found." },
          "409": { description: "Duplicate category name." },
        },
      },
      delete: {
        tags: ["Admin Categories"],
        summary: "Delete category (ADMIN)",
        description:
          "Deletes an unused category. Returns `409 Conflict` if products still reference the category.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Category deleted." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Category not found." },
          "409": { description: "Category has associated products." },
        },
      },
    },
    "/api/admin/products": {
      get: {
        tags: ["Admin Products"],
        summary: "List products (ADMIN)",
        description:
          "Requires `ADMIN` role (`MENU_MANAGEMENT`). Supports search, `categoryId`, `isAvailable`, `isActive`, and pagination.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          { name: "search", in: "query", schema: { type: "string" } },
          { name: "categoryId", in: "query", schema: { type: "string" } },
          {
            name: "isAvailable",
            in: "query",
            schema: { type: "string", enum: ["true", "false"] },
          },
          {
            name: "isActive",
            in: "query",
            schema: { type: "string", enum: ["true", "false"] },
          },
          {
            name: "page",
            in: "query",
            schema: { type: "integer", minimum: 1, default: 1 },
          },
          {
            name: "pageSize",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          },
        ],
        responses: {
          "200": { description: "Paginated product list." },
          "400": { description: "Invalid query parameters." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN role required)." },
        },
      },
      post: {
        tags: ["Admin Products"],
        summary: "Create product (ADMIN)",
        security: [{ staffSessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateProductRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Product created." },
          "400": { description: "Validation error or invalid price." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Target category not found." },
        },
      },
    },
    "/api/admin/products/{id}": {
      get: {
        tags: ["Admin Products"],
        summary: "Get product by ID (ADMIN)",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Product details." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN role required)." },
          "404": { description: "Product not found." },
        },
      },
      patch: {
        tags: ["Admin Products"],
        summary: "Update product (ADMIN)",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateProductRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Product updated." },
          "400": { description: "Validation error." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Product or target category not found." },
        },
      },
      delete: {
        tags: ["Admin Products"],
        summary: "Delete product (ADMIN)",
        description:
          "Deletes a product without order history. Returns `409 Conflict` if referenced by historical `OrderItem` records.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Product deleted." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Product not found." },
          "409": { description: "Product is referenced by historical orders." },
        },
      },
    },
    "/api/tables/verify": {
      get: {
        tags: ["Public Tables"],
        summary: "Verify a table QR identifier",
        description:
          "Public read-only endpoint (no authentication required). Verifies whether a permanent QR token exists, whether the table is active, and whether an OPEN dining session exists so ordering can proceed.",
        parameters: [
          {
            name: "qrToken",
            in: "query",
            required: true,
            schema: { type: "string" },
            description: "Permanent public QR identifier from `/t/[publicQrId]`.",
          },
        ],
        responses: {
          "200": {
            description:
              "Table verification result (`AVAILABLE`, `NO_OPEN_SESSION`, or `INACTIVE`).",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      $ref: "#/components/schemas/PublicTableVerification",
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Missing or invalid QR identifier." },
          "404": { description: "Table QR code not found." },
        },
      },
    },
    "/api/admin/tables": {
      get: {
        tags: ["Admin Tables"],
        summary: "List tables (ADMIN, STAFF)",
        description:
          "Requires `ADMIN` or `STAFF` role (`TABLES_AND_SESSIONS`). Supports search, `isActive` filter, and pagination.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          { name: "search", in: "query", schema: { type: "string" } },
          {
            name: "isActive",
            in: "query",
            schema: { type: "string", enum: ["true", "false"] },
          },
          {
            name: "page",
            in: "query",
            schema: { type: "integer", minimum: 1, default: 1 },
          },
          {
            name: "pageSize",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          },
        ],
        responses: {
          "200": { description: "Paginated table list." },
          "400": { description: "Invalid query parameters." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN or STAFF role required)." },
        },
      },
      post: {
        tags: ["Admin Tables"],
        summary: "Create table (ADMIN, STAFF)",
        description:
          "Creates a table with a permanent cryptographically random `qrToken`. Requires `ADMIN` or `STAFF` role and same-origin CSRF header.",
        security: [{ staffSessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateTableRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Table created with permanent QR identity." },
          "400": { description: "Validation error or malformed JSON." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "409": { description: "Duplicate table number." },
        },
      },
    },
    "/api/admin/tables/{id}": {
      get: {
        tags: ["Admin Tables"],
        summary: "Get table by ID (ADMIN, STAFF)",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Table details." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN or STAFF role required)." },
          "404": { description: "Table not found." },
        },
      },
      patch: {
        tags: ["Admin Tables"],
        summary: "Update table (ADMIN, STAFF)",
        description:
          "Updates `tableNumber` or `isActive`. Never regenerates the permanent `qrToken`.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateTableRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Table updated (qrToken preserved)." },
          "400": { description: "Validation error." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Table not found." },
          "409": { description: "Duplicate table number." },
        },
      },
      delete: {
        tags: ["Admin Tables"],
        summary: "Delete table (ADMIN, STAFF)",
        description:
          "Deletes a table without session history. Returns `409 Conflict` if historical `TableSession` records exist.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Table deleted." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Table not found." },
          "409": { description: "Table has historical session records." },
        },
      },
    },
    "/api/admin/table-sessions": {
      get: {
        tags: ["Admin Table Sessions"],
        summary: "List table sessions (ADMIN, STAFF)",
        description:
          "Requires `ADMIN` or `STAFF` role (`TABLES_AND_SESSIONS`). Supports filtering by `status`, `tableId`, `search` (table number), sorting by `openedAt`, and pagination.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "status",
            in: "query",
            schema: { type: "string", enum: ["OPEN", "CLOSED"] },
          },
          { name: "tableId", in: "query", schema: { type: "string" } },
          { name: "search", in: "query", schema: { type: "string" } },
          {
            name: "sortOrder",
            in: "query",
            schema: { type: "string", enum: ["asc", "desc"], default: "desc" },
          },
          {
            name: "page",
            in: "query",
            schema: { type: "integer", minimum: 1, default: 1 },
          },
          {
            name: "pageSize",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          },
        ],
        responses: {
          "200": { description: "Paginated table session list." },
          "400": { description: "Invalid query parameters." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN or STAFF role required)." },
        },
      },
      post: {
        tags: ["Admin Table Sessions"],
        summary: "Open a table session (ADMIN, STAFF)",
        description:
          "Opens a new `OPEN` dining session for an active table. Enforces at most one `OPEN` session per table via PostgreSQL partial unique index. Records the authenticated staff member as `openedBy`.",
        security: [{ staffSessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/OpenTableSessionRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Table session opened." },
          "400": { description: "Validation error or malformed JSON." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Table not found." },
          "409": {
            description:
              "Table is inactive or already has an active OPEN session.",
          },
        },
      },
    },
    "/api/admin/table-sessions/{id}": {
      get: {
        tags: ["Admin Table Sessions"],
        summary: "Get table session details (ADMIN, STAFF)",
        description:
          "Returns session details, table info, orders (without tracking tokens), and payment summary.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Table session details." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN or STAFF role required)." },
          "404": { description: "Table session not found." },
        },
      },
    },
    "/api/admin/table-sessions/{id}/payments": {
      get: {
        tags: ["Admin Payments"],
        summary: "Retrieve session bill and payment details (ADMIN, STAFF)",
        description:
          "Requires `PAYMENTS_AND_CLOSING` (`ADMIN` or `STAFF`; `KITCHEN` denied) and returns `Cache-Control: no-store`. Calculates the authoritative session bill from persisted `OrderItem` price snapshots, excludes `CANCELLED` orders from `totalAmountDue`, and includes recorded payment details when available.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "Authoritative session bill and payment summary.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["bill"],
                      properties: {
                        bill: {
                          $ref: "#/components/schemas/SessionBillSummary",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Invalid session ID." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN or STAFF role required)." },
          "404": { description: "Table session not found." },
        },
      },
      post: {
        tags: ["Admin Payments"],
        summary: "Record one full payment for an OPEN table session (ADMIN, STAFF)",
        description:
          "Requires `PAYMENTS_AND_CLOSING` (`ADMIN` or `STAFF`), same-origin CSRF protection, and returns `Cache-Control: no-store`. Computes the payable total strictly on the server from non-cancelled `OrderItem` snapshots, rejects client-supplied amounts/statuses/staff IDs, records one full `PAID` payment (`PAYMENT_RECORDED` audit log), and supports optional `Idempotency-Key` safe retries.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
          {
            name: "Idempotency-Key",
            in: "header",
            required: false,
            schema: { type: "string", minLength: 8, maxLength: 128 },
            description:
              "Optional retry key so an interrupted request with identical payload replays safely without creating a duplicate payment.",
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RecordPaymentRequest" },
            },
          },
        },
        responses: {
          "201": {
            description: "Full payment recorded with status PAID.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["payment", "bill"],
                      properties: {
                        payment: {
                          $ref: "#/components/schemas/RecordedPayment",
                        },
                        bill: {
                          $ref: "#/components/schemas/SessionBillSummary",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "200": {
            description:
              "Safe idempotent replay of an identical prior payment request.",
          },
          "400": {
            description:
              "Validation error (invalid method, disallowed fields such as amount/status, or invalid Idempotency-Key).",
          },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Table session not found." },
          "409": {
            description:
              "Session is already closed, payment already exists, payable total is $0.00, or Idempotency-Key payload conflict.",
          },
        },
      },
    },
    "/api/admin/table-sessions/{id}/close": {
      post: {
        tags: ["Admin Table Sessions", "Admin Payments"],
        summary: "Close a table session (ADMIN, STAFF)",
        description:
          "Requires `PAYMENTS_AND_CLOSING` (`ADMIN` or `STAFF`), same-origin CSRF protection, and returns `Cache-Control: no-store`. Transactionally locks the session row, verifies it is `OPEN`, all orders are `SERVED` or `CANCELLED`, and a `PAID` payment exists, then records `closedBy`, `closedAt`, and a `TABLE_SESSION_CLOSED` audit log.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Table session closed." },
          "400": { description: "Invalid session ID." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Table session not found." },
          "409": {
            description:
              "Session is already closed, has unfinished orders, or lacks a PAID payment.",
          },
        },
      },
    },
    "/api/admin/reports": {
      get: {
        tags: ["Admin Reports"],
        summary: "Retrieve sales, payment-method, order, and session reports (ADMIN)",
        description:
          "Requires `REPORTS_VIEW` (`ADMIN` only; `STAFF` and `KITCHEN` denied) and returns `Cache-Control: no-store`. Aggregates `PAID` payments by `paidAt`, orders by `createdAt`, and sessions by `openedAt`/`closedAt` using business-timezone calendar boundaries (`startDate` and `endDate` inclusive, max 366 days).",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "preset",
            in: "query",
            schema: {
              type: "string",
              enum: ["daily", "weekly", "monthly", "custom"],
              default: "daily",
            },
          },
          {
            name: "startDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-12-01" },
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-12-04" },
          },
        ],
        responses: {
          "200": {
            description: "Aggregated admin report for the selected period.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["report"],
                      properties: {
                        report: {
                          $ref: "#/components/schemas/AdminReportSummary",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": {
            description:
              "Invalid date format, unpaired startDate/endDate, reversed range, or range exceeding 366 days.",
          },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden (ADMIN role required)." },
        },
      },
    },
    "/api/orders": {
      post: {
        tags: ["Public Orders"],
        summary: "Submit a customer order via table QR token",
        description:
          "Public customer ordering endpoint (no staff authentication required). Resolves the active table and its OPEN dining session from `qrToken`, validates catalog products and availability, calculates all prices server-side, enforces `Idempotency-Key`, and returns a private tracking token.",
        security: [],
        parameters: [
          {
            name: "Idempotency-Key",
            in: "header",
            required: true,
            schema: { type: "string", minLength: 8, maxLength: 128 },
            description:
              "Client-generated idempotency key to prevent duplicate orders on retries.",
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateOrderRequest" },
            },
          },
        },
        responses: {
          "201": {
            description: "Order created and routed to the kitchen (`RECEIVED`).",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["order"],
                      properties: {
                        order: {
                          $ref: "#/components/schemas/CustomerOrderSummary",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "200": {
            description:
              "Idempotent replay of an identical prior order submission.",
          },
          "400": {
            description:
              "Missing/invalid Idempotency-Key or malformed order payload.",
          },
          "403": { description: "Cross-origin request rejected." },
          "404": { description: "Table QR token or product not found." },
          "409": {
            description:
              "Inactive table, no OPEN session, inactive/unavailable product, or Idempotency-Key payload conflict.",
          },
          "500": { description: "Internal server error." },
        },
      },
    },
    "/api/orders/track/{token}": {
      get: {
        tags: ["Public Orders"],
        summary: "Track a customer order by private tracking token",
        description:
          "Public endpoint (no authentication required). Hashes the supplied tracking token with SHA-256 and returns customer-safe order details without exposing database IDs or tracking hashes.",
        security: [],
        parameters: [
          {
            name: "token",
            in: "path",
            required: true,
            schema: { type: "string", minLength: 16, maxLength: 128 },
          },
        ],
        responses: {
          "200": {
            description: "Customer-safe order status and items.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["order"],
                      properties: {
                        order: {
                          $ref: "#/components/schemas/CustomerOrderTracking",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Invalid tracking token format." },
          "404": { description: "Order not found." },
        },
      },
    },
    "/api/kitchen/orders": {
      get: {
        tags: ["Kitchen"],
        summary: "List orders for kitchen processing (ADMIN, STAFF, KITCHEN)",
        description:
          "Requires `ORDERS_VIEW` (`ADMIN`, `STAFF`, `KITCHEN`). Defaults to active kitchen statuses (`RECEIVED`, `PREPARING`, `READY`) ordered oldest-first, and supports `updatedAfter` for polling.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "status",
            in: "query",
            schema: {
              type: "string",
              enum: [
                "ACTIVE",
                "ALL",
                "RECEIVED",
                "PREPARING",
                "READY",
                "SERVED",
                "CANCELLED",
              ],
              default: "ACTIVE",
            },
          },
          { name: "tableId", in: "query", schema: { type: "string" } },
          { name: "tableNumber", in: "query", schema: { type: "string" } },
          {
            name: "updatedAfter",
            in: "query",
            schema: { type: "string", format: "date-time" },
          },
          {
            name: "sort",
            in: "query",
            schema: { type: "string", enum: ["asc", "desc"], default: "asc" },
          },
          {
            name: "page",
            in: "query",
            schema: { type: "integer", minimum: 1, default: 1 },
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 25 },
          },
        ],
        responses: {
          "200": { description: "Paginated kitchen orders." },
          "400": { description: "Invalid query parameters." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden." },
        },
      },
    },
    "/api/kitchen/orders/{id}/status": {
      patch: {
        tags: ["Kitchen"],
        summary: "Transition an order status (ADMIN, KITCHEN)",
        description:
          "Requires `KITCHEN_OPERATIONS` (`ADMIN`, `KITCHEN`; `STAFF` denied) and same-origin protection. Enforces `RECEIVED -> PREPARING -> READY -> SERVED` and valid cancellation (`RECEIVED/PREPARING -> CANCELLED`) with atomic optimistic status matching.",
        security: [{ staffSessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateOrderStatusRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Order status updated.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true], example: true },
                    data: {
                      type: "object",
                      required: ["order"],
                      properties: {
                        order: {
                          $ref: "#/components/schemas/KitchenOrderSummary",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Invalid order ID or request body." },
          "401": { description: "Authentication required." },
          "403": { description: "Forbidden or CSRF rejection." },
          "404": { description: "Order not found." },
          "409": {
            description:
              "Invalid status transition or concurrent status modification conflict.",
          },
        },
      },
    },
  },
} as const;
