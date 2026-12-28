import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import {
  getNavItemsForRole,
  getRoleHomeRoute,
} from "@/features/auth/navigation";
import { hashPassword } from "@/features/auth/password";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import {
  resolveLoginRedirect,
  resolveProtectedRouteAccess,
} from "@/features/auth/route-access";
import {
  createStaffSession,
  revokeStaffSessionByToken,
} from "@/features/auth/session";

describe("Phase 2.6 — Protected Staff Layouts & Role-Based Navigation", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const createdUserIds: string[] = [];

  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";
  let inactiveToken = "";
  let expiredToken = "";
  let revokedToken = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const passwordHash = await hashPassword("NavGuard#2026!");

    const createWithSession = async (
      role: UserRole,
      isActive = true,
      label = role.toLowerCase(),
    ) => {
      const user = await prisma.user.create({
        data: {
          name: `Nav ${label}`,
          email: `nav_${label}_${suffix}@littlecanada.local`,
          passwordHash,
          role,
          isActive,
        },
      });
      createdUserIds.push(user.id);
      const session = await createStaffSession(user.id, prisma);
      return { user, session };
    };

    adminToken = (await createWithSession("ADMIN")).session.rawToken;
    const staff = await createWithSession("STAFF");
    staffToken = staff.session.rawToken;
    kitchenToken = (await createWithSession("KITCHEN")).session.rawToken;
    inactiveToken = (await createWithSession("STAFF", false, "inactive"))
      .session.rawToken;

    const expired = await createWithSession("STAFF", true, "expired");
    await prisma.staffSession.update({
      where: { id: expired.session.sessionId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    expiredToken = expired.session.rawToken;

    const revoked = await createWithSession("STAFF", true, "revoked");
    await revokeStaffSessionByToken(revoked.session.rawToken, prisma);
    revokedToken = revoked.session.rawToken;
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await prisma.$disconnect();
    await pool.end();
  });

  it("maps each role to its canonical destination and resolves login redirects", async () => {
    assert.equal(getRoleHomeRoute("ADMIN"), "/admin");
    assert.equal(getRoleHomeRoute("STAFF"), "/staff");
    assert.equal(getRoleHomeRoute("KITCHEN"), "/kitchen");

    assert.equal(await resolveLoginRedirect(prisma, null), null);
    assert.equal(await resolveLoginRedirect(prisma, adminToken), "/admin");
    assert.equal(await resolveLoginRedirect(prisma, staffToken), "/staff");
    assert.equal(await resolveLoginRedirect(prisma, kitchenToken), "/kitchen");
    assert.equal(await resolveLoginRedirect(prisma, revokedToken), null);
    assert.equal(await resolveLoginRedirect(prisma, expiredToken), null);
  });

  it("redirects unauthenticated, expired, revoked, and inactive users to /login for /admin, /staff, and /kitchen", async () => {
    for (const token of [null, expiredToken, revokedToken, inactiveToken]) {
      for (const policy of [
        ROLE_POLICIES.SYSTEM_ADMIN,
        ROLE_POLICIES.TABLES_AND_SESSIONS,
        ROLE_POLICIES.KITCHEN_OPERATIONS,
      ]) {
        const res = await resolveProtectedRouteAccess(policy, prisma, token);
        assert.equal(res.status, "unauthenticated");
        if (res.status === "unauthenticated") {
          assert.equal(res.redirectTo, "/login");
        }
      }
    }
  });

  it("enforces role boundaries across /admin, /staff, and /kitchen", async () => {
    // ADMIN can access /admin, /staff, and /kitchen
    assert.equal(
      (
        await resolveProtectedRouteAccess(
          ROLE_POLICIES.SYSTEM_ADMIN,
          prisma,
          adminToken,
        )
      ).status,
      "allowed",
    );
    assert.equal(
      (
        await resolveProtectedRouteAccess(
          ROLE_POLICIES.TABLES_AND_SESSIONS,
          prisma,
          adminToken,
        )
      ).status,
      "allowed",
    );
    assert.equal(
      (
        await resolveProtectedRouteAccess(
          ROLE_POLICIES.KITCHEN_OPERATIONS,
          prisma,
          adminToken,
        )
      ).status,
      "allowed",
    );

    // STAFF can access /staff, but NOT /admin or /kitchen
    assert.equal(
      (
        await resolveProtectedRouteAccess(
          ROLE_POLICIES.TABLES_AND_SESSIONS,
          prisma,
          staffToken,
        )
      ).status,
      "allowed",
    );
    assert.equal(
      (
        await resolveProtectedRouteAccess(
          ROLE_POLICIES.SYSTEM_ADMIN,
          prisma,
          staffToken,
        )
      ).status,
      "forbidden",
    );
    assert.equal(
      (
        await resolveProtectedRouteAccess(
          ROLE_POLICIES.KITCHEN_OPERATIONS,
          prisma,
          staffToken,
        )
      ).status,
      "forbidden",
    );

    // KITCHEN can access /kitchen, but NOT /admin or /staff
    assert.equal(
      (
        await resolveProtectedRouteAccess(
          ROLE_POLICIES.KITCHEN_OPERATIONS,
          prisma,
          kitchenToken,
        )
      ).status,
      "allowed",
    );
    assert.equal(
      (
        await resolveProtectedRouteAccess(
          ROLE_POLICIES.SYSTEM_ADMIN,
          prisma,
          kitchenToken,
        )
      ).status,
      "forbidden",
    );
    assert.equal(
      (
        await resolveProtectedRouteAccess(
          ROLE_POLICIES.TABLES_AND_SESSIONS,
          prisma,
          kitchenToken,
        )
      ).status,
      "forbidden",
    );
  });

  it("returns only permitted working navigation items for each role", () => {
    const adminLabels = getNavItemsForRole("ADMIN").map((i) => i.label);
    assert.deepEqual(adminLabels, [
      "Overview",
      "Menu Management",
      "Tables",
      "Table Sessions",
      "Kitchen",
      "Reports",
      "Staff Accounts",
      "Account Settings",
    ]);

    const staffLabels = getNavItemsForRole("STAFF").map((i) => i.label);
    assert.deepEqual(staffLabels, [
      "Overview",
      "Tables",
      "Table Sessions",
    ]);

    const kitchenLabels = getNavItemsForRole("KITCHEN").map((i) => i.label);
    assert.deepEqual(kitchenLabels, ["Kitchen Orders"]);
  });

  it("implements role-specific mobile bottom nav, admin More sheet, kitchen quick filters, and logout redirect in StaffShell", () => {
    const shellSource = readFileSync(
      join(process.cwd(), "src", "components", "shared", "staff-shell.tsx"),
      "utf8",
    );

    assert.ok(shellSource.includes('aria-current={active ? "page" : undefined}'));
    assert.ok(shellSource.includes('ariaLabel="Mobile bottom navigation"'));
    assert.ok(shellSource.includes('id="admin-more-sheet"'));
    assert.ok(shellSource.includes('ariaLabel="Kitchen quick filters"'));
    assert.ok(shellSource.includes('aria-label="Tablet staff navigation"'));
    assert.ok(shellSource.includes("logoutStaff()"));
    assert.ok(shellSource.includes('router.replace("/login")'));

    const kitchenOrdersPage = readFileSync(
      join(
        process.cwd(),
        "src",
        "app",
        "(staff)",
        "kitchen",
        "orders",
        "page.tsx",
      ),
      "utf8",
    );
    assert.ok(kitchenOrdersPage.includes('redirect("/kitchen")'));

    const staffPage = readFileSync(
      join(process.cwd(), "src", "app", "(staff)", "staff", "page.tsx"),
      "utf8",
    );
    assert.ok(staffPage.includes("StaffDashboardOverview"));
  });
});
