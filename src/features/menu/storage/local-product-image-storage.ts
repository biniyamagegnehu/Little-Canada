import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import type {
  DeleteProductImageResult,
  ProductImageStorageAdapter,
  ProductImageUploadResult,
  UploadProductImageInput,
} from "@/features/menu/storage/product-image-storage";

export const MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX = "/uploads/products/";
export const DEFAULT_LOCAL_UPLOAD_ROOT_DIR = join(
  process.cwd(),
  "public",
  "uploads",
  "products",
);

const SAFE_FILENAME_PATTERN = /^[A-Za-z0-9._-]+$/;

/**
 * Validates that a local image URL points to a single file strictly inside
 * `public/uploads/products/` and returns the resolved filesystem path, or `null`.
 */
export function resolveLocalProductImagePath(
  imageUrl: string | null | undefined,
  uploadRootDir: string = DEFAULT_LOCAL_UPLOAD_ROOT_DIR,
): string | null {
  if (!imageUrl || imageUrl.trim().length === 0) {
    return null;
  }

  if (
    imageUrl.includes("?") ||
    imageUrl.includes("#") ||
    imageUrl.includes("\\") ||
    imageUrl.includes("\0") ||
    imageUrl.includes("..")
  ) {
    return null;
  }

  if (!imageUrl.startsWith(MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX)) {
    return null;
  }

  const filename = imageUrl.slice(MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX.length);
  if (
    !filename ||
    filename.includes("/") ||
    !SAFE_FILENAME_PATTERN.test(filename)
  ) {
    return null;
  }

  const resolvedRoot = resolve(uploadRootDir);
  const resolvedTarget = resolve(resolvedRoot, filename);

  if (!resolvedTarget.startsWith(resolvedRoot + sep)) {
    return null;
  }

  return resolvedTarget;
}

function isFileNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}

export function createLocalProductImageStorage(options: {
  uploadRootDir?: string;
  unlinkFn?: (filePath: string) => Promise<void>;
} = {}): ProductImageStorageAdapter {
  const uploadRootDir = options.uploadRootDir ?? DEFAULT_LOCAL_UPLOAD_ROOT_DIR;
  const unlinkFn = options.unlinkFn ?? unlink;

  return {
    kind: "local",

    async uploadImage(
      input: UploadProductImageInput,
    ): Promise<ProductImageUploadResult> {
      const filename = `${randomUUID()}.${input.extension}`;
      await mkdir(uploadRootDir, { recursive: true });
      await writeFile(join(uploadRootDir, filename), Buffer.from(input.bytes));

      return {
        imageUrl: `${MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX}${filename}`,
        key: filename,
        storage: "local",
      };
    },

    async deleteImageByUrl(
      imageUrl: string,
    ): Promise<DeleteProductImageResult> {
      const resolvedPath = resolveLocalProductImagePath(
        imageUrl,
        uploadRootDir,
      );
      if (!resolvedPath) {
        throw new Error("Invalid local product image path.");
      }

      try {
        await unlinkFn(resolvedPath);
        return "deleted";
      } catch (error) {
        if (isFileNotFoundError(error)) {
          return "missing";
        }
        throw error;
      }
    },

    isManagedUrl(imageUrl: string): boolean {
      return resolveLocalProductImagePath(imageUrl, uploadRootDir) !== null;
    },

    resolveKey(imageUrl: string): string | null {
      const resolved = resolveLocalProductImagePath(imageUrl, uploadRootDir);
      if (!resolved) return null;
      return imageUrl.slice(MANAGED_LOCAL_PRODUCT_IMAGE_PREFIX.length);
    },
  };
}
