import "server-only";
import { AppError } from "@/lib/errors/app-error";
import {
  getProductImageStorage,
  type ProductImageStorageAdapter,
} from "@/features/menu/storage/product-image-storage";

export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

type AllowedMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

const EXTENSION_BY_MIME: Record<AllowedMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function matchesImageMagicBytes(
  bytes: Uint8Array,
  mimeType: AllowedMimeType,
): boolean {
  if (bytes.length < 12) return false;

  switch (mimeType) {
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png":
      return (
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    case "image/gif":
      return (
        bytes[0] === 0x47 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x38 &&
        (bytes[4] === 0x37 || bytes[4] === 0x39) &&
        bytes[5] === 0x61
      );
    case "image/webp":
      return (
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      );
  }
}

/**
 * Validates an uploaded product image (MIME allowlist, size limit, magic bytes)
 * and persists it through the environment-aware storage adapter:
 * - Development / Test: local filesystem (`public/uploads/products/`).
 * - Production: Cloudflare R2 (`products/` prefix; fails explicitly if unavailable).
 *
 * Image compression note: `sharp` is intentionally not invoked here because
 * native Node.js addons cannot run inside Cloudflare Workers (10 ms CPU budget).
 * Original validated bytes are preserved; browser-side WebP conversion before
 * upload is documented as the recommended follow-up.
 */
export async function saveProductImageFile(
  file: File,
  storageAdapter?: ProductImageStorageAdapter,
): Promise<{ imageUrl: string }> {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as AllowedMimeType)) {
    throw new AppError(
      "Unsupported image file type. Allowed types: JPEG, PNG, WebP, GIF.",
      "BAD_REQUEST",
      400,
    );
  }

  if (file.size <= 0) {
    throw new AppError("Image file must not be empty.", "BAD_REQUEST", 400);
  }

  if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
    throw new AppError(
      "Image file must be 5 MB or smaller.",
      "BAD_REQUEST",
      400,
    );
  }

  const mimeType = file.type as AllowedMimeType;
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (!matchesImageMagicBytes(bytes, mimeType)) {
    throw new AppError(
      "File content does not match the declared image type.",
      "BAD_REQUEST",
      400,
    );
  }

  const storage = storageAdapter ?? getProductImageStorage();
  const result = await storage.uploadImage({
    bytes,
    contentType: mimeType,
    extension: EXTENSION_BY_MIME[mimeType],
  });

  return { imageUrl: result.imageUrl };
}
