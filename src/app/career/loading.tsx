import React from "react";
import { SeasonRouteLoading } from "@/components/SeasonRouteLoading";

export default function CareerLoading() {
  return (
    <SeasonRouteLoading
      title="Central de Carreira & Progressão de Piloto"
      subtitle="Sincronizando XP acumulado, nível de superlicença e atributos atualizados."
      contextualMessage="Conectando ao servidor..."
      cardsCount={2}
    />
  );
}

