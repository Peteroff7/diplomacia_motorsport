import React from "react";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getSponsors } from "@/lib/sponsors";
import { getOrSetCache } from "@/lib/server-cache";
import { ChampionshipCatalogClient } from "@/components/ChampionshipCatalogClient";

export const dynamic = "force-dynamic";

export default async function ChampionshipPage() {
  const [championshipData, sponsors] = await Promise.all([
    getOrSetCache(
      "page:championship",
      20_000,
      ["season", "standings", "teams", "drivers", "circuits"],
      async () => {
        const seasons = await prisma.season.findMany({
          orderBy: { number: "desc" },
        });
        const activeSeason =
          seasons.find((s) => s.status === "ACTIVE") || seasons[0];

        const [driverStandings, constructorStandings, circuitsWithRecords] =
          await Promise.all([
            prisma.championshipStanding.findMany({
              where: {
                ...(activeSeason ? { seasonId: activeSeason.id } : {}),
                type: "DRIVER",
                driver: {
                  teamId: { not: null },
                  team: { status: "APPROVED" },
                },
              },
              include: {
                driver: {
                  include: {
                    team: { select: TEAM_PUBLIC_SELECT },
                    attributes: true,
                  },
                },
              },
              orderBy: { position: "asc" },
            }),
            prisma.championshipStanding.findMany({
              where: activeSeason
                ? { seasonId: activeSeason.id, type: "CONSTRUCTOR" }
                : { type: "CONSTRUCTOR" },
              include: {
                team: {
                  select: {
                    ...TEAM_PUBLIC_SELECT,
                    drivers: true,
                    cars: {
                      where: activeSeason
                        ? { seasonId: activeSeason.id }
                        : undefined,
                    },
                    owner: true,
                  },
                },
              },
              orderBy: { position: "asc" },
            }),
            prisma.circuit.findMany({
              where: { lapRecordTimeMs: { not: null } },
              orderBy: { name: "asc" },
            }),
          ]);

        const seenDrv = new Set<string>();
        const uniqueDriverStandings = driverStandings.filter((s) => {
          const key = s.driverId || s.driver?.id;
          if (!key || seenDrv.has(key)) return false;
          seenDrv.add(key);
          return true;
        });

        const seenTm = new Set<string>();
        const uniqueConstructorStandings = constructorStandings.filter((s) => {
          const key = s.teamId || s.team?.id;
          if (!key || seenTm.has(key)) return false;
          seenTm.add(key);
          return true;
        });

        return {
          seasons,
          activeSeason,
          driverStandings: uniqueDriverStandings,
          constructorStandings: uniqueConstructorStandings,
          circuitsWithRecords,
        };
      }
    ),
    getSponsors({ slot: "CHAMPIONSHIP_TOP" }),
  ]);

  return (
    <ChampionshipCatalogClient
      initialData={championshipData}
      sponsors={sponsors}
    />
  );
}
