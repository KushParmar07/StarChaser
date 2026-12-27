export type ViewId = 'landing' | 'setup' | 'results';

export interface RawRegion {
  lat_min: number;
  lat_max: number;
  long_min: number;
  long_max: number;
  scores: number[];
}

export interface RawScoredRegionsResponse {
  hours: string[];
  regions: Record<string, RawRegion>;
}

export interface RegionCell {
  id: string;
  row: number;
  col: number;
  lat_min: number;
  lat_max: number;
  long_min: number;
  long_max: number;
  lat: number;
  lon: number;
  scores: number[];
}

export interface ParsedHour {
  raw: string;
  tick24h: string;
  tick12h: string;
  time12h: string;
  period: 'AM' | 'PM';
  label12h: string;
  tzAbbr: string;
}

export interface ForecastData {
  hours: ParsedHour[];
  cells: RegionCell[];
}

export interface UserLocation {
  lat: number;
  lon: number;
  name: string;
}

export type DataStatus = 'loading' | 'ready' | 'error';

export interface MapViewHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  recenter: () => void;
  flyToSpot: (lat: number, lon: number) => void;
}
