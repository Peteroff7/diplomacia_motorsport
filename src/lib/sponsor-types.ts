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

