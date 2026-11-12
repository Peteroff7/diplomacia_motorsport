export type ChassisStyleId =
  | "CLASSIC_80S"
  | "AGRESSIVE_2000S"
  | "MODERN_2026"
  | "CONCEPT_FUTURE";

export type LiveryPatternId =
  | "SOLID_PRO"
  | "TWO_TONE_SPLIT"
  | "GRADIENT_FLOW"
  | "RACING_STRIPES"
  | "APEX_GEOMETRIC";

export type WheelStyleColorId =
  | "GOLD"
  | "SILVER"
  | "BLACK"
  | "TEAM_PRIMARY"
  | "TEAM_SECONDARY";

export type AeroAccentMode = "CARBON" | "PRIMARY" | "SECONDARY";

export type TeamFontColorMode = "WHITE" | "BLACK";

export interface CarVisualConfig {
  chassisStyle: ChassisStyleId;
  liveryPattern: LiveryPatternId;
  wheelColor: WheelStyleColorId;
  tireStripeColor: string;
  aeroAccent: AeroAccentMode;
  helmetColor: string;
  fontColor: TeamFontColorMode;
  customDecalText?: string;
}

export interface ChassisStyleMeta {
  id: ChassisStyleId;
  name: string;
  eraTag: string;
  shortDesc: string;
  specs: string;
}

export const CHASSIS_STYLES: ChassisStyleMeta[] = [
  {
    id: "CLASSIC_80S",
    name: "Clássico",
    eraTag: "F1 Anos 80 / Início 90",
    shortDesc:
      "Bico baixo pontiagudo, cockpit aberto sem halo, santantônio curvo clássico, pneus largos Eagle e asa traseira reta.",
    specs: "Sem Halo • Pneus 13\" Balão • Bico Baixo Clássico",
  },
  {
    id: "AGRESSIVE_2000S",
    name: "Anos 2000",
    eraTag: "Era V10 / V8 Agressiva",
    shortDesc:
      "Bico elevado com pilares duplos, aerodinâmica agressiva com aletas laterais, entradas de ar esculpidas e perfil veloz.",
    specs: "Aero Agressiva • Bico Elevado • Perfil Anos 2000",
  },
  {
    id: "MODERN_2026",
    name: "Moderno",
    eraTag: "Regulamento F1 2026",
    shortDesc:
      "Halo integrado ao chassi, sidepods downwash com brânquias de refrigeração, asa traseira curvada e rodas aro 18\".",
    specs: "Halo Titânio • Guelras Laterais • Rodas 18\" P-Zero",
  },
  {
    id: "CONCEPT_FUTURE",
    name: "Conceito",
    eraTag: "Protótipo Futurista X",
    shortDesc:
      "Carenagem furtiva com canopy fechado, difusores extremos, aletas sobre as rodas e linhas sci-fi de efeito solo.",
    specs: "Canopy Fechado • Asa Delta Baixa • Rodas Aero",
  },
];

export const LIVERY_PATTERNS: {
  id: LiveryPatternId;
  name: string;
  description: string;
}[] = [
  {
    id: "TWO_TONE_SPLIT",
    name: "Bicolor Clássico",
    description: "Divisão horizontal tradicional entre cor principal e secundária",
  },
  {
    id: "GRADIENT_FLOW",
    name: "Degradê Aero",
    description: "Transição fluida da dianteira para a traseira estilo túnel de vento",
  },
  {
    id: "SOLID_PRO",
    name: "Sólido & Carbono",
    description: "Pintura pura de fábrica com assoalho e saias em fibra de carbono",
  },
  {
    id: "RACING_STRIPES",
    name: "Faixas de Competição",
    description: "Listras diagonais de alta velocidade cruzando o capô do motor",
  },
  {
    id: "APEX_GEOMETRIC",
    name: "Corte Agressivo Apex",
    description: "Recortes angulares de contraste nas laterais e cobertura do motor",
  },
];

export const WHEEL_COLOR_OPTIONS: {
  id: WheelStyleColorId;
  name: string;
}[] = [
  { id: "BLACK", name: "Preto Carbono" },
  { id: "GOLD", name: "Dourado Clássico BBS" },
  { id: "SILVER", name: "Prata Alumínio" },
  { id: "TEAM_PRIMARY", name: "Cor Principal da Equipe" },
  { id: "TEAM_SECONDARY", name: "Cor Secundária da Equipe" },
];

export const TIRE_STRIPE_OPTIONS: {
  color: string;
  label: string;
  compound: string;
}[] = [
  { color: "#FACC15", label: "Amarelo (Médio / Eagle)", compound: "MEDIUM" },
  { color: "#EF4444", label: "Vermelho (Macio / Soft)", compound: "SOFT" },
  { color: "#F8FAFC", label: "Branco (Duro / Hard)", compound: "HARD" },
  { color: "#F97316", label: "Laranja (Conceito / Super)", compound: "CONCEPT" },
  { color: "#22C55E", label: "Verde (Intermediário)", compound: "INTER" },
  { color: "#38BDF8", label: "Azul (Chuva Forte)", compound: "WET" },
];

export const AERO_ACCENT_OPTIONS: {
  id: AeroAccentMode;
  name: string;
}[] = [
  { id: "CARBON", name: "Asas em Carbono Escuro" },
  { id: "PRIMARY", name: "Asas na Cor Principal" },
  { id: "SECONDARY", name: "Asas na Cor Secundária" },
];

export const FONT_COLOR_OPTIONS: {
  id: TeamFontColorMode;
  name: string;
  hex: string;
}[] = [
  { id: "WHITE", name: "Fonte Branca", hex: "#FFFFFF" },
  { id: "BLACK", name: "Fonte Preta", hex: "#090D16" },
];

export const DEFAULT_CAR_VISUAL: CarVisualConfig = {
  chassisStyle: "MODERN_2026",
  liveryPattern: "GRADIENT_FLOW",
  wheelColor: "BLACK",
  tireStripeColor: "#FACC15",
  aeroAccent: "CARBON",
  helmetColor: "#FACC15",
  fontColor: "WHITE",
  customDecalText: "",
};

export function isLightHexColor(hex?: string | null): boolean {
  if (!hex) return false;
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6 && clean.length !== 3) return false;
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  if (isNaN(num)) return false;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  // Luminância relativa perceptiva
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65;
}

export function parseCarVisualConfig(
  rawJsonOrLogoUrl?: string | null,
  fallbackPrimaryColor?: string | null
): CarVisualConfig {
  const defaultFontColor: TeamFontColorMode = isLightHexColor(
    fallbackPrimaryColor
  )
    ? "BLACK"
    : "WHITE";

  if (!rawJsonOrLogoUrl) {
    return { ...DEFAULT_CAR_VISUAL, fontColor: defaultFontColor };
  }
  try {
    const parsed = JSON.parse(rawJsonOrLogoUrl);
    if (parsed && typeof parsed === "object" && parsed.chassisStyle) {
      return {
        chassisStyle:
          parsed.chassisStyle === "CLASSIC_80S" ||
          parsed.chassisStyle === "AGRESSIVE_2000S" ||
          parsed.chassisStyle === "MODERN_2026" ||
          parsed.chassisStyle === "CONCEPT_FUTURE"
            ? parsed.chassisStyle
            : DEFAULT_CAR_VISUAL.chassisStyle,
        liveryPattern:
          parsed.liveryPattern === "SOLID_PRO" ||
          parsed.liveryPattern === "TWO_TONE_SPLIT" ||
          parsed.liveryPattern === "GRADIENT_FLOW" ||
          parsed.liveryPattern === "RACING_STRIPES" ||
          parsed.liveryPattern === "APEX_GEOMETRIC"
            ? parsed.liveryPattern
            : DEFAULT_CAR_VISUAL.liveryPattern,
        wheelColor:
          parsed.wheelColor === "GOLD" ||
          parsed.wheelColor === "SILVER" ||
          parsed.wheelColor === "BLACK" ||
          parsed.wheelColor === "TEAM_PRIMARY" ||
          parsed.wheelColor === "TEAM_SECONDARY"
            ? parsed.wheelColor
            : DEFAULT_CAR_VISUAL.wheelColor,
        tireStripeColor:
          typeof parsed.tireStripeColor === "string" && parsed.tireStripeColor
            ? parsed.tireStripeColor
            : DEFAULT_CAR_VISUAL.tireStripeColor,
        aeroAccent:
          parsed.aeroAccent === "CARBON" ||
          parsed.aeroAccent === "PRIMARY" ||
          parsed.aeroAccent === "SECONDARY"
            ? parsed.aeroAccent
            : DEFAULT_CAR_VISUAL.aeroAccent,
        helmetColor:
          typeof parsed.helmetColor === "string" && parsed.helmetColor
            ? parsed.helmetColor
            : DEFAULT_CAR_VISUAL.helmetColor,
        fontColor:
          parsed.fontColor === "BLACK" || parsed.fontColor === "WHITE"
            ? parsed.fontColor
            : defaultFontColor,
        customDecalText:
          typeof parsed.customDecalText === "string"
            ? parsed.customDecalText.slice(0, 14)
            : "",
      };
    }
  } catch {
    // Caso não seja JSON válido, retorna configuração padrão
  }
  return { ...DEFAULT_CAR_VISUAL, fontColor: defaultFontColor };
}

export function getTeamFontColorHex(
  rawJsonOrLogoUrl?: string | null,
  primaryColor?: string | null
): "#FFFFFF" | "#090D16" {
  const cfg = parseCarVisualConfig(rawJsonOrLogoUrl, primaryColor);
  return cfg.fontColor === "BLACK" ? "#090D16" : "#FFFFFF";
}

export function serializeCarVisualConfig(config: CarVisualConfig): string {
  return JSON.stringify(config);
}

export function getChassisMeta(styleId: ChassisStyleId): ChassisStyleMeta {
  return (
    CHASSIS_STYLES.find((s) => s.id === styleId) || CHASSIS_STYLES[2]
  );
}

