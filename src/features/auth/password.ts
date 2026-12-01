import "server-only";
import argon2 from "argon2";

/**
 * OWASP-recommended Argon2id parameters for password hashing.
 */
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
} as const;

/**
 * Hashes a plaintext password using Argon2id with a random salt.
 */
export async function hashPassword(plainTextPassword: string): Promise<string> {
  if (!plainTextPassword || plainTextPassword.length === 0) {
    throw new Error("Password must not be empty.");
  }
  return argon2.hash(plainTextPassword, ARGON2_OPTIONS);
}

/**
 * Verifies a plaintext password against a stored Argon2id hash.
 * Returns `false` for invalid hashes or mismatches without throwing.
 */
export async function verifyPassword(
  passwordHash: string,
  plainTextPassword: string,
): Promise<boolean> {
  if (!passwordHash || !plainTextPassword) {
    return false;
  }

  try {
    return await argon2.verify(passwordHash, plainTextPassword);
  } catch {
    return false;
  }
}
