import "server-only";
import { getServerEnv } from "@/lib/config/env";
import { AppError } from "@/lib/errors/app-error";
import type {
  DeleteProductImageResult,
  ProductImageStorageAdapter,
  ProductImageUploadResult,
  UploadProductImageInput,
} from "@/features/menu/storage/product-image-storage";

export const MANAGED_R2_PRODUCT_IMAGE_PREFIX = "products/";
const SAFE_OBJECT_FILENAME_PATTERN = /^[A-Za-z0-9._-]+$/;

export interface R2StorageConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

/**
 * Reads Cloudflare R2 configuration from validated server-only env vars.
 * Returns `null` if any required field is missing.
 */
export function readR2ConfigFromEnv(): R2StorageConfig | null {
  const env = getServerEnv();
  if (
    !env.R2_ACCOUNT_ID ||
    !env.R2_ACCESS_KEY_ID ||
    !env.R2_SECRET_ACCESS_KEY ||
    !env.R2_BUCKET_NAME ||
    !env.R2_PUBLIC_URL
  ) {
    return null;
  }

  return {
    accountId: env.R2_ACCOUNT_ID,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    bucketName: env.R2_BUCKET_NAME,
    publicUrl: env.R2_PUBLIC_URL.replace(/\/+$/, ""),
  };
}

/**
 * Strictly validates that an image URL belongs to the configured R2 public base URL
 * under the exact `products/<filename>` prefix and returns the safe object key, or `null`.
 */
export function resolveR2ProductImageKey(
  imageUrl: string | null | undefined,
  r2PublicBaseUrl: string | null | undefined,
): string | null {
  if (!imageUrl || !r2PublicBaseUrl) {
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

  const normalizedBase = r2PublicBaseUrl.replace(/\/+$/, "");
  const expectedPrefix = `${normalizedBase}/${MANAGED_R2_PRODUCT_IMAGE_PREFIX}`;
  if (!imageUrl.startsWith(expectedPrefix)) {
    return null;
  }

  const filename = imageUrl.slice(expectedPrefix.length);
  if (
    !filename ||
    filename.includes("/") ||
    !SAFE_OBJECT_FILENAME_PATTERN.test(filename)
  ) {
    return null;
  }

  return `${MANAGED_R2_PRODUCT_IMAGE_PREFIX}${filename}`;
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return toHex(digest);
}

async function hmacSha256(
  key: Uint8Array | string,
  data: string,
): Promise<Uint8Array> {
  const keyBytes =
    typeof key === "string" ? new TextEncoder().encode(key) : key;
  const copy = new Uint8Array(keyBytes.byteLength);
  copy.set(keyBytes);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    copy,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    new TextEncoder().encode(data),
  );
  return new Uint8Array(sig);
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

/**
 * Dependency-free AWS SigV4 request signer using Web Crypto (`crypto.subtle`).
 * Compatible with both Cloudflare Workers (minimal CPU overhead) and Node.js 20+.
 */
async function signR2Request(params: {
  method: "PUT" | "DELETE";
  config: R2StorageConfig;
  key: string;
  body?: Uint8Array;
  contentType?: string;
  cacheControl?: string;
  now?: Date;
}): Promise<{ url: string; headers: Record<string, string> }> {
  const { method, config, key, body, contentType, cacheControl } = params;
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const encodedPath = `/${encodeURIComponent(config.bucketName)}/${key
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  const url = `https://${host}${encodedPath}`;

  const { amzDate, dateStamp } = formatAmzDate(params.now ?? new Date());
  const payloadHash = await sha256Hex(body ?? new Uint8Array(0));

  const canonicalHeadersList: Array<[string, string]> = [
    ["host", host],
    ["x-amz-content-sha256", payloadHash],
    ["x-amz-date", amzDate],
  ];
  if (contentType) {
    canonicalHeadersList.push(["content-type", contentType]);
  }
  if (cacheControl) {
    canonicalHeadersList.push(["cache-control", cacheControl]);
  }
  canonicalHeadersList.sort(([a], [b]) => a.localeCompare(b));

  const canonicalHeaders = canonicalHeadersList
    .map(([k, v]) => `${k}:${v.trim()}\n`)
    .join("");
  const signedHeaders = canonicalHeadersList.map(([k]) => k).join(";");

  const canonicalRequest = [
    method,
    encodedPath,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const region = "auto";
  const service = "s3";
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = await hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signatureBytes = await hmacSha256(kSigning, stringToSign);
  const signature = toHex(signatureBytes.buffer as ArrayBuffer);

  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    Authorization: authorization,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) headers["Content-Type"] = contentType;
  if (cacheControl) headers["Cache-Control"] = cacheControl;

  return { url, headers };
}

/**
 * Creates a Cloudflare R2 storage adapter backed by the S3-compatible REST API
 * and Web Crypto SigV4 signing (no AWS SDK dependency; Worker-compatible).
 */
export function createR2ProductImageStorage(
  config: R2StorageConfig,
  options: { fetchFn?: typeof fetch } = {},
): ProductImageStorageAdapter {
  const fetchFn = options.fetchFn ?? fetch;
  const publicBase = config.publicUrl.replace(/\/+$/, "");

  return {
    kind: "r2",

    async uploadImage(
      input: UploadProductImageInput,
    ): Promise<ProductImageUploadResult> {
      const filename = `${crypto.randomUUID()}.${input.extension}`;
      const key = `${MANAGED_R2_PRODUCT_IMAGE_PREFIX}${filename}`;
      const cacheControl = "public, max-age=31536000, immutable";

      const signed = await signR2Request({
        method: "PUT",
        config,
        key,
        body: input.bytes,
        contentType: input.contentType,
        cacheControl,
      });

      const bodyBuffer = new Uint8Array(input.bytes.byteLength);
      bodyBuffer.set(input.bytes);

      let response: Response;
      try {
        response = await fetchFn(signed.url, {
          method: "PUT",
          headers: signed.headers,
          body: bodyBuffer,
        });
      } catch {
        throw new AppError(
          "Product image storage is temporarily unavailable. Please try again.",
          "INTERNAL_ERROR",
          503,
        );
      }

      if (!response.ok) {
        throw new AppError(
          "Failed to upload product image to object storage.",
          "INTERNAL_ERROR",
          502,
        );
      }

      return {
        imageUrl: `${publicBase}/${key}`,
        key,
        storage: "r2",
      };
    },

    async deleteImageByUrl(
      imageUrl: string,
    ): Promise<DeleteProductImageResult> {
      const key = resolveR2ProductImageKey(imageUrl, publicBase);
      if (!key) {
        throw new Error("Invalid R2 product image URL or object key.");
      }

      const signed = await signR2Request({
        method: "DELETE",
        config,
        key,
      });

      const response = await fetchFn(signed.url, {
        method: "DELETE",
        headers: signed.headers,
      });

      if (response.status === 404) {
        return "missing";
      }

      if (!response.ok) {
        throw new Error(`R2 delete failed with HTTP ${response.status}.`);
      }

      return "deleted";
    },

    isManagedUrl(imageUrl: string): boolean {
      return resolveR2ProductImageKey(imageUrl, publicBase) !== null;
    },

    resolveKey(imageUrl: string): string | null {
      return resolveR2ProductImageKey(imageUrl, publicBase);
    },
  };
}
