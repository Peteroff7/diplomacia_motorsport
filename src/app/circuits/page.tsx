import React from "react";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getOrSetCache } from "@/lib/server-cache";
import { CircuitsCatalogClient } from "@/components/CircuitsCatalogClient";

export const dynamic = "force-dynamic";

export default async function CircuitsPage() {
  const circuits = await getOrSetCache(
    "page:circuits",
    30_000,
    ["circuits", "races"],
    async () =>
      prisma.circuit.findMany({
        include: {
          races: {
            select: {
              id: true,
              roundNumber: true,
              name: true,
              status: true,
              scheduledAt: true,
              weather: true,
              results: {
                where: { finishPosition: 1 },
                include: {
                  driver: true,
                  team: { select: TEAM_PUBLIC_SELECT },
                },
              },
            },
            orderBy: { roundNumber: "asc" },
          },
        },
        orderBy: { createdAt: "asc" },
      })
  );

  return <CircuitsCatalogClient initialCircuits={circuits} />;
}
