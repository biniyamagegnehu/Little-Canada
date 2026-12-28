import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { getNavItemsForRole } from "@/features/auth/navigation";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import {
  buildTableQrFilename,
  createAdminTable,
  deleteAdminTable,
  fetchAdminTables,
  generateTableQrDataUrl,
  updateAdminTable,
  validateTableForm,
} from "@/features/tables/table-client";

describe("Phase 4.2 — Table & QR Management Frontend", () => {
  it("enables /admin/tables navigation for ADMIN and STAFF only, and protects layout with TABLES_AND_SESSIONS", () => {
    const adminTablesNav = getNavItemsForRole("ADMIN").find(
      (i) => i.href === "/admin/tables",
    );
    const staffTablesNav = getNavItemsForRole("STAFF").find(
      (i) => i.href === "/admin/tables",
    );
    const kitchenTablesNav = getNavItemsForRole("KITCHEN").find((i) =>
      i.href.includes("tables"),
    );

    assert.ok(adminTablesNav?.isAvailable);
    assert.ok(staffTablesNav?.isAvailable);
    assert.equal(kitchenTablesNav, undefined);

    const tablesLayoutSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "app",
        "(staff)",
        "admin",
        "tables",
        "layout.tsx",
      ),
      "utf8",
    );
    assert.ok(tablesLayoutSrc.includes("ROLE_POLICIES.TABLES_AND_SESSIONS"));
    assert.deepEqual(ROLE_POLICIES.TABLES_AND_SESSIONS, ["ADMIN", "STAFF"]);
    assert.deepEqual(ROLE_POLICIES.TABLES_MANAGEMENT, ["ADMIN"]);

    const tablesPageSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "app",
        "(staff)",
        "admin",
        "tables",
        "page.tsx",
      ),
      "utf8",
    );
    assert.ok(tablesPageSrc.includes('canManageTables={user?.role === "ADMIN"}'));
  });

  it("validates table form inputs consistently with backend rules", () => {
    const empty = validateTableForm({ tableNumber: "   ", isActive: true });
    assert.equal(empty.valid, false);
    if (!empty.valid) {
      assert.ok(empty.fieldErrors.tableNumber);
    }

    const tooLong = validateTableForm({
      tableNumber: "T".repeat(41),
      isActive: true,
    });
    assert.equal(tooLong.valid, false);

    const valid = validateTableForm({
      tableNumber: "  Table 01 ",
      isActive: true,
    });
    assert.equal(valid.valid, true);
    if (valid.valid) {
      assert.equal(valid.data.tableNumber, "Table 01");
      assert.equal(valid.data.isActive, true);
    }
  });

  it("generates high-contrast PNG QR data URLs and print-friendly filenames", async () => {
    const qrUrl = "https://littlecanada.example/t/abc123permanentToken";
    const dataUrl = await generateTableQrDataUrl(qrUrl);

    assert.ok(dataUrl.startsWith("data:image/png;base64,"));
    assert.equal(buildTableQrFilename("Table 01"), "little-canada-table-01.png");
    assert.equal(buildTableQrFilename("Patio #2"), "little-canada-patio-2.png");
  });

  it("handles list, search, filter, pagination, create, edit, QR preservation, 409 delete, and network errors", async () => {
    const calls: Array<{ url: string; method: string; credentials?: string }> =
      [];
    const permanentQr = "permQrToken123456789012";
    const permanentUrl = `http://localhost:3000/t/${permanentQr}`;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      calls.push({ url, method, credentials: init?.credentials });

      if (url.startsWith("/api/admin/tables?") && method === "GET") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [
                {
                  id: "tbl_1",
                  tableNumber: "Table 1",
                  qrToken: permanentQr,
                  qrUrl: permanentUrl,
                  isActive: true,
                  sessionCount: 1,
                  createdAt: "2026-12-02T00:00:00.000Z",
                  updatedAt: "2026-12-02T00:00:00.000Z",
                },
              ],
              pagination: { page: 2, pageSize: 20, total: 25, totalPages: 2 },
            },
          }),
          { status: 200 },
        );
      }

      if (url === "/api/admin/tables" && method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              table: {
                id: "tbl_2",
                tableNumber: "Table 2",
                qrToken: permanentQr,
                qrUrl: permanentUrl,
                isActive: true,
                sessionCount: 0,
                createdAt: "2026-12-02T00:00:00.000Z",
                updatedAt: "2026-12-02T00:00:00.000Z",
              },
            },
          }),
          { status: 201 },
        );
      }

      if (url === "/api/admin/tables/tbl_1" && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          tableNumber?: string;
          isActive?: boolean;
        };
        if (body.tableNumber === "Duplicate") {
          return new Response(
            JSON.stringify({
              success: false,
              error: {
                code: "CONFLICT",
                message: "A table with this number or name already exists.",
              },
            }),
            { status: 409 },
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              table: {
                id: "tbl_1",
                tableNumber: body.tableNumber ?? "Table 1",
                qrToken: permanentQr,
                qrUrl: permanentUrl,
                isActive: body.isActive ?? true,
                sessionCount: 1,
                createdAt: "2026-12-02T00:00:00.000Z",
                updatedAt: "2026-12-02T00:00:00.000Z",
              },
            },
          }),
          { status: 200 },
        );
      }

      if (url === "/api/admin/tables/tbl_1" && method === "DELETE") {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "CONFLICT",
              message:
                "Cannot delete table with existing session history. Deactivate the table instead.",
            },
          }),
          { status: 409 },
        );
      }

      return new Response(
        JSON.stringify({
          success: false,
          error: { code: "UNAUTHORIZED", message: "Authentication required." },
        }),
        { status: 401 },
      );
    };

    // Search + filter + pagination
    const listRes = await fetchAdminTables(
      { search: "Table", isActive: "true", page: 2, pageSize: 20 },
      mockFetch,
    );
    assert.equal(listRes.ok, true);
    assert.ok(calls[0]?.url.includes("search=Table"));
    assert.ok(calls[0]?.url.includes("isActive=true"));
    assert.ok(calls[0]?.url.includes("page=2"));
    assert.equal(calls[0]?.credentials, "same-origin");

    // Create table
    const created = await createAdminTable(
      { tableNumber: "Table 2", isActive: true },
      mockFetch,
    );
    assert.equal(created.ok, true);

    // Rename & deactivate preserve permanent QR URL
    const renamed = await updateAdminTable(
      "tbl_1",
      { tableNumber: "Patio 1" },
      mockFetch,
    );
    assert.equal(renamed.ok, true);
    if (renamed.ok) {
      assert.equal(renamed.data.table.qrUrl, permanentUrl);
    }

    const dupEdit = await updateAdminTable(
      "tbl_1",
      { tableNumber: "Duplicate" },
      mockFetch,
    );
    assert.equal(dupEdit.ok, false);
    if (!dupEdit.ok) {
      assert.equal(dupEdit.status, 409);
    }

    // Delete 409 Conflict
    const blockedDel = await deleteAdminTable("tbl_1", mockFetch);
    assert.equal(blockedDel.ok, false);
    if (!blockedDel.ok) {
      assert.equal(blockedDel.status, 409);
      assert.ok(blockedDel.message.includes("session history"));
    }

    // Network failure
    const netFail = await fetchAdminTables({}, async () => {
      throw new TypeError("Failed to fetch");
    });
    assert.equal(netFail.ok, false);
    if (!netFail.ok) {
      assert.equal(netFail.status, 0);
      assert.ok(netFail.message.includes("Network error"));
    }
  });

  it("verifies TableManager and TableQrDialog UI states, copy, download, and delete confirmation", () => {
    const dialogHtml = renderToStaticMarkup(
      ConfirmDeleteDialog({
        open: true,
        title: "Delete table",
        description:
          "Tables with session history cannot be deleted; deactivate them instead.",
        isDeleting: false,
        errorMessage:
          "Cannot delete table with existing session history. Deactivate the table instead.",
        onCancel: () => {},
        onConfirm: () => {},
      }),
    );
    assert.ok(dialogHtml.includes("Delete table"));
    assert.ok(dialogHtml.includes("session history"));

    const mgrSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "tables",
        "components",
        "table-manager.tsx",
      ),
      "utf8",
    );
    const qrDialogSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "tables",
        "components",
        "table-qr-dialog.tsx",
      ),
      "utf8",
    );

    assert.ok(mgrSrc.includes("Add Table"));
    assert.ok(mgrSrc.includes("Loading tables..."));
    assert.ok(mgrSrc.includes("No tables found."));
    assert.ok(mgrSrc.includes("View QR"));
    assert.ok(mgrSrc.includes("ConfirmDeleteDialog"));
    assert.ok(qrDialogSrc.includes("Copy URL"));
    assert.ok(qrDialogSrc.includes("Download QR PNG"));
    assert.ok(qrDialogSrc.includes("navigator.clipboard.writeText"));
  });
});
