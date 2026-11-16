import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getActiveUser } from "@/lib/session";
import { getCachedActiveSeason } from "@/lib/server-cache";
import { GarageClient } from "@/components/GarageClient";
import { DynamicSection } from "@/components/DynamicSection";
import { Shield, Clock, Lock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function GaragePage() {
  const [activeUser, activeSeason] = await Promise.all([
    getActiveUser(),
    getCachedActiveSeason(),
  ]);

  // 1. Exigir login autenticado para acessar a Garagem
  if (!activeUser) {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
        <Lock className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          Acesso Restrito — Faça Login para Acessar sua Garagem
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs text-slate-400">
          A Garagem é exclusiva para proprietários de escuderias autenticados.
          Clique no botão{" "}
          <strong className="text-white">&ldquo;Entrar / Cadastrar&rdquo;</strong>{" "}
          no topo da página para entrar com seu login e senha.
        </p>
        <Link
          href="/teams"
          className="mt-5 inline-block rounded-xl border border-motorsport-border bg-[#08090E] px-5 py-2.5 text-xs font-bold uppercase text-slate-200 hover:border-slate-500"
        >
          Ver Diretório Público de Escuderias
        </Link>
      </div>
    );
  }

  // 2. Identificação de permissão e escuderia vinculada
  const isStaff = activeUser.role === "ADMIN";
  const isOwner =
    !!activeUser.ownedTeam && activeUser.ownedTeam.status === "APPROVED";
  const isTitularDriver =
    !!activeUser.driver?.team && activeUser.driver.team.status === "APPROVED";

  // Se o proprietário tem solicitação não aprovada
  if (activeUser.ownedTeam && activeUser.ownedTeam.status !== "APPROVED") {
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
              )} no Diplomacia (Enviar para a conta Diplomacia Motorsport) e aguarde a confirmação administrativa para liberar a Garagem.`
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

  // Se o usuário não é dono, nem piloto de equipe aprovada, nem admin
  if (!isOwner && !isTitularDriver && !isStaff) {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
        <Shield className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          Você Ainda Não Possui uma Escuderia
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs text-slate-400">
          Olá, <strong className="text-white">{activeUser.name}</strong>! O
          painel da Garagem e Boxes é reservado aos membros de escuderias
          homologadas. Solicite a criação da sua escuderia ou ingresse como
          piloto em uma equipe existente.
        </p>
        <Link
          href="/teams"
          className="mt-5 inline-block rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase text-white hover:bg-red-700"
        >
          Explorar Escuderias do Campeonato
        </Link>
      </div>
    );
  }

  let targetTeamId: string | null = null;
  let canInvest = false;

  if (isOwner && activeUser.ownedTeam) {
    targetTeamId = activeUser.ownedTeam.id;
    canInvest = true;
  } else if (isStaff) {
    targetTeamId =
      activeUser.ownedTeam?.id ||
      (
        await prisma.team.findFirst({
          where: { status: "APPROVED" },
          select: { id: true },
        })
      )?.id ||
      null;
    canInvest = true;
  } else if (isTitularDriver && activeUser.driver?.team) {
    targetTeamId = activeUser.driver.team.id;
    canInvest = false; // Pilotos titulares têm somente visualização
  }

  if (!targetTeamId) {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
        <p className="text-xs text-slate-400">
          Nenhuma escuderia homologada disponível no momento.
        </p>
      </div>
    );
  }

  const team = await prisma.team.findUnique({
    where: { id: targetTeamId },
    select: {
      ...TEAM_PUBLIC_SELECT,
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
      boxInvestments: {
        orderBy: { createdAt: "desc" },
        take: 25,
      },
    },
  });

  // Filtra pilotos livres que pertencem a outros jogadores caso o proprietário já ocupe uma vaga
  const [freeDrivers, practiceSessions] = await Promise.all([
    prisma.driver.findMany({
      where: { teamId: null },
      include: { attributes: true },
    }),
    prisma.driverPracticeSession.findMany({
      where: { teamId: targetTeamId },
      include: {
        driver: {
          select: { id: true, name: true, code: true, number: true },
        },
        race: {
          select: { id: true, name: true, roundNumber: true, status: true },
        },
      },
      orderBy: { requestedAt: "desc" },
      take: 10,
    }),
  ]);

  if (!team) {
    return null;
  }

  let car = team.cars[0];
  if (!car) {
    car = await prisma.car.create({
      data: {
        teamId: team.id,
        seasonId: activeSeason?.id ?? "season-1",
        modelName: team.requestedCarModel || "STD-26",
        aerodynamics: 60,
        engine: 60,
        tires: 60,
        chassis: 60,
        overall: 60,
      },
    });
  }

  return (
    <DynamicSection
      section="garage"
      loadingMessage="Carregando dados..."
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
          logoUrl: team.logoUrl,
          budget: team.budget,
        }}
        mechanicsLevel={team.mechanicsLevel ?? 1}
        teamLevel={team.teamLevel ?? 1}
        canInvest={canInvest}
        isDriver={!canInvest && isTitularDriver}
        boxInvestments={team.boxInvestments.map((inv) => ({
          id: inv.id,
          category: inv.category,
          previousLevel: inv.previousLevel,
          newLevel: inv.newLevel,
          cost: inv.cost,
          benefit: inv.benefit,
          notes: inv.notes,
          createdAt: inv.createdAt.toISOString(),
        }))}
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
        practiceSessions={practiceSessions.map((ps) => ({
          id: ps.id,
          sessionNumber: ps.sessionNumber,
          focusArea: ps.focusArea,
          status: ps.status,
          cost: ps.cost,
          bestLapTimeMs: ps.bestLapTimeMs,
          performanceRating: ps.performanceRating,
          xpEarned: ps.xpEarned,
          levelUpOccurred: ps.levelUpOccurred,
          levelAfter: ps.levelAfter,
          requestedAt: ps.requestedAt.toISOString(),
          driver: ps.driver,
          race: ps.race,
        }))}
      />
    </DynamicSection>
  );
}
