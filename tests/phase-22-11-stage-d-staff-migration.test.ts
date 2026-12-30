import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import {
  isValidLittleCanadaArgon2idHash,
  migrateStaffToSupabaseAuth,
} from "@/features/auth/staff-migration";
import type { SupabaseAuthConfig } from "@/features/auth/supabase-auth";

const MOCK_CONFIG: SupabaseAuthConfig = {
  url: "https://mock-stage-d.supabase.co",
  anonKey: "sb_publishable_mock",
  serviceRoleKey: "sb_secret_mock",
};

const VALID_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";

interface MockUserRow {
  id: string;
  supabaseAuthUserId: string | null;
  email: string;
  role: UserRole;
  isActive: boolean;
  passwordHash: string | null;
}

function makeMockPrisma(
  rows: MockUserRow[],
  updateImpl?: (args: {
    where: { id: string; supabaseAuthUserId: null };
    data: { supabaseAuthUserId: string };
  }) => Promise<{ count: number }>,
): { prisma: PrismaClient; getUpdateCalls: () => number } {
  let updateCalls = 0;
  const prisma = {
    user: {
      findMany: async () => rows.map((r) => ({ ...r })),
      updateMany: async (args: {
        where: { id: string; supabaseAuthUserId: null };
        data: { supabaseAuthUserId: string };
      }) => {
        updateCalls += 1;
        if (updateImpl) return updateImpl(args);
        const found = rows.find(
          (r) =>
            r.id === args.where.id && r.supabaseAuthUserId === null,
        );
        if (!found) return { count: 0 };
        found.supabaseAuthUserId = args.data.supabaseAuthUserId;
        return { count: 1 };
      },
    },
  } as unknown as PrismaClient;

  return { prisma, getUpdateCalls: () => updateCalls };
}

function makeMockFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    return handler(url, init);
  }) as typeof fetch;
}

describe("Phase 22.11 — Stage D: Staff Migration Script", () => {
  it("validates Little Canada Argon2id PHC hashes strictly", () => {
    assert.equal(isValidLittleCanadaArgon2idHash(VALID_HASH), true);
    assert.equal(isValidLittleCanadaArgon2idHash(null), false);
    assert.equal(isValidLittleCanadaArgon2idHash(""), false);
    assert.equal(
      isValidLittleCanadaArgon2idHash(
        "$2b$12$abcdefghijklmnopqrstuvwxyz012345678901234567890123456",
      ),
      false,
    );
    assert.equal(
      isValidLittleCanadaArgon2idHash(
        "$argon2id$v=19$m=65536,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAA$BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
      ),
      false,
    );
    assert.equal(
      isValidLittleCanadaArgon2idHash(`${VALID_HASH},data=abc`),
      false,
    );
  });

  it("defaults to dry-run with ZERO Supabase calls and ZERO PostgreSQL writes", async () => {
    const rows: MockUserRow[] = [
      { id: "u1", supabaseAuthUserId: "existing-uuid", email: "linked@test.local", role: "ADMIN", isActive: true, passwordHash: VALID_HASH },
      { id: "u2", supabaseAuthUserId: null, email: "active@test.local", role: "STAFF", isActive: true, passwordHash: VALID_HASH },
      { id: "u3", supabaseAuthUserId: null, email: "inactive@test.local", role: "KITCHEN", isActive: false, passwordHash: VALID_HASH },
      { id: "u4", supabaseAuthUserId: null, email: "not-an-email", role: "STAFF", isActive: true, passwordHash: VALID_HASH },
      { id: "u5", supabaseAuthUserId: null, email: "nohash@test.local", role: "STAFF", isActive: true, passwordHash: null },
      { id: "u6", supabaseAuthUserId: null, email: "badhash@test.local", role: "STAFF", isActive: true, passwordHash: "not-argon2" },
    ];
    const { prisma, getUpdateCalls } = makeMockPrisma(rows);
    let fetchCalls = 0;

    // Default (execute omitted) MUST be dry-run
    const summary = await migrateStaffToSupabaseAuth({
      prismaClient: prisma,
      supabaseOptions: {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => {
          fetchCalls += 1;
          throw new Error("Dry-run must NEVER call Supabase");
        }),
      },
    });

    assert.equal(summary.mode, "dry-run");
    assert.equal(summary.totalScanned, 6);
    assert.equal(summary.alreadyLinked, 1);
    assert.equal(summary.eligibleActive, 1);
    assert.equal(summary.eligibleInactive, 1);
    assert.equal(summary.skippedInvalid, 3);
    assert.equal(summary.migrated, 0);
    assert.equal(fetchCalls, 0);
    assert.equal(getUpdateCalls(), 0);
    assert.ok(!JSON.stringify(summary).includes(VALID_HASH));
  });

  it("migrates active and inactive accounts with password_hash, bans inactive, preserves passwordHash, and skips on rerun", async () => {
    const rows: MockUserRow[] = [
      { id: "u-active", supabaseAuthUserId: null, email: "active@test.local", role: "ADMIN", isActive: true, passwordHash: VALID_HASH },
      { id: "u-inactive", supabaseAuthUserId: null, email: "inactive@test.local", role: "STAFF", isActive: false, passwordHash: VALID_HASH },
    ];
    const { prisma } = makeMockPrisma(rows);
    const createdBodies: Array<Record<string, unknown>> = [];
    let counter = 0;

    const mockFetch = makeMockFetch((url, init) => {
      assert.equal(init?.method, "POST");
      assert.ok(url.endsWith("/auth/v1/admin/users"));
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      createdBodies.push(body);
      counter += 1;
      return Response.json({
        id: `00000000-0000-4000-8000-00000000000${counter}`,
        email: body.email,
      });
    });

    const run1 = await migrateStaffToSupabaseAuth({
      execute: true,
      prismaClient: prisma,
      supabaseOptions: { config: MOCK_CONFIG, fetchFn: mockFetch },
    });

    assert.equal(run1.mode, "execute");
    assert.equal(run1.migrated, 2);
    assert.equal(run1.failed, 0);
    assert.equal(createdBodies[0]!.password_hash, VALID_HASH);
    assert.equal(createdBodies[0]!.password, undefined);
    assert.equal(createdBodies[0]!.ban_duration, undefined);
    assert.equal(createdBodies[1]!.ban_duration, "876000h");
    // Original passwordHash preserved in PostgreSQL
    assert.equal(rows[0]!.passwordHash, VALID_HASH);
    assert.equal(rows[1]!.passwordHash, VALID_HASH);

    // Re-running is idempotent: skips both already-linked accounts
    const run2 = await migrateStaffToSupabaseAuth({
      execute: true,
      prismaClient: prisma,
      supabaseOptions: {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => {
          throw new Error("Should not call Supabase on already-linked accounts");
        }),
      },
    });
    assert.equal(run2.alreadyLinked, 2);
    assert.equal(run2.migrated, 0);
  });

  it("handles conflicts, timeouts, Supabase failures, PG mapping failure compensation, and failed compensation safely", async () => {
    // 1. Conflict (422) -> never auto-links
    const cRows: MockUserRow[] = [
      { id: "c1", supabaseAuthUserId: null, email: "dup@test.local", role: "STAFF", isActive: true, passwordHash: VALID_HASH },
    ];
    const cMock = makeMockPrisma(cRows);
    const conflictRes = await migrateStaffToSupabaseAuth({
      execute: true,
      prismaClient: cMock.prisma,
      supabaseOptions: {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => new Response("dup", { status: 422 })),
      },
    });
    assert.equal(conflictRes.failed, 1);
    assert.equal(conflictRes.needsManualReconciliation, 1);
    assert.equal(conflictRes.items[0]!.status, "failed_conflict");
    assert.equal(cRows[0]!.supabaseAuthUserId, null);

    // 2. Timeout -> unknown outcome, flagged for reconciliation
    const tMock = makeMockPrisma([
      { id: "t1", supabaseAuthUserId: null, email: "slow@test.local", role: "STAFF", isActive: true, passwordHash: VALID_HASH },
    ]);
    const timeoutRes = await migrateStaffToSupabaseAuth({
      execute: true,
      prismaClient: tMock.prisma,
      supabaseOptions: {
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
      },
    });
    assert.equal(timeoutRes.items[0]!.status, "failed_timeout_unknown");
    assert.equal(timeoutRes.needsManualReconciliation, 1);

    // 3. PG mapping fails -> compensating DELETE succeeds
    const pgFailCompOk = makeMockPrisma(
      [{ id: "p1", supabaseAuthUserId: null, email: "pgfail@test.local", role: "STAFF", isActive: true, passwordHash: VALID_HASH }],
      async () => {
        throw new Error("Unique conflict");
      },
    );
    let compDeleted = false;
    const compOkRes = await migrateStaffToSupabaseAuth({
      execute: true,
      prismaClient: pgFailCompOk.prisma,
      supabaseOptions: {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch((_url, init) => {
          if (init?.method === "POST") {
            return Response.json({ id: "uuid-comp-ok", email: "pgfail@test.local" });
          }
          if (init?.method === "DELETE") {
            compDeleted = true;
            return new Response(null, { status: 200 });
          }
          throw new Error("Unexpected");
        }),
      },
    });
    assert.equal(compDeleted, true);
    assert.equal(compOkRes.items[0]!.status, "failed_pg_mapping_compensated");
    assert.equal(compOkRes.needsManualReconciliation, 0);

    // 4. PG mapping fails AND compensating DELETE fails -> needs manual reconciliation
    const pgFailCompFail = makeMockPrisma(
      [{ id: "p2", supabaseAuthUserId: null, email: "pgfail2@test.local", role: "STAFF", isActive: true, passwordHash: VALID_HASH }],
      async () => ({ count: 0 }),
    );
    const compFailRes = await migrateStaffToSupabaseAuth({
      execute: true,
      prismaClient: pgFailCompFail.prisma,
      supabaseOptions: {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch((_url, init) => {
          if (init?.method === "POST") {
            return Response.json({ id: "uuid-comp-fail", email: "pgfail2@test.local" });
          }
          return new Response("err", { status: 503 });
        }),
      },
    });
    assert.equal(compFailRes.items[0]!.status, "failed_needs_reconciliation");
    assert.equal(compFailRes.items[0]!.supabaseAuthUserId, "uuid-comp-fail");
    assert.equal(compFailRes.needsManualReconciliation, 1);
  });
});
