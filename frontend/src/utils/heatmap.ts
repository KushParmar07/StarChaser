import { GRID } from '../config';
import type { RegionCell, UserLocation } from '../types';
import { haversineKm } from './geo';

const COLOR_STOPS = [
  { t: 0.0, r: 51, g: 20, b: 92 }, // #33145C
  { t: 0.35, r: 74, g: 43, b: 150 }, // #4A2B96
  { t: 0.52, r: 34, g: 95, b: 168 }, // #225FA8
  { t: 0.68, r: 21, g: 158, b: 154 }, // #159E9A
  { t: 0.78, r: 77, g: 212, b: 164 }, // #4DD4A4
  { t: 0.85, r: 232, g: 200, b: 110 }, // #E8C86E
  { t: 1.0, r: 255, g: 240, b: 168 }, // #FFF0A8
] as const;

const GAUSS_KERNEL = [
  [1, 2, 1],
  [2, 4, 2],
  [1, 2, 1],
] as const;

export const HEATMAP_COORDINATES: [[number, number], [number, number], [number, number], [number, number]] = [
  [GRID.START_LONG, GRID.END_LAT], // top-left
  [GRID.END_LONG, GRID.END_LAT], // top-right
  [GRID.END_LONG, GRID.START_LAT], // bottom-right
  [GRID.START_LONG, GRID.START_LAT], // bottom-left
];

const UPSCALE = 20;
const TEX_W = GRID.COLS * UPSCALE; // 760
const TEX_H = GRID.ROWS * UPSCALE; // 520
const EDGE_FADE_PX = 14;

const INSIDE_ALPHA = 0.56;
const OUTSIDE_ALPHA = 0.15;

let offscreenCanvas: HTMLCanvasElement | null = null;

function getCanvas(): HTMLCanvasElement {
  if (!offscreenCanvas) {
    offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = TEX_W;
    offscreenCanvas.height = TEX_H;
  }
  return offscreenCanvas;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function scoreToRgb(score: number): [number, number, number] {
  const s = Math.max(0, Math.min(1, score));
  for (let i = 0; i < COLOR_STOPS.length - 1; i++) {
    const a = COLOR_STOPS[i];
    const b = COLOR_STOPS[i + 1];
    if (s >= a.t && s <= b.t) {
      const u = (s - a.t) / (b.t - a.t);
      return [
        Math.round(a.r + (b.r - a.r) * u),
        Math.round(a.g + (b.g - a.g) * u),
        Math.round(a.b + (b.b - a.b) * u),
      ];
    }
  }
  return [255, 240, 168];
}

export function renderHeatmapDataUrl(
  cells: RegionCell[],
  hourIdx: number,
  hasLocation: boolean,
  userLocation: UserLocation,
  radiusKm: number
): string {
  const canvas = getCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const totalCells = GRID.ROWS * GRID.COLS;
  const rawScores = new Float32Array(totalCells);
  const gridMask = new Uint8Array(totalCells);

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const score = cell.scores[hourIdx];
    if (score === undefined || Number.isNaN(score)) continue;
    const idx = cell.row * GRID.COLS + cell.col;
    rawScores[idx] = score;
    gridMask[idx] = 1;
  }

  // 1-pass 3x3 Gaussian smooth strictly over land cells
  const smoothScores = new Float32Array(totalCells);
  for (let r = 0; r < GRID.ROWS; r++) {
    for (let c = 0; c < GRID.COLS; c++) {
      const centerIdx = r * GRID.COLS + c;
      if (gridMask[centerIdx] !== 1) continue;

      let sum = 0;
      let wSum = 0;
      for (let dr = -1; dr <= 1; dr++) {
        const nr = r + dr;
        if (nr < 0 || nr >= GRID.ROWS) continue;
        for (let dc = -1; dc <= 1; dc++) {
          const nc = c + dc;
          if (nc < 0 || nc >= GRID.COLS) continue;
          const nIdx = nr * GRID.COLS + nc;
          if (gridMask[nIdx] === 1) {
            const w = GAUSS_KERNEL[dr + 1][dc + 1];
            sum += rawScores[nIdx] * w;
            wSum += w;
          }
        }
      }
      smoothScores[centerIdx] = wSum > 0 ? sum / wSum : rawScores[centerIdx];
    }
  }

  const imageData = ctx.createImageData(TEX_W, TEX_H);
  const data = imageData.data;

  const latSpan = GRID.END_LAT - GRID.START_LAT;
  const lonSpan = GRID.END_LONG - GRID.START_LONG;
  const transitionHalf = 2.0;

  for (let py = 0; py < TEX_H; py++) {
    // py = 0 is North (END_LAT), py = TEX_H - 1 is South (START_LAT)
    const vNorm = 1 - (py + 0.5) / TEX_H;
    const lat = GRID.START_LAT + vNorm * latSpan;
    const gy = vNorm * GRID.ROWS - 0.5;
    const r0 = Math.floor(gy);
    const r1 = r0 + 1;
    const fy = gy - r0;

    const fadeY =
      smoothstep((py + 0.5) / EDGE_FADE_PX) * smoothstep((TEX_H - py - 0.5) / EDGE_FADE_PX);

    for (let px = 0; px < TEX_W; px++) {
      const uNorm = (px + 0.5) / TEX_W;
      const lon = GRID.START_LONG + uNorm * lonSpan;
      const gx = uNorm * GRID.COLS - 0.5;
      const c0 = Math.floor(gx);
      const c1 = c0 + 1;
      const fx = gx - c0;

      const fadeX =
        smoothstep((px + 0.5) / EDGE_FADE_PX) * smoothstep((TEX_W - px - 0.5) / EDGE_FADE_PX);
      const edgeFade = fadeX * fadeY;

      let weightedSum = 0;
      let validWeight = 0;

      const sample = (r: number, c: number, w: number) => {
        if (r < 0 || r >= GRID.ROWS || c < 0 || c >= GRID.COLS) return;
        const idx = r * GRID.COLS + c;
        if (gridMask[idx] === 1) {
          weightedSum += smoothScores[idx] * w;
          validWeight += w;
        }
      };

      sample(r0, c0, (1 - fx) * (1 - fy));
      sample(r0, c1, fx * (1 - fy));
      sample(r1, c0, (1 - fx) * fy);
      sample(r1, c1, fx * fy);

      const outIdx = (py * TEX_W + px) * 4;

      if (validWeight < 0.4) {
        data[outIdx + 3] = 0;
        continue;
      }

      const interpScore = weightedSum / validWeight;
      const shoreFeather = Math.min(1, (validWeight - 0.4) / 0.3);

      let baseAlpha = INSIDE_ALPHA;
      if (hasLocation) {
        const dist = haversineKm(userLocation.lat, userLocation.lon, lat, lon);
        if (dist > radiusKm + transitionHalf) {
          baseAlpha = OUTSIDE_ALPHA;
        } else if (dist > radiusKm - transitionHalf) {
          const t = (dist - (radiusKm - transitionHalf)) / (transitionHalf * 2);
          baseAlpha = INSIDE_ALPHA + (OUTSIDE_ALPHA - INSIDE_ALPHA) * t;
        }
      }

      const [r, g, b] = scoreToRgb(interpScore);
      const finalAlpha = baseAlpha * shoreFeather * edgeFade;
      data[outIdx] = r;
      data[outIdx + 1] = g;
      data[outIdx + 2] = b;
      data[outIdx + 3] = Math.round(finalAlpha * 255);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}
