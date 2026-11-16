import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getNavbarUser } from "@/lib/session";
import { DriverRadarChart } from "@/components/DriverRadarChart";
import { getXpForNextLevel } from "@/engine/progression";
import { formatTotalRaceTime } from "@/engine/simulator";
import { getTeamFontColorHex } from "@/lib/car-visuals";
import {
  ArrowLeft,
  Trophy,
  Zap,
  Award,
  TrendingUp,
  History,
} from "lucide-react";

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
        team: { select: TEAM_PUBLIC_SELECT },
        attributes: true,
        raceResults: {
          include: {
            race: {
              select: {
                id: true,
                roundNumber: true,
                name: true,
                circuit: {
                  select: { id: true, name: true, country: true, city: true },
                },
              },
            },
            team: { select: TEAM_PUBLIC_SELECT },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        },
        experienceHistory: {
          orderBy: { createdAt: "desc" },
          take: 30,
        },
      },
    }),
  ]);

  if (!driver) {
    notFound();
  }

  const attrs = driver.attributes ?? {
    speed: 60,
    control: 60,
    consistency: 60,
    overtaking: 60,
    defense: 60,
    tireManagement: 60,
    overall: 60,
  };

  const nextLevelXp = getXpForNextLevel(driver.level);
  const xpProgressPct = Math.min(
    100,
    Math.round((driver.xp / nextLevelXp) * 100)
  );
  const teamColor = driver.team?.primaryColor || "#E10600";

  return (
    <div className="space-y-8">
      <Link
        href="/drivers"
        className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Voltar para Grid de Pilotos</span>
      </Link>

      {/* Cabeçalho do Piloto */}
      <section className="relative overflow-hidden rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 sm:p-8">
        <div
          className="absolute inset-x-0 top-0 h-2"
          style={{ backgroundColor: teamColor }}
        />

        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="flex items-center gap-5">
            <div
              className="flex h-20 w-20 items-center justify-center rounded-2xl font-display text-3xl font-black shadow-xl"
              style={{
                backgroundColor: teamColor,
                color: getTeamFontColorHex(
                  driver.team?.logoUrl,
                  teamColor
                ),
              }}
            >
              #{driver.number}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-white">
                  {driver.code}
                </span>
                <span className="rounded bg-slate-800/80 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                  País: {driver.nationality}
                </span>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                  Nível {driver.level} ({driver.xp}/{nextLevelXp} XP)
                </span>
              </div>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-black uppercase text-white">
                {driver.name}
              </h1>
              <p className="text-xs text-slate-400">
                Escuderia Atual:{" "}
                {driver.team ? (
                  <Link
                    href={`/teams/${driver.team.id}`}
                    className="font-bold text-white hover:underline"
                  >
                    {driver.team.name}
                  </Link>
                ) : (
                  <span className="text-amber-300">
                    Agente Livre (Disponível para Contratação)
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Estatísticas Permanentes da Carreira */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 text-center">
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] p-3">
              <div className="text-[10px] uppercase text-slate-400">
                Overall
              </div>
              <div className="font-display text-xl font-black text-white">
                {attrs.overall}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] p-3">
              <div className="text-[10px] uppercase text-slate-400">
                Títulos
              </div>
              <div className="font-display text-xl font-black text-amber-400">
                {driver.careerChampionships}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] p-3">
              <div className="text-[10px] uppercase text-slate-400">
                Vitórias
              </div>
              <div className="font-display text-xl font-black text-amber-300">
                {driver.careerWins}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] p-3">
              <div className="text-[10px] uppercase text-slate-400">
                Pódios
              </div>
              <div className="font-display text-xl font-black text-white">
                {driver.careerPodiums}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] p-3">
              <div className="text-[10px] uppercase text-slate-400">Poles</div>
              <div className="font-display text-xl font-black text-blue-300">
                {driver.careerPoles}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] p-3">
              <div className="text-[10px] uppercase text-slate-400">Pontos</div>
              <div className="font-display text-xl font-black text-emerald-400">
                {driver.careerPoints}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Gráfico em Pentágono/Hexágono + Detalhamento dos 6 Atributos */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <h2 className="mb-3 font-display text-sm font-bold uppercase tracking-wider text-white">
            Gráfico de Atributos (Seção 4.1)
          </h2>
          <DriverRadarChart
            speed={attrs.speed}
            control={attrs.control}
            consistency={attrs.consistency}
            overtaking={attrs.overtaking}
            defense={attrs.defense}
            tireManagement={attrs.tireManagement}
            color={teamColor}
            size={280}
          />
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold uppercase text-white">
              Atributos Individuais Persistentes (0 a 100)
            </h2>
            {activeUser?.id === driver.userId && (
              <Link
                href="/career"
                className="inline-flex items-center gap-1 rounded-lg bg-motorsport-red/15 border border-motorsport-red/40 px-3 py-1 text-xs font-bold text-red-300 hover:bg-motorsport-red/25"
              >
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Distribuir Pontos ({driver.availablePoints} disp.)</span>
              </Link>
            )}
          </div>

          <div className="space-y-3.5">
            {[
              {
                name: "Velocidade",
                desc: "Ritmo puro e desempenho natural em classificação e corrida",
                val: attrs.speed,
              },
              {
                name: "Controle",
                desc: "Capacidade de evitar erros e pilotar sob chuva",
                val: attrs.control,
              },
              {
                name: "Consistência",
                desc: "Regularidade nos tempos de volta ao longo dos stints",
                val: attrs.consistency,
              },
              {
                name: "Ultrapassagem",
                desc: "Eficiência em ataques e disputas por posição",
                val: attrs.overtaking,
              },
              {
                name: "Defesa",
                desc: "Capacidade de fechar portas e proteger posições",
                val: attrs.defense,
              },
              {
                name: "Gestão de Pneus",
                desc: "Eficiência na conservação dos compostos Macio/Médio/Duro",
                val: attrs.tireManagement,
              },
            ].map((item) => (
              <div key={item.name}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-white">{item.name}</span>
                    <span className="ml-2 text-[11px] text-slate-400">
                      — {item.desc}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-white">
                    {item.val}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#08090E]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${item.val}%`,
                      backgroundColor: teamColor,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Barra de Experiência e Nível */}
          <div className="mt-6 rounded-xl border border-motorsport-border bg-[#08090E] p-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold uppercase text-slate-300">
                Progresso para o Nível {driver.level + 1}
              </span>
              <span className="font-mono text-emerald-400">
                {driver.xp} / {nextLevelXp} XP ({xpProgressPct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-emerald-500"
                style={{ width: `${xpProgressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Histórico de Corridas do Piloto */}
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-5 w-5 text-motorsport-red" />
          <h2 className="font-display text-base font-bold uppercase text-white">
            Histórico de Participações e Resultados
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-motorsport-border text-[11px] uppercase text-slate-400">
                <th className="py-2.5">Grande Prêmio</th>
                <th className="py-2.5">Escuderia</th>
                <th className="py-2.5 text-center">Largada</th>
                <th className="py-2.5 text-center">Resultado</th>
                <th className="py-2.5">Estratégia</th>
                <th className="py-2.5 text-right">Tempo / Status</th>
                <th className="py-2.5 text-right">Pontos</th>
                <th className="py-2.5 text-right">XP Ganho</th>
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
                      R#{res.race.roundNumber} — {res.race.name}
                    </Link>
                  </td>
                  <td className="py-2.5 text-slate-300">{res.team.name}</td>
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
                  <td className="py-2.5 text-right font-mono font-bold text-emerald-400">
                    +{res.xpEarned} XP
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

