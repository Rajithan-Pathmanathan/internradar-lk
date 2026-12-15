import { defineConfig, env } from "prisma/config";

// Prisma 7 does not read .env by itself. One .env lives at the repo root.
process.loadEnvFile(new URL("../../.env", import.meta.url));

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: env("DATABASE_URL") },
});
