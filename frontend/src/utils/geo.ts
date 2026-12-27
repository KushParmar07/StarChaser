import { GRID, SNAP_POINTS } from '../config';
import type { RegionCell } from '../types';

const EARTH_RADIUS_KM = 6371.0088;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function applyMagneticSnap(rawVal: number): number {
  for (const snap of SNAP_POINTS) {
    if (Math.abs(rawVal - snap) <= 4) return snap;
  }
  return rawVal;
}

export interface GeodesicCircleFeature {
  type: 'Feature';
  properties: Record<string, never>;
  geometry: {
    type: 'Polygon';
    coordinates: [number, number][][];
  };
}

type EdgeClipper = {
  isInside: (p: [number, number]) => boolean;
  intersect: (a: [number, number], b: [number, number]) => [number, number];
};

function clipPolygonByEdge(points: [number, number][], edge: EdgeClipper): [number, number][] {
  if (points.length === 0) return [];
  const output: [number, number][] = [];
  let prev = points[points.length - 1];
  let prevInside = edge.isInside(prev);

  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    const currInside = edge.isInside(curr);
    if (currInside) {
      if (!prevInside) output.push(edge.intersect(prev, curr));
      output.push(curr);
    } else if (prevInside) {
      output.push(edge.intersect(prev, curr));
    }
    prev = curr;
    prevInside = currInside;
  }

  return output;
}

function clipPolygonToRect(
  ring: [number, number][],
  minLon: number,
  maxLon: number,
  minLat: number,
  maxLat: number
): [number, number][] {
  // Strip closing duplicate vertex before clipping
  const open =
    ring.length > 1 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring;

  const edges: EdgeClipper[] = [
    {
      isInside: (p) => p[0] >= minLon,
      intersect: (a, b) => {
        const t = (minLon - a[0]) / (b[0] - a[0] || 1e-12);
        return [minLon, a[1] + t * (b[1] - a[1])];
      },
    },
    {
      isInside: (p) => p[0] <= maxLon,
      intersect: (a, b) => {
        const t = (maxLon - a[0]) / (b[0] - a[0] || 1e-12);
        return [maxLon, a[1] + t * (b[1] - a[1])];
      },
    },
    {
      isInside: (p) => p[1] >= minLat,
      intersect: (a, b) => {
        const t = (minLat - a[1]) / (b[1] - a[1] || 1e-12);
        return [a[0] + t * (b[0] - a[0]), minLat];
      },
    },
    {
      isInside: (p) => p[1] <= maxLat,
      intersect: (a, b) => {
        const t = (maxLat - a[1]) / (b[1] - a[1] || 1e-12);
        return [a[0] + t * (b[0] - a[0]), maxLat];
      },
    },
  ];

  let clipped = open;
  for (const edge of edges) {
    clipped = clipPolygonByEdge(clipped, edge);
    if (clipped.length === 0) return [];
  }

  if (clipped.length < 3) return [];
  clipped.push([clipped[0][0], clipped[0][1]]);
  return clipped;
}

export function createGeodesicCircleGeoJSON(
  centerLat: number,
  centerLon: number,
  radiusKm: number,
  steps = 96
): GeodesicCircleFeature | null {
  const angularDistance = radiusKm / EARTH_RADIUS_KM;
  const lat1 = centerLat * DEG_TO_RAD;
  const lon1 = centerLon * DEG_TO_RAD;
  const ring: [number, number][] = [];

  for (let i = 0; i <= steps; i++) {
    const bearing = (i / steps) * 2 * Math.PI;
    const sinLat2 =
      Math.sin(lat1) * Math.cos(angularDistance) +
      Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearing);
    const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat1),
        Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2)
      );
    ring.push([lon2 * RAD_TO_DEG, lat2 * RAD_TO_DEG]);
  }

  const clipped = clipPolygonToRect(
    ring,
    GRID.START_LONG,
    GRID.END_LONG,
    GRID.START_LAT,
    GRID.END_LAT
  );
  if (clipped.length < 4) return null;

  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [clipped],
    },
  };
}

export function getCircleBounds(
  centerLat: number,
  centerLon: number,
  radiusKm: number
): [[number, number], [number, number]] {
  const dLat = (radiusKm / EARTH_RADIUS_KM) * RAD_TO_DEG;
  const cosLat = Math.max(0.01, Math.cos(centerLat * DEG_TO_RAD));
  const dLon = dLat / cosLat;

  const swLon = Math.max(GRID.START_LONG, centerLon - dLon);
  const swLat = Math.max(GRID.START_LAT, centerLat - dLat);
  const neLon = Math.min(GRID.END_LONG, centerLon + dLon);
  const neLat = Math.min(GRID.END_LAT, centerLat + dLat);

  if (swLon >= neLon || swLat >= neLat) {
    return [
      [GRID.START_LONG, GRID.START_LAT],
      [GRID.END_LONG, GRID.END_LAT],
    ];
  }

  return [
    [swLon, swLat],
    [neLon, neLat],
  ];
}

export function formatCoords(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? 'E' : 'W'}`;
}

export function googleMapsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lon.toFixed(5)}`;
}

export function skyRating(score: number): { label: 'Prime' | 'Good' | 'Fair' | 'Poor'; cls: string } {
  if (score >= 0.8) return { label: 'Prime', cls: 'text-brass border-brass/50 bg-brass/10' };
  if (score >= 0.65) return { label: 'Good', cls: 'text-[#5cd6c6] border-[#5cd6c6]/45 bg-[#5cd6c6]/10' };
  if (score >= 0.45) return { label: 'Fair', cls: 'text-starlight border-starlight/40 bg-starlight/10' };
  return { label: 'Poor', cls: 'text-slateviolet border-borderline bg-obsidian/60' };
}

export function selectDiverseTopSpots(
  pool: RegionCell[],
  hourIdx: number,
  count = 3,
  minDistanceKm = 15
): RegionCell[] {
  const sorted = [...pool].sort((a, b) => (b.scores[hourIdx] ?? 0) - (a.scores[hourIdx] ?? 0));
  const picked: RegionCell[] = [];
  const pickedIds = new Set<string>();

  for (const cell of sorted) {
    if (picked.length >= count) break;
    const isFarEnough = picked.every(
      (existing) => haversineKm(existing.lat, existing.lon, cell.lat, cell.lon) >= minDistanceKm
    );
    if (isFarEnough) {
      picked.push(cell);
      pickedIds.add(cell.id);
    }
  }

  if (picked.length < count) {
    for (const cell of sorted) {
      if (picked.length >= count) break;
      if (!pickedIds.has(cell.id)) {
        picked.push(cell);
        pickedIds.add(cell.id);
      }
    }
  }

  return picked;
}
