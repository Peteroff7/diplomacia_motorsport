"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { CreateTeamModal } from "@/components/CreateTeamModal";
import { SponsorBannerDisplay } from "@/components/SponsorBannerDisplay";
import { F1CarVisualizer } from "@/components/F1CarVisualizer";
import { TeamCarCustomizerModal } from "@/components/TeamCarCustomizerModal";
import { RequestJoinTeamButton } from "@/components/RequestJoinTeamButton";
import {
  getTeamFontColorHex,
  parseCarVisualConfig,
} from "@/lib/car-visuals";
import {
  usePersistentCache,
} from "@/components/PersistentCacheProvider";
import {
  CachedTeam,
  seedPersistentCacheFromSSR,
} from "@/lib/persistent-cache";
import {
  Shield,
  Users,
  Wrench,
  DollarSign,
  ArrowRight,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
} from "lucide-react";

interface TeamsCatalogClientProps {
  initialTeams: any[];
  activeUser: any;
  activeSeason: any;
  sponsors: any[];
  pendingTeamJoinRequestTeamIds: string[];
}

export function TeamsCatalogClient({
  initialTeams,
  activeUser,
  activeSeason,
  sponsors,
  pendingTeamJoinRequestTeamIds,
}: TeamsCatalogClientProps) {
  const { teams: cachedTeams, isReady } = usePersistentCache();

  const [searchQuery, setSearchQuery] = useState("");
  const pendingSet = useMemo(
    () => new Set(pendingTeamJoinRequestTeamIds),
    [pendingTeamJoinRequestTeamIds]
  );

  // Alimenta o IndexedDB local se estiver vazio
  useEffect(() => {
    if (isReady && cachedTeams.length === 0 && initialTeams.length > 0) {
      seedPersistentCacheFromSSR({
        teams: initialTeams.map((t) => ({
          id: t.id,
          name: t.name,
          shortName: t.shortName,
          logoUrl: t.logoUrl,
          primaryColor: t.primaryColor,
          secondaryColor: t.secondaryColor,
          budget: t.budget,
          status: t.status,
          rejectionReason: t.rejectionReason,
          requestedCarModel: t.requestedCarModel,
          allowSingleDriverException: t.allowSingleDriverException,
          sponsorName: t.sponsorName,
          foundedSeason: t.foundedSeason,
          ownerId: t.ownerId,
          owner: t.owner ? { id: t.owner.id, name: t.owner.name } : undefined,
          drivers: (t.drivers || []).map((d: any) => ({
            id: d.id,
            userId: d.userId,
            name: d.name,
            code: d.code,
            number: d.number,
            level: d.level,
            isTitular: d.isTitular,
            attributes: d.attributes ? { overall: d.attributes.overall } : null,
          })),
          cars: (t.cars || []).map((c: any) => ({
            id: c.id,
            modelName: c.modelName,
            overall: c.overall,
            aerodynamics: c.aerodynamics,
            engine: c.engine,
            tires: c.tires,
            chassis: c.chassis,
          })),
          standings: (t.standings || []).map((s: any) => ({
            id: s.id,
            points: s.points,
            position: s.position,
            wins: s.wins,
            podiums: s.podiums,
          })),
          updatedAt:
            typeof t.updatedAt === "string"
              ? t.updatedAt
              : t.updatedAt?.toISOString?.() || new Date().toISOString(),
        })),
      });
    }
  }, [isReady, cachedTeams.length, initialTeams]);

  // Combina dados do IndexedDB (< 5ms) com os iniciais
  const teamsSource: CachedTeam[] = useMemo(() => {
    if (isReady && cachedTeams.length > 0) {
      return cachedTeams;
    }
    return initialTeams.map((t) => ({
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      logoUrl: t.logoUrl,
      primaryColor: t.primaryColor,
      secondaryColor: t.secondaryColor,
      budget: t.budget,
      status: t.status,
      rejectionReason: t.rejectionReason,
      requestedCarModel: t.requestedCarModel,
      allowSingleDriverException: t.allowSingleDriverException,
      sponsorName: t.sponsorName,
      foundedSeason: t.foundedSeason,
      ownerId: t.ownerId,
      owner: t.owner ? { id: t.owner.id, name: t.owner.name } : undefined,
      drivers: (t.drivers || []).map((d: any) => ({
        id: d.id,
        userId: d.userId,
        name: d.name,
        code: d.code,
        number: d.number,
        level: d.level,
        isTitular: d.isTitular,
        attributes: d.attributes ? { overall: d.attributes.overall } : null,
      })),
      cars: (t.cars || []).map((c: any) => ({
        id: c.id,
        modelName: c.modelName,
        overall: c.overall,
        aerodynamics: c.aerodynamics,
        engine: c.engine,
        tires: c.tires,
        chassis: c.chassis,
      })),
      standings: (t.standings || []).map((s: any) => ({
        id: s.id,
        points: s.points,
        position: s.position,
        wins: s.wins,
        podiums: s.podiums,
      })),
      updatedAt:
        typeof t.updatedAt === "string"
          ? t.updatedAt
          : t.updatedAt?.toISOString?.() || new Date().toISOString(),
    }));
  }, [isReady, cachedTeams, initialTeams]);

  const approvedTeams = useMemo(
    () => teamsSource.filter((t) => t.status === "APPROVED"),
    [teamsSource]
  );

  const filteredApprovedTeams = useMemo(() => {
    if (!searchQuery.trim()) return approvedTeams;
    const q = searchQuery.toLowerCase().trim();
    return approvedTeams.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.shortName.toLowerCase().includes(q) ||
        (t.owner?.name && t.owner.name.toLowerCase().includes(q))
    );
  }, [approvedTeams, searchQuery]);

  const myTeamRequest = useMemo(
    () =>
      activeUser ? teamsSource.find((t) => t.ownerId === activeUser.id) || null : null,
    [teamsSource, activeUser]
  );

  const maxTeams = activeSeason?.maxTeams ?? 10;
  const teamCreationCost = activeSeason?.teamCreationCost ?? 500000;
  const openSlots = Math.max(0, maxTeams - approvedTeams.length);

  let canCreate = true;
  let reasonIfBlocked = "";
  const isResubmission = myTeamRequest?.status === "REJECTED";

  if (!activeUser) {
    canCreate = false;
    reasonIfBlocked =
      "Você precisa estar logado na sua conta para solicitar a criação de uma escuderia. Clique em 'Entrar / Cadastrar' no topo da página.";
  } else if (myTeamRequest && myTeamRequest.status !== "REJECTED") {
    canCreate = false;
    reasonIfBlocked = `Você (${activeUser?.name}) já possui a escuderia '${myTeamRequest.name}' com estado '${
      myTeamRequest.status === "APPROVED"
        ? "Aprovada"
        : myTeamRequest.status === "AWAITING_PAYMENT"
        ? "Aguardando pagamento"
        : "Pendente"
    }'. Cada jogador pode possuir somente uma escuderia.`;
  } else if (openSlots <= 0) {
    canCreate = false;
    reasonIfBlocked =
      "Todas as 10 vagas do grid estão preenchidas por escuderias aprovadas.";
  } else if (!activeSeason?.registrationOpen) {
    canCreate = false;
    reasonIfBlocked =
      "As solicitações de escuderias estão temporariamente fechadas pela administração.";
  }

  return (
    <div className="space-y-8">
      {/* Cabeçalho e Vagas do Grid */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-motorsport-red">
            Grid Oficial • Capacidade de {maxTeams} Equipes Aprovadas
          </span>
          <h1 className="mt-1 font-display text-2xl font-black uppercase text-white">
            Diretório de Escuderias ({approvedTeams.length}/{maxTeams})
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Solicitações pendentes não ocupam vagas no grid até aprovação e
            confirmação do pagamento manual ($
            {teamCreationCost.toLocaleString("pt-BR")} no Diplomacia).
          </p>
        </div>

        <div>
          {myTeamRequest && myTeamRequest.status !== "REJECTED" ? (
            myTeamRequest.status === "APPROVED" ? (
              <Link
                href="/garage"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-emerald-400 hover:bg-emerald-500/20 transition shadow-sm"
              >
                <Wrench className="h-4 w-4" />
                <span>Sua Escuderia: {myTeamRequest.name} (Garagem)</span>
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-500/10 px-4 py-2.5 font-mono text-xs font-bold uppercase text-blue-300">
                <Clock className="h-4 w-4" />
                <span>Solicitação em Andamento</span>
              </span>
            )
          ) : (
            <CreateTeamModal
              openSlots={openSlots}
              teamCreationCost={teamCreationCost}
              canCreate={canCreate}
              hasOwnedTeam={Boolean(
                myTeamRequest && myTeamRequest.status !== "REJECTED"
              )}
              isResubmission={isResubmission}
              hasDriverProfile={Boolean(activeUser?.driver)}
              reasonIfBlocked={reasonIfBlocked}
            />
          )}
        </div>
      </div>

      {/* Painel de Acompanhamento da Solicitação do Jogador Logado */}
      {myTeamRequest && (
        <div
          className={`rounded-2xl border p-5 ${
            myTeamRequest.status === "APPROVED"
              ? "border-emerald-500/40 bg-emerald-950/15"
              : myTeamRequest.status === "AWAITING_PAYMENT"
              ? "border-amber-500/50 bg-amber-950/20"
              : myTeamRequest.status === "REJECTED"
              ? "border-red-500/50 bg-red-950/20"
              : "border-blue-500/40 bg-blue-950/15"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {myTeamRequest.status === "PENDING" && (
                <Clock className="h-6 w-6 text-blue-400" />
              )}
              {myTeamRequest.status === "AWAITING_PAYMENT" && (
                <AlertTriangle className="h-6 w-6 text-amber-400" />
              )}
              {myTeamRequest.status === "APPROVED" && (
                <CheckCircle2 className="h-6 w-6 text-emerald-400" />
              )}
              {myTeamRequest.status === "REJECTED" && (
                <XCircle className="h-6 w-6 text-red-400" />
              )}

              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold uppercase text-white">
                    Sua Solicitação: {myTeamRequest.name} (
                    {myTeamRequest.shortName})
                  </span>
                  <span className="rounded bg-black/40 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase text-white">
                    {myTeamRequest.status === "PENDING"
                      ? "Estado: Pendente"
                      : myTeamRequest.status === "AWAITING_PAYMENT"
                      ? "Estado: Aguardando Pagamento"
                      : myTeamRequest.status === "APPROVED"
                      ? "Estado: Aprovada"
                      : "Estado: Rejeitada"}
                  </span>
                </div>

                {myTeamRequest.status === "PENDING" && (
                  <p className="mt-1 text-xs text-slate-300">
                    Sua solicitação foi enviada e aguarda análise da
                    administração no painel administrativo.
                  </p>
                )}

                {myTeamRequest.status === "AWAITING_PAYMENT" && (
                  <div className="mt-1.5 space-y-1.5 text-xs text-amber-200">
                    <p>
                      Sua escuderia foi autorizada! Realize o pagamento manual
                      de{" "}
                      <strong className="font-mono">
                        $ {teamCreationCost.toLocaleString("pt-BR")}
                      </strong>{" "}
                      dentro do jogo Diplomacia para que o administrador
                      confirme a liberação oficial da equipe.
                    </p>
                    <div className="inline-flex items-center gap-2 rounded-lg border border-amber-400/50 bg-black/40 px-3 py-1.5 font-mono text-xs font-bold text-amber-300">
                      <span>Endereço de pagamento:</span>
                      <span className="text-white">
                        Enviar para a conta Diplomacia Motorsport
                      </span>
                    </div>
                  </div>
                )}

                {myTeamRequest.status === "REJECTED" && (
                  <p className="mt-1 text-xs text-red-200">
                    Solicitação rejeitada pela administração.{" "}
                    <strong>
                      Justificativa:{" "}
                      {myTeamRequest.rejectionReason || "Não especificada."}
                    </strong>{" "}
                    Você pode corrigir os dados e reenviar sua solicitação no
                    botão acima.
                  </p>
                )}

                {myTeamRequest.status === "APPROVED" && (
                  <p className="mt-1 text-xs text-emerald-200">
                    Pagamento confirmado e escuderia liberada oficialmente!
                    Lembre-se: a equipe precisa de 2 pilotos titulares para
                    competir nas corridas oficiais (o 2º piloto deve ser outro
                    jogador).
                  </p>
                )}
              </div>
            </div>

            <TeamCarCustomizerModal
              teamId={myTeamRequest.id}
              teamName={myTeamRequest.name}
              shortName={myTeamRequest.shortName}
              initialPrimaryColor={myTeamRequest.primaryColor}
              initialSecondaryColor={myTeamRequest.secondaryColor}
              initialModelName={
                myTeamRequest.cars?.[0]?.modelName ||
                myTeamRequest.requestedCarModel ||
                "STD-26"
              }
              initialLogoUrl={myTeamRequest.logoUrl}
              carNumber={myTeamRequest.drivers?.[0]?.number ?? 1}
              buttonLabel="Escolha do Chassi"
            />
          </div>
        </div>
      )}

      {/* Espaço Estratégico: Banner de Parceiro Técnico nas Escuderias */}
      <SponsorBannerDisplay
        sponsors={sponsors}
        slot="TEAMS_GARAGE"
        placeholderTitle="Parceiro Técnico Oficial das Escuderias"
        compact
      />

      {/* Barra de Busca Rápida Local */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filtrar escuderia por nome, sigla ou proprietário..."
          className="w-full rounded-xl border border-motorsport-border bg-motorsport-surface/80 py-2.5 pl-11 pr-4 text-xs text-white placeholder-slate-500 focus:border-motorsport-red focus:outline-none transition"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white"
          >
            Limpar
          </button>
        )}
      </div>

      {/* Grid de Cards das Escuderias Aprovadas */}
      <div className="grid gap-6 md:grid-cols-2">
        {filteredApprovedTeams.map((team) => {
          const car = team.cars?.[0];
          const standing = team.standings?.[0];
          const titularCount = (team.drivers || []).filter(
            (d) => d.isTitular
          ).length;
          const isReadyToRace =
            titularCount === 2 ||
            (team.allowSingleDriverException && titularCount >= 1);
          const isOwner = Boolean(activeUser && activeUser.id === team.ownerId);
          const canViewBudget = Boolean(
            activeUser &&
              (activeUser.id === team.ownerId ||
                (team.drivers || []).some((d) => d.userId === activeUser.id))
          );

          return (
            <div
              key={team.id}
              className="group relative overflow-hidden rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 transition hover:border-slate-600"
            >
              <div
                className="absolute inset-x-0 top-0 h-1.5"
                style={{
                  background: `linear-gradient(90deg, ${team.primaryColor}, ${team.secondaryColor})`,
                }}
              />

              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-xl font-display text-sm font-black shadow-md"
                    style={{
                      backgroundColor: team.primaryColor,
                      color: getTeamFontColorHex(
                        team.logoUrl,
                        team.primaryColor
                      ),
                    }}
                  >
                    {team.shortName}
                  </div>
                  <div>
                    <Link
                      href={`/teams/${team.id}`}
                      className="font-display text-lg font-extrabold uppercase text-white hover:text-red-400"
                    >
                      {team.name}
                    </Link>
                    <p className="text-xs text-slate-400">
                      Proprietário:{" "}
                      <span className="text-slate-200">
                        {team.owner?.name || "Desconhecido"}
                      </span>
                    </p>
                    {team.sponsorName && (
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-amber-400 font-semibold">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                        <span>Patrocinador: {team.sponsorName}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-display text-base font-black text-white">
                    {standing?.points ?? 0} PTS
                  </div>
                  <div className="text-[10px] uppercase text-slate-400">
                    {standing
                      ? `${standing.position}º Construtores`
                      : "Aprovada"}
                  </div>
                </div>
              </div>

              {/* Visualizador do Monoposto */}
              <div className="mt-4">
                <F1CarVisualizer
                  primaryColor={team.primaryColor}
                  secondaryColor={team.secondaryColor}
                  shortName={team.shortName}
                  modelName={car?.modelName || team.requestedCarModel}
                  carNumber={team.drivers?.[0]?.number ?? 1}
                  config={parseCarVisualConfig(
                    team.logoUrl,
                    team.primaryColor
                  )}
                  compact
                />
              </div>

              {/* Dupla de Pilotos */}
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    Pilotos Titulares ({titularCount}/2)
                  </span>
                  <span
                    className={
                      isReadyToRace ? "text-emerald-400" : "text-amber-400"
                    }
                  >
                    {isReadyToRace
                      ? "Apta para Corrida"
                      : "Requer 2 Pilotos Titulares"}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[0, 1].map((slotIdx) => {
                    const drv = team.drivers?.[slotIdx];
                    return drv ? (
                      <Link
                        key={drv.id}
                        href={`/drivers/${drv.id}`}
                        className="flex items-center justify-between rounded-xl border border-motorsport-border bg-[#0B0E17] px-3 py-2 text-xs hover:border-slate-500"
                      >
                        <div>
                          <div className="font-semibold text-white">
                            {drv.name}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">
                            #{drv.number} {drv.code} • Nível {drv.level}
                          </div>
                        </div>
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-white">
                          {drv.attributes?.overall ?? 60}
                        </span>
                      </Link>
                    ) : activeUser?.id === team.ownerId ? (
                      <Link
                        key={slotIdx}
                        href="/garage"
                        className="flex items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0B0E17]/50 px-3 py-2 text-xs text-slate-400 hover:border-motorsport-red hover:text-white"
                      >
                        + Vaga Titular #{slotIdx + 1} (Contratar)
                      </Link>
                    ) : (
                      <div
                        key={slotIdx}
                        className="flex items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#0B0E17]/30 px-3 py-2 text-xs text-slate-500"
                      >
                        Vaga Titular #{slotIdx + 1} em Aberto
                      </div>
                    );
                  })}
                </div>
              </div>

              {car && (
                <div className="mt-4 rounded-xl border border-motorsport-border/80 bg-[#08090E] p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-mono font-bold text-white">
                      <Wrench className="h-3.5 w-3.5 text-amber-400" />
                      Chassi: {car.modelName} (OVR {car.overall})
                    </span>
                    {canViewBudget && team.budget !== undefined && (
                      <span className="flex items-center gap-1 font-mono text-xs text-emerald-400">
                        <DollarSign className="h-3.5 w-3.5" />
                        {team.budget.toLocaleString("pt-BR")}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                    <div className="rounded bg-motorsport-surface p-1.5">
                      <div className="text-[9px] uppercase text-slate-400">
                        Aero
                      </div>
                      <div className="font-mono font-bold text-white">
                        {car.aerodynamics}
                      </div>
                    </div>
                    <div className="rounded bg-motorsport-surface p-1.5">
                      <div className="text-[9px] uppercase text-slate-400">
                        Motor
                      </div>
                      <div className="font-mono font-bold text-white">
                        {car.engine}
                      </div>
                    </div>
                    <div className="rounded bg-motorsport-surface p-1.5">
                      <div className="text-[9px] uppercase text-slate-400">
                        Pneus
                      </div>
                      <div className="font-mono font-bold text-white">
                        {car.tires}
                      </div>
                    </div>
                    <div className="rounded bg-motorsport-surface p-1.5">
                      <div className="text-[9px] uppercase text-slate-400">
                        Chassi
                      </div>
                      <div className="font-mono font-bold text-white">
                        {car.chassis}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-slate-400">
                  Vitórias: {standing?.wins ?? 0} • Pódios:{" "}
                  {standing?.podiums ?? 0}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <RequestJoinTeamButton
                    teamId={team.id}
                    teamName={team.name}
                    hasOpenSeat={titularCount < 2}
                    isAlreadyMember={Boolean(
                      activeUser?.driver &&
                        (team.drivers || []).some(
                          (d) => d.id === activeUser.driver?.id
                        )
                    )}
                    hasDriverProfile={Boolean(activeUser?.driver)}
                    isLoggedIn={Boolean(activeUser)}
                    isOwner={isOwner}
                    hasPendingRequest={pendingSet.has(team.id)}
                    currentTeamName={activeUser?.driver?.team?.name}
                  />
                  {isOwner && (
                    <TeamCarCustomizerModal
                      teamId={team.id}
                      teamName={team.name}
                      shortName={team.shortName}
                      initialPrimaryColor={team.primaryColor}
                      initialSecondaryColor={team.secondaryColor}
                      initialModelName={
                        car?.modelName || team.requestedCarModel || "STD-26"
                      }
                      initialLogoUrl={team.logoUrl}
                      carNumber={team.drivers?.[0]?.number ?? 1}
                      buttonLabel="Escolha do Chassi"
                      buttonVariant="outline"
                    />
                  )}
                  <Link
                    href={`/teams/${team.id}`}
                    className="inline-flex items-center gap-1 font-bold text-red-400 hover:text-red-300"
                  >
                    <span>Página da Escuderia</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          );
        })}

        {openSlots > 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-motorsport-border bg-motorsport-surface/40 p-8 text-center">
            <Shield className="mb-3 h-10 w-10 text-motorsport-red" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              {openSlots} Vaga(s) Oficial(is) Disponível(is) no Grid
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              Solicite a criação da sua escuderia no botão acima. Após
              autorização administrativa e confirmação do pagamento manual ($
              {teamCreationCost.toLocaleString("pt-BR")}), sua equipe será
              liberada oficialmente!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
