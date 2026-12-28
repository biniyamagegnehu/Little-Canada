import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl, publicEnv } from "@/lib/config/env";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import { hashPassword } from "@/features/auth/password";
import { createStaffSession } from "@/features/auth/session";
import { GET as verifyTableGet } from "@/app/api/tables/verify/route";
import {
  GET as listTablesGet,
  POST as createTablePost,
} from "@/app/api/admin/tables/route";
import {
  DELETE as deleteTableDelete,
  GET as getTableGet,
  PATCH as updateTablePatch,
} from "@/app/api/admin/tables/[id]/route";

function makeRequest(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    origin?: string;
    extraHeaders?: Record<string, string>;
  } = {},
): NextRequest {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    host: "localhost:3000",
    ...(options.token ? { cookie: `${SESSION_COOKIE_NAME}=${options.token}` } : {}),
    ...options.extraHeaders,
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

describe("Phase 4.1 — Table & QR Management Backend", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const createdTableIds: string[] = [];
  const createdSessionIds: string[] = [];

  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const passwordHash = await hashPassword("TableTest#2026!");
    const createRoleUser = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          name: `Table ${role}`,
          email: `table_${role.toLowerCase()}_${suffix}@littlecanada.local`,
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
    if (createdSessionIds.length > 0) {
      await prisma.tableSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
    if (createdTableIds.length > 0) {
      await prisma.restaurantTable.deleteMany({
        where: { id: { in: createdTableIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await prisma.$disconnect();
    await pool.end();
  });

  it("creates tables with permanent non-sequential QR identities and preserves qrToken across edits and toggles", async () => {
    const createRes1 = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: `T1-${suffix}` },
      }),
    );
    assert.equal(createRes1.status, 201);
    const t1 = (await createRes1.json()).data.table;
    createdTableIds.push(t1.id);

    const createRes2 = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: `T2-${suffix}` },
      }),
    );
    assert.equal(createRes2.status, 201);
    const t2 = (await createRes2.json()).data.table;
    createdTableIds.push(t2.id);

    // Unique, non-sequential QR tokens distinct from DB IDs
    assert.ok(t1.qrToken.length >= 20);
    assert.notEqual(t1.qrToken, t1.id);
    assert.notEqual(t1.qrToken, t2.qrToken);

    const expectedBase = publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
    assert.equal(t1.qrUrl, `${expectedBase}/t/${encodeURIComponent(t1.qrToken)}`);

    // Duplicate tableNumber (case-insensitive) -> 409
    const dupRes = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: `  t1-${suffix}  ` },
      }),
    );
    assert.equal(dupRes.status, 409);

    // Invalid input -> 400
    const badRes = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: "" },
      }),
    );
    assert.equal(badRes.status, 400);

    // Edit tableNumber -> qrToken stays identical
    const renameRes = await updateTablePatch(
      makeRequest(`/api/admin/tables/${t1.id}`, {
        method: "PATCH",
        token: adminToken,
        body: { tableNumber: `Patio-${suffix}` },
      }),
      { params: Promise.resolve({ id: t1.id }) },
    );
    assert.equal(renameRes.status, 200);
    const renamed = (await renameRes.json()).data.table;
    assert.equal(renamed.tableNumber, `Patio-${suffix}`);
    assert.equal(renamed.qrToken, t1.qrToken);

    // Deactivate and reactivate -> qrToken stays identical
    const deactivateRes = await updateTablePatch(
      makeRequest(`/api/admin/tables/${t1.id}`, {
        method: "PATCH",
        token: adminToken,
        body: { isActive: false },
      }),
      { params: Promise.resolve({ id: t1.id }) },
    );
    assert.equal(deactivateRes.status, 200);
    assert.equal((await deactivateRes.json()).data.table.qrToken, t1.qrToken);

    const reactivateRes = await updateTablePatch(
      makeRequest(`/api/admin/tables/${t1.id}`, {
        method: "PATCH",
        token: adminToken,
        body: { isActive: true },
      }),
      { params: Promise.resolve({ id: t1.id }) },
    );
    assert.equal(reactivateRes.status, 200);
    assert.equal((await reactivateRes.json()).data.table.qrToken, t1.qrToken);
  });

  it("supports listing, filtering, pagination, retrieval, and safe deletion behavior", async () => {
    const createRes = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: `Del-${suffix}`, isActive: true },
      }),
    );
    const tableId = (await createRes.json()).data.table.id as string;
    createdTableIds.push(tableId);

    // List with search + filter + pagination
    const listRes = await listTablesGet(
      makeRequest(
        `/api/admin/tables?search=${encodeURIComponent(`Del-${suffix}`)}&isActive=true&page=1&pageSize=10`,
        { token: staffToken },
      ),
    );
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.data.items.length, 1);

    // Get by ID
    const getRes = await getTableGet(
      makeRequest(`/api/admin/tables/${tableId}`, { token: staffToken }),
      { params: Promise.resolve({ id: tableId }) },
    );
    assert.equal(getRes.status, 200);

    // Create a TableSession referencing this table -> delete must fail with 409
    const session = await prisma.tableSession.create({
      data: { tableId, status: "OPEN" },
    });
    createdSessionIds.push(session.id);

    const blockedDelete = await deleteTableDelete(
      makeRequest(`/api/admin/tables/${tableId}`, {
        method: "DELETE",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: tableId }) },
    );
    assert.equal(blockedDelete.status, 409);

    // Delete clean table with no sessions -> 200
    const cleanRes = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: `CleanDel-${suffix}` },
      }),
    );
    const cleanId = (await cleanRes.json()).data.table.id as string;
    const okDelete = await deleteTableDelete(
      makeRequest(`/api/admin/tables/${cleanId}`, {
        method: "DELETE",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: cleanId }) },
    );
    assert.equal(okDelete.status, 200);
  });

  it("verifies public QR identifiers without auth and omits private database info", async () => {
    const activeRes = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: `PubA-${suffix}`, isActive: true },
      }),
    );
    const activeTable = (await activeRes.json()).data.table;
    createdTableIds.push(activeTable.id);

    const inactiveRes = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: `PubI-${suffix}`, isActive: false },
      }),
    );
    const inactiveTable = (await inactiveRes.json()).data.table;
    createdTableIds.push(inactiveTable.id);

    // Valid active table without open session -> 200, canOrder: false, status: NO_OPEN_SESSION
    const verifyNoSession = await verifyTableGet(
      makeRequest(`/api/tables/verify?qrToken=${encodeURIComponent(activeTable.qrToken)}`),
    );
    assert.equal(verifyNoSession.status, 200);
    const noSessionJson = await verifyNoSession.json();
    assert.equal(noSessionJson.data.tableNumber, `PubA-${suffix}`);
    assert.equal(noSessionJson.data.isActive, true);
    assert.equal(noSessionJson.data.hasOpenSession, false);
    assert.equal(noSessionJson.data.canOrder, false);
    assert.equal(noSessionJson.data.canProceed, false);
    assert.equal(noSessionJson.data.status, "NO_OPEN_SESSION");
    assert.equal("id" in noSessionJson.data, false);
    assert.equal("qrToken" in noSessionJson.data, false);

    // Open a session -> 200, canOrder: true, status: AVAILABLE
    const openSession = await prisma.tableSession.create({
      data: {
        tableId: activeTable.id,
        status: "OPEN",
        openedById: createdUserIds[0]!,
      },
    });
    try {
      const verifyActive = await verifyTableGet(
        makeRequest(`/api/tables/verify?qrToken=${encodeURIComponent(activeTable.qrToken)}`),
      );
      assert.equal(verifyActive.status, 200);
      const activeJson = await verifyActive.json();
      assert.equal(activeJson.data.tableNumber, `PubA-${suffix}`);
      assert.equal(activeJson.data.isActive, true);
      assert.equal(activeJson.data.hasOpenSession, true);
      assert.equal(activeJson.data.canOrder, true);
      assert.equal(activeJson.data.canProceed, true);
      assert.equal(activeJson.data.status, "AVAILABLE");
      assert.equal("id" in activeJson.data, false);
      assert.equal("qrToken" in activeJson.data, false);
      assert.equal("sessionId" in activeJson.data, false);
    } finally {
      await prisma.tableSession.delete({ where: { id: openSession.id } });
    }

    // Inactive table -> 200, canOrder: false, status: INACTIVE
    const verifyInactive = await verifyTableGet(
      makeRequest(`/api/tables/verify?qrToken=${encodeURIComponent(inactiveTable.qrToken)}`),
    );
    assert.equal(verifyInactive.status, 200);
    const inactiveJson = await verifyInactive.json();
    assert.equal(inactiveJson.data.tableNumber, `PubI-${suffix}`);
    assert.equal(inactiveJson.data.isActive, false);
    assert.equal(inactiveJson.data.hasOpenSession, false);
    assert.equal(inactiveJson.data.canOrder, false);
    assert.equal(inactiveJson.data.canProceed, false);
    assert.equal(inactiveJson.data.status, "INACTIVE");

    // Unknown QR -> 404; missing QR -> 400
    assert.equal(
      (
        await verifyTableGet(
          makeRequest(`/api/tables/verify?qrToken=unknown_${suffix}`),
        )
      ).status,
      404,
    );
    assert.equal(
      (await verifyTableGet(makeRequest("/api/tables/verify"))).status,
      400,
    );
  });

  it("enforces read-only table access for STAFF, full management for ADMIN, denies KITCHEN/unauth, and checks CSRF", async () => {
    // Seed a table as ADMIN for read/mutation boundary checks
    const seedRes = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: `Rbac-${suffix}` },
      }),
    );
    assert.equal(seedRes.status, 201);
    const seedTable = (await seedRes.json()).data.table;
    createdTableIds.push(seedTable.id);

    // Unauthenticated -> 401
    assert.equal(
      (await listTablesGet(makeRequest("/api/admin/tables"))).status,
      401,
    );
    assert.equal(
      (
        await createTablePost(
          makeRequest("/api/admin/tables", {
            method: "POST",
            body: { tableNumber: `Unauth-${suffix}` },
          }),
        )
      ).status,
      401,
    );

    // KITCHEN -> 403 on all table endpoints even with spoofed x-user-role header
    assert.equal(
      (
        await listTablesGet(
          makeRequest("/api/admin/tables", {
            token: kitchenToken,
            extraHeaders: { "x-user-role": "ADMIN" },
          }),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await getTableGet(
          makeRequest(`/api/admin/tables/${seedTable.id}`, {
            token: kitchenToken,
          }),
          { params: Promise.resolve({ id: seedTable.id }) },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await createTablePost(
          makeRequest("/api/admin/tables", {
            method: "POST",
            token: kitchenToken,
            body: { tableNumber: `Kit-${suffix}` },
            extraHeaders: { "x-user-role": "ADMIN" },
          }),
        )
      ).status,
      403,
    );

    // STAFF -> 200 on operational reads (list & detail)
    assert.equal(
      (await listTablesGet(makeRequest("/api/admin/tables", { token: staffToken })))
        .status,
      200,
    );
    assert.equal(
      (
        await getTableGet(
          makeRequest(`/api/admin/tables/${seedTable.id}`, {
            token: staffToken,
          }),
          { params: Promise.resolve({ id: seedTable.id }) },
        )
      ).status,
      200,
    );

    // STAFF -> 403 on all table/QR management mutations (create, edit, deactivate, delete)
    assert.equal(
      (
        await createTablePost(
          makeRequest("/api/admin/tables", {
            method: "POST",
            token: staffToken,
            body: { tableNumber: `StaffDenied-${suffix}` },
            extraHeaders: { "x-user-role": "ADMIN" },
          }),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await updateTablePatch(
          makeRequest(`/api/admin/tables/${seedTable.id}`, {
            method: "PATCH",
            token: staffToken,
            body: { tableNumber: `StaffEdited-${suffix}` },
            extraHeaders: { "x-user-role": "ADMIN" },
          }),
          { params: Promise.resolve({ id: seedTable.id }) },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await updateTablePatch(
          makeRequest(`/api/admin/tables/${seedTable.id}`, {
            method: "PATCH",
            token: staffToken,
            body: { isActive: false },
          }),
          { params: Promise.resolve({ id: seedTable.id }) },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await deleteTableDelete(
          makeRequest(`/api/admin/tables/${seedTable.id}`, {
            method: "DELETE",
            token: staffToken,
          }),
          { params: Promise.resolve({ id: seedTable.id }) },
        )
      ).status,
      403,
    );

    // Cross-origin state-changing request -> 403
    assert.equal(
      (
        await createTablePost(
          makeRequest("/api/admin/tables", {
            method: "POST",
            token: adminToken,
            origin: "https://evil.example",
            body: { tableNumber: `Csrf-${suffix}` },
          }),
        )
      ).status,
      403,
    );
  });
});
