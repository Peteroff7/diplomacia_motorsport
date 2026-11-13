import {
  SimCircuit,
  StrategyRiskLevel,
  TeamTireStrategy,
  TireCompound,
  WeatherCondition,
} from "./types";

export const COMPOUND_PACE_DELTA_MS: Record<TireCompound, number> = {
  SOFT: -420,
  MEDIUM: 0,
  HARD: 340,
  WET: 2900,
};

export const COMPOUND_WEAR_MULT: Record<TireCompound, number> = {
  SOFT: 1.42,
  MEDIUM: 1.0,
  HARD: 0.68,
  WET: 0.85,
};

export const AVERAGE_PIT_LOSS_MS = 21200;

export interface StintEstimate {
  stint: number;
  compound: TireCompound;
  startLap: number;
  endLap: number;
  laps: number;
  wearPerLap: number;
  totalWearPercent: number;
  endingHealthPercent: number;
  hasCliffRisk: boolean;
}

export interface StrategyPlan {
  pitStopsCount: 1 | 2 | 3 | 4;
  startCompound: TireCompound;
  stintCompounds: TireCompound[];
  plannedPitLaps: number[];
  riskLevel: StrategyRiskLevel;
  justification: string;
  estimatedTotalTimeMs: number;
  formattedTotalTime: string;
  stints: StintEstimate[];
  warnings: string[];
}

export interface CircuitStrategyRecommendations {
  circuitId: string;
  circuitName: string;
  laps: number;
  weather: WeatherCondition;
  trackWearSeverity: "BAIXO" | "MÉDIO" | "ELEVADO" | "EXTREMO";
  recommended: StrategyPlan;
  conservative: StrategyPlan;
  aggressive: StrategyPlan;
}

/** Formata tempo em formato F1 legível (ex: 1h 28m 14s) */
export function formatEstimatedTime(ms: number): string {
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  return `${minutes}m ${seconds}s`;
}

/** Calcula o desgaste esperado por volta no circuito para um composto */
export function calculateWearPerLap(
  circuit: SimCircuit,
  compound: TireCompound,
  driverTireMgmt = 60,
  carTires = 60
): number {
  const baseTrackWear =
    (100 / Math.max(18, circuit.laps)) * (0.55 + circuit.tireWearRate / 115);
  const managementFactor =
    1.26 - 0.0026 * driverTireMgmt - 0.0024 * carTires;
  return baseTrackWear * COMPOUND_WEAR_MULT[compound] * managementFactor;
}

/** Avalia os trechos (stints) de uma estratégia */
export function evaluateStints(
  circuit: SimCircuit,
  stintCompounds: TireCompound[],
  plannedPitLaps: number[]
): StintEstimate[] {
  const totalLaps = circuit.laps;
  const stints: StintEstimate[] = [];

  let currentStartLap = 1;
  for (let i = 0; i < stintCompounds.length; i++) {
    const isLast = i === stintCompounds.length - 1;
    const endLap = isLast ? totalLaps : plannedPitLaps[i];
    const stintLaps = Math.max(1, endLap - currentStartLap + 1);
    const compound = stintCompounds[i];
    const wearPerLap = calculateWearPerLap(circuit, compound);
    const totalWearPercent = Math.round(stintLaps * wearPerLap * 10) / 10;
    const endingHealthPercent = Math.max(
      0,
      Math.round((100 - totalWearPercent) * 10) / 10
    );
    const hasCliffRisk = endingHealthPercent < 20;

    stints.push({
      stint: i + 1,
      compound,
      startLap: currentStartLap,
      endLap,
      laps: stintLaps,
      wearPerLap: Math.round(wearPerLap * 100) / 100,
      totalWearPercent,
      endingHealthPercent,
      hasCliffRisk,
    });

    currentStartLap = endLap + 1;
  }

  return stints;
}

/**
 * Simula fisicamente o tempo total de corrida estimado para uma dada estratégia,
 * considerando o tempo de volta base, deltas de composto, desgaste progressivo e tempo de pit lane.
 */
export function estimateStrategyTotalTime(
  circuit: SimCircuit,
  stintCompounds: TireCompound[],
  plannedPitLaps: number[],
  weather: WeatherCondition
): number {
  const totalLaps = circuit.laps;
  const isWetWeather = weather === "LIGHT_RAIN" || weather === "HEAVY_RAIN";
  let totalTimeMs = 0;

  let currentStintIdx = 0;
  let tireHealth = 100;
  let compound = stintCompounds[0] || "MEDIUM";

  for (let lap = 1; lap <= totalLaps; lap++) {
    // Verifica se há parada nesta volta
    const isPitLap = plannedPitLaps.includes(lap);
    let pitLoss = 0;

    if (isPitLap && currentStintIdx < stintCompounds.length - 1) {
      currentStintIdx += 1;
      compound = stintCompounds[currentStintIdx];
      tireHealth = 100;
      pitLoss = AVERAGE_PIT_LOSS_MS;
    }

    // Impacto do composto
    const compoundDelta = COMPOUND_PACE_DELTA_MS[compound];

    // Desgaste físico na volta
    const wearLossMs =
      tireHealth >= 45
        ? (100 - tireHealth) * 14
        : tireHealth >= 25
        ? 770 + (45 - tireHealth) * 42
        : 1610 + (25 - tireHealth) * 95;

    // Penalidade severa se atingir o cliff (< 20%)
    const cliffLossMs =
      tireHealth < 20 ? (20 - tireHealth) * 180 : 0;

    // Descompasso de pneu em chuva/pista seca
    let weatherPenaltyMs = 0;
    if (isWetWeather && compound !== "WET") {
      weatherPenaltyMs = 4500;
    } else if (!isWetWeather && compound === "WET") {
      weatherPenaltyMs = 3100;
    }

    // Ganho de combustível (-28ms/volta)
    const fuelGainMs = lap * 28;

    const lapTime = Math.max(
      42000,
      circuit.baseLapTimeMs +
        compoundDelta +
        wearLossMs +
        cliffLossMs +
        weatherPenaltyMs -
        fuelGainMs +
        pitLoss
    );

    totalTimeMs += lapTime;

    // Consumo do pneu
    const wearThisLap = calculateWearPerLap(circuit, compound);
    tireHealth = Math.max(0, tireHealth - wearThisLap);
  }

  return Math.round(totalTimeMs);
}

/** Classifica o nível de risco de uma estratégia e aponta advertências */
export function classifyStrategy(
  circuit: SimCircuit,
  pitStopsCount: 1 | 2 | 3 | 4,
  stintCompounds: TireCompound[],
  plannedPitLaps: number[],
  weather: WeatherCondition
): { riskLevel: StrategyRiskLevel; warnings: string[] } {
  const stints = evaluateStints(circuit, stintCompounds, plannedPitLaps);
  const warnings: string[] = [];
  const isWet = weather === "LIGHT_RAIN" || weather === "HEAVY_RAIN";

  // Verificação de pneus para o clima
  if (isWet) {
    const nonWet = stintCompounds.some((c) => c !== "WET");
    if (nonWet) {
      warnings.push(
        "Atenção: A corrida está sob regime de chuva. Utilizar compostos slicks causará grande perda de aderência e alto risco de acidente."
      );
    }
  } else {
    const hasWet = stintCompounds.some((c) => c === "WET");
    if (hasWet) {
      warnings.push(
        "Atenção: A pista está seca. O composto de chuva (WET) sofrerá superaquecimento e perda severa de rendimento."
      );
    }
  }

  // Verifica desgaste nos stints
  let hasCriticalCliff = false;
  let hasModerateWearRisk = false;

  stints.forEach((stint) => {
    if (stint.endingHealthPercent < 15) {
      hasCriticalCliff = true;
      warnings.push(
        `Stint ${stint.stint} (${stint.compound}): Desgaste crítico (${stint.endingHealthPercent}% restante na volta ${stint.endLap}). Alto risco de colapso de ritmo ou parada emergencial forçada.`
      );
    } else if (stint.endingHealthPercent < 25) {
      hasModerateWearRisk = true;
      warnings.push(
        `Stint ${stint.stint} (${stint.compound}): Pneus entrarão na zona de perda acentuada de ritmo (abaixo de 25% de vida).`
      );
    }
  });

  let riskLevel: StrategyRiskLevel = "recomendada";

  if (hasCriticalCliff || pitStopsCount === 1) {
    riskLevel = "arriscada";
  } else if (
    pitStopsCount === 2 &&
    !hasCriticalCliff &&
    !hasModerateWearRisk
  ) {
    riskLevel = "conservadora";
  } else if (pitStopsCount === 3) {
    riskLevel = hasCriticalCliff ? "arriscada" : "recomendada";
  } else if (pitStopsCount === 4) {
    riskLevel = hasCriticalCliff ? "arriscada" : "recomendada";
  }

  return { riskLevel, warnings };
}

/**
 * Constrói o plano de estratégia completo com estimativas
 */
export function buildStrategyPlan(
  circuit: SimCircuit,
  pitStopsCount: 1 | 2 | 3 | 4,
  stintCompounds: TireCompound[],
  plannedPitLaps: number[],
  weather: WeatherCondition,
  customJustification?: string
): StrategyPlan {
  const stints = evaluateStints(circuit, stintCompounds, plannedPitLaps);
  const { riskLevel, warnings } = classifyStrategy(
    circuit,
    pitStopsCount,
    stintCompounds,
    plannedPitLaps,
    weather
  );
  const estimatedTotalTimeMs = estimateStrategyTotalTime(
    circuit,
    stintCompounds,
    plannedPitLaps,
    weather
  );

  let justification = customJustification ?? "";
  if (!justification) {
    if (pitStopsCount === 3) {
      justification = `Estratégia de 3 paradas recomendada pela Direção Técnica para ${circuit.name}: equilibra stints de alta velocidade com gerenciamento seguro da degradação dos pneus.`;
    } else if (pitStopsCount <= 2) {
      justification = `Estratégia conservadora: prioriza menos tempo perdido no pit lane (${pitStopsCount} parada${pitStopsCount > 1 ? "s" : ""}), exigindo pilotagem controlada para preservar a vida útil dos compostos.`;
    } else {
      justification = `Estratégia agressiva de 4 paradas: utiliza compostos mais rápidos em stints curtos de ritmo máximo, compensando o tempo adicional nos boxes com tempos de volta velozes.`;
    }
  }

  return {
    pitStopsCount,
    startCompound: stintCompounds[0],
    stintCompounds,
    plannedPitLaps,
    riskLevel,
    justification,
    estimatedTotalTimeMs,
    formattedTotalTime: formatEstimatedTime(estimatedTotalTimeMs),
    stints,
    warnings,
  };
}

/**
 * Gera recomendações estratégicas automáticas por circuito (Seção 11)
 */
export function generateCircuitRecommendations(
  circuit: SimCircuit,
  weather: WeatherCondition
): CircuitStrategyRecommendations {
  const totalLaps = circuit.laps;
  const isWet = weather === "LIGHT_RAIN" || weather === "HEAVY_RAIN";

  const wearSeverity =
    circuit.tireWearRate >= 75
      ? "EXTREMO"
      : circuit.tireWearRate >= 60
      ? "ELEVADO"
      : circuit.tireWearRate >= 45
      ? "MÉDIO"
      : "BAIXO";

  // 1. ESTRATÉGIA RECOMENDADA (Referência Oficial da DPM: 3 paradas)
  let recCompounds: TireCompound[];
  let recPitLaps: number[];

  if (isWet) {
    recCompounds = ["WET", "WET", "WET", "WET"];
    recPitLaps = [
      Math.round(totalLaps * 0.25),
      Math.round(totalLaps * 0.5),
      Math.round(totalLaps * 0.75),
    ];
  } else if (circuit.tireWearRate >= 60) {
    // Circuito abrasivo: Medium na largada, stints centrais com Hard e final com Soft
    recCompounds = ["MEDIUM", "HARD", "MEDIUM", "SOFT"];
    recPitLaps = [
      Math.round(totalLaps * 0.24),
      Math.round(totalLaps * 0.52),
      Math.round(totalLaps * 0.76),
    ];
  } else {
    // Circuito de desgaste moderado
    recCompounds = ["SOFT", "MEDIUM", "HARD", "SOFT"];
    recPitLaps = [
      Math.round(totalLaps * 0.22),
      Math.round(totalLaps * 0.48),
      Math.round(totalLaps * 0.74),
    ];
  }

  const recommendedJustification = isWet
    ? `Pista molhada em ${circuit.name}: estratégia recomendada de 3 paradas mantendo pneus de chuva (WET) com janelas regulares para evitar aquaplanagem e perda de drenagem.`
    : `Circuito ${circuit.name} com desgaste ${wearSeverity.toLowerCase()} (${circuit.tireWearRate}/100): a estratégia padrão de 3 paradas (4 stints) garante equilíbrio ideal entre tempo de pit lane e pneus sempre operando em janela ótima de aderência.`;

  const recommended = buildStrategyPlan(
    circuit,
    3,
    recCompounds,
    recPitLaps,
    weather,
    recommendedJustification
  );

  // 2. ESTRATÉGIA CONSERVADORA (2 paradas)
  let consCompounds: TireCompound[];
  let consPitLaps: number[];

  if (isWet) {
    consCompounds = ["WET", "WET", "WET"];
    consPitLaps = [
      Math.round(totalLaps * 0.35),
      Math.round(totalLaps * 0.68),
    ];
  } else {
    consCompounds = ["HARD", "HARD", "MEDIUM"];
    consPitLaps = [
      Math.round(totalLaps * 0.35),
      Math.round(totalLaps * 0.68),
    ];
  }

  const conservativeJustification = `Alternativa conservadora de 2 paradas: economiza ~21.2s de pit lane ao realizar uma parada a menos, utilizando compostos de alta resistência. Exige alto gerenciamento do piloto nas voltas finais de cada stint.`;

  const conservative = buildStrategyPlan(
    circuit,
    2,
    consCompounds,
    consPitLaps,
    weather,
    conservativeJustification
  );

  // 3. ESTRATÉGIA AGRESSIVA (4 paradas ou uso intenso de Macios)
  let aggCompounds: TireCompound[];
  let aggPitLaps: number[];

  if (isWet) {
    aggCompounds = ["WET", "WET", "WET", "WET", "WET"];
    aggPitLaps = [
      Math.round(totalLaps * 0.2),
      Math.round(totalLaps * 0.4),
      Math.round(totalLaps * 0.6),
      Math.round(totalLaps * 0.8),
    ];
  } else {
    aggCompounds = ["SOFT", "SOFT", "MEDIUM", "SOFT", "SOFT"];
    aggPitLaps = [
      Math.round(totalLaps * 0.18),
      Math.round(totalLaps * 0.38),
      Math.round(totalLaps * 0.58),
      Math.round(totalLaps * 0.78),
    ];
  }

  const aggressiveJustification = `Alternativa agressiva de 4 paradas: explora ao máximo os pneus Macios (-0.42s/volta) em stints curtos e velozes. Requer ritmo de classificação constante para compensar o tempo extra nos boxes.`;

  const aggressive = buildStrategyPlan(
    circuit,
    4,
    aggCompounds,
    aggPitLaps,
    weather,
    aggressiveJustification
  );

  return {
    circuitId: circuit.id,
    circuitName: circuit.name,
    laps: totalLaps,
    weather,
    trackWearSeverity: wearSeverity,
    recommended,
    conservative,
    aggressive,
  };
}

