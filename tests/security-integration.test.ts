import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { AppError } from "@/lib/errors/app-error";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { requireRequestRole } from "@/features/auth/auth";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
} from "@/features/auth/cookies";
import { assertSameOrigin } from "@/features/auth/csrf";
import {
  createLinkedTestUser,
  createMockSupabaseFetch,
  createTestSupabaseAuthUserId,
  withMockedSupabaseEnv,
} from "./helpers/auth-test-helpers";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { hashSessionToken } from "@/features/auth/session";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";

function makePost(
  path: string,
  body: string,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
      host: "localhost:3000",
      ...headers,
    },
    body,
  });
}

describe("Phase 2.4 — Backend Security & HTTP Integration Tests", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const createdUserIds: string[] = [];
  const mockUsers = new Map<string, { id: string; password: string }>();
  const mockFetch = createMockSupabaseFetch({ users: mockUsers });
  const password = "SecurityAudit#2026!";

  const users: Record<"ADMIN" | "STAFF" | "KITCHEN" | "INACTIVE", string> = {
    ADMIN: "",
    STAFF: "",
    KITCHEN: "",
    INACTIVE: "",
  };

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    for (const [key, role, isActive] of [
      ["ADMIN", "ADMIN", true],
      ["STAFF", "STAFF", true],
      ["KITCHEN", "KITCHEN", true],
      ["INACTIVE", "STAFF", false],
    ] as const) {
      const uuid = createTestSupabaseAuthUserId();
      const created = await createLinkedTestUser(prisma, {
        name: `Sec ${key}`,
        email: `sec_${key.toLowerCase()}_${suffix}@littlecanada.local`,
        role,
        isActive,
        supabaseAuthUserId: uuid,
      });
      createdUserIds.push(created.id);
      users[key] = created.email;
      mockUsers.set(created.email, { id: uuid, password });
    }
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

  it("enforces CSRF origin and rejects forged X-Forwarded-Host, missing, or invalid origins", () => {
    // Safe methods pass without Origin
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      assert.doesNotThrow(() =>
        assertSameOrigin(
          new Request("http://localhost:3000/api/auth/me", { method }),
        ),
      );
    }

    // State-changing methods pass on same-origin
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      assert.doesNotThrow(() =>
        assertSameOrigin(
          new Request("http://localhost:3000/api/auth/login", {
            method,
            headers: {
              origin: "http://localhost:3000",
              host: "localhost:3000",
            },
          }),
        ),
      );
    }

    // Missing Origin -> 403
    assert.throws(
      () =>
        assertSameOrigin(
          new Request("http://localhost:3000/api/auth/login", {
            method: "POST",
            headers: { host: "localhost:3000" },
          }),
        ),
      (e: unknown) => e instanceof AppError && e.statusCode === 403,
    );

    // Invalid Origin URL -> 403
    assert.throws(
      () =>
        assertSameOrigin(
          new Request("http://localhost:3000/api/auth/login", {
            method: "POST",
            headers: { origin: "not-a-valid-url", host: "localhost:3000" },
          }),
        ),
      (e: unknown) => e instanceof AppError && e.statusCode === 403,
    );

    // Unexpected Host header -> 403
    assert.throws(
      () =>
        assertSameOrigin(
          new Request("http://localhost:3000/api/auth/login", {
            method: "POST",
            headers: {
              origin: "http://localhost:3000",
              host: "unexpected.example",
            },
          }),
        ),
      (e: unknown) => e instanceof AppError && e.statusCode === 403,
    );

    // Forged X-Forwarded-Host matching forged Origin -> 403
    assert.throws(
      () =>
        assertSameOrigin(
          new Request("http://localhost:3000/api/auth/login", {
            method: "POST",
            headers: {
              origin: "https://evil.example",
              host: "localhost:3000",
              "x-forwarded-host": "evil.example",
            },
          }),
        ),
      (e: unknown) => e instanceof AppError && e.statusCode === 403,
    );
  });

  it("Flow A & B: handles valid login, cookie/DB expiry match, and safe invalid-login responses", async () => {
    // Flow B: invalid password, unknown email, malformed JSON -> no cookie set
    for (const [body, expectedStatus] of [
      [JSON.stringify({ email: users.STAFF, password: "Wrong!" }), 401],
      [JSON.stringify({ email: "nobody@littlecanada.local", password }), 401],
      ["{malformed-json", 400],
    ] as const) {
      const res = await withMockedSupabaseEnv(mockFetch, () =>
        loginPost(makePost("/api/auth/login", body)),
      );
      assert.equal(res.status, expectedStatus);
      assert.equal(res.headers.get("set-cookie"), null);
      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal("stack" in json.error, false);
    }

    // Flow A: valid login
    const loginRes = await withMockedSupabaseEnv(mockFetch, () =>
      loginPost(
        makePost(
          "/api/auth/login",
          JSON.stringify({ email: users.STAFF, password }),
        ),
      ),
    );
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.headers.get("cache-control")?.includes("no-store"));

    const cookie = loginRes.cookies.get(SESSION_COOKIE_NAME);
    assert.ok(cookie?.value);
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.sameSite, "lax");
    assert.equal(cookie.path, "/");
    assert.equal(cookie.maxAge, SESSION_TTL_SECONDS);

    // Confirm cookie expires matches DB StaffSession.expiresAt
    const dbSession = await prisma.staffSession.findUniqueOrThrow({
      where: { tokenHash: hashSessionToken(cookie.value) },
    });
    assert.notEqual(dbSession.tokenHash, cookie.value);
    assert.ok(
      Math.abs(
        dbSession.expiresAt.getTime() -
          (cookie.expires instanceof Date ? cookie.expires.getTime() : 0),
      ) < 5_000,
    );

    const meRes = await meGet(
      new NextRequest("http://localhost:3000/api/auth/me", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${cookie.value}` },
      }),
    );
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.data.user.email, users.STAFF);
    assert.equal("passwordHash" in meJson.data.user, false);
    assert.equal("rawToken" in meJson.data, false);
  });

  it("Flow C & E: supports multiple simultaneous sessions and isolates single-session revocation", async () => {
    const login1 = await withMockedSupabaseEnv(mockFetch, () =>
      loginPost(
        makePost(
          "/api/auth/login",
          JSON.stringify({ email: users.ADMIN, password }),
        ),
      ),
    );
    const login2 = await withMockedSupabaseEnv(mockFetch, () =>
      loginPost(
        makePost(
          "/api/auth/login",
          JSON.stringify({ email: users.ADMIN, password }),
        ),
      ),
    );

    const token1 = login1.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
    const token2 = login2.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
    assert.ok(token1 && token2 && token1 !== token2);

    // Logout Session 1
    const logout1 = await logoutPost(
      makePost("/api/auth/logout", "", {
        cookie: `${SESSION_COOKIE_NAME}=${token1}`,
      }),
    );
    assert.equal(logout1.status, 200);
    assert.ok(logout1.headers.get("cache-control")?.includes("no-store"));
    assert.equal(logout1.cookies.get(SESSION_COOKIE_NAME)?.value, "");

    // Session 1 is now invalid (401), while Session 2 remains valid (200)
    const me1 = await meGet(
      new NextRequest("http://localhost:3000/api/auth/me", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token1}` },
      }),
    );
    assert.equal(me1.status, 401);

    const me2 = await meGet(
      new NextRequest("http://localhost:3000/api/auth/me", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token2}` },
      }),
    );
    assert.equal(me2.status, 200);

    // Unknown token -> 401
    const meUnknown = await meGet(
      new NextRequest("http://localhost:3000/api/auth/me", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=unknown_token_value` },
      }),
    );
    assert.equal(meUnknown.status, 401);
  });

  it("Flow D: authenticates ADMIN/STAFF/KITCHEN via HTTP and blocks role spoofing", async () => {
    const tokens: Record<string, string> = {};
    for (const role of ["ADMIN", "STAFF", "KITCHEN"] as const) {
      const res = await withMockedSupabaseEnv(mockFetch, () =>
        loginPost(
          makePost(
            "/api/auth/login",
            JSON.stringify({ email: users[role], password }),
          ),
        ),
      );
      assert.equal(res.status, 200);
      tokens[role] = res.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
    }

    const callProtected = async (
      allowed: readonly UserRole[],
      token: string,
    ) => {
      const req = new NextRequest(
        "http://localhost:3000/api/protected?role=ADMIN",
        {
          method: "POST",
          headers: {
            cookie: `${SESSION_COOKIE_NAME}=${token}`,
            "x-user-role": "ADMIN",
            "x-role": "ADMIN",
          },
          body: JSON.stringify({ role: "ADMIN" }),
        },
      );
      try {
        const user = await requireRequestRole(req, allowed, prisma);
        return jsonSuccess({ role: user.role }, 200);
      } catch (error) {
        return handleApiError(error);
      }
    };

    // ADMIN allowed everywhere
    assert.equal(
      (await callProtected(ROLE_POLICIES.STAFF_MANAGEMENT, tokens.ADMIN))
        .status,
      200,
    );
    // STAFF forbidden on ADMIN-only even with spoofed headers/query/body
    assert.equal(
      (await callProtected(ROLE_POLICIES.STAFF_MANAGEMENT, tokens.STAFF))
        .status,
      403,
    );
    // KITCHEN forbidden on payments even with spoofed headers/query/body
    assert.equal(
      (await callProtected(ROLE_POLICIES.PAYMENTS_AND_CLOSING, tokens.KITCHEN))
        .status,
      403,
    );
    // KITCHEN allowed on kitchen operations
    assert.equal(
      (await callProtected(ROLE_POLICIES.KITCHEN_OPERATIONS, tokens.KITCHEN))
        .status,
      200,
    );
  });
});
