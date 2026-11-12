import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getActiveUser } from "@/lib/session";
import { GarageClient } from "@/components/GarageClient";
import { DynamicSection } from "@/components/DynamicSection";
import { Shield, Clock, Lock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function GaragePage() {
  const activeUser = await getActiveUser();
  const activeSeason = await prisma.season.findFirst({
    where: { status: "ACTIVE" },
  });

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

  // 2. Exigir que o jogador logado seja proprietário de uma escuderia
  if (!activeUser.ownedTeam) {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
        <Shield className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          Você Ainda Não Possui uma Escuderia
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs text-slate-400">
          Olá, <strong className="text-white">{activeUser.name}</strong>! Apenas
          o proprietário de uma escuderia homologada pode acessar o painel da
          Garagem para contratar pilotos e desenvolver o carro.
        </p>
        <Link
          href="/teams"
          className="mt-5 inline-block rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase text-white hover:bg-red-700"
        >
          Solicitar Criação de Escuderia
        </Link>
      </div>
    );
  }

  // 3. Se o jogador tem uma solicitação de escuderia que ainda não foi aprovada
  if (activeUser.ownedTeam.status !== "APPROVED") {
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

  const targetTeamId = activeUser.ownedTeam.id;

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
