import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Load Next.js local env first, then fall back to .env if present
config({ path: ".env.local" });
config();

const migrationUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  ...(migrationUrl ? { datasource: { url: migrationUrl } } : {}),
});
