import React from "react";
import { SeasonRouteLoading } from "@/components/SeasonRouteLoading";

export default function GarageLoading() {
  return (
    <SeasonRouteLoading
      title="Garagem Oficial & Engenharia P&D"
      subtitle="Consultando orçamento da escuderia, evolução do monoposto e vagas de pilotos."
      contextualMessage="Conectando ao servidor..."
      cardsCount={2}
    />
  );
}

