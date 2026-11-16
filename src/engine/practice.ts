import { SeededRandom } from "./prng";
import { getXpForNextLevel } from "./progression";
import { computeCarTrackPerformance } from "./simulator";
import {
  SimCar,
  SimCircuit,
  SimDriverAttributes,
  TireCompound,
  WeatherCondition,
} from "./types";

export const PRACTICE_SESSION_COST = 10000;
export const MAX_PRACTICE_SESSIONS_PER_RACE = 2;
export const PRACTICE_LAPS_COUNT = 6;

export type PracticeFocusArea =
  | "BALANCED"
  | "QUALY_PACE"
  | "RACE_PACE"
  | "TIRE_TEST";

export interface PracticeLapTelemetry {
  lap: number;
  lapTimeMs: number;
  sector1Ms: number;
  sector2Ms: number;
  sector3Ms: number;
  compound: TireCompound;
  cleanLap: boolean;
  note: string;
}

export interface PracticeSimulationParams {
  driver: {
    id: string;
    name: string;
    level: number;
    xp: number;
    attributes: SimDriverAttributes;
  };
  car: SimCar;
  circuit: SimCircuit;
  weather: WeatherCondition;
  focusArea: PracticeFocusArea;
  seed: string;
  previousCompletedSessionLevelUp: boolean;
}

export interface PracticeSimulationResult {
  bestLapTimeMs: number;
  consistencyScore: number;
  performanceRating: number;
  lapsCompleted: number;
  telemetry: PracticeLapTelemetry[];
  xpEarned: number;
  levelBefore: number;
  levelAfter: number;
  newXp: number;
  pointsAwarded: number;
  levelUpOccurred: boolean;
  levelCapApplied: boolean;
  engineerSummary: string;
}

const COMPOUND_PACE_OFFSET_MS: Record<TireCompound, number> = {
  SOFT: -420,
  MEDIUM: 0,
  HARD: 460,
  WET: 1850,
};

function resolvePracticeWeightsAndCompound(
  focusArea: PracticeFocusArea,
  attrs: SimDriverAttributes,
  weather: WeatherCondition
): {
  weightedSkill: number;
  compound: TireCompound;
  focusLabel: string;
} {
  const isWet = weather === "LIGHT_RAIN" || weather === "HEAVY_RAIN";

  switch (focusArea) {
    case "QUALY_PACE":
      return {
        weightedSkill: attrs.speed * 0.7 + attrs.control * 0.3,
        compound: isWet ? "WET" : "SOFT",
        focusLabel: "Ritmo de Classificação",
      };
    case "RACE_PACE":
      return {
        weightedSkill: attrs.consistency * 0.5 + attrs.speed * 0.5,
        compound: isWet ? "WET" : "MEDIUM",
        focusLabel: "Ritmo de Corrida",
      };
    case "TIRE_TEST":
      return {
        weightedSkill: attrs.tireManagement * 0.5 + attrs.control * 0.5,
        compound: isWet ? "WET" : "HARD",
        focusLabel: "Conservação de Pneus",
      };
    case "BALANCED":
    default:
      return {
        weightedSkill:
          (attrs.speed +
            attrs.control +
            attrs.consistency +
            attrs.tireManagement) /
          4,
        compound: isWet ? "WET" : "MEDIUM",
        focusLabel: "Setup Equilibrado",
      };
  }
}

export function simulatePracticeSession(
  params: PracticeSimulationParams
): PracticeSimulationResult {
  const {
    driver,
    car,
    circuit,
    weather,
    focusArea,
    seed,
    previousCompletedSessionLevelUp,
  } = params;

  const rng = new SeededRandom(seed);
  const isWet = weather === "LIGHT_RAIN" || weather === "HEAVY_RAIN";
  const attrs = driver.attributes;

  const { weightedSkill, compound, focusLabel } =
    resolvePracticeWeightsAndCompound(focusArea, attrs, weather);

  const carTrackPerf = computeCarTrackPerformance(car, circuit);
  const carDeltaMs = (carTrackPerf - 60) * 24;
  const driverDeltaMs = (weightedSkill - 60) * 20;

  const wetPenaltyMs =
    weather === "HEAVY_RAIN"
      ? 6800 - (attrs.control - 60) * 14
      : weather === "LIGHT_RAIN"
      ? 3400 - (attrs.control - 60) * 9
      : 0;

  const theoreticalReferenceMs = Math.max(
    43000,
    circuit.baseLapTimeMs -
      carDeltaMs -
      driverDeltaMs +
      COMPOUND_PACE_OFFSET_MS[compound] +
      wetPenaltyMs
  );

  const telemetry: PracticeLapTelemetry[] = [];
  const lapStdDevMs = Math.max(45, 235 * (1 - attrs.consistency / 138));
  const mistakeProb = Math.max(
    0.03,
    (isWet ? 0.16 : 0.08) * (1 - attrs.control / 135)
  );

  let bestLapTimeMs = Number.MAX_SAFE_INTEGER;
  let cleanLapsCount = 0;

  for (let lap = 1; lap <= PRACTICE_LAPS_COUNT; lap++) {
    // Evolução progressiva da pista e aquecimento dos pneus ao longo do stint
    const trackEvolutionGainMs = (lap - 1) * 65;
    const noiseMs = rng.normal(0, lapStdDevMs);
    const hasMistake = lap > 1 && rng.next() < mistakeProb;
    const mistakePenaltyMs = hasMistake ? rng.int(420, 1280) : 0;

    // Volta 1 tem aquecimento de pneus ligeiramente mais lento
    const outlapOffsetMs = lap === 1 ? 650 : 0;

    const lapTimeMs = Math.max(
      42500,
      Math.round(
        theoreticalReferenceMs -
          trackEvolutionGainMs +
          outlapOffsetMs +
          noiseMs +
          mistakePenaltyMs
      )
    );

    const s1 = Math.round(lapTimeMs * 0.31 + rng.int(-30, 30));
    const s2 = Math.round(lapTimeMs * 0.38 + rng.int(-35, 35));
    const s3 = lapTimeMs - s1 - s2;

    const cleanLap = !hasMistake;
    if (cleanLap) {
      cleanLapsCount += 1;
    }

    let note = "Volta limpa e telemetria estável.";
    if (lap === 1) {
      note = "Volta de instalação e aquecimento gradual dos pneus.";
    } else if (hasMistake) {
      note = rng.pick([
        "Pequena travada na freada da curva principal.",
        "Traseira escapou na saída do setor intermediário.",
        "Passagem agressiva na zebra comprometeu o S3.",
      ]);
    } else if (lapTimeMs < bestLapTimeMs) {
      note = "Melhor parcial do stint com ótima leitura de traçado.";
    }

    if (lapTimeMs < bestLapTimeMs) {
      bestLapTimeMs = lapTimeMs;
    }

    telemetry.push({
      lap,
      lapTimeMs,
      sector1Ms: s1,
      sector2Ms: s2,
      sector3Ms: s3,
      compound,
      cleanLap,
      note,
    });
  }

  // Cálculo de consistência (0-100) baseado no desvio padrão das voltas limpas/válidas
  const meanLap =
    telemetry.reduce((acc, item) => acc + item.lapTimeMs, 0) /
    telemetry.length;
  const variance =
    telemetry.reduce(
      (acc, item) => acc + Math.pow(item.lapTimeMs - meanLap, 2),
      0
    ) / telemetry.length;
  const stdDev = Math.sqrt(variance);
  const consistencyScore = Math.max(
    45,
    Math.min(99, Math.round(100 - stdDev / 28))
  );

  // Cálculo da nota de desempenho (0-100): combina ritmo, voltas limpas e consistência
  const cleanRatioScore = (cleanLapsCount / PRACTICE_LAPS_COUNT) * 100;
  const paceBonusScore = Math.max(
    40,
    Math.min(100, Math.round(55 + (weightedSkill - 55) * 0.65 + (carTrackPerf - 60) * 0.35))
  );
  const performanceRating = Math.max(
    35,
    Math.min(
      99,
      Math.round(
        paceBonusScore * 0.45 +
          consistencyScore * 0.3 +
          cleanRatioScore * 0.25
      )
    )
  );

  // Ganho de XP proporcional ao desempenho (38% a 58% da barra atual por treino)
  const levelBefore = driver.level;
  const nextLevelXp = getXpForNextLevel(levelBefore);
  const xpFraction = 0.38 + (performanceRating / 100) * 0.2;
  const rawXp = Math.max(60, Math.round(nextLevelXp * xpFraction));

  let xpEarned = rawXp;
  let newLevel = levelBefore;
  let newXp = driver.xp + rawXp;
  let pointsAwarded = 0;
  let levelUpOccurred = false;
  let levelCapApplied = false;

  if (previousCompletedSessionLevelUp) {
    // Regra: o piloto pode evoluir até 1 nível a cada 2 treinos.
    // Como o treino anterior já gerou evolução de nível, trava antes do próximo level up.
    if (newXp >= nextLevelXp) {
      const cappedXp = Math.max(driver.xp, nextLevelXp - 1);
      xpEarned = Math.max(0, cappedXp - driver.xp);
      newXp = cappedXp;
      levelCapApplied = true;
    }
  } else if (newXp >= nextLevelXp) {
    // Permite subir no máximo 1 nível neste treino
    newLevel = levelBefore + 1;
    const overflowXp = newXp - nextLevelXp;
    const maxNextXp = getXpForNextLevel(newLevel) - 1;
    newXp = Math.min(overflowXp, maxNextXp);
    pointsAwarded = 2; // +2 pontos distribuíveis por nível (padrão do jogo)
    levelUpOccurred = true;
  }

  const engineerSummary =
    performanceRating >= 85
      ? `Programa "${focusLabel}" concluído com excelência! Ritmo forte e telemetria precisa.`
      : performanceRating >= 68
      ? `Programa "${focusLabel}" consistente. Bons dados coletados para a classificação.`
      : `Programa "${focusLabel}" concluído com oscilações. Ajustes finos recomendados antes do quali.`;

  return {
    bestLapTimeMs,
    consistencyScore,
    performanceRating,
    lapsCompleted: PRACTICE_LAPS_COUNT,
    telemetry,
    xpEarned,
    levelBefore,
    levelAfter: newLevel,
    newXp,
    pointsAwarded,
    levelUpOccurred,
    levelCapApplied,
    engineerSummary,
  };
}

