import {
  SimCircuit,
  StrategyRiskLevel,
  TeamTireStrategy,
  TireCompound,
  WeatherCondition,
} from "./types";
import {
  calculatePitStopLossMs,
  canAccessLapTimeEstimate,
  BASE_PIT_LANE_TRANSIT_MS,
  BASE_STATIONARY_SERVICE_MS,
} from "./team-progression";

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

export const AVERAGE_PIT_LOSS_MS = 21600;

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
  estimatedAvgLapTimeMs?: number | null;
  formattedAvgLapTime?: string | null;
  stints: StintEstimate[];
  warnings: string[];
}

export interface CircuitStrategyRecommendations {
  circuitId: string;
  circuitName: string;
  laps: number;
  weather: WeatherCondition;
  trackWearSeverity: "BAIXO" | "MÉDIO" | "ELEVADO" | "EXTREMO";
  teamLevel?: number;
  mechanicsLevel?: number;
  pitStopDurationSeconds?: number;
  hasUnlockedLapTimeEstimate?: boolean;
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

/** Formata tempo médio de volta em formato F1 (ex: 1m 12.350s ou 72.350s) */
export function formatEstimatedLapTime(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  const seconds = ((ms % 60000) / 1000).toFixed(3);
  if (minutes > 0) {
    return `${minutes}m ${seconds.padStart(6, "0")}s`;
  }
  return `${seconds}s`;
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
 * considerando o tempo de volta base, deltas de composto, desgaste progressivo e tempo de pit lane ajustado.
 */
export function estimateStrategyTotalTime(
  circuit: SimCircuit,
  stintCompounds: TireCompound[],
  plannedPitLaps: number[],
  weather: WeatherCondition,
  pitLossMs: number = AVERAGE_PIT_LOSS_MS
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
      pitLoss = pitLossMs;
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
  customJustification?: string,
  pitLossMs: number = AVERAGE_PIT_LOSS_MS,
  teamLevel: number = 1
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
    weather,
    pitLossMs
  );

  const avgLapTimeMs = Math.round(
    estimatedTotalTimeMs / Math.max(1, circuit.laps)
  );
  const hasUnlockedLapTime = canAccessLapTimeEstimate(teamLevel);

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
    estimatedAvgLapTimeMs: hasUnlockedLapTime ? avgLapTimeMs : null,
    formattedAvgLapTime: hasUnlockedLapTime
      ? formatEstimatedLapTime(avgLapTimeMs)
      : null,
    stints,
    warnings,
  };
}

/**
 * Distribui as voltas dos trechos dinamicamente com base na durabilidade física de cada composto
 */
export function allocateStintLaps(
  totalLaps: number,
  compounds: TireCompound[]
): number[] {
  const S = compounds.length - 1;
  if (S <= 0) return [];

  // Durabilidade relativa: inversamente proporcional ao multiplicador de desgaste do composto
  const durabilities = compounds.map((c) => 1 / (COMPOUND_WEAR_MULT[c] || 1.0));
  const totalDurability = durabilities.reduce((sum, d) => sum + d, 0);

  const lapsPerStint = durabilities.map((d) =>
    Math.max(3, Math.round((totalLaps * d) / totalDurability))
  );

  // Ajusta discrepâncias de arredondamento no stint de maior capacidade
  let sumLaps = lapsPerStint.reduce((a, b) => a + b, 0);
  let diff = totalLaps - sumLaps;

  let maxIdx = 0;
  for (let i = 1; i < lapsPerStint.length; i++) {
    if (lapsPerStint[i] > lapsPerStint[maxIdx]) maxIdx = i;
  }
  lapsPerStint[maxIdx] += diff;

  // Garante que nenhum trecho tenha menos de 3 voltas
  for (let i = 0; i < lapsPerStint.length; i++) {
    if (lapsPerStint[i] < 3) {
      const need = 3 - lapsPerStint[i];
      lapsPerStint[i] = 3;
      lapsPerStint[maxIdx] -= need;
    }
  }

  // Gera paradas cumulativas
  const plannedPitLaps: number[] = [];
  let currentLap = 0;
  for (let i = 0; i < S; i++) {
    currentLap += lapsPerStint[i];
    plannedPitLaps.push(currentLap);
  }

  return plannedPitLaps;
}

/**
 * Gera recomendações estratégicas dinamicamente de acordo com as características da corrida:
 * distância, número de voltas, desgaste esperado, compostos disponíveis, tempo de pit lane (~20.2s a ~21.6s) e clima.
 *
 * Integração com Níveis da Escuderia (Seções 2, 3 e 4):
 * - mechanicsLevel: ajusta fisicamente a duração do pit stop (~21.6s no Nv.1 até ~20.25s no Nv.10).
 * - teamLevel: se < 5, omite estritamente a estimativa de tempo médio por volta.
 */
export function generateCircuitRecommendations(
  circuit: SimCircuit,
  weather: WeatherCondition,
  mechanicsLevel: number = 1,
  teamLevel: number = 1
): CircuitStrategyRecommendations {
  const totalLaps = circuit.laps;
  const isWet = weather === "LIGHT_RAIN" || weather === "HEAVY_RAIN";
  const wearRate = circuit.tireWearRate;

  // Tempo de pit stop efetivo correspondente ao nível dos mecânicos da escuderia
  const teamPitLossMs = calculatePitStopLossMs(mechanicsLevel);
  const pitLossSec = (teamPitLossMs / 1000).toFixed(1);

  const wearSeverity =
    wearRate >= 75
      ? "EXTREMO"
      : wearRate >= 60
      ? "ELEVADO"
      : wearRate >= 45
      ? "MÉDIO"
      : "BAIXO";

  // Otimizador dinâmico para uma quantidade de paradas
  function getBestPlanForStops(stops: 1 | 2 | 3 | 4): {
    plan: StrategyPlan;
    minHealth: number;
  } {
    let candidateSequences: TireCompound[][];

    if (isWet) {
      const wetSequence: TireCompound[] = Array(stops + 1).fill("WET");
      candidateSequences = [wetSequence];
    } else {
      if (stops === 1) {
        candidateSequences = [
          ["MEDIUM", "HARD"],
          ["HARD", "MEDIUM"],
          ["SOFT", "HARD"],
          ["HARD", "SOFT"],
          ["HARD", "HARD"],
          ["MEDIUM", "MEDIUM"],
        ];
      } else if (stops === 2) {
        if (wearRate >= 65) {
          candidateSequences = [
            ["HARD", "HARD", "MEDIUM"],
            ["MEDIUM", "HARD", "HARD"],
            ["HARD", "MEDIUM", "HARD"],
            ["MEDIUM", "HARD", "MEDIUM"],
          ];
        } else {
          candidateSequences = [
            ["MEDIUM", "HARD", "MEDIUM"],
            ["SOFT", "HARD", "MEDIUM"],
            ["MEDIUM", "MEDIUM", "HARD"],
            ["HARD", "MEDIUM", "SOFT"],
            ["SOFT", "MEDIUM", "HARD"],
          ];
        }
      } else if (stops === 3) {
        if (wearRate >= 65) {
          candidateSequences = [
            ["MEDIUM", "HARD", "MEDIUM", "SOFT"],
            ["HARD", "MEDIUM", "HARD", "SOFT"],
            ["MEDIUM", "HARD", "HARD", "MEDIUM"],
            ["SOFT", "HARD", "MEDIUM", "SOFT"],
          ];
        } else {
          candidateSequences = [
            ["SOFT", "MEDIUM", "HARD", "SOFT"],
            ["MEDIUM", "HARD", "MEDIUM", "SOFT"],
            ["SOFT", "MEDIUM", "MEDIUM", "SOFT"],
            ["SOFT", "HARD", "SOFT", "SOFT"],
          ];
        }
      } else {
        // 4 paradas
        if (wearRate >= 65) {
          candidateSequences = [
            ["SOFT", "MEDIUM", "HARD", "MEDIUM", "SOFT"],
            ["MEDIUM", "HARD", "MEDIUM", "SOFT", "SOFT"],
            ["SOFT", "MEDIUM", "MEDIUM", "SOFT", "SOFT"],
          ];
        } else {
          candidateSequences = [
            ["SOFT", "SOFT", "MEDIUM", "SOFT", "SOFT"],
            ["SOFT", "MEDIUM", "SOFT", "SOFT", "SOFT"],
            ["MEDIUM", "SOFT", "SOFT", "SOFT", "SOFT"],
          ];
        }
      }
    }

    let bestCandidateScore = Infinity;
    let bestCandidateCompounds: TireCompound[] = candidateSequences[0];
    let bestCandidatePitLaps: number[] = [];

    for (const comps of candidateSequences) {
      const pitLaps = allocateStintLaps(totalLaps, comps);
      const estimatedTime = estimateStrategyTotalTime(
        circuit,
        comps,
        pitLaps,
        weather,
        teamPitLossMs
      );

      // Penalidade física se algum stint atingir cliff perigoso (< 20% de saúde restante)
      const stints = evaluateStints(circuit, comps, pitLaps);
      const minHealth = Math.min(...stints.map((s) => s.endingHealthPercent));
      const penalty = minHealth < 20 ? (20 - minHealth) * 25000 : 0;
      const score = estimatedTime + penalty;

      if (score < bestCandidateScore) {
        bestCandidateScore = score;
        bestCandidateCompounds = comps;
        bestCandidatePitLaps = pitLaps;
      }
    }

    const planStints = evaluateStints(
      circuit,
      bestCandidateCompounds,
      bestCandidatePitLaps
    );
    const minH = Math.min(...planStints.map((s) => s.endingHealthPercent));
    const estimatedTotalTimeMs = estimateStrategyTotalTime(
      circuit,
      bestCandidateCompounds,
      bestCandidatePitLaps,
      weather,
      teamPitLossMs
    );

    const avgLapMs = Math.round(
      estimatedTotalTimeMs / Math.max(1, circuit.laps)
    );
    const hasUnlocked = canAccessLapTimeEstimate(teamLevel);

    return {
      plan: {
        pitStopsCount: stops,
        startCompound: bestCandidateCompounds[0],
        stintCompounds: bestCandidateCompounds,
        plannedPitLaps: bestCandidatePitLaps,
        riskLevel:
          stops === 1 || minH < 20
            ? "arriscada"
            : stops === 2
            ? "conservadora"
            : "recomendada",
        justification: "",
        estimatedTotalTimeMs,
        formattedTotalTime: formatEstimatedTime(estimatedTotalTimeMs),
        estimatedAvgLapTimeMs: hasUnlocked ? avgLapMs : null,
        formattedAvgLapTime: hasUnlocked
          ? formatEstimatedLapTime(avgLapMs)
          : null,
        stints: planStints,
        warnings: [],
      },
      minHealth: minH,
    };
  }

  // Gera planos otimizados especificamente para as métricas da pista
  const opt1 = getBestPlanForStops(1);
  const opt2 = getBestPlanForStops(2);
  const opt3 = getBestPlanForStops(3);
  const opt4 = getBestPlanForStops(4);

  // Determina as 3 vertentes de acordo com extensão, severidade e degradação física
  let recommendedStops: 1 | 2 | 3 | 4 = 3;
  let conservativeStops: 1 | 2 | 3 | 4 = 2;
  let aggressiveStops: 1 | 2 | 3 | 4 = 4;

  if (wearRate < 42 && totalLaps <= 32) {
    // Prova curta e baixo desgaste: 2 paradas se torna a recomendação ideal
    if (
      opt2.plan.estimatedTotalTimeMs <= opt3.plan.estimatedTotalTimeMs &&
      opt2.minHealth >= 35
    ) {
      recommendedStops = 2;
      conservativeStops = 1;
      aggressiveStops = 3;
    }
  } else if (wearRate >= 76) {
    // Desgaste extremo: 3 paradas é o mínimo seguro, 4 paradas vira agressiva
    recommendedStops = 3;
    conservativeStops = 2;
    aggressiveStops = 4;
  }

  const plansMap: Record<1 | 2 | 3 | 4, { plan: StrategyPlan; minHealth: number }> = {
    1: opt1,
    2: opt2,
    3: opt3,
    4: opt4,
  };

  const recRaw = plansMap[recommendedStops];
  const consRaw = plansMap[conservativeStops];
  const aggRaw = plansMap[aggressiveStops];

  const recommendedPlan: StrategyPlan = {
    ...recRaw.plan,
    riskLevel: "recomendada",
    justification: isWet
      ? `Pista molhada em ${circuit.name}: estratégia calculada de ${recRaw.plan.pitStopsCount} paradas com compostos de chuva (WET), sincronizada para drenagem máxima e prevenção de aquaplanagem.`
      : `Recomendação técnica calculada para ${circuit.name} (${circuit.laps} voltas, desgaste ${wearSeverity.toLowerCase()} de ${wearRate}/100, pit stop ~${pitLossSec}s): ${recRaw.plan.pitStopsCount} paradas (${recRaw.plan.formattedTotalTime}). Janelas ajustadas à durabilidade física dos compostos para manter o carro em aderência ótima sem risco de colapso de pneus.`,
  };

  const conservativePlan: StrategyPlan = {
    ...consRaw.plan,
    riskLevel: "conservadora",
    justification: isWet
      ? `Alternativa conservadora de ${consRaw.plan.pitStopsCount} paradas em pista molhada: prioriza posição de pista reduzindo tempo de pit lane (~${pitLossSec}s).`
      : `Alternativa conservadora calculada de ${consRaw.plan.pitStopsCount} parada${consRaw.plan.pitStopsCount > 1 ? "s" : ""} (${consRaw.plan.formattedTotalTime}): economiza tempo nos boxes priorizando compostos de alta resistência. Exige controle de desgaste pelo piloto (${consRaw.minHealth.toFixed(1)}% de saúde estimada no stint mais exigente).`,
  };

  const aggressivePlan: StrategyPlan = {
    ...aggRaw.plan,
    riskLevel: "arriscada",
    justification: isWet
      ? `Alternativa agressiva de ${aggRaw.plan.pitStopsCount} paradas: mais trocas para manter pneus WET sempre novos e com máxima profundidade de sulco.`
      : `Alternativa agressiva calculada de ${aggRaw.plan.pitStopsCount} paradas (${aggRaw.plan.formattedTotalTime}): explora compostos mais macios em trechos curtos de ritmo de classificação. Requer ritmo em ar limpo para compensar as paradas adicionais.`,
  };

  return {
    circuitId: circuit.id,
    circuitName: circuit.name,
    laps: totalLaps,
    weather,
    trackWearSeverity: wearSeverity,
    teamLevel,
    mechanicsLevel,
    pitStopDurationSeconds: parseFloat(pitLossSec),
    hasUnlockedLapTimeEstimate: canAccessLapTimeEstimate(teamLevel),
    recommended: recommendedPlan,
    conservative: conservativePlan,
    aggressive: aggressivePlan,
  };
}

