import { z } from "zod";

/**
 * Normalizes empty strings to `undefined` so optional env vars
 * left blank in `.env` files do not fail format validation.
 */
const emptyToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = () =>
  z.preprocess(emptyToUndefined, z.string().min(1).optional());

const optionalUrl = (label: string) =>
  z.preprocess(
    emptyToUndefined,
    z.string().url(`${label} must be a valid URL (e.g. https://example.com)`).optional(),
  );

/**
 * Public environment variables safe to expose to client-side code.
 * Only `NEXT_PUBLIC_*` variables belong here.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .url("NEXT_PUBLIC_APP_URL must be a valid URL (e.g. http://localhost:3000)")
      .default("http://localhost:3000"),
  ),
});

/**
 * Server-only environment variables.
 * Future service credentials remain optional during Phase 0 so the app
 * can boot without external services configured.
 */
function isValidIanaTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: optionalUrl("DATABASE_URL"),
  DIRECT_URL: optionalUrl("DIRECT_URL"),
  BUSINESS_TIMEZONE: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .refine(isValidIanaTimeZone, {
        message:
          "BUSINESS_TIMEZONE must be a valid IANA timezone (e.g. America/Toronto)",
      })
      .optional(),
  ),
  AUTH_SECRET: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .min(32, "AUTH_SECRET must be at least 32 characters long when provided")
      .optional(),
  ),
  R2_ACCOUNT_ID: optionalString(),
  R2_ACCESS_KEY_ID: optionalString(),
  R2_SECRET_ACCESS_KEY: optionalString(),
  R2_BUCKET_NAME: optionalString(),
  R2_PUBLIC_URL: optionalUrl("R2_PUBLIC_URL"),
  SUPABASE_URL: optionalUrl("SUPABASE_URL"),
  SUPABASE_ANON_KEY: optionalString(),
  SUPABASE_SERVICE_ROLE_KEY: optionalString(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

function formatEnvErrors(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const key = issue.path.join(".") || "environment";
      return `- ${key}: ${issue.message}`;
    })
    .join("\n");
}

function parsePublicEnv(): PublicEnv {
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });

  if (!result.success) {
    throw new Error(
      `Invalid public environment configuration:\n${formatEnvErrors(result.error)}`,
    );
  }

  return result.data;
}

function parseServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error(
      "serverEnv cannot be accessed in client-side code. Use publicEnv instead.",
    );
  }

  const result = serverEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
    BUSINESS_TIMEZONE: process.env.BUSINESS_TIMEZONE,
    AUTH_SECRET: process.env.AUTH_SECRET,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
    R2_PUBLIC_URL: process.env.R2_PUBLIC_URL,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });

  if (!result.success) {
    throw new Error(
      `Invalid server environment configuration:\n${formatEnvErrors(result.error)}`,
    );
  }

  return result.data;
}

export const publicEnv: PublicEnv = parsePublicEnv();

let cachedServerEnv: ServerEnv | null = null;

/**
 * Returns validated server-only environment variables.
 * Throws if called from a browser/client bundle or if configuration is invalid.
 */
export function getServerEnv(): ServerEnv {
  if (!cachedServerEnv) {
    cachedServerEnv = parseServerEnv();
  }
  return cachedServerEnv;
}

/**
 * Returns the validated runtime DATABASE_URL or throws a clear error if unset.
 * Use only in server-side database code.
 */
export function getRequiredDatabaseUrl(): string {
  const { DATABASE_URL } = getServerEnv();
  if (!DATABASE_URL) {
    throw new Error(
      "DATABASE_URL is not configured. Set it in .env.local for local development or in your deployment environment.",
    );
  }
  return DATABASE_URL;
}
