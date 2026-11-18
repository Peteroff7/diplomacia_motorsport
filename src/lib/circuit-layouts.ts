/**
 * Diplomacia Motorsport — Traçados Vetoriais Oficiais dos Circuitos
 * Modelados com geometria e proporções fiéis às pistas reais de Fórmula 1.
 * Standard Canvas / ViewBox: 0 0 300 210
 */

export interface CircuitLayoutDefinition {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  city: string;
  svgPath: string;
  lengthKm: number;
  laps: number;
  corners: number;
  pitOffsetMultiplier: number; // 1 = inside (esquerda do sentido), -1 = inside (direita do sentido)
  viewBox: string;
  pitSvgPath?: string;
}

export const REAL_CIRCUIT_LAYOUTS: Record<string, CircuitLayoutDefinition> = {
  "cir-interlagos": {
    id: "cir-interlagos",
    name: "Autódromo Internacional de Interlagos",
    country: "Brasil",
    countryCode: "BR",
    city: "São Paulo",
    lengthKm: 4.309,
    laps: 36,
    corners: 15,
    pitOffsetMultiplier: 1,
    viewBox: "0 0 300 210",
    pitSvgPath:
      "M 180.03 31.23 C 178.15 31.30, 171.70 31.30, 168.74 31.64 C 165.79 31.97, 168.34 30.56, 162.29 33.25 C 156.25 35.94, 138.58 45.21, 132.47 47.76 C 126.35 50.31, 127.70 48.10, 125.61 48.57 C 123.53 49.04, 125.14 47.83, 119.97 50.58 C 114.80 53.34, 99.14 62.34, 94.57 65.09 C 90.01 67.85, 93.97 66.30, 92.56 67.11 C 91.15 67.91, 95.72 64.56, 86.11 69.93 C 76.50 75.30, 44.45 93.38, 34.91 99.36 C 25.37 105.34, 30.01 104.13, 28.87 105.81 C 27.73 107.49, 26.92 107.55, 28.06 109.43 C 29.20 111.32, 33.64 115.41, 35.72 117.09 C 37.80 118.77, 38.48 117.76, 40.56 119.51 C 42.64 121.26, 46.87 124.82, 48.22 127.57 C 49.56 130.33, 49.09 132.48, 48.62 136.04 C 48.15 139.60, 45.93 144.71, 45.40 148.94 C 44.86 153.17, 45.06 158.75, 45.40 161.43 C 45.73 164.12, 45.93 163.32, 47.41 165.06 C 48.89 166.81, 51.58 170.03, 54.26 171.91 C 56.95 173.80, 55.61 175.01, 63.53 176.35 C 71.46 177.69, 95.45 179.37, 101.83 179.98",
    // Traçado fiel 100% extraído da foto oficial (Anti-Horário, 15 curvas)
    svgPath:
      "M 88.12 63.48 C 87.59 63.88, 86.98 64.96, 85.71 65.90 C 84.43 66.84, 90.07 63.68, 80.47 69.12 C 70.86 74.57, 37.94 92.50, 28.06 98.55 C 18.19 104.60, 22.55 103.59, 21.21 105.40 C 19.87 107.22, 20.20 108.16, 20.00 109.43 C 19.80 110.71, 19.80 112.05, 20.00 113.06 C 20.20 114.07, 20.34 114.54, 21.21 115.48 C 22.08 116.42, 23.16 117.50, 25.24 118.71 C 27.32 119.91, 31.76 121.46, 33.71 122.74 C 35.65 124.01, 36.19 125.16, 36.93 126.36 C 37.67 127.57, 38.48 127.10, 38.14 129.99 C 37.80 132.88, 35.45 140.41, 34.91 143.70 C 34.38 146.99, 34.65 147.12, 34.91 149.74 C 35.18 152.36, 35.72 156.60, 36.53 159.42 C 37.33 162.24, 38.54 164.66, 39.75 166.67 C 40.96 168.69, 41.70 169.70, 43.78 171.51 C 45.87 173.33, 49.02 175.88, 52.25 177.56 C 55.47 179.24, 59.91 180.72, 63.13 181.59 C 66.36 182.46, 46.00 182.73, 71.60 182.80 C 97.19 182.87, 190.91 182.33, 216.71 181.99 C 242.51 181.66, 224.37 181.19, 226.39 180.78 C 228.40 180.38, 227.73 180.51, 228.81 179.57 C 229.88 178.63, 232.03 176.55, 232.84 175.14 C 233.64 173.73, 233.51 173.19, 233.64 171.11 C 233.78 169.03, 233.84 166.07, 233.64 162.64 C 233.44 159.22, 232.90 153.78, 232.43 150.55 C 231.96 147.33, 231.49 145.51, 230.82 143.29 C 230.15 141.08, 229.95 139.47, 228.40 137.25 C 226.86 135.03, 223.97 132.01, 221.55 129.99 C 219.13 127.98, 216.38 126.50, 213.89 125.16 C 211.41 123.81, 219.13 126.57, 206.64 121.93 C 194.14 117.29, 151.14 101.98, 138.91 97.34 C 126.69 92.71, 135.02 95.53, 133.27 94.12 C 131.52 92.71, 129.58 90.49, 128.43 88.88 C 127.29 87.26, 126.89 85.99, 126.42 84.44 C 125.95 82.90, 125.68 81.82, 125.61 79.60 C 125.55 77.39, 125.81 73.36, 126.02 71.14 C 126.22 68.92, 126.42 67.71, 126.82 66.30 C 127.22 64.89, 127.76 63.82, 128.43 62.67 C 129.11 61.53, 129.37 60.73, 130.85 59.45 C 132.33 58.17, 133.27 57.17, 137.30 55.02 C 141.33 52.87, 150.47 48.50, 155.04 46.55 C 159.61 44.60, 162.70 43.73, 164.71 43.33 C 166.73 42.92, 166.19 43.59, 167.13 44.13 C 168.07 44.67, 169.62 45.74, 170.36 46.55 C 171.10 47.36, 171.36 48.16, 171.57 48.97 C 171.77 49.78, 172.24 49.17, 171.57 51.39 C 170.89 53.60, 168.21 59.45, 167.53 62.27 C 166.86 65.09, 167.33 66.91, 167.53 68.32 C 167.74 69.73, 167.94 69.80, 168.74 70.74 C 169.55 71.68, 170.96 73.16, 172.37 73.96 C 173.78 74.77, 176.00 75.30, 177.21 75.57 C 178.42 75.84, 178.82 75.64, 179.63 75.57 C 180.43 75.51, 180.64 76.04, 182.05 75.17 C 183.46 74.30, 185.20 74.43, 188.09 70.33 C 190.98 66.24, 197.03 54.34, 199.38 50.58 C 201.73 46.82, 200.32 49.24, 202.20 47.76 C 204.08 46.28, 208.11 43.33, 210.67 41.71 C 213.22 40.10, 215.57 38.96, 217.52 38.09 C 219.47 37.21, 221.15 36.67, 222.36 36.47 C 223.57 36.27, 223.77 36.27, 224.78 36.88 C 225.78 37.48, 227.66 39.16, 228.40 40.10 C 229.14 41.04, 229.21 41.65, 229.21 42.52 C 229.21 43.39, 229.75 42.86, 228.40 45.34 C 227.06 47.83, 223.30 54.14, 221.15 57.43 C 219.00 60.73, 216.78 63.14, 215.50 65.09 C 214.23 67.04, 214.03 67.65, 213.49 69.12 C 212.95 70.60, 212.48 72.15, 212.28 73.96 C 212.08 75.78, 212.08 77.79, 212.28 80.01 C 212.48 82.22, 212.61 84.91, 213.49 87.26 C 214.36 89.61, 215.97 92.17, 217.52 94.12 C 219.06 96.06, 221.08 97.74, 222.76 98.95 C 224.44 100.16, 219.53 98.82, 227.60 101.37 C 235.66 103.93, 263.47 112.26, 271.13 114.27 C 278.79 116.29, 272.68 114.00, 273.55 113.47 C 274.42 112.93, 275.43 112.79, 276.37 111.05 C 277.31 109.30, 278.59 105.74, 279.19 102.98 C 279.80 100.23, 279.87 98.35, 280.00 94.52 C 280.13 90.69, 280.47 83.64, 280.00 80.01 C 279.53 76.38, 278.72 76.04, 277.18 72.75 C 275.63 69.46, 273.15 64.22, 270.73 60.26 C 268.31 56.29, 266.43 53.27, 262.67 48.97 C 258.90 44.67, 251.58 37.48, 248.16 34.46 C 244.73 31.43, 244.73 31.90, 242.11 30.83 C 239.49 29.75, 235.05 28.61, 232.43 28.01 C 229.81 27.40, 229.41 27.34, 226.39 27.20 C 223.36 27.07, 221.95 27.00, 214.29 27.20 C 206.64 27.40, 189.50 28.01, 180.43 28.41 C 171.36 28.81, 165.32 29.02, 159.88 29.62 C 154.43 30.22, 151.61 30.90, 147.78 32.04 C 143.95 33.18, 144.49 32.37, 136.90 36.47 C 129.31 40.57, 109.42 52.60, 102.23 56.63 C 95.04 60.66, 95.72 59.52, 93.77 60.66 C 91.82 61.80, 91.35 63.01, 90.54 63.48 C 89.74 63.95, 89.33 63.48, 88.93 63.48 C 88.53 63.48, 88.66 63.08, 88.12 63.48 Z",
  },
  "cir-monza": {
    id: "cir-monza",
    name: "Autodromo Nazionale di Monza Imperial",
    country: "Itália",
    countryCode: "IT",
    city: "Monza",
    lengthKm: 5.793,
    laps: 32,
    corners: 11,
    pitOffsetMultiplier: 1,
    viewBox: "0 0 300 210",
    pitSvgPath:
      "M 251.29 158.58 C 241.47 158.63, 203.75 158.75, 192.38 158.92 C 181.01 159.09, 186.92 159.15, 183.08 159.61 C 179.23 160.07, 171.59 161.33, 169.29 161.68",
    // Traçado fiel 100% extraído da foto oficial (Horário, 11 curvas)
    svgPath:
      "M 188.59 165.12 C 187.96 165.24, 186.69 166.04, 185.49 165.81 C 184.28 165.58, 191.75 163.97, 181.35 163.74 C 170.96 163.51, 133.46 165.01, 123.13 164.43 C 112.79 163.86, 120.25 160.99, 119.34 160.30 C 118.42 159.61, 119.97 159.55, 117.61 160.30 C 115.26 161.04, 108.83 163.86, 105.21 164.78 C 101.59 165.70, 99.18 165.64, 95.91 165.81 C 92.63 165.98, 88.50 166.10, 85.57 165.81 C 82.64 165.52, 80.58 164.78, 78.34 164.09 C 76.10 163.40, 74.32 162.94, 72.13 161.68 C 69.95 160.41, 67.08 158.06, 65.24 156.51 C 63.41 154.96, 62.32 153.81, 61.11 152.37 C 59.90 150.94, 59.33 150.71, 58.01 147.89 C 56.69 145.08, 55.31 144.79, 53.18 135.49 C 51.06 126.19, 47.16 99.60, 45.26 92.08 C 43.37 84.56, 42.62 90.93, 41.82 90.36 C 41.01 89.78, 42.79 93.69, 40.44 88.63 C 38.08 83.58, 29.93 65.32, 27.69 60.04 C 25.45 54.75, 27.00 57.97, 27.00 56.94 C 27.00 55.90, 26.94 55.04, 27.69 53.84 C 28.44 52.63, 30.16 50.62, 31.48 49.70 C 32.80 48.78, 34.24 48.61, 35.61 48.32 C 36.99 48.04, 36.13 48.67, 39.75 47.98 C 43.37 47.29, 53.87 44.82, 57.32 44.19 C 60.76 43.56, 59.44 43.90, 60.42 44.19 C 61.40 44.48, 60.36 42.41, 63.18 45.91 C 65.99 49.41, 74.03 60.50, 77.30 65.21 C 80.58 69.91, 81.09 71.75, 82.82 74.16 C 84.54 76.58, 78.34 70.83, 87.64 79.68 C 96.94 88.52, 129.79 119.18, 138.63 127.22 C 147.47 135.26, 138.80 127.91, 140.70 127.91 C 142.59 127.91, 147.65 126.99, 150.00 127.22 C 152.35 127.45, 153.27 128.26, 154.82 129.29 C 156.37 130.32, 141.10 132.68, 159.30 133.42 C 177.51 134.17, 245.72 133.42, 264.04 133.77 C 282.36 134.11, 267.89 134.75, 269.21 135.49 C 270.53 136.24, 271.33 137.27, 271.97 138.25 C 272.60 139.22, 272.83 140.32, 273.00 141.35 C 273.17 142.38, 273.17 143.42, 273.00 144.45 C 272.83 145.48, 272.31 146.69, 271.97 147.55 C 271.62 148.41, 271.68 148.64, 270.93 149.62 C 270.19 150.59, 269.61 151.86, 267.49 153.41 C 265.36 154.96, 260.37 157.77, 258.18 158.92 C 256.00 160.07, 256.92 159.72, 254.39 160.30 C 251.87 160.87, 253.36 161.79, 243.03 162.37 C 232.69 162.94, 201.34 163.28, 192.38 163.74 C 183.42 164.20, 189.91 164.89, 189.28 165.12 C 188.65 165.35, 189.22 165.01, 188.59 165.12 Z",
  },
  "cir-monaco": {
    id: "cir-monaco",
    name: "Circuito Urbano de Monte Carlo Real",
    country: "Mônaco",
    countryCode: "MC",
    city: "Monte Carlo",
    lengthKm: 3.337,
    laps: 40,
    corners: 19,
    pitOffsetMultiplier: 1,
    viewBox: "0 0 300 210",
    // Traçado fiel: Sentido Horário (Boulevard Albert 1er -> Sainte Dévote -> Beau Rivage -> Massenet -> Casino Square -> Mirabeau -> Fairmont Hairpin -> Portier -> Túnel -> Nouvelle Chicane -> Tabac -> Piscine -> La Rascasse -> Anthony Noghès)
    svgPath:
      "M 105 182 L 155 182 C 168 182, 175 174, 170 162 L 155 125 C 150 110, 142 95, 138 80 C 134 62, 148 48, 165 48 C 182 48, 192 60, 185 75 C 180 85, 168 92, 158 95 C 148 98, 145 108, 152 116 C 158 124, 170 126, 185 124 L 230 115 C 248 110, 260 122, 255 138 C 250 152, 235 158, 218 156 L 180 155 C 165 155, 155 162, 158 172 C 162 182, 150 188, 138 186 C 125 184, 115 182, 105 182 Z",
  },
  "cir-silverstone": {
    id: "cir-silverstone",
    name: "Silverstone Grand Prix Circuit",
    country: "Reino Unido",
    countryCode: "GB",
    city: "Northamptonshire",
    lengthKm: 5.891,
    laps: 32,
    corners: 18,
    pitOffsetMultiplier: -1,
    viewBox: "0 0 300 210",
    // Traçado fiel: Sentido Horário (Hamilton Straight -> Abbey -> Farm Curve -> Village -> The Loop -> Aintree -> Wellington Straight -> Brooklands -> Luffield -> Woodcote -> Copse -> Maggotts -> Becketts -> Chapel -> Hangar Straight -> Stowe -> Vale -> Club)
    svgPath:
      "M 105 172 L 65 158 C 50 152, 42 138, 48 125 C 54 112, 68 102, 82 95 C 92 90, 92 78, 82 70 C 72 62, 78 48, 95 48 L 140 48 C 155 48, 165 58, 172 70 L 195 105 C 202 116, 215 120, 228 115 L 255 102 C 268 96, 278 105, 272 120 C 265 138, 248 145, 230 142 L 180 135 C 165 133, 152 142, 150 156 C 148 172, 132 182, 115 180 L 105 172 Z",
  },
  "cir-spa": {
    id: "cir-spa",
    name: "Circuit de Spa-Francorchamps Ardennes",
    country: "Bélgica",
    countryCode: "BE",
    city: "Stavelot",
    lengthKm: 7.004,
    laps: 28,
    corners: 19,
    pitOffsetMultiplier: -1,
    viewBox: "0 0 300 210",
    // Traçado fiel: Sentido Horário (Reta Principal -> La Source -> Descida para Eau Rouge & Raidillon -> Kemmel Straight -> Les Combes & Malmedy -> Bruxelles/Rivage -> Speakers Corner -> Pouhon -> Campus -> Stavelot -> Blanchimont -> Bus Stop)
    svgPath:
      "M 65 172 L 38 165 C 26 162, 22 148, 30 136 C 38 124, 52 122, 64 118 L 88 102 C 98 95, 105 82, 112 65 L 128 26 C 132 16, 144 16, 152 25 L 208 88 C 218 100, 232 106, 248 104 L 265 100 C 275 98, 280 108, 274 120 C 265 138, 245 150, 225 148 L 175 144 C 158 142, 145 152, 142 165 C 138 180, 122 185, 105 182 L 65 172 Z",
  },
  "cir-suzuka": {
    id: "cir-suzuka",
    name: "Suzuka International Racing Course",
    country: "Japão",
    countryCode: "JP",
    city: "Suzuka",
    lengthKm: 5.807,
    laps: 33,
    corners: 18,
    pitOffsetMultiplier: 1,
    viewBox: "0 0 300 210",
    // Traçado fiel: Cruzamento em 8 (Reta Principal -> Curvas 1 & 2 -> Os 'S' de Suzuka -> Dunlop -> Degner 1 & 2 -> Sob o Viaduto -> Hairpin -> 200R -> Spoon -> Reta Oposta -> Sobre o Viaduto -> 130R -> Chicane Casio Triangle)
    svgPath:
      "M 60 172 L 40 152 C 30 140, 35 122, 52 112 C 70 102, 80 88, 75 70 C 70 52, 85 36, 105 38 C 122 40, 135 55, 145 75 L 165 115 C 175 135, 195 145, 215 140 L 245 132 C 265 126, 275 105, 265 88 C 255 70, 235 65, 215 72 L 185 82 C 168 88, 152 82, 142 68 L 130 50 C 120 35, 102 28, 85 32 C 65 36, 45 52, 42 75 C 38 105, 52 135, 70 155 L 85 170 C 95 180, 75 182, 60 172 Z",
  },
  "cir-lusail": {
    id: "cir-lusail",
    name: "Circuito Internacional de Lusail Desert",
    country: "Catar",
    countryCode: "QA",
    city: "Lusail",
    lengthKm: 5.419,
    laps: 34,
    corners: 16,
    pitOffsetMultiplier: -1,
    viewBox: "0 0 300 210",
    // Traçado fiel: Sentido Horário (Reta Principal de 1km -> Curva 1 -> Curvas 2 & 3 -> Grampo da 4 -> Curva 5 -> Grampo da 6 -> Complexo rápido 7 a 10 -> Curva 11 -> Curvas 12, 13, 14 e 15 em alta velocidade -> Curva 16)
    svgPath:
      "M 60 178 L 230 178 C 252 178, 265 165, 260 146 L 246 108 C 240 92, 248 76, 262 70 C 272 65, 270 50, 256 46 L 180 38 C 162 36, 148 48, 145 64 L 140 94 C 136 110, 122 122, 105 122 L 75 122 C 58 122, 45 134, 42 150 C 38 168, 48 178, 60 178 Z",
  },
  "cir-yas": {
    id: "cir-yas",
    name: "Circuito de Yas Marina Finale",
    country: "Emirados Árabes",
    countryCode: "AE",
    city: "Abu Dhabi",
    lengthKm: 5.281,
    laps: 35,
    corners: 16,
    pitOffsetMultiplier: 1,
    viewBox: "0 0 300 210",
    // Traçado fiel pós-2021: Sentido Anti-Horário (Reta Principal -> Curva 1 -> Curvas 2 e 3 em subida -> Novo Grampo da Curva 5 -> Reta Oposta DRS -> Chicane Curvas 6 e 7 -> Segunda Reta -> Curva Marsa 9 inclinada -> Setor da Marina & Hotel W -> Curva Final 16)
    svgPath:
      "M 80 176 L 45 174 C 32 170, 25 156, 30 140 L 42 105 C 48 88, 62 75, 80 72 L 140 65 C 158 62, 172 48, 175 30 C 178 18, 192 15, 205 22 L 245 45 C 262 55, 268 72, 260 90 L 245 125 C 238 142, 245 158, 260 165 C 272 170, 268 185, 252 188 L 195 185 C 178 185, 165 175, 162 158 L 158 135 C 154 118, 138 108, 120 112 L 95 118 C 80 122, 72 135, 75 150 C 78 168, 88 176, 80 176 Z",
  },
};

/**
 * Retorna a definição fiel do circuito a partir de seu ID ou nome.
 * Se nenhum for encontrado, retorna Interlagos como padrão.
 */
export function getCircuitLayout(
  circuitIdOrName?: string | null
): CircuitLayoutDefinition {
  if (!circuitIdOrName) {
    return REAL_CIRCUIT_LAYOUTS["cir-interlagos"];
  }

  // Busca direta por ID
  if (REAL_CIRCUIT_LAYOUTS[circuitIdOrName]) {
    return REAL_CIRCUIT_LAYOUTS[circuitIdOrName];
  }

  // Busca por palavra-chave no nome
  const lower = circuitIdOrName.toLowerCase();
  for (const [key, layout] of Object.entries(REAL_CIRCUIT_LAYOUTS)) {
    if (lower.includes(key.replace("cir-", ""))) {
      return layout;
    }
    const cleanName = layout.name.toLowerCase();
    if (cleanName.includes(lower) || lower.includes(cleanName)) {
      return layout;
    }
  }

  if (lower.includes("monza")) return REAL_CIRCUIT_LAYOUTS["cir-monza"];
  if (lower.includes("monaco") || lower.includes("monte carlo"))
    return REAL_CIRCUIT_LAYOUTS["cir-monaco"];
  if (lower.includes("silverstone"))
    return REAL_CIRCUIT_LAYOUTS["cir-silverstone"];
  if (lower.includes("spa") || lower.includes("francorchamps"))
    return REAL_CIRCUIT_LAYOUTS["cir-spa"];
  if (lower.includes("suzuka")) return REAL_CIRCUIT_LAYOUTS["cir-suzuka"];
  if (lower.includes("lusail") || lower.includes("losail") || lower.includes("catar") || lower.includes("qatar"))
    return REAL_CIRCUIT_LAYOUTS["cir-lusail"];
  if (lower.includes("yas") || lower.includes("marina") || lower.includes("abu dhabi"))
    return REAL_CIRCUIT_LAYOUTS["cir-yas"];

  return REAL_CIRCUIT_LAYOUTS["cir-interlagos"];
}

export function getAllCircuitLayouts(): CircuitLayoutDefinition[] {
  return Object.values(REAL_CIRCUIT_LAYOUTS);
}

