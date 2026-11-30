// Atualiza o svgPath dos circuitos no banco apontado por DATABASE_URL,
// usando os traçados definidos em prisma/seed.ts. Não apaga nem altera outros dados.
//
// Uso:
//   node scripts/update-circuit-svgpaths.mjs --dry-run   (só mostra o que mudaria)
//   node scripts/update-circuit-svgpaths.mjs             (aplica)
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const IDS = [
  "cir-silverstone",
  "cir-spa",
  "cir-suzuka",
  "cir-lusail",
  "cir-yas",
];
const dryRun = process.argv.includes("--dry-run");

const seed = readFileSync(new URL("../prisma/seed.ts", import.meta.url), "utf8");
const prisma = new PrismaClient();

try {
  for (const id of IDS) {
    const start = seed.indexOf(`id: "${id}"`);
    const m = start >= 0 ? /svgPath:\s*"([^"]+)"/.exec(seed.slice(start)) : null;
    if (!m) {
      console.warn(`[${id}] svgPath não encontrado no seed, ignorado`);
      continue;
    }
    const current = await prisma.circuit.findUnique({
      where: { id },
      select: { svgPath: true },
    });
    if (!current) {
      console.warn(`[${id}] circuito não existe no banco, ignorado`);
      continue;
    }
    if (current.svgPath === m[1]) {
      console.log(`[${id}] já está atualizado`);
      continue;
    }
    if (dryRun) {
      console.log(`[${id}] seria atualizado (dry-run)`);
      continue;
    }
    await prisma.circuit.update({ where: { id }, data: { svgPath: m[1] } });
    console.log(`[${id}] atualizado`);
  }
} finally {
  await prisma.$disconnect();
}

