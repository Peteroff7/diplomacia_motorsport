import { prisma } from "./prisma";

export type SponsorSlot =
  | "HOME_MAIN"
  | "CHAMPIONSHIP_TOP"
  | "RACE_BROADCAST"
  | "TEAMS_GARAGE"
  | "GLOBAL_PARTNERS";

export const SPONSOR_SLOT_LABELS: Record<SponsorSlot, string> = {
  HOME_MAIN: "Página Inicial — Banner Principal (Destaque)",
  CHAMPIONSHIP_TOP: "Campeonato — Topo da Classificação",
  RACE_BROADCAST: "Corridas & Transmissão Ao Vivo — Banner de Pista",
  TEAMS_GARAGE: "Escuderias & Garagem — Parceiro Técnico",
  GLOBAL_PARTNERS: "Rodapé Global — Régua Oficial (Todas as Páginas)",
};

export interface SponsorBanner {
  id: string;
  name: string;
  imageUrl: string;
  targetUrl?: string;
  tagline?: string;
  slot: SponsorSlot;
  createdAt: string;
}

export const SPONSORS_CONFIG_RECORD_ID = "system-sponsors-config";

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
