import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getActiveUser } from "@/lib/session";
import { GarageClient } from "@/components/GarageClient";
import { DynamicSection } from "@/components/DynamicSection";
import { Shield, Clock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function GaragePage() {
  const activeUser = await getActiveUser();
  const activeSeason = await prisma.season.findFirst({
    where: { status: "ACTIVE" },
  });

  // Se o jogador tem uma solicitação de escuderia que ainda não foi aprovada
  if (activeUser?.ownedTeam && activeUser.ownedTeam.status !== "APPROVED") {
    const st = activeUser.ownedTeam.status;
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
        <Clock className="mx-auto mb-3 h-10 w-10 text-amber-400" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          Garagem Bloqueada — Escuderia {activeUser.ownedTeam.name} ({st})
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs text-slate-300">
          {st === "PENDING"
            ? "Sua solicitação de criação de escuderia está em análise pela administração."
            : st === "AWAITING_PAYMENT"
            ? `Sua solicitação foi autorizada! Realize o pagamento manual de $ ${(
                activeSeason?.teamCreationCost ?? 500000
              ).toLocaleString(
                "pt-BR"
              )} no Diplomacia e aguarde a confirmação administrativa para liberar a Garagem.`
            : `Sua solicitação foi rejeitada (${
                activeUser.ownedTeam.rejectionReason || "sem motivo informado"
              }). Acesse a aba Escuderias para reenviar.`}
        </p>
        <Link
          href="/teams"
          className="mt-5 inline-block rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase text-white"
        >
          Acompanhar Solicitação em Escuderias
        </Link>
      </div>
    );
  }

  let targetTeamId =
    activeUser?.ownedTeam?.id || activeUser?.driver?.teamId || null;

  if (!targetTeamId) {
    const firstTeam = await prisma.team.findFirst({
      where: { status: "APPROVED" },
    });
    targetTeamId = firstTeam?.id || null;
  }

  if (!targetTeamId) {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
        <Shield className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          Nenhuma Escuderia Aprovada no Momento
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Solicite a criação da sua escuderia na aba Escuderias e aguarde a
          aprovação e confirmação do pagamento pela administração.
        </p>
        <Link
          href="/teams"
          className="mt-4 inline-block rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase text-white"
        >
          Ir para Escuderias
        </Link>
      </div>
    );
  }

  const team = await prisma.team.findUnique({
    where: { id: targetTeamId },
    include: {
      drivers: {
        include: { attributes: true },
        orderBy: { number: "asc" },
      },
      cars: {
        where: activeSeason ? { seasonId: activeSeason.id } : undefined,
      },
      developments: {
        orderBy: { createdAt: "desc" },
        take: 15,
      },
    },
  });

  // Filtra pilotos livres que pertencem a outros jogadores caso o proprietário já ocupe uma vaga
  const freeDrivers = await prisma.driver.findMany({
    where: { teamId: null },
    include: { attributes: true },
  });

  if (!team || !team.cars[0]) {
    return null;
  }

  const car = team.cars[0];

  return (
    <DynamicSection
      section="garage"
      loadingMessage="Conectando ao servidor..."
      queryParams={{ teamId: team.id }}
      skeletonRows={3}
    >
      <GarageClient
        team={{
          id: team.id,
          name: team.name,
          shortName: team.shortName,
          primaryColor: team.primaryColor,
          secondaryColor: team.secondaryColor,
          budget: team.budget,
        }}
        car={{
          id: car.id,
          modelName: car.modelName,
          aerodynamics: car.aerodynamics,
          engine: car.engine,
          tires: car.tires,
          chassis: car.chassis,
          overall: car.overall,
          seasonDevPoints: car.seasonDevPoints,
        }}
        maxDevPointsPerTeam={activeSeason?.maxDevPointsPerTeam ?? 24}
        teamDrivers={team.drivers.map((d) => ({
          id: d.id,
          name: d.name,
          code: d.code,
          number: d.number,
          level: d.level,
          overall: d.attributes?.overall ?? 60,
        }))}
        freeDrivers={freeDrivers.map((d) => ({
          id: d.id,
          name: d.name,
          code: d.code,
          number: d.number,
          level: d.level,
          overall: d.attributes?.overall ?? 60,
        }))}
        developments={team.developments.map((dev) => ({
          id: dev.id,
          attribute: dev.attribute,
          previousValue: dev.previousValue,
          newValue: dev.newValue,
          cost: dev.cost,
          notes: dev.notes,
          createdAt: dev.createdAt.toISOString(),
        }))}
      />
    </DynamicSection>
  );
}
