import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { z } from "zod";
import { PrismaClient } from "@/generated/prisma/client";
import {
  createSupabaseAuthUser,
  deleteSupabaseAuthUser,
  updateSupabaseAuthUser,
} from "@/features/auth/supabase-auth";
import { emailSchema, passwordSchema } from "@/features/auth/schemas";
import { getRequiredDatabaseUrl } from "@/lib/config/env";

const DEFAULT_ADMIN_NAME = "Cafe Admin";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(100, "Name must not exceed 100 characters.");

interface AdminInput {
  email?: string;
  password?: string;
  name?: string;
  execute: boolean;
  help: boolean;
}

function printUsage(): void {
  console.log(`Usage:
  npm run db:create-admin -- --email <email> --password <password> [--name <name>] [--execute]
  npm run db:create-admin -- <email> <password> [name] [--execute]

By default this script runs in DRY-RUN mode (zero Supabase Auth calls and zero PostgreSQL writes).
Pass --execute explicitly to create a new Supabase Auth-backed ADMIN account or update an existing linked ADMIN account.

Environment fallbacks:
  ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME`);
}

function parseCliArgs(argv: string[]): AdminInput {
  const result: AdminInput = {
    email: process.env.ADMIN_EMAIL || undefined,
    password: process.env.ADMIN_PASSWORD || undefined,
    name: process.env.ADMIN_NAME || undefined,
    execute: false,
    help: false,
  };
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--help" || arg === "-h") {
      result.help = true;
      return result;
    }

    if (arg === "--execute") {
      result.execute = true;
      continue;
    }

    if (arg === "--email" || arg === "-e") {
      result.email = argv[++i];
      continue;
    }

    if (arg === "--password" || arg === "-p") {
      result.password = argv[++i];
      continue;
    }

    if (arg === "--name" || arg === "-n") {
      result.name = argv[++i];
      continue;
    }

    if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    positional.push(arg);
  }

  if (!result.email && positional[0]) result.email = positional[0];
  if (!result.password && positional[1]) result.password = positional[1];
  if (!result.name && positional[2]) result.name = positional[2];

  return result;
}

async function promptMissingFields(parsed: AdminInput): Promise<{
  email: string;
  password: string;
  name?: string;
}> {
  if ((parsed.email && parsed.password) || !input.isTTY) {
    if (!parsed.email || !parsed.password) {
      throw new Error(
        "Missing email or password. Pass --email and --password, or run interactively in a terminal.",
      );
    }
    return {
      email: parsed.email,
      password: parsed.password,
      name: parsed.name,
    };
  }

  const rl = createInterface({ input, output });
  try {
    const email = parsed.email ?? (await rl.question("Admin email: "));
    const password =
      parsed.password ?? (await rl.question("Admin password: "));
    let name = parsed.name;
    if (!name) {
      const answeredName = await rl.question(
        `Admin name [${DEFAULT_ADMIN_NAME}]: `,
      );
      name = answeredName.trim() || undefined;
    }
    return { email, password, name };
  } finally {
    rl.close();
  }
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  if (cli.help) {
    printUsage();
    return;
  }

  const raw = await promptMissingFields(cli);
  const email = emailSchema.parse(raw.email);
  const password = passwordSchema.parse(raw.password);
  const explicitName = raw.name ? nameSchema.parse(raw.name) : undefined;

  const connectionString = getRequiredDatabaseUrl();
  const pool = new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const existing = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        role: true,
        isActive: true,
        supabaseAuthUserId: true,
      },
    });

    if (existing && existing.role !== "ADMIN") {
      throw new Error(
        `Account ${email} already exists with role ${existing.role}. Refusing to escalate a non-ADMIN account.`,
      );
    }

    if (existing && !existing.supabaseAuthUserId) {
      throw new Error(
        `Account ${email} is unlinked (missing supabaseAuthUserId). Migrate it via scripts/migrate-staff-to-supabase.ts before updating.`,
      );
    }

    const resolvedName = explicitName ?? existing?.name ?? DEFAULT_ADMIN_NAME;

    if (!cli.execute) {
      const plannedAction = existing ? "update linked ADMIN" : "create new Supabase Auth-backed ADMIN";
      console.log(
        `[DRY-RUN] Would ${plannedAction} (${email}, name="${resolvedName}"). Re-run with --execute to apply.`,
      );
      return;
    }

    if (existing && existing.supabaseAuthUserId) {
      await updateSupabaseAuthUser(existing.supabaseAuthUserId, {
        password,
        emailConfirm: true,
      });

      const updated = await prisma.user.update({
        where: { id: existing.id },
        data: {
          name: resolvedName,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      });

      await prisma.auditLog.create({
        data: {
          userId: updated.id,
          action: "ADMIN_BOOTSTRAP_UPDATED",
          entityType: "User",
          entityId: updated.id,
          metadata: { email: updated.email },
        },
      });

      console.log("Updated linked admin user:", updated);
      return;
    }

    // Create identity in Supabase Auth first; never fabricate a legacy Argon2 hash.
    const supabaseUser = await createSupabaseAuthUser({
      email,
      password,
      emailConfirm: true,
    });

    try {
      const created = await prisma.user.create({
        data: {
          supabaseAuthUserId: supabaseUser.supabaseAuthUserId,
          name: resolvedName,
          email,
          passwordHash: null,
          role: "ADMIN",
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      });

      await prisma.auditLog.create({
        data: {
          userId: created.id,
          action: "ADMIN_BOOTSTRAP_CREATED",
          entityType: "User",
          entityId: created.id,
          metadata: { email: created.email },
        },
      });

      console.log("Created admin user:", created);
    } catch (error) {
      try {
        await deleteSupabaseAuthUser(supabaseUser.supabaseAuthUserId);
      } catch {
        console.warn(
          `[create-admin] Compensating delete failed for supabaseAuthUserId=${supabaseUser.supabaseAuthUserId}. Manual cleanup required.`,
        );
      }
      throw error;
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  if (error instanceof z.ZodError) {
    console.error("Validation error:");
    for (const issue of error.issues) {
      console.error(`- ${issue.message}`);
    }
    process.exit(1);
  }

  console.error(
    "Failed to create admin user:",
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
