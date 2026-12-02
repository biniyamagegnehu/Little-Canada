import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { requireRequestRole } from "@/features/auth/auth";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import { hashPassword } from "@/features/auth/password";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import {
  createStaffSession,
  revokeStaffSessionByToken,
} from "@/features/auth/session";
import { GET as meGet } from "@/app/api/auth/me/route";

function buildProtectedHandler(
  allowedRoles: readonly UserRole[],
  prismaClient: PrismaClient,
) {
  return async (request: NextRequest) => {
    try {
      const user = await requireRequestRole(
        request,
        allowedRoles,
        prismaClient,
      );
      return jsonSuccess({ id: user.id, role: user.role }, 200);
    } catch (error) {
      return handleApiError(error);
    }
  };
}

function makeRequest(
  path: string,
  token?: string,
  extraHeaders: Record<string, string> = {},
): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "GET",
    headers: {
      ...(token ? { cookie: `${SESSION_COOKIE_NAME}=${token}` } : {}),
      ...extraHeaders,
    },
  });
}

describe("Phase 2.3 — Role-Based Authorization & Protected Routes", () => {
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
    const passwordHash = await hashPassword("RbacTest#2026!");

    const createUserWithSession = async (
      role: UserRole,
      isActive = true,
      label = role.toLowerCase(),
    ) => {
      const user = await prisma.user.create({
        data: {
          name: `RBAC ${label}`,
          email: `rbac_${label}_${suffix}@littlecanada.local`,
          passwordHash,
          role,
          isActive,
        },
      });
      createdUserIds.push(user.id);
      const session = await createStaffSession(user.id, prisma);
      return { user, session };
    };

    adminToken = (await createUserWithSession("ADMIN")).session.rawToken;
    const staff = await createUserWithSession("STAFF");
    staffToken = staff.session.rawToken;
    kitchenToken = (await createUserWithSession("KITCHEN")).session.rawToken;
    inactiveToken = (await createUserWithSession("STAFF", false, "inactive"))
      .session.rawToken;

    const expiredSession = await createStaffSession(staff.user.id, prisma);
    await prisma.staffSession.update({
      where: { id: expiredSession.sessionId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    expiredToken = expiredSession.rawToken;

    const toRevoke = await createStaffSession(staff.user.id, prisma);
    await revokeStaffSessionByToken(toRevoke.rawToken, prisma);
    revokedToken = toRevoke.rawToken;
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

  it("rejects missing, expired, revoked, and inactive sessions with 401 on /api/auth/me", async () => {
    assert.equal((await meGet(makeRequest("/api/auth/me"))).status, 401);
    assert.equal(
      (await meGet(makeRequest("/api/auth/me", expiredToken))).status,
      401,
    );
    assert.equal(
      (await meGet(makeRequest("/api/auth/me", revokedToken))).status,
      401,
    );
    assert.equal(
      (await meGet(makeRequest("/api/auth/me", inactiveToken))).status,
      401,
    );
  });

  it("never lets client-supplied role headers or query params override the database role", async () => {
    const res = await meGet(
      makeRequest("/api/auth/me?role=ADMIN", kitchenToken, {
        "x-user-role": "ADMIN",
        "x-role": "ADMIN",
      }),
    );
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.data.user.role, "KITCHEN");
  });

  it("enforces ADMIN, STAFF, and KITCHEN role policies on protected Route Handlers", async () => {
    const adminHandler = buildProtectedHandler(
      ROLE_POLICIES.STAFF_MANAGEMENT,
      prisma,
    );
    const tablesHandler = buildProtectedHandler(
      ROLE_POLICIES.TABLES_AND_SESSIONS,
      prisma,
    );
    const paymentsHandler = buildProtectedHandler(
      ROLE_POLICIES.PAYMENTS_AND_CLOSING,
      prisma,
    );
    const kitchenHandler = buildProtectedHandler(
      ROLE_POLICIES.KITCHEN_OPERATIONS,
      prisma,
    );
    const ordersViewHandler = buildProtectedHandler(
      ROLE_POLICIES.ORDERS_VIEW,
      prisma,
    );

    // Unauthenticated -> 401
    assert.equal((await tablesHandler(makeRequest("/api/tables"))).status, 401);

    // ADMIN can access all operational & admin endpoints -> 200
    assert.equal(
      (await adminHandler(makeRequest("/api/staff", adminToken))).status,
      200,
    );
    assert.equal(
      (await tablesHandler(makeRequest("/api/tables", adminToken))).status,
      200,
    );
    assert.equal(
      (await paymentsHandler(makeRequest("/api/payments", adminToken))).status,
      200,
    );
    assert.equal(
      (await kitchenHandler(makeRequest("/api/kitchen", adminToken))).status,
      200,
    );

    // STAFF can access tables, payments, and orders, but NOT ADMIN-only endpoints
    assert.equal(
      (await tablesHandler(makeRequest("/api/tables", staffToken))).status,
      200,
    );
    assert.equal(
      (await paymentsHandler(makeRequest("/api/payments", staffToken))).status,
      200,
    );
    assert.equal(
      (await ordersViewHandler(makeRequest("/api/orders", staffToken))).status,
      200,
    );
    assert.equal(
      (
        await adminHandler(
          makeRequest("/api/staff", staffToken, { "x-user-role": "ADMIN" }),
        )
      ).status,
      403,
    );

    // KITCHEN can access kitchen & orders, but NOT payments, tables, or ADMIN-only endpoints
    assert.equal(
      (await kitchenHandler(makeRequest("/api/kitchen", kitchenToken))).status,
      200,
    );
    assert.equal(
      (await ordersViewHandler(makeRequest("/api/orders", kitchenToken)))
        .status,
      200,
    );
    assert.equal(
      (await paymentsHandler(makeRequest("/api/payments", kitchenToken)))
        .status,
      403,
    );
    assert.equal(
      (await tablesHandler(makeRequest("/api/tables", kitchenToken))).status,
      403,
    );
    assert.equal(
      (
        await adminHandler(
          makeRequest("/api/staff", kitchenToken, { "x-user-role": "ADMIN" }),
        )
      ).status,
      403,
    );
  });
});
