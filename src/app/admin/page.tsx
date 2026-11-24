import React from "react";
import { prisma } from "@/lib/prisma";
import { getStaffUser } from "@/lib/session";
import { getSponsors, SPONSORS_CONFIG_RECORD_ID } from "@/lib/sponsors";
import { AdminClient } from "@/components/AdminClient";
import { AdminLoginGate } from "@/components/AdminLoginGate";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  // Protege a rota /admin exigindo autenticação como ADMIN ou EDITOR
  const staff = await getStaffUser();
  if (!staff) {
    return <AdminLoginGate />;
  }

  const isAdmin = staff.role === "ADMIN";

  const activeSeason = await prisma.season.findFirst({
    where: { status: "ACTIVE" },
  });

  if (!activeSeason) {
    return null;
  }

  const [teams, races, drivers, circuits, auditLogs, sponsors, users] =
    await Promise.all([
      isAdmin
        ? prisma.team.findMany({
            include: {
              owner: true,
              drivers: { where: { isTitular: true } },
            },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
      prisma.race.findMany({
        where: { seasonId: activeSeason.id },
        select: {
          id: true,
          roundNumber: true,
          name: true,
          weather: true,
          status: true,
          scheduledAt: true,
          circuit: { select: { name: true } },
        },
        orderBy: { roundNumber: "asc" },
      }),
      prisma.driver.findMany({
        include: {
          team: { select: { shortName: true } },
          user: { select: { name: true, email: true } },
        },
        orderBy: { number: "asc" },
      }),
      prisma.circuit.findMany({
        orderBy: { name: "asc" },
      }),
      isAdmin
        ? prisma.auditLog.findMany({
            where: {
              id: {
                notIn: [SPONSORS_CONFIG_RECORD_ID, "system-notifications-data"],
              },
            },
            select: {
              id: true,
              actionType: true,
              targetEntity: true,
              summary: true,
              reason: true,
              createdAt: true,
              admin: {
                select: {
                  name: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 40,
          })
        : Promise.resolve([]),
      getSponsors(),
      isAdmin
        ? prisma.user.findMany({
            where: { role: { not: "ADMIN" } },
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              passwordHash: true,
              driver: { select: { id: true, name: true, number: true } },
              ownedTeam: { select: { id: true, name: true, shortName: true } },
            },
            orderBy: { name: "asc" },
          })
        : Promise.resolve([]),
    ]);

  return (
    <AdminClient
      staffRole={staff.role}
      staffName={staff.name}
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
      teamRequests={
        isAdmin
          ? teams.map((t) => ({
              id: t.id,
              name: t.name,
              shortName: t.shortName,
              primaryColor: t.primaryColor,
              secondaryColor: t.secondaryColor,
              logoUrl: t.logoUrl,
              status: t.status,
              rejectionReason: t.rejectionReason,
              requestedCarModel: t.requestedCarModel,
              requestedJoinAsDriver: t.requestedJoinAsDriver,
              allowSingleDriverException: t.allowSingleDriverException,
              ownerName: t.owner.name,
              budget: t.budget,
              titularDriversCount: t.drivers.length,
              sponsorName: t.sponsorName,
              sponsorLogoUrl: t.sponsorLogoUrl,
              sponsorTagline: t.sponsorTagline,
              sponsorTargetUrl: t.sponsorTargetUrl,
              createdAt: t.createdAt.toISOString(),
            }))
          : []
      }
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
        isTitular: d.isTitular,
        teamId: d.teamId,
        teamName: d.team?.shortName || "FREE",
        availablePoints: isAdmin ? d.availablePoints : undefined,
        level: d.level,
        userId: d.userId,
        userName: d.user?.name,
        userEmail: d.user?.email,
      }))}
      circuits={circuits.map((c) => ({
        id: c.id,
        name: c.name,
        country: c.country,
        imageUrl: c.imageUrl,
        city: c.city,
      }))}
      sponsors={sponsors}
      users={users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        password: u.passwordHash,
        driverId: u.driver?.id,
        driverName: u.driver ? `#${u.driver.number} ${u.driver.name}` : undefined,
        teamName: u.ownedTeam ? `${u.ownedTeam.name} (${u.ownedTeam.shortName})` : undefined,
      }))}
      auditLogs={
        isAdmin
          ? auditLogs.map((log) => ({
              id: log.id,
              adminName: log.admin.name,
              actionType: log.actionType,
              targetEntity: log.targetEntity,
              summary: log.summary,
              reason: log.reason,
              createdAt: log.createdAt.toISOString(),
            }))
          : []
      }
    />
  );
}
