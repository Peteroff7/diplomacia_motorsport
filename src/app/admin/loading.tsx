import React from "react";
import { SeasonRouteLoading } from "@/components/SeasonRouteLoading";

export default function AdminLoading() {
  return (
    <SeasonRouteLoading
      title="Painel Administrativo FIA Diplomacia"
      subtitle="Carregando solicitações de escuderias, etapas da temporada e log de auditoria."
      contextualMessage="Conectando ao servidor..."
      cardsCount={3}
    />
  );
}

