import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import {
  createStaffSession,
  generateSessionToken,
  hashSessionToken,
} from "@/features/auth/session";
import type { SupabaseAuthConfig } from "@/features/auth/supabase-auth";
import type { CreatedStaffSession } from "@/features/auth/types";

export const MOCK_SUPABASE_CONFIG: SupabaseAuthConfig = {
  url: "https://mock-auth.supabase.local",
  anonKey: "sb_publishable_test_mock_key",
  serviceRoleKey: "sb_secret_test_mock_key",
};

/**
 * Builds a mock `fetch` function that handles Supabase Auth REST endpoints
 * in memory using a map of `email -> { id, password }` and tracks calls.
 * Never makes real network requests.
 */
export function createMockSupabaseFetch(options: {
  users: Map<string, { id: string; password: string }>;
  onCall?: (url: string, init?: RequestInit) => void;
}): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    options.onCall?.(url, init);

    if (url.includes("/auth/v1/token?grant_type=password")) {
      const body = init?.body ? (JSON.parse(String(init.body)) as { email?: string; password?: string }) : {};
      const email = String(body.email ?? "").trim().toLowerCase();
      const record = options.users.get(email);
      if (!record || record.password !== body.password) {
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
      return Response.json({
        access_token: "mock-ephemeral-access-token",
        user: { id: record.id, email },
      });
    }

    if (url.includes("/auth/v1/logout")) {
      return new Response(null, { status: 204 });
    }

    if (url.includes("/auth/v1/admin/users") && init?.method === "POST") {
      const body = init.body ? (JSON.parse(String(init.body)) as { email?: string; password?: string }) : {};
      const email = String(body.email ?? "").trim().toLowerCase();
      const id = createTestSupabaseAuthUserId();
      options.users.set(email, { id, password: String(body.password ?? "") });
      return Response.json({ id, email }, { status: 200 });
    }

    if (url.includes("/auth/v1/admin/users/") && init?.method === "PUT") {
      const id = url.split("/auth/v1/admin/users/")[1]?.split("?")[0] ?? "";
      const body = init.body
        ? (JSON.parse(String(init.body)) as { email?: string; password?: string })
        : {};
      for (const [email, rec] of options.users.entries()) {
        if (rec.id === id) {
          const nextEmail = body.email ? body.email.trim().toLowerCase() : email;
          const nextPassword = body.password ?? rec.password;
          if (nextEmail !== email) {
            options.users.delete(email);
          }
          options.users.set(nextEmail, { id, password: nextPassword });
          return Response.json({ id, email: nextEmail }, { status: 200 });
        }
      }
      return Response.json({ id, email: body.email ?? "unknown@test.local" }, { status: 200 });
    }

    if (url.includes("/auth/v1/admin/users/") && init?.method === "DELETE") {
      const id = url.split("/auth/v1/admin/users/")[1]?.split("?")[0] ?? "";
      for (const [email, rec] of options.users.entries()) {
        if (rec.id === id) {
          options.users.delete(email);
        }
      }
      return new Response(null, { status: 200 });
    }

    throw new Error(`Unexpected mocked Supabase request: ${init?.method ?? "GET"} ${url}`);
  }) as typeof fetch;
}

/**
 * Temporarily overrides `SUPABASE_*` env vars and `globalThis.fetch` for tests
 * that call Route Handlers directly (where `supabaseOptions` cannot be injected).
 * Always restores the original env and fetch implementation in `finally`.
 */
export async function withMockedSupabaseEnv<T>(
  fetchFn: typeof fetch,
  run: () => Promise<T>,
  config: SupabaseAuthConfig = MOCK_SUPABASE_CONFIG,
): Promise<T> {
  const origFetch = globalThis.fetch;
  const origUrl = process.env.SUPABASE_URL;
  const origAnon = process.env.SUPABASE_ANON_KEY;
  const origService = process.env.SUPABASE_SERVICE_ROLE_KEY;

  process.env.SUPABASE_URL = config.url;
  process.env.SUPABASE_ANON_KEY = config.anonKey;
  process.env.SUPABASE_SERVICE_ROLE_KEY = config.serviceRoleKey;
  globalThis.fetch = fetchFn;

  try {
    return await run();
  } finally {
    globalThis.fetch = origFetch;
    if (origUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = origUrl;
    if (origAnon === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = origAnon;
    if (origService === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = origService;
  }
}

export interface LinkedTestUserInput {
  name: string;
  email: string;
  role: UserRole;
  isActive?: boolean;
  /** Optional deterministic UUID; defaults to a fresh random UUID. Never creates a hosted Supabase user. */
  supabaseAuthUserId?: string;
}

export interface UnlinkedLegacyTestUserInput {
  name: string;
  email: string;
  role: UserRole;
  passwordHash: string;
  isActive?: boolean;
}

export interface TestUserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  supabaseAuthUserId: string | null;
}

export interface TestUserWithSession {
  user: TestUserRecord;
  session: CreatedStaffSession;
  cookieHeader: string;
}

/**
 * Generates an isolated test UUID for linking a local PostgreSQL test user
 * without contacting hosted Supabase Auth.
 */
export function createTestSupabaseAuthUserId(): string {
  return randomUUID();
}

/**
 * Builds the real application authentication cookie header for a raw session token.
 */
export function buildSessionCookieHeader(rawToken: string): string {
  return `${SESSION_COOKIE_NAME}=${rawToken}`;
}

/**
 * Re-exports the real session token utilities so test files share a single test helper entry point.
 */
export { generateSessionToken, hashSessionToken };

/**
 * Creates a linked test `User` record (`passwordHash: null`, isolated test `supabaseAuthUserId`)
 * without calling Argon2 or hosted Supabase Auth.
 */
export async function createLinkedTestUser(
  prisma: PrismaClient,
  input: LinkedTestUserInput,
): Promise<TestUserRecord> {
  return prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      role: input.role,
      isActive: input.isActive ?? true,
      supabaseAuthUserId:
        input.supabaseAuthUserId ?? createTestSupabaseAuthUserId(),
      passwordHash: null,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      supabaseAuthUserId: true,
    },
  });
}

/**
 * Creates a linked test `User` record and a real database-backed `StaffSession`
 * using the application's `createStaffSession` implementation.
 */
export async function createLinkedTestUserWithSession(
  prisma: PrismaClient,
  input: LinkedTestUserInput,
): Promise<TestUserWithSession> {
  const user = await createLinkedTestUser(prisma, input);
  const session = await createStaffSession(user.id, prisma);
  return {
    user,
    session,
    cookieHeader: buildSessionCookieHeader(session.rawToken),
  };
}

/**
 * Creates an unlinked legacy test `User` record (`supabaseAuthUserId: null`)
 * strictly for tests that explicitly exercise legacy Argon2 authentication paths.
 * Accepts a caller-provided hash so this helper has zero Argon2 dependency.
 */
export async function createUnlinkedLegacyTestUser(
  prisma: PrismaClient,
  input: UnlinkedLegacyTestUserInput,
): Promise<TestUserRecord> {
  return prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      role: input.role,
      isActive: input.isActive ?? true,
      supabaseAuthUserId: null,
      passwordHash: input.passwordHash,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      supabaseAuthUserId: true,
    },
  });
}
