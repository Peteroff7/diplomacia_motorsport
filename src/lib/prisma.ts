import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  middlewareRegistered: boolean | undefined;
};

const TRANSIENT_ERROR_CODES = new Set([
  "P1001", // Can't reach database server (Neon cold start waking up)
  "P1002", // The database server was reached but timed out
  "P1008", // Operations timed out
  "P1017", // Server has closed the connection
]);

function isTransientColdStartError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: string }).code;
  if (code && TRANSIENT_ERROR_CODES.has(code)) return true;
  const message = String((err as { message?: string }).message || "");
  return (
    message.includes("Can't reach database server") ||
    message.includes("Timed out") ||
    message.includes("Server has closed the connection") ||
    message.includes("Connection terminated unexpectedly") ||
    message.includes("ECONNRESET")
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error"],
  });

if (!globalForPrisma.middlewareRegistered) {
  prisma.$use(async (params, next) => {
    const maxRetries = 3;
    const delays = [450, 1000, 2000];

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await next(params);
      } catch (err) {
        if (attempt < maxRetries && isTransientColdStartError(err)) {
          await sleep(delays[attempt] || 1500);
          continue;
        }
        throw err;
      }
    }
  });
  globalForPrisma.middlewareRegistered = true;
}

// Garante reutilização do singleton do PrismaClient mesmo em containers serverless quentes
globalForPrisma.prisma = prisma;
