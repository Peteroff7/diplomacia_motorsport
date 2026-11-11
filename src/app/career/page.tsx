import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getActiveUser } from "@/lib/session";
import { CareerClient } from "@/components/CareerClient";
import { DynamicSection } from "@/components/DynamicSection";
import { Users } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function CareerPage() {
  const activeUser = await getActiveUser();
  const activeSeason = await prisma.season.findFirst({
    where: { status: "ACTIVE" },
  });

  let targetDriverId = activeUser?.driver?.id || null;
  if (!targetDriverId) {
    const firstDriver = await prisma.driver.findFirst({
      orderBy: { careerPoints: "desc" },
    });
    targetDriverId = firstDriver?.id || null;
  }

  if (!targetDriverId) {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
        <Users className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          Nenhum Perfil de Piloto Encontrado
        </h2>
        <Link
          href="/drivers"
          className="mt-4 inline-block rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase text-white"
        >
          Inscrever-se como Piloto
        </Link>
      </div>
    );
  }

  const driver = await prisma.driver.findUnique({
    where: { id: targetDriverId },
    include: {
      team: true,
      attributes: true,
      experienceHistory: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!driver || !driver.attributes) {
    return null;
  }

  return (
    <DynamicSection
      section="career"
      loadingMessage="Conectando ao servidor..."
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
          teamName: driver.team?.name || "Agente Livre",
          teamColor: driver.team?.primaryColor || "#E10600",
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

