import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import {
  createLinkedTestUser,
  createMockSupabaseFetch,
  createTestSupabaseAuthUserId,
  withMockedSupabaseEnv,
} from "./helpers/auth-test-helpers";
import { hashSessionToken } from "@/features/auth/session";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";

function makeJsonPost(
  url: string,
  body: string,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(url, {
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

describe("Phase 2.2 — Staff Authentication API Route Handlers", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const createdUserIds: string[] = [];
  const mockUsers = new Map<string, { id: string; password: string }>();
  const mockFetch = createMockSupabaseFetch({ users: mockUsers });
  let activeEmail = "";
  let inactiveEmail = "";
  const rawPassword = "CafeShift#2026!";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const activeUuid = createTestSupabaseAuthUserId();
    const inactiveUuid = createTestSupabaseAuthUserId();

    const activeUser = await createLinkedTestUser(prisma, {
      name: "API Test Staff",
      email: `api_staff_${suffix}@littlecanada.local`,
      role: "STAFF",
      isActive: true,
      supabaseAuthUserId: activeUuid,
    });
    createdUserIds.push(activeUser.id);
    activeEmail = activeUser.email;
    mockUsers.set(activeEmail, { id: activeUuid, password: rawPassword });

    const inactiveUser = await createLinkedTestUser(prisma, {
      name: "API Inactive Staff",
      email: `api_inactive_${suffix}@littlecanada.local`,
      role: "KITCHEN",
      isActive: false,
      supabaseAuthUserId: inactiveUuid,
    });
    createdUserIds.push(inactiveUser.id);
    inactiveEmail = inactiveUser.email;
    mockUsers.set(inactiveEmail, { id: inactiveUuid, password: rawPassword });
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

  it("logs in with valid credentials, sets HttpOnly cookie, and omits secrets", async () => {
    const req = makeJsonPost(
      "http://localhost:3000/api/auth/login",
      JSON.stringify({ email: activeEmail, password: rawPassword }),
    );
    const res = await withMockedSupabaseEnv(mockFetch, () => loginPost(req));
    assert.equal(res.status, 200);

    const json = await res.json();
    assert.equal(json.success, true);
    assert.deepEqual(Object.keys(json.data.user).sort(), [
      "email",
      "id",
      "name",
      "role",
    ]);
    assert.equal(json.data.user.email, activeEmail);
    assert.equal(json.data.user.role, "STAFF");
    assert.equal("passwordHash" in json.data.user, false);
    assert.equal("rawToken" in json.data, false);

    const setCookie = res.headers.get("set-cookie") ?? "";
    assert.ok(setCookie.includes(`${SESSION_COOKIE_NAME}=`));
    assert.ok(setCookie.toLowerCase().includes("httponly"));
    assert.ok(setCookie.toLowerCase().includes("samesite=lax"));
    assert.ok(setCookie.toLowerCase().includes("path=/"));

    const cookieValue = res.cookies.get(SESSION_COOKIE_NAME)?.value;
    assert.ok(cookieValue && cookieValue.length >= 40);

    const dbSession = await prisma.staffSession.findUnique({
      where: { tokenHash: hashSessionToken(cookieValue) },
    });
    assert.ok(dbSession);
    assert.equal(dbSession.revokedAt, null);
  });

  it("returns identical generic 401 for wrong password, unknown email, and inactive user", async () => {
    const wrongPassRes = await withMockedSupabaseEnv(mockFetch, () =>
      loginPost(
        makeJsonPost(
          "http://localhost:3000/api/auth/login",
          JSON.stringify({ email: activeEmail, password: "WrongPassword!" }),
        ),
      ),
    );
    assert.equal(wrongPassRes.status, 401);
    const wrongPassJson = await wrongPassRes.json();

    const unknownEmailRes = await withMockedSupabaseEnv(mockFetch, () =>
      loginPost(
        makeJsonPost(
          "http://localhost:3000/api/auth/login",
          JSON.stringify({
            email: "nobody@littlecanada.local",
            password: rawPassword,
          }),
        ),
      ),
    );
    assert.equal(unknownEmailRes.status, 401);
    const unknownEmailJson = await unknownEmailRes.json();

    const inactiveRes = await withMockedSupabaseEnv(mockFetch, () =>
      loginPost(
        makeJsonPost(
          "http://localhost:3000/api/auth/login",
          JSON.stringify({ email: inactiveEmail, password: rawPassword }),
        ),
      ),
    );
    assert.equal(inactiveRes.status, 401);
    const inactiveJson = await inactiveRes.json();

    assert.equal(wrongPassJson.error.message, "Invalid email or password.");
    assert.deepEqual(wrongPassJson, unknownEmailJson);
    assert.deepEqual(wrongPassJson, inactiveJson);
  });

  it("returns 400 for invalid body or malformed JSON, and 403 for cross-origin login", async () => {
    const invalidBodyRes = await loginPost(
      makeJsonPost(
        "http://localhost:3000/api/auth/login",
        JSON.stringify({ email: "not-an-email", password: "" }),
      ),
    );
    assert.equal(invalidBodyRes.status, 400);
    const invalidBodyJson = await invalidBodyRes.json();
    assert.equal(invalidBodyJson.error.code, "VALIDATION_ERROR");

    const malformedJsonRes = await loginPost(
      makeJsonPost("http://localhost:3000/api/auth/login", "{bad json"),
    );
    assert.equal(malformedJsonRes.status, 400);
    const malformedJson = await malformedJsonRes.json();
    assert.equal(malformedJson.error.code, "BAD_REQUEST");

    const crossOriginRes = await loginPost(
      makeJsonPost(
        "http://localhost:3000/api/auth/login",
        JSON.stringify({ email: activeEmail, password: rawPassword }),
        { origin: "https://attacker.example" },
      ),
    );
    assert.equal(crossOriginRes.status, 403);
  });

  it("handles GET /api/auth/me for valid, missing, expired, and revoked sessions with no-cache headers", async () => {
    // Missing session -> 401 + no-cache headers
    const missingRes = await meGet(
      new NextRequest("http://localhost:3000/api/auth/me"),
    );
    assert.equal(missingRes.status, 401);
    assert.ok(missingRes.headers.get("cache-control")?.includes("no-store"));

    // Login to get a valid session cookie
    const loginRes = await withMockedSupabaseEnv(mockFetch, () =>
      loginPost(
        makeJsonPost(
          "http://localhost:3000/api/auth/login",
          JSON.stringify({ email: activeEmail, password: rawPassword }),
        ),
      ),
    );
    const token = loginRes.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
    assert.ok(token);

    // Valid session -> 200 with safe user + no-cache headers
    const meRes = await meGet(
      new NextRequest("http://localhost:3000/api/auth/me", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      }),
    );
    assert.equal(meRes.status, 200);
    assert.ok(meRes.headers.get("cache-control")?.includes("no-store"));
    assert.equal(meRes.headers.get("pragma"), "no-cache");
    assert.equal(meRes.headers.get("vary"), "Cookie");

    const meJson = await meRes.json();
    assert.deepEqual(Object.keys(meJson.data.user).sort(), [
      "email",
      "id",
      "name",
      "role",
    ]);
    assert.equal(meJson.data.user.email, activeEmail);

    // Expire the session in DB -> 401
    await prisma.staffSession.update({
      where: { tokenHash: hashSessionToken(token) },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    const expiredRes = await meGet(
      new NextRequest("http://localhost:3000/api/auth/me", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      }),
    );
    assert.equal(expiredRes.status, 401);
  });

  it("logs out safely, revokes DB session, clears cookie, and rejects cross-origin logout", async () => {
    const loginRes = await withMockedSupabaseEnv(mockFetch, () =>
      loginPost(
        makeJsonPost(
          "http://localhost:3000/api/auth/login",
          JSON.stringify({ email: activeEmail, password: rawPassword }),
        ),
      ),
    );
    const token = loginRes.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
    assert.ok(token);

    // Cross-origin logout -> 403
    const crossOriginLogout = await logoutPost(
      makeJsonPost("http://localhost:3000/api/auth/logout", "", {
        origin: "https://attacker.example",
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      }),
    );
    assert.equal(crossOriginLogout.status, 403);

    // Valid logout -> 200, clears cookie, revokes DB session
    const logoutRes = await logoutPost(
      makeJsonPost("http://localhost:3000/api/auth/logout", "", {
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      }),
    );
    assert.equal(logoutRes.status, 200);
    const clearedCookie = logoutRes.cookies.get(SESSION_COOKIE_NAME);
    assert.equal(clearedCookie?.value, "");

    const dbSession = await prisma.staffSession.findUnique({
      where: { tokenHash: hashSessionToken(token) },
    });
    assert.ok(dbSession?.revokedAt);

    // Subsequent /api/auth/me with revoked token -> 401
    const afterLogoutMe = await meGet(
      new NextRequest("http://localhost:3000/api/auth/me", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      }),
    );
    assert.equal(afterLogoutMe.status, 401);

    // Logout without a cookie -> safe 200
    const noCookieLogout = await logoutPost(
      makeJsonPost("http://localhost:3000/api/auth/logout", ""),
    );
    assert.equal(noCookieLogout.status, 200);
  });
});
