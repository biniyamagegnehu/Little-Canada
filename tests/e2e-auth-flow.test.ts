import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import {
  loginAndVerifyStaff,
  logoutStaff,
} from "@/features/auth/login-client";
import {
  getNavItemsForRole,
  getRoleHomeRoute,
} from "@/features/auth/navigation";
import {
  createLinkedTestUser,
  createMockSupabaseFetch,
  createTestSupabaseAuthUserId,
  withMockedSupabaseEnv,
} from "./helpers/auth-test-helpers";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import {
  resolveLoginRedirect,
  resolveProtectedRouteAccess,
} from "@/features/auth/route-access";
import { hashSessionToken } from "@/features/auth/session";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";

describe("Phase 2.7 — End-to-End Authentication & Authorization Integration Flow", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const createdUserIds: string[] = [];
  const mockUsers = new Map<string, { id: string; password: string }>();
  const mockFetch = createMockSupabaseFetch({ users: mockUsers });
  const password = "Milestone2Verify#2026!";
  const emailsByRole: Record<UserRole, string> = {
    ADMIN: "",
    STAFF: "",
    KITCHEN: "",
  };

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    for (const role of ["ADMIN", "STAFF", "KITCHEN"] as const) {
      const uuid = createTestSupabaseAuthUserId();
      const user = await createLinkedTestUser(prisma, {
        name: `E2E ${role}`,
        email: `e2e_${role.toLowerCase()}_${suffix}@littlecanada.local`,
        role,
        isActive: true,
        supabaseAuthUserId: uuid,
      });
      createdUserIds.push(user.id);
      emailsByRole[role] = user.email;
      mockUsers.set(user.email, { id: uuid, password });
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

  for (const role of ["ADMIN", "STAFF", "KITCHEN"] as const) {
    it(`completes full login -> /api/auth/me -> redirect -> protected routes -> logout -> post-logout rejection for ${role}`, async () => {
      let sessionToken = "";
      let cookiePair = "";

      const routeFetch: typeof fetch = async (input, init) => {
        const path = typeof input === "string" ? input : input.toString();
        const headers = new Headers(init?.headers);
        headers.set("origin", "http://localhost:3000");
        headers.set("host", "localhost:3000");
        if (cookiePair) {
          headers.set("cookie", cookiePair);
        }

        const req = new NextRequest(`http://localhost:3000${path}`, {
          method: init?.method ?? "GET",
          headers,
          body: init?.body,
        });

        if (path === "/api/auth/login") {
          const res = await withMockedSupabaseEnv(mockFetch, () =>
            loginPost(req),
          );
          const cookie = res.cookies.get(SESSION_COOKIE_NAME);
          if (cookie?.value) {
            sessionToken = cookie.value;
            cookiePair = `${SESSION_COOKIE_NAME}=${cookie.value}`;
          }
          return res;
        }
        if (path === "/api/auth/me") {
          return meGet(req);
        }
        if (path === "/api/auth/logout") {
          const res = await logoutPost(req);
          const cleared = res.cookies.get(SESSION_COOKIE_NAME);
          if (cleared?.value === "") {
            cookiePair = "";
          }
          return res;
        }
        throw new Error(`Unexpected path: ${path}`);
      };

      // 1. Unauthenticated access redirects to /login and /api/auth/me returns 401
      const unauthAdmin = await resolveProtectedRouteAccess(
        ROLE_POLICIES.SYSTEM_ADMIN,
        prisma,
        null,
      );
      assert.equal(unauthAdmin.status, "unauthenticated");
      assert.equal(
        (await meGet(new NextRequest("http://localhost:3000/api/auth/me")))
          .status,
        401,
      );

      // 2. Login + /api/auth/me verification
      const loginResult = await loginAndVerifyStaff(
        { email: emailsByRole[role], password },
        routeFetch,
      );
      assert.equal(loginResult.ok, true);
      assert.ok(sessionToken.length >= 40);
      if (loginResult.ok) {
        assert.equal(loginResult.user.role, role);
        assert.equal(loginResult.user.email, emailsByRole[role]);
      }

      // 3. DB session stores only hashed token
      const dbSession = await prisma.staffSession.findUnique({
        where: { tokenHash: hashSessionToken(sessionToken) },
      });
      assert.ok(dbSession);
      assert.notEqual(dbSession.tokenHash, sessionToken);
      assert.equal(dbSession.revokedAt, null);

      // 4. Role-based redirect destination & /login already-authenticated redirect
      const expectedDestination =
        role === "ADMIN"
          ? "/admin"
          : role === "STAFF"
            ? "/staff"
            : "/kitchen";
      assert.equal(getRoleHomeRoute(role), expectedDestination);
      assert.equal(
        await resolveLoginRedirect(prisma, sessionToken),
        expectedDestination,
      );

      // 5. Protected route matrix & navigation items
      const adminAccess = await resolveProtectedRouteAccess(
        ROLE_POLICIES.SYSTEM_ADMIN,
        prisma,
        sessionToken,
      );
      const staffAccess = await resolveProtectedRouteAccess(
        ROLE_POLICIES.TABLES_AND_SESSIONS,
        prisma,
        sessionToken,
      );
      const kitchenAccess = await resolveProtectedRouteAccess(
        ROLE_POLICIES.KITCHEN_OPERATIONS,
        prisma,
        sessionToken,
      );

      if (role === "ADMIN") {
        assert.equal(adminAccess.status, "allowed");
        assert.equal(staffAccess.status, "allowed");
        assert.equal(kitchenAccess.status, "allowed");
      } else if (role === "STAFF") {
        assert.equal(adminAccess.status, "forbidden");
        assert.equal(staffAccess.status, "allowed");
        assert.equal(kitchenAccess.status, "forbidden");
      } else {
        assert.equal(adminAccess.status, "forbidden");
        assert.equal(staffAccess.status, "forbidden");
        assert.equal(kitchenAccess.status, "allowed");
      }

      const navItems = getNavItemsForRole(role);
      assert.ok(navItems.length >= 1);

      // 6. Logout revokes DB session and clears cookie
      const loggedOut = await logoutStaff(routeFetch);
      assert.equal(loggedOut, true);
      assert.equal(cookiePair, "");

      const revokedSession = await prisma.staffSession.findUnique({
        where: { id: dbSession.id },
      });
      assert.ok(revokedSession?.revokedAt);

      // 7. Old token cannot access /api/auth/me or protected routes after logout
      const postLogoutMe = await meGet(
        new NextRequest("http://localhost:3000/api/auth/me", {
          headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken}` },
        }),
      );
      assert.equal(postLogoutMe.status, 401);

      const postLogoutRoute = await resolveProtectedRouteAccess(
        ROLE_POLICIES.ALL_STAFF,
        prisma,
        sessionToken,
      );
      assert.equal(postLogoutRoute.status, "unauthenticated");
    });
  }
});
