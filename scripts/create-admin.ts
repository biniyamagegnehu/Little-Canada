import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { z } from "zod";
import { PrismaClient } from "@/generated/prisma/client";
import { hashPassword } from "@/features/auth/password";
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
  help: boolean;
}

function printUsage(): void {
  console.log(`Usage:
  npm run db:create-admin -- --email <email> --password <password> [--name <name>]
  npm run db:create-admin -- <email> <password> [name]
  npm run db:create-admin   (interactive prompt)

Environment fallbacks:
  ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME`);
}

function parseCliArgs(argv: string[]): AdminInput {
  const result: AdminInput = {
    email: process.env.ADMIN_EMAIL || undefined,
    password: process.env.ADMIN_PASSWORD || undefined,
    name: process.env.ADMIN_NAME || undefined,
    help: false,
  };
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--help" || arg === "-h") {
      result.help = true;
      return result;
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
      select: { id: true, name: true },
    });

    const passwordHash = await hashPassword(password);
    const resolvedName = explicitName ?? existing?.name ?? DEFAULT_ADMIN_NAME;

    const user = await prisma.user.upsert({
      where: { email },
      update: {
        name: resolvedName,
        passwordHash,
        role: "ADMIN",
        isActive: true,
      },
      create: {
        name: resolvedName,
        email,
        passwordHash,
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

    const action = existing ? "Updated" : "Created";
    console.log(`${action} admin user:`, user);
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
