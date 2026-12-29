import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import {
  classifyProductImageUrl,
  getProductImageStorage,
} from "@/features/menu/storage/product-image-storage";
import {
  createR2ProductImageStorage,
  resolveR2ProductImageKey,
  type R2StorageConfig,
} from "@/features/menu/storage/r2-product-image-storage";
import { saveProductImageFile } from "@/features/menu/upload";
import { cleanupUnreferencedProductImage } from "@/features/menu/product-image-cleanup";
import { deleteProduct, updateProduct } from "@/features/menu/service";

const MOCK_R2_CONFIG: R2StorageConfig = {
  accountId: "mock-account-id",
  accessKeyId: "mock-access-key",
  secretAccessKey: "mock-secret-key",
  bucketName: "little-canada-media",
  publicUrl: "https://media.littlecanada.test",
};

// Minimal valid 12-byte WebP signature ("RIFF....WEBP")
const VALID_WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

function makeMockFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    return handler(url, init);
  }) as typeof fetch;
}

describe("Phase 22.4 — Cloudflare R2 Product Image Storage (ST-1b)", () => {
  let tempDir = "";
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  let categoryId = "";
  const createdProductIds: string[] = [];

  before(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "lc-r2-test-"));
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const cat = await prisma.category.create({
      data: { name: `P224 Cat ${suffix}`, isActive: true, sortOrder: 98 },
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
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("selects local storage in development and R2 in production with explicit error when unconfigured", () => {
    const devStorage = getProductImageStorage({
      nodeEnv: "development",
      localUploadRootDir: tempDir,
    });
    assert.equal(devStorage.kind, "local");

    const prodStorage = getProductImageStorage({
      nodeEnv: "production",
      r2Config: MOCK_R2_CONFIG,
      fetchFn: makeMockFetch(() => new Response(null, { status: 200 })),
    });
    assert.equal(prodStorage.kind, "r2");

    // Missing production R2 config MUST throw — never fall back to local disk
    assert.throws(
      () =>
        getProductImageStorage({
          nodeEnv: "production",
          r2Config: null,
        }),
      /Cloudflare R2 storage is not configured/,
    );
  });

  it("uploads valid images to local storage in dev and to R2 in production via SigV4 PUT", async () => {
    const localAdapter = getProductImageStorage({
      nodeEnv: "development",
      localUploadRootDir: tempDir,
    });
    const webpFile = new File([VALID_WEBP_BYTES], "burger.webp", {
      type: "image/webp",
    });
    const localRes = await saveProductImageFile(webpFile, localAdapter);
    assert.ok(localRes.imageUrl.startsWith("/uploads/products/"));
    assert.ok(localRes.imageUrl.endsWith(".webp"));

    // Production R2 upload
    const calls: Array<{ url: string; method?: string; auth?: string | null; cacheControl?: string | null }> = [];
    const r2Adapter = createR2ProductImageStorage(MOCK_R2_CONFIG, {
      fetchFn: makeMockFetch((url, init) => {
        const headers = new Headers(init?.headers);
        calls.push({
          url,
          method: init?.method,
          auth: headers.get("Authorization"),
          cacheControl: headers.get("Cache-Control"),
        });
        return new Response(null, { status: 200 });
      }),
    });

    const r2Res = await saveProductImageFile(webpFile, r2Adapter);
    assert.ok(
      r2Res.imageUrl.startsWith(`${MOCK_R2_CONFIG.publicUrl}/products/`),
    );
    assert.ok(r2Res.imageUrl.endsWith(".webp"));
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.method, "PUT");
    assert.ok(calls[0]!.url.includes("mock-account-id.r2.cloudflarestorage.com/little-canada-media/products/"));
    assert.ok(calls[0]!.auth?.startsWith("AWS4-HMAC-SHA256 Credential="));
    assert.equal(calls[0]!.cacheControl, "public, max-age=31536000, immutable");
  });

  it("fails cleanly without local fallback when R2 is unavailable and rejects invalid MIME/signature", async () => {
    const failingR2 = createR2ProductImageStorage(MOCK_R2_CONFIG, {
      fetchFn: makeMockFetch(() => {
        throw new Error("Network down");
      }),
    });
    const webpFile = new File([VALID_WEBP_BYTES], "burger.webp", {
      type: "image/webp",
    });
    await assert.rejects(
      saveProductImageFile(webpFile, failingR2),
      /temporarily unavailable/,
    );

    const status500R2 = createR2ProductImageStorage(MOCK_R2_CONFIG, {
      fetchFn: makeMockFetch(() => new Response("err", { status: 500 })),
    });
    await assert.rejects(
      saveProductImageFile(webpFile, status500R2),
      /Failed to upload product image/,
    );

    // Invalid MIME type rejected
    const badMime = new File([VALID_WEBP_BYTES], "hack.svg", {
      type: "image/svg+xml",
    });
    await assert.rejects(
      saveProductImageFile(badMime, failingR2),
      /Unsupported image file type/,
    );

    // Invalid magic bytes rejected
    const fakeWebp = new File([new Uint8Array(16).fill(0)], "fake.webp", {
      type: "image/webp",
    });
    await assert.rejects(
      saveProductImageFile(fakeWebp, failingR2),
      /does not match the declared image type/,
    );
  });

  it("classifies local, R2, external, and invalid/traversal URLs strictly", () => {
    assert.equal(
      classifyProductImageUrl(
        "/uploads/products/abc.webp",
        MOCK_R2_CONFIG.publicUrl,
      ).kind,
      "local",
    );
    assert.equal(
      classifyProductImageUrl(
        `${MOCK_R2_CONFIG.publicUrl}/products/abc.webp`,
        MOCK_R2_CONFIG.publicUrl,
      ).kind,
      "r2",
    );
    assert.equal(
      classifyProductImageUrl(
        "https://cdn.other.example/burger.jpg",
        MOCK_R2_CONFIG.publicUrl,
      ).kind,
      "external",
    );
    assert.equal(
      resolveR2ProductImageKey(
        `${MOCK_R2_CONFIG.publicUrl}/products/../other/secret.webp`,
        MOCK_R2_CONFIG.publicUrl,
      ),
      null,
    );
    assert.equal(
      resolveR2ProductImageKey(
        `${MOCK_R2_CONFIG.publicUrl}/other-prefix/pic.webp`,
        MOCK_R2_CONFIG.publicUrl,
      ),
      null,
    );
    assert.equal(
      resolveR2ProductImageKey(
        `${MOCK_R2_CONFIG.publicUrl}/products/nested/pic.webp`,
        MOCK_R2_CONFIG.publicUrl,
      ),
      null,
    );
    assert.equal(
      resolveR2ProductImageKey(
        `${MOCK_R2_CONFIG.publicUrl}/products/pic.webp?token=1`,
        MOCK_R2_CONFIG.publicUrl,
      ),
      null,
    );
  });

  it("handles R2 replacement, shared preservation, deletion, 404 missing, invalid keys, and delete failure safely", async () => {
    const deletedUrls: string[] = [];
    const mockDeleteFetch = makeMockFetch((url, init) => {
      assert.equal(init?.method, "DELETE");
      deletedUrls.push(url);
      return new Response(null, { status: 204 });
    });

    const r2Url1 = `${MOCK_R2_CONFIG.publicUrl}/products/p1_${suffix}.webp`;
    const r2Url2 = `${MOCK_R2_CONFIG.publicUrl}/products/p2_${suffix}.webp`;
    const r2Shared = `${MOCK_R2_CONFIG.publicUrl}/products/shared_${suffix}.webp`;

    const p1 = await prisma.product.create({
      data: { categoryId, name: `R2 P1 ${suffix}`, price: "100.00", imageUrl: r2Url1 },
    });
    const p2 = await prisma.product.create({
      data: { categoryId, name: `R2 P2 ${suffix}`, price: "110.00", imageUrl: r2Shared },
    });
    const p3 = await prisma.product.create({
      data: { categoryId, name: `R2 P3 ${suffix}`, price: "120.00", imageUrl: r2Shared },
    });
    createdProductIds.push(p1.id, p2.id, p3.id);

    // Replace unreferenced R2 image -> deletes old object
    await updateProduct(p1.id, { imageUrl: r2Url2 }, prisma, {
      r2Config: MOCK_R2_CONFIG,
      fetchFn: mockDeleteFetch,
    });
    assert.equal(deletedUrls.length, 1);
    assert.ok(deletedUrls[0]!.endsWith(`/products/p1_${suffix}.webp`));

    // Replace shared R2 image on p2 -> p3 still references it -> preserved
    await updateProduct(p2.id, { imageUrl: null }, prisma, {
      r2Config: MOCK_R2_CONFIG,
      fetchFn: mockDeleteFetch,
    });
    assert.equal(deletedUrls.length, 1);

    // Delete p3 (last reference to shared R2 object) -> deleted
    await deleteProduct(p3.id, prisma, {
      r2Config: MOCK_R2_CONFIG,
      fetchFn: mockDeleteFetch,
    });
    assert.equal(deletedUrls.length, 2);
    assert.ok(deletedUrls[1]!.endsWith(`/products/shared_${suffix}.webp`));

    // Missing R2 object (404) -> harmless
    const missingRes = await cleanupUnreferencedProductImage(
      `${MOCK_R2_CONFIG.publicUrl}/products/missing_${suffix}.webp`,
      {
        prismaClient: prisma,
        r2Config: MOCK_R2_CONFIG,
        fetchFn: makeMockFetch(() => new Response(null, { status: 404 })),
      },
    );
    assert.deepEqual(missingRes, { status: "missing" });

    // Invalid R2 key -> skipped, never calls fetch
    let fetchCalled = false;
    const invalidRes = await cleanupUnreferencedProductImage(
      `${MOCK_R2_CONFIG.publicUrl}/other/hack.webp`,
      {
        prismaClient: prisma,
        r2Config: MOCK_R2_CONFIG,
        fetchFn: makeMockFetch(() => {
          fetchCalled = true;
          return new Response(null, { status: 204 });
        }),
      },
    );
    assert.deepEqual(invalidRes, { status: "skipped", reason: "invalid_path" });
    assert.equal(fetchCalled, false);

    // R2 delete failure -> DB delete still succeeds and logs safely
    const warnings: string[] = [];
    const delFailRes = await deleteProduct(p1.id, prisma, {
      r2Config: MOCK_R2_CONFIG,
      fetchFn: makeMockFetch(() => new Response("boom", { status: 503 })),
      logError: (msg) => warnings.push(msg),
    });
    assert.deepEqual(delFailRes, { id: p1.id, deleted: true });
    assert.equal(warnings.length, 1);
    assert.equal(
      await prisma.product.findUnique({ where: { id: p1.id } }),
      null,
    );
  });
});
