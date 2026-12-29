import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import {
  createLocalProductImageStorage,
  MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX,
  resolveLocalProductImagePath,
} from "@/features/menu/storage/local-product-image-storage";
import {
  createR2ProductImageStorage,
  readR2ConfigFromEnv,
  type R2StorageConfig,
} from "@/features/menu/storage/r2-product-image-storage";
import { classifyProductImageUrl } from "@/features/menu/storage/product-image-storage";

export const MANAGED_PRODUCT_IMAGE_PREFIX = MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX;

export type ProductImageCleanupResult =
  | { status: "skipped"; reason: "empty" | "unmanaged" | "invalid_path" }
  | { status: "referenced"; count: number }
  | { status: "missing" }
  | { status: "deleted" }
  | { status: "error"; reason: "fs_error" | "storage_error" | "db_error" };

export interface ProductImageCleanupOptions {
  prismaClient?: PrismaClient;
  uploadRootDir?: string;
  unlinkFn?: (filePath: string) => Promise<void>;
  r2Config?: R2StorageConfig | null;
  fetchFn?: typeof fetch;
  logError?: (message: string) => void;
}

/**
 * Re-exported local path validator for backward compatibility with Phase 22.3.
 */
export function resolveManagedProductImagePath(
  imageUrl: string | null | undefined,
  uploadRootDir?: string,
): string | null {
  return resolveLocalProductImagePath(imageUrl, uploadRootDir);
}

/**
 * Safely deletes a previously used managed product image (either local
 * `/uploads/products/<filename>` or Cloudflare R2 `<R2_PUBLIC_URL>/products/<filename>`)
 * ONLY when no remaining `Product` record in PostgreSQL references that exact URL.
 *
 * Always called AFTER the database update/delete transaction commits.
 * Never throws so storage cleanup failures cannot roll back committed DB changes.
 *
 * Concurrency note: Without a separate image-reference table or distributed lock,
 * a narrow TOCTOU window exists between the reference count check and delete call
 * if another admin concurrently assigns the exact same URL.
 */
export async function cleanupUnreferencedProductImage(
  oldImageUrl: string | null | undefined,
  options: ProductImageCleanupOptions = {},
): Promise<ProductImageCleanupResult> {
  if (!oldImageUrl || oldImageUrl.trim().length === 0) {
    return { status: "skipped", reason: "empty" };
  }

  const r2Config =
    options.r2Config !== undefined ? options.r2Config : readR2ConfigFromEnv();
  const classified = classifyProductImageUrl(
    oldImageUrl,
    r2Config?.publicUrl ?? null,
  );

  if (classified.kind === "empty") {
    return { status: "skipped", reason: "empty" };
  }

  if (classified.kind === "external") {
    return { status: "skipped", reason: "unmanaged" };
  }

  if (classified.kind === "invalid") {
    return { status: "skipped", reason: "invalid_path" };
  }

  // Re-validate local path against optional custom `uploadRootDir` (used by tests)
  if (
    classified.kind === "local" &&
    !resolveLocalProductImagePath(oldImageUrl, options.uploadRootDir)
  ) {
    return { status: "skipped", reason: "invalid_path" };
  }

  const prismaClient = options.prismaClient ?? getPrismaClient();
  const logError =
    options.logError ??
    ((msg: string) => console.warn(`[image-cleanup] ${msg}`));

  let remainingReferences: number;
  try {
    remainingReferences = await prismaClient.product.count({
      where: { imageUrl: oldImageUrl },
    });
  } catch {
    logError(
      "Failed to verify remaining product image references; image preserved.",
    );
    return { status: "error", reason: "db_error" };
  }

  if (remainingReferences > 0) {
    return { status: "referenced", count: remainingReferences };
  }

  if (classified.kind === "local") {
    const localStorage = createLocalProductImageStorage({
      uploadRootDir: options.uploadRootDir,
      unlinkFn: options.unlinkFn,
    });
    try {
      const outcome = await localStorage.deleteImageByUrl(oldImageUrl);
      return { status: outcome };
    } catch {
      logError("Failed to delete unreferenced local product image file.");
      return { status: "error", reason: "fs_error" };
    }
  }

  if (!r2Config) {
    logError("R2 configuration missing; unable to delete unreferenced object.");
    return { status: "error", reason: "storage_error" };
  }

  const r2Storage = createR2ProductImageStorage(r2Config, {
    fetchFn: options.fetchFn,
  });
  try {
    const outcome = await r2Storage.deleteImageByUrl(oldImageUrl);
    return { status: outcome };
  } catch {
    logError("Failed to delete unreferenced R2 product image object.");
    return { status: "error", reason: "storage_error" };
  }
}
