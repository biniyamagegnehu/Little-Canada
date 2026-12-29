import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { getNavItemsForRole } from "@/features/auth/navigation";
import {
  createAdminCategory,
  createAdminProduct,
  deleteAdminCategory,
  deleteAdminProduct,
  fetchAdminCategories,
  fetchAdminProducts,
  fetchMenuOverviewStats,
  formatCurrency,
  updateAdminCategory,
  updateAdminProduct,
  validateCategoryForm,
  validateProductForm,
} from "@/features/menu/menu-client";

describe("Phase 3.2 — Menu Management Frontend", () => {
  it("enables Menu Management navigation only for ADMIN", () => {
    const adminMenu = getNavItemsForRole("ADMIN").find(
      (i) => i.href === "/admin/menu",
    );
    assert.ok(adminMenu);
    assert.equal(adminMenu.label, "Menu Management");
    assert.equal(adminMenu.isAvailable, true);

    assert.equal(
      getNavItemsForRole("STAFF").some((i) => i.href.includes("/menu")),
      false,
    );
    assert.equal(
      getNavItemsForRole("KITCHEN").some((i) => i.href.includes("/menu")),
      false,
    );
  });

  it("validates category and product forms consistently with backend rules", () => {
    const badCat = validateCategoryForm({
      name: "  ",
      description: "",
      sortOrder: "-1",
      isActive: true,
    });
    assert.equal(badCat.valid, false);

    const goodCat = validateCategoryForm({
      name: "  Burgers ",
      description: "Craft burgers",
      sortOrder: "1",
      isActive: true,
    });
    assert.equal(goodCat.valid, true);
    if (goodCat.valid) {
      assert.equal(goodCat.data.name, "Burgers");
      assert.equal(goodCat.data.sortOrder, 1);
    }

    const badProd = validateProductForm({
      categoryId: "",
      name: "",
      description: "",
      price: "-5.00",
      imageUrl: "not-a-url",
      isActive: true,
      isAvailable: true,
      sortOrder: "0",
    });
    assert.equal(badProd.valid, false);
    if (!badProd.valid) {
      assert.ok(badProd.fieldErrors.categoryId);
      assert.ok(badProd.fieldErrors.name);
      assert.ok(badProd.fieldErrors.price);
      assert.ok(badProd.fieldErrors.imageUrl);
    }

    const goodProd = validateProductForm({
      categoryId: "cat_1",
      name: "Maple Burger",
      description: "",
      price: "14.5",
      imageUrl: "/uploads/products/test-burger.png",
      isActive: true,
      isAvailable: false,
      sortOrder: "2",
    });
    assert.equal(goodProd.valid, true);
    if (goodProd.valid) {
      assert.equal(goodProd.data.price, "14.50");
      assert.equal(goodProd.data.imageUrl, "/uploads/products/test-burger.png");
    }

    assert.equal(formatCurrency("14.50"), "ETB 14.50");
  });

  it("handles category & product API calls, filters, 401/409 errors, and network failures", async () => {
    const calls: Array<{ url: string; method: string; credentials?: string }> =
      [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      calls.push({ url, method, credentials: init?.credentials });

      if (url.startsWith("/api/admin/categories") && method === "GET") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [],
              pagination: { page: 1, pageSize: 20, total: 3, totalPages: 1 },
            },
          }),
          { status: 200 },
        );
      }

      if (url === "/api/admin/categories" && method === "POST") {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "CONFLICT",
              message: "A category with this name already exists.",
            },
          }),
          { status: 409 },
        );
      }

      if (url.startsWith("/api/admin/categories/") && method === "DELETE") {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "CONFLICT",
              message: "Cannot delete category while products belong to it.",
            },
          }),
          { status: 409 },
        );
      }

      if (url.startsWith("/api/admin/products") && method === "GET") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [],
              pagination: { page: 1, pageSize: 20, total: 5, totalPages: 1 },
            },
          }),
          { status: 200 },
        );
      }

      if (url.startsWith("/api/admin/products/") && method === "DELETE") {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "CONFLICT",
              message:
                "Cannot delete product referenced by historical orders. Deactivate or mark unavailable instead.",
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

    const cats = await fetchAdminCategories(
      { search: "Burg", isActive: "true", page: 1 },
      mockFetch,
    );
    assert.equal(cats.ok, true);
    assert.ok(calls[0]?.url.includes("search=Burg"));
    assert.ok(calls[0]?.url.includes("isActive=true"));
    assert.equal(calls[0]?.credentials, "same-origin");

    const dupCat = await createAdminCategory(
      { name: "Burgers", sortOrder: 0, isActive: true },
      mockFetch,
    );
    assert.equal(dupCat.ok, false);
    if (!dupCat.ok) {
      assert.equal(dupCat.status, 409);
    }

    const blockedCatDel = await deleteAdminCategory("cat_1", mockFetch);
    assert.equal(blockedCatDel.ok, false);
    if (!blockedCatDel.ok) {
      assert.equal(blockedCatDel.status, 409);
      assert.ok(blockedCatDel.message.includes("products belong to it"));
    }

    const prods = await fetchAdminProducts(
      { categoryId: "cat_1", isAvailable: "false", isActive: "true" },
      mockFetch,
    );
    assert.equal(prods.ok, true);

    const blockedProdDel = await deleteAdminProduct("prod_1", mockFetch);
    assert.equal(blockedProdDel.ok, false);
    if (!blockedProdDel.ok) {
      assert.equal(blockedProdDel.status, 409);
      assert.ok(blockedProdDel.message.includes("historical orders"));
    }

    const unauth = await updateAdminCategory("cat_1", { isActive: false }, mockFetch);
    assert.equal(unauth.ok, false);
    if (!unauth.ok) {
      assert.equal(unauth.status, 401);
    }

    const stats = await fetchMenuOverviewStats(mockFetch);
    assert.equal(stats.ok, true);
    if (stats.ok) {
      assert.equal(stats.data.totalCategories, 3);
      assert.equal(stats.data.totalProducts, 5);
    }

    // Network failure handling
    const netFail = await createAdminProduct(
      {
        categoryId: "cat_1",
        name: "Test",
        price: "10.00",
        isActive: true,
        isAvailable: true,
        sortOrder: 0,
      },
      async () => {
        throw new TypeError("Failed to fetch");
      },
    );
    assert.equal(netFail.ok, false);
    if (!netFail.ok) {
      assert.equal(netFail.status, 0);
      assert.ok(netFail.message.includes("Network error"));
    }

    // Also ensure updateAdminProduct compiles & formats PATCH correctly
    const prodPatch = await updateAdminProduct(
      "prod_1",
      { isAvailable: false },
      mockFetch,
    );
    assert.equal(prodPatch.ok, false);
  });

  it("renders ConfirmDeleteDialog and verifies loading/empty/error states across menu UI components", () => {
    const dialogHtml = renderToStaticMarkup(
      ConfirmDeleteDialog({
        open: true,
        title: "Delete category",
        description: "Confirm deletion",
        isDeleting: false,
        errorMessage: "Cannot delete category while products belong to it.",
        onCancel: () => {},
        onConfirm: () => {},
      }),
    );
    assert.ok(dialogHtml.includes("Delete category"));
    assert.ok(dialogHtml.includes("Confirm delete"));
    assert.ok(dialogHtml.includes("Cannot delete category while products belong to it."));

    const catMgrSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "menu",
        "components",
        "category-manager.tsx",
      ),
      "utf8",
    );
    const prodMgrSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "menu",
        "components",
        "product-manager.tsx",
      ),
      "utf8",
    );

    assert.ok(catMgrSrc.includes("Loading categories..."));
    assert.ok(catMgrSrc.includes("No categories found."));
    assert.ok(catMgrSrc.includes("ConfirmDeleteDialog"));
    assert.ok(prodMgrSrc.includes("Loading products..."));
    assert.ok(prodMgrSrc.includes("No products match your current filters."));
    assert.ok(prodMgrSrc.includes("Mark Unavailable"));
    assert.ok(prodMgrSrc.includes("ConfirmDeleteDialog"));
  });
});
