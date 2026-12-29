import "server-only";
import { getServerEnv } from "@/lib/config/env";
import { AppError } from "@/lib/errors/app-error";
import {
  createLocalProductImageStorage,
  MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX,
  resolveLocalProductImagePath,
} from "@/features/menu/storage/local-product-image-storage";
import {
  createR2ProductImageStorage,
  MANAGED_R2_PRODUCT_IMAGE_PREFIX,
  readR2ConfigFromEnv,
  resolveR2ProductImageKey,
  type R2StorageConfig,
} from "@/features/menu/storage/r2-product-image-storage";

export type ProductImageStorageKind = "local" | "r2";

export type ClassifiedProductImageUrl =
  | { kind: "empty" }
  | { kind: "external" }
  | { kind: "invalid" }
  | { kind: "local"; key: string; url: string }
  | { kind: "r2"; key: string; url: string };

export interface UploadProductImageInput {
  bytes: Uint8Array;
  contentType: string;
  extension: string;
}

export interface ProductImageUploadResult {
  imageUrl: string;
  key: string;
  storage: ProductImageStorageKind;
}

export type DeleteProductImageResult = "deleted" | "missing";

export interface ProductImageStorageAdapter {
  readonly kind: ProductImageStorageKind;
  uploadImage(
    input: UploadProductImageInput,
  ): Promise<ProductImageUploadResult>;
  deleteImageByUrl(imageUrl: string): Promise<DeleteProductImageResult>;
  isManagedUrl(imageUrl: string): boolean;
  resolveKey(imageUrl: string): string | null;
}

export {
  MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX,
  MANAGED_R2_PRODUCT_IMAGE_PREFIX,
  resolveLocalProductImagePath,
  resolveR2ProductImageKey,
};

/**
 * Classifies any `Product.imageUrl` string into empty, managed local, managed R2,
 * external HTTP/HTTPS, or invalid/unsafe path.
 */
export function classifyProductImageUrl(
  imageUrl: string | null | undefined,
  r2PublicBaseUrl?: string | null,
): ClassifiedProductImageUrl {
  if (!imageUrl || imageUrl.trim().length === 0) {
    return { kind: "empty" };
  }

  if (imageUrl.startsWith(MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX)) {
    const resolved = resolveLocalProductImagePath(imageUrl);
    if (!resolved) {
      return { kind: "invalid" };
    }
    const filename = imageUrl.slice(MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX.length);
    return { kind: "local", key: filename, url: imageUrl };
  }

  if (r2PublicBaseUrl) {
    const key = resolveR2ProductImageKey(imageUrl, r2PublicBaseUrl);
    if (key) {
      return { kind: "r2", key, url: imageUrl };
    }
    const normalizedBase = r2PublicBaseUrl.replace(/\/+$/, "");
    if (imageUrl.startsWith(`${normalizedBase}/`)) {
      return { kind: "invalid" };
    }
  }

  if (imageUrl.startsWith("https://") || imageUrl.startsWith("http://")) {
    return { kind: "external" };
  }

  return { kind: "invalid" };
}

export interface StorageFactoryOptions {
  nodeEnv?: string;
  r2Config?: R2StorageConfig | null;
  localUploadRootDir?: string;
  fetchFn?: typeof fetch;
}

/**
 * Environment-aware storage adapter selector:
 * - Production (`NODE_ENV === "production"`): MUST use Cloudflare R2.
 *   Never silently falls back to local filesystem storage.
 * - Development / Test: uses local filesystem storage (`/uploads/products/...`).
 */
export function getProductImageStorage(
  options: StorageFactoryOptions = {},
): ProductImageStorageAdapter {
  const env = getServerEnv();
  const nodeEnv = options.nodeEnv ?? env.NODE_ENV;

  if (nodeEnv === "production") {
    const r2Config =
      options.r2Config !== undefined ? options.r2Config : readR2ConfigFromEnv();
    if (!r2Config) {
      throw new AppError(
        "Cloudflare R2 storage is not configured for production uploads. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, and R2_PUBLIC_URL.",
        "INTERNAL_ERROR",
        500,
      );
    }

    return createR2ProductImageStorage(r2Config, {
      fetchFn: options.fetchFn,
    });
  }

  return createLocalProductImageStorage({
    uploadRootDir: options.localUploadRootDir,
  });
}
