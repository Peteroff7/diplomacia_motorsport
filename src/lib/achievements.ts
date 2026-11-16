export interface DriverAchievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: "Habilidade" | "Maestria" | "Corrida" | "Velocidade" | "Consistência" | "Dedicação" | "Carreira";
  unlocked: boolean;
  progressText?: string;
  unlockedAt?: string;
}

export interface AchievementCalculationData {
  driver: {
    id: string;
    level: number;
    careerWins: number;
    careerPodiums: number;
    careerPoles: number;
    careerFastestLaps: number;
    careerPoints: number;
    careerRaces: number;
  };
  raceResults: Array<{
    id: string;
    finishPosition: number;
    gridPosition: number;
    isFastestLap: boolean;
    status: string;
    pointsEarned: number;
    race?: {
      name: string;
      weather: string;
      scheduledAt: Date | string;
    } | null;
  }>;
  completedPracticeCount: number;
}

export function calculateDriverAchievements(
  data: AchievementCalculationData
): DriverAchievement[] {
  const { driver, raceResults, completedPracticeCount } = data;

  // 1. Mestre da Chuva (Pódio em chuva)
  const wetPodium = raceResults.find(
    (r) =>
      r.finishPosition <= 3 &&
      r.race?.weather &&
      ["LIGHT_RAIN", "HEAVY_RAIN", "MIXED"].includes(r.race.weather)
  );

  // 2. Hat-Trick (Pole + Vitória + Volta Mais Rápida na mesma prova)
  const hatTrick = raceResults.find(
    (r) => r.gridPosition === 1 && r.finishPosition === 1 && r.isFastestLap
  );

  // 3. Foguete de Recuperação (Ganhou 5+ posições na corrida)
  const recoveryRace = raceResults.find(
    (r) =>
      r.status === "FINISHED" &&
      r.gridPosition - r.finishPosition >= 5
  );

  // 4. Sniper de Qualify (Pole Position)
  const hasPole =
    driver.careerPoles > 0 || raceResults.some((r) => r.gridPosition === 1);

  // 5. Muralha Inabalável (3 corridas seguidas pontuando no Top 10)
  let maxConsecutivePoints = 0;
  let currentStreak = 0;
  for (const r of raceResults) {
    if (r.status === "FINISHED" && r.finishPosition <= 10 && r.pointsEarned > 0) {
      currentStreak++;
      if (currentStreak > maxConsecutivePoints) {
        maxConsecutivePoints = currentStreak;
      }
    } else {
      currentStreak = 0;
    }
  }
  const hasIronWall = maxConsecutivePoints >= 3;

  // 6. Estreia no Pódio (Top 3)
  const hasPodium =
    driver.careerPodiums > 0 ||
    raceResults.some((r) => r.finishPosition <= 3 && r.status === "FINISHED");

  // 7. Piloto de Testes (4+ treinos livres completados)
  const hasTestPilot = completedPracticeCount >= 4;

  // 8. Veterano do Grid (Nível 5 ou superior)
  const hasVeteran = driver.level >= 5;

  return [
    {
      id: "FIRST_PODIUM",
      title: "Estreia no Pódio",
      description: "Conquistou seu primeiro Top 3 oficial em um Grande Prêmio.",
      icon: "🍾",
      category: "Carreira",
      unlocked: hasPodium,
      progressText: hasPodium
        ? "Conquistado!"
        : `${driver.careerPodiums}/1 Pódio`,
    },
    {
      id: "ROCKET_RECOVERY",
      title: "Foguete de Recuperação",
      description: "Ganhou 5 ou mais posições durante a corrida em relação ao grid.",
      icon: "🚀",
      category: "Corrida",
      unlocked: Boolean(recoveryRace),
      progressText: recoveryRace
        ? `+${recoveryRace.gridPosition - recoveryRace.finishPosition} posições no ${recoveryRace.race?.name || "GP"}`
        : "Avançar +5 posições em uma prova",
    },
    {
      id: "RAIN_MASTER",
      title: "Mestre da Chuva",
      description: "Subiu ao pódio em etapa disputada sob clima molhado ou misto.",
      icon: "🌧️",
      category: "Habilidade",
      unlocked: Boolean(wetPodium),
      progressText: wetPodium
        ? `Pódio em pista molhada no ${wetPodium.race?.name || "GP"}`
        : "Pódio em corrida molhada (Chuva/Misto)",
    },
    {
      id: "QUALIFY_SNIPER",
      title: "Sniper de Qualify",
      description: "Cravou a Pole Position no treino classificatório oficial.",
      icon: "🎯",
      category: "Velocidade",
      unlocked: hasPole,
      progressText: hasPole
        ? `${driver.careerPoles || 1} Pole(s) Position`
        : "Conquistar 1 Pole Position",
    },
    {
      id: "HAT_TRICK",
      title: "Hat-Trick Histórico",
      description: "Pole Position, Vitória e Volta Mais Rápida na mesma corrida.",
      icon: "⚡",
      category: "Maestria",
      unlocked: Boolean(hatTrick),
      progressText: hatTrick
        ? `Dominou o ${hatTrick.race?.name || "GP"}`
        : "Pole + Vitória + Melhor Volta no mesmo GP",
    },
    {
      id: "IRON_WALL",
      title: "Muralha Inabalável",
      description: "Pontuou no Top 10 em 3 ou mais corridas consecutivas.",
      icon: "🛡️",
      category: "Consistência",
      unlocked: hasIronWall,
      progressText: hasIronWall
        ? "Sequência de ferro conquistada!"
        : `${Math.min(maxConsecutivePoints, 3)}/3 corridas seguidas no Top 10`,
    },
    {
      id: "TEST_PILOT",
      title: "Piloto de Testes",
      description: "Concluiu 4 ou mais sessões de treinos livres para a escuderia.",
      icon: "🛠️",
      category: "Dedicação",
      unlocked: hasTestPilot,
      progressText: `${Math.min(completedPracticeCount, 4)}/4 Treinos Livres`,
    },
    {
      id: "VETERAN_LVL5",
      title: "Veterano do Grid",
      description: "Alcançou o Nível 5 de carreira e distribuição de atributos.",
      icon: "🎖️",
      category: "Carreira",
      unlocked: hasVeteran,
      progressText: `${driver.level}/5 Nível`,
    },
  ];
}
