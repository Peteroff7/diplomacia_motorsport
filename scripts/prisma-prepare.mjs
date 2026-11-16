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

try {
  execSync("npx prisma generate", { stdio: "inherit" });
} catch (err) {
  const clientIndex = path.join(
    rootDir,
    "node_modules",
    ".prisma",
    "client",
    "index.js"
  );
  if (process.platform === "win32" && fs.existsSync(clientIndex)) {
    console.warn(
      "⚠️ [Prisma Prepare] Aviso no Windows: query_engine-windows.dll.node em uso pelo servidor dev ativo; mantendo cliente Prisma já gerado."
    );
  } else {
    throw err;
  }
}

if (shouldDeployPush && dbUrl.startsWith("postgres")) {
  const migrationsDir = path.join(prismaDir, "migrations");
  try {
    if (fs.existsSync(migrationsDir) && fs.readdirSync(migrationsDir).length > 0) {
      console.log(
        "🚀 [Prisma Deploy] Aplicando migrations controladas no PostgreSQL (prisma migrate deploy)..."
      );
      execSync("npx prisma migrate deploy", { stdio: "inherit" });
    } else {
      console.log(
        "🚀 [Prisma Deploy] Sincronizando schema de forma segura (sem perda de dados) no PostgreSQL (prisma db push --skip-generate)..."
      );
      execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
    }
    console.log(
      "🌱 [Prisma Deploy] Verificando seed inicial da temporada..."
    );
    execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
  } catch (err) {
    if (dbUrl.includes(".railway.internal") || process.env.RAILWAY_ENVIRONMENT) {
      console.warn(
        "⚠️ [Prisma Deploy] Rede privada (.railway.internal) não acessível nesta fase (normal durante o build no Railway). A sincronização ocorrerá no startup do container."
      );
    } else {
      throw err;
    }
  }
}
