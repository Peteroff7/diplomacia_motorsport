import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const circuitsData = [
  {
    id: "cir-interlagos",
    name: "Autódromo Internacional de Interlagos",
    country: "Brasil",
    countryCode: "BR",
    city: "São Paulo",
    lengthKm: 4.309,
    laps: 36,
    corners: 15,
    baseLapTimeMs: 70800,
    straightRatio: 0.58,
    overtakingDifficulty: 38,
    tireWearRate: 64,
    weightAero: 0.26,
    weightEngine: 0.28,
    weightTires: 0.24,
    weightChassis: 0.22,
    svgPath:
      "M 88.12 63.48 C 87.59 63.88, 86.98 64.96, 85.71 65.90 C 84.43 66.84, 90.07 63.68, 80.47 69.12 C 70.86 74.57, 37.94 92.50, 28.06 98.55 C 18.19 104.60, 22.55 103.59, 21.21 105.40 C 19.87 107.22, 20.20 108.16, 20.00 109.43 C 19.80 110.71, 19.80 112.05, 20.00 113.06 C 20.20 114.07, 20.34 114.54, 21.21 115.48 C 22.08 116.42, 23.16 117.50, 25.24 118.71 C 27.32 119.91, 31.76 121.46, 33.71 122.74 C 35.65 124.01, 36.19 125.16, 36.93 126.36 C 37.67 127.57, 38.48 127.10, 38.14 129.99 C 37.80 132.88, 35.45 140.41, 34.91 143.70 C 34.38 146.99, 34.65 147.12, 34.91 149.74 C 35.18 152.36, 35.72 156.60, 36.53 159.42 C 37.33 162.24, 38.54 164.66, 39.75 166.67 C 40.96 168.69, 41.70 169.70, 43.78 171.51 C 45.87 173.33, 49.02 175.88, 52.25 177.56 C 55.47 179.24, 59.91 180.72, 63.13 181.59 C 66.36 182.46, 46.00 182.73, 71.60 182.80 C 97.19 182.87, 190.91 182.33, 216.71 181.99 C 242.51 181.66, 224.37 181.19, 226.39 180.78 C 228.40 180.38, 227.73 180.51, 228.81 179.57 C 229.88 178.63, 232.03 176.55, 232.84 175.14 C 233.64 173.73, 233.51 173.19, 233.64 171.11 C 233.78 169.03, 233.84 166.07, 233.64 162.64 C 233.44 159.22, 232.90 153.78, 232.43 150.55 C 231.96 147.33, 231.49 145.51, 230.82 143.29 C 230.15 141.08, 229.95 139.47, 228.40 137.25 C 226.86 135.03, 223.97 132.01, 221.55 129.99 C 219.13 127.98, 216.38 126.50, 213.89 125.16 C 211.41 123.81, 219.13 126.57, 206.64 121.93 C 194.14 117.29, 151.14 101.98, 138.91 97.34 C 126.69 92.71, 135.02 95.53, 133.27 94.12 C 131.52 92.71, 129.58 90.49, 128.43 88.88 C 127.29 87.26, 126.89 85.99, 126.42 84.44 C 125.95 82.90, 125.68 81.82, 125.61 79.60 C 125.55 77.39, 125.81 73.36, 126.02 71.14 C 126.22 68.92, 126.42 67.71, 126.82 66.30 C 127.22 64.89, 127.76 63.82, 128.43 62.67 C 129.11 61.53, 129.37 60.73, 130.85 59.45 C 132.33 58.17, 133.27 57.17, 137.30 55.02 C 141.33 52.87, 150.47 48.50, 155.04 46.55 C 159.61 44.60, 162.70 43.73, 164.71 43.33 C 166.73 42.92, 166.19 43.59, 167.13 44.13 C 168.07 44.67, 169.62 45.74, 170.36 46.55 C 171.10 47.36, 171.36 48.16, 171.57 48.97 C 171.77 49.78, 172.24 49.17, 171.57 51.39 C 170.89 53.60, 168.21 59.45, 167.53 62.27 C 166.86 65.09, 167.33 66.91, 167.53 68.32 C 167.74 69.73, 167.94 69.80, 168.74 70.74 C 169.55 71.68, 170.96 73.16, 172.37 73.96 C 173.78 74.77, 176.00 75.30, 177.21 75.57 C 178.42 75.84, 178.82 75.64, 179.63 75.57 C 180.43 75.51, 180.64 76.04, 182.05 75.17 C 183.46 74.30, 185.20 74.43, 188.09 70.33 C 190.98 66.24, 197.03 54.34, 199.38 50.58 C 201.73 46.82, 200.32 49.24, 202.20 47.76 C 204.08 46.28, 208.11 43.33, 210.67 41.71 C 213.22 40.10, 215.57 38.96, 217.52 38.09 C 219.47 37.21, 221.15 36.67, 222.36 36.47 C 223.57 36.27, 223.77 36.27, 224.78 36.88 C 225.78 37.48, 227.66 39.16, 228.40 40.10 C 229.14 41.04, 229.21 41.65, 229.21 42.52 C 229.21 43.39, 229.75 42.86, 228.40 45.34 C 227.06 47.83, 223.30 54.14, 221.15 57.43 C 219.00 60.73, 216.78 63.14, 215.50 65.09 C 214.23 67.04, 214.03 67.65, 213.49 69.12 C 212.95 70.60, 212.48 72.15, 212.28 73.96 C 212.08 75.78, 212.08 77.79, 212.28 80.01 C 212.48 82.22, 212.61 84.91, 213.49 87.26 C 214.36 89.61, 215.97 92.17, 217.52 94.12 C 219.06 96.06, 221.08 97.74, 222.76 98.95 C 224.44 100.16, 219.53 98.82, 227.60 101.37 C 235.66 103.93, 263.47 112.26, 271.13 114.27 C 278.79 116.29, 272.68 114.00, 273.55 113.47 C 274.42 112.93, 275.43 112.79, 276.37 111.05 C 277.31 109.30, 278.59 105.74, 279.19 102.98 C 279.80 100.23, 279.87 98.35, 280.00 94.52 C 280.13 90.69, 280.47 83.64, 280.00 80.01 C 279.53 76.38, 278.72 76.04, 277.18 72.75 C 275.63 69.46, 273.15 64.22, 270.73 60.26 C 268.31 56.29, 266.43 53.27, 262.67 48.97 C 258.90 44.67, 251.58 37.48, 248.16 34.46 C 244.73 31.43, 244.73 31.90, 242.11 30.83 C 239.49 29.75, 235.05 28.61, 232.43 28.01 C 229.81 27.40, 229.41 27.34, 226.39 27.20 C 223.36 27.07, 221.95 27.00, 214.29 27.20 C 206.64 27.40, 189.50 28.01, 180.43 28.41 C 171.36 28.81, 165.32 29.02, 159.88 29.62 C 154.43 30.22, 151.61 30.90, 147.78 32.04 C 143.95 33.18, 144.49 32.37, 136.90 36.47 C 129.31 40.57, 109.42 52.60, 102.23 56.63 C 95.04 60.66, 95.72 59.52, 93.77 60.66 C 91.82 61.80, 91.35 63.01, 90.54 63.48 C 89.74 63.95, 89.33 63.48, 88.93 63.48 C 88.53 63.48, 88.66 63.08, 88.12 63.48 Z",
  },
  {
    id: "cir-monza",
    name: "Autodromo Nazionale di Monza Imperial",
    country: "Itália",
    countryCode: "IT",
    city: "Monza",
    lengthKm: 5.793,
    laps: 32,
    corners: 11,
    baseLapTimeMs: 80400,
    straightRatio: 0.78,
    overtakingDifficulty: 28,
    tireWearRate: 48,
    weightAero: 0.16,
    weightEngine: 0.44,
    weightTires: 0.2,
    weightChassis: 0.2,
    svgPath:
      "M 188.59 165.12 C 187.96 165.24, 186.69 166.04, 185.49 165.81 C 184.28 165.58, 191.75 163.97, 181.35 163.74 C 170.96 163.51, 133.46 165.01, 123.13 164.43 C 112.79 163.86, 120.25 160.99, 119.34 160.30 C 118.42 159.61, 119.97 159.55, 117.61 160.30 C 115.26 161.04, 108.83 163.86, 105.21 164.78 C 101.59 165.70, 99.18 165.64, 95.91 165.81 C 92.63 165.98, 88.50 166.10, 85.57 165.81 C 82.64 165.52, 80.58 164.78, 78.34 164.09 C 76.10 163.40, 74.32 162.94, 72.13 161.68 C 69.95 160.41, 67.08 158.06, 65.24 156.51 C 63.41 154.96, 62.32 153.81, 61.11 152.37 C 59.90 150.94, 59.33 150.71, 58.01 147.89 C 56.69 145.08, 55.31 144.79, 53.18 135.49 C 51.06 126.19, 47.16 99.60, 45.26 92.08 C 43.37 84.56, 42.62 90.93, 41.82 90.36 C 41.01 89.78, 42.79 93.69, 40.44 88.63 C 38.08 83.58, 29.93 65.32, 27.69 60.04 C 25.45 54.75, 27.00 57.97, 27.00 56.94 C 27.00 55.90, 26.94 55.04, 27.69 53.84 C 28.44 52.63, 30.16 50.62, 31.48 49.70 C 32.80 48.78, 34.24 48.61, 35.61 48.32 C 36.99 48.04, 36.13 48.67, 39.75 47.98 C 43.37 47.29, 53.87 44.82, 57.32 44.19 C 60.76 43.56, 59.44 43.90, 60.42 44.19 C 61.40 44.48, 60.36 42.41, 63.18 45.91 C 65.99 49.41, 74.03 60.50, 77.30 65.21 C 80.58 69.91, 81.09 71.75, 82.82 74.16 C 84.54 76.58, 78.34 70.83, 87.64 79.68 C 96.94 88.52, 129.79 119.18, 138.63 127.22 C 147.47 135.26, 138.80 127.91, 140.70 127.91 C 142.59 127.91, 147.65 126.99, 150.00 127.22 C 152.35 127.45, 153.27 128.26, 154.82 129.29 C 156.37 130.32, 141.10 132.68, 159.30 133.42 C 177.51 134.17, 245.72 133.42, 264.04 133.77 C 282.36 134.11, 267.89 134.75, 269.21 135.49 C 270.53 136.24, 271.33 137.27, 271.97 138.25 C 272.60 139.22, 272.83 140.32, 273.00 141.35 C 273.17 142.38, 273.17 143.42, 273.00 144.45 C 272.83 145.48, 272.31 146.69, 271.97 147.55 C 271.62 148.41, 271.68 148.64, 270.93 149.62 C 270.19 150.59, 269.61 151.86, 267.49 153.41 C 265.36 154.96, 260.37 157.77, 258.18 158.92 C 256.00 160.07, 256.92 159.72, 254.39 160.30 C 251.87 160.87, 253.36 161.79, 243.03 162.37 C 232.69 162.94, 201.34 163.28, 192.38 163.74 C 183.42 164.20, 189.91 164.89, 189.28 165.12 C 188.65 165.35, 189.22 165.01, 188.59 165.12 Z",
  },
  {
    id: "cir-monaco",
    name: "Circuito Urbano de Monte Carlo Real",
    country: "Mônaco",
    countryCode: "MC",
    city: "Monte Carlo",
    lengthKm: 3.337,
    laps: 40,
    corners: 12,
    baseLapTimeMs: 71900,
    straightRatio: 0.32,
    overtakingDifficulty: 88,
    tireWearRate: 36,
    weightAero: 0.36,
    weightEngine: 0.12,
    weightTires: 0.18,
    weightChassis: 0.34,
    svgPath:
      "M 93.71 69.13 C 98.25 65.77, 115.55 52.87, 120.37 49.56 C 125.19 46.25, 121.41 50.08, 122.64 49.28 C 123.86 48.48, 125.19 46.44, 127.74 44.74 C 130.29 43.04, 136.06 40.21, 137.95 39.07 C 139.84 37.94, 136.67 39.21, 139.08 37.94 C 141.49 36.66, 149.39 32.83, 152.41 31.41 C 155.44 30.00, 155.67 30.00, 157.23 29.43 C 158.79 28.86, 160.68 28.25, 161.77 28.01 C 162.85 27.78, 163.14 28.15, 163.75 28.01 C 164.37 27.87, 164.23 27.40, 165.45 27.16 C 166.68 26.92, 169.99 26.78, 171.13 26.59 C 172.26 26.40, 171.13 26.17, 172.26 26.03 C 173.39 25.89, 176.04 26.12, 177.93 25.74 C 179.82 25.37, 181.05 24.89, 183.60 23.76 C 186.15 22.62, 191.07 19.69, 193.24 18.94 C 195.42 18.18, 195.51 18.75, 196.65 19.22 C 197.78 19.69, 199.34 21.02, 200.05 21.77 C 200.76 22.53, 200.76 22.10, 200.90 23.76 C 201.04 25.41, 200.52 29.62, 200.90 31.70 C 201.28 33.78, 198.63 29.90, 203.17 36.24 C 207.71 42.57, 219.90 58.92, 228.12 69.70 C 236.35 80.47, 243.58 89.73, 252.51 100.89 C 261.44 112.04, 276.80 130.57, 281.72 136.62 C 286.63 142.67, 282.09 136.76, 282.00 137.18 C 281.91 137.61, 281.86 138.37, 281.15 139.17 C 280.44 139.97, 278.55 141.44, 277.75 142.01 C 276.94 142.57, 277.18 142.48, 276.33 142.57 C 275.48 142.67, 273.78 143.05, 272.64 142.57 C 271.51 142.10, 270.80 141.15, 269.52 139.74 C 268.25 138.32, 265.93 135.39, 264.99 134.07 C 264.04 132.74, 264.04 133.50, 263.85 131.80 C 263.66 130.10, 269.62 132.36, 263.85 123.86 C 258.09 115.35, 236.06 89.36, 229.26 80.76 C 222.45 72.15, 224.34 74.23, 223.02 72.25 C 221.69 70.26, 224.20 72.63, 221.32 68.85 C 218.43 65.06, 208.98 53.44, 205.72 49.56 C 202.46 45.69, 202.89 46.49, 201.75 45.59 C 200.62 44.69, 200.24 44.51, 198.92 44.18 C 197.59 43.84, 194.90 43.61, 193.81 43.61 C 192.72 43.61, 193.72 44.08, 192.39 44.18 C 191.07 44.27, 187.15 44.08, 185.87 44.18 C 184.60 44.27, 185.45 44.65, 184.74 44.74 C 184.03 44.84, 182.33 44.65, 181.62 44.74 C 180.91 44.84, 182.04 45.03, 180.48 45.31 C 178.92 45.59, 175.66 45.59, 172.26 46.44 C 168.86 47.29, 163.99 48.81, 160.07 50.41 C 156.14 52.02, 151.28 54.67, 148.72 56.08 C 146.17 57.50, 146.08 58.12, 144.75 58.92 C 143.43 59.72, 142.67 59.68, 140.78 60.91 C 138.89 62.13, 135.02 65.02, 133.41 66.29 C 131.80 67.57, 131.95 67.33, 131.14 68.56 C 130.34 69.79, 129.21 70.97, 128.59 73.67 C 127.98 76.36, 127.93 82.17, 127.46 84.73 C 126.98 87.28, 126.79 87.51, 125.76 88.98 C 124.72 90.44, 126.42 88.98, 121.22 93.52 C 116.02 98.05, 99.53 112.18, 94.56 116.20 C 89.60 120.22, 92.53 117.38, 91.44 117.62 C 90.36 117.85, 88.99 117.71, 88.04 117.62 C 87.10 117.52, 87.05 117.62, 85.77 117.05 C 84.50 116.48, 81.71 114.69, 80.38 114.22 C 79.06 113.74, 78.87 113.93, 77.83 114.22 C 76.79 114.50, 75.14 115.26, 74.15 115.92 C 73.15 116.58, 74.76 114.40, 71.88 118.19 C 68.99 121.97, 60.58 132.84, 56.85 138.60 C 53.11 144.37, 51.27 148.05, 49.48 152.78 C 47.68 157.51, 46.50 161.71, 46.07 166.96 C 45.65 172.21, 46.97 181.04, 46.92 184.26 C 46.88 187.47, 46.64 185.25, 45.79 186.24 C 44.94 187.23, 42.76 189.41, 41.82 190.21 C 40.87 191.02, 40.64 190.97, 40.12 191.06 C 39.60 191.16, 39.22 190.97, 38.70 190.78 C 38.18 190.59, 38.61 191.35, 37.00 189.93 C 35.39 188.51, 31.00 184.30, 29.06 182.27 C 27.12 180.24, 26.41 179.34, 25.37 177.73 C 24.33 176.13, 23.44 174.14, 22.82 172.63 C 22.21 171.12, 22.49 170.46, 21.69 168.66 C 20.88 166.86, 18.61 163.23, 18.00 161.85 C 17.39 160.48, 17.39 161.38, 18.00 160.44 C 18.61 159.49, 20.84 156.99, 21.69 156.18 C 22.54 155.38, 22.21 156.37, 23.10 155.62 C 24.00 154.86, 24.47 156.61, 27.07 151.65 C 29.67 146.68, 35.77 131.37, 38.70 125.84 C 41.63 120.31, 41.91 121.68, 44.66 118.47 C 47.40 115.26, 48.01 113.93, 55.15 106.56 C 62.28 99.19, 81.14 80.38, 87.47 74.23 C 93.81 68.09, 92.11 70.55, 93.15 69.70 C 94.18 68.85, 89.18 72.48, 93.71 69.13 Z",
  },
  {
    id: "cir-silverstone",
    name: "Silverstone Grand Prix Circuit",
    country: "Reino Unido",
    countryCode: "GB",
    city: "Northamptonshire",
    lengthKm: 5.891,
    laps: 32,
    corners: 18,
    baseLapTimeMs: 87200,
    straightRatio: 0.56,
    overtakingDifficulty: 45,
    tireWearRate: 76,
    weightAero: 0.36,
    weightEngine: 0.24,
    weightTires: 0.24,
    weightChassis: 0.16,
    svgPath:
      "M 105 172 L 65 158 C 50 152, 42 138, 48 125 C 54 112, 68 102, 82 95 C 92 90, 92 78, 82 70 C 72 62, 78 48, 95 48 L 140 48 C 155 48, 165 58, 172 70 L 195 105 C 202 116, 215 120, 228 115 L 255 102 C 268 96, 278 105, 272 120 C 265 138, 248 145, 230 142 L 180 135 C 165 133, 152 142, 150 156 C 148 172, 132 182, 115 180 L 105 172 Z",
  },
  {
    id: "cir-spa",
    name: "Circuit de Spa-Francorchamps Ardennes",
    country: "Bélgica",
    countryCode: "BE",
    city: "Stavelot",
    lengthKm: 7.004,
    laps: 28,
    corners: 19,
    baseLapTimeMs: 104500,
    straightRatio: 0.66,
    overtakingDifficulty: 32,
    tireWearRate: 70,
    weightAero: 0.3,
    weightEngine: 0.32,
    weightTires: 0.22,
    weightChassis: 0.16,
    svgPath:
      "M 65 172 L 38 165 C 26 162, 22 148, 30 136 C 38 124, 52 122, 64 118 L 88 102 C 98 95, 105 82, 112 65 L 128 26 C 132 16, 144 16, 152 25 L 208 88 C 218 100, 232 106, 248 104 L 265 100 C 275 98, 280 108, 274 120 C 265 138, 245 150, 225 148 L 175 144 C 158 142, 145 152, 142 165 C 138 180, 122 185, 105 182 L 65 172 Z",
  },
  {
    id: "cir-suzuka",
    name: "Suzuka International Racing Course",
    country: "Japão",
    countryCode: "JP",
    city: "Suzuka",
    lengthKm: 5.807,
    laps: 33,
    corners: 18,
    baseLapTimeMs: 89600,
    straightRatio: 0.52,
    overtakingDifficulty: 58,
    tireWearRate: 74,
    weightAero: 0.35,
    weightEngine: 0.22,
    weightTires: 0.25,
    weightChassis: 0.18,
    svgPath:
      "M 60 172 L 40 152 C 30 140, 35 122, 52 112 C 70 102, 80 88, 75 70 C 70 52, 85 36, 105 38 C 122 40, 135 55, 145 75 L 165 115 C 175 135, 195 145, 215 140 L 245 132 C 265 126, 275 105, 265 88 C 255 70, 235 65, 215 72 L 185 82 C 168 88, 152 82, 142 68 L 130 50 C 120 35, 102 28, 85 32 C 65 36, 45 52, 42 75 C 38 105, 52 135, 70 155 L 85 170 C 95 180, 75 182, 60 172 Z",
  },
  {
    id: "cir-lusail",
    name: "Circuito Internacional de Lusail Desert",
    country: "Catar",
    countryCode: "QA",
    city: "Lusail",
    lengthKm: 5.419,
    laps: 34,
    corners: 16,
    baseLapTimeMs: 82300,
    straightRatio: 0.54,
    overtakingDifficulty: 52,
    tireWearRate: 84,
    weightAero: 0.3,
    weightEngine: 0.2,
    weightTires: 0.32,
    weightChassis: 0.18,
    svgPath:
      "M 60 178 L 230 178 C 252 178, 265 165, 260 146 L 246 108 C 240 92, 248 76, 262 70 C 272 65, 270 50, 256 46 L 180 38 C 162 36, 148 48, 145 64 L 140 94 C 136 110, 122 122, 105 122 L 75 122 C 58 122, 45 134, 42 150 C 38 168, 48 178, 60 178 Z",
  },
  {
    id: "cir-yas",
    name: "Circuito de Yas Marina Finale",
    country: "Emirados Árabes",
    countryCode: "AE",
    city: "Abu Dhabi",
    lengthKm: 5.281,
    laps: 35,
    corners: 16,
    baseLapTimeMs: 84800,
    straightRatio: 0.62,
    overtakingDifficulty: 46,
    tireWearRate: 56,
    weightAero: 0.25,
    weightEngine: 0.28,
    weightTires: 0.22,
    weightChassis: 0.25,
    svgPath:
      "M 80 176 L 45 174 C 32 170, 25 156, 30 140 L 42 105 C 48 88, 62 75, 80 72 L 140 65 C 158 62, 172 48, 175 30 C 178 18, 192 15, 205 22 L 245 45 C 262 55, 268 72, 260 90 L 245 125 C 238 142, 245 158, 260 165 C 272 170, 268 185, 252 188 L 195 185 C 178 185, 165 175, 162 158 L 158 135 C 154 118, 138 108, 120 112 L 95 118 C 80 122, 72 135, 75 150 C 78 168, 88 176, 80 176 Z",
  },
];

const racesCalendar = [
  {
    id: "race-1",
    circuitId: "cir-interlagos",
    roundNumber: 1,
    name: "Grande Prêmio do Brasil — Interlagos",
    scheduledAt: new Date("2026-11-15T20:00:00-03:00"),
    weather: "DRY",
    seed: "diplomacia-2026-r1-interlagos",
  },
  {
    id: "race-2",
    circuitId: "cir-monza",
    roundNumber: 2,
    name: "Grande Prêmio da Itália — Monza Imperial",
    scheduledAt: new Date("2026-11-18T20:00:00-03:00"),
    weather: "MIXED",
    seed: "diplomacia-2026-r2-monza",
  },
  {
    id: "race-3",
    circuitId: "cir-monaco",
    roundNumber: 3,
    name: "Grande Prêmio de Mônaco — Monte Carlo",
    scheduledAt: new Date("2026-11-22T20:00:00-03:00"),
    weather: "DRY",
    seed: "diplomacia-2026-r3-monaco",
  },
  {
    id: "race-4",
    circuitId: "cir-silverstone",
    roundNumber: 4,
    name: "Grande Prêmio da Grã-Bretanha — Silverstone",
    scheduledAt: new Date("2026-11-25T20:00:00-03:00"),
    weather: "LIGHT_RAIN",
    seed: "diplomacia-2026-r4-silverstone",
  },
  {
    id: "race-5",
    circuitId: "cir-spa",
    roundNumber: 5,
    name: "Grande Prêmio da Bélgica — Spa-Francorchamps",
    scheduledAt: new Date("2026-11-29T20:00:00-03:00"),
    weather: "MIXED",
    seed: "diplomacia-2026-r5-spa",
  },
  {
    id: "race-6",
    circuitId: "cir-suzuka",
    roundNumber: 6,
    name: "Grande Prêmio do Japão — Suzuka",
    scheduledAt: new Date("2026-12-02T20:00:00-03:00"),
    weather: "DRY",
    seed: "diplomacia-2026-r6-suzuka",
  },
  {
    id: "race-7",
    circuitId: "cir-lusail",
    roundNumber: 7,
    name: "Grande Prêmio do Catar — Lusail Night Race",
    scheduledAt: new Date("2026-12-06T20:00:00-03:00"),
    weather: "DRY",
    seed: "diplomacia-2026-r7-lusail",
  },
  {
    id: "race-8",
    circuitId: "cir-yas",
    roundNumber: 8,
    name: "Grande Prêmio de Abu Dhabi — Final da Temporada",
    scheduledAt: new Date("2026-12-09T20:00:00-03:00"),
    weather: "DRY",
    seed: "diplomacia-2026-r8-yas",
  },
];

async function main() {
  const forceReset = process.argv.includes("--reset");
  const existingSeasons = await prisma.season.count();

  if (forceReset) {
    console.log("🧹 Reiniciando banco de dados completo (--reset)...");
    await prisma.auditLog.deleteMany();
    await prisma.championshipStanding.deleteMany();
    await prisma.experienceHistory.deleteMany();
    await prisma.raceEvent.deleteMany();
    await prisma.raceResult.deleteMany();
    await prisma.driverAttributes.deleteMany();
    await prisma.driver.deleteMany();
    await prisma.teamDevelopment.deleteMany();
    await prisma.car.deleteMany();
    await prisma.team.deleteMany();
    await prisma.race.deleteMany();
    await prisma.circuit.deleteMany();
    await prisma.season.deleteMany();
    await prisma.user.deleteMany();
  } else if (existingSeasons > 0) {
    console.log(
      "🏎️ Temporada já ativa no banco (Neon/Produção). Preservando dados da temporada e verificando circuitos/admin..."
    );
    await prisma.user.upsert({
      where: { email: "admin@dpmotor.com" },
      update: { role: "ADMIN" },
      create: {
        id: "user-admin",
        name: "Administração Oficial (FIA Diplomacia)",
        email: "admin@dpmotor.com",
        role: "ADMIN",
      },
    });
    for (const c of circuitsData) {
      await prisma.circuit.upsert({
        where: { id: c.id },
        update: {
          svgPath: c.svgPath,
          corners: c.corners,
          lengthKm: c.lengthKm,
          baseLapTimeMs: c.baseLapTimeMs,
        },
        create: c,
      });
    }
    // Remove pilotos não vinculados a escuderias aprovadas da tabela de classificação
    await prisma.championshipStanding.deleteMany({
      where: {
        type: "DRIVER",
        driver: {
          OR: [
            { teamId: null },
            { team: { status: { not: "APPROVED" } } },
          ],
        },
      },
    });
    console.log("✅ Dados da temporada preservados com sucesso!");
    return;
  }

  console.log("🏎️ Inicializando temporada limpa do Diplomacia Motorsport...");

  // 1. Cria o Administrador Oficial (admin@dpmotor.com)
  await prisma.user.upsert({
    where: { email: "admin@dpmotor.com" },
    update: { role: "ADMIN" },
    create: {
      id: "user-admin",
      name: "Administração Oficial (FIA Diplomacia)",
      email: "admin@dpmotor.com",
      role: "ADMIN",
    },
  });

  // 2. Cria Temporada Oficial I — 2026 Ativa
  const activeSeason = await prisma.season.create({
    data: {
      id: "season-1",
      number: 1,
      year: 2026,
      name: "Temporada Oficial I — Diplomacia 2026",
      status: "ACTIVE",
      registrationOpen: true,
      maxTeams: 10,
      teamCreationCost: 500000,
      maxDevPointsPerTeam: 24,
      maxAttrPointsPerDriver: 15,
      regulationSummary:
        "Regulamento Oficial v1.0: Grid de 10 escuderias (20 pilotos titulares), criação mediante aprovação administrativa e confirmação de pagamento no Diplomacia.",
    },
  });

  // 3. Cria os 8 Circuitos Oficiais do Campeonato
  for (const c of circuitsData) {
    await prisma.circuit.upsert({
      where: { id: c.id },
      update: c,
      create: c,
    });
  }

  // 4. Cria o Calendário Oficial de 8 Etapas
  for (const rc of racesCalendar) {
    await prisma.race.create({
      data: {
        id: rc.id,
        seasonId: activeSeason.id,
        circuitId: rc.circuitId,
        roundNumber: rc.roundNumber,
        name: rc.name,
        scheduledAt: rc.scheduledAt,
        weather: rc.weather,
        status: "SCHEDULED",
        randomSeed: rc.seed,
      },
    });
  }

  console.log(
    "✅ Banco inicializado (0 pilotos/escuderias), admin@dpmotor.com configurado e 8 etapas prontas!"
  );
}

main()
  .catch((e) => {
    console.error("Erro no seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
