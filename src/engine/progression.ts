import { ExperienceGainBreakdown, SimCar, SimDriverAttributes } from "./types";

/** Pontuação Oficial (Seção 9) */
export const F1_POINTS_TABLE: Record<number, number> = {
  1: 25,
  2: 18,
  3: 15,
  4: 12,
  5: 10,
  6: 8,
  7: 6,
  8: 4,
  9: 2,
  10: 1,
};

export function getPointsForPosition(position: number, status: string): number {
  if (status !== "FINISHED") return 0;
  return F1_POINTS_TABLE[position] ?? 0;
}

/** Calcula o Overall (0-100) do Piloto a partir dos 6 atributos */
export function calculateDriverOverall(
  attrs: Pick<
    SimDriverAttributes,
    "speed" | "control" | "consistency" | "overtaking" | "defense" | "tireManagement"
  >
): number {
  const sum =
    attrs.speed * 1.2 +
    attrs.control * 1.0 +
    attrs.consistency * 1.0 +
    attrs.overtaking * 0.95 +
    attrs.defense * 0.9 +
    attrs.tireManagement * 0.95;
  return Math.round(sum / 6.0);
}

/** Calcula o Overall (0-100) do Carro a partir dos 4 atributos técnicos */
export function calculateCarOverall(
  car: Pick<SimCar, "aerodynamics" | "engine" | "tires" | "chassis">
): number {
  return Math.round(
    (car.aerodynamics + car.engine + car.tires + car.chassis) / 4
  );
}

/** XP necessária para subir do nível atual para o próximo (Seção 4.2 & 10) */
export function getXpForNextLevel(currentLevel: number): number {
  return 250 + (currentLevel - 1) * 125;
}

/**
 * Custo em pontos de atributo para elevar +1 em um atributo de piloto.
 * Controle anti-snowball:
 * - Até 84: 1 ponto
 * - 85 a 91: 2 pontos
 * - 92 a 99: 3 pontos
 */
export function getDriverAttributePointCost(currentValue: number): number {
  if (currentValue >= 92) return 3;
  if (currentValue >= 85) return 2;
  return 1;
}

/**
 * Custo financeiro ($) para evoluir +1 ponto técnico no carro na Garagem (Seção 5.2).
 */
export function getCarUpgradeCost(currentValue: number): number {
  if (currentValue < 65) return 350000;
  if (currentValue < 75) return 500000;
  if (currentValue < 85) return 750000;
  if (currentValue < 92) return 1100000;
  return 1600000;
}

/**
 * Calcula o ganho de XP de um piloto ao término de uma corrida (Seção 10).
 */
export function calculateRaceExperience(params: {
  gridPosition: number;
  finishPosition: number;
  status: "FINISHED" | "DNF_CRASH" | "DNF_MECHANICAL" | "DSQ";
  isFastestLap: boolean;
  mistakesCount: number;
}): ExperienceGainBreakdown {
  if (params.status === "DSQ") {
    return {
      participation: 0,
      completion: 0,
      finishPositionBonus: 0,
      podiumBonus: 0,
      winBonus: 0,
      poleBonus: 0,
      fastestLapBonus: 0,
      positionsGainedBonus: 0,
      cleanRaceBonus: 0,
      totalXp: 0,
    };
  }

  const isFinished = params.status === "FINISHED";
  const participation = 40;
  const completion = isFinished ? 60 : 0;
  const finishPositionBonus = isFinished
    ? Math.max(0, (21 - params.finishPosition) * 8)
    : 15;
  const podiumBonus = isFinished && params.finishPosition <= 3 ? 50 : 0;
  const winBonus = isFinished && params.finishPosition === 1 ? 50 : 0;
  const poleBonus = params.gridPosition === 1 ? 30 : 0;
  const fastestLapBonus = isFinished && params.isFastestLap ? 30 : 0;
  const positionsGained = params.gridPosition - params.finishPosition;
  const positionsGainedBonus =
    isFinished && positionsGained >= 5 ? 35 : isFinished && positionsGained >= 3 ? 15 : 0;
  const cleanRaceBonus = isFinished && params.mistakesCount === 0 ? 25 : 0;

  const totalXp =
    participation +
    completion +
    finishPositionBonus +
    podiumBonus +
    winBonus +
    poleBonus +
    fastestLapBonus +
    positionsGainedBonus +
    cleanRaceBonus;

  return {
    participation,
    completion,
    finishPositionBonus,
    podiumBonus,
    winBonus,
    poleBonus,
    fastestLapBonus,
    positionsGainedBonus,
    cleanRaceBonus,
    totalXp,
  };
}

/**
 * Processa o acúmulo de XP e retorna novo nível, XP restante e pontos ganhos.
 */
export function applyExperienceGain(
  currentLevel: number,
  currentXp: number,
  xpGained: number
): {
  newLevel: number;
  newXp: number;
  levelsGained: number;
  pointsAwarded: number;
} {
  let level = currentLevel;
  let xp = currentXp + xpGained;
  let levelsGained = 0;

  while (xp >= getXpForNextLevel(level)) {
    xp -= getXpForNextLevel(level);
    level += 1;
    levelsGained += 1;
  }

  return {
    newLevel: level,
    newXp: xp,
    levelsGained,
    pointsAwarded: levelsGained * 2, // +2 pontos distribuíveis por nível
  };
}

