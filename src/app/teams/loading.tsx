import React from "react";
import { SeasonRouteLoading } from "@/components/SeasonRouteLoading";

export default function TeamsLoading() {
  return (
    <SeasonRouteLoading
      title="Grid Oficial de Construtores"
      subtitle="Verificando vagas disponíveis, solicitações e desempenho técnico das escuderias."
      contextualMessage="Carregando classificação..."
      cardsCount={4}
    />
  );
}

