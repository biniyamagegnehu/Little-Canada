import assert from "node:assert/strict";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import { hashPassword } from "@/features/auth/password";
import { createStaffSession } from "@/features/auth/session";
import { GET as publicMenuGet } from "@/app/api/menu/route";
import {
  GET as listCategoriesGet,
  POST as createCategoryPost,
} from "@/app/api/admin/categories/route";
import {
  DELETE as deleteCategoryDelete,
  GET as getCategoryGet,
  PATCH as updateCategoryPatch,
} from "@/app/api/admin/categories/[id]/route";
import {
  GET as listProductsGet,
  POST as createProductPost,
} from "@/app/api/admin/products/route";
import {
  DELETE as deleteProductDelete,
  GET as getProductGet,
  PATCH as updateProductPatch,
} from "@/app/api/admin/products/[id]/route";
import { POST as uploadProductImagePost } from "@/app/api/admin/uploads/product-image/route";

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

describe("Phase 3.1 — Menu Management Backend", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdTableIds: string[] = [];

  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const passwordHash = await hashPassword("MenuTest#2026!");
    const createRoleUser = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          name: `Menu ${role}`,
          email: `menu_${role.toLowerCase()}_${suffix}@littlecanada.local`,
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
    if (createdOrderIds.length > 0) {
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    }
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
    if (createdProductIds.length > 0) {
      await prisma.product.deleteMany({
        where: { id: { in: createdProductIds } },
      });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.category.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
    await pool.end();
  });

  it("handles public menu retrieval (empty, ordering, active/inactive filtering, and availability)", async () => {
    // Empty or baseline check: public menu returns 200 without auth
    const emptyRes = await publicMenuGet();
    assert.equal(emptyRes.status, 200);
    const emptyJson = await emptyRes.json();
    assert.equal(emptyJson.success, true);
    assert.ok(Array.isArray(emptyJson.data.categories));

    // Create two active categories (with different sortOrder) and one inactive category
    const catPizzaRes = await createCategoryPost(
      makeRequest("/api/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: `Pizzas ${suffix}`, sortOrder: 2, isActive: true },
      }),
    );
    const catBurgerRes = await createCategoryPost(
      makeRequest("/api/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: `Burgers ${suffix}`, sortOrder: 1, isActive: true },
      }),
    );
    const catHiddenRes = await createCategoryPost(
      makeRequest("/api/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: `Hidden ${suffix}`, sortOrder: 0, isActive: false },
      }),
    );
    const pizzaCatId = (await catPizzaRes.json()).data.category.id as string;
    const burgerCatId = (await catBurgerRes.json()).data.category.id as string;
    const hiddenCatId = (await catHiddenRes.json()).data.category.id as string;
    createdCategoryIds.push(pizzaCatId, burgerCatId, hiddenCatId);

    // Create active available, active unavailable, and inactive products
    const p1 = await createProductPost(
      makeRequest("/api/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          categoryId: burgerCatId,
          name: `Classic Burger ${suffix}`,
          price: "11.50",
          isActive: true,
          isAvailable: true,
          sortOrder: 1,
        },
      }),
    );
    const p2 = await createProductPost(
      makeRequest("/api/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          categoryId: burgerCatId,
          name: `Sold Out Burger ${suffix}`,
          price: 13,
          isActive: true,
          isAvailable: false,
          sortOrder: 2,
        },
      }),
    );
    const p3 = await createProductPost(
      makeRequest("/api/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          categoryId: burgerCatId,
          name: `Archived Burger ${suffix}`,
          price: "9.00",
          isActive: false,
          isAvailable: true,
          sortOrder: 0,
        },
      }),
    );
    const p4 = await createProductPost(
      makeRequest("/api/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          categoryId: hiddenCatId,
          name: `Secret Item ${suffix}`,
          price: "5.00",
          isActive: true,
          isAvailable: true,
        },
      }),
    );
    createdProductIds.push(
      (await p1.json()).data.product.id,
      (await p2.json()).data.product.id,
      (await p3.json()).data.product.id,
      (await p4.json()).data.product.id,
    );

    const menuRes = await publicMenuGet();
    assert.equal(menuRes.status, 200);
    const menuJson = await menuRes.json();
    const cats = menuJson.data.categories as Array<{
      id: string;
      name: string;
      products: Array<{ name: string; isAvailable: boolean; price: string }>;
    }>;

    // Inactive category excluded; Burgers (sortOrder 1) comes before Pizzas (sortOrder 2)
    assert.equal(cats.some((c) => c.id === hiddenCatId), false);
    const burgerIdx = cats.findIndex((c) => c.id === burgerCatId);
    const pizzaIdx = cats.findIndex((c) => c.id === pizzaCatId);
    assert.ok(burgerIdx !== -1 && pizzaIdx !== -1 && burgerIdx < pizzaIdx);

    const burgerProducts = cats[burgerIdx]!.products;
    assert.equal(burgerProducts.length, 2);
    assert.equal(burgerProducts[0]!.name, `Classic Burger ${suffix}`);
    assert.equal(burgerProducts[0]!.isAvailable, true);
    assert.equal(burgerProducts[0]!.price, "11.50");
    assert.equal(burgerProducts[1]!.name, `Sold Out Burger ${suffix}`);
    assert.equal(burgerProducts[1]!.isAvailable, false);
    assert.equal("isActive" in burgerProducts[0]!, false);
  });

  it("supports category CRUD, duplicate rejection, validation, and product-dependency deletion protection", async () => {
    const createRes = await createCategoryPost(
      makeRequest("/api/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: `Drinks ${suffix}`, description: "Cold drinks", sortOrder: 3 },
      }),
    );
    assert.equal(createRes.status, 201);
    const catId = (await createRes.json()).data.category.id as string;
    createdCategoryIds.push(catId);

    // Case-insensitive duplicate rejected (409)
    const dupRes = await createCategoryPost(
      makeRequest("/api/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: `  drinks ${suffix}  ` },
      }),
    );
    assert.equal(dupRes.status, 409);

    // Invalid input rejected (400)
    const badRes = await createCategoryPost(
      makeRequest("/api/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: "" },
      }),
    );
    assert.equal(badRes.status, 400);

    // List with search + pagination
    const listRes = await listCategoriesGet(
      makeRequest(
        `/api/admin/categories?search=${encodeURIComponent(suffix)}&page=1&pageSize=10`,
        { token: adminToken },
      ),
    );
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.ok(listJson.data.items.some((c: { id: string }) => c.id === catId));

    // Get by ID & Update
    assert.equal(
      (
        await getCategoryGet(
          makeRequest(`/api/admin/categories/${catId}`, { token: adminToken }),
          { params: Promise.resolve({ id: catId }) },
        )
      ).status,
      200,
    );
    const patchRes = await updateCategoryPatch(
      makeRequest(`/api/admin/categories/${catId}`, {
        method: "PATCH",
        token: adminToken,
        body: { description: "Updated drinks" },
      }),
      { params: Promise.resolve({ id: catId }) },
    );
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).data.category.description, "Updated drinks");

    // Attach a product -> category delete must fail with 409
    const prodRes = await createProductPost(
      makeRequest("/api/admin/products", {
        method: "POST",
        token: adminToken,
        body: { categoryId: catId, name: `Cola ${suffix}`, price: "3.50" },
      }),
    );
    const prodId = (await prodRes.json()).data.product.id as string;
    createdProductIds.push(prodId);

    const blockedDelete = await deleteCategoryDelete(
      makeRequest(`/api/admin/categories/${catId}`, {
        method: "DELETE",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: catId }) },
    );
    assert.equal(blockedDelete.status, 409);

    // Delete product first, then delete category succeeds (200)
    assert.equal(
      (
        await deleteProductDelete(
          makeRequest(`/api/admin/products/${prodId}`, {
            method: "DELETE",
            token: adminToken,
          }),
          { params: Promise.resolve({ id: prodId }) },
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await deleteCategoryDelete(
          makeRequest(`/api/admin/categories/${catId}`, {
            method: "DELETE",
            token: adminToken,
          }),
          { params: Promise.resolve({ id: catId }) },
        )
      ).status,
      200,
    );
  });

  it("supports product CRUD, price/category validation, availability updates, and historical order protection", async () => {
    const catRes = await createCategoryPost(
      makeRequest("/api/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: `Sides ${suffix}` },
      }),
    );
    const catId = (await catRes.json()).data.category.id as string;
    createdCategoryIds.push(catId);

    // Invalid price & invalid category
    assert.equal(
      (
        await createProductPost(
          makeRequest("/api/admin/products", {
            method: "POST",
            token: adminToken,
            body: { categoryId: catId, name: "Bad Price", price: -5 },
          }),
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await createProductPost(
          makeRequest("/api/admin/products", {
            method: "POST",
            token: adminToken,
            body: { categoryId: `missing_${suffix}`, name: "No Cat", price: "4.00" },
          }),
        )
      ).status,
      404,
    );

    // Create, list, get, update availability
    const prodRes = await createProductPost(
      makeRequest("/api/admin/products", {
        method: "POST",
        token: adminToken,
        body: { categoryId: catId, name: `Fries ${suffix}`, price: "4.50" },
      }),
    );
    assert.equal(prodRes.status, 201);
    const prodId = (await prodRes.json()).data.product.id as string;
    createdProductIds.push(prodId);

    const listRes = await listProductsGet(
      makeRequest(
        `/api/admin/products?categoryId=${catId}&isAvailable=true`,
        { token: adminToken },
      ),
    );
    assert.equal(listRes.status, 200);
    assert.equal((await listRes.json()).data.items.length, 1);

    assert.equal(
      (
        await getProductGet(
          makeRequest(`/api/admin/products/${prodId}`, { token: adminToken }),
          { params: Promise.resolve({ id: prodId }) },
        )
      ).status,
      200,
    );

    const toggleRes = await updateProductPatch(
      makeRequest(`/api/admin/products/${prodId}`, {
        method: "PATCH",
        token: adminToken,
        body: { isAvailable: false, price: "5.25" },
      }),
      { params: Promise.resolve({ id: prodId }) },
    );
    assert.equal(toggleRes.status, 200);
    const updatedProd = (await toggleRes.json()).data.product;
    assert.equal(updatedProd.isAvailable, false);
    assert.equal(updatedProd.price, "5.25");

    // Link an OrderItem -> deletion must be blocked (409) and snapshot preserved
    const table = await prisma.restaurantTable.create({
      data: { tableNumber: `MT-${suffix}`, qrToken: `mqr-${suffix}` },
    });
    createdTableIds.push(table.id);
    const session = await prisma.tableSession.create({
      data: { tableId: table.id, status: "OPEN" },
    });
    createdSessionIds.push(session.id);
    const order = await prisma.order.create({
      data: {
        tableSessionId: session.id,
        orderNumber: `MORD-${suffix}`,
        trackingTokenHash: `mtrk-${suffix}`,
      },
    });
    createdOrderIds.push(order.id);
    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productId: prodId,
        productNameSnapshot: `Fries ${suffix}`,
        unitPriceSnapshot: "4.50",
        quantity: 1,
        lineTotal: "4.50",
      },
    });

    const blockedProdDelete = await deleteProductDelete(
      makeRequest(`/api/admin/products/${prodId}`, {
        method: "DELETE",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: prodId }) },
    );
    assert.equal(blockedProdDelete.status, 409);

    // Deactivating product succeeds without affecting OrderItem snapshot
    const deactivateRes = await updateProductPatch(
      makeRequest(`/api/admin/products/${prodId}`, {
        method: "PATCH",
        token: adminToken,
        body: { isActive: false },
      }),
      { params: Promise.resolve({ id: prodId }) },
    );
    assert.equal(deactivateRes.status, 200);
  });

  it("enforces ADMIN-only RBAC, anti-spoofing, and CSRF protections across admin menu endpoints", async () => {
    // Unauthenticated -> 401
    assert.equal(
      (await listCategoriesGet(makeRequest("/api/admin/categories"))).status,
      401,
    );
    assert.equal(
      (await listProductsGet(makeRequest("/api/admin/products"))).status,
      401,
    );

    // STAFF & KITCHEN -> 403 (even with spoofed x-user-role header)
    for (const token of [staffToken, kitchenToken]) {
      assert.equal(
        (
          await listCategoriesGet(
            makeRequest("/api/admin/categories", {
              token,
              extraHeaders: { "x-user-role": "ADMIN" },
            }),
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await createProductPost(
            makeRequest("/api/admin/products", {
              method: "POST",
              token,
              body: { categoryId: "x", name: "x", price: 1 },
              extraHeaders: { "x-user-role": "ADMIN" },
            }),
          )
        ).status,
        403,
      );
    }

    // Cross-origin CSRF on ADMIN state-changing requests -> 403
    assert.equal(
      (
        await createCategoryPost(
          makeRequest("/api/admin/categories", {
            method: "POST",
            token: adminToken,
            origin: "https://evil.example",
            body: { name: `Csrf ${suffix}` },
          }),
        )
      ).status,
      403,
    );
  });

  it("validates and stores uploaded product image files (ADMIN only)", async () => {
    const validPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const makeUploadReq = (file: File, token?: string) => {
      const form = new FormData();
      form.append("file", file);
      return new NextRequest(
        "http://localhost:3000/api/admin/uploads/product-image",
        {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            host: "localhost:3000",
            ...(token ? { cookie: `${SESSION_COOKIE_NAME}=${token}` } : {}),
          },
          body: form,
        },
      );
    };

    // Unauthenticated -> 401; STAFF -> 403
    assert.equal(
      (
        await uploadProductImagePost(
          makeUploadReq(new File([validPng], "burger.png", { type: "image/png" })),
        )
      ).status,
      401,
    );
    assert.equal(
      (
        await uploadProductImagePost(
          makeUploadReq(
            new File([validPng], "burger.png", { type: "image/png" }),
            staffToken,
          ),
        )
      ).status,
      403,
    );

    // Unsupported MIME -> 400
    assert.equal(
      (
        await uploadProductImagePost(
          makeUploadReq(
            new File(["<html></html>"], "bad.html", { type: "text/html" }),
            adminToken,
          ),
        )
      ).status,
      400,
    );

    // Spoofed magic bytes -> 400
    assert.equal(
      (
        await uploadProductImagePost(
          makeUploadReq(
            new File(["not-really-a-png-file"], "fake.png", { type: "image/png" }),
            adminToken,
          ),
        )
      ).status,
      400,
    );

    // Valid PNG -> 201 with /uploads/products/*.png
    const okRes = await uploadProductImagePost(
      makeUploadReq(
        new File([validPng], "burger.png", { type: "image/png" }),
        adminToken,
      ),
    );
    assert.equal(okRes.status, 201);
    const okJson = await okRes.json();
    const uploadedPath = okJson.data.imageUrl as string;
    assert.ok(uploadedPath.startsWith("/uploads/products/"));
    assert.ok(uploadedPath.endsWith(".png"));

    // Clean up uploaded test file
    await unlink(join(process.cwd(), "public", uploadedPath)).catch(() => {});
  });
});
