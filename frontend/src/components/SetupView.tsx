import { useRef, useState } from 'react';
import { PRESET_CITIES } from '../config';
import type { DataStatus, UserLocation } from '../types';
import { applyMagneticSnap, formatCoords } from '../utils/geo';
import { MapView } from './MapView';

interface SetupViewProps {
  hasLocation: boolean;
  userLocation: UserLocation;
  radiusKm: number;
  dataStatus: DataStatus;
  dataError: string | null;
  isGoing: boolean;
  onRetryData: () => void;
  onSelectCity: (name: string, lat: number, lon: number) => void;
  onUseGps: (lat: number, lon: number) => void;
  onBrowseWithoutLocation: () => void;
  onRadiusChange: (radiusKm: number) => void;
  onGo: () => void;
}

export function SetupView({
  hasLocation,
  userLocation,
  radiusKm,
  dataStatus,
  dataError,
  isGoing,
  onRetryData,
  onSelectCity,
  onUseGps,
  onBrowseWithoutLocation,
  onRadiusChange,
  onGo,
}: SetupViewProps) {
  const [locStatus, setLocStatus] = useState<'idle' | 'locating' | 'active' | 'denied'>('idle');
  const [geoFeedback, setGeoFeedback] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(true);
  const touchStartYRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);

  const handleSheetTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    didSwipeRef.current = false;
  };

  const handleSheetTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = endY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (deltaY > 28) {
      didSwipeRef.current = true;
      setMobileSheetOpen(false);
    } else if (deltaY < -28) {
      didSwipeRef.current = true;
      setMobileSheetOpen(true);
    }
  };

  const handleSheetToggleClick = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    setMobileSheetOpen((open) => !open);
  };

  const handleRequestGps = () => {
    setGeoFeedback(null);
    if (!navigator.geolocation) {
      setLocStatus('denied');
      setGeoFeedback('Geolocation unavailable — pick a city or browse without location.');
      return;
    }

    setLocStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocStatus('active');
        onUseGps(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setLocStatus('denied');
        setGeoFeedback('Could not access GPS — pick a city or browse without location.');
      },
      { timeout: 6000 }
    );
  };

  const handleCityClick = (name: string, lat: number, lon: number) => {
    setGeoFeedback(null);
    setLocStatus('idle');
    onSelectCity(name, lat, lon);
  };

  const handleBrowseClick = () => {
    setGeoFeedback(null);
    setLocStatus('idle');
    onBrowseWithoutLocation();
  };

  const statusBadgeText = (() => {
    if (locStatus === 'locating') return 'Locating...';
    if (locStatus === 'active' && hasLocation && userLocation.name === 'My Location') return 'GPS Active';
    if (locStatus === 'denied') return 'Permission Denied';
    if (!hasLocation) return 'No Location';
    return 'Selected';
  })();

  const statusBadgeClass = (() => {
    if (locStatus === 'active' && hasLocation && userLocation.name === 'My Location') {
      return 'font-mono text-[10px] uppercase tracking-[0.12em] text-brass';
    }
    if (!hasLocation) {
      return 'font-mono text-[10px] uppercase tracking-[0.12em] text-slateviolet';
    }
    return 'font-mono text-[10px] uppercase tracking-[0.12em] text-starlight';
  })();

  const mapTagText = hasLocation
    ? `${userLocation.name} · ${radiusKm} km radius`
    : 'Southern Ontario · Full Region';

  return (
    <section className="view-enter workspace-shell">
      <div className="workspace-map-pane relative bg-obsidian overflow-hidden">
        <MapView
          mode="setup"
          hasLocation={hasLocation}
          userLocation={userLocation}
          radiusKm={radiusKm}
        />

        <div className="pointer-events-none absolute top-3 left-3 z-10 bg-obsidian/85 backdrop-blur-sm hairline-all px-3 py-1.5 font-mono text-[10px] tracking-[0.14em] uppercase text-slateviolet flex items-center gap-2">
          <span className="h-1.5 w-1.5 bg-starlight inline-block" />
          <span>{mapTagText}</span>
        </div>

        <div
          className={`pointer-events-none absolute bottom-[64px] left-3 min-[900px]:bottom-3 z-10 bg-obsidian/85 backdrop-blur-sm hairline-all px-2.5 py-1 font-mono text-[9.5px] tracking-[0.12em] uppercase text-slateviolet items-center gap-2 ${
            mobileSheetOpen ? 'hidden min-[900px]:flex' : 'flex'
          }`}
        >
          <span className="h-2.5 w-2.5 border border-starlight/40 bg-transparent inline-block" />
          <span>Forecast coverage area</span>
        </div>

        {isGoing && (
          <div className="absolute inset-0 z-20 bg-obsidian/92 backdrop-blur-sm flex flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="w-44 h-[2px] bg-borderline overflow-hidden relative">
              <div
                className="absolute inset-y-0 left-0 bg-brass transition-all duration-500 ease-out"
                style={{ width: dataStatus === 'ready' ? '100%' : '62%' }}
              />
            </div>
            <div>
              <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-silver">
                Preparing your sky map...
              </p>
              <p className="mt-1 font-mono text-[10px] text-slateviolet">
                {dataStatus === 'loading'
                  ? 'Fetching live forecast from R2...'
                  : 'Scoring 26 × 38 grid across 8 hours'}
              </p>
            </div>
          </div>
        )}
      </div>

      <aside
        className={`workspace-side-pane bg-panel flex flex-col justify-between ${
          mobileSheetOpen ? 'sheet-expanded' : 'sheet-collapsed'
        }`}
      >
        {/* Mobile collapsible / swipeable handle bar */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleSheetToggleClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setMobileSheetOpen((open) => !open);
            }
          }}
          onTouchStart={handleSheetTouchStart}
          onTouchEnd={handleSheetTouchEnd}
          aria-expanded={mobileSheetOpen}
          aria-label={mobileSheetOpen ? 'Collapse setup panel to view full map' : 'Expand setup panel'}
          className="min-[900px]:hidden shrink-0 h-[52px] px-4 flex flex-col justify-center bg-obsidian/95 hairline-b cursor-pointer select-none"
        >
          <div className="w-9 h-1 rounded-full bg-slateviolet/40 mx-auto mb-1" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 font-mono text-[10px] uppercase tracking-[0.12em] text-silver truncate">
              <span className="h-1.5 w-1.5 bg-brass inline-block shrink-0" />
              <span className="truncate">
                {hasLocation ? `${userLocation.name} · ${radiusKm} km` : 'Southern Ontario · Full'}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-starlight">
              {mobileSheetOpen ? '▼ Full Map' : '▲ Setup'}
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-7 flex flex-col gap-6 overflow-y-auto flex-1">
          {dataStatus === 'error' && (
            <div className="hairline-all border-brass/50 bg-obsidian/85 px-3.5 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass">
                  Forecast Unavailable
                </p>
                <p className="mt-1 font-mono text-[10px] text-slateviolet break-words">
                  {dataError || 'Could not load live sky data.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onRetryData}
                className="btn-ghost shrink-0 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Step 01: Location */}
          <div className="pb-6 hairline-b">
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-brass">
                01 / Starting Point
              </span>
              <span className={statusBadgeClass}>{statusBadgeText}</span>
            </div>

            <h2 className="font-serif text-3xl text-silver font-normal tracking-tight leading-none">
              Center Your Search
            </h2>
            <p className="mt-2 text-xs text-slateviolet leading-relaxed">
              Share your location to see distances to the darkest spots, or browse all of Southern Ontario freely.
            </p>

            <div className="mt-4 hairline-all bg-obsidian/80 px-3 py-2 flex items-center justify-between font-mono text-[11px]">
              <span className="text-silver">
                {hasLocation
                  ? formatCoords(userLocation.lat, userLocation.lon)
                  : 'Full 26 × 38 sector'}
              </span>
              <span className="text-[10px] text-brass uppercase">
                {hasLocation
                  ? userLocation.name === 'My Location'
                    ? 'GPS'
                    : userLocation.name
                  : 'All ON-S'}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleRequestGps}
                className="btn-ghost py-2.5 px-3 font-mono text-[10px] tracking-[0.14em] uppercase cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>◎</span>
                <span>
                  {locStatus === 'locating'
                    ? 'Locating...'
                    : locStatus === 'active' && hasLocation && userLocation.name === 'My Location'
                    ? 'GPS Active'
                    : 'Use My Location'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleBrowseClick}
                className="hairline-all bg-obsidian/60 hover:border-starlight/60 hover:text-silver text-slateviolet py-2.5 px-3 font-mono text-[10px] tracking-[0.14em] uppercase cursor-pointer transition-colors"
              >
                Browse Without Location
              </button>
            </div>

            <div className="mt-4">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-slateviolet/70 mb-1.5">
                Or jump to city
              </div>
              <div className="grid grid-cols-4 gap-1">
                {PRESET_CITIES.map((city) => {
                  const isActive = hasLocation && userLocation.name === city.name;
                  return (
                    <button
                      key={city.name}
                      type="button"
                      onClick={() => handleCityClick(city.name, city.lat, city.lon)}
                      className={`hairline-all py-1.5 font-mono text-[10px] transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-starlight/15 text-silver border-starlight/60'
                          : 'text-slateviolet hover:text-silver hover:border-starlight/50'
                      }`}
                    >
                      {city.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {geoFeedback && (
              <p className="mt-2 font-mono text-[10px] text-brass/90">{geoFeedback}</p>
            )}
          </div>

          {/* Step 02: Travel Radius */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-brass">
                02 / Travel Radius
              </span>
              <span className="font-mono text-sm text-silver">{radiusKm} km</span>
            </div>


            <input
              type="range"
              min={5}
              max={200}
              step={1}
              value={radiusKm}
              onChange={(e) => onRadiusChange(applyMagneticSnap(Number(e.target.value)))}
              className="atlas-slider"
              aria-label="Travel radius in kilometers"
            />
            <div className="relative mt-2 h-3.5 font-mono text-[9.5px] text-slateviolet/75">
              <span className="absolute left-0">5</span>
              <span className="absolute -translate-x-1/2" style={{ left: '10.26%' }}>25</span>
              <span className="absolute -translate-x-1/2" style={{ left: '23.08%' }}>50</span>
              <span className="absolute -translate-x-1/2" style={{ left: '35.90%' }}>75</span>
              <span className="absolute -translate-x-1/2" style={{ left: '48.72%' }}>100</span>
              <span className="absolute -translate-x-1/2" style={{ left: '74.36%' }}>150</span>
              <span className="absolute right-0">200 km</span>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-7 pt-4 hairline-t bg-obsidian/40 shrink-0">
          <button
            type="button"
            onClick={onGo}
            disabled={isGoing}
            className="btn-editorial w-full py-3.5 font-mono text-xs tracking-[0.2em] uppercase flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            <span>Go</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </aside>
    </section>
  );
}
