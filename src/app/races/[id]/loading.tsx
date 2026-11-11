import React from "react";
import { SeasonRouteLoading } from "@/components/SeasonRouteLoading";

export default function RaceDetailLoading() {
  return (
    <SeasonRouteLoading
      title="Central de Transmissão & Telemetria Oficial"
      subtitle="Carregando voltas, eventos de pista, pit stops e classificação final da etapa."
      contextualMessage="Buscando resultados..."
      cardsCount={2}
    />
  );
}

