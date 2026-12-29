import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { cleanupExpiredRecords } from "@/lib/db/cleanup-expired";
import { hashPassword } from "@/features/auth/password";

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

describe("Phase 21 — Safe Expired-Record Cleanup (DB-7)", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  let userId = "";
  const idempIds: string[] = [];
  const sessionIds: string[] = [];
  const resetIds: string[] = [];

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const passwordHash = await hashPassword("CleanupTest#2026");
    const user = await prisma.user.create({
      data: {
        name: "Cleanup Test User",
        email: `cleanup_${suffix}@littlecanada.local`,
        passwordHash,
        role: "ADMIN",
        isActive: true,
      },
    });
    userId = user.id;
  });

  after(async () => {
    if (idempIds.length > 0) {
      await prisma.idempotencyRecord.deleteMany({
        where: { id: { in: idempIds } },
      });
    }
    if (sessionIds.length > 0) {
      await prisma.staffSession.deleteMany({
        where: { id: { in: sessionIds } },
      });
    }
    if (resetIds.length > 0) {
      await prisma.passwordResetToken.deleteMany({
        where: { id: { in: resetIds } },
      });
    }
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma.$disconnect();
    await pool.end();
  });

  it("removes only eligible expired/old records while keeping active and within-retention rows", async () => {
    const now = new Date();

    // IdempotencyRecord: 1 expired (eligible), 1 active within 24h TTL (keep)
    const expIdemp = await prisma.idempotencyRecord.create({
      data: {
        idempotencyKey: `p21_exp_${suffix}`,
        requestHash: "hash-exp",
        responseData: { ok: true },
        expiresAt: new Date(now.getTime() - 2 * MS_PER_HOUR),
      },
    });
    const activeIdemp = await prisma.idempotencyRecord.create({
      data: {
        idempotencyKey: `p21_act_${suffix}`,
        requestHash: "hash-act",
        responseData: { ok: true },
        expiresAt: new Date(now.getTime() + 20 * MS_PER_HOUR),
      },
    });
    idempIds.push(expIdemp.id, activeIdemp.id);

    // StaffSession:
    // - active valid (keep)
    // - expired 2h ago (within 1d grace -> keep)
    // - expired 2d ago (past 1d grace -> delete)
    // - revoked 2d ago, expires in future (within 7d retention -> keep)
    // - revoked 10d ago, expires in future (past 7d retention -> delete)
    const activeSess = await prisma.staffSession.create({
      data: {
        userId,
        tokenHash: `p21_s_act_${suffix}`,
        expiresAt: new Date(now.getTime() + 5 * MS_PER_DAY),
      },
    });
    const recentExpSess = await prisma.staffSession.create({
      data: {
        userId,
        tokenHash: `p21_s_rexp_${suffix}`,
        expiresAt: new Date(now.getTime() - 2 * MS_PER_HOUR),
      },
    });
    const oldExpSess = await prisma.staffSession.create({
      data: {
        userId,
        tokenHash: `p21_s_oexp_${suffix}`,
        expiresAt: new Date(now.getTime() - 2 * MS_PER_DAY),
      },
    });
    const recentRevSess = await prisma.staffSession.create({
      data: {
        userId,
        tokenHash: `p21_s_rrev_${suffix}`,
        expiresAt: new Date(now.getTime() + 5 * MS_PER_DAY),
        revokedAt: new Date(now.getTime() - 2 * MS_PER_DAY),
      },
    });
    const oldRevSess = await prisma.staffSession.create({
      data: {
        userId,
        tokenHash: `p21_s_orev_${suffix}`,
        expiresAt: new Date(now.getTime() + 5 * MS_PER_DAY),
        revokedAt: new Date(now.getTime() - 10 * MS_PER_DAY),
      },
    });
    sessionIds.push(
      activeSess.id,
      recentExpSess.id,
      oldExpSess.id,
      recentRevSess.id,
      oldRevSess.id,
    );

    // PasswordResetToken:
    // - unused, unexpired (keep)
    // - expired 2d ago (past 1d grace -> delete)
    // - used 10d ago, expires in future (past 7d retention -> delete)
    // - used 2d ago, expires in future (within 7d retention -> keep)
    const activeTok = await prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash: `p21_t_act_${suffix}`,
        expiresAt: new Date(now.getTime() + 1 * MS_PER_HOUR),
      },
    });
    const oldExpTok = await prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash: `p21_t_oexp_${suffix}`,
        expiresAt: new Date(now.getTime() - 2 * MS_PER_DAY),
      },
    });
    const oldUsedTok = await prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash: `p21_t_oused_${suffix}`,
        expiresAt: new Date(now.getTime() + 1 * MS_PER_DAY),
        usedAt: new Date(now.getTime() - 10 * MS_PER_DAY),
      },
    });
    const recentUsedTok = await prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash: `p21_t_rused_${suffix}`,
        expiresAt: new Date(now.getTime() + 1 * MS_PER_DAY),
        usedAt: new Date(now.getTime() - 2 * MS_PER_DAY),
      },
    });
    resetIds.push(activeTok.id, oldExpTok.id, oldUsedTok.id, recentUsedTok.id);

    // Run cleanup with generous batch size
    const res1 = await cleanupExpiredRecords({ now, batchSize: 500 }, prisma);
    assert.ok(res1.deleted.idempotencyRecords >= 1);
    assert.ok(res1.deleted.staffSessions >= 2);
    assert.ok(res1.deleted.passwordResetTokens >= 2);

    // Verify exact retention of our test rows
    assert.equal(
      await prisma.idempotencyRecord.findUnique({ where: { id: expIdemp.id } }),
      null,
    );
    assert.ok(
      await prisma.idempotencyRecord.findUnique({
        where: { id: activeIdemp.id },
      }),
    );

    assert.ok(
      await prisma.staffSession.findUnique({ where: { id: activeSess.id } }),
    );
    assert.ok(
      await prisma.staffSession.findUnique({ where: { id: recentExpSess.id } }),
    );
    assert.equal(
      await prisma.staffSession.findUnique({ where: { id: oldExpSess.id } }),
      null,
    );
    assert.ok(
      await prisma.staffSession.findUnique({ where: { id: recentRevSess.id } }),
    );
    assert.equal(
      await prisma.staffSession.findUnique({ where: { id: oldRevSess.id } }),
      null,
    );

    assert.ok(
      await prisma.passwordResetToken.findUnique({
        where: { id: activeTok.id },
      }),
    );
    assert.ok(
      await prisma.passwordResetToken.findUnique({
        where: { id: recentUsedTok.id },
      }),
    );
    assert.equal(
      await prisma.passwordResetToken.findUnique({
        where: { id: oldExpTok.id },
      }),
      null,
    );
    assert.equal(
      await prisma.passwordResetToken.findUnique({
        where: { id: oldUsedTok.id },
      }),
      null,
    );

    // Repeated run is safe and idempotent
    const res2 = await cleanupExpiredRecords({ now, batchSize: 500 }, prisma);
    assert.equal(res2.deleted.total, 0);
  });

  it("respects batch size limit and handles concurrent cleanup safely", async () => {
    const now = new Date();
    const createdBatch: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const rec = await prisma.idempotencyRecord.create({
        data: {
          idempotencyKey: `p21_batch_${i}_${suffix}`,
          requestHash: `hash-batch-${i}`,
          responseData: { i },
          expiresAt: new Date(now.getTime() - (10 + i) * MS_PER_HOUR),
        },
      });
      createdBatch.push(rec.id);
      idempIds.push(rec.id);
    }

    // Batch limit of 2 deletes at most 2 rows
    const batchRes = await cleanupExpiredRecords({ now, batchSize: 2 }, prisma);
    assert.equal(batchRes.deleted.idempotencyRecords, 2);

    // Concurrent cleanup runs cleanly without conflict
    const [c1, c2] = await Promise.all([
      cleanupExpiredRecords({ now, batchSize: 10 }, prisma),
      cleanupExpiredRecords({ now, batchSize: 10 }, prisma),
    ]);
    assert.equal(
      c1.deleted.idempotencyRecords + c2.deleted.idempotencyRecords,
      2,
    );

    const remaining = await prisma.idempotencyRecord.count({
      where: { id: { in: createdBatch } },
    });
    assert.equal(remaining, 0);
  });
});
