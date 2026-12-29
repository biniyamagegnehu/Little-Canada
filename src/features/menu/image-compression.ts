export const DEFAULT_WEBP_QUALITY = 0.8;
export const DEFAULT_MAX_IMAGE_WIDTH = 1600;
export const DEFAULT_MAX_IMAGE_HEIGHT = 1600;
export const SMALL_WEBP_SKIP_BYTES = 150 * 1024; // 150 KB

export const SUPPORTED_IMAGE_INPUT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

type SupportedInputMime = (typeof SUPPORTED_IMAGE_INPUT_TYPES)[number];

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface CompressionOutcome {
  file: File;
  compressed: boolean;
  originalBytes: number;
  outputBytes: number;
  width?: number;
  height?: number;
  reason:
    | "converted_to_webp"
    | "preserved_gif"
    | "already_small_webp"
    | "kept_original_smaller";
}

export interface DecodedBrowserImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

export interface CompressionOptions {
  quality?: number;
  maxWidth?: number;
  maxHeight?: number;
  smallWebpSkipBytes?: number;
  /** Optional DI hooks for deterministic testing in Node.js without DOM globals. */
  decodeImage?: (file: File) => Promise<DecodedBrowserImage>;
  encodeToWebp?: (
    decoded: DecodedBrowserImage,
    targetWidth: number,
    targetHeight: number,
    quality: number,
  ) => Promise<Blob | null>;
}

/**
 * Computes resized dimensions while strictly preserving aspect ratio and never
 * upscaling smaller images.
 */
export function calculateTargetDimensions(
  width: number,
  height: number,
  maxWidth: number = DEFAULT_MAX_IMAGE_WIDTH,
  maxHeight: number = DEFAULT_MAX_IMAGE_HEIGHT,
): ImageDimensions {
  if (width <= 0 || height <= 0) {
    throw new Error("Invalid image dimensions.");
  }

  const widthRatio = maxWidth / width;
  const heightRatio = maxHeight / height;
  const scale = Math.min(1, widthRatio, heightRatio);

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Replaces the original file extension with `.webp`.
 */
export function toWebpFilename(originalName: string): string {
  const trimmed = originalName.trim() || "product-image";
  const lastDot = trimmed.lastIndexOf(".");
  const base = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  return `${base}.webp`;
}

async function defaultDecodeBrowserImage(
  file: File,
): Promise<DecodedBrowserImage> {
  if (
    typeof window === "undefined" ||
    typeof URL === "undefined" ||
    typeof Image === "undefined"
  ) {
    throw new Error(
      "Browser image compression is unavailable outside the browser.",
    );
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.decoding = "async";
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new Error("Could not decode the selected image file."));
      element.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (width <= 0 || height <= 0) {
      URL.revokeObjectURL(objectUrl);
      throw new Error("Decoded image has invalid dimensions.");
    }

    return {
      source: img,
      width,
      height,
      release: () => {
        URL.revokeObjectURL(objectUrl);
      },
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

async function defaultEncodeToWebp(
  decoded: DecodedBrowserImage,
  targetWidth: number,
  targetHeight: number,
  quality: number,
): Promise<Blob | null> {
  if (typeof document === "undefined") {
    throw new Error(
      "Browser canvas encoding is unavailable outside the browser.",
    );
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize browser canvas context.");
  }

  // Do NOT fill a solid background so PNG/WebP transparency is preserved.
  ctx.clearRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight);

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/webp", quality);
  });
}

/**
 * Browser-side image compression and WebP conversion helper.
 * - Uses native HTMLCanvasElement + `toBlob("image/webp", 0.80)`.
 * - Preserves aspect ratio, never upscales, max 1600×1600 px, preserves transparency.
 * - Preserves GIFs untouched so animated GIFs are never silently flattened.
 * - Skips re-encoding already-small WebP files (<= 150 KB).
 * - Never emits a mislabeled or empty WebP file; throws descriptive errors on failure.
 * - Keeps original file if WebP output is larger than the original.
 */
export async function compressProductImageForUpload(
  file: File,
  options: CompressionOptions = {},
): Promise<CompressionOutcome> {
  if (!file || file.size <= 0) {
    throw new Error("Selected image file is empty.");
  }

  if (!SUPPORTED_IMAGE_INPUT_TYPES.includes(file.type as SupportedInputMime)) {
    throw new Error(
      "Unsupported image file type. Allowed types: JPEG, PNG, WebP, GIF.",
    );
  }

  // Preserve GIFs untouched so animated GIFs are never flattened into a static frame.
  if (file.type === "image/gif") {
    return {
      file,
      compressed: false,
      originalBytes: file.size,
      outputBytes: file.size,
      reason: "preserved_gif",
    };
  }

  const quality = options.quality ?? DEFAULT_WEBP_QUALITY;
  const maxWidth = options.maxWidth ?? DEFAULT_MAX_IMAGE_WIDTH;
  const maxHeight = options.maxHeight ?? DEFAULT_MAX_IMAGE_HEIGHT;
  const smallWebpSkipBytes =
    options.smallWebpSkipBytes ?? SMALL_WEBP_SKIP_BYTES;

  // Avoid re-compressing already-small WebP files unnecessarily.
  if (file.type === "image/webp" && file.size <= smallWebpSkipBytes) {
    return {
      file,
      compressed: false,
      originalBytes: file.size,
      outputBytes: file.size,
      reason: "already_small_webp",
    };
  }

  const decodeImage = options.decodeImage ?? defaultDecodeBrowserImage;
  const encodeToWebp = options.encodeToWebp ?? defaultEncodeToWebp;

  const decoded = await decodeImage(file);
  try {
    const target = calculateTargetDimensions(
      decoded.width,
      decoded.height,
      maxWidth,
      maxHeight,
    );

    const blob = await encodeToWebp(
      decoded,
      target.width,
      target.height,
      quality,
    );

    if (!blob || blob.size <= 0 || blob.type !== "image/webp") {
      throw new Error(
        "WebP conversion failed or is not supported by this browser.",
      );
    }

    // Do not upload a larger converted file when the original is already smaller.
    if (blob.size >= file.size) {
      return {
        file,
        compressed: false,
        originalBytes: file.size,
        outputBytes: file.size,
        width: decoded.width,
        height: decoded.height,
        reason: "kept_original_smaller",
      };
    }

    const webpFile = new File([blob], toWebpFilename(file.name), {
      type: "image/webp",
      lastModified: Date.now(),
    });

    return {
      file: webpFile,
      compressed: true,
      originalBytes: file.size,
      outputBytes: webpFile.size,
      width: target.width,
      height: target.height,
      reason: "converted_to_webp",
    };
  } finally {
    decoded.release();
  }
}
