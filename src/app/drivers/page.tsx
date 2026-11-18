import React from "react";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getNavbarUser } from "@/lib/session";
import { getOrSetCache } from "@/lib/server-cache";
import { DriversCatalogClient } from "@/components/DriversCatalogClient";

export const dynamic = "force-dynamic";

export default async function DriversPage() {
  const [activeUser, drivers] = await Promise.all([
    getNavbarUser(),
    getOrSetCache("page:drivers", 20_000, ["drivers", "teams"], async () =>
      prisma.driver.findMany({
        include: {
          team: { select: TEAM_PUBLIC_SELECT },
          attributes: true,
        },
        orderBy: [{ isTitular: "desc" }, { careerPoints: "desc" }],
      })
    ),
  ]);

  return (
    <DriversCatalogClient
      initialDrivers={drivers}
      activeUser={activeUser}
    />
  );
}
