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
  GLOBAL_PARTNERS: "Rodapé Global — Banner Oficial (Todas as Páginas)",
};

export interface SponsorSlotGuide {
  slot: SponsorSlot;
  title: string;
  location: string;
  recommendedDimensions: string;
  aspectRatio: string;
  idealFormat: string;
  renderedHeight: string;
  displayMode: string;
  description: string;
}

export const SPONSOR_SLOT_GUIDES: Record<SponsorSlot, SponsorSlotGuide> = {
  HOME_MAIN: {
    slot: "HOME_MAIN",
    title: "Página Inicial — Banner Principal",
    location: "Página Inicial (Home), entre os cards de destaques e as notícias",
    recommendedDimensions: "1920 × 400 px (ou 1200 × 280 px)",
    aspectRatio: "16:9 a 5:1 (Panorâmico Destaque)",
    idealFormat: "WEBP, PNG ou JPG de alta resolução",
    renderedHeight: "224px (desktop), 192px (tablet), 144px (mobile)",
    displayMode: "Banner Destaque (Largura Total / Grid Duplo)",
    description:
      "Espaço nobre no centro da Home. Se houver 1 banner, preenche 100% da largura. Com 2 ou mais banners neste slot, organiza-se automaticamente em um grid duplo responsivo.",
  },
  CHAMPIONSHIP_TOP: {
    slot: "CHAMPIONSHIP_TOP",
    title: "Campeonato — Topo da Classificação",
    location: "Página de Campeonato, diretamente acima da tabela de pontos",
    recommendedDimensions: "1920 × 280 px (ou 1200 × 200 px)",
    aspectRatio: "6:1 a 8:1 (Faixa Leaderboard Horizontal)",
    idealFormat: "WEBP, PNG ou JPG",
    renderedHeight: "144px (desktop), 112px (mobile)",
    displayMode: "Faixa Horizontal Compacta (object-cover)",
    description:
      "Espaço nobre acima da tabela geral de pilotos e equipes do campeonato, estilo faixa oficial de patrocinador de troféus.",
  },
  RACE_BROADCAST: {
    slot: "RACE_BROADCAST",
    title: "Corridas & Transmissão — Banner de Pista",
    location: "Página de Corridas, acima da lista de etapas e transmissão ao vivo",
    recommendedDimensions: "1920 × 280 px (ou 1200 × 200 px)",
    aspectRatio: "6:1 a 8:1 (Faixa Leaderboard Horizontal)",
    idealFormat: "WEBP, PNG ou JPG",
    renderedHeight: "144px (desktop), 112px (mobile)",
    displayMode: "Faixa Horizontal Compacta (object-cover)",
    description:
      "Espaço acima da grade de calendário e do cockpit de transmissão das corridas, simulando placas de publicidade de pista.",
  },
  TEAMS_GARAGE: {
    slot: "TEAMS_GARAGE",
    title: "Escuderias & Garagem — Parceiro Técnico",
    location: "Página de Escuderias, acima do grid dos construtores",
    recommendedDimensions: "1920 × 280 px (ou 1200 × 200 px)",
    aspectRatio: "6:1 a 8:1 (Faixa Leaderboard Horizontal)",
    idealFormat: "WEBP, PNG ou JPG",
    renderedHeight: "144px (desktop), 112px (mobile)",
    displayMode: "Faixa Horizontal Compacta (object-cover)",
    description:
      "Espaço dedicado aos parceiros técnicos, fabricantes de peças e fornecedores de combustível das equipes.",
  },
  GLOBAL_PARTNERS: {
    slot: "GLOBAL_PARTNERS",
    title: "Rodapé Global — Banner Oficial (Todas as Páginas)",
    location: "Rodapé Global presente em todas as páginas do site",
    recommendedDimensions: "1920 × 400 px (ou 1200 × 280 px)",
    aspectRatio: "16:9 a 5:1 (Panorâmico Destaque)",
    idealFormat: "WEBP, PNG ou JPG de alta resolução",
    renderedHeight: "224px (desktop), 192px (tablet), 144px (mobile)",
    displayMode: "Banner Destaque (Largura Total / Grid Duplo)",
    description:
      "Espaço nobre no rodapé de todas as páginas do site. Segue rigorosamente as mesmas medidas panorâmicas e de alta definição do Banner Principal da Página Inicial.",
  },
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

