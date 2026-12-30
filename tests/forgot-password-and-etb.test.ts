import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { formatEtb, formatEtbCompact } from "@/lib/utils/currency";
import { formatCurrency } from "@/features/menu/menu-client";
import { formatReportCurrency } from "@/features/reports/reports-client";
import { authenticateStaffCredentials } from "@/features/auth/auth";
import {
  createLinkedTestUser,
  createMockSupabaseFetch,
  createTestSupabaseAuthUserId,
  MOCK_SUPABASE_CONFIG,
} from "./helpers/auth-test-helpers";
import {
  completeAdminPasswordReset,
  hashResetToken,
  requestAdminPasswordReset,
} from "@/features/auth/password-reset";
import {
  createStaffSession,
  validateStaffSession,
} from "@/features/auth/session";

describe("Phase 17 — ADMIN Forgot Password & ETB Currency", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const mockUsers = new Map<string, { id: string; password: string }>();
  const supabaseOpts = {
    config: MOCK_SUPABASE_CONFIG,
    fetchFn: createMockSupabaseFetch({ users: mockUsers }),
  };
  let adminId = "";
  let adminEmail = "";
  let staffEmail = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const adminUuid = createTestSupabaseAuthUserId();
    const admin = await createLinkedTestUser(prisma, {
      name: "Reset Admin",
      email: `reset_admin_${suffix}@littlecanada.local`,
      role: "ADMIN",
      isActive: true,
      supabaseAuthUserId: adminUuid,
    });
    createdUserIds.push(admin.id);
    adminId = admin.id;
    adminEmail = admin.email;
    mockUsers.set(adminEmail, { id: adminUuid, password: "InitialAdmin#2026" });

    const staff = await createLinkedTestUser(prisma, {
      name: "Reset Staff",
      email: `reset_staff_${suffix}@littlecanada.local`,
      role: "STAFF",
      isActive: true,
    });
    createdUserIds.push(staff.id);
    staffEmail = staff.email;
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

  it("formats ETB consistently without changing stored values or converting currencies", () => {
    assert.equal(formatEtb("1250"), "ETB 1,250.00");
    assert.equal(formatEtb(1250), "ETB 1,250.00");
    assert.equal(formatEtb("49.5"), "ETB 49.50");
    assert.equal(formatEtb(0), "ETB 0.00");
    assert.equal(formatCurrency("350.00"), "ETB 350.00");
    assert.equal(formatReportCurrency("2400.75"), "ETB 2,400.75");
    assert.equal(formatReportCurrency(null), "—");
    assert.equal(formatEtbCompact(1500), "ETB 1.5k");
    assert.equal(formatEtbCompact(450), "ETB 450");
  });

  it("prevents email enumeration for unknown and non-ADMIN emails", async () => {
    let emailsSent = 0;
    const mockSend = async () => {
      emailsSent += 1;
      return { sent: true, configured: true };
    };

    const unknownRes = await requestAdminPasswordReset(
      `unknown_${suffix}@littlecanada.local`,
      "test-ip",
      prisma,
      mockSend,
      { skipRateLimit: true },
    );
    const staffRes = await requestAdminPasswordReset(
      staffEmail,
      "test-ip",
      prisma,
      mockSend,
      { skipRateLimit: true },
    );

    assert.equal(unknownRes.message, staffRes.message);
    assert.equal(emailsSent, 0);
  });

  it("reports honest unconfigured email provider state without claiming email was sent", async () => {
    const res = await requestAdminPasswordReset(
      adminEmail,
      "test-ip",
      prisma,
      async () => ({
        sent: false,
        configured: false,
        error: "Email provider is not configured.",
      }),
      { skipRateLimit: true },
    );
    assert.equal(res.emailConfigured, false);
    assert.equal(res.emailSent, false);
  });

  it("completes single-use ADMIN password reset, rejects expired/invalid/reused tokens, revokes sessions, and audits", async () => {
    let capturedResetUrl = "";
    const reqRes = await requestAdminPasswordReset(
      adminEmail,
      "test-ip",
      prisma,
      async ({ resetUrl }) => {
        capturedResetUrl = resetUrl;
        return { sent: true, configured: true };
      },
      { skipRateLimit: true },
    );
    assert.equal(reqRes.emailSent, true);
    const token = new URL(capturedResetUrl).searchParams.get("token") ?? "";
    assert.ok(token.length >= 20);

    // Invalid token rejected
    await assert.rejects(
      completeAdminPasswordReset("nonexistent-token-value", "NewAdmin#2027", prisma),
    );

    // Expired token rejected
    const expiredRaw = `expired_${suffix}_token_value`;
    await prisma.passwordResetToken.create({
      data: {
        userId: adminId,
        tokenHash: hashResetToken(expiredRaw),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    await assert.rejects(
      completeAdminPasswordReset(expiredRaw, "NewAdmin#2027", prisma),
    );

    // Create active session before reset
    const activeSession = await createStaffSession(adminId, prisma);
    assert.ok(await validateStaffSession(activeSession.rawToken, prisma));

    // Valid reset succeeds and revokes all existing sessions
    const done = await completeAdminPasswordReset(
      token,
      "NewAdmin#2027",
      prisma,
      supabaseOpts,
    );
    assert.equal(done.reset, true);
    assert.ok(done.revokedSessions >= 1);
    assert.equal(
      await validateStaffSession(activeSession.rawToken, prisma),
      null,
    );

    // Reused token rejected
    await assert.rejects(
      completeAdminPasswordReset(
        token,
        "AnotherPass#2028",
        prisma,
        supabaseOpts,
      ),
    );

    // Old password fails, new password succeeds
    await assert.rejects(
      authenticateStaffCredentials(
        adminEmail,
        "InitialAdmin#2026",
        prisma,
        supabaseOpts,
      ),
    );
    const authed = await authenticateStaffCredentials(
      adminEmail,
      "NewAdmin#2027",
      prisma,
      supabaseOpts,
    );
    assert.equal(authed.id, adminId);

    // Audit logs recorded
    const logs = await prisma.auditLog.findMany({
      where: {
        userId: adminId,
        action: {
          in: [
            "ADMIN_PASSWORD_RESET_REQUESTED",
            "ADMIN_PASSWORD_RESET_COMPLETED",
          ],
        },
      },
    });
    assert.ok(logs.length >= 2);
  });
});
