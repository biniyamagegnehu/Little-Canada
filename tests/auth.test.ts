import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { AppError } from "@/lib/errors/app-error";
import {
  assertRole,
  authenticateStaffCredentials,
  hasRole,
} from "@/features/auth/auth";
import { getSessionCookieOptions } from "@/features/auth/cookies";
import { assertSameOrigin } from "@/features/auth/csrf";
import {
  createLinkedTestUser,
  createMockSupabaseFetch,
  createTestSupabaseAuthUserId,
  createUnlinkedLegacyTestUser,
  MOCK_SUPABASE_CONFIG,
} from "./helpers/auth-test-helpers";
import { staffLoginSchema } from "@/features/auth/schemas";
import {
  createStaffSession,
  generateSessionToken,
  hashSessionToken,
  revokeStaffSessionByToken,
  validateStaffSession,
} from "@/features/auth/session";

describe("Phase 2.1 — Backend Authentication Foundation", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const createdUserIds: string[] = [];

  before(() => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });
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

  it("authenticates linked accounts via Supabase Auth and fails closed for unlinked accounts", async () => {
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const mockUsers = new Map<string, { id: string; password: string }>();
    const linkedUuid = createTestSupabaseAuthUserId();
    const linked = await createLinkedTestUser(prisma, {
      name: "Auth Test Linked",
      email: `auth_linked_${suffix}@littlecanada.local`,
      role: "STAFF",
      isActive: true,
      supabaseAuthUserId: linkedUuid,
    });
    createdUserIds.push(linked.id);
    mockUsers.set(linked.email, { id: linkedUuid, password: "SupabaseSecret!1" });

    const unlinked = await createUnlinkedLegacyTestUser(prisma, {
      name: "Auth Test Unlinked",
      email: `auth_unlinked_${suffix}@littlecanada.local`,
      role: "STAFF",
      isActive: true,
      passwordHash: null as unknown as string,
    });
    createdUserIds.push(unlinked.id);

    const supabaseOpts = {
      config: MOCK_SUPABASE_CONFIG,
      fetchFn: createMockSupabaseFetch({ users: mockUsers }),
    };

    // Valid linked credentials succeed
    const ok = await authenticateStaffCredentials(
      linked.email,
      "SupabaseSecret!1",
      prisma,
      supabaseOpts,
    );
    assert.equal(ok.id, linked.id);
    assert.equal(ok.role, "STAFF");

    // Wrong password rejected
    await assert.rejects(
      () =>
        authenticateStaffCredentials(
          linked.email,
          "WrongPassword!",
          prisma,
          supabaseOpts,
        ),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === "UNAUTHORIZED" &&
        err.statusCode === 401,
    );

    // UUID mismatch rejected
    await assert.rejects(
      () =>
        authenticateStaffCredentials(
          linked.email,
          "SupabaseSecret!1",
          prisma,
          {
            config: MOCK_SUPABASE_CONFIG,
            fetchFn: (async (input: RequestInfo | URL) => {
              const url = typeof input === "string" ? input : input.toString();
              if (url.includes("/token?grant_type=password")) {
                return Response.json({
                  access_token: "mock-ephemeral",
                  user: {
                    id: createTestSupabaseAuthUserId(),
                    email: linked.email,
                  },
                });
              }
              return new Response(null, { status: 204 });
            }) as typeof fetch,
          },
        ),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === "UNAUTHORIZED" &&
        err.statusCode === 401,
    );

    // Unlinked account fails closed (never falls back to Argon2, never calls Supabase)
    await assert.rejects(
      () =>
        authenticateStaffCredentials(unlinked.email, "AnyPassword!", prisma, {
          config: MOCK_SUPABASE_CONFIG,
          fetchFn: (async () => {
            throw new Error("Must not call Supabase for unlinked account");
          }) as typeof fetch,
        }),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === "UNAUTHORIZED" &&
        err.statusCode === 401,
    );
  });

  it("generates unique session tokens and deterministic SHA-256 hashes", () => {
    const tokenA = generateSessionToken();
    const tokenB = generateSessionToken();

    assert.ok(tokenA.length >= 40);
    assert.notEqual(tokenA, tokenB);

    const hashA1 = hashSessionToken(tokenA);
    const hashA2 = hashSessionToken(tokenA);
    assert.equal(hashA1, hashA2);
    assert.equal(hashA1.length, 64);
    assert.notEqual(hashA1, tokenA);
  });

  it("creates, validates, expires, and revokes database-backed staff sessions", async () => {
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const user = await createLinkedTestUser(prisma, {
      name: "Auth Test Staff",
      email: `auth_test_${suffix}@littlecanada.local`,
      role: "STAFF",
      isActive: true,
    });
    createdUserIds.push(user.id);

    // 1. Valid session verification
    const created = await createStaffSession(user.id, prisma);
    const validated = await validateStaffSession(created.rawToken, prisma);
    assert.ok(validated);
    assert.equal(validated.user.id, user.id);
    assert.equal(validated.user.role, "STAFF");
    assert.equal("passwordHash" in validated.user, false);

    // 2. Missing / empty token rejection
    assert.equal(await validateStaffSession("", prisma), null);
    assert.equal(await validateStaffSession("nonexistent-token", prisma), null);

    // 3. Revoked session rejection
    const revoked = await revokeStaffSessionByToken(created.rawToken, prisma);
    assert.equal(revoked, true);
    assert.equal(await validateStaffSession(created.rawToken, prisma), null);

    // 4. Expired session rejection
    const expiredSession = await createStaffSession(user.id, prisma);
    await prisma.staffSession.update({
      where: { id: expiredSession.sessionId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    assert.equal(
      await validateStaffSession(expiredSession.rawToken, prisma),
      null,
    );

    // 5. Inactive user rejection (both session validation and credential login)
    const activeBeforeDeactivate = await createStaffSession(user.id, prisma);
    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: false },
    });
    assert.equal(
      await validateStaffSession(activeBeforeDeactivate.rawToken, prisma),
      null,
    );

    await assert.rejects(
      () => authenticateStaffCredentials(user.email, "StaffSecret!1", prisma),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === "UNAUTHORIZED" &&
        err.statusCode === 401,
    );
  });

  it("authenticates active staff credentials and returns generic errors on invalid credentials", async () => {
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const mockUsers = new Map<string, { id: string; password: string }>();
    const kitchenUuid = createTestSupabaseAuthUserId();

    const user = await createLinkedTestUser(prisma, {
      name: "Kitchen Lead",
      email: `kitchen_${suffix}@littlecanada.local`,
      role: "KITCHEN",
      isActive: true,
      supabaseAuthUserId: kitchenUuid,
    });
    createdUserIds.push(user.id);
    mockUsers.set(user.email, { id: kitchenUuid, password: "KitchenPass!9" });

    const supabaseOpts = {
      config: MOCK_SUPABASE_CONFIG,
      fetchFn: createMockSupabaseFetch({ users: mockUsers }),
    };

    const authed = await authenticateStaffCredentials(
      `  KITCHEN_${suffix}@LittleCanada.Local `,
      "KitchenPass!9",
      prisma,
      supabaseOpts,
    );
    assert.equal(authed.id, user.id);
    assert.equal(authed.role, "KITCHEN");

    await assert.rejects(
      () =>
        authenticateStaffCredentials(
          user.email,
          "WrongPass",
          prisma,
          supabaseOpts,
        ),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === "UNAUTHORIZED" &&
        err.message === "Invalid email or password.",
    );

    await assert.rejects(
      () =>
        authenticateStaffCredentials(
          "missing@littlecanada.local",
          "WrongPass",
          prisma,
          supabaseOpts,
        ),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === "UNAUTHORIZED" &&
        err.message === "Invalid email or password.",
    );
  });

  it("enforces role-based authorization and rejects unauthenticated requests", () => {
    const kitchenUser = {
      id: "u1",
      name: "Cook",
      email: "cook@littlecanada.local",
      role: "KITCHEN" as const,
      isActive: true,
    };

    assert.equal(hasRole(kitchenUser, ["KITCHEN", "ADMIN"]), true);
    assert.equal(hasRole(kitchenUser, ["ADMIN"]), false);

    const allowed = assertRole(kitchenUser, ["KITCHEN", "ADMIN"]);
    assert.equal(allowed.id, "u1");

    assert.throws(
      () => assertRole(kitchenUser, ["ADMIN"]),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === "FORBIDDEN" &&
        err.statusCode === 403,
    );

    assert.throws(
      () => assertRole(null, ["STAFF"]),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === "UNAUTHORIZED" &&
        err.statusCode === 401,
    );
  });

  it("validates login input schemas, cookie options, and same-origin CSRF checks", () => {
    const parsed = staffLoginSchema.parse({
      email: "  Admin@LittleCanada.CA ",
      password: "any-existing-password",
    });
    assert.equal(parsed.email, "admin@littlecanada.ca");
    assert.equal(parsed.password, "any-existing-password");

    assert.equal(
      staffLoginSchema.safeParse({ email: "not-an-email", password: "x" })
        .success,
      false,
    );

    const cookieOpts = getSessionCookieOptions();
    assert.equal(cookieOpts.httpOnly, true);
    assert.equal(cookieOpts.sameSite, "lax");
    assert.equal(cookieOpts.path, "/");

    // Same-origin POST succeeds; cross-origin POST is rejected
    assert.doesNotThrow(() =>
      assertSameOrigin(
        new Request("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            host: "localhost:3000",
          },
        }),
      ),
    );

    assert.throws(
      () =>
        assertSameOrigin(
          new Request("http://localhost:3000/api/auth/login", {
            method: "POST",
            headers: {
              origin: "https://evil.example",
              host: "localhost:3000",
            },
          }),
        ),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === "FORBIDDEN" &&
        err.statusCode === 403,
    );
  });
});
