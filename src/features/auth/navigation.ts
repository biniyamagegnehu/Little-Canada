import type { UserRole } from "@/generated/prisma/enums";

export type StaffNavGroup = "Main" | "Business" | "Administration";

export interface StaffNavItem {
  label: string;
  href: string;
  isAvailable: boolean;
  group?: StaffNavGroup;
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
  { label: "Overview", href: "/admin", isAvailable: true, group: "Main" },
  {
    label: "Menu Management",
    href: "/admin/menu",
    isAvailable: true,
    group: "Main",
  },
  { label: "Tables", href: "/admin/tables", isAvailable: true, group: "Main" },
  {
    label: "Table Sessions",
    href: "/admin/table-sessions",
    isAvailable: true,
    group: "Main",
  },
  {
    label: "Payments",
    href: "/admin/payments",
    isAvailable: false,
    group: "Business",
  },
  {
    label: "Reports",
    href: "/admin/reports",
    isAvailable: true,
    group: "Business",
  },
  {
    label: "Staff Management",
    href: "/admin/staff",
    isAvailable: false,
    group: "Administration",
  },
];

const STAFF_NAV_ITEMS: readonly StaffNavItem[] = [
  { label: "Overview", href: "/staff", isAvailable: true, group: "Main" },
  { label: "Tables", href: "/admin/tables", isAvailable: true, group: "Main" },
  {
    label: "Table Sessions",
    href: "/admin/table-sessions",
    isAvailable: true,
    group: "Main",
  },
  {
    label: "Payments",
    href: "/staff/payments",
    isAvailable: false,
    group: "Business",
  },
];

const KITCHEN_NAV_ITEMS: readonly StaffNavItem[] = [
  {
    label: "Kitchen Orders",
    href: "/kitchen",
    isAvailable: true,
    group: "Main",
  },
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

const GROUP_ORDER: readonly StaffNavGroup[] = [
  "Main",
  "Business",
  "Administration",
];

/**
 * Groups navigation items into ordered sections for sidebar rendering.
 */
export function groupStaffNavItems(
  items: readonly StaffNavItem[],
): Array<{ group: StaffNavGroup; items: StaffNavItem[] }> {
  const byGroup = new Map<StaffNavGroup, StaffNavItem[]>();
  for (const item of items) {
    const group = item.group ?? "Main";
    const list = byGroup.get(group) ?? [];
    list.push(item);
    byGroup.set(group, list);
  }

  return GROUP_ORDER.filter((group) => (byGroup.get(group)?.length ?? 0) > 0).map(
    (group) => ({
      group,
      items: byGroup.get(group) ?? [],
    }),
  );
}
