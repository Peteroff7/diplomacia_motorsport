import React from "react";
import { SeasonRouteLoading } from "@/components/SeasonRouteLoading";

export default function RacesLoading() {
  return (
    <SeasonRouteLoading
      title="Calendário Oficial & Central de Etapas"
      subtitle="Sincronizando status das provas, grids de largada e pódios da temporada."
      contextualMessage="Atualizando calendário..."
      cardsCount={4}
    />
  );
}

