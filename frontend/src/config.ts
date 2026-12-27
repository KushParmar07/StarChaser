const CARTO_API_KEY = (import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim() || '';

export const DATA_URL =
  (import.meta.env.VITE_DATA_URL as string | undefined)?.trim() ||
  'https://pub-8f0f5bba9b584beeb488426b71b80934.r2.dev/scored_regions.json';

const BASE_CARTO_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
export const CARTO_STYLE_URL = CARTO_API_KEY
  ? `${BASE_CARTO_STYLE}?key=${encodeURIComponent(CARTO_API_KEY)}`
  : BASE_CARTO_STYLE;

export const GRID = {
  START_LAT: 43.221708,
  END_LAT: 44.375833,
  START_LONG: -80.649445,
  END_LONG: -78.282458,
  DELTA_LAT: 0.044389,
  DELTA_LONG: 0.062289,
  ROWS: 26,
  COLS: 38,
} as const;

export const MAP_CONFIG = {
  center: [-79.4659515, 43.7987705] as [number, number],
  maxBounds: [
    [-81.8, 42.4],
    [-77.1, 45.2],
  ] as [[number, number], [number, number]],
  minZoom: 6.5,
  maxZoom: 13,
  regionBounds: [
    [GRID.START_LONG, GRID.START_LAT],
    [GRID.END_LONG, GRID.END_LAT],
  ] as [[number, number], [number, number]],
} as const;

export const SNAP_POINTS = [10, 25, 50, 75, 100, 150, 200] as const;

export const PRESET_CITIES = [
  { name: 'Toronto', lat: 43.6532, lon: -79.3832 },
  { name: 'Mississauga', lat: 43.5789, lon: -79.6583 },
  { name: 'Markham', lat: 43.8668, lon: -79.2663 },
  { name: 'Orangeville', lat: 43.9168, lon: -80.0997 },
  { name: 'Kitchener', lat: 43.4516, lon: -80.4925 },
  { name: 'Guelph', lat: 43.5448, lon: -80.2482 },
  { name: 'Whitby', lat: 43.8975, lon: -78.9429 },
  { name: 'Oshawa', lat: 43.8971, lon: -78.8658 },
] as const;

export const DEFAULT_CITY = PRESET_CITIES[6]; // Whitby

export const LINKS = {
  github: 'https://github.com/KushParmar07/StarChaser',
  linkedin: 'https://linkedin.com/in/kush-parmar-ml',
} as const;
