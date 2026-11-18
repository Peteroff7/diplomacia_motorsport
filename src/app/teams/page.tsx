import React from "react";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getActiveUser } from "@/lib/session";
import { getSponsors } from "@/lib/sponsors";
import { getNotificationsStore } from "@/lib/notifications";
import { getCachedActiveSeason, getOrSetCache } from "@/lib/server-cache";
import { TeamsCatalogClient } from "@/components/TeamsCatalogClient";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const [activeUser, activeSeason, sponsors, notificationsStore] = await Promise.all([
    getActiveUser(),
    getCachedActiveSeason(),
    getSponsors({ slot: "TEAMS_GARAGE" }),
    getNotificationsStore(),
  ]);

  const pendingTeamJoinRequestTeamIds = activeUser?.driver
    ? notificationsStore
        .filter(
          (n) =>
            n.type === "TEAM_JOIN_REQUEST" &&
            n.actionStatus === "PENDING" &&
            n.invitationData?.driverId === activeUser.driver?.id
        )
        .map((n) => n.targetTeamId)
        .filter(Boolean) as string[]
    : [];

  const allTeams = await getOrSetCache(
    `page:teams:${activeSeason?.id ?? "all"}`,
    20_000,
    ["teams", "drivers", "standings"],
    async () =>
      prisma.team.findMany({
        select: {
          ...TEAM_PUBLIC_SELECT,
          owner: true,
          drivers: {
            include: { attributes: true },
            orderBy: { number: "asc" },
          },
          cars: {
            where: activeSeason ? { seasonId: activeSeason.id } : undefined,
          },
          standings: {
            where: activeSeason
              ? { seasonId: activeSeason.id, type: "CONSTRUCTOR" }
              : undefined,
          },
        },
        orderBy: { createdAt: "asc" },
      })
  );

  return (
    <TeamsCatalogClient
      initialTeams={allTeams}
      activeUser={activeUser}
      activeSeason={activeSeason}
      sponsors={sponsors}
      pendingTeamJoinRequestTeamIds={pendingTeamJoinRequestTeamIds}
    />
  );
}
