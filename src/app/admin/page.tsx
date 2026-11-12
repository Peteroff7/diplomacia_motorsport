import React from "react";
import { prisma } from "@/lib/prisma";
import { isAdminAuthenticated } from "@/lib/session";
import { getSponsors, SPONSORS_CONFIG_RECORD_ID } from "@/lib/sponsors";
import { AdminClient } from "@/components/AdminClient";
import { AdminLoginGate } from "@/components/AdminLoginGate";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  // Protege a rota /admin exigindo autenticação administrativa via cookie HttpOnly
  if (!isAdminAuthenticated()) {
    return <AdminLoginGate />;
  }

  const activeSeason = await prisma.season.findFirst({
    where: { status: "ACTIVE" },
  });

  if (!activeSeason) {
    return null;
  }

  const [teams, races, drivers, circuits, auditLogs, sponsors] =
    await Promise.all([
      prisma.team.findMany({
        include: {
          owner: true,
          drivers: { where: { isTitular: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.race.findMany({
        where: { seasonId: activeSeason.id },
        include: { circuit: true },
        orderBy: { roundNumber: "asc" },
      }),
      prisma.driver.findMany({
        include: { team: true },
        orderBy: { number: "asc" },
      }),
      prisma.circuit.findMany({
        orderBy: { name: "asc" },
      }),
      prisma.auditLog.findMany({
        where: {
          id: {
            notIn: [SPONSORS_CONFIG_RECORD_ID, "system-notifications-data"],
          },
        },
        include: { admin: true },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      getSponsors(),
    ]);

  return (
    <AdminClient
      season={{
        id: activeSeason.id,
        name: activeSeason.name,
        registrationOpen: activeSeason.registrationOpen,
        maxTeams: activeSeason.maxTeams,
        teamCreationCost: activeSeason.teamCreationCost,
        maxDevPointsPerTeam: activeSeason.maxDevPointsPerTeam,
        maxAttrPointsPerDriver: activeSeason.maxAttrPointsPerDriver,
        regulationSummary: activeSeason.regulationSummary,
      }}
      teamRequests={teams.map((t) => ({
        id: t.id,
        name: t.name,
        shortName: t.shortName,
        primaryColor: t.primaryColor,
        secondaryColor: t.secondaryColor,
        status: t.status,
        rejectionReason: t.rejectionReason,
        requestedCarModel: t.requestedCarModel,
        requestedJoinAsDriver: t.requestedJoinAsDriver,
        allowSingleDriverException: t.allowSingleDriverException,
        ownerName: t.owner.name,
        budget: t.budget,
        titularDriversCount: t.drivers.length,
        createdAt: t.createdAt.toISOString(),
      }))}
      races={races.map((r) => ({
        id: r.id,
        roundNumber: r.roundNumber,
        name: r.name,
        circuitName: r.circuit.name,
        weather: r.weather,
        status: r.status,
        scheduledAt: r.scheduledAt.toISOString(),
      }))}
      drivers={drivers.map((d) => ({
        id: d.id,
        name: d.name,
        code: d.code,
        number: d.number,
        teamName: d.team?.shortName || "FREE",
        availablePoints: d.availablePoints,
        level: d.level,
      }))}
      circuits={circuits.map((c) => ({
        id: c.id,
        name: c.name,
        country: c.country,
        imageUrl: c.imageUrl,
        city: c.city,
      }))}
      sponsors={sponsors}
      auditLogs={auditLogs.map((log) => ({
        id: log.id,
        adminName: log.admin.name,
        actionType: log.actionType,
        targetEntity: log.targetEntity,
        summary: log.summary,
        reason: log.reason,
        previousState: log.previousState,
        newState: log.newState,
        createdAt: log.createdAt.toISOString(),
      }))}
    />
  );
}
