import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getNavbarUser } from "@/lib/session";
import { CreateDriverModal } from "@/components/CreateDriverModal";
import { getOrSetCache } from "@/lib/server-cache";
import { Users, ArrowRight, UserCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DriversPage() {
  const [activeUser, drivers] = await Promise.all([
    getNavbarUser(),
    getOrSetCache("page:drivers", 15_000, ["drivers", "teams"], async () =>
      prisma.driver.findMany({
        include: {
          team: { select: TEAM_PUBLIC_SELECT },
          attributes: true,
        },
        orderBy: [{ isTitular: "desc" }, { careerPoints: "desc" }],
      })
    ),
  ]);

  const titularDrivers = drivers.filter(
    (d) => d.isTitular && d.team?.status === "APPROVED"
  );
  const freeDrivers = drivers.filter(
    (d) => !d.isTitular || d.team?.status !== "APPROVED"
  );

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-motorsport-red">
            Superlicença FIA Diplomacia • Perfis Permanentes
          </span>
          <h1 className="font-display text-2xl font-black uppercase text-white">
            Grid de Pilotos ({titularDrivers.length}/20 Titulares)
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Atributos individuais persistentes de 0 a 100, evolução por nível e
            histórico completo de carreira.
          </p>
        </div>

        {!activeUser?.driver ? (
          <CreateDriverModal
            canRegister={true}
            defaultName={activeUser?.name || ""}
            defaultLogin={activeUser?.email || ""}
            hasOwnedTeam={activeUser?.ownedTeam?.status === "APPROVED"}
            isLoggedIn={Boolean(activeUser)}
          />
        ) : (
          <Link
            href="/career"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-emerald-400 hover:bg-emerald-500/20 transition shadow-sm"
          >
            <UserCheck className="h-4 w-4" />
            <span>
              Minha Carreira (#{activeUser.driver.number} {activeUser.driver.code})
            </span>
          </Link>
        )}
      </div>

      {drivers.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-motorsport-border bg-motorsport-surface/40 p-12 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
          <h2 className="font-display text-lg font-bold uppercase text-white">
            Nenhum Piloto Cadastrado Ainda
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            O grid foi reiniciado para as inscrições oficiais! Clique em
            &ldquo;Inscrever-se como Piloto (OVR 60)&rdquo; acima para emitir a
            primeira superlicença da temporada.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {drivers.map((drv) => {
            const attrs = drv.attributes;
            const teamApproved = drv.team?.status === "APPROVED";
            const teamColor = teamApproved
              ? drv.team?.primaryColor || "#64748B"
              : "#64748B";

            return (
              <Link
                key={drv.id}
                href={`/drivers/${drv.id}`}
                className="group relative overflow-hidden rounded-2xl border border-motorsport-border bg-motorsport-surface p-5 transition hover:border-slate-500"
              >
                <div
                  className="absolute inset-x-0 top-0 h-1.5"
                  style={{ backgroundColor: teamColor }}
                />

                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    {drv.avatarUrl ? (
                      <img
                        src={drv.avatarUrl}
                        alt={drv.name}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover border border-white/10 shadow-sm"
                      />
                    ) : (
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-sm font-black text-white shadow-sm border border-white/5"
                        style={{ backgroundColor: teamColor }}
                      >
                        {drv.code}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-lg font-black text-slate-300">
                          #{drv.number}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                          {drv.code}
                        </span>
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          {drv.nationality}
                        </span>
                      </div>
                      <h2 className="mt-0.5 font-display text-base font-bold uppercase text-white group-hover:text-red-400">
                        {drv.name}
                      </h2>
                      <p className="text-xs text-slate-400">
                        {teamApproved && drv.team
                          ? drv.team.name
                          : "Agente Livre (Sem Escuderia Aprovada)"}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-1.5 text-center">
                      <div className="text-[9px] font-bold uppercase text-slate-400">
                        Overall
                      </div>
                      <div className="font-display text-xl font-black text-white">
                        {attrs?.overall ?? 60}
                      </div>
                    </div>
                  </div>
                </div>

                {attrs && (
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-motorsport-border/70 bg-[#08090E] p-3 text-center text-[11px]">
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Velocidade
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.speed}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Controle
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.control}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Consist.
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.consistency}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Ultrapass.
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.overtaking}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Defesa
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.defense}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Pneus
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.tireManagement}
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Nível {drv.level} • {drv.careerWins}V • {drv.careerPodiums}{" "}
                    Pódios • {drv.careerPoints} pts
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-red-400">
                    Perfil <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {freeDrivers.length > 0 && (
        <div className="rounded-xl border border-motorsport-border bg-motorsport-surface/60 p-4 text-xs text-slate-400">
          Pilotos livres disponíveis para contratação imediata pelas escuderias
          aprovadas:{" "}
          <strong className="text-white">
            {freeDrivers.map((d) => `${d.name} (#${d.number})`).join(", ")}
          </strong>
          .
        </div>
      )}
    </div>
  );
}
