"use client";

import React, { useId } from "react";
import {
  CarVisualConfig,
  DEFAULT_CAR_VISUAL,
  getChassisMeta,
} from "@/lib/car-visuals";

interface F1CarVisualizerProps {
  primaryColor: string;
  secondaryColor: string;
  shortName?: string;
  modelName?: string;
  carNumber?: number | string;
  config?: Partial<CarVisualConfig>;
  className?: string;
  compact?: boolean;
  showBadge?: boolean;
}

export function F1CarVisualizer({
  primaryColor = "#E10600",
  secondaryColor = "#FACC15",
  shortName = "DM",
  modelName = "DM-26",
  carNumber = 1,
  config,
  className = "",
  compact = false,
  showBadge = true,
}: F1CarVisualizerProps) {
  const uid = useId().replace(/:/g, "");
  const visual: CarVisualConfig = {
    ...DEFAULT_CAR_VISUAL,
    ...config,
  };

  const chassisMeta = getChassisMeta(visual.chassisStyle);
  const decalText = (visual.customDecalText || shortName || "DM").toUpperCase();
  const displayNum = String(carNumber ?? 1);
  const resolvedFontColor =
    visual.fontColor === "BLACK" ? "#090D16" : "#FFFFFF";

  // Resolução da cor das rodas
  const resolvedWheelColor =
    visual.wheelColor === "GOLD"
      ? "#EAB308"
      : visual.wheelColor === "SILVER"
      ? "#CBD5E1"
      : visual.wheelColor === "TEAM_PRIMARY"
      ? primaryColor
      : visual.wheelColor === "TEAM_SECONDARY"
      ? secondaryColor
      : "#1E293B";

  // Resolução do acabamento de asas e detalhes aerodinâmicos
  const resolvedWingColor =
    visual.aeroAccent === "PRIMARY"
      ? primaryColor
      : visual.aeroAccent === "SECONDARY"
      ? secondaryColor
      : "#111520";

  const bodyFillUrl =
    visual.liveryPattern === "GRADIENT_FLOW"
      ? `url(#grad-flow-${uid})`
      : visual.liveryPattern === "TWO_TONE_SPLIT"
      ? `url(#two-tone-${uid})`
      : primaryColor;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-motorsport-border/90 bg-gradient-to-b from-[#141926] via-[#0B0E17] to-[#07090F] ${
        compact ? "p-3" : "p-4 sm:p-5"
      } ${className}`}
    >
      {/* Luz de Estúdio Superior */}
      <div
        className="pointer-events-none absolute -top-20 left-1/2 h-44 w-4/5 -translate-x-1/2 rounded-full opacity-25 blur-3xl"
        style={{
          background: `radial-gradient(circle, ${primaryColor}, ${secondaryColor}, transparent 70%)`,
        }}
      />

      {showBadge && (
        <div className="relative z-10 mb-1 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-5 items-center justify-center rounded px-1.5 font-display text-[10px] font-black shadow"
              style={{
                backgroundColor: primaryColor,
                color: resolvedFontColor,
              }}
            >
              {shortName}
            </span>
            <span className="font-display text-[11px] font-black uppercase tracking-wider text-white">
              {modelName}
            </span>
            <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
              {chassisMeta.name} • {chassisMeta.eraTag}
            </span>
          </div>
          {!compact && (
            <span className="font-mono text-[10px] text-slate-400">
              {chassisMeta.specs}
            </span>
          )}
        </div>
      )}

      {/* Renderização Vetorial de Estúdio do Monoposto */}
      <div className="relative z-10 w-full">
        <svg
          viewBox="0 0 800 265"
          className="h-auto w-full select-none drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)]"
          role="img"
          aria-label={`Monoposto ${modelName} - Estilo ${chassisMeta.name}`}
        >
          <defs>
            {/* Degradê Fluido (Estilo Túnel de Vento) */}
            <linearGradient
              id={`grad-flow-${uid}`}
              x1="8%"
              y1="30%"
              x2="92%"
              y2="60%"
            >
              <stop offset="0%" stopColor={primaryColor} />
              <stop offset="55%" stopColor={primaryColor} />
              <stop offset="100%" stopColor={secondaryColor} />
            </linearGradient>

            {/* Bicolor Horizontal (Anos 80 / 90) */}
            <linearGradient
              id={`two-tone-${uid}`}
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor={primaryColor} />
              <stop offset="56%" stopColor={primaryColor} />
              <stop offset="57%" stopColor="#FFFFFF" />
              <stop offset="60%" stopColor={secondaryColor} />
              <stop offset="100%" stopColor={secondaryColor} />
            </linearGradient>

            {/* Volume 3D e Brilho de Estúdio Superior */}
            <linearGradient
              id={`studio-gloss-${uid}`}
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.42" />
              <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.08" />
              <stop offset="68%" stopColor="#000000" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.58" />
            </linearGradient>

            {/* Fibra de Carbono Escura */}
            <linearGradient
              id={`carbon-${uid}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#1E2433" />
              <stop offset="50%" stopColor="#0F131D" />
              <stop offset="100%" stopColor="#07090E" />
            </linearGradient>

            {/* Pneu Borracha 3D */}
            <radialGradient id={`tire-rubber-${uid}`} cx="50%" cy="42%" r="55%">
              <stop offset="0%" stopColor="#2A303C" />
              <stop offset="68%" stopColor="#14171F" />
              <stop offset="92%" stopColor="#0B0D12" />
              <stop offset="100%" stopColor="#050608" />
            </radialGradient>

            {/* Reflexo de Piso de Estúdio */}
            <radialGradient id={`floor-glow-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.22" />
              <stop offset="60%" stopColor="#475569" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* PISO DE ESTÚDIO E SOMBRA DE CONTATO */}
          <ellipse
            cx="405"
            cy="226"
            rx="375"
            ry="24"
            fill={`url(#floor-glow-${uid})`}
          />
          <ellipse
            cx="405"
            cy="214"
            rx="332"
            ry="9"
            fill="#020305"
            opacity="0.92"
          />

          {/* Reflexo sutil das rodas no piso (Estilo foto Conceito/Estúdio) */}
          <g opacity="0.16">
            <circle
              cx="205"
              cy="252"
              r="34"
              fill="none"
              stroke={visual.tireStripeColor}
              strokeWidth="4"
            />
            <circle
              cx="615"
              cy="252"
              r="34"
              fill="none"
              stroke={visual.tireStripeColor}
              strokeWidth="4"
            />
          </g>

          {/* =========================================================
              1. ESTILO CLÁSSICO (ANOS 80 / INÍCIO 90 - Ex: Jordan 191 / MP4-4)
             ========================================================= */}
          {visual.chassisStyle === "CLASSIC_80S" && (
            <g>
              {/* Roda Traseira Oposta (Fundo) */}
              <circle cx="595" cy="156" r="46" fill="#0B0D12" opacity="0.85" />
              {/* Roda Dianteira Oposta (Fundo) */}
              <circle cx="222" cy="160" r="43" fill="#0B0D12" opacity="0.85" />

              {/* Assoalho Plano Anos 80 */}
              <path
                d="M 155 198 L 655 198 L 668 205 L 170 205 Z"
                fill={`url(#carbon-${uid})`}
              />

              {/* Corpo Principal Clássico: Bico Baixo Pontudo + Santoantônio Alto Curvo + Capô Motor */}
              <g>
                <path
                  d="M 68 194
                     C 98 176, 152 152, 225 138
                     L 335 128
                     L 352 117
                     L 358 134
                     L 415 134
                     L 432 72
                     C 442 66, 462 66, 482 76
                     C 535 104, 595 134, 658 152
                     L 658 196
                     L 72 196 Z"
                  fill={bodyFillUrl}
                />
                {/* Brilho 3D sobre o chassi clássico */}
                <path
                  d="M 68 194
                     C 98 176, 152 152, 225 138
                     L 335 128
                     L 352 117
                     L 358 134
                     L 415 134
                     L 432 72
                     C 442 66, 462 66, 482 76
                     C 535 104, 595 134, 658 152
                     L 658 196
                     L 72 196 Z"
                  fill={`url(#studio-gloss-${uid})`}
                />
              </g>

              {/* Detalhes de Pintura Extras (Faixas ou Geometria) */}
              {visual.liveryPattern === "RACING_STRIPES" && (
                <g opacity="0.92">
                  <polygon
                    points="435,76 462,72 565,196 532,196"
                    fill={secondaryColor}
                  />
                  <polygon
                    points="475,80 492,84 592,196 575,196"
                    fill="#FFFFFF"
                  />
                </g>
              )}
              {visual.liveryPattern === "APEX_GEOMETRIC" && (
                <path
                  d="M 428 85 L 645 152 L 645 196 L 510 196 Z"
                  fill={secondaryColor}
                  opacity="0.88"
                />
              )}

              {/* Entrada de Ar Clássica do Santoantônio + Capacete Exposto (Sem Halo) */}
              <path
                d="M 426 74 L 434 74 L 430 98 L 422 98 Z"
                fill="#07090E"
              />
              {/* Capacete do Piloto Visível no Cockpit Aberto */}
              <g>
                <circle
                  cx="392"
                  cy="116"
                  r="15"
                  fill={visual.helmetColor}
                  stroke="#0B0E17"
                  strokeWidth="1.5"
                />
                {/* Viseira do Capacete */}
                <path
                  d="M 377 112 L 392 113 L 392 120 L 377 118 Z"
                  fill="#0F172A"
                />
                <line
                  x1="378"
                  y1="122"
                  x2="405"
                  y2="122"
                  stroke={secondaryColor}
                  strokeWidth="2.5"
                />
              </g>
              {/* Pequeno Para-brisa Acrílico Anos 80 */}
              <path
                d="M 334 128 L 356 113 L 362 128 Z"
                fill="#38BDF8"
                opacity="0.45"
              />
              {/* Retrovisor Clássico */}
              <rect
                x="342"
                y="112"
                width="10"
                height="5"
                rx="2"
                fill={secondaryColor}
              />

              {/* Sidepod Retangular Clássico Anos 80/90 com Emblema da Equipe */}
              <path
                d="M 278 148 L 548 146 L 568 196 L 268 196 Z"
                fill={
                  visual.liveryPattern === "TWO_TONE_SPLIT"
                    ? secondaryColor
                    : primaryColor
                }
                stroke="#FFFFFF"
                strokeWidth="1.2"
                strokeOpacity="0.35"
              />
              {/* Entrada do Radiador Lateral */}
              <polygon points="270,150 286,150 278,194 264,194" fill="#06080C" />

              {/* Emblema Clássico na Tampa do Motor (Estilo 7UP / Anos 80) */}
              <text
                x="468"
                y="118"
                fill={resolvedFontColor}
                fontSize="24"
                fontWeight="900"
                fontStyle="italic"
                fontFamily="sans-serif"
                letterSpacing="1"
                opacity="0.95"
              >
                {decalText}
              </text>

              {/* Caixa de Patrocinador no Sidepod (Estilo TicTac / Clássico) */}
              <g transform="translate(362, 155)">
                <rect
                  x="0"
                  y="0"
                  width="82"
                  height="34"
                  rx="6"
                  fill={visual.fontColor === "BLACK" ? "#F8FAFC" : "#0B0E17"}
                  fillOpacity="0.82"
                  stroke={resolvedFontColor}
                  strokeWidth="1.5"
                  strokeOpacity="0.7"
                />
                <text
                  x="41"
                  y="22"
                  textAnchor="middle"
                  fill={resolvedFontColor}
                  fontSize="13"
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  #{displayNum} {shortName}
                </text>
              </g>

              {/* Asa Dianteira Baixa Retangular Anos 80 */}
              <path
                d="M 58 192 L 138 192 L 138 203 L 58 203 Z"
                fill={resolvedWingColor}
              />
              <path
                d="M 62 178 L 116 178 L 122 204 L 62 204 Z"
                fill={secondaryColor}
              />
              <rect
                x="66"
                y="184"
                width="44"
                height="4"
                fill="#FFFFFF"
                opacity="0.75"
              />

              {/* Asa Traseira Alta Vertical Reta (Ícone dos Anos 80/90) */}
              <g>
                <rect
                  x="648"
                  y="66"
                  width="64"
                  height="118"
                  rx="3"
                  fill={resolvedWingColor}
                  stroke="#FFFFFF"
                  strokeWidth="1"
                  strokeOpacity="0.25"
                />
                {/* Aletas horizontais superiores */}
                <line
                  x1="654"
                  y1="78"
                  x2="706"
                  y2="78"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  opacity="0.85"
                />
                <line
                  x1="654"
                  y1="90"
                  x2="706"
                  y2="90"
                  stroke={secondaryColor}
                  strokeWidth="2.5"
                />
                <line
                  x1="654"
                  y1="102"
                  x2="706"
                  y2="102"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  opacity="0.6"
                />
                <text
                  x="680"
                  y="132"
                  textAnchor="middle"
                  fill={
                    visual.aeroAccent === "CARBON"
                      ? "#FFFFFF"
                      : resolvedFontColor
                  }
                  fontSize="12"
                  fontWeight="900"
                  fontFamily="sans-serif"
                >
                  {shortName}
                </text>
                <text
                  x="680"
                  y="168"
                  textAnchor="middle"
                  fill={secondaryColor}
                  fontSize="22"
                  fontWeight="900"
                  fontFamily="monospace"
                >
                  {displayNum}
                </text>
              </g>
            </g>
          )}

          {/* =========================================================
              2. ESTILO ANOS 2000 (ERA V10 / V8 AGRESSIVA - Ref Image 1)
             ========================================================= */}
          {visual.chassisStyle === "AGRESSIVE_2000S" && (
            <g>
              {/* Rodas Opostas */}
              <circle cx="598" cy="158" r="45" fill="#0B0D12" opacity="0.85" />
              <circle cx="220" cy="160" r="44" fill="#0B0D12" opacity="0.85" />

              {/* Assoalho Esculpido com Difusor Traseiro */}
              <path
                d="M 168 197 L 668 197 L 685 186 L 680 205 L 175 205 Z"
                fill={`url(#carbon-${uid})`}
              />

              {/* Corpo Principal Anos 2000: Bico Elevado Agressivo + Curva Fluida */}
              <path
                d="M 78 168
                   C 118 146, 178 132, 255 128
                   L 335 126
                   C 365 102, 412 98, 438 112
                   L 448 74
                   C 462 72, 486 78, 520 96
                   C 572 122, 618 134, 665 142
                   L 660 194
                   L 255 194
                   L 242 156
                   L 155 162
                   Z"
                fill={bodyFillUrl}
              />
              <path
                d="M 78 168
                   C 118 146, 178 132, 255 128
                   L 335 126
                   C 365 102, 412 98, 438 112
                   L 448 74
                   C 462 72, 486 78, 520 96
                   C 572 122, 618 134, 665 142
                   L 660 194
                   L 255 194
                   L 242 156
                   L 155 162
                   Z"
                fill={`url(#studio-gloss-${uid})`}
              />

              {/* Linhas de Fluxo Dinâmico Estilo Imagem 1 (Ondas Aerodinâmicas) */}
              <path
                d="M 315 168 C 385 142, 465 142, 575 182"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                opacity="0.7"
              />
              <path
                d="M 330 178 C 400 154, 475 154, 585 190"
                fill="none"
                stroke={secondaryColor}
                strokeWidth="2"
                opacity="0.85"
              />

              {/* Bargeboards Agressivos & Undercut em Carbono Escuro */}
              <path
                d="M 262 152
                   C 318 148, 365 168, 418 152
                   C 465 138, 528 152, 582 194
                   L 262 196 Z"
                fill={`url(#carbon-${uid})`}
                opacity="0.92"
              />
              {/* Aleta / Chaminé Agressiva Anos 2000 sobre o Sidepod */}
              <polygon
                points="465,126 486,105 504,107 488,132"
                fill={secondaryColor}
              />
              <polygon
                points="265,144 292,135 296,178 268,185"
                fill={resolvedWingColor}
                stroke={secondaryColor}
                strokeWidth="1"
              />

              {/* Arco de Proteção / Perfil Cockpit Anos 2000 + T-Cam */}
              <path
                d="M 332 126 C 358 96, 405 96, 442 114"
                fill="none"
                stroke={primaryColor}
                strokeWidth="8"
                strokeLinecap="round"
              />
              <rect
                x="442"
                y="64"
                width="16"
                height="7"
                rx="2"
                fill="#0F172A"
                stroke={secondaryColor}
                strokeWidth="1.2"
              />

              {/* Capacete do Piloto */}
              <circle cx="404" cy="116" r="13" fill={visual.helmetColor} />
              <path d="M 391 112 L 404 113 L 404 119 L 391 118 Z" fill="#090D16" />

              {/* Pilares Duplos do Bico Elevado + Asa Dianteira Agressiva */}
              <polygon points="118,162 132,160 126,192 112,192" fill="#0F172A" />
              <path
                d="M 74 188 L 164 182 L 168 202 L 72 202 Z"
                fill={primaryColor}
                stroke="#FFFFFF"
                strokeWidth="1"
                strokeOpacity="0.4"
              />
              <path
                d="M 88 172 L 154 168 L 160 198 L 84 198 Z"
                fill={resolvedWingColor}
              />

              {/* Texto / Marca no Chassi */}
              <text
                x="335"
                y="152"
                fill={resolvedFontColor}
                fontSize="12"
                fontWeight="800"
                fontFamily="sans-serif"
                letterSpacing="1.5"
              >
                {decalText}
              </text>

              {/* Asa Traseira Multi-Elemento Anos 2000 */}
              <g>
                <polygon
                  points="642,82 718,82 708,176 636,176"
                  fill={resolvedWingColor}
                  stroke={secondaryColor}
                  strokeWidth="1.5"
                />
                <polygon
                  points="646,98 714,98 710,132 642,132"
                  fill={secondaryColor}
                  opacity="0.85"
                />
                <text
                  x="678"
                  y="94"
                  textAnchor="middle"
                  fill={
                    visual.aeroAccent === "CARBON"
                      ? "#FFFFFF"
                      : resolvedFontColor
                  }
                  fontSize="11"
                  fontWeight="900"
                  fontFamily="sans-serif"
                >
                  {shortName}
                </text>
                <text
                  x="676"
                  y="122"
                  textAnchor="middle"
                  fill={resolvedFontColor}
                  fontSize="18"
                  fontWeight="900"
                  fontFamily="monospace"
                >
                  #{displayNum}
                </text>
                {/* Luz de Chuva FIA Traseira */}
                <rect
                  x="706"
                  y="165"
                  width="6"
                  height="14"
                  rx="2"
                  fill="#EF4444"
                />
              </g>
            </g>
          )}

          {/* =========================================================
              3. ESTILO MODERNO (F1 2026 - Ref Image 3)
             ========================================================= */}
          {visual.chassisStyle === "MODERN_2026" && (
            <g>
              {/* Rodas Opostas */}
              <circle cx="598" cy="156" r="47" fill="#0B0D12" opacity="0.85" />
              <circle cx="218" cy="158" r="46" fill="#0B0D12" opacity="0.85" />

              {/* Assoalho Venturi em Fibra de Carbono + Tirante Metálico */}
              <path
                d="M 150 198 L 665 198 L 682 184 L 675 206 L 158 206 Z"
                fill={`url(#carbon-${uid})`}
              />
              <line
                x1="312"
                y1="201"
                x2="578"
                y2="201"
                stroke="#64748B"
                strokeWidth="2"
              />

              {/* Chassi Principal F1 2026: Bico Inclinado + Airbox + Sharkfin + Downwash */}
              <path
                d="M 58 186
                   C 98 164, 155 138, 228 128
                   L 322 124
                   L 348 98
                   L 440 112
                   L 452 68
                   L 478 68
                   C 528 96, 588 112, 646 126
                   L 648 192
                   L 58 192 Z"
                fill={bodyFillUrl}
              />
              <path
                d="M 58 186
                   C 98 164, 155 138, 228 128
                   L 322 124
                   L 348 98
                   L 440 112
                   L 452 68
                   L 478 68
                   C 528 96, 588 112, 646 126
                   L 648 192
                   L 58 192 Z"
                fill={`url(#studio-gloss-${uid})`}
              />

              {/* Listras ou Cortes de Pintura Personalizados */}
              {visual.liveryPattern === "RACING_STRIPES" && (
                <g opacity="0.9">
                  <polygon
                    points="462,74 488,78 575,192 544,192"
                    fill={secondaryColor}
                  />
                  <polygon
                    points="498,82 514,86 600,192 584,192"
                    fill="#FFFFFF"
                  />
                </g>
              )}
              {visual.liveryPattern === "APEX_GEOMETRIC" && (
                <polygon
                  points="455,88 642,126 642,188 525,188"
                  fill={secondaryColor}
                  opacity="0.85"
                />
              )}

              {/* Defletor Lateral / Bargeboard Dianteiro em Carbono Texturizado */}
              <polygon
                points="232,134 316,134 324,194 232,194"
                fill={`url(#carbon-${uid})`}
                stroke="#334155"
                strokeWidth="1"
              />

              {/* Sidepod Downwash F1 2026 Esculpido */}
              <path
                d="M 314 130
                   C 365 126, 445 134, 582 158
                   L 588 188
                   L 324 188
                   C 314 166, 312 146, 314 130 Z"
                fill={primaryColor}
                stroke="#FFFFFF"
                strokeWidth="1"
                strokeOpacity="0.28"
              />
              {/* 3 Brânquias / Guelras Diagonais de Refrigeração (Idênticas à Imagem 3) */}
              <g stroke="#090C12" strokeWidth="3.5" strokeLinecap="round">
                <line x1="448" y1="146" x2="432" y2="178" />
                <line x1="472" y1="149" x2="456" y2="180" />
                <line x1="496" y1="152" x2="480" y2="182" />
              </g>

              {/* Recorte Inferior em Fibra de Carbono sob o Sidepod Traseiro */}
              <path
                d="M 465 188 L 598 164 L 605 196 L 325 196 Z"
                fill={`url(#carbon-${uid})`}
              />

              {/* HALO F1 2026 Integrado na Cor da Equipe */}
              <path
                d="M 326 122 C 352 94, 405 94, 438 114"
                fill="none"
                stroke={primaryColor}
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d="M 380 99 L 372 124"
                stroke={primaryColor}
                strokeWidth="5"
                strokeLinecap="round"
              />

              {/* Capacete do Piloto dentro do Halo + Retrovisor */}
              <circle cx="404" cy="114" r="13" fill={visual.helmetColor} />
              <path d="M 390 110 L 402 111 L 402 117 L 390 116 Z" fill="#0F172A" />
              <rect
                x="336"
                y="112"
                width="12"
                height="6"
                rx="2"
                fill={primaryColor}
                stroke="#08090E"
                strokeWidth="1"
              />

              {/* T-Cam Oficial no Topo da Airbox */}
              <path
                d="M 446 56 L 470 56 L 464 68 L 452 68 Z"
                fill="#0B0E17"
                stroke={secondaryColor}
                strokeWidth="1.2"
              />

              {/* Marca / Patrocinador no Sidepod e Tampa do Motor */}
              <text
                x="352"
                y="168"
                fill={resolvedFontColor}
                fontSize="15"
                fontWeight="900"
                fontFamily="sans-serif"
                letterSpacing="1.5"
              >
                {decalText}
              </text>
              <text
                x="485"
                y="108"
                fill={resolvedFontColor}
                fontSize="13"
                fontWeight="900"
                fontStyle="italic"
                fontFamily="sans-serif"
                transform="rotate(8, 485, 108)"
              >
                {shortName} RACING
              </text>

              {/* Asa Dianteira 2026 com Endplate Esculpido e Adesivo */}
              <g>
                <path
                  d="M 46 194 L 136 194 L 136 205 L 46 205 Z"
                  fill={`url(#carbon-${uid})`}
                />
                <path
                  d="M 54 170 L 128 170 L 124 196 L 50 196 Z"
                  fill={primaryColor}
                  stroke="#08090E"
                  strokeWidth="1.2"
                />
                <rect
                  x="62"
                  y="177"
                  width="54"
                  height="12"
                  rx="2"
                  fill={secondaryColor}
                />
                <text
                  x="89"
                  y="186"
                  textAnchor="middle"
                  fill={resolvedFontColor}
                  fontSize="8.5"
                  fontWeight="900"
                  fontFamily="sans-serif"
                >
                  {shortName}
                </text>
              </g>

              {/* Asa Traseira Curvada F1 2026 com Número Grande no Endplate */}
              <g>
                <path
                  d="M 642 82 L 672 82 L 664 166 L 638 166 Z"
                  fill={`url(#carbon-${uid})`}
                />
                <path
                  d="M 664 78
                     L 732 76
                     C 742 88, 738 118, 722 138
                     L 696 142
                     L 684 168
                     L 654 168 Z"
                  fill={
                    visual.aeroAccent === "CARBON"
                      ? primaryColor
                      : resolvedWingColor
                  }
                  stroke="#0B0E17"
                  strokeWidth="1.2"
                />
                <text
                  x="698"
                  y="116"
                  textAnchor="middle"
                  fill={resolvedFontColor}
                  fontSize="30"
                  fontWeight="900"
                  fontFamily="sans-serif"
                >
                  {displayNum}
                </text>
              </g>
            </g>
          )}

          {/* =========================================================
              4. ESTILO CONCEITO (PROTÓTIPO FUTURISTA X - Ref Image 4)
             ========================================================= */}
          {visual.chassisStyle === "CONCEPT_FUTURE" && (
            <g>
              {/* Rodas Opostas */}
              <circle cx="596" cy="156" r="47" fill="#0B0D12" opacity="0.88" />
              <circle cx="222" cy="158" r="46" fill="#0B0D12" opacity="0.88" />

              {/* Assoalho Efeito Solo com Linha Luminosa Futurista */}
              <path
                d="M 48 198 L 692 198 L 705 206 L 56 206 Z"
                fill="#07090E"
              />
              <line
                x1="56"
                y1="201"
                x2="655"
                y2="201"
                stroke={secondaryColor}
                strokeWidth="3"
              />

              {/* Corpo Furtivo Ultra-Baixo com Canopy Fechado Integrado */}
              <path
                d="M 52 192
                   C 78 158, 132 136, 215 128
                   L 335 120
                   C 375 104, 412 94, 445 92
                   C 512 96, 582 112, 658 124
                   L 668 194
                   L 52 194 Z"
                fill={bodyFillUrl}
              />
              <path
                d="M 52 192
                   C 78 158, 132 136, 215 128
                   L 335 120
                   C 375 104, 412 94, 445 92
                   C 512 96, 582 112, 658 124
                   L 668 194
                   L 52 194 Z"
                fill={`url(#studio-gloss-${uid})`}
              />

              {/* Canopy Furtivo Escurecido + Visor Futurista */}
              <path
                d="M 335 120
                   C 372 104, 410 95, 446 93
                   L 485 112
                   L 345 124 Z"
                fill="#0F172A"
                stroke={secondaryColor}
                strokeWidth="1.2"
                strokeOpacity="0.7"
              />
              {/* Retrovisor / Aleta Dianteira Furtiva */}
              <polygon
                points="324,124 342,106 352,106 338,124"
                fill="#1E293B"
                stroke={secondaryColor}
                strokeWidth="1"
              />

              {/* Túnel Venturi Lateral Profundo com Lâminas Internas Neon/Secundária */}
              <path
                d="M 255 138
                   L 382 132
                   L 322 192
                   L 248 192 Z"
                fill="#07090E"
              />
              <path
                d="M 262 168 L 368 140 L 352 152 L 265 176 Z"
                fill={secondaryColor}
              />
              <path
                d="M 278 184 L 348 162 L 336 172 L 280 190 Z"
                fill={secondaryColor}
                opacity="0.75"
              />

              {/* Carenagem Lateral Esculpida + Barbatana Defletora Traseira (Idêntica à Imagem 4) */}
              <path
                d="M 322 192
                   L 385 128
                   L 595 134
                   L 612 192 Z"
                fill={`url(#carbon-${uid})`}
                stroke="#334155"
                strokeWidth="1"
              />
              {/* Aleta Traseira Diagonal (Shark Wake Fin) */}
              <path
                d="M 505 192 L 592 146 L 580 192 Z"
                fill="#1E293B"
                stroke={secondaryColor}
                strokeWidth="1.2"
              />

              {/* Identificação Futurista no Capô Superior e no Flanco */}
              <text
                x="530"
                y="120"
                fill={resolvedFontColor}
                fontSize="12"
                fontWeight="900"
                fontStyle="italic"
                fontFamily="sans-serif"
                letterSpacing="1.5"
              >
                {shortName} #{displayNum}
              </text>
              <text
                x="442"
                y="164"
                fill="#FFFFFF"
                fontSize="14"
                fontWeight="900"
                fontFamily="monospace"
                letterSpacing="2"
                opacity="0.9"
              >
                {decalText} // {displayNum}
              </text>

              {/* Splitter Dianteiro & Canards Duplos Futuristas */}
              <polygon
                points="46,196 138,196 132,205 42,205"
                fill="#090D16"
                stroke={secondaryColor}
                strokeWidth="1.2"
              />
              <polygon
                points="82,162 104,160 98,198 76,198"
                fill="#0F172A"
                stroke={secondaryColor}
                strokeWidth="1.2"
              />

              {/* Asa Traseira Delta Suspensa (Cantilever Concept Wing) */}
              <g>
                <polygon
                  points="635,124 692,98 708,98 665,132"
                  fill="#1E293B"
                />
                <polygon
                  points="652,98 746,84 736,102 658,112"
                  fill={resolvedWingColor}
                  stroke={secondaryColor}
                  strokeWidth="1.5"
                />
                <polygon
                  points="712,92 746,84 726,126 698,124"
                  fill={secondaryColor}
                />
              </g>
            </g>
          )}

          {/* =========================================================
              RODAS E PNEUS EM PRIMEIRO PLANO (CUSTOMIZÁVEIS POR ESTILO)
             ========================================================= */}
          {[
            { cx: 192, cy: 164, isRear: false },
            { cx: 616, cy: 164, isRear: true },
          ].map((wheel, idx) => {
            const tireRadius =
              visual.chassisStyle === "CONCEPT_FUTURE" ? 52 : 50;
            const rimRadius =
              visual.chassisStyle === "CLASSIC_80S"
                ? 24
                : visual.chassisStyle === "AGRESSIVE_2000S"
                ? 27
                : 33;

            return (
              <g key={idx} transform={`translate(${wheel.cx}, ${wheel.cy})`}>
                {/* Pneu Externo */}
                <circle
                  cx="0"
                  cy="0"
                  r={tireRadius}
                  fill={`url(#tire-rubber-${uid})`}
                  stroke="#05070B"
                  strokeWidth="2"
                />

                {/* Faixa Colorida de Composto / Anel Pirelli / Eagle */}
                {visual.chassisStyle === "CLASSIC_80S" ? (
                  <>
                    {/* Anel Dourado/Colorido Interno Clássico + Marcações Eagle */}
                    <circle
                      cx="0"
                      cy="0"
                      r={rimRadius + 3}
                      fill="none"
                      stroke={
                        visual.wheelColor === "GOLD"
                          ? "#FACC15"
                          : visual.tireStripeColor
                      }
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r={tireRadius - 11}
                      fill="none"
                      stroke={visual.tireStripeColor}
                      strokeWidth="2.5"
                      strokeDasharray="28 38"
                      opacity="0.85"
                    />
                  </>
                ) : (
                  <>
                    {/* Faixa Pirelli P-Zero Moderna / Conceito */}
                    <circle
                      cx="0"
                      cy="0"
                      r={tireRadius - 9}
                      fill="none"
                      stroke={visual.tireStripeColor}
                      strokeWidth={
                        visual.chassisStyle === "CONCEPT_FUTURE" ? "5" : "3.8"
                      }
                      strokeDasharray="68 26"
                    />
                  </>
                )}

                {/* Aro Interno da Roda */}
                <circle
                  cx="0"
                  cy="0"
                  r={rimRadius}
                  fill="#090C12"
                  stroke={resolvedWheelColor}
                  strokeWidth="3"
                />

                {/* Raios da Roda conforme a Era */}
                {visual.chassisStyle === "CLASSIC_80S" && (
                  <g stroke={resolvedWheelColor} strokeWidth="4.5">
                    <line x1="-18" y1="0" x2="18" y2="0" />
                    <line x1="0" y1="-18" x2="0" y2="18" />
                    <line x1="-13" y1="-13" x2="13" y2="13" />
                    <line x1="-13" y1="13" x2="13" y2="-13" />
                  </g>
                )}

                {visual.chassisStyle === "AGRESSIVE_2000S" && (
                  <g stroke={resolvedWheelColor} strokeWidth="3.2">
                    {[0, 60, 120, 180, 240, 300].map((deg) => (
                      <line
                        key={deg}
                        x1="0"
                        y1="0"
                        x2={Math.cos((deg * Math.PI) / 180) * (rimRadius - 2)}
                        y2={Math.sin((deg * Math.PI) / 180) * (rimRadius - 2)}
                      />
                    ))}
                  </g>
                )}

                {visual.chassisStyle === "MODERN_2026" && (
                  <g stroke={resolvedWheelColor} strokeWidth="2.2">
                    {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map(
                      (deg) => (
                        <line
                          key={deg}
                          x1="0"
                          y1="0"
                          x2={
                            Math.cos((deg * Math.PI) / 180) * (rimRadius - 2)
                          }
                          y2={
                            Math.sin((deg * Math.PI) / 180) * (rimRadius - 2)
                          }
                        />
                      )
                    )}
                  </g>
                )}

                {visual.chassisStyle === "CONCEPT_FUTURE" && (
                  <g stroke={resolvedWheelColor} strokeWidth="4">
                    {[18, 90, 162, 234, 306].map((deg) => (
                      <line
                        key={deg}
                        x1="0"
                        y1="0"
                        x2={Math.cos((deg * Math.PI) / 180) * (rimRadius - 2)}
                        y2={Math.sin((deg * Math.PI) / 180) * (rimRadius - 2)}
                      />
                    ))}
                  </g>
                )}

                {/* Porca Central Rápida (Center Lock Nut) */}
                <circle cx="0" cy="0" r="8" fill="#111827" />
                <circle cx="0" cy="0" r="4.5" fill={primaryColor} />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

