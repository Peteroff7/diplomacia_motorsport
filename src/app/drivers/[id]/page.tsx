import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getNavbarUser } from "@/lib/session";
import { calculateDriverAchievements } from "@/lib/achievements";
import { DriverCard } from "@/components/DriverCard";
import { DriverBadges } from "@/components/DriverBadges";
import { formatTotalRaceTime } from "@/engine/simulator";
import { ArrowLeft, Flag, History } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DriverDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const [activeUser, driver] = await Promise.all([
    getNavbarUser(),
    prisma.driver.findUnique({
      where: { id: params.id },
      include: {
        user: { select: { id: true, avatarUrl: true } },
        team: { select: TEAM_PUBLIC_SELECT },
        attributes: true,
        raceResults: {
          include: {
            race: {
              select: {
                id: true,
                roundNumber: true,
                name: true,
                weather: true,
                scheduledAt: true,
                circuit: {
                  select: { name: true, city: true, country: true },
                },
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
      },
    }),
  ]);

  if (!driver || !driver.attributes) {
    notFound();
  }

  const completedPracticeCount = await prisma.driverPracticeSession.count({
    where: { driverId: driver.id, status: "COMPLETED" },
  });

  const achievements = calculateDriverAchievements({
    driver: {
      id: driver.id,
      level: driver.level,
      careerWins: driver.careerWins,
      careerPodiums: driver.careerPodiums,
      careerPoles: driver.careerPoles,
      careerFastestLaps: driver.careerFastestLaps,
      careerPoints: driver.careerPoints,
      careerRaces: driver.careerRaces,
    },
    raceResults: driver.raceResults,
    completedPracticeCount,
  });

  const isOwner = Boolean(
    activeUser &&
      (activeUser.id === driver.userId || activeUser.driver?.id === driver.id)
  );

  return (
    <div className="space-y-8">
      {/* Navegação de Retorno */}
      <div className="flex items-center justify-between">
        <Link
          href="/drivers"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar ao Grid de Pilotos</span>
        </Link>

        {isOwner && (
          <Link
            href="/career"
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs font-bold text-emerald-400 hover:bg-emerald-500/20 transition"
          >
            Acessar Minha Central de Carreira →
          </Link>
        )}
      </div>

      {/* Card Oficial do Piloto */}
      <DriverCard
        driver={{
          id: driver.id,
          name: driver.name,
          code: driver.code,
          number: driver.number,
          nationality: driver.nationality,
          avatarUrl: driver.avatarUrl || driver.user?.avatarUrl || null,
          level: driver.level,
          xp: driver.xp,
          teamName: driver.team?.name || "Agente Livre",
          teamColor: driver.team?.primaryColor || "#64748B",
          teamShortName: driver.team?.shortName,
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
        isOwner={isOwner}
        showShareButton={true}
      />

      {/* Emblemas e Conquistas de Carreira */}
      <DriverBadges achievements={achievements} driverName={driver.name} />

      {/* Histórico Oficial de Corridas do Piloto */}
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-5 w-5 text-motorsport-red" />
          <h2 className="font-display text-base font-bold uppercase text-white">
            Resultados Oficiais de {driver.name} em Grandes Prêmios
          </h2>
        </div>

        {driver.raceResults.length === 0 ? (
          <p className="text-xs text-slate-400">
            Este piloto ainda não participou de etapas homologadas nesta temporada.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-motorsport-border text-[11px] uppercase text-slate-400">
                  <th className="py-2.5">Etapa</th>
                  <th className="py-2.5 text-center">Grid</th>
                  <th className="py-2.5 text-center">Chegada</th>
                  <th className="py-2.5">Estratégia</th>
                  <th className="py-2.5 text-right">Tempo / Status</th>
                  <th className="py-2.5 text-right">Pontos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-motorsport-border/60">
                {driver.raceResults.map((res) => (
                  <tr key={res.id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 font-semibold text-white">
                      <Link
                        href={`/races/${res.raceId}`}
                        className="hover:text-red-400"
                      >
                        R#{res.race.roundNumber} — {res.race.circuit.city}
                      </Link>
                    </td>
                    <td className="py-2.5 text-center font-mono text-slate-400">
                      P{res.gridPosition}
                    </td>
                    <td className="py-2.5 text-center font-display font-bold text-white">
                      {res.status === "FINISHED"
                        ? `${res.finishPosition}º`
                        : "DNF"}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-400">
                      {res.tireStrategy}
                    </td>
                    <td className="py-2.5 text-right font-mono text-slate-300">
                      {res.status === "FINISHED"
                        ? formatTotalRaceTime(res.totalTimeMs)
                        : res.dnfReason || res.status}
                    </td>
                    <td className="py-2.5 text-right font-display font-bold text-amber-400">
                      +{res.pointsEarned}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
