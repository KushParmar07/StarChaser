import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import { CARTO_STYLE_URL, GRID, MAP_CONFIG } from '../config';
import type { MapViewHandle, RegionCell, UserLocation } from '../types';
import { createGeodesicCircleGeoJSON, getCircleBounds, type GeodesicCircleFeature } from '../utils/geo';
import { HEATMAP_COORDINATES, renderHeatmapDataUrl } from '../utils/heatmap';

interface MapViewProps {
  mode: 'setup' | 'results';
  hasLocation: boolean;
  userLocation: UserLocation;
  radiusKm: number;
  cells?: RegionCell[];
  hourIdx?: number;
  topSpots?: RegionCell[];
  selectedSpot?: RegionCell | null;
  onSelectSpot?: (cellId: string) => void;
  onFocusSpot?: (cell: RegionCell) => void;
}

const RADIUS_SOURCE_ID = 'radius-circle-source';
const RADIUS_FILL_LAYER_ID = 'radius-circle-fill';
const RADIUS_LINE_LAYER_ID = 'radius-circle-line';
const HEATMAP_SOURCE_ID = 'heatmap-source';
const HEATMAP_LAYER_ID = 'heatmap-layer';
const COVERAGE_MASK_SOURCE_ID = 'coverage-mask-source';
const COVERAGE_MASK_LAYER_ID = 'coverage-mask-fill';
const COVERAGE_BORDER_SOURCE_ID = 'coverage-border-source';
const COVERAGE_BORDER_LAYER_ID = 'coverage-border-line';

const COVERAGE_MASK_GEOJSON = {
  type: 'Feature' as const,
  properties: {},
  geometry: {
    type: 'Polygon' as const,
    coordinates: [
      [
        [-180, -85],
        [180, -85],
        [180, 85],
        [-180, 85],
        [-180, -85],
      ],
      [
        [GRID.START_LONG, GRID.START_LAT],
        [GRID.START_LONG, GRID.END_LAT],
        [GRID.END_LONG, GRID.END_LAT],
        [GRID.END_LONG, GRID.START_LAT],
        [GRID.START_LONG, GRID.START_LAT],
      ],
    ],
  },
};

const COVERAGE_BORDER_GEOJSON = {
  type: 'Feature' as const,
  properties: {},
  geometry: {
    type: 'LineString' as const,
    coordinates: [
      [GRID.START_LONG, GRID.START_LAT],
      [GRID.END_LONG, GRID.START_LAT],
      [GRID.END_LONG, GRID.END_LAT],
      [GRID.START_LONG, GRID.END_LAT],
      [GRID.START_LONG, GRID.START_LAT],
    ],
  },
};

const EMPTY_FEATURE_COLLECTION: { type: 'FeatureCollection'; features: [] } = {
  type: 'FeatureCollection',
  features: [],
};

function findFirstSymbolLayerId(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle()?.layers;
  if (!layers) return undefined;
  return layers.find((layer) => layer.type === 'symbol')?.id;
}

function styleBasemapLayers(map: maplibregl.Map) {
  const layers = map.getStyle()?.layers;
  if (!layers) return;

  for (const layer of layers) {
    const id = layer.id.toLowerCase();
    try {
      if (layer.type === 'fill' && id.includes('water')) {
        map.setPaintProperty(layer.id, 'fill-color', '#0b0914');
      } else if (layer.type === 'line' && (id.includes('boundary') || id.includes('border'))) {
        map.setPaintProperty(layer.id, 'line-opacity', 0.18);
      }
    } catch {
      // Ignore paint properties unsupported by a specific style layer
    }
  }
}

function createPinElement(mode: 'setup' | 'results'): HTMLDivElement {
  const el = document.createElement('div');
  el.style.width = mode === 'setup' ? '8px' : '7px';
  el.style.height = mode === 'setup' ? '8px' : '7px';
  el.style.backgroundColor = mode === 'setup' ? '#E6C77E' : '#C8B6FF';
  el.style.border = '1px solid #09070F';
  el.style.boxShadow =
    mode === 'setup' ? '0 0 10px rgba(230, 199, 126, 0.7)' : '0 0 8px rgba(200, 182, 255, 0.7)';
  el.style.pointerEvents = 'none';
  return el;
}

function createReticleElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.style.width = '44px';
  el.style.height = '44px';
  el.style.pointerEvents = 'none';
  el.innerHTML = `
    <svg viewBox="0 0 44 44" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 0 6px rgba(230,199,126,0.55));">
      <circle cx="22" cy="22" r="12" stroke="#E6C77E" stroke-width="1.4" />
      <line x1="2" y1="22" x2="14" y2="22" stroke="#E6C77E" stroke-width="1.4" />
      <line x1="30" y1="22" x2="42" y2="22" stroke="#E6C77E" stroke-width="1.4" />
      <line x1="22" y1="2" x2="22" y2="14" stroke="#E6C77E" stroke-width="1.4" />
      <line x1="22" y1="30" x2="22" y2="42" stroke="#E6C77E" stroke-width="1.4" />
      <circle cx="22" cy="22" r="2.2" fill="#E6C77E" />
    </svg>
  `;
  return el;
}

function createTopSpotMarkerElement(rank: number, isSelected: boolean): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = `#${rank}`;
  btn.title = `Focus top spot #${rank}`;
  btn.style.fontFamily = '"JetBrains Mono", monospace';
  btn.style.fontSize = '10px';
  btn.style.fontWeight = '600';
  btn.style.lineHeight = '1';
  btn.style.padding = '3px 5px';
  btn.style.borderRadius = '2px';
  btn.style.cursor = 'pointer';
  btn.style.background = isSelected ? 'rgba(230, 199, 126, 0.24)' : 'rgba(9, 7, 15, 0.9)';
  btn.style.border =
    rank === 1 || isSelected ? '1px solid #E6C77E' : '1px solid rgba(200, 182, 255, 0.65)';
  btn.style.color = rank === 1 || isSelected ? '#E6C77E' : '#F3EFFA';
  btn.style.boxShadow = isSelected
    ? '0 0 10px rgba(230, 199, 126, 0.55)'
    : '0 2px 6px rgba(9, 7, 15, 0.8)';
  btn.style.transition = 'transform 0.12s ease, border-color 0.12s ease';
  return btn;
}

export const MapView = forwardRef<MapViewHandle, MapViewProps>(function MapView(
  {
    mode,
    hasLocation,
    userLocation,
    radiusKm,
    cells = [],
    hourIdx = 0,
    topSpots = [],
    selectedSpot = null,
    onSelectSpot,
    onFocusSpot,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleLoadedRef = useRef(false);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const reticleMarkerRef = useRef<maplibregl.Marker | null>(null);
  const topMarkersRef = useRef<maplibregl.Marker[]>([]);
  const cellsRef = useRef<RegionCell[]>(cells);
  const onSelectSpotRef = useRef<typeof onSelectSpot>(onSelectSpot);
  const onFocusSpotRef = useRef<typeof onFocusSpot>(onFocusSpot);
  const hasLocationRef = useRef(hasLocation);
  const userLocationRef = useRef(userLocation);
  const radiusKmRef = useRef(radiusKm);
  const hourIdxRef = useRef(hourIdx);

  cellsRef.current = cells;
  onSelectSpotRef.current = onSelectSpot;
  onFocusSpotRef.current = onFocusSpot;
  hasLocationRef.current = hasLocation;
  userLocationRef.current = userLocation;
  radiusKmRef.current = radiusKm;
  hourIdxRef.current = hourIdx;

  const fitToActiveScope = (animate = true) => {
    const map = mapRef.current;
    if (!map) return;
    if (hasLocationRef.current) {
      const bounds = getCircleBounds(
        userLocationRef.current.lat,
        userLocationRef.current.lon,
        radiusKmRef.current
      );
      map.fitBounds(bounds, {
        padding: 36,
        duration: animate ? 480 : 0,
        maxZoom: 11.5,
      });
    } else {
      map.fitBounds(MAP_CONFIG.regionBounds, {
        padding: 28,
        duration: animate ? 480 : 0,
      });
    }
  };

  useImperativeHandle(ref, () => ({
    zoomIn: () => {
      mapRef.current?.zoomIn({ duration: 220 });
    },
    zoomOut: () => {
      mapRef.current?.zoomOut({ duration: 220 });
    },
    recenter: () => {
      fitToActiveScope(true);
    },
    flyToSpot: (lat: number, lon: number) => {
      const map = mapRef.current;
      if (!map) return;
      map.flyTo({
        center: [lon, lat],
        zoom: Math.max(map.getZoom(), 9.2),
        duration: 550,
      });
    },
  }));

  const syncRadiusLayer = () => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;

    const source = map.getSource(RADIUS_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    const data: { type: 'FeatureCollection'; features: [] } | GeodesicCircleFeature =
      hasLocationRef.current
        ? createGeodesicCircleGeoJSON(
            userLocationRef.current.lat,
            userLocationRef.current.lon,
            radiusKmRef.current
          ) ?? EMPTY_FEATURE_COLLECTION
        : EMPTY_FEATURE_COLLECTION;

    if (source) {
      source.setData(data);
    } else {
      map.addSource(RADIUS_SOURCE_ID, {
        type: 'geojson',
        data,
      });

      if (mode === 'setup') {
        map.addLayer({
          id: RADIUS_FILL_LAYER_ID,
          type: 'fill',
          source: RADIUS_SOURCE_ID,
          paint: {
            'fill-color': '#C8B6FF',
            'fill-opacity': 0.08,
          },
        });
      }

      map.addLayer({
        id: RADIUS_LINE_LAYER_ID,
        type: 'line',
        source: RADIUS_SOURCE_ID,
        paint: {
          'line-color': mode === 'setup' ? '#E6C77E' : '#C8B6FF',
          'line-opacity': mode === 'setup' ? 0.85 : 0.45,
          'line-width': mode === 'setup' ? 1.3 : 1.1,
          'line-dasharray': [4, 4],
        },
      });
    }
  };

  const syncHeatmapLayer = () => {
    if (mode !== 'results') return;
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    if (cellsRef.current.length === 0) return;

    const url = renderHeatmapDataUrl(
      cellsRef.current,
      hourIdxRef.current,
      hasLocationRef.current,
      userLocationRef.current,
      radiusKmRef.current
    );
    if (!url) return;

    const existing = map.getSource(HEATMAP_SOURCE_ID) as maplibregl.ImageSource | undefined;
    if (existing) {
      existing.updateImage({ url, coordinates: HEATMAP_COORDINATES });
      return;
    }

    map.addSource(HEATMAP_SOURCE_ID, {
      type: 'image',
      url,
      coordinates: HEATMAP_COORDINATES,
    });

    const beforeId = findFirstSymbolLayerId(map);
    map.addLayer(
      {
        id: HEATMAP_LAYER_ID,
        type: 'raster',
        source: HEATMAP_SOURCE_ID,
        paint: {
          'raster-opacity': 1,
          'raster-fade-duration': 0,
        },
      },
      beforeId
    );
  };

  const syncCoverageFrame = (map: maplibregl.Map) => {
    const beforeId = findFirstSymbolLayerId(map);

    if (!map.getSource(COVERAGE_MASK_SOURCE_ID)) {
      map.addSource(COVERAGE_MASK_SOURCE_ID, {
        type: 'geojson',
        data: COVERAGE_MASK_GEOJSON,
      });
      map.addLayer(
        {
          id: COVERAGE_MASK_LAYER_ID,
          type: 'fill',
          source: COVERAGE_MASK_SOURCE_ID,
          paint: {
            'fill-color': '#09070F',
            'fill-opacity': 0.44,
          },
        },
        beforeId
      );
    }

    if (!map.getSource(COVERAGE_BORDER_SOURCE_ID)) {
      map.addSource(COVERAGE_BORDER_SOURCE_ID, {
        type: 'geojson',
        data: COVERAGE_BORDER_GEOJSON,
      });
      map.addLayer(
        {
          id: COVERAGE_BORDER_LAYER_ID,
          type: 'line',
          source: COVERAGE_BORDER_SOURCE_ID,
          paint: {
            'line-color': '#C8B6FF',
            'line-opacity': 0.3,
            'line-width': 1,
          },
        },
        beforeId
      );
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    styleLoadedRef.current = false;

    const map = new maplibregl.Map({
      container,
      style: CARTO_STYLE_URL,
      center: MAP_CONFIG.center,
      zoom: 7.4,
      minZoom: MAP_CONFIG.minZoom,
      maxZoom: MAP_CONFIG.maxZoom,
      maxBounds: MAP_CONFIG.maxBounds,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({
        compact: false,
      }),
      'bottom-right'
    );

    mapRef.current = map;

    map.on('load', () => {
      styleLoadedRef.current = true;
      styleBasemapLayers(map);
      syncHeatmapLayer();
      syncCoverageFrame(map);
      syncRadiusLayer();
      fitToActiveScope(false);
    });

    if (mode === 'results') {
      map.on('click', (e) => {
        const list = cellsRef.current;
        if (!list.length || !onSelectSpotRef.current) return;
        const { lat, lng } = e.lngLat;
        const hit = list.find(
          (cell) =>
            lat >= cell.lat_min &&
            lat <= cell.lat_max &&
            lng >= cell.long_min &&
            lng <= cell.long_max
        );
        if (hit) {
          onSelectSpotRef.current(hit.id);
        }
      });
    }

    const observer = new ResizeObserver(() => {
      map.resize();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      reticleMarkerRef.current?.remove();
      reticleMarkerRef.current = null;
      topMarkersRef.current.forEach((m) => m.remove());
      topMarkersRef.current = [];
      styleLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Sync user pin marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!hasLocation) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }

    if (!userMarkerRef.current) {
      userMarkerRef.current = new maplibregl.Marker({
        element: createPinElement(mode),
        anchor: 'center',
      })
        .setLngLat([userLocation.lon, userLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lon, userLocation.lat]);
    }
  }, [mode, hasLocation, userLocation.lat, userLocation.lon]);

  // Sync brass crosshair reticle marker (results mode)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== 'results') return;

    if (!selectedSpot) {
      reticleMarkerRef.current?.remove();
      reticleMarkerRef.current = null;
      return;
    }

    if (!reticleMarkerRef.current) {
      reticleMarkerRef.current = new maplibregl.Marker({
        element: createReticleElement(),
        anchor: 'center',
      })
        .setLngLat([selectedSpot.lon, selectedSpot.lat])
        .addTo(map);
    } else {
      reticleMarkerRef.current.setLngLat([selectedSpot.lon, selectedSpot.lat]);
    }
  }, [mode, selectedSpot]);

  // Sync numbered #1, #2, #3 pins for current hour's Top 3 spots (results mode)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== 'results') return;

    topMarkersRef.current.forEach((m) => m.remove());
    topMarkersRef.current = [];

    topSpots.forEach((spot, index) => {
      const rank = index + 1;
      const isSelected = selectedSpot?.id === spot.id;
      const el = createTopSpotMarkerElement(rank, isSelected);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onFocusSpotRef.current) {
          onFocusSpotRef.current(spot);
        } else {
          onSelectSpotRef.current?.(spot.id);
        }
      });

      const marker = new maplibregl.Marker({
        element: el,
        anchor: 'bottom',
        offset: [0, -14],
      })
        .setLngLat([spot.lon, spot.lat])
        .addTo(map);

      topMarkersRef.current.push(marker);
    });
  }, [mode, topSpots, selectedSpot?.id]);

  // Sync radius overlay & fitBounds on location or radius changes
  useEffect(() => {
    if (!styleLoadedRef.current) return;
    syncRadiusLayer();
    syncHeatmapLayer();
    fitToActiveScope(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLocation, userLocation.lat, userLocation.lon, radiusKm]);

  // Sync heatmap on hourly or data changes
  useEffect(() => {
    if (!styleLoadedRef.current) return;
    syncHeatmapLayer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells, hourIdx]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full ${mode === 'results' ? 'cursor-crosshair' : ''}`}
    />
  );
});
