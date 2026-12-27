import { useCallback, useEffect, useRef, useState } from 'react';
import { DATA_URL, DEFAULT_CITY, GRID } from './config';
import type {
  DataStatus,
  ForecastData,
  RawScoredRegionsResponse,
  RegionCell,
  UserLocation,
  ViewId,
} from './types';
import { parseTorontoHour } from './utils/time';
import { LandingView } from './components/LandingView';
import { Navbar } from './components/Navbar';
import { ResultsView } from './components/ResultsView';
import { SetupView } from './components/SetupView';

function parseForecastPayload(raw: RawScoredRegionsResponse): ForecastData {
  if (!raw || !Array.isArray(raw.hours) || !raw.regions || typeof raw.regions !== 'object') {
    throw new Error('Invalid forecast payload format.');
  }

  const hours = raw.hours.map((iso) => parseTorontoHour(iso));
  const cells: RegionCell[] = [];

  for (const [id, region] of Object.entries(raw.regions)) {
    if (
      typeof region.lat_min !== 'number' ||
      typeof region.lat_max !== 'number' ||
      typeof region.long_min !== 'number' ||
      typeof region.long_max !== 'number' ||
      !Array.isArray(region.scores)
    ) {
      continue;
    }

    const row = Math.max(
      0,
      Math.min(GRID.ROWS - 1, Math.round((region.lat_min - GRID.START_LAT) / GRID.DELTA_LAT))
    );
    const col = Math.max(
      0,
      Math.min(GRID.COLS - 1, Math.round((region.long_min - GRID.START_LONG) / GRID.DELTA_LONG))
    );

    cells.push({
      id,
      row,
      col,
      lat_min: region.lat_min,
      lat_max: region.lat_max,
      long_min: region.long_min,
      long_max: region.long_max,
      lat: (region.lat_min + region.lat_max) / 2,
      lon: (region.long_min + region.long_max) / 2,
      scores: region.scores,
    });
  }

  if (hours.length === 0 || cells.length === 0) {
    throw new Error('Forecast payload contained no usable data.');
  }

  return { hours, cells };
}

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>('landing');
  const [setupCompleted, setSetupCompleted] = useState(false);

  const [hasLocation, setHasLocation] = useState(true);
  const [userLocation, setUserLocation] = useState<UserLocation>({
    lat: DEFAULT_CITY.lat,
    lon: DEFAULT_CITY.lon,
    name: DEFAULT_CITY.name,
  });
  const [selectedRadiusKm, setSelectedRadiusKm] = useState(50);
  const [currentHourIdx, setCurrentHourIdx] = useState(0);

  const [forecastData, setForecastData] = useState<ForecastData | null>(null);
  const [dataStatus, setDataStatus] = useState<DataStatus>('loading');
  const [dataError, setDataError] = useState<string | null>(null);
  const [isGoing, setIsGoing] = useState(false);

  const pendingGoRef = useRef(false);
  const goTimerRef = useRef<number | null>(null);

  const fetchForecast = useCallback(async () => {
    setDataStatus('loading');
    setDataError(null);
    try {
      const response = await fetch(DATA_URL, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while fetching forecast data.`);
      }
      const json = (await response.json()) as RawScoredRegionsResponse;
      const parsed = parseForecastPayload(json);
      setForecastData(parsed);
      setDataStatus('ready');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Network error while loading forecast data.';
      setDataError(message);
      setDataStatus('error');
      if (pendingGoRef.current) {
        pendingGoRef.current = false;
        setIsGoing(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchForecast();
    return () => {
      if (goTimerRef.current !== null) {
        window.clearTimeout(goTimerRef.current);
      }
    };
  }, [fetchForecast]);

  // Complete transition to Results once live R2 data resolves
  useEffect(() => {
    if (!pendingGoRef.current || dataStatus !== 'ready') return;
    goTimerRef.current = window.setTimeout(() => {
      pendingGoRef.current = false;
      setIsGoing(false);
      setSetupCompleted(true);
      setActiveView('results');
    }, 450);
  }, [dataStatus]);

  const handleNavigate = useCallback(
    (view: ViewId) => {
      if (view === 'results' && !setupCompleted) return;
      setActiveView(view);
    },
    [setupCompleted]
  );

  const handleSelectCity = useCallback((name: string, lat: number, lon: number) => {
    setHasLocation(true);
    setUserLocation({ name, lat, lon });
  }, []);

  const handleUseGps = useCallback((lat: number, lon: number) => {
    setHasLocation(true);
    setUserLocation({ name: 'My Location', lat, lon });
  }, []);

  const handleBrowseWithoutLocation = useCallback(() => {
    setHasLocation(false);
    setUserLocation({
      lat: (GRID.START_LAT + GRID.END_LAT) / 2,
      lon: (GRID.START_LONG + GRID.END_LONG) / 2,
      name: 'Southern Ontario',
    });
  }, []);

  const handleGo = useCallback(() => {
    if (dataStatus === 'error') {
      pendingGoRef.current = true;
      setIsGoing(true);
      void fetchForecast();
      return;
    }

    pendingGoRef.current = true;
    setIsGoing(true);

    if (dataStatus === 'ready') {
      if (goTimerRef.current !== null) {
        window.clearTimeout(goTimerRef.current);
      }
      goTimerRef.current = window.setTimeout(() => {
        pendingGoRef.current = false;
        setIsGoing(false);
        setSetupCompleted(true);
        setActiveView('results');
      }, 450);
    }
  }, [dataStatus, fetchForecast]);

  return (
    <div className="flex flex-col min-h-[100dvh] flex-1 bg-obsidian text-silver">
      <Navbar
        activeView={activeView}
        setupCompleted={setupCompleted}
        onNavigate={handleNavigate}
      />

      {activeView === 'landing' && (
        <LandingView onStart={() => setActiveView('setup')} />
      )}

      {activeView === 'setup' && (
        <SetupView
          hasLocation={hasLocation}
          userLocation={userLocation}
          radiusKm={selectedRadiusKm}
          dataStatus={dataStatus}
          dataError={dataError}
          isGoing={isGoing}
          onRetryData={() => void fetchForecast()}
          onSelectCity={handleSelectCity}
          onUseGps={handleUseGps}
          onBrowseWithoutLocation={handleBrowseWithoutLocation}
          onRadiusChange={setSelectedRadiusKm}
          onGo={handleGo}
        />
      )}

      {activeView === 'results' && (
        <ResultsView
          hasLocation={hasLocation}
          userLocation={userLocation}
          radiusKm={selectedRadiusKm}
          currentHourIdx={currentHourIdx}
          forecastData={forecastData}
          dataStatus={dataStatus}
          dataError={dataError}
          onRetryData={() => void fetchForecast()}
          onRadiusChange={setSelectedRadiusKm}
          onHourChange={setCurrentHourIdx}
          onChangeLocation={() => setActiveView('setup')}
        />
      )}
    </div>
  );
}
