import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🏎️ Atualizando banco de dados do Diplomacia Motorsport...");

  // 1. Limpa todos os pilotos cadastrados e registros dependentes de corridas/experiência
  await prisma.auditLog.deleteMany();
  await prisma.championshipStanding.deleteMany();
  await prisma.experienceHistory.deleteMany();
  await prisma.raceEvent.deleteMany();
  await prisma.raceResult.deleteMany();
  await prisma.driverAttributes.deleteMany();
  await prisma.driver.deleteMany();
  await prisma.teamDevelopment.deleteMany();
  await prisma.car.deleteMany();
  await prisma.team.deleteMany();
  await prisma.race.deleteMany();
  await prisma.circuit.deleteMany();
  await prisma.season.deleteMany();
  await prisma.user.deleteMany();

  // 2. Cria o Administrador Oficial (admin@dpmotor.com)
  await prisma.user.create({
    data: {
      id: "user-admin",
      name: "Administração Oficial (FIA Diplomacia)",
      email: "admin@dpmotor.com",
      role: "ADMIN",
    },
  });

  // Cria uma conta inicial de Jogador (sem piloto e sem escuderia) para facilitar testes imediatos
  await prisma.user.create({
    data: {
      id: "user-player-1",
      name: "Jogador 1 (Diplomacia)",
      email: "jogador1@diplomacia.gg",
      role: "PLAYER",
    },
  });

  await prisma.user.create({
    data: {
      id: "user-player-2",
      name: "Jogador 2 (Diplomacia)",
      email: "jogador2@diplomacia.gg",
      role: "PLAYER",
    },
  });

  // 3. Cria Temporada Oficial I — 2026 Ativa (com valor de criação de escuderia configurável)
  const activeSeason = await prisma.season.create({
    data: {
      id: "season-1",
      number: 1,
      year: 2026,
      name: "Temporada Oficial I — Diplomacia 2026",
      status: "ACTIVE",
      registrationOpen: true,
      maxTeams: 10,
      teamCreationCost: 500000,
      maxDevPointsPerTeam: 24,
      maxAttrPointsPerDriver: 15,
      regulationSummary:
        "Regulamento Oficial v1.0: Grid de 10 escuderias (20 pilotos titulares), criação mediante aprovação administrativa e confirmação de pagamento no Diplomacia.",
    },
  });

  // 4. Cria os 8 Circuitos Oficiais do Campeonato
  const circuitsData = [
    {
      id: "cir-interlagos",
      name: "Autódromo Internacional de Interlagos",
      country: "Brasil",
      countryCode: "BR",
      city: "São Paulo",
      lengthKm: 4.309,
      laps: 36,
      corners: 15,
      baseLapTimeMs: 70800,
      straightRatio: 0.58,
      overtakingDifficulty: 38,
      tireWearRate: 64,
      weightAero: 0.26,
      weightEngine: 0.28,
      weightTires: 0.24,
      weightChassis: 0.22,
      svgPath:
        "M 35 120 C 20 80, 50 30, 110 35 L 220 45 C 260 50, 270 95, 230 110 L 160 120 C 130 125, 130 155, 175 160 L 235 162 C 265 165, 255 195, 210 192 L 75 180 C 40 175, 45 145, 35 120 Z",
    },
    {
      id: "cir-monza",
      name: "Autodromo Nazionale di Monza Imperial",
      country: "Itália",
      countryCode: "IT",
      city: "Monza",
      lengthKm: 5.793,
      laps: 32,
      corners: 11,
      baseLapTimeMs: 80400,
      straightRatio: 0.78,
      overtakingDifficulty: 28,
      tireWearRate: 48,
      weightAero: 0.16,
      weightEngine: 0.44,
      weightTires: 0.2,
      weightChassis: 0.2,
      svgPath:
        "M 30 150 L 250 150 C 275 150, 275 110, 245 95 L 185 65 C 160 50, 110 40, 65 55 C 35 65, 20 125, 30 150 Z",
    },
    {
      id: "cir-monaco",
      name: "Circuito Urbano de Monte Carlo Real",
      country: "Mônaco",
      countryCode: "MC",
      city: "Monte Carlo",
      lengthKm: 3.337,
      laps: 40,
      corners: 19,
      baseLapTimeMs: 71900,
      straightRatio: 0.32,
      overtakingDifficulty: 88,
      tireWearRate: 36,
      weightAero: 0.36,
      weightEngine: 0.12,
      weightTires: 0.18,
      weightChassis: 0.34,
      svgPath:
        "M 40 140 L 95 75 L 155 55 L 220 45 L 255 85 L 210 115 L 180 105 L 140 145 L 95 165 L 40 140 Z",
    },
    {
      id: "cir-silverstone",
      name: "Silverstone Grand Prix Circuit",
      country: "Reino Unido",
      countryCode: "GB",
      city: "Northamptonshire",
      lengthKm: 5.891,
      laps: 32,
      corners: 18,
      baseLapTimeMs: 87200,
      straightRatio: 0.56,
      overtakingDifficulty: 45,
      tireWearRate: 76,
      weightAero: 0.36,
      weightEngine: 0.24,
      weightTires: 0.24,
      weightChassis: 0.16,
      svgPath:
        "M 55 155 L 45 75 L 115 35 L 215 55 L 255 115 L 210 175 L 135 150 L 95 175 L 55 155 Z",
    },
    {
      id: "cir-spa",
      name: "Circuit de Spa-Francorchamps Ardennes",
      country: "Bélgica",
      countryCode: "BE",
      city: "Stavelot",
      lengthKm: 7.004,
      laps: 28,
      corners: 19,
      baseLapTimeMs: 104500,
      straightRatio: 0.66,
      overtakingDifficulty: 32,
      tireWearRate: 70,
      weightAero: 0.3,
      weightEngine: 0.32,
      weightTires: 0.22,
      weightChassis: 0.16,
      svgPath:
        "M 35 160 L 85 55 L 185 35 L 260 75 L 235 145 L 160 135 L 115 175 L 35 160 Z",
    },
    {
      id: "cir-suzuka",
      name: "Suzuka International Racing Course",
      country: "Japão",
      countryCode: "JP",
      city: "Suzuka",
      lengthKm: 5.807,
      laps: 33,
      corners: 18,
      baseLapTimeMs: 89600,
      straightRatio: 0.52,
      overtakingDifficulty: 58,
      tireWearRate: 74,
      weightAero: 0.35,
      weightEngine: 0.22,
      weightTires: 0.25,
      weightChassis: 0.18,
      svgPath:
        "M 40 110 C 40 50, 120 50, 150 105 C 180 160, 260 160, 260 105 C 260 50, 180 50, 150 105 C 120 160, 40 160, 40 110 Z",
    },
    {
      id: "cir-lusail",
      name: "Circuito Internacional de Lusail Desert",
      country: "Catar",
      countryCode: "QA",
      city: "Lusail",
      lengthKm: 5.419,
      laps: 34,
      corners: 16,
      baseLapTimeMs: 82300,
      straightRatio: 0.54,
      overtakingDifficulty: 52,
      tireWearRate: 84,
      weightAero: 0.3,
      weightEngine: 0.2,
      weightTires: 0.32,
      weightChassis: 0.18,
      svgPath:
        "M 45 150 L 45 55 L 245 55 L 255 130 L 180 115 L 165 165 L 105 125 L 85 165 L 45 150 Z",
    },
    {
      id: "cir-yas",
      name: "Circuito de Yas Marina Finale",
      country: "Emirados Árabes",
      countryCode: "AE",
      city: "Abu Dhabi",
      lengthKm: 5.281,
      laps: 35,
      corners: 16,
      baseLapTimeMs: 84800,
      straightRatio: 0.62,
      overtakingDifficulty: 46,
      tireWearRate: 56,
      weightAero: 0.25,
      weightEngine: 0.28,
      weightTires: 0.22,
      weightChassis: 0.25,
      svgPath:
        "M 35 145 L 125 45 L 255 60 L 245 155 L 165 155 L 155 110 L 95 115 L 85 160 L 35 145 Z",
    },
  ];

  for (const c of circuitsData) {
    await prisma.circuit.create({ data: c });
  }

  // 5. Cria o Calendário Oficial de 8 Etapas (todas agendadas aguardando inscrições)
  const racesCalendar = [
    {
      id: "race-1",
      circuitId: "cir-interlagos",
      roundNumber: 1,
      name: "Grande Prêmio do Brasil — Interlagos",
      scheduledAt: new Date("2026-11-15T20:00:00-03:00"),
      weather: "DRY",
      seed: "diplomacia-2026-r1-interlagos",
    },
    {
      id: "race-2",
      circuitId: "cir-monza",
      roundNumber: 2,
      name: "Grande Prêmio da Itália — Monza Imperial",
      scheduledAt: new Date("2026-11-18T20:00:00-03:00"),
      weather: "MIXED",
      seed: "diplomacia-2026-r2-monza",
    },
    {
      id: "race-3",
      circuitId: "cir-monaco",
      roundNumber: 3,
      name: "Grande Prêmio de Mônaco — Monte Carlo",
      scheduledAt: new Date("2026-11-22T20:00:00-03:00"),
      weather: "DRY",
      seed: "diplomacia-2026-r3-monaco",
    },
    {
      id: "race-4",
      circuitId: "cir-silverstone",
      roundNumber: 4,
      name: "Grande Prêmio da Grã-Bretanha — Silverstone",
      scheduledAt: new Date("2026-11-25T20:00:00-03:00"),
      weather: "LIGHT_RAIN",
      seed: "diplomacia-2026-r4-silverstone",
    },
    {
      id: "race-5",
      circuitId: "cir-spa",
      roundNumber: 5,
      name: "Grande Prêmio da Bélgica — Spa-Francorchamps",
      scheduledAt: new Date("2026-11-29T20:00:00-03:00"),
      weather: "MIXED",
      seed: "diplomacia-2026-r5-spa",
    },
    {
      id: "race-6",
      circuitId: "cir-suzuka",
      roundNumber: 6,
      name: "Grande Prêmio do Japão — Suzuka",
      scheduledAt: new Date("2026-12-02T20:00:00-03:00"),
      weather: "DRY",
      seed: "diplomacia-2026-r6-suzuka",
    },
    {
      id: "race-7",
      circuitId: "cir-lusail",
      roundNumber: 7,
      name: "Grande Prêmio do Catar — Lusail Night Race",
      scheduledAt: new Date("2026-12-06T20:00:00-03:00"),
      weather: "DRY",
      seed: "diplomacia-2026-r7-lusail",
    },
    {
      id: "race-8",
      circuitId: "cir-yas",
      roundNumber: 8,
      name: "Grande Prêmio de Abu Dhabi — Final da Temporada",
      scheduledAt: new Date("2026-12-09T20:00:00-03:00"),
      weather: "DRY",
      seed: "diplomacia-2026-r8-yas",
    },
  ];

  for (const rc of racesCalendar) {
    await prisma.race.create({
      data: {
        id: rc.id,
        seasonId: activeSeason.id,
        circuitId: rc.circuitId,
        roundNumber: rc.roundNumber,
        name: rc.name,
        scheduledAt: rc.scheduledAt,
        weather: rc.weather,
        status: "SCHEDULED",
        randomSeed: rc.seed,
      },
    });
  }

  console.log("✅ Banco limpo de pilotos, admin@dpmotor.com configurado e circuitos/calendário prontos!");
}

main()
  .catch((e) => {
    console.error("Erro no seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
