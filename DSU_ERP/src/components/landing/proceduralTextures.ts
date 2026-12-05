import * as THREE from 'three';

export interface ProceduralTextureSet {
  sandstoneMap: THREE.CanvasTexture;
  sandstoneBump: THREE.CanvasTexture;
  paverMap: THREE.CanvasTexture;
  paverBump: THREE.CanvasTexture;
  teakDoorMap: THREE.CanvasTexture;
  teakDoorBump: THREE.CanvasTexture;
  windowAtlasMap: THREE.CanvasTexture;
  windowEmissiveMap: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  glowSpriteMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D context for procedural textures');
  return [canvas, ctx];
}

function seededNoise(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp, high-resolution procedural PBR maps so close-up architectural
 * fly-through frames stay sharp at any zoom level with zero pixelation.
 */
export function createArchitecturalTextures(maxAnisotropy = 8): ProceduralTextureSet {
  const aniso = Math.min(Math.max(maxAnisotropy, 4), 16);
  const rand = seededNoise(20261205);

  // 1. Cream Sandstone Ashlar Masonry (1024x1024)
  const [stoneCanvas, stoneCtx] = makeCanvas(1024, 1024);
  const [stoneBumpCanvas, stoneBumpCtx] = makeCanvas(1024, 1024);
  stoneCtx.fillStyle = '#cbb692';
  stoneCtx.fillRect(0, 0, 1024, 1024);
  stoneBumpCtx.fillStyle = '#909090';
  stoneBumpCtx.fillRect(0, 0, 1024, 1024);

  const rows = 16;
  const rowH = 1024 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 8;
    const colW = 1024 / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const tone = (rand() - 0.5) * 18;
      const baseR = Math.round(206 + tone);
      const baseG = Math.round(184 + tone * 0.9);
      const baseB = Math.round(145 + tone * 0.75);
      stoneCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      stoneCtx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

      const bumpVal = Math.round(150 + (rand() - 0.5) * 28);
      stoneBumpCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      stoneBumpCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
    }
    // Mortar seam
    stoneCtx.fillStyle = 'rgba(92, 74, 52, 0.34)';
    stoneCtx.fillRect(0, r * rowH, 1024, 2);
    stoneBumpCtx.fillStyle = '#3c3c3c';
    stoneBumpCtx.fillRect(0, r * rowH, 1024, 2);
  }
  // Fine limestone mineral grain
  for (let i = 0; i < 16000; i++) {
    const gx = rand() * 1024;
    const gy = rand() * 1024;
    const size = 1 + rand() * 2;
    const dark = rand() > 0.5;
    stoneCtx.fillStyle = dark ? 'rgba(85,68,46,0.08)' : 'rgba(255,244,220,0.08)';
    stoneCtx.fillRect(gx, gy, size, size);
    stoneBumpCtx.fillStyle = dark ? 'rgba(60,60,60,0.12)' : 'rgba(220,220,220,0.12)';
    stoneBumpCtx.fillRect(gx, gy, size, size);
  }
  const sandstoneMap = configureTexture(stoneCanvas, 3, 2, aniso, true);
  const sandstoneBump = configureTexture(stoneBumpCanvas, 3, 2, aniso, false);

  // 2. Courtyard Flagstone Pavers (1024x1024)
  const [paverCanvas, paverCtx] = makeCanvas(1024, 1024);
  const [paverBumpCanvas, paverBumpCtx] = makeCanvas(1024, 1024);
  paverCtx.fillStyle = '#5a4c3e';
  paverCtx.fillRect(0, 0, 1024, 1024);
  paverBumpCtx.fillStyle = '#383838';
  paverBumpCtx.fillRect(0, 0, 1024, 1024);

  const tileSize = 128;
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const px = tx * tileSize;
      const py = ty * tileSize;
      const warmShift = (rand() - 0.5) * 20;
      const isTerracotta = (tx + ty) % 4 === 0;
      const r = isTerracotta ? 168 + warmShift : 178 + warmShift;
      const g = isTerracotta ? 124 + warmShift * 0.8 : 158 + warmShift * 0.85;
      const b = isTerracotta ? 96 + warmShift * 0.7 : 130 + warmShift * 0.75;
      paverCtx.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
      paverCtx.fillRect(px + 3, py + 3, tileSize - 6, tileSize - 6);

      const bv = Math.round(170 + (rand() - 0.5) * 30);
      paverBumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      paverBumpCtx.fillRect(px + 3, py + 3, tileSize - 6, tileSize - 6);
    }
  }
  for (let i = 0; i < 12000; i++) {
    const gx = rand() * 1024;
    const gy = rand() * 1024;
    paverCtx.fillStyle = rand() > 0.5 ? 'rgba(30,22,15,0.09)' : 'rgba(255,236,204,0.07)';
    paverCtx.fillRect(gx, gy, 2, 2);
  }
  const paverMap = configureTexture(paverCanvas, 8, 14, aniso, true);
  const paverBump = configureTexture(paverBumpCanvas, 8, 14, aniso, false);

  // 3. Carved Teak & Antique Bronze Double Door Leaf (512x1024)
  const [doorCanvas, doorCtx] = makeCanvas(512, 1024);
  const [doorBumpCanvas, doorBumpCtx] = makeCanvas(512, 1024);
  const grad = doorCtx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#5a361e');
  grad.addColorStop(0.5, '#74482a');
  grad.addColorStop(1, '#54321c');
  doorCtx.fillStyle = grad;
  doorCtx.fillRect(0, 0, 512, 1024);

  doorBumpCtx.fillStyle = '#9a9a9a';
  doorBumpCtx.fillRect(0, 0, 512, 1024);

  // Vertical teak grain streaks
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 512;
    const y = rand() * 1024;
    const h = 30 + rand() * 140;
    doorCtx.fillStyle = rand() > 0.45 ? 'rgba(34,19,8,0.22)' : 'rgba(155,105,65,0.18)';
    doorCtx.fillRect(x, y, 1.5, h);
    doorBumpCtx.fillStyle = 'rgba(70,70,70,0.25)';
    doorBumpCtx.fillRect(x, y, 1.5, h);
  }

  // Deep coffered carving grid (4 rows x 2 cols of ornate panels)
  const panelMarginX = 54;
  const panelGap = 28;
  const panelW = (512 - panelMarginX * 2 - panelGap) / 2;
  const panelH = 190;
  for (let row = 0; row < 4; row++) {
    const py = 74 + row * (panelH + 34);
    for (let col = 0; col < 2; col++) {
      const px = panelMarginX + col * (panelW + panelGap);
      // Outer recessed frame
      doorCtx.strokeStyle = '#331c0d';
      doorCtx.lineWidth = 6;
      doorCtx.strokeRect(px, py, panelW, panelH);
      doorBumpCtx.strokeStyle = '#252525';
      doorBumpCtx.lineWidth = 8;
      doorBumpCtx.strokeRect(px, py, panelW, panelH);

      // Inner warm teak & gold bevel
      doorCtx.strokeStyle = '#a37242';
      doorCtx.lineWidth = 3;
      doorCtx.strokeRect(px + 10, py + 10, panelW - 20, panelH - 20);
      doorBumpCtx.strokeStyle = '#d8d8d8';
      doorBumpCtx.lineWidth = 4;
      doorBumpCtx.strokeRect(px + 10, py + 10, panelW - 20, panelH - 20);

      // Carved diamond + antique bronze rosette boss in center
      const cx = px + panelW / 2;
      const cy = py + panelH / 2;
      doorCtx.strokeStyle = '#cfa057';
      doorCtx.lineWidth = 3.5;
      doorCtx.beginPath();
      doorCtx.moveTo(cx, py + 24);
      doorCtx.lineTo(px + panelW - 22, cy);
      doorCtx.lineTo(cx, py + panelH - 24);
      doorCtx.lineTo(px + 22, cy);
      doorCtx.closePath();
      doorCtx.stroke();

      doorBumpCtx.strokeStyle = '#e6e6e6';
      doorBumpCtx.lineWidth = 5;
      doorBumpCtx.beginPath();
      doorBumpCtx.moveTo(cx, py + 24);
      doorBumpCtx.lineTo(px + panelW - 22, cy);
      doorBumpCtx.lineTo(cx, py + panelH - 24);
      doorBumpCtx.lineTo(px + 22, cy);
      doorBumpCtx.closePath();
      doorBumpCtx.stroke();

      // Bronze medallion stud
      const studGrad = doorCtx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 14);
      studGrad.addColorStop(0, '#ffe4a6');
      studGrad.addColorStop(0.5, '#d19944');
      studGrad.addColorStop(1, '#6f481a');
      doorCtx.fillStyle = studGrad;
      doorCtx.beginPath();
      doorCtx.arc(cx, cy, 13, 0, Math.PI * 2);
      doorCtx.fill();

      doorBumpCtx.fillStyle = '#ffffff';
      doorBumpCtx.beginPath();
      doorBumpCtx.arc(cx, cy, 13, 0, Math.PI * 2);
      doorBumpCtx.fill();
    }
  }
  // Outer bronze border & handle ring
  doorCtx.strokeStyle = '#c8984c';
  doorCtx.lineWidth = 8;
  doorCtx.strokeRect(18, 18, 476, 988);
  const teakDoorMap = configureTexture(doorCanvas, 1, 1, aniso, true);
  const teakDoorBump = configureTexture(doorBumpCanvas, 1, 1, aniso, false);
  teakDoorMap.wrapS = THREE.ClampToEdgeWrapping;
  teakDoorMap.wrapT = THREE.ClampToEdgeWrapping;
  teakDoorBump.wrapS = THREE.ClampToEdgeWrapping;
  teakDoorBump.wrapT = THREE.ClampToEdgeWrapping;

  // 4. Classical Multi-Pane Lit Window Texture + Emissive Map (512x512)
  const [winCanvas, winCtx] = makeCanvas(512, 512);
  const [winEmCanvas, winEmCtx] = makeCanvas(512, 512);
  const winGlow = winCtx.createLinearGradient(0, 0, 0, 512);
  winGlow.addColorStop(0, '#ffd89a');
  winGlow.addColorStop(0.45, '#e8a653');
  winGlow.addColorStop(1, '#784824');
  winCtx.fillStyle = winGlow;
  winCtx.fillRect(0, 0, 512, 512);

  const emGlow = winEmCtx.createLinearGradient(0, 0, 0, 512);
  emGlow.addColorStop(0, '#ffd490');
  emGlow.addColorStop(0.5, '#e89d47');
  emGlow.addColorStop(1, '#4a2912');
  winEmCtx.fillStyle = emGlow;
  winEmCtx.fillRect(0, 0, 512, 512);

  // Subtle architectural room depth ceiling bands inside window
  winCtx.fillStyle = 'rgba(42, 24, 14, 0.25)';
  winCtx.fillRect(0, 320, 512, 192);
  winEmCtx.fillStyle = 'rgba(18, 10, 5, 0.35)';
  winEmCtx.fillRect(0, 320, 512, 192);

  // Crisp classical dark sash frame & muntin bars (3 cols x 4 rows)
  const drawGrid = (ctx: CanvasRenderingContext2D, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 512, 24);
    ctx.fillRect(0, 488, 512, 24);
    ctx.fillRect(0, 0, 24, 512);
    ctx.fillRect(488, 0, 24, 512);
    for (let cx = 1; cx < 3; cx++) {
      ctx.fillRect(cx * (512 / 3) - 6, 0, 12, 512);
    }
    for (let cy = 1; cy < 4; cy++) {
      ctx.fillRect(0, cy * (512 / 4) - 6, 512, 12);
    }
  };
  drawGrid(winCtx, '#241b14');
  drawGrid(winEmCtx, '#060402');

  const windowAtlasMap = configureTexture(winCanvas, 1, 1, aniso, true);
  const windowEmissiveMap = configureTexture(winEmCanvas, 1, 1, aniso, true);

  // 5. Water Ripple Normal Map (512x512)
  const [waterCanvas, waterCtx] = makeCanvas(512, 512);
  const imgData = waterCtx.createImageData(512, 512);
  const d = imgData.data;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const u = (x / 512) * Math.PI * 2;
      const v = (y / 512) * Math.PI * 2;
      const dx =
        Math.cos(u * 4 + v * 2) * 0.45 +
        Math.cos(u * 9 - v * 5) * 0.3 +
        Math.sin(u * 13 + v * 11) * 0.25;
      const dy =
        Math.sin(v * 5 - u * 3) * 0.45 +
        Math.cos(v * 8 + u * 6) * 0.3 +
        Math.cos(v * 14 - u * 9) * 0.25;
      const idx = (y * 512 + x) * 4;
      d[idx] = Math.round((dx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((dy * 0.5 + 0.5) * 255);
      d[idx + 2] = 240;
      d[idx + 3] = 255;
    }
  }
  waterCtx.putImageData(imgData, 0, 0);
  const waterNormalMap = configureTexture(waterCanvas, 5, 10, aniso, false);

  // 6. Dusk Lawn Grass Texture (512x512)
  const [grassCanvas, grassCtx] = makeCanvas(512, 512);
  grassCtx.fillStyle = '#1b2619';
  grassCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    const gx = rand() * 512;
    const gy = rand() * 512;
    grassCtx.fillStyle = rand() > 0.5 ? 'rgba(46, 66, 36, 0.35)' : 'rgba(14, 22, 14, 0.4)';
    grassCtx.fillRect(gx, gy, 2, 4);
  }
  const grassMap = configureTexture(grassCanvas, 18, 18, aniso, true);

  // 7. Optical Warm Lantern Halo Sprite (256x256)
  const [glowCanvas, glowCtx] = makeCanvas(256, 256);
  const glowGrad = glowCtx.createRadialGradient(128, 128, 2, 128, 128, 128);
  glowGrad.addColorStop(0, 'rgba(255, 243, 214, 1.0)');
  glowGrad.addColorStop(0.18, 'rgba(255, 198, 112, 0.72)');
  glowGrad.addColorStop(0.45, 'rgba(235, 145, 58, 0.24)');
  glowGrad.addColorStop(0.75, 'rgba(190, 95, 25, 0.06)');
  glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  glowCtx.fillStyle = glowGrad;
  glowCtx.fillRect(0, 0, 256, 256);
  const glowSpriteMap = configureTexture(glowCanvas, 1, 1, aniso, true);
  glowSpriteMap.wrapS = THREE.ClampToEdgeWrapping;
  glowSpriteMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    sandstoneMap,
    sandstoneBump,
    paverMap,
    paverBump,
    teakDoorMap,
    teakDoorBump,
    windowAtlasMap,
    windowEmissiveMap,
    waterNormalMap,
    grassMap,
    glowSpriteMap,
    dispose: () => {
      sandstoneMap.dispose();
      sandstoneBump.dispose();
      paverMap.dispose();
      paverBump.dispose();
      teakDoorMap.dispose();
      teakDoorBump.dispose();
      windowAtlasMap.dispose();
      windowEmissiveMap.dispose();
      waterNormalMap.dispose();
      grassMap.dispose();
      glowSpriteMap.dispose();
    },
  };
}
