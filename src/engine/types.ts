export type WeatherCondition = "DRY" | "LIGHT_RAIN" | "HEAVY_RAIN" | "MIXED";
export type TireCompound = "SOFT" | "MEDIUM" | "HARD" | "WET";

export interface SimDriverAttributes {
  speed: number;
  control: number;
  consistency: number;
  overtaking: number;
  defense: number;
  tireManagement: number;
  overall: number;
}

export interface SimDriver {
  id: string;
  name: string;
  code: string;
  number: number;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamColor: string;
  level: number;
  xp: number;
  attributes: SimDriverAttributes;
}

export interface SimCar {
  teamId: string;
  modelName: string;
  aerodynamics: number;
  engine: number;
  tires: number;
  chassis: number;
  overall: number;
}

export interface SimCircuit {
  id: string;
  name: string;
  country: string;
  lengthKm: number;
  laps: number;
  corners: number;
  baseLapTimeMs: number;
  straightRatio: number;
  overtakingDifficulty: number;
  tireWearRate: number;
  weightAero: number;
  weightEngine: number;
  weightTires: number;
  weightChassis: number;
}

export interface QualifyingEntry {
  position: number;
  driverId: string;
  driverName: string;
  driverCode: string;
  driverNumber: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  qualyTimeMs: number;
  gapToPoleMs: number;
  sector1Ms: number;
  sector2Ms: number;
  sector3Ms: number;
  compound: TireCompound;
}

export type StrategyRiskLevel = "conservadora" | "recomendada" | "arriscada";

export interface TeamTireStrategy {
  teamId: string;
  driverId?: string;
  pitStopsCount: 1 | 2 | 3 | 4;
  stintCompounds: TireCompound[];
  plannedPitLaps: number[];
  riskLevel?: StrategyRiskLevel;
}

export interface LapDriverSnapshot {
  position: number;
  gridPosition: number;
  driverId: string;
  driverName: string;
  driverCode: string;
  driverNumber: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  lastLapTimeMs: number;
  bestLapTimeMs: number;
  totalTimeMs: number;
  gapToLeaderMs: number;
  intervalToAheadMs: number;
  tireCompound: TireCompound;
  tireHealth: number; // 0 to 100
  tireAgeLaps: number;
  pitStops: number;
  plannedStops?: number;
  nextPitLap?: number;
  inPit: boolean;
  status: "RACING" | "FINISHED" | "DNF_CRASH" | "DNF_MECHANICAL";
  dnfReason?: string;
}

export interface LapSnapshot {
  lap: number;
  totalLaps: number;
  weather: WeatherCondition;
  trackTempC: number;
  fastestLapDriverCode: string;
  fastestLapTimeMs: number;
  standings: LapDriverSnapshot[];
}

export interface SimEvent {
  lap: number;
  type:
    | "START"
    | "OVERTAKE"
    | "DEFENSE"
    | "PIT_STOP"
    | "MISTAKE"
    | "FASTEST_LAP"
    | "INCIDENT"
    | "DNF"
    | "WEATHER_CHANGE"
    | "FINISH";
  severity: "INFO" | "HIGHLIGHT" | "WARNING" | "CRITICAL";
  primaryDriverId?: string;
  primaryDriverName?: string;
  secondaryDriverId?: string;
  secondaryDriverName?: string;
  teamColor?: string;
  description: string;
  telemetryJson?: string;
}

export interface ExperienceGainBreakdown {
  participation: number;
  completion: number;
  finishPositionBonus: number;
  podiumBonus: number;
  winBonus: number;
  poleBonus: number;
  fastestLapBonus: number;
  positionsGainedBonus: number;
  cleanRaceBonus: number;
  totalXp: number;
}

export interface SimResultEntry {
  driverId: string;
  driverName: string;
  driverCode: string;
  driverNumber: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  gridPosition: number;
  qualyTimeMs: number;
  finishPosition: number;
  totalTimeMs: number;
  gapToLeaderMs: number;
  intervalToAheadMs: number;
  lapsCompleted: number;
  fastestLapTimeMs: number;
  isFastestLap: boolean;
  pitStopsCount: number;
  tireStrategy: string;
  status: "FINISHED" | "DNF_CRASH" | "DNF_MECHANICAL" | "DSQ";
  dnfReason?: string;
  pointsEarned: number;
  xpEarned: number;
  xpBreakdown: ExperienceGainBreakdown;
  mistakesCount: number;
  overtakesCount: number;
}

export interface RaceSimulationInput {
  raceId: string;
  raceName: string;
  randomSeed: string;
  weather: WeatherCondition;
  circuit: SimCircuit;
  drivers: SimDriver[];
  carsByTeamId: Record<string, SimCar>;
  strategiesByTeamId?: Record<string, TeamTireStrategy>;
  mechanicsLevelByTeamId?: Record<string, number>;
  teamLevelByTeamId?: Record<string, number>;
}

export interface RaceSimulationOutput {
  qualifying: QualifyingEntry[];
  results: SimResultEntry[];
  events: SimEvent[];
  lapSnapshots: LapSnapshot[];
  fastestLapDriverId: string;
  fastestLapTimeMs: number;
}

