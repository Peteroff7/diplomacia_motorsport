/**
 * DPM — Sistema de Boxes, Mecânicos e Evolução da Equipe
 * Configurações centralizadas, balanceamento econômico e regras de progressão.
 */

export const MAX_MECHANICS_LEVEL = 10;
export const MAX_TEAM_LEVEL = 10;

/**
 * Nível mínimo da equipe para desbloquear a estimativa de tempo médio de volta
 * nas recomendações de estratégia de pneus (Regra Obrigatória - Seção 3).
 */
export const TEAM_LEVEL_UNLOCK_LAP_TIME_ESTIMATE = 5;

/**
 * Tempo base de perda no pit lane (em milissegundos).
 * Composto por:
 * - Tempo físico de deslocamento pelo pit lane (fixo pela geometria e limitador): ~18.200 ms
 * - Tempo base de parada física no box (troca de 4 rodas no Nível 1): ~3.400 ms
 * Total no Nível 1: ~21.600 ms (~21.6s)
 */
export const BASE_PIT_LANE_TRANSIT_MS = 18200;
export const BASE_STATIONARY_SERVICE_MS = 3400;

/**
 * Redução de tempo na troca de pneus por nível de mecânico (em ms).
 * Cada nível aprimora o serviço em 150ms.
 * Nível 1: 3.40s de serviço (Total ~21.60s)
 * Nível 5: 2.80s de serviço (Total ~21.00s)
 * Nível 10: 2.05s de serviço (Total ~20.25s) — padrão histórico de elite da F1
 */
export const PIT_STOP_TIME_REDUCTION_PER_LEVEL_MS = 150;

export interface MechanicsLevelInfo {
  level: number;
  upgradeCost: number; // Custo para ir para este nível (nível 1 = 0)
  stationaryTimeSeconds: number;
  totalTimeSeconds: number;
  title: string;
  benefit: string;
  equipment: string;
}

export interface TeamLevelInfo {
  level: number;
  upgradeCost: number; // Custo para ir para este nível (nível 1 = 0)
  title: string;
  benefit: string;
  unlockedFeatures: string[];
}

/** Tabela progressiva de evolução dos mecânicos */
export const MECHANICS_LEVEL_CONFIG: Record<number, MechanicsLevelInfo> = {
  1: {
    level: 1,
    upgradeCost: 0,
    stationaryTimeSeconds: 3.4,
    totalTimeSeconds: 21.6,
    title: "Equipe Padrão de Boxes",
    benefit: "Paradas funcionais básicas sem especialização de posto.",
    equipment: "Pistolas de torque convencionais e macacos mecânicos manuais.",
  },
  2: {
    level: 2,
    upgradeCost: 250000,
    stationaryTimeSeconds: 3.25,
    totalTimeSeconds: 21.45,
    title: "Pistolas Pneumáticas Rápidas",
    benefit: "Redução de ~0.15s no tempo de parada com extração veloz de porcas.",
    equipment: "Pistolas pneumáticas de alto torque com reversão instantânea.",
  },
  3: {
    level: 3,
    upgradeCost: 400000,
    stationaryTimeSeconds: 3.1,
    totalTimeSeconds: 21.3,
    title: "Sincronia de Eixo Dianteiro",
    benefit: "Redução de ~0.30s no tempo de parada. Posicionamento sincronizado dos atiradores.",
    equipment: "Marcações a laser no chão do box e sensores de aproximação do bico.",
  },
  4: {
    level: 4,
    upgradeCost: 600000,
    stationaryTimeSeconds: 2.95,
    totalTimeSeconds: 21.15,
    title: "Macacos Hidráulicos de Alavanca Curta",
    benefit: "Redução de ~0.45s no tempo de parada com elevação e descida instantâneas.",
    equipment: "Macacos de liberação rápida com travamento automático de segurança.",
  },
  5: {
    level: 5,
    upgradeCost: 900000,
    stationaryTimeSeconds: 2.8,
    totalTimeSeconds: 21.0,
    title: "Mecânicos Dedicados de Eixo Traseiro",
    benefit: "Redução de ~0.60s no tempo de parada. Equipe completa de 18 membros nos boxes.",
    equipment: "Sistemas eletrônicos de sinalização nos semáforos da piruliteira.",
  },
  6: {
    level: 6,
    upgradeCost: 1300000,
    stationaryTimeSeconds: 2.65,
    totalTimeSeconds: 20.85,
    title: "Semáforo Automatizado (Traffic Light System)",
    benefit: "Redução de ~0.75s no tempo de parada. Liberação imediata ao desengate dos macacos.",
    equipment: "Gantry digital integrado à ECU do carro com cancelamento de liberação insegura.",
  },
  7: {
    level: 7,
    upgradeCost: 1800000,
    stationaryTimeSeconds: 2.5,
    totalTimeSeconds: 20.7,
    title: "Conjunto de Porca Retida no Aro",
    benefit: "Redução de ~0.90s no tempo de parada. Zero perda de tempo com porcas soltas.",
    equipment: "Cubos de roda especiais com retenção mecânica permanente de porcas.",
  },
  8: {
    level: 8,
    upgradeCost: 2500000,
    stationaryTimeSeconds: 2.35,
    totalTimeSeconds: 20.55,
    title: "Pistolas Eletrônicas Calibradas a Laser",
    benefit: "Redução de ~1.05s no tempo de parada. Confirmação instantânea de aperto via sensor.",
    equipment: "Pistolas de fibra de carbono conectadas ao sistema de telemetria do box.",
  },
  9: {
    level: 9,
    upgradeCost: 3400000,
    stationaryTimeSeconds: 2.2,
    totalTimeSeconds: 20.4,
    title: "Treinamento Biomecânico de Alta Performance",
    benefit: "Redução de ~1.20s no tempo de parada. Movimentos submétricos sem hesitação.",
    equipment: "Simulador físico de pit stops em túnel de treino com câmeras de alta velocidade.",
  },
  10: {
    level: 10,
    upgradeCost: 4500000,
    stationaryTimeSeconds: 2.05,
    totalTimeSeconds: 20.25,
    title: "Elite Mundial de Boxes (Padrão Recorde F1)",
    benefit: "Redução máxima de ~1.35s no tempo de parada. Troca estática de rodas em ~2.0 segundos.",
    equipment: "Estrutura completa de boxes de classe mundial com inteligência operacional plena.",
  },
};

/** Tabela progressiva de evolução da estrutura da equipe */
export const TEAM_LEVEL_CONFIG: Record<number, TeamLevelInfo> = {
  1: {
    level: 1,
    upgradeCost: 0,
    title: "Operações Básicas de Garagem",
    benefit: "Capacidade mínima de coordenação de pista e suporte mecânico de rotina.",
    unlockedFeatures: ["Comunicação de rádio padrão", "Cronometragem básica"],
  },
  2: {
    level: 2,
    upgradeCost: 300000,
    title: "Telemetria Digital em Tempo Real",
    benefit: "Computadores de bordo conectados à garagem com leitura contínua de sensores.",
    unlockedFeatures: ["Telemetria de aceleração e frenagem", "Registro térmico de fluídos"],
  },
  3: {
    level: 3,
    upgradeCost: 500000,
    title: "Estação Meteorológica Própria",
    benefit: "Radar meteorológico local no pit wall com detecção antecipada de mudanças climáticas.",
    unlockedFeatures: ["Radar meteorológico", "Previsão detalhada de janelas de chuva"],
  },
  4: {
    level: 4,
    upgradeCost: 800000,
    title: "Modelagem Térmica de Degradação",
    benefit: "Software analítico que calcula a taxa física de consumo de compostos em tempo real.",
    unlockedFeatures: ["Curvas térmicas de borracha", "Alertas preditivos de colapso de pneus"],
  },
  5: {
    level: 5,
    upgradeCost: 1200000,
    title: "Central de Engenharia Estratégica",
    benefit: "Desbloqueio Oficial: Libera o cálculo e a estimativa de Tempo Médio de Volta nas recomendações técnicas da Direção de Prova.",
    unlockedFeatures: [
      "ESTIMATIVA DE TEMPO MÉDIO DE VOLTA DESBLOQUEADA",
      "Projeções de tempo de stint consolidado",
    ],
  },
  6: {
    level: 6,
    upgradeCost: 1700000,
    title: "Otimização de Janelas de Tráfego",
    benefit: "Projeção de retorno à pista em ar limpo pós-box para evitar tráfego de retardatários.",
    unlockedFeatures: ["Mapeamento de ar limpo pós-pit stop", "Análise de gap de segurança"],
  },
  7: {
    level: 7,
    upgradeCost: 2400000,
    title: "Análise Preditiva de Undercut / Overcut",
    benefit: "Modelos preditivos que calculam janelas ideais de ataque contra estratégias de rivais diretos.",
    unlockedFeatures: ["Simulador de janelas de undercut", "Cálculo de sobrevida com overcut"],
  },
  8: {
    level: 8,
    upgradeCost: 3300000,
    title: "Evolução Dinâmica de Pista (Track Evolution)",
    benefit: "Algoritmos que compensam o aumento de aderência por emborrachamento ao longo dos stints.",
    unlockedFeatures: ["Fator dinâmico de emborrachamento", "Ajuste de pressão em tempo real"],
  },
  9: {
    level: 9,
    upgradeCost: 4400000,
    title: "Comunicação de Alta Densidade de Dados",
    benefit: "Integração instantânea entre simulador de fábrica e engenheiros de pista durante a prova.",
    unlockedFeatures: ["Loop de simulação em tempo real", "Revisão adaptativa de estratégia"],
  },
  10: {
    level: 10,
    upgradeCost: 6000000,
    title: "Centro de Excelência Técnica Diplomacia",
    benefit: "Estrutura de topo de campeonato com capacidade operacional comparável às maiores escuderias do mundo.",
    unlockedFeatures: [
      "Operações de elite de campeonato",
      "Coordenação técnica completa de construtores",
    ],
  },
};

/**
 * Retorna o custo financeiro para subir do nível atual para o próximo.
 * Retorna 0 se já atingiu o nível máximo.
 */
export function getMechanicsUpgradeCost(currentLevel: number): number {
  if (currentLevel >= MAX_MECHANICS_LEVEL) return 0;
  const next = currentLevel + 1;
  return MECHANICS_LEVEL_CONFIG[next]?.upgradeCost ?? 0;
}

export function getTeamUpgradeCost(currentLevel: number): number {
  if (currentLevel >= MAX_TEAM_LEVEL) return 0;
  const next = currentLevel + 1;
  return TEAM_LEVEL_CONFIG[next]?.upgradeCost ?? 0;
}

/**
 * Calcula o tempo total médio de perda no pit stop (em ms) para uma escuderia.
 * Preserva o deslocamento físico pelo pit lane (~18.2s) e aplica a redução no tempo estático dos mecânicos.
 */
export function calculatePitStopLossMs(
  mechanicsLevel: number = 1,
  chassisScore: number = 60
): number {
  const safeLevel = Math.max(1, Math.min(MAX_MECHANICS_LEVEL, mechanicsLevel));
  const stationaryReduction =
    (safeLevel - 1) * PIT_STOP_TIME_REDUCTION_PER_LEVEL_MS;
  const currentStationaryMs = Math.max(
    1900,
    BASE_STATIONARY_SERVICE_MS - stationaryReduction
  );

  // Bônus do chassi do carro: melhora ligeira no encaixe dos macacos (-12ms por ponto acima de 60)
  const chassisBonusMs = Math.round((chassisScore - 60) * 12);

  return Math.max(
    19500,
    BASE_PIT_LANE_TRANSIT_MS + currentStationaryMs - chassisBonusMs
  );
}

/**
 * Verifica se a equipe tem nível suficiente para desbloquear a estimativa de tempo de volta.
 */
export function canAccessLapTimeEstimate(teamLevel: number = 1): boolean {
  return teamLevel >= TEAM_LEVEL_UNLOCK_LAP_TIME_ESTIMATE;
}

