import type { UserRole } from "@/generated/prisma/enums";

/**
 * Initial role-based authorization policy for Little Canada.
 * Each key maps an operational domain to the database-backed staff roles
 * permitted to access it.
 */
export const ROLE_POLICIES = {
  ALL_STAFF: ["ADMIN", "STAFF", "KITCHEN"] as const satisfies readonly UserRole[],
  TABLES_AND_SESSIONS: ["ADMIN", "STAFF"] as const satisfies readonly UserRole[],
  TABLES_MANAGEMENT: ["ADMIN"] as const satisfies readonly UserRole[],
  ORDERS_VIEW: ["ADMIN", "STAFF", "KITCHEN"] as const satisfies readonly UserRole[],
  KITCHEN_OPERATIONS: ["ADMIN", "KITCHEN"] as const satisfies readonly UserRole[],
  PAYMENTS_AND_CLOSING: ["ADMIN", "STAFF"] as const satisfies readonly UserRole[],
  MENU_MANAGEMENT: ["ADMIN"] as const satisfies readonly UserRole[],
  STAFF_MANAGEMENT: ["ADMIN"] as const satisfies readonly UserRole[],
  REPORTS_VIEW: ["ADMIN"] as const satisfies readonly UserRole[],
  SYSTEM_ADMIN: ["ADMIN"] as const satisfies readonly UserRole[],
} as const;

export type RolePolicyKey = keyof typeof ROLE_POLICIES;
