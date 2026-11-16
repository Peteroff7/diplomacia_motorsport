import fs from "fs";
import path from "path";
import zlib from "zlib";

const publicDir = path.resolve(process.cwd(), "public");
const iconsDir = path.resolve(publicDir, "icons");

if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir, { recursive: true });

// SVG Master Icon
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#141824" />
      <stop offset="50%" stop-color="#08090E" />
      <stop offset="100%" stop-color="#030407" />
    </linearGradient>
    <linearGradient id="redGlow" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#E10600" />
      <stop offset="100%" stop-color="#FF3B30" />
    </linearGradient>
    <linearGradient id="goldGlow" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F59E0B" />
      <stop offset="100%" stop-color="#D97706" />
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="8" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>

  <!-- Fundo Arredondado -->
  <rect width="512" height="512" rx="108" fill="url(#bg)" />
  <rect width="504" height="504" x="4" y="4" rx="104" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="4" />

  <!-- Faixas Dinâmicas de Velocidade (Chevrons) -->
  <path d="M70 120 L130 120 L80 392 L20 392 Z" fill="#E10600" opacity="0.35" />
  <path d="M120 120 L180 120 L130 392 L70 392 Z" fill="#E10600" opacity="0.75" />
  <path d="M170 120 L230 120 L180 392 L120 392 Z" fill="#E10600" />

  <!-- Monograma Estilizado DP -->
  <!-- D -->
  <path d="M180 140 L280 140 C345 140 380 175 380 230 C380 285 345 320 280 320 L220 320 L200 372 L140 372 Z M230 200 L230 260 L275 260 C300 260 315 250 315 230 C315 210 300 200 275 200 Z" fill="#FFFFFF" filter="url(#glow)" />

  <!-- P Accent / Asa Superior Vermelha -->
  <path d="M300 160 L440 160 C475 160 495 180 495 215 C495 250 475 270 440 270 L340 270 L320 320 L270 320 Z M350 200 L350 230 L425 230 C438 230 445 225 445 215 C445 205 438 200 425 200 Z" fill="url(#redGlow)" opacity="0.95" />

  <!-- Detalhe da Estrela / Coroa Motorsport -->
  <circle cx="430" cy="115" r="14" fill="#F59E0B" filter="url(#glow)" />
  <circle cx="465" cy="115" r="9" fill="#F59E0B" opacity="0.7" />
  <circle cx="395" cy="115" r="9" fill="#F59E0B" opacity="0.7" />

  <!-- Subtítulo Racing -->
  <text x="256" y="445" font-family="'Orbitron', 'Segoe UI', Arial, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF" letter-spacing="9" text-anchor="middle">
    MOTORSPORT
  </text>
</svg>`;

fs.writeFileSync(path.join(iconsDir, "icon.svg"), svgContent, "utf8");
fs.writeFileSync(path.join(publicDir, "favicon.svg"), svgContent, "utf8");

/**
 * Cria um arquivo PNG nativo em memória usando scanlines raw e zlib.deflateSync.
 * Cores: Fundo escuro (#08090E), faixas esportivas vermelhas (#E10600),
 * e monograma DP branco/vermelho.
 */
function createMotorsportPng(size, isMaskable = false) {
  // Matriz de pixels RGBA
  const width = size;
  const height = size;
  const buffer = Buffer.alloc(width * height * 4);

  const pad = isMaskable ? Math.round(size * 0.12) : 0;
  const usableWidth = size - pad * 2;
  const usableHeight = size - pad * 2;

  // Preenchimento com gradiente de fundo escuro com bordas arredondadas
  const radius = isMaskable ? 0 : Math.round(size * 0.22);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;

      // Cantos arredondados para não-maskable
      if (!isMaskable) {
        let inCorner = false;
        let dx = 0;
        let dy = 0;
        if (x < radius && y < radius) {
          dx = radius - x;
          dy = radius - y;
          inCorner = true;
        } else if (x > width - radius && y < radius) {
          dx = x - (width - radius);
          dy = radius - y;
          inCorner = true;
        } else if (x < radius && y > height - radius) {
          dx = radius - x;
          dy = y - (height - radius);
          inCorner = true;
        } else if (x > width - radius && y > height - radius) {
          dx = x - (width - radius);
          dy = y - (height - radius);
          inCorner = true;
        }
        if (inCorner && dx * dx + dy * dy > radius * radius) {
          // Transparente fora do raio
          buffer[idx] = 0;
          buffer[idx + 1] = 0;
          buffer[idx + 2] = 0;
          buffer[idx + 3] = 0;
          continue;
        }
      }

      // Fundo degradê sutil do #141824 ao #040508
      const grad = y / height;
      const rBg = Math.round(20 * (1 - grad) + 5 * grad);
      const gBg = Math.round(24 * (1 - grad) + 6 * grad);
      const bBg = Math.round(36 * (1 - grad) + 10 * grad);

      let r = rBg;
      let g = gBg;
      let b = bBg;

      // Normaliza coordenadas na área utilizável
      const nx = (x - pad) / usableWidth;
      const ny = (y - pad) / usableHeight;

      if (nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1) {
        // Faixas de velocidade vermelhas (chevrons inclinados da F1)
        const slantX = nx + (ny - 0.5) * 0.35;
        if (slantX >= 0.16 && slantX <= 0.25 && ny >= 0.22 && ny <= 0.78) {
          r = 180;
          g = 10;
          b = 10;
        } else if (slantX >= 0.28 && slantX <= 0.37 && ny >= 0.22 && ny <= 0.78) {
          r = 225;
          g = 6;
          b = 0;
        }

        // Monograma D (letra branca em destaque)
        const inDVertical = nx >= 0.40 && nx <= 0.48 && ny >= 0.28 && ny <= 0.72;
        const inDTop = nx >= 0.40 && nx <= 0.65 && ny >= 0.28 && ny <= 0.36;
        const inDBottom = nx >= 0.40 && nx <= 0.65 && ny >= 0.64 && ny <= 0.72;
        const dArcX = (nx - 0.62) / 0.16;
        const dArcY = (ny - 0.50) / 0.22;
        const inDArc = dArcX * dArcX + dArcY * dArcY <= 1.0 && nx >= 0.58;
        const inDInnerHole = dArcX * dArcX + dArcY * dArcY <= 0.36 && nx >= 0.56;

        if ((inDVertical || inDTop || inDBottom || inDArc) && !inDInnerHole) {
          r = 255;
          g = 255;
          b = 255;
        }

        // Acento esportivo P / Asa F1 (Vermelho motorsport)
        const inPTop = nx >= 0.62 && nx <= 0.84 && ny >= 0.32 && ny <= 0.40;
        const inPMiddle = nx >= 0.62 && nx <= 0.84 && ny >= 0.48 && ny <= 0.56;
        const inPStem = nx >= 0.62 && nx <= 0.70 && ny >= 0.32 && ny <= 0.72;
        const pArcX = (nx - 0.80) / 0.12;
        const pArcY = (ny - 0.44) / 0.12;
        const inPArc = pArcX * pArcX + pArcY * pArcY <= 1.0 && nx >= 0.76;
        const inPInnerHole = pArcX * pArcX + pArcY * pArcY <= 0.28 && nx >= 0.74;

        if ((inPTop || inPMiddle || inPStem || inPArc) && !inPInnerHole) {
          r = 235;
          g = 20;
          b = 15;
        }

        // Faixa de destaque dourada inferior
        if (ny >= 0.80 && ny <= 0.83 && nx >= 0.25 && nx <= 0.75) {
          r = 245;
          g = 158;
          b = 11;
        }
      }

      buffer[idx] = r;
      buffer[idx + 1] = g;
      buffer[idx + 2] = b;
      buffer[idx + 3] = 255; // Opacidade 100%
    }
  }

  return encodePng(width, height, buffer);
}

function encodePng(width, height, rgbaBuffer) {
  // PNG Signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // Bit depth: 8
  ihdr[9] = 6; // Color type: 6 (RGBA)
  ihdr[10] = 0; // Compression: 0 (deflate)
  ihdr[11] = 0; // Filter: 0 (standard)
  ihdr[12] = 0; // Interlace: 0

  const ihdrChunk = createChunk("IHDR", ihdr);

  // Scanlines com filtro byte 0 por linha
  const rawScanlines = Buffer.alloc(height * (width * 4 + 1));
  let srcOffset = 0;
  let dstOffset = 0;
  const rowSize = width * 4;

  for (let y = 0; y < height; y++) {
    rawScanlines[dstOffset++] = 0; // Filter byte 0 (None)
    rgbaBuffer.copy(rawScanlines, dstOffset, srcOffset, srcOffset + rowSize);
    dstOffset += rowSize;
    srcOffset += rowSize;
  }

  // IDAT chunk
  const compressed = zlib.deflateSync(rawScanlines, { level: 9 });
  const idatChunk = createChunk("IDAT", compressed);

  // IEND chunk
  const iendChunk = createChunk("IEND", Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function createChunk(type, data) {
  const length = data.length;
  const chunk = Buffer.alloc(12 + length);
  chunk.writeUInt32BE(length, 0);
  chunk.write(type, 4, 4, "ascii");
  data.copy(chunk, 8);

  const crcTarget = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = crc32(crcTarget);
  chunk.writeUInt32BE(crc >>> 0, 8 + length);
  return chunk;
}

// CRC32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return c ^ 0xffffffff;
}

// Gera os arquivos necessários
console.log("🏎️ Gerando ícones oficiais do PWA...");
const icon192 = createMotorsportPng(192, false);
fs.writeFileSync(path.join(iconsDir, "icon-192.png"), icon192);

const icon512 = createMotorsportPng(512, false);
fs.writeFileSync(path.join(iconsDir, "icon-512.png"), icon512);

const iconMaskable = createMotorsportPng(512, true);
fs.writeFileSync(path.join(iconsDir, "icon-maskable-512.png"), iconMaskable);

const appleIcon = createMotorsportPng(180, false);
fs.writeFileSync(path.join(iconsDir, "apple-touch-icon.png"), appleIcon);

// Favicon 32x32
const favicon = createMotorsportPng(32, false);
fs.writeFileSync(path.join(publicDir, "favicon.ico"), favicon);

console.log("✅ Ícones gerados com sucesso em public/ e public/icons/!");

