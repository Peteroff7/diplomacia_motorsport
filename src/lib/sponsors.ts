import * as React from "react";
import { prisma } from "./prisma";
import {
  SponsorBanner,
  SponsorSlot,
  SPONSOR_SLOT_LABELS,
  SPONSORS_CONFIG_RECORD_ID,
} from "./sponsor-types";
import { getOrSetCache, invalidateCacheTags, setCacheValue } from "./server-cache";

export type { SponsorBanner, SponsorSlot };
export { SPONSOR_SLOT_LABELS, SPONSORS_CONFIG_RECORD_ID };

const rscCache: <T extends (...args: never[]) => unknown>(fn: T) => T =
  typeof React.cache === "function" ? React.cache : (fn) => fn;

async function fetchSponsorsFromDb(): Promise<SponsorBanner[]> {
  try {
    const record = await prisma.auditLog.findUnique({
      where: { id: SPONSORS_CONFIG_RECORD_ID },
      select: { newState: true },
    });
    if (!record || !record.newState) {
      return [];
    }
    const parsed = JSON.parse(record.newState);
    if (!Array.isArray(parsed)) return [];
    return parsed as SponsorBanner[];
  } catch {
    return [];
  }
}

const SPONSORS_CACHE_TTL_MS = 60_000;

const getSponsorsCachedInRender = rscCache(async (): Promise<SponsorBanner[]> => {
  return getOrSetCache(
    "sponsors:global",
    SPONSORS_CACHE_TTL_MS,
    ["sponsors"],
    fetchSponsorsFromDb,
    { allowServerlessTtl: true }
  );
});

export async function getSponsors(options?: {
  fresh?: boolean;
  slot?: SponsorSlot;
}): Promise<SponsorBanner[]> {
  const allSponsors = options?.fresh
    ? await fetchSponsorsFromDb()
    : await getSponsorsCachedInRender();

  if (options?.slot) {
    return allSponsors.filter((s) => s.slot === options.slot);
  }
  return allSponsors;
}

export async function saveSponsors(
  sponsors: SponsorBanner[],
  adminId: string
): Promise<void> {
  const payload = JSON.stringify(sponsors);
  await prisma.auditLog.upsert({
    where: { id: SPONSORS_CONFIG_RECORD_ID },
    update: {
      adminId,
      newState: payload,
      summary: `Catálogo de patrocinadores atualizado (${sponsors.length} banner(s) ativo(s)).`,
    },
    create: {
      id: SPONSORS_CONFIG_RECORD_ID,
      adminId,
      actionType: "SPONSORS_CONFIG",
      targetEntity: "Sponsor",
      targetId: "global",
      summary: `Catálogo de patrocinadores inicializado (${sponsors.length} banner(s)).`,
      previousState: "[]",
      newState: payload,
      reason: "Armazenamento de configuração de patrocinadores.",
    },
  });
  invalidateCacheTags(["sponsors"]);
  setCacheValue("sponsors:global", sponsors, SPONSORS_CACHE_TTL_MS, ["sponsors"]);
}
