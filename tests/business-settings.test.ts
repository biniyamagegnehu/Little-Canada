import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import { hashPassword } from "@/features/auth/password";
import { createStaffSession } from "@/features/auth/session";
import { DEFAULT_OPENING_HOURS } from "@/features/business-settings/defaults";
import { GET as publicSettingsGet } from "@/app/api/business-settings/route";
import {
  GET as adminSettingsGet,
  PATCH as adminSettingsPatch,
} from "@/app/api/admin/business-settings/route";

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

describe("Priority 3 — ADMIN Business Settings Management", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";
  let originalSettings: Awaited<
    ReturnType<PrismaClient["businessSettings"]["findUnique"]>
  > = null;

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    originalSettings = await prisma.businessSettings.findUnique({
      where: { id: "default" },
    });

    const passwordHash = await hashPassword("BizSettings#2026");
    const createRoleUser = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          name: `Biz ${role}`,
          email: `biz_${role.toLowerCase()}_${suffix}@littlecanada.local`,
          passwordHash,
          role,
          isActive: true,
        },
      });
      createdUserIds.push(user.id);
      const session = await createStaffSession(user.id, prisma);
      return session.rawToken;
    };

    adminToken = await createRoleUser("ADMIN");
    staffToken = await createRoleUser("STAFF");
    kitchenToken = await createRoleUser("KITCHEN");
  });

  after(async () => {
    if (originalSettings) {
      await prisma.businessSettings.update({
        where: { id: "default" },
        data: {
          businessName: originalSettings.businessName,
          tagline: originalSettings.tagline,
          shortDescription: originalSettings.shortDescription,
          aboutIntro: originalSettings.aboutIntro,
          phoneDisplay: originalSettings.phoneDisplay,
          email: originalSettings.email,
          address: originalSettings.address,
          mapsUrl: originalSettings.mapsUrl,
          mapsEmbedUrl: originalSettings.mapsEmbedUrl,
          tiktokUrl: originalSettings.tiktokUrl,
          instagramUrl: originalSettings.instagramUrl,
          facebookUrl: originalSettings.facebookUrl,
          whatsappNumber: originalSettings.whatsappNumber,
          whatsappMessage: originalSettings.whatsappMessage,
          logoUrl: originalSettings.logoUrl,
          coverImageUrl: originalSettings.coverImageUrl,
          isTemporarilyClosed: originalSettings.isTemporarilyClosed,
          openingHours:
            originalSettings.openingHours as unknown as Prisma.InputJsonValue,
        },
      });
    } else {
      await prisma.businessSettings.deleteMany({ where: { id: "default" } });
    }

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

  it("enforces ADMIN-only access on /api/admin/business-settings while allowing public GET /api/business-settings", async () => {
    // Public GET succeeds and omits internal metadata
    const pubRes = await publicSettingsGet();
    assert.equal(pubRes.status, 200);
    const pubJson = await pubRes.json();
    assert.equal("id" in pubJson.data.settings, false);
    assert.equal("updatedAt" in pubJson.data.settings, false);
    assert.ok(pubJson.data.settings.businessName);

    // Unauth -> 401
    assert.equal(
      (await adminSettingsGet(makeRequest("/api/admin/business-settings")))
        .status,
      401,
    );
    assert.equal(
      (
        await adminSettingsPatch(
          makeRequest("/api/admin/business-settings", {
            method: "PATCH",
            body: { businessName: "No Auth" },
          }),
        )
      ).status,
      401,
    );

    // STAFF & KITCHEN -> 403
    for (const token of [staffToken, kitchenToken]) {
      assert.equal(
        (
          await adminSettingsGet(
            makeRequest("/api/admin/business-settings", { token }),
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await adminSettingsPatch(
            makeRequest("/api/admin/business-settings", {
              method: "PATCH",
              token,
              body: { businessName: "Blocked Update" },
            }),
          )
        ).status,
        403,
      );
    }

    // Cross-origin CSRF -> 403
    assert.equal(
      (
        await adminSettingsPatch(
          makeRequest("/api/admin/business-settings", {
            method: "PATCH",
            token: adminToken,
            origin: "https://evil.example",
            body: { businessName: "CSRF Attempt" },
          }),
        )
      ).status,
      403,
    );
  });

  it("validates URLs, phone numbers, and opening hours", async () => {
    // Unsafe URL scheme -> 400
    assert.equal(
      (
        await adminSettingsPatch(
          makeRequest("/api/admin/business-settings", {
            method: "PATCH",
            token: adminToken,
            body: { tiktokUrl: "javascript:alert(1)" },
          }),
        )
      ).status,
      400,
    );

    // Invalid phone -> 400
    assert.equal(
      (
        await adminSettingsPatch(
          makeRequest("/api/admin/business-settings", {
            method: "PATCH",
            token: adminToken,
            body: { phoneDisplay: "abc" },
          }),
        )
      ).status,
      400,
    );

    // Invalid hours (close before open) -> 400
    const badHours = DEFAULT_OPENING_HOURS.map((d) =>
      d.dayLabel === "Monday"
        ? { ...d, isClosed: false, openTime: "20:00", closeTime: "08:00" }
        : d,
    );
    assert.equal(
      (
        await adminSettingsPatch(
          makeRequest("/api/admin/business-settings", {
            method: "PATCH",
            token: adminToken,
            body: { openingHours: badHours },
          }),
        )
      ).status,
      400,
    );

    // Missing days -> 400
    assert.equal(
      (
        await adminSettingsPatch(
          makeRequest("/api/admin/business-settings", {
            method: "PATCH",
            token: adminToken,
            body: { openingHours: DEFAULT_OPENING_HOURS.slice(0, 5) },
          }),
        )
      ).status,
      400,
    );
  });

  it("persists valid settings, closed days, and exposes updates through public endpoint", async () => {
    const customHours = DEFAULT_OPENING_HOURS.map((d) =>
      d.dayLabel === "Sunday" ? { ...d, isClosed: true } : d,
    );

    const patchRes = await adminSettingsPatch(
      makeRequest("/api/admin/business-settings", {
        method: "PATCH",
        token: adminToken,
        body: {
          businessName: "Little Canada Café",
          phoneDisplay: "0988984865",
          address: "Unity University, Addis Ababa 1000",
          tiktokUrl: "https://www.tiktok.com/@little.canada16",
          isTemporarilyClosed: true,
          openingHours: customHours,
        },
      }),
    );
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()).data.settings;
    assert.equal(patched.businessName, "Little Canada Café");
    assert.equal(patched.isTemporarilyClosed, true);

    const pubRes = await publicSettingsGet();
    assert.equal(pubRes.status, 200);
    const pub = (await pubRes.json()).data.settings;
    assert.equal(pub.businessName, "Little Canada Café");
    assert.equal(pub.isTemporarilyClosed, true);
    const sunday = pub.openingHours.find(
      (d: { dayLabel: string }) => d.dayLabel === "Sunday",
    );
    assert.equal(sunday.isClosed, true);
  });
});
