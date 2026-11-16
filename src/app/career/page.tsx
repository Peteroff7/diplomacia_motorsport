import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getNavbarUser } from "@/lib/session";
import { getCachedActiveSeason } from "@/lib/server-cache";
import { CareerClient } from "@/components/CareerClient";
import { DynamicSection } from "@/components/DynamicSection";
import { Users, Lock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function CareerPage() {
  const [activeUser, activeSeason] = await Promise.all([
    getNavbarUser(),
    getCachedActiveSeason(),
  ]);

  if (!activeUser) {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
        <Lock className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          Acesso Restrito — Faça Login para Acessar sua Carreira
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs text-slate-400">
          O painel de evolução e distribuição de atributos da Carreira é
          exclusivo para pilotos autenticados. Clique em{" "}
          <strong className="text-white">&ldquo;Entrar / Cadastrar&rdquo;</strong>{" "}
          no topo da página para entrar na sua conta.
        </p>
        <Link
          href="/drivers"
          className="mt-5 inline-block rounded-xl border border-motorsport-border bg-[#08090E] px-5 py-2.5 text-xs font-bold uppercase text-slate-200 hover:border-slate-500"
        >
          Ver Grid Público de Pilotos
        </Link>
      </div>
    );
  }

  const targetDriverId = activeUser.driver?.id || null;

  if (!targetDriverId) {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
        <Users className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          Você Ainda Não Possui um Perfil de Piloto
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs text-slate-400">
          Olá, <strong className="text-white">{activeUser.name}</strong>! Emita
          sua Superlicença na aba Pilotos para iniciar sua carreira no grid.
        </p>
        <Link
          href="/drivers"
          className="mt-4 inline-block rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase text-white hover:bg-red-700"
        >
          Inscrever-se como Piloto
        </Link>
      </div>
    );
  }

  const driver = await prisma.driver.findUnique({
    where: { id: targetDriverId },
    include: {
      team: { select: TEAM_PUBLIC_SELECT },
      attributes: true,
      experienceHistory: {
        orderBy: { createdAt: "desc" },
        take: 30,
      },
    },
  });

  if (!driver || !driver.attributes) {
    return null;
  }

  return (
    <DynamicSection
      section="career"
      loadingMessage="Carregando dados..."
      queryParams={{ driverId: driver.id }}
      skeletonRows={3}
    >
      <CareerClient
        driver={{
          id: driver.id,
          name: driver.name,
          code: driver.code,
          number: driver.number,
          nationality: driver.nationality,
          level: driver.level,
          xp: driver.xp,
          availablePoints: driver.availablePoints,
          seasonPointsSpent: driver.seasonPointsSpent,
          teamId: driver.teamId,
          teamName: driver.team?.name || "Agente Livre",
          teamColor: driver.team?.primaryColor || "#E10600",
          isOwnerOfTeam: Boolean(
            driver.team && driver.team.ownerId === activeUser.id
          ),
          careerWins: driver.careerWins,
          careerPodiums: driver.careerPodiums,
          careerPoles: driver.careerPoles,
          careerFastestLaps: driver.careerFastestLaps,
          careerPoints: driver.careerPoints,
          careerRaces: driver.careerRaces,
          attributes: {
            speed: driver.attributes.speed,
            control: driver.attributes.control,
            consistency: driver.attributes.consistency,
            overtaking: driver.attributes.overtaking,
            defense: driver.attributes.defense,
            tireManagement: driver.attributes.tireManagement,
            overall: driver.attributes.overall,
          },
        }}
        maxAttrPointsPerDriver={activeSeason?.maxAttrPointsPerDriver ?? 15}
        experienceLogs={driver.experienceHistory.map((log) => ({
          id: log.id,
          xpGained: log.xpGained,
          reasonSummary: log.reasonSummary,
          levelBefore: log.levelBefore,
          levelAfter: log.levelAfter,
          pointsAwarded: log.pointsAwarded,
          createdAt: log.createdAt.toISOString(),
        }))}
      />
    </DynamicSection>
  );
}

