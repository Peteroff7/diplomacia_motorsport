/**
 * Gerador Pseudoaleatório Determinístico (Mulberry32 + Box-Muller)
 * Permite auditoria e reprodução exata de qualquer corrida a partir da randomSeed.
 */
export class SeededRandom {
  private state: number;

  constructor(seedStr: string) {
    let h = 1779033703 ^ seedStr.length;
    for (let i = 0; i < seedStr.length; i++) {
      h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    this.state = h >>> 0 || 123456789;
  }

  /** Retorna float uniforme no intervalo [0, 1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Retorna float uniforme no intervalo [min, max) */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Retorna inteiro no intervalo [min, max] (inclusivo) */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** Distribuição Normal (Gaussiana) usando transformação Box-Muller */
  normal(mean = 0, stdDev = 1): number {
    const u1 = Math.max(1e-7, this.next());
    const u2 = this.next();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return mean + z0 * stdDev;
  }

  /** Escolhe um item de um array */
  pick<T>(items: T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }
}

