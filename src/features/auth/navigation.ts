import type { UserRole } from "@/generated/prisma/enums";

export interface StaffNavItem {
  label: string;
  href: string;
  isAvailable: boolean;
}

/**
 * Default landing route for each authenticated staff role.
 */
export const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  ADMIN: "/admin",
  STAFF: "/staff",
  KITCHEN: "/kitchen",
};

/**
 * Returns the canonical home route for a database-backed staff role.
 */
export function getRoleHomeRoute(role: UserRole): string {
  return ROLE_HOME_ROUTES[role];
}

const ADMIN_NAV_ITEMS: readonly StaffNavItem[] = [
  { label: "Overview", href: "/admin", isAvailable: true },
  { label: "Menu Management", href: "/admin/menu", isAvailable: true },
  { label: "Tables", href: "/admin/tables", isAvailable: true },
  { label: "Table Sessions", href: "/admin/table-sessions", isAvailable: true },
  { label: "Payments", href: "/admin/payments", isAvailable: false },
  { label: "Reports", href: "/admin/reports", isAvailable: false },
  { label: "Staff Management", href: "/admin/staff", isAvailable: false },
];

const STAFF_NAV_ITEMS: readonly StaffNavItem[] = [
  { label: "Overview", href: "/staff", isAvailable: true },
  { label: "Tables", href: "/admin/tables", isAvailable: true },
  { label: "Table Sessions", href: "/admin/table-sessions", isAvailable: true },
  { label: "Payments", href: "/staff/payments", isAvailable: false },
];

const KITCHEN_NAV_ITEMS: readonly StaffNavItem[] = [
  { label: "Kitchen Orders", href: "/kitchen", isAvailable: true },
];

const NAV_ITEMS_BY_ROLE: Record<UserRole, readonly StaffNavItem[]> = {
  ADMIN: ADMIN_NAV_ITEMS,
  STAFF: STAFF_NAV_ITEMS,
  KITCHEN: KITCHEN_NAV_ITEMS,
};

/**
 * Returns the navigation items permitted for the given staff role.
 */
export function getNavItemsForRole(role: UserRole): readonly StaffNavItem[] {
  return NAV_ITEMS_BY_ROLE[role];
}
