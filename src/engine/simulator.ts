import {
  calculateRaceExperience,
  getPointsForPosition,
} from "./progression";
import { calculatePitStopLossMs } from "./team-progression";
import { SeededRandom } from "./prng";
import {
  LapDriverSnapshot,
  LapSnapshot,
  QualifyingEntry,
  RaceSimulationInput,
  RaceSimulationOutput,
  SimCar,
  SimCircuit,
  SimDriver,
  SimEvent,
  SimResultEntry,
  TireCompound,
  WeatherCondition,
} from "./types";

/** Calcula a nota ponderada do carro para as exigências do circuito (0-100) */
export function computeCarTrackPerformance(
  car: SimCar,
  circuit: SimCircuit
): number {
  const wAero = circuit.weightAero ?? 0.25;
  const wEngine = circuit.weightEngine ?? 0.25;
  const wTires = circuit.weightTires ?? 0.25;
  const wChassis = circuit.weightChassis ?? 0.25;
  const totalW = wAero + wEngine + wTires + wChassis || 1;
  return (
    (car.aerodynamics * wAero +
      car.engine * wEngine +
      car.tires * wTires +
      car.chassis * wChassis) /
    totalW
  );
}

/** Formata milissegundos para padrão de cronometragem F1 (ex: 1:12.458) */
export function formatLapTime(ms: number): string {
  if (!ms || ms <= 0) return "--:--.---";
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const millis = Math.floor(ms % 1000);
  const secStr = seconds < 10 ? `0${seconds}` : `${seconds}`;
  const msStr =
    millis < 10 ? `00${millis}` : millis < 100 ? `0${millis}` : `${millis}`;
  return minutes > 0 ? `${minutes}:${secStr}.${msStr}` : `${seconds}.${msStr}s`;
}

/** Formata tempo total de corrida (ex: 1:28:14.302) */
export function formatTotalRaceTime(ms: number): string {
  if (!ms || ms <= 0) return "--:--:--.---";
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const millis = Math.floor(ms % 1000);
  const minStr = minutes < 10 ? `0${minutes}` : `${minutes}`;
  const secStr = seconds < 10 ? `0${seconds}` : `${seconds}`;
  const msStr =
    millis < 10 ? `00${millis}` : millis < 100 ? `0${millis}` : `${millis}`;
  return hours > 0
    ? `${hours}:${minStr}:${secStr}.${msStr}`
    : `${minutes}:${secStr}.${msStr}`;
}

/**
 * Etapa 2 & 3: Simulação da Classificação (Qualifying) e Definição do Grid
 */
export function simulateQualifying(
  input: RaceSimulationInput
): QualifyingEntry[] {
  const rng = new SeededRandom(`${input.randomSeed}-qualy`);
  const { circuit, drivers, carsByTeamId, weather } = input;
  const isWet = weather === "LIGHT_RAIN" || weather === "HEAVY_RAIN";

  const entries: QualifyingEntry[] = drivers.map((driver) => {
    const car: SimCar = carsByTeamId[driver.teamId] ?? {
      teamId: driver.teamId,
      modelName: "STD-01",
      aerodynamics: 60,
      engine: 60,
      tires: 60,
      chassis: 60,
      overall: 60,
    };

    const carTrackPerf = computeCarTrackPerformance(car, circuit);
    // Impacto do carro: até ~2300ms entre carro nota 0 e nota 100
    const carDeltaMs = (carTrackPerf - 60) * 28;
    // Impacto do piloto: Velocidade (70%) + Controle (30%)
    const driverQualySkill =
      driver.attributes.speed * 0.7 + driver.attributes.control * 0.3;
    const driverDeltaMs = (driverQualySkill - 60) * 19;

    // Penalidade climática em pista molhada (favorece Controle)
    const wetPenaltyMs =
      weather === "HEAVY_RAIN"
        ? 8500 - (driver.attributes.control - 60) * 14
        : weather === "LIGHT_RAIN"
        ? 4200 - (driver.attributes.control - 60) * 9
        : 0;

    // Variação aleatória inversamente proporcional à Consistência
    const stdDevMs = Math.max(
      45,
      260 * (1 - driver.attributes.consistency / 135)
    );
    const consistencyNoiseMs = rng.normal(0, stdDevMs);

    // Chance de pequeno erro na volta rápida de classificação
    const mistakeChance = Math.max(
      0.02,
      (isWet ? 0.16 : 0.08) * (1 - driver.attributes.control / 130)
    );
    const mistakePenaltyMs =
      rng.next() < mistakeChance ? rng.int(220, 790) : 0;

    const rawQualyTimeMs = Math.round(
      circuit.baseLapTimeMs -
        carDeltaMs -
        driverDeltaMs +
        wetPenaltyMs +
        consistencyNoiseMs +
        mistakePenaltyMs
    );

    const qualyTimeMs = Math.max(42000, rawQualyTimeMs);
    const s1 = Math.round(qualyTimeMs * 0.31 + rng.int(-35, 35));
    const s2 = Math.round(qualyTimeMs * 0.38 + rng.int(-40, 40));
    const s3 = qualyTimeMs - s1 - s2;

    return {
      position: 0,
      driverId: driver.id,
      driverName: driver.name,
      driverCode: driver.code,
      driverNumber: driver.number,
      teamId: driver.teamId,
      teamName: driver.teamName,
      teamColor: driver.teamColor,
      qualyTimeMs,
      gapToPoleMs: 0,
      sector1Ms: s1,
      sector2Ms: s2,
      sector3Ms: s3,
      compound: isWet ? "WET" : "SOFT",
    };
  });

  entries.sort((a, b) => a.qualyTimeMs - b.qualyTimeMs);
  const poleTime = entries[0]?.qualyTimeMs ?? circuit.baseLapTimeMs;

  entries.forEach((entry, index) => {
    entry.position = index + 1;
    entry.gapToPoleMs = entry.qualyTimeMs - poleTime;
  });

  return entries;
}

interface ActiveCarState {
  driver: SimDriver;
  car: SimCar;
  carTrackPerf: number;
  gridPosition: number;
  qualyTimeMs: number;
  currentPosition: number;
  totalTimeMs: number;
  lastLapTimeMs: number;
  bestLapTimeMs: number;
  lapsCompleted: number;
  tireCompound: TireCompound;
  tireHealth: number; // 0..100
  tireAgeLaps: number;
  pitStopsCount: number;
  plannedStopsCount: number;
  stintCompounds: TireCompound[];
  currentStintIdx: number;
  compoundHistory: TireCompound[];
  plannedPitLaps: number[];
  inPitThisLap: boolean;
  status: "RACING" | "FINISHED" | "DNF_CRASH" | "DNF_MECHANICAL";
  dnfReason?: string;
  mistakesCount: number;
  overtakesCount: number;
}

const COMPOUND_PACE_DELTA_MS: Record<TireCompound, number> = {
  SOFT: -420,
  MEDIUM: 0,
  HARD: 340,
  WET: 2900,
};

const COMPOUND_WEAR_MULT: Record<TireCompound, number> = {
  SOFT: 1.42,
  MEDIUM: 1.0,
  HARD: 0.68,
  WET: 0.85,
};

/**
 * Simulação Completa de Corrida (Etapas 1 a 7 da Seção 7.1)
 */
export function simulateRace(
  input: RaceSimulationInput,
  existingQualifying?: QualifyingEntry[]
): RaceSimulationOutput {
  const qualifying =
    existingQualifying && existingQualifying.length > 0
      ? existingQualifying
      : simulateQualifying(input);

  const rng = new SeededRandom(`${input.randomSeed}-race`);
  const { circuit, drivers, carsByTeamId } = input;
  const totalLaps = circuit.laps;

  const driversById = new Map<string, SimDriver>();
  drivers.forEach((d) => driversById.set(d.id, d));

  // Clima volta a volta (suporta MIXED com transição dinâmica)
  const weatherByLap: WeatherCondition[] = [];
  let currentWeather: WeatherCondition =
    input.weather === "MIXED" ? "DRY" : input.weather;
  const rainStartLap =
    input.weather === "MIXED"
      ? rng.int(Math.floor(totalLaps * 0.3), Math.floor(totalLaps * 0.55))
      : -1;
  const rainEndLap =
    input.weather === "MIXED"
      ? Math.min(totalLaps - 3, rainStartLap + rng.int(12, 22))
      : -1;

  for (let l = 1; l <= totalLaps; l++) {
    if (input.weather === "MIXED") {
      if (l === rainStartLap) currentWeather = "LIGHT_RAIN";
      else if (l === rainStartLap + 4) currentWeather = "HEAVY_RAIN";
      else if (l === rainEndLap) currentWeather = "DRY";
    }
    weatherByLap.push(currentWeather);
  }

  // Etapa 1: Preparação dos Carros e Estratégia Inicial
  const validQualifying = qualifying.filter((q) => driversById.has(q.driverId));
  const states: ActiveCarState[] = validQualifying.map((q) => {
    const driver = driversById.get(q.driverId)!;
    const car: SimCar = carsByTeamId[driver.teamId] ?? {
      teamId: driver.teamId,
      modelName: "STD-01",
      aerodynamics: 60,
      engine: 60,
      tires: 60,
      chassis: 60,
      overall: 60,
    };

    const initialWeather = weatherByLap[0];
    const startWet =
      initialWeather === "LIGHT_RAIN" || initialWeather === "HEAVY_RAIN";

    const customStrat = input.strategiesByTeamId?.[driver.teamId];
    let startCompound: TireCompound = "MEDIUM";
    let plannedPitLaps: number[] = [];
    let stintCompounds: TireCompound[] = [];
    let plannedStopsCount: number = 3;

    if (
      customStrat &&
      customStrat.stintCompounds &&
      customStrat.stintCompounds.length > 0 &&
      customStrat.plannedPitLaps
    ) {
      plannedStopsCount = customStrat.pitStopsCount;
      stintCompounds = [...customStrat.stintCompounds];
      plannedPitLaps = [...customStrat.plannedPitLaps];
      startCompound = stintCompounds[0] || (startWet ? "WET" : "MEDIUM");
      if (startWet && startCompound !== "WET") {
        startCompound = "WET";
        stintCompounds[0] = "WET";
      }
    } else {
      // Padrão DPM (Seção 2 & Seção 11): Referência recomendada de 3 paradas (4 stints)
      plannedStopsCount = 3;
      if (startWet) {
        startCompound = "WET";
        stintCompounds = ["WET", "WET", "WET", "WET"];
        plannedPitLaps = [
          Math.round(totalLaps * 0.25),
          Math.round(totalLaps * 0.5),
          Math.round(totalLaps * 0.75),
        ];
      } else if (circuit.tireWearRate >= 60) {
        startCompound = "MEDIUM";
        stintCompounds = ["MEDIUM", "HARD", "MEDIUM", "SOFT"];
        plannedPitLaps = [
          Math.max(6, Math.round(totalLaps * 0.24 + rng.int(-1, 1))),
          Math.round(totalLaps * 0.5 + rng.int(-1, 1)),
          Math.min(totalLaps - 4, Math.round(totalLaps * 0.74 + rng.int(-1, 1))),
        ];
      } else {
        startCompound = q.position <= 8 ? "SOFT" : "MEDIUM";
        stintCompounds = [startCompound, "HARD", "MEDIUM", "SOFT"];
        plannedPitLaps = [
          Math.max(6, Math.round(totalLaps * 0.22 + rng.int(-1, 1))),
          Math.round(totalLaps * 0.48 + rng.int(-1, 1)),
          Math.min(totalLaps - 4, Math.round(totalLaps * 0.72 + rng.int(-1, 1))),
        ];
      }
    }

    return {
      driver,
      car,
      carTrackPerf: computeCarTrackPerformance(car, circuit),
      gridPosition: q.position,
      qualyTimeMs: q.qualyTimeMs,
      currentPosition: q.position,
      // Diferença de largada de 180ms por colchete no grid
      totalTimeMs: (q.position - 1) * 180,
      lastLapTimeMs: 0,
      bestLapTimeMs: 9999999,
      lapsCompleted: 0,
      tireCompound: startCompound,
      tireHealth: 100,
      tireAgeLaps: 0,
      pitStopsCount: 0,
      plannedStopsCount,
      stintCompounds,
      currentStintIdx: 0,
      compoundHistory: [startCompound],
      plannedPitLaps,
      inPitThisLap: false,
      status: "RACING",
      mistakesCount: 0,
      overtakesCount: 0,
    };
  });

  const events: SimEvent[] = [];
  const lapSnapshots: LapSnapshot[] = [];
  let globalFastestLapMs = 9999999;
  let globalFastestDriverId = qualifying[0]?.driverId ?? "";
  let globalFastestDriverCode = qualifying[0]?.driverCode ?? "---";
  let currentDnfCount = 0;
  const maxDnfsAllowed = Math.max(2, Math.min(4, rng.int(1, 4)));

  // Evento de Largada
  const poleEntry = qualifying[0];
  if (poleEntry) {
    events.push({
      lap: 1,
      type: "START",
      severity: "HIGHLIGHT",
      primaryDriverId: poleEntry.driverId,
      primaryDriverName: poleEntry.driverName,
      teamColor: poleEntry.teamColor,
      description: `Luzes apagadas para o ${input.raceName}! ${poleEntry.driverName} (${poleEntry.teamName}) larga na Pole Position com composto ${states[0].tireCompound}.`,
    });
  }

  // Etapa 4 & 5: Simulação Volta a Volta
  for (let lap = 1; lap <= totalLaps; lap++) {
    const lapWeather = weatherByLap[lap - 1];
    const prevWeather = lap > 1 ? weatherByLap[lap - 2] : lapWeather;
    const isTrackWet =
      lapWeather === "LIGHT_RAIN" || lapWeather === "HEAVY_RAIN";

    if (lap > 1 && lapWeather !== prevWeather) {
      const weatherLabel =
        lapWeather === "HEAVY_RAIN"
          ? "Chuva Forte"
          : lapWeather === "LIGHT_RAIN"
          ? "Chuva Leve"
          : "Pista Secando";
      events.push({
        lap,
        type: "WEATHER_CHANGE",
        severity: "WARNING",
        description: `Mudança climática na volta ${lap}: condição agora é de ${weatherLabel}! As equipes revisam a estratégia de pneus.`,
      });
    }

    // Ordena os carros em corrida antes de processar a volta
    const prevOrder = states
      .filter((s) => s.status === "RACING")
      .map((s) => s.driver.id);

    for (const s of states) {
      if (s.status !== "RACING") {
        s.inPitThisLap = false;
        continue;
      }

      s.inPitThisLap = false;

      // 1. Verifica risco de abandono (DNF) ou erro de pilotagem
      const tireCliffFactor =
        s.tireHealth < 25 ? 2.1 : s.tireHealth < 40 ? 1.35 : 1.0;
      const weatherRiskFactor =
        lapWeather === "HEAVY_RAIN"
          ? 1.75
          : lapWeather === "LIGHT_RAIN"
          ? 1.35
          : 1.0;
      const wrongTirePenalty =
        (isTrackWet && s.tireCompound !== "WET") ||
        (!isTrackWet && s.tireCompound === "WET");

      const baseErrorProb =
        0.014 *
        (1.42 -
          (0.6 * s.driver.attributes.control +
            0.4 * s.driver.attributes.consistency) /
            100) *
        tireCliffFactor *
        weatherRiskFactor *
        (wrongTirePenalty ? 1.8 : 1.0);

      let mistakeTimeLossMs = 0;

      if (rng.next() < baseErrorProb) {
        // Decide entre erro de pilotagem (perda de tempo) ou abandono (DNF)
        const canDnf =
          lap > 2 &&
          currentDnfCount < maxDnfsAllowed &&
          rng.next() < 0.14;

        if (canDnf) {
          currentDnfCount += 1;
          const isMechanical = rng.next() < 0.42;
          s.status = isMechanical ? "DNF_MECHANICAL" : "DNF_CRASH";
          s.dnfReason = isMechanical
            ? rng.pick([
                "Falha hidráulica no câmbio",
                "Perda de pressão no turbo",
                "Superaquecimento da unidade de potência",
              ])
            : rng.pick([
                "Saída de pista na freada principal",
                "Toque na barreira após perda de aderência traseira",
                "Rodada em alta velocidade na sequência de curvas",
              ]);

          events.push({
            lap,
            type: "DNF",
            severity: "CRITICAL",
            primaryDriverId: s.driver.id,
            primaryDriverName: s.driver.name,
            teamColor: s.driver.teamColor,
            description: `ABANDONO! ${s.driver.name} (${s.driver.teamName}) deixa a prova na volta ${lap}: ${s.dnfReason}.`,
          });
          continue;
        } else {
          s.mistakesCount += 1;
          mistakeTimeLossMs = rng.int(1450, 3900);
          const mistakeDesc = rng.pick([
            `travou os pneus dianteiros e espalhou na curva`,
            `escapou na zebra e perdeu tração na saída de curva`,
            `teve uma corrigida forte de traseira`,
          ]);
          events.push({
            lap,
            type: "MISTAKE",
            severity: "WARNING",
            primaryDriverId: s.driver.id,
            primaryDriverName: s.driver.name,
            teamColor: s.driver.teamColor,
            description: `${s.driver.name} ${mistakeDesc} (+${(
              mistakeTimeLossMs / 1000
            ).toFixed(1)}s).`,
          });
        }
      }

      // 2. Cálculo do ritmo base da volta
      const carGainMs = (s.carTrackPerf - 60) * 25;
      const driverPaceSkill =
        s.driver.attributes.speed * 0.65 +
        s.driver.attributes.consistency * 0.35;
      const driverGainMs = (driverPaceSkill - 60) * 17;

      // Efeito do composto e desgaste do pneu
      const compoundDelta = COMPOUND_PACE_DELTA_MS[s.tireCompound];
      const wearLossMs =
        s.tireHealth >= 45
          ? (100 - s.tireHealth) * 14
          : s.tireHealth >= 25
          ? 770 + (45 - s.tireHealth) * 42
          : 1610 + (25 - s.tireHealth) * 95;

      // Penalidade física de precipício (cliff) se pneus estiverem no fim da vida útil (< 20%)
      const cliffPenaltyMs =
        s.tireHealth < 20 ? Math.round((20 - s.tireHealth) * 180) : 0;

      // Alerta de desgaste crítico no rádio/feed
      if (
        s.tireHealth < 20 &&
        s.tireHealth >= 12 &&
        !s.inPitThisLap &&
        s.tireAgeLaps > 4 &&
        lap % 4 === 0
      ) {
        events.push({
          lap,
          type: "INCIDENT",
          severity: "WARNING",
          primaryDriverId: s.driver.id,
          primaryDriverName: s.driver.name,
          teamColor: s.driver.teamColor,
          description: `ALERTA DE DESGASTE: Pneus de ${s.driver.name} atingem o 'cliff' crítico (${Math.round(
            s.tireHealth
          )}% de vida). O ritmo de corrida desmorona!`,
        });
      }

      // Penalidade se estiver com pneu errado para o clima
      let weatherMismatchMs = 0;
      if (isTrackWet && s.tireCompound !== "WET") {
        weatherMismatchMs = lapWeather === "HEAVY_RAIN" ? 6800 : 3600;
      } else if (!isTrackWet && s.tireCompound === "WET") {
        weatherMismatchMs = 3100;
      }

      // Efeito de combustível mais leve ao longo da prova (-32ms por volta completada)
      const fuelBurnGainMs = lap * 28;

      // Ruído natural de consistência
      const lapStdDev = Math.max(
        40,
        210 * (1 - s.driver.attributes.consistency / 140)
      );
      const lapNoiseMs = rng.normal(0, lapStdDev);

      // Bônus de largada na Volta 1 (Velocidade + Ultrapassagem + Controle)
      const lap1Delta =
        lap === 1
          ? 2400 -
            (s.driver.attributes.overtaking * 0.4 +
              s.driver.attributes.control * 0.6 -
              60) *
              15 +
            rng.int(-350, 450)
          : 0;

      // 3. Decisão de Pit Stop
      const isPlannedPit = s.plannedPitLaps.includes(lap);
      const nextScheduledPit = s.plannedPitLaps.find((pl) => pl > lap);
      const isCriticalWear = lap < totalLaps - 1 && s.tireHealth <= 16;
      // Antecipação emergencial: quando o desgaste atinge nível crítico antes da parada planejada
      const isAnticipatedEmergency = isCriticalWear && !!nextScheduledPit;
      // Parada emergencial não planejada: quando os stints planejados já acabaram mas o pneu colapsou
      const isUnscheduledEmergency = isCriticalWear && !nextScheduledPit && !isPlannedPit;
      const needsEmergencyTirePit = isAnticipatedEmergency || isUnscheduledEmergency;
      const needsWeatherPit =
        lap < totalLaps - 2 &&
        ((isTrackWet && s.tireCompound !== "WET") ||
          (!isTrackWet && s.tireCompound === "WET"));

      let pitStopLossMs = 0;
      if (
        lap < totalLaps &&
        (isPlannedPit || needsEmergencyTirePit || needsWeatherPit)
      ) {
        s.inPitThisLap = true;
        s.pitStopsCount += 1;
        const prevCompound = s.tireCompound;
        const prevHealth = Math.round(s.tireHealth);

        // Tempo de parada nos boxes ajustado pelo nível dos mecânicos da escuderia
        const mechanicsLevel =
          input.mechanicsLevelByTeamId?.[s.driver.teamId] ?? 1;
        const basePitLoss = calculatePitStopLossMs(
          mechanicsLevel,
          s.car.chassis
        );
        // Dispersão estocástica: mecânicos de maior nível são mais consistentes
        const varianceMax = Math.max(120, 420 - (mechanicsLevel - 1) * 32);
        pitStopLossMs = Math.round(
          basePitLoss + rng.range(-180, varianceMax)
        );

        let nextCompound: TireCompound = "MEDIUM";
        if (isTrackWet) {
          nextCompound = "WET";
        } else if (s.currentStintIdx + 1 < s.stintCompounds.length) {
          s.currentStintIdx += 1;
          const candidate = s.stintCompounds[s.currentStintIdx];
          nextCompound = candidate === "WET" ? "MEDIUM" : candidate;
        } else {
          // Stints planejados esgotados (parada de emergência adicional)
          const remainingLaps = totalLaps - lap;
          if (remainingLaps <= Math.max(12, Math.round(totalLaps * 0.28))) {
            nextCompound = s.tireCompound === "SOFT" ? "MEDIUM" : "SOFT";
          } else {
            nextCompound = "HARD";
          }
        }

        s.tireCompound = nextCompound;
        s.tireHealth = 100;
        s.tireAgeLaps = 0;
        s.compoundHistory.push(nextCompound);
        // Remove paradas planejadas próximas para não parar 2 voltas seguidas
        s.plannedPitLaps = s.plannedPitLaps.filter((pl) => pl > lap + 5);

        if (isAnticipatedEmergency) {
          events.push({
            lap,
            type: "PIT_STOP",
            severity: "WARNING",
            primaryDriverId: s.driver.id,
            primaryDriverName: s.driver.name,
            teamColor: s.driver.teamColor,
            description: `PARADA EMERGENCIAL ANTECIPADA: Desgaste crítico dos pneus (${prevHealth}% na volta ${lap}). A equipe antecipa a parada de ${s.driver.name} (${s.driver.teamName}) prevista para a volta ${nextScheduledPit}, calçando pneus ${nextCompound} (parada #${s.pitStopsCount}, +${(
              pitStopLossMs / 1000
            ).toFixed(1)}s no pit lane).`,
          });
        } else if (isUnscheduledEmergency) {
          events.push({
            lap,
            type: "PIT_STOP",
            severity: "WARNING",
            primaryDriverId: s.driver.id,
            primaryDriverName: s.driver.name,
            teamColor: s.driver.teamColor,
            description: `PARADA EMERGENCIAL EXTRA: Pneus esgotados (${prevHealth}% na volta ${lap}). ${s.driver.name} (${s.driver.teamName}) vai aos boxes para troca imprevista por pneus ${nextCompound} (parada #${s.pitStopsCount}, +${(
              pitStopLossMs / 1000
            ).toFixed(1)}s no pit lane).`,
          });
        } else if (needsWeatherPit) {
          events.push({
            lap,
            type: "PIT_STOP",
            severity: "WARNING",
            primaryDriverId: s.driver.id,
            primaryDriverName: s.driver.name,
            teamColor: s.driver.teamColor,
            description: `BOX CLIMÁTICO: ${s.driver.name} entra nos boxes para calçar pneus ${nextCompound} devido às condições da pista (parada #${s.pitStopsCount}, +${(
              pitStopLossMs / 1000
            ).toFixed(1)}s no pit lane).`,
          });
        } else {
          events.push({
            lap,
            type: "PIT_STOP",
            severity: "INFO",
            primaryDriverId: s.driver.id,
            primaryDriverName: s.driver.name,
            teamColor: s.driver.teamColor,
            description: `Pit stop planejado: ${s.driver.name} (${s.driver.teamName}) para na volta ${lap}, troca pneus ${prevCompound} (${prevHealth}%) por ${nextCompound} novos e retorna à pista (parada #${s.pitStopsCount}, +${(
              pitStopLossMs / 1000
            ).toFixed(1)}s no pit lane).`,
          });
        }
      }

      const computedLapTimeMs = Math.max(
        43000,
        Math.round(
          circuit.baseLapTimeMs +
            1100 -
            carGainMs -
            driverGainMs +
            compoundDelta +
            wearLossMs +
            cliffPenaltyMs +
            weatherMismatchMs -
            fuelBurnGainMs +
            lap1Delta +
            lapNoiseMs +
            mistakeTimeLossMs +
            pitStopLossMs
        )
      );

      s.lastLapTimeMs = computedLapTimeMs;
      s.totalTimeMs += computedLapTimeMs;
      s.lapsCompleted = lap;

      if (!s.inPitThisLap && computedLapTimeMs < s.bestLapTimeMs) {
        s.bestLapTimeMs = computedLapTimeMs;
      }

      if (
        !s.inPitThisLap &&
        lap > 1 &&
        computedLapTimeMs < globalFastestLapMs
      ) {
        globalFastestLapMs = computedLapTimeMs;
        globalFastestDriverId = s.driver.id;
        globalFastestDriverCode = s.driver.code;

        if (lap >= 4) {
          events.push({
            lap,
            type: "FASTEST_LAP",
            severity: "HIGHLIGHT",
            primaryDriverId: s.driver.id,
            primaryDriverName: s.driver.name,
            teamColor: s.driver.teamColor,
            description: `VOLTA MAIS RÁPIDA! ${s.driver.name} crava ${formatLapTime(
              computedLapTimeMs
            )} na volta ${lap}.`,
          });
        }
      }

      // 4. Atualiza desgaste dos pneus para a próxima volta
      if (!s.inPitThisLap) {
        s.tireAgeLaps += 1;
        const baseTrackWear = (100 / Math.max(18, totalLaps)) * (0.55 + circuit.tireWearRate / 115);
        const managementFactor =
          1.26 -
          0.0026 * s.driver.attributes.tireManagement -
          0.0024 * s.car.tires;
        const wearThisLap =
          baseTrackWear *
          COMPOUND_WEAR_MULT[s.tireCompound] *
          managementFactor;
        s.tireHealth = Math.max(5, Math.round((s.tireHealth - wearThisLap) * 10) / 10);
      }
    }

    // 5. Disputas de Posição (Ultrapassagem vs Defesa)
    const activeRacers = states
      .filter((s) => s.status === "RACING")
      .sort((a, b) => a.totalTimeMs - b.totalTimeMs);

    // Avalia duelos diretos quando carros se aproximam ou tentam cruzar posições
    for (let i = 1; i < activeRacers.length; i++) {
      const ahead = activeRacers[i - 1];
      const behind = activeRacers[i];
      const gapMs = behind.totalTimeMs - ahead.totalTimeMs;

      const prevIdxAhead = prevOrder.indexOf(ahead.driver.id);
      const prevIdxBehind = prevOrder.indexOf(behind.driver.id);

      // Se 'ahead' agora era quem estava atrás na volta anterior e ninguém parou no box, valida no duelo de pista!
      if (
        prevIdxAhead > prevIdxBehind &&
        !ahead.inPitThisLap &&
        !behind.inPitThisLap
      ) {
        // 'ahead' é o atacante que teve ritmo para passar 'behind' (defensor)
        const attacker = ahead;
        const defender = behind;

        const paceDeltaSec = Math.max(0.1, (defender.lastLapTimeMs - attacker.lastLapTimeMs) / 1000);
        const attackScore =
          paceDeltaSec * 22 +
          attacker.driver.attributes.overtaking * 0.48 +
          attacker.car.engine * 0.25 +
          rng.range(0, 18);

        const defenseScore =
          defender.driver.attributes.defense * 0.5 +
          defender.car.chassis * 0.28 +
          circuit.overtakingDifficulty * 0.38 +
          rng.range(0, 15);

        if (attackScore >= defenseScore) {
          attacker.overtakesCount += 1;
          if (i <= 10 || rng.next() < 0.45) {
            events.push({
              lap,
              type: "OVERTAKE",
              severity: i <= 3 ? "HIGHLIGHT" : "INFO",
              primaryDriverId: attacker.driver.id,
              primaryDriverName: attacker.driver.name,
              secondaryDriverId: defender.driver.id,
              secondaryDriverName: defender.driver.name,
              teamColor: attacker.driver.teamColor,
              description: `ULTRAPASSAGEM P${i}! ${attacker.driver.name} (${attacker.driver.teamShortName}) supera ${defender.driver.name} na pista!`,
            });
          }
        } else {
          // Defesa bem-sucedida! Defensor segura a posição e ambos perdem um pouco de tempo no duelo
          defender.totalTimeMs = attacker.totalTimeMs - rng.int(140, 380);
          attacker.totalTimeMs += rng.int(120, 290);
          activeRacers[i - 1] = defender;
          activeRacers[i] = attacker;

          if (i <= 6 && rng.next() < 0.45) {
            events.push({
              lap,
              type: "DEFENSE",
              severity: "INFO",
              primaryDriverId: defender.driver.id,
              primaryDriverName: defender.driver.name,
              secondaryDriverId: attacker.driver.id,
              secondaryDriverName: attacker.driver.name,
              teamColor: defender.driver.teamColor,
              description: `DEFESA SÓLIDA! ${defender.driver.name} fecha a porta e segura o ataque de ${attacker.driver.name} pelo ${i}º lugar.`,
            });
          }
        }
      } else if (gapMs < 650 && !ahead.inPitThisLap && !behind.inPitThisLap && i <= 5 && rng.next() < 0.12) {
        events.push({
          lap,
          type: "DEFENSE",
          severity: "INFO",
          primaryDriverId: ahead.driver.id,
          primaryDriverName: ahead.driver.name,
          secondaryDriverId: behind.driver.id,
          secondaryDriverName: behind.driver.name,
          teamColor: ahead.driver.teamColor,
          description: `Pressão máxima! ${behind.driver.name} cola a +${(
            gapMs / 1000
          ).toFixed(3)}s de ${ahead.driver.name} na disputa pelo P${i}.`,
        });
      }
    }

    // Reordena estados globais (RACING ordenados por tempo total, seguidos por DNFs ordenados por voltas completadas)
    const sortedAll = [...states].sort((a, b) => {
      if (a.status === "RACING" && b.status !== "RACING") return -1;
      if (a.status !== "RACING" && b.status === "RACING") return 1;
      if (a.status !== "RACING" && b.status !== "RACING") {
        return b.lapsCompleted - a.lapsCompleted;
      }
      return a.totalTimeMs - b.totalTimeMs;
    });

    const leaderTimeMs = sortedAll[0]?.totalTimeMs ?? 0;
    const lapStandings: LapDriverSnapshot[] = sortedAll.map((s, idx) => {
      s.currentPosition = idx + 1;
      const prevCar = idx > 0 ? sortedAll[idx - 1] : null;
      const gapToLeaderMs =
        s.status === "RACING" ? Math.max(0, s.totalTimeMs - leaderTimeMs) : 0;
      const intervalToAheadMs =
        s.status === "RACING" && prevCar && prevCar.status === "RACING"
          ? Math.max(0, s.totalTimeMs - prevCar.totalTimeMs)
          : 0;

      return {
        position: idx + 1,
        gridPosition: s.gridPosition,
        driverId: s.driver.id,
        driverName: s.driver.name,
        driverCode: s.driver.code,
        driverNumber: s.driver.number,
        teamId: s.driver.teamId,
        teamName: s.driver.teamName,
        teamColor: s.driver.teamColor,
        lastLapTimeMs: s.lastLapTimeMs,
        bestLapTimeMs: s.bestLapTimeMs === 9999999 ? 0 : s.bestLapTimeMs,
        totalTimeMs: s.totalTimeMs,
        gapToLeaderMs,
        intervalToAheadMs,
        tireCompound: s.tireCompound,
        tireHealth: Math.round(s.tireHealth),
        tireAgeLaps: s.tireAgeLaps,
        pitStops: s.pitStopsCount,
        plannedStops: s.plannedStopsCount,
        nextPitLap: s.plannedPitLaps.find((pl) => pl > lap),
        inPit: s.inPitThisLap,
        status:
          lap === totalLaps && s.status === "RACING" ? "FINISHED" : s.status,
        dnfReason: s.dnfReason,
      };
    });

    lapSnapshots.push({
      lap,
      totalLaps,
      weather: lapWeather,
      trackTempC:
        lapWeather === "DRY"
          ? 34
          : lapWeather === "LIGHT_RAIN"
          ? 23
          : 19,
      fastestLapDriverCode: globalFastestDriverCode,
      fastestLapTimeMs:
        globalFastestLapMs === 9999999 ? 0 : globalFastestLapMs,
      standings: lapStandings,
    });
  }

  // Etapa 6 & 7: Apuração Final, Pontuação e Experiência
  const finalSorted = [...states].sort((a, b) => {
    if (a.status === "RACING" && b.status !== "RACING") return -1;
    if (a.status !== "RACING" && b.status === "RACING") return 1;
    if (a.status !== "RACING" && b.status !== "RACING") {
      return b.lapsCompleted - a.lapsCompleted;
    }
    return a.totalTimeMs - b.totalTimeMs;
  });

  const winnerTimeMs = finalSorted[0]?.totalTimeMs ?? 0;
  const winner = finalSorted[0];
  if (winner) {
    events.push({
      lap: totalLaps,
      type: "FINISH",
      severity: "HIGHLIGHT",
      primaryDriverId: winner.driver.id,
      primaryDriverName: winner.driver.name,
      teamColor: winner.driver.teamColor,
      description: `BANDEIRADA FINAL! ${winner.driver.name} (${winner.driver.teamName}) vence o ${input.raceName}!`,
    });
  }

  const results: SimResultEntry[] = finalSorted.map((s, idx) => {
    const finishPosition = idx + 1;
    const finalStatus = s.status === "RACING" ? "FINISHED" : s.status;
    const isFastestLap =
      finalStatus === "FINISHED" && s.driver.id === globalFastestDriverId;
    const pointsEarned = getPointsForPosition(finishPosition, finalStatus);

    const xpBreakdown = calculateRaceExperience({
      gridPosition: s.gridPosition,
      finishPosition,
      status: finalStatus,
      isFastestLap,
      mistakesCount: s.mistakesCount,
    });

    const prevCar = idx > 0 ? finalSorted[idx - 1] : null;

    return {
      driverId: s.driver.id,
      driverName: s.driver.name,
      driverCode: s.driver.code,
      driverNumber: s.driver.number,
      teamId: s.driver.teamId,
      teamName: s.driver.teamName,
      teamColor: s.driver.teamColor,
      gridPosition: s.gridPosition,
      qualyTimeMs: s.qualyTimeMs,
      finishPosition,
      totalTimeMs: s.totalTimeMs,
      gapToLeaderMs:
        finalStatus === "FINISHED"
          ? Math.max(0, s.totalTimeMs - winnerTimeMs)
          : 0,
      intervalToAheadMs:
        finalStatus === "FINISHED" && prevCar && prevCar.status === "RACING"
          ? Math.max(0, s.totalTimeMs - prevCar.totalTimeMs)
          : 0,
      lapsCompleted: s.lapsCompleted,
      fastestLapTimeMs: s.bestLapTimeMs === 9999999 ? s.qualyTimeMs : s.bestLapTimeMs,
      isFastestLap,
      pitStopsCount: s.pitStopsCount,
      tireStrategy: s.compoundHistory.join(" -> "),
      status: finalStatus,
      dnfReason: s.dnfReason,
      pointsEarned,
      xpEarned: xpBreakdown.totalXp,
      xpBreakdown,
      mistakesCount: s.mistakesCount,
      overtakesCount: s.overtakesCount,
    };
  });

  return {
    qualifying,
    results,
    events,
    lapSnapshots,
    fastestLapDriverId: globalFastestDriverId,
    fastestLapTimeMs: globalFastestLapMs === 9999999 ? 0 : globalFastestLapMs,
  };
}

