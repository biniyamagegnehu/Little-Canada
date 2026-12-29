import assert from "node:assert/strict";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import {
  cleanupUnreferencedProductImage,
  resolveManagedProductImagePath,
} from "@/features/menu/product-image-cleanup";
import { deleteProduct, updateProduct } from "@/features/menu/service";

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

describe("Phase 22.3 — Safe Product Image Lifecycle Cleanup (ST-1a)", () => {
  let tempUploadDir = "";
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  let categoryId = "";
  const createdProductIds: string[] = [];

  before(async () => {
    tempUploadDir = await mkdtemp(join(tmpdir(), "lc-img-cleanup-"));
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const cat = await prisma.category.create({
      data: { name: `P223 Cat ${suffix}`, isActive: true, sortOrder: 99 },
    });
    categoryId = cat.id;
  });

  after(async () => {
    if (createdProductIds.length > 0) {
      await prisma.product.deleteMany({
        where: { id: { in: createdProductIds } },
      });
    }
    if (categoryId) {
      await prisma.category.deleteMany({ where: { id: categoryId } });
    }
    await prisma.$disconnect();
    await pool.end();
    if (tempUploadDir) {
      await rm(tempUploadDir, { recursive: true, force: true });
    }
  });

  it("rejects null/empty, external HTTP/HTTPS, and path-traversal URLs", async () => {
    assert.equal(resolveManagedProductImagePath(null, tempUploadDir), null);
    assert.equal(resolveManagedProductImagePath("", tempUploadDir), null);
    assert.equal(
      resolveManagedProductImagePath("   ", tempUploadDir),
      null,
    );
    assert.equal(
      resolveManagedProductImagePath(
        "https://example.com/uploads/products/pic.webp",
        tempUploadDir,
      ),
      null,
    );
    assert.equal(
      resolveManagedProductImagePath(
        "http://example.com/uploads/products/pic.webp",
        tempUploadDir,
      ),
      null,
    );
    assert.equal(
      resolveManagedProductImagePath(
        "/uploads/products/../../etc/passwd",
        tempUploadDir,
      ),
      null,
    );
    assert.equal(
      resolveManagedProductImagePath(
        "/uploads/products/sub/file.webp",
        tempUploadDir,
      ),
      null,
    );
    assert.equal(
      resolveManagedProductImagePath(
        "/uploads/products/pic.webp?cache=1",
        tempUploadDir,
      ),
      null,
    );
    assert.equal(
      resolveManagedProductImagePath(
        "/uploads/products/..\\secret.webp",
        tempUploadDir,
      ),
      null,
    );

    const emptyRes = await cleanupUnreferencedProductImage(null, {
      prismaClient: prisma,
      uploadRootDir: tempUploadDir,
    });
    assert.deepEqual(emptyRes, { status: "skipped", reason: "empty" });

    const httpsRes = await cleanupUnreferencedProductImage(
      "https://example.com/burger.webp",
      { prismaClient: prisma, uploadRootDir: tempUploadDir },
    );
    assert.deepEqual(httpsRes, { status: "skipped", reason: "unmanaged" });

    const httpRes = await cleanupUnreferencedProductImage(
      "http://example.com/burger.webp",
      { prismaClient: prisma, uploadRootDir: tempUploadDir },
    );
    assert.deepEqual(httpRes, { status: "skipped", reason: "unmanaged" });

    const travRes = await cleanupUnreferencedProductImage(
      "/uploads/products/../../secret.txt",
      { prismaClient: prisma, uploadRootDir: tempUploadDir },
    );
    assert.deepEqual(travRes, { status: "skipped", reason: "invalid_path" });
  });

  it("treats already-missing local files as harmless", async () => {
    const res = await cleanupUnreferencedProductImage(
      `/uploads/products/missing_${suffix}.webp`,
      { prismaClient: prisma, uploadRootDir: tempUploadDir },
    );
    assert.deepEqual(res, { status: "missing" });
  });

  it("deletes unreferenced old image on replace, preserves on same URL, and keeps shared image", async () => {
    const oldFile = `old_${suffix}.webp`;
    const newFile = `new_${suffix}.webp`;
    const sharedFile = `shared_${suffix}.webp`;
    const oldUrl = `/uploads/products/${oldFile}`;
    const newUrl = `/uploads/products/${newFile}`;
    const sharedUrl = `/uploads/products/${sharedFile}`;

    await writeFile(join(tempUploadDir, oldFile), "old");
    await writeFile(join(tempUploadDir, newFile), "new");
    await writeFile(join(tempUploadDir, sharedFile), "shared");

    const p1 = await prisma.product.create({
      data: {
        categoryId,
        name: `P1 ${suffix}`,
        price: "100.00",
        imageUrl: oldUrl,
      },
    });
    const p2 = await prisma.product.create({
      data: {
        categoryId,
        name: `P2 ${suffix}`,
        price: "120.00",
        imageUrl: sharedUrl,
      },
    });
    const p3 = await prisma.product.create({
      data: {
        categoryId,
        name: `P3 ${suffix}`,
        price: "130.00",
        imageUrl: sharedUrl,
      },
    });
    createdProductIds.push(p1.id, p2.id, p3.id);

    // Same old and new URL -> keep file
    await updateProduct(p1.id, { imageUrl: oldUrl }, prisma, {
      uploadRootDir: tempUploadDir,
    });
    assert.equal(await fileExists(join(tempUploadDir, oldFile)), true);

    // Replace with new URL -> old deleted, new kept
    await updateProduct(p1.id, { imageUrl: newUrl }, prisma, {
      uploadRootDir: tempUploadDir,
    });
    assert.equal(await fileExists(join(tempUploadDir, oldFile)), false);
    assert.equal(await fileExists(join(tempUploadDir, newFile)), true);

    // Replace shared URL on p2 -> p3 still references it -> kept
    await updateProduct(p2.id, { imageUrl: null }, prisma, {
      uploadRootDir: tempUploadDir,
    });
    assert.equal(await fileExists(join(tempUploadDir, sharedFile)), true);

    // Delete p3 (last reference to sharedUrl) -> deleted
    await deleteProduct(p3.id, prisma, { uploadRootDir: tempUploadDir });
    assert.equal(await fileExists(join(tempUploadDir, sharedFile)), false);
  });

  it("preserves image when DB update/delete fails, and preserves DB operation when fs delete fails", async () => {
    const keepFile = `keep_${suffix}.webp`;
    const keepUrl = `/uploads/products/${keepFile}`;
    await writeFile(join(tempUploadDir, keepFile), "keep");

    const p = await prisma.product.create({
      data: {
        categoryId,
        name: `Keep ${suffix}`,
        price: "150.00",
        imageUrl: keepUrl,
      },
    });
    createdProductIds.push(p.id);

    // DB update failure (invalid categoryId) -> old image remains
    await assert.rejects(
      updateProduct(
        p.id,
        { categoryId: "nonexistent-category-id", imageUrl: null },
        prisma,
        { uploadRootDir: tempUploadDir },
      ),
    );
    assert.equal(await fileExists(join(tempUploadDir, keepFile)), true);

    // DB delete failure (nonexistent id) -> file remains
    await assert.rejects(
      deleteProduct("nonexistent-product-id", prisma, {
        uploadRootDir: tempUploadDir,
      }),
    );
    assert.equal(await fileExists(join(tempUploadDir, keepFile)), true);

    // Filesystem unlink failure -> DB delete still succeeds and logs safely
    const warnings: string[] = [];
    const deletedRes = await deleteProduct(p.id, prisma, {
      uploadRootDir: tempUploadDir,
      unlinkFn: async () => {
        throw new Error("Simulated EACCES");
      },
      logError: (msg) => warnings.push(msg),
    });
    assert.deepEqual(deletedRes, { id: p.id, deleted: true });
    assert.equal(warnings.length, 1);
    assert.equal(
      await prisma.product.findUnique({ where: { id: p.id } }),
      null,
    );
  });
});
