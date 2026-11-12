import { prisma } from "./prisma";
import {
  SponsorBanner,
  SponsorSlot,
  SPONSOR_SLOT_LABELS,
  SPONSORS_CONFIG_RECORD_ID,
} from "./sponsor-types";

export type { SponsorBanner, SponsorSlot };
export { SPONSOR_SLOT_LABELS, SPONSORS_CONFIG_RECORD_ID };

export async function getSponsors(): Promise<SponsorBanner[]> {
  try {
    const record = await prisma.auditLog.findUnique({
      where: { id: SPONSORS_CONFIG_RECORD_ID },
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
}
