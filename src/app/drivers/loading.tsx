import React from "react";
import { SeasonRouteLoading } from "@/components/SeasonRouteLoading";

export default function DriversLoading() {
  return (
    <SeasonRouteLoading
      title="Grid Oficial de Pilotos"
      subtitle="Consultando superlicenças ativas, estatísticas de carreira e overall atualizado."
      contextualMessage="Carregando classificação..."
      cardsCount={6}
    />
  );
}

