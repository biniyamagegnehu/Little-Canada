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
  createTestSupabaseAuthUserId,
  withMockedSupabaseEnv,
} from "./helpers/auth-test-helpers";
import {
  validateStaffSession,
} from "@/features/auth/session";
import { GET as accountGet } from "@/app/api/admin/account/route";
import { PATCH as emailPatch } from "@/app/api/admin/account/email/route";
import { POST as passwordPost } from "@/app/api/admin/account/password/route";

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

describe("Phase 16 — ADMIN Personal Account Settings", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const mockUsers = new Map<string, { id: string; password: string }>();
  const mockFetch = createMockSupabaseFetch({ users: mockUsers });
  let adminId = "";
  let adminEmail = "";
  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";
  let otherEmail = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const createRoleUser = async (role: UserRole, label = role.toLowerCase()) => {
      const email = `acct_${label}_${suffix}@littlecanada.local`;
      const uuid = createTestSupabaseAuthUserId();
      const { user, session } = await createLinkedTestUserWithSession(prisma, {
        name: `Acct ${label}`,
        email,
        role,
        isActive: true,
        supabaseAuthUserId: uuid,
      });
      createdUserIds.push(user.id);
      mockUsers.set(email, { id: uuid, password: "AccountSeed#2026" });
      return { user, email, token: session.rawToken };
    };

    const admin = await createRoleUser("ADMIN");
    adminId = admin.user.id;
    adminEmail = admin.email;
    adminToken = admin.token;

    const staff = await createRoleUser("STAFF");
    staffToken = staff.token;
    otherEmail = staff.email;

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

  it("enforces authentication and ADMIN-only access on account settings endpoints", async () => {
    // Unauth -> 401
    assert.equal(
      (await accountGet(makeRequest("/api/admin/account"))).status,
      401,
    );
    assert.equal(
      (
        await emailPatch(
          makeRequest("/api/admin/account/email", {
            method: "PATCH",
            body: {},
          }),
        )
      ).status,
      401,
    );
    assert.equal(
      (
        await passwordPost(
          makeRequest("/api/admin/account/password", {
            method: "POST",
            body: {},
          }),
        )
      ).status,
      401,
    );

    // STAFF & KITCHEN -> 403
    for (const token of [staffToken, kitchenToken]) {
      assert.equal(
        (await accountGet(makeRequest("/api/admin/account", { token }))).status,
        403,
      );
      assert.equal(
        (
          await emailPatch(
            makeRequest("/api/admin/account/email", {
              method: "PATCH",
              token,
              body: {
                currentPassword: "AccountSeed#2026",
                newEmail: `hack_${suffix}@littlecanada.local`,
                confirmNewEmail: `hack_${suffix}@littlecanada.local`,
              },
            }),
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await passwordPost(
            makeRequest("/api/admin/account/password", {
              method: "POST",
              token,
              body: {
                currentPassword: "AccountSeed#2026",
                newPassword: "NewPassword9",
                confirmNewPassword: "NewPassword9",
              },
            }),
          )
        ).status,
        403,
      );
    }

    // ADMIN -> 200 and omits passwordHash
    const meRes = await accountGet(
      makeRequest("/api/admin/account", { token: adminToken }),
    );
    assert.equal(meRes.status, 200);
    const me = (await meRes.json()).data.account;
    assert.equal(me.id, adminId);
    assert.equal(me.email, adminEmail);
    assert.equal(me.role, "ADMIN");
    assert.equal("passwordHash" in me, false);
  });

  it("validates and updates own email, rejects wrong password/duplicate/mismatch, and ignores spoofed userId", async () => {
    const newAdminEmail = `admin_updated_${suffix}@littlecanada.local`;

    await withMockedSupabaseEnv(mockFetch, async () => {
      // Wrong password -> 401
      assert.equal(
        (
          await emailPatch(
            makeRequest("/api/admin/account/email", {
              method: "PATCH",
              token: adminToken,
              body: {
                currentPassword: "WrongPassword1",
                newEmail: newAdminEmail,
                confirmNewEmail: newAdminEmail,
              },
            }),
          )
        ).status,
        401,
      );

      // Mismatched confirmation -> 400
      assert.equal(
        (
          await emailPatch(
            makeRequest("/api/admin/account/email", {
              method: "PATCH",
              token: adminToken,
              body: {
                currentPassword: "AccountSeed#2026",
                newEmail: newAdminEmail,
                confirmNewEmail: `other_${suffix}@littlecanada.local`,
              },
            }),
          )
        ).status,
        400,
      );

      // Duplicate email -> 409
      assert.equal(
        (
          await emailPatch(
            makeRequest("/api/admin/account/email", {
              method: "PATCH",
              token: adminToken,
              body: {
                currentPassword: "AccountSeed#2026",
                newEmail: otherEmail,
                confirmNewEmail: otherEmail,
              },
            }),
          )
        ).status,
        409,
      );

      // Valid update (with spoofed userId ignored) -> updates ONLY session owner
      const okRes = await emailPatch(
        makeRequest("/api/admin/account/email", {
          method: "PATCH",
          token: adminToken,
          body: {
            userId: "someone-else-id",
            currentPassword: "AccountSeed#2026",
            newEmail: newAdminEmail,
            confirmNewEmail: newAdminEmail,
          },
        }),
      );
      assert.equal(okRes.status, 200);
      const updated = (await okRes.json()).data.account;
      assert.equal(updated.id, adminId);
      assert.equal(updated.email, newAdminEmail);
      adminEmail = newAdminEmail;

      // Can authenticate with the new email
      const authed = await authenticateStaffCredentials(
        adminEmail,
        "AccountSeed#2026",
        prisma,
      );
      assert.equal(authed.id, adminId);
    });
  });

  it("validates and changes own password via Supabase Auth and revokes all active sessions", async () => {
    await withMockedSupabaseEnv(mockFetch, async () => {
      // Wrong current password -> 401
      assert.equal(
        (
          await passwordPost(
            makeRequest("/api/admin/account/password", {
              method: "POST",
              token: adminToken,
              body: {
                currentPassword: "WrongPassword1",
                newPassword: "NewStrongPassword9",
                confirmNewPassword: "NewStrongPassword9",
              },
            }),
          )
        ).status,
        401,
      );

      // Weak password -> 400
      assert.equal(
        (
          await passwordPost(
            makeRequest("/api/admin/account/password", {
              method: "POST",
              token: adminToken,
              body: {
                currentPassword: "AccountSeed#2026",
                newPassword: "short",
                confirmNewPassword: "short",
              },
            }),
          )
        ).status,
        400,
      );

      // Mismatch -> 400
      assert.equal(
        (
          await passwordPost(
            makeRequest("/api/admin/account/password", {
              method: "POST",
              token: adminToken,
              body: {
                currentPassword: "AccountSeed#2026",
                newPassword: "NewStrongPassword9",
                confirmNewPassword: "DifferentPassword9",
              },
            }),
          )
        ).status,
        400,
      );

      // Valid password change -> 200, revokes active sessions
      const okRes = await passwordPost(
        makeRequest("/api/admin/account/password", {
          method: "POST",
          token: adminToken,
          body: {
            currentPassword: "AccountSeed#2026",
            newPassword: "NewStrongPassword9",
            confirmNewPassword: "NewStrongPassword9",
          },
        }),
      );
      assert.equal(okRes.status, 200);
      const json = await okRes.json();
      assert.equal(json.data.changed, true);
      assert.ok(json.data.revokedSessions >= 1);

      // Old session revoked
      assert.equal(await validateStaffSession(adminToken, prisma), null);

      // Old password rejected, new password accepted
      await assert.rejects(
        authenticateStaffCredentials(adminEmail, "AccountSeed#2026", prisma),
      );
      const authed = await authenticateStaffCredentials(
        adminEmail,
        "NewStrongPassword9",
        prisma,
      );
      assert.equal(authed.id, adminId);
    });
  });
});
