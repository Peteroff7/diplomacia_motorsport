"use client";

import React, { useState } from "react";

interface DriverRadarProps {
  speed: number;
  control: number;
  consistency: number;
  overtaking: number;
  defense: number;
  tireManagement: number;
  color?: string;
  size?: number;
}

/**
 * Gráfico Poligonal de Atributos do Piloto (Escala 0 a 100 - Seção 4.1)
 * Suporta visualização em Pentágono (5 pontas com Ritmo/Ataque agrupados ou 5 eixos principais)
 * e Hexágono Completo (6 atributos individuais da tabela 4.1).
 */
export function DriverRadarChart({
  speed,
  control,
  consistency,
  overtaking,
  defense,
  tireManagement,
  color = "#E10600",
  size = 270,
}: DriverRadarProps) {
  const [mode, setMode] = useState<"PENTAGON" | "HEXAGON">("PENTAGON");

  const axes =
    mode === "PENTAGON"
      ? [
          { label: "Velocidade", value: speed },
          { label: "Controle", value: control },
          { label: "Consistência", value: consistency },
          {
            label: "Combate (Ult/Def)",
            value: Math.round((overtaking + defense) / 2),
          },
          { label: "Pneus", value: tireManagement },
        ]
      : [
          { label: "Velocidade", value: speed },
          { label: "Controle", value: control },
          { label: "Consistência", value: consistency },
          { label: "Ultrapassagem", value: overtaking },
          { label: "Defesa", value: defense },
          { label: "Gestão Pneus", value: tireManagement },
        ];

  const center = size / 2;
  const radius = size * 0.34;
  const levels = [20, 40, 60, 80, 100];

  function polarToCartesian(angleIdx: number, total: number, val: number) {
    const angle = (Math.PI * 2 * angleIdx) / total - Math.PI / 2;
    const r = (val / 100) * radius;
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    };
  }

  const polygonPoints = axes
    .map((ax, i) => {
      const pt = polarToCartesian(i, axes.length, ax.value);
      return `${pt.x},${pt.y}`;
    })
    .join(" ");

  return (
    <div className="flex flex-col items-center">
      <div className="mb-2 flex items-center gap-1 rounded-lg border border-motorsport-border bg-[#08090E] p-1 text-[10px]">
        <button
          type="button"
          onClick={() => setMode("PENTAGON")}
          className={`rounded px-2 py-0.5 font-semibold uppercase transition ${
            mode === "PENTAGON"
              ? "bg-motorsport-red text-white"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Pentágono (5 Eixos)
        </button>
        <button
          type="button"
          onClick={() => setMode("HEXAGON")}
          className={`rounded px-2 py-0.5 font-semibold uppercase transition ${
            mode === "HEXAGON"
              ? "bg-motorsport-red text-white"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Detalhado (6 Atributos)
        </button>
      </div>

      <svg width={size} height={size} className="overflow-visible">
        {/* Grades concêntricas de 20 a 100 */}
        {levels.map((lvl) => {
          const pts = axes
            .map((_, i) => {
              const p = polarToCartesian(i, axes.length, lvl);
              return `${p.x},${p.y}`;
            })
            .join(" ");
          return (
            <polygon
              key={lvl}
              points={pts}
              fill="none"
              stroke={lvl === 60 ? "#334155" : "#1E293B"}
              strokeWidth={lvl === 60 ? 1.5 : 1}
              strokeDasharray={lvl === 60 ? "3 2" : undefined}
            />
          );
        })}

        {/* Eixos radiais */}
        {axes.map((_, i) => {
          const end = polarToCartesian(i, axes.length, 100);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={end.x}
              y2={end.y}
              stroke="#1E293B"
              strokeWidth={1}
            />
          );
        })}

        {/* Polígono preenchido do piloto */}
        <polygon
          points={polygonPoints}
          fill={color}
          fillOpacity={0.28}
          stroke={color}
          strokeWidth={2.5}
        />

        {/* Vértices e rótulos */}
        {axes.map((ax, i) => {
          const pt = polarToCartesian(i, axes.length, ax.value);
          const labelPt = polarToCartesian(i, axes.length, 124);
          return (
            <g key={ax.label}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={4}
                fill={color}
                stroke="#08090E"
                strokeWidth={1.5}
              />
              <text
                x={labelPt.x}
                y={labelPt.y - 5}
                textAnchor="middle"
                className="fill-slate-300 text-[10px] font-semibold uppercase"
              >
                {ax.label}
              </text>
              <text
                x={labelPt.x}
                y={labelPt.y + 8}
                textAnchor="middle"
                className="fill-white font-mono text-[11px] font-bold"
              >
                {ax.value}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

