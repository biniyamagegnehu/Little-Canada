import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { authenticateStaffCredentials } from "@/features/auth/auth";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import {
  createLinkedTestUserWithSession,
  createMockSupabaseFetch,
  withMockedSupabaseEnv,
} from "./helpers/auth-test-helpers";
import {
  createStaffSession,
  validateStaffSession,
} from "@/features/auth/session";
import {
  GET as listStaffGet,
  POST as createStaffPost,
} from "@/app/api/admin/staff/route";
import {
  GET as getStaffGet,
  PATCH as updateStaffPatch,
} from "@/app/api/admin/staff/[id]/route";
import { PATCH as setStaffStatusPatch } from "@/app/api/admin/staff/[id]/status/route";
import { POST as resetStaffPasswordPost } from "@/app/api/admin/staff/[id]/reset-password/route";

function makeRequest(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    origin?: string;
  } = {},
): NextRequest {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    host: "localhost:3000",
    ...(options.token ? { cookie: `${SESSION_COOKIE_NAME}=${options.token}` } : {}),
  };
  if (method !== "GET" && method !== "HEAD") {
    headers["origin"] = options.origin ?? "http://localhost:3000";
    if (options.body !== undefined) {
      headers["content-type"] = "application/json";
    }
  }
  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Priority 2 — ADMIN Staff Account Management", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const mockUsers = new Map<string, { id: string; password: string }>();
  const mockFetch = createMockSupabaseFetch({ users: mockUsers });
  let adminId = "";
  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const createRoleUser = async (role: UserRole, label = role.toLowerCase()) => {
      const { user, session } = await createLinkedTestUserWithSession(prisma, {
        name: `Mgmt ${label}`,
        email: `mgmt_${label}_${suffix}@littlecanada.local`,
        role,
        isActive: true,
      });
      createdUserIds.push(user.id);
      return { user, token: session.rawToken };
    };

    const admin = await createRoleUser("ADMIN");
    adminId = admin.user.id;
    adminToken = admin.token;
    staffToken = (await createRoleUser("STAFF")).token;
    kitchenToken = (await createRoleUser("KITCHEN")).token;
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await prisma.$disconnect();
    await pool.end();
  });

  it("enforces ADMIN-only authorization (401 unauth, 403 STAFF/KITCHEN)", async () => {
    // Unauthenticated -> 401
    assert.equal(
      (await listStaffGet(makeRequest("/api/admin/staff"))).status,
      401,
    );
    assert.equal(
      (
        await createStaffPost(
          makeRequest("/api/admin/staff", {
            method: "POST",
            body: {},
          }),
        )
      ).status,
      401,
    );

    // STAFF & KITCHEN -> 403 on every operation
    for (const token of [staffToken, kitchenToken]) {
      assert.equal(
        (await listStaffGet(makeRequest("/api/admin/staff", { token }))).status,
        403,
      );
      assert.equal(
        (
          await createStaffPost(
            makeRequest("/api/admin/staff", {
              method: "POST",
              token,
              body: {
                name: "Blocked User",
                email: `blocked_${suffix}@littlecanada.local`,
                password: "Password123",
                confirmPassword: "Password123",
                role: "STAFF",
              },
            }),
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await getStaffGet(
            makeRequest(`/api/admin/staff/${adminId}`, { token }),
            { params: Promise.resolve({ id: adminId }) },
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await updateStaffPatch(
            makeRequest(`/api/admin/staff/${adminId}`, {
              method: "PATCH",
              token,
              body: { name: "Nope" },
            }),
            { params: Promise.resolve({ id: adminId }) },
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await setStaffStatusPatch(
            makeRequest(`/api/admin/staff/${adminId}/status`, {
              method: "PATCH",
              token,
              body: { isActive: false },
            }),
            { params: Promise.resolve({ id: adminId }) },
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await resetStaffPasswordPost(
            makeRequest(`/api/admin/staff/${adminId}/reset-password`, {
              method: "POST",
              token,
              body: { password: "Password123", confirmPassword: "Password123" },
            }),
            { params: Promise.resolve({ id: adminId }) },
          )
        ).status,
        403,
      );
    }
  });

  it("validates creation inputs, blocks ADMIN escalation, hashes passwords, and never leaks passwordHash", async () => {
    const email = `newstaff_${suffix}@littlecanada.local`;

    // Reject ADMIN role assignment -> 400
    assert.equal(
      (
        await createStaffPost(
          makeRequest("/api/admin/staff", {
            method: "POST",
            token: adminToken,
            body: {
              name: "Fake Admin",
              email: `fakeadmin_${suffix}@littlecanada.local`,
              password: "Password123",
              confirmPassword: "Password123",
              role: "ADMIN",
            },
          }),
        )
      ).status,
      400,
    );

    // Reject weak password -> 400
    assert.equal(
      (
        await createStaffPost(
          makeRequest("/api/admin/staff", {
            method: "POST",
            token: adminToken,
            body: {
              name: "Weak Pass",
              email: `weak_${suffix}@littlecanada.local`,
              password: "short",
              confirmPassword: "short",
              role: "STAFF",
            },
          }),
        )
      ).status,
      400,
    );

    // Reject password mismatch -> 400
    assert.equal(
      (
        await createStaffPost(
          makeRequest("/api/admin/staff", {
            method: "POST",
            token: adminToken,
            body: {
              name: "Mismatch User",
              email: `mismatch_${suffix}@littlecanada.local`,
              password: "Password123",
              confirmPassword: "Password456",
              role: "STAFF",
            },
          }),
        )
      ).status,
      400,
    );

    // Reject invalid email -> 400
    assert.equal(
      (
        await createStaffPost(
          makeRequest("/api/admin/staff", {
            method: "POST",
            token: adminToken,
            body: {
              name: "Bad Email",
              email: "not-an-email",
              password: "Password123",
              confirmPassword: "Password123",
              role: "STAFF",
            },
          }),
        )
      ).status,
      400,
    );

    // Valid creation -> 201, no passwordHash exposed
    const createdRes = await withMockedSupabaseEnv(mockFetch, () =>
      createStaffPost(
        makeRequest("/api/admin/staff", {
          method: "POST",
          token: adminToken,
          body: {
            name: "Sam Server",
            email,
            password: "Password123",
            confirmPassword: "Password123",
            role: "STAFF",
          },
        }),
      ),
    );
    assert.equal(createdRes.status, 201);
    const createdJson = await createdRes.json();
    const staff = createdJson.data.staff;
    createdUserIds.push(staff.id);
    assert.equal(staff.role, "STAFF");
    assert.equal(staff.isActive, true);
    assert.equal("passwordHash" in staff, false);
    assert.equal("password" in staff, false);

    // Duplicate email -> 409
    assert.equal(
      (
        await createStaffPost(
          makeRequest("/api/admin/staff", {
            method: "POST",
            token: adminToken,
            body: {
              name: "Dup Server",
              email: email.toUpperCase(),
              password: "Password123",
              confirmPassword: "Password123",
              role: "KITCHEN",
            },
          }),
        )
      ).status,
      409,
    );
  });

  it("updates role (revoking stale sessions), deactivates/reactivates, blocks self-deactivation, and resets password", async () => {
    const email = `lifecycle_${suffix}@littlecanada.local`;
    await withMockedSupabaseEnv(mockFetch, async () => {
      const createdRes = await createStaffPost(
        makeRequest("/api/admin/staff", {
          method: "POST",
          token: adminToken,
          body: {
            name: "Alex Worker",
            email,
            password: "OldPassword1",
            confirmPassword: "OldPassword1",
            role: "STAFF",
          },
        }),
      );
      assert.equal(createdRes.status, 201);
      const worker = (await createdRes.json()).data.staff;
      createdUserIds.push(worker.id);

      // Sign worker in -> active session
      const sess1 = await createStaffSession(worker.id, prisma);
      assert.ok(await validateStaffSession(sess1.rawToken, prisma));

      // Promote STAFF -> KITCHEN (must revoke active session)
      const roleRes = await updateStaffPatch(
        makeRequest(`/api/admin/staff/${worker.id}`, {
          method: "PATCH",
          token: adminToken,
          body: { name: "Alex Chef", role: "KITCHEN" },
        }),
        { params: Promise.resolve({ id: worker.id }) },
      );
      assert.equal(roleRes.status, 200);
      assert.equal((await roleRes.json()).data.staff.role, "KITCHEN");
      assert.equal(await validateStaffSession(sess1.rawToken, prisma), null);

      // Self-deactivation blocked -> 400
      assert.equal(
        (
          await setStaffStatusPatch(
            makeRequest(`/api/admin/staff/${adminId}/status`, {
              method: "PATCH",
              token: adminToken,
              body: { isActive: false },
            }),
            { params: Promise.resolve({ id: adminId }) },
          )
        ).status,
        400,
      );

      // Deactivate worker -> revokes session and blocks login
      const sess2 = await createStaffSession(worker.id, prisma);
      const deactivateRes = await setStaffStatusPatch(
        makeRequest(`/api/admin/staff/${worker.id}/status`, {
          method: "PATCH",
          token: adminToken,
          body: { isActive: false },
        }),
        { params: Promise.resolve({ id: worker.id }) },
      );
      assert.equal(deactivateRes.status, 200);
      assert.equal((await deactivateRes.json()).data.staff.isActive, false);
      assert.equal(await validateStaffSession(sess2.rawToken, prisma), null);
      await assert.rejects(
        authenticateStaffCredentials(email, "OldPassword1", prisma),
      );

      // Reactivate worker
      const reactivateRes = await setStaffStatusPatch(
        makeRequest(`/api/admin/staff/${worker.id}/status`, {
          method: "PATCH",
          token: adminToken,
          body: { isActive: true },
        }),
        { params: Promise.resolve({ id: worker.id }) },
      );
      assert.equal(reactivateRes.status, 200);
      assert.equal((await reactivateRes.json()).data.staff.isActive, true);

      // Reset password -> revokes active session; old fails, new succeeds
      const sess3 = await createStaffSession(worker.id, prisma);
      const resetRes = await resetStaffPasswordPost(
        makeRequest(`/api/admin/staff/${worker.id}/reset-password`, {
          method: "POST",
          token: adminToken,
          body: {
            password: "NewPassword9",
            confirmPassword: "NewPassword9",
          },
        }),
        { params: Promise.resolve({ id: worker.id }) },
      );
      assert.equal(resetRes.status, 200);
      assert.equal(await validateStaffSession(sess3.rawToken, prisma), null);
      await assert.rejects(
        authenticateStaffCredentials(email, "OldPassword1", prisma),
      );
      const authed = await authenticateStaffCredentials(
        email,
        "NewPassword9",
        prisma,
      );
      assert.equal(authed.role, "KITCHEN");

      // ADMIN list returns stats and excludes ADMIN rows
      const listRes = await listStaffGet(
        makeRequest(`/api/admin/staff?search=${encodeURIComponent(suffix)}`, {
          token: adminToken,
        }),
      );
      assert.equal(listRes.status, 200);
      const listJson = await listRes.json();
      assert.ok(listJson.data.stats.total >= 2);
      assert.ok(
        listJson.data.items.every(
          (u: { role: string }) => u.role === "STAFF" || u.role === "KITCHEN",
        ),
      );
    });
  });
});
