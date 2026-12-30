import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { authenticateStaffCredentials } from "@/features/auth/auth";
import {
  createLinkedTestUser,
  createUnlinkedLegacyTestUser,
} from "./helpers/auth-test-helpers";
import {
  completeAdminPasswordReset,
  hashResetToken,
} from "@/features/auth/password-reset";
import {
  createStaffSession,
  validateStaffSession,
} from "@/features/auth/session";
import type { SupabaseAuthConfig } from "@/features/auth/supabase-auth";
import {
  createAdminStaff,
  resetAdminStaffPassword,
  setAdminStaffStatus,
  updateAdminStaff,
} from "@/features/staff-management/service";
import {
  changeAccountEmail,
  changeAccountPassword,
} from "@/features/account-settings/service";

const MOCK_CONFIG: SupabaseAuthConfig = {
  url: "https://mock-stage-c.supabase.co",
  anonKey: "sb_publishable_mock_key",
  serviceRoleKey: "sb_secret_mock_key",
};

function makeMockFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    return handler(url, init);
  }) as typeof fetch;
}

describe("Phase 22.10 — Stage C: Supabase Auth Flow Integration", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  let actorAdminId = "";
  let linkedAdminId = "";
  let linkedAdminEmail = "";
  const linkedAdminUuid = `00000000-0000-4000-8000-${Date.now().toString().slice(-12)}`;
  let legacyStaffEmail = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const actor = await createLinkedTestUser(prisma, {
      name: "Stage C Actor",
      email: `p2210_actor_${suffix}@littlecanada.local`,
      role: "ADMIN",
      isActive: true,
    });
    actorAdminId = actor.id;
    createdUserIds.push(actor.id);

    const linkedAdmin = await createLinkedTestUser(prisma, {
      supabaseAuthUserId: linkedAdminUuid,
      name: "Stage C Linked Admin",
      email: `p2210_linked_${suffix}@littlecanada.local`,
      role: "ADMIN",
      isActive: true,
    });
    linkedAdminId = linkedAdmin.id;
    linkedAdminEmail = linkedAdmin.email;
    createdUserIds.push(linkedAdmin.id);

    const legacyStaff = await createUnlinkedLegacyTestUser(prisma, {
      name: "Stage C Unlinked Staff",
      email: `p2210_legacy_${suffix}@littlecanada.local`,
      passwordHash: "retained-historical-hash-not-used",
      role: "STAFF",
      isActive: true,
    });
    legacyStaffEmail = legacyStaff.email;
    createdUserIds.push(legacyStaff.id);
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

  it("authenticates linked accounts via Supabase (never falling back to Argon2) and legacy accounts via Argon2", async () => {
    // Linked account valid password
    const okLinked = await authenticateStaffCredentials(
      linkedAdminEmail,
      "SupabasePass#1",
      prisma,
      {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch((url) => {
          if (url.includes("/token?grant_type=password")) {
            return Response.json({
              access_token: "tmp-tok",
              user: { id: linkedAdminUuid, email: linkedAdminEmail },
            });
          }
          return new Response(null, { status: 204 });
        }),
      },
    );
    assert.equal(okLinked.id, linkedAdminId);

    // Linked account wrong Supabase password -> must NOT fall back to LegacyPass#2026
    await assert.rejects(
      authenticateStaffCredentials(linkedAdminEmail, "LegacyPass#2026", prisma, {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => new Response("bad", { status: 400 })),
      }),
      /Invalid email or password/,
    );

    // Linked account UUID mismatch -> rejected
    await assert.rejects(
      authenticateStaffCredentials(linkedAdminEmail, "SupabasePass#1", prisma, {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch((url) => {
          if (url.includes("/token?grant_type=password")) {
            return Response.json({
              access_token: "tmp-tok",
              user: {
                id: "99999999-9999-4999-8999-999999999999",
                email: linkedAdminEmail,
              },
            });
          }
          return new Response(null, { status: 204 });
        }),
      }),
      /Invalid email or password/,
    );

    // Unlinked account fails closed (never falls back to Argon2, never calls Supabase)
    await assert.rejects(
      authenticateStaffCredentials(legacyStaffEmail, "LegacyPass#2026", prisma, {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => {
          throw new Error("Should not call Supabase for unlinked account");
        }),
      }),
      /Invalid email or password/,
    );
  });

  it("creates staff in Supabase with null passwordHash and compensates on DB failure", async () => {
    const newUuid = `11111111-1111-4111-8111-${Date.now().toString().slice(-12)}`;
    const newEmail = `p2210_created_${suffix}@littlecanada.local`;

    const created = await createAdminStaff(
      {
        name: "Created Staff",
        email: newEmail,
        password: "NewStaffPassword#1",
        confirmPassword: "NewStaffPassword#1",
        role: "STAFF",
      },
      actorAdminId,
      prisma,
      {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() =>
          Response.json({ id: newUuid, email: newEmail }),
        ),
      },
    );
    createdUserIds.push(created.id);

    const dbUser = await prisma.user.findUnique({ where: { id: created.id } });
    assert.equal(dbUser?.supabaseAuthUserId, newUuid);
    assert.equal(dbUser?.passwordHash, null);

    // Role change stays strictly in PostgreSQL (zero Supabase calls)
    const activeSess = await createStaffSession(created.id, prisma);
    const updatedRole = await updateAdminStaff(
      created.id,
      { role: "KITCHEN" },
      actorAdminId,
      prisma,
      {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => {
          throw new Error("Role-only change must not call Supabase");
        }),
      },
    );
    assert.equal(updatedRole.role, "KITCHEN");
    assert.equal(await validateStaffSession(activeSess.rawToken, prisma), null);

    // Deactivation blocks PG even if Supabase ban fails
    const sess2 = await createStaffSession(created.id, prisma);
    const deactRes = await setAdminStaffStatus(
      created.id,
      false,
      actorAdminId,
      prisma,
      {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => new Response("err", { status: 500 })),
      },
    );
    assert.equal(deactRes.staff.isActive, false);
    assert.equal(await validateStaffSession(sess2.rawToken, prisma), null);

    // Reactivation when Supabase unban fails -> MUST keep PostgreSQL isActive=false
    await assert.rejects(
      setAdminStaffStatus(created.id, true, actorAdminId, prisma, {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => new Response("err", { status: 500 })),
      }),
    );
    const stillInactiveAfterFail = await prisma.user.findUnique({
      where: { id: created.id },
      select: { isActive: true },
    });
    assert.equal(stillInactiveAfterFail?.isActive, false);

    // Reactivation when Supabase unban times out -> MUST keep PostgreSQL isActive=false
    await assert.rejects(
      setAdminStaffStatus(created.id, true, actorAdminId, prisma, {
        config: MOCK_CONFIG,
        timeoutMs: 15,
        fetchFn: makeMockFetch(
          (_url, init) =>
            new Promise<Response>((_res, rej) => {
              init?.signal?.addEventListener("abort", () => {
                const e = new Error("aborted");
                e.name = "AbortError";
                rej(e);
              });
            }),
        ),
      }),
      /timed out/,
    );
    const stillInactiveAfterTimeout = await prisma.user.findUnique({
      where: { id: created.id },
      select: { isActive: true },
    });
    assert.equal(stillInactiveAfterTimeout?.isActive, false);

    // Reactivation succeeds only when Supabase unban succeeds
    const reactivated = await setAdminStaffStatus(
      created.id,
      true,
      actorAdminId,
      prisma,
      {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() =>
          Response.json({ id: newUuid, email: newEmail }),
        ),
      },
    );
    assert.equal(reactivated.staff.isActive, true);

    // Staff password reset calls Supabase Admin API and revokes sessions
    const sess3 = await createStaffSession(created.id, prisma);
    let sawPut = false;
    await resetAdminStaffPassword(
      created.id,
      "ResetStaffPass#2",
      actorAdminId,
      prisma,
      {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch((url, init) => {
          if (init?.method === "PUT" && url.includes(newUuid)) {
            sawPut = true;
            return Response.json({ id: newUuid, email: newEmail });
          }
          throw new Error(`Unexpected call: ${url}`);
        }),
      },
    );
    assert.equal(sawPut, true);
    assert.equal(await validateStaffSession(sess3.rawToken, prisma), null);

    // Compensating delete when Supabase succeeds but DB fails (e.g. invalid actor FK)
    let deletedOrphan = false;
    await assert.rejects(
      createAdminStaff(
        {
          name: "Orphan Test",
          email: `p2210_orphan_${suffix}@littlecanada.local`,
          password: "OrphanPassword#1",
          confirmPassword: "OrphanPassword#1",
          role: "STAFF",
        },
        "nonexistent-actor-id",
        prisma,
        {
          config: MOCK_CONFIG,
          fetchFn: makeMockFetch((url, init) => {
            if (init?.method === "POST") {
              return Response.json({
                id: "22222222-2222-4222-8222-222222222222",
                email: `p2210_orphan_${suffix}@littlecanada.local`,
              });
            }
            if (init?.method === "DELETE" && url.includes("22222222")) {
              deletedOrphan = true;
              return new Response(null, { status: 200 });
            }
            throw new Error(`Unexpected call: ${url}`);
          }),
        },
      ),
    );
    assert.equal(deletedOrphan, true);
  });

  it("handles linked account password/email change and password reset timeout safety", async () => {
    const sess = await createStaffSession(linkedAdminId, prisma);
    const pwRes = await changeAccountPassword(
      linkedAdminId,
      {
        currentPassword: "OldSupabasePass#1",
        newPassword: "NewSupabasePass#2",
        confirmNewPassword: "NewSupabasePass#2",
      },
      prisma,
      {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch((url, init) => {
          if (url.includes("/token?grant_type=password")) {
            return Response.json({
              access_token: "tmp-tok",
              user: { id: linkedAdminUuid, email: linkedAdminEmail },
            });
          }
          if (url.includes("/logout?scope=local")) {
            return new Response(null, { status: 204 });
          }
          if (init?.method === "PUT" && url.includes(linkedAdminUuid)) {
            return Response.json({ id: linkedAdminUuid, email: linkedAdminEmail });
          }
          throw new Error(`Unexpected call: ${url}`);
        }),
      },
    );
    assert.equal(pwRes.changed, true);
    assert.equal(await validateStaffSession(sess.rawToken, prisma), null);

    // Linked email change conflict does NOT call Supabase PUT
    await assert.rejects(
      changeAccountEmail(
        linkedAdminId,
        {
          currentPassword: "NewSupabasePass#2",
          newEmail: legacyStaffEmail,
          confirmNewEmail: legacyStaffEmail,
        },
        prisma,
        {
          config: MOCK_CONFIG,
          fetchFn: makeMockFetch((url, init) => {
            if (url.includes("/token?grant_type=password")) {
              return Response.json({
                access_token: "tmp-tok",
                user: { id: linkedAdminUuid, email: linkedAdminEmail },
              });
            }
            if (url.includes("/logout?scope=local")) {
              return new Response(null, { status: 204 });
            }
            if (init?.method === "PUT") {
              throw new Error("Should not call PUT on duplicate email");
            }
            throw new Error(`Unexpected call: ${url}`);
          }),
        },
      ),
      /already exists/,
    );

    // Linked password reset: definite 500 releases token; timeout keeps token claimed
    const rawTok500 = `p2210_tok500_${suffix}`;
    const tok500 = await prisma.passwordResetToken.create({
      data: {
        userId: linkedAdminId,
        tokenHash: hashResetToken(rawTok500),
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    await assert.rejects(
      completeAdminPasswordReset(rawTok500, "ResetPass#3", prisma, {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => new Response("err", { status: 500 })),
      }),
    );
    const released = await prisma.passwordResetToken.findUnique({
      where: { id: tok500.id },
    });
    assert.equal(released?.usedAt, null);

    const rawTokTimeout = `p2210_tokto_${suffix}`;
    const tokTimeout = await prisma.passwordResetToken.create({
      data: {
        userId: linkedAdminId,
        tokenHash: hashResetToken(rawTokTimeout),
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    await assert.rejects(
      completeAdminPasswordReset(rawTokTimeout, "ResetPass#4", prisma, {
        config: MOCK_CONFIG,
        timeoutMs: 15,
        fetchFn: makeMockFetch(
          (_url, init) =>
            new Promise<Response>((_res, rej) => {
              init?.signal?.addEventListener("abort", () => {
                const e = new Error("aborted");
                e.name = "AbortError";
                rej(e);
              });
            }),
        ),
      }),
      /timed out/,
    );
    const keptClaimed = await prisma.passwordResetToken.findUnique({
      where: { id: tokTimeout.id },
    });
    assert.ok(keptClaimed?.usedAt !== null);

    // Linked password reset success
    const rawTokOk = `p2210_tokok_${suffix}`;
    await prisma.passwordResetToken.create({
      data: {
        userId: linkedAdminId,
        tokenHash: hashResetToken(rawTokOk),
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    const sessReset = await createStaffSession(linkedAdminId, prisma);
    const done = await completeAdminPasswordReset(rawTokOk, "ResetPass#5", prisma, {
      config: MOCK_CONFIG,
      fetchFn: makeMockFetch(() =>
        Response.json({ id: linkedAdminUuid, email: linkedAdminEmail }),
      ),
    });
    assert.equal(done.reset, true);
    assert.equal(await validateStaffSession(sessReset.rawToken, prisma), null);
  });

  it("handles PG failure after successful unban and staff-creation failure/compensation paths", async () => {
    const warnings: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(" "));
    };

    try {
      const inactiveUser = {
        id: "mock-user-reactivate",
        supabaseAuthUserId: "33333333-3333-4333-8333-333333333333",
        name: "Inactive Mock",
        email: "inactive@mock.test",
        role: "STAFF" as const,
        isActive: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // 1. Reactivation: Supabase unban succeeds, PG update fails
      let unbanCalled = false;
      const mockPrismaReactivateFail = {
        user: {
          findUnique: async () => inactiveUser,
          update: async () => {
            throw new Error("Simulated DB write failure");
          },
        },
        auditLog: {
          create: async () => {
            throw new Error("AuditLog should not run when PG update fails");
          },
        },
      } as unknown as PrismaClient;

      await assert.rejects(
        setAdminStaffStatus(
          inactiveUser.id,
          true,
          actorAdminId,
          mockPrismaReactivateFail,
          {
            config: MOCK_CONFIG,
            fetchFn: makeMockFetch((url, init) => {
              if (init?.method === "PUT" && url.includes(inactiveUser.supabaseAuthUserId)) {
                unbanCalled = true;
                return Response.json({
                  id: inactiveUser.supabaseAuthUserId,
                  email: inactiveUser.email,
                });
              }
              throw new Error(`Unexpected call: ${url}`);
            }),
          },
        ),
        /Simulated DB write failure/,
      );
      assert.equal(unbanCalled, true);
      assert.equal(inactiveUser.isActive, false);
      assert.ok(
        warnings.some((w) => w.includes("Supabase unban succeeded")),
      );
      assert.ok(
        warnings.every(
          (w) =>
            !w.includes(MOCK_CONFIG.serviceRoleKey) &&
            !w.includes(MOCK_CONFIG.anonKey),
        ),
      );

      // 2. Staff creation A: Supabase creation failure -> PG create NEVER attempted
      let pgCreateAttempted = false;
      const mockPrismaNoCreate = {
        user: {
          findUnique: async () => null,
          create: async () => {
            pgCreateAttempted = true;
            throw new Error("Should never be called");
          },
        },
      } as unknown as PrismaClient;

      await assert.rejects(
        createAdminStaff(
          {
            name: "Supa Fail",
            email: "supafail@mock.test",
            password: "SecretPassword#1",
            confirmPassword: "SecretPassword#1",
            role: "STAFF",
          },
          actorAdminId,
          mockPrismaNoCreate,
          {
            config: MOCK_CONFIG,
            fetchFn: makeMockFetch(() => new Response("err", { status: 500 })),
          },
        ),
      );
      assert.equal(pgCreateAttempted, false);

      // 3. Staff creation B & C: PG creation fails -> compensating delete succeeds / fails
      warnings.length = 0;
      const orphanUuid = "44444444-4444-4444-8444-444444444444";
      const mockPrismaCreateFail = {
        user: {
          findUnique: async () => null,
          create: async () => {
            throw new Error("Simulated PG create failure");
          },
        },
      } as unknown as PrismaClient;

      let compDeleteCalls = 0;
      await assert.rejects(
        createAdminStaff(
          {
            name: "Comp OK",
            email: "compok@mock.test",
            password: "SecretPassword#2",
            confirmPassword: "SecretPassword#2",
            role: "STAFF",
          },
          actorAdminId,
          mockPrismaCreateFail,
          {
            config: MOCK_CONFIG,
            fetchFn: makeMockFetch((url, init) => {
              if (init?.method === "POST") {
                return Response.json({ id: orphanUuid, email: "compok@mock.test" });
              }
              if (init?.method === "DELETE" && url.includes(orphanUuid)) {
                compDeleteCalls += 1;
                return new Response(null, { status: 200 });
              }
              throw new Error(`Unexpected call: ${url}`);
            }),
          },
        ),
        /Simulated PG create failure/,
      );
      assert.equal(compDeleteCalls, 1);

      // C: Compensating delete fails -> safe reconciliation warning logged without secrets
      await assert.rejects(
        createAdminStaff(
          {
            name: "Comp Fail",
            email: "compfail@mock.test",
            password: "SecretPassword#3",
            confirmPassword: "SecretPassword#3",
            role: "STAFF",
          },
          actorAdminId,
          mockPrismaCreateFail,
          {
            config: MOCK_CONFIG,
            fetchFn: makeMockFetch((url, init) => {
              if (init?.method === "POST") {
                return Response.json({ id: orphanUuid, email: "compfail@mock.test" });
              }
              if (init?.method === "DELETE") {
                return new Response("raw-provider-boom", { status: 503 });
              }
              throw new Error(`Unexpected call: ${url}`);
            }),
          },
        ),
        /Simulated PG create failure/,
      );
      assert.ok(
        warnings.some((w) => w.includes("Compensating delete failed") && w.includes(orphanUuid)),
      );
      assert.ok(
        warnings.every(
          (w) =>
            !w.includes("SecretPassword#3") &&
            !w.includes("raw-provider-boom") &&
            !w.includes(MOCK_CONFIG.serviceRoleKey),
        ),
      );
    } finally {
      console.warn = origWarn;
    }
  });
});
