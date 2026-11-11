import React from "react";
import { SeasonRouteLoading } from "@/components/SeasonRouteLoading";

export default function RootLoading() {
  return (
    <SeasonRouteLoading
      title="Painel Principal • Diplomacia Motorsport"
      subtitle="Sincronizando classificação atualizada, calendário e última etapa homologada."
      contextualMessage="Carregando classificação..."
      cardsCount={4}
    />
  );
}

