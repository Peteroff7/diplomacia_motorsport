import React from "react";
import { SeasonRouteLoading } from "@/components/SeasonRouteLoading";

export default function ChampionshipLoading() {
  return (
    <SeasonRouteLoading
      title="Tabelas Oficiais do Campeonato"
      subtitle="Consultando pontuação de pilotos, construtores e histórico da temporada."
      contextualMessage="Carregando classificação..."
      cardsCount={2}
    />
  );
}

