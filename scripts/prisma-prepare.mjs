import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const rootDir = process.cwd();
const prismaDir = path.join(rootDir, "prisma");
const targetSchema = path.join(prismaDir, "schema.prisma");
const postgresSchema = path.join(prismaDir, "schema.postgresql.prisma");
const sqliteSchema = path.join(prismaDir, "schema.sqlite.prisma");

const dbUrl = (process.env.DATABASE_URL || "").trim();
const isNetlify = process.env.NETLIFY === "true";
const isPostgres =
  dbUrl.startsWith("postgres://") ||
  dbUrl.startsWith("postgresql://") ||
  (isNetlify && !dbUrl.startsWith("file:"));

const shouldDeployPush = process.argv.includes("--deploy");

if (isPostgres) {
  console.log(
    "🐘 [Prisma Prepare] Detectado ambiente PostgreSQL (Neon / Netlify) — aplicando schema.postgresql.prisma..."
  );
  fs.copyFileSync(postgresSchema, targetSchema);
} else {
  console.log(
    "💾 [Prisma Prepare] Detectado ambiente local SQLite — aplicando schema.sqlite.prisma..."
  );
  if (fs.existsSync(sqliteSchema)) {
    fs.copyFileSync(sqliteSchema, targetSchema);
  }
}

execSync("npx prisma generate", { stdio: "inherit" });

if (shouldDeployPush && dbUrl.startsWith("postgres")) {
  console.log(
    "🚀 [Prisma Deploy] Sincronizando schema com banco Neon PostgreSQL (prisma db push)..."
  );
  execSync("npx prisma db push --accept-data-loss", { stdio: "inherit" });
  console.log(
    "🌱 [Prisma Deploy] Verificando seed inicial da temporada no Neon..."
  );
  execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
}
