import { Prisma } from "@prisma/client";

/**
 * Seletor público reutilizável para a entidade Team nas telas gerais.
 * Exclui `sponsorLogoUrl` (imagem Base64 pesada que só é exibida em `/teams/[id]` e `/admin`),
 * preservando todos os demais campos públicos, operacionais e de patrocínio textual (`sponsorName`).
 */
export const TEAM_PUBLIC_SELECT = {
  id: true,
  name: true,
  shortName: true,
  logoUrl: true,
  primaryColor: true,
  secondaryColor: true,
  budget: true,
  status: true,
  rejectionReason: true,
  requestedCarModel: true,
  requestedJoinAsDriver: true,
  allowSingleDriverException: true,
  approvedAt: true,
  paymentConfirmedAt: true,
  foundedSeason: true,
  ownerId: true,
  mechanicsLevel: true,
  teamLevel: true,
  sponsorName: true,
  sponsorTagline: true,
  sponsorTargetUrl: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TeamSelect;

/**
 * Seletor explícito para RaceEvent que omite `telemetryJson` nas consultas em que
 * o JSON bruto de telemetria não é utilizado pela interface.
 */
export const RACE_EVENT_PUBLIC_SELECT = {
  id: true,
  raceId: true,
  lap: true,
  type: true,
  severity: true,
  primaryDriverId: true,
  primaryDriverName: true,
  secondaryDriverId: true,
  secondaryDriverName: true,
  teamColor: true,
  description: true,
  createdAt: true,
} satisfies Prisma.RaceEventSelect;

