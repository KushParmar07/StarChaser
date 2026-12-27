import { useEffect, useMemo, useRef, useState } from 'react';
import type { DataStatus, ForecastData, MapViewHandle, RegionCell, UserLocation } from '../types';
import {
  applyMagneticSnap,
  formatCoords,
  googleMapsUrl,
  haversineKm,
  selectDiverseTopSpots,
  skyRating,
} from '../utils/geo';
import { MapView } from './MapView';

interface ResultsViewProps {
  hasLocation: boolean;
  userLocation: UserLocation;
  radiusKm: number;
  currentHourIdx: number;
  forecastData: ForecastData | null;
  dataStatus: DataStatus;
  dataError: string | null;
  onRetryData: () => void;
  onRadiusChange: (radiusKm: number) => void;
  onHourChange: (hourIdx: number) => void;
  onChangeLocation: () => void;
}

export function ResultsView({
  hasLocation,
  userLocation,
  radiusKm,
  currentHourIdx,
  forecastData,
  dataStatus,
  dataError,
  onRetryData,
  onRadiusChange,
  onHourChange,
  onChangeLocation,
}: ResultsViewProps) {
  const mapRef = useRef<MapViewHandle | null>(null);
  const scoreInfoRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showScoreInfo, setShowScoreInfo] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(true);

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

  // Dismiss scoring info popover on outside click
  useEffect(() => {
    if (!showScoreInfo) return;
    const handleOutside = (e: MouseEvent) => {
      if (scoreInfoRef.current && !scoreInfoRef.current.contains(e.target as Node)) {
        setShowScoreInfo(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showScoreInfo]);

  const hours = forecastData?.hours ?? [];
  const cells = forecastData?.cells ?? [];
  const safeHourIdx = hours.length > 0 ? Math.min(currentHourIdx, hours.length - 1) : 0;
  const activeHour = hours[safeHourIdx];

  // Auto-play timer (1100ms per hour)
  useEffect(() => {
    if (!isPlaying || hours.length <= 1) return;
    const timer = window.setInterval(() => {
      onHourChange((safeHourIdx + 1) % hours.length);
    }, 1100);
    return () => window.clearInterval(timer);
  }, [isPlaying, safeHourIdx, hours.length, onHourChange]);

  const { radiusCells, pool } = useMemo(() => {
    if (!hasLocation) {
      return { radiusCells: cells, pool: cells };
    }
    const inRadius = cells.filter(
      (cell) => haversineKm(userLocation.lat, userLocation.lon, cell.lat, cell.lon) <= radiusKm
    );
    return {
      radiusCells: inRadius,
      pool: inRadius.length > 0 ? inRadius : cells,
    };
  }, [cells, hasLocation, userLocation.lat, userLocation.lon, radiusKm]);

  const { bestHourIdx, bestOverallSpot } = useMemo(() => {
    let topScore = -1;
    let bestH = 0;
    let bestSpot: RegionCell | null = pool[0] ?? null;

    for (let h = 0; h < hours.length; h++) {
      for (let i = 0; i < pool.length; i++) {
        const cell = pool[i];
        const score = cell.scores[h];
        if (score !== undefined && score > topScore) {
          topScore = score;
          bestH = h;
          bestSpot = cell;
        }
      }
    }
    return { bestHourIdx: bestH, bestOverallSpot: bestSpot };
  }, [pool, hours.length]);

  const top3 = useMemo(() => {
    return selectDiverseTopSpots(pool, safeHourIdx, 3, 15);
  }, [pool, safeHourIdx]);

  // Keep selected spot valid when cells or top3 change
  const selectedSpot = useMemo(() => {
    if (selectedSpotId) {
      const found = cells.find((c) => c.id === selectedSpotId);
      if (found) return found;
    }
    return top3[0] ?? null;
  }, [selectedSpotId, cells, top3]);

  const isSelectedOutsideTop3 = useMemo(() => {
    if (!selectedSpot) return false;
    return !top3.some((c) => c.id === selectedSpot.id);
  }, [selectedSpot, top3]);

  const handleManualHourChange = (idx: number) => {
    setIsPlaying(false);
    setSelectedSpotId(null);
    onHourChange(idx);
  };

  const handleJumpToBestTime = () => {
    setIsPlaying(false);
    onHourChange(bestHourIdx);
    if (bestOverallSpot) {
      setSelectedSpotId(bestOverallSpot.id);
      mapRef.current?.flyToSpot(bestOverallSpot.lat, bestOverallSpot.lon);
    }
  };

  const handleSpotCardClick = (cell: RegionCell) => {
    setSelectedSpotId(cell.id);
    mapRef.current?.flyToSpot(cell.lat, cell.lon);
  };

  const handleMapSelectSpot = (cellId: string) => {
    setSelectedSpotId(cellId);
  };

  const bestHour = hours[bestHourIdx];
  const mapStatusText = hasLocation
    ? `${userLocation.name} · ${radiusKm} km radius`
    : 'Southern Ontario · Full Region';

  return (
    <section className="view-enter workspace-shell">
      {/* Left Pane: Live Interactive MapLibre GL Heatmap */}
      <div className="workspace-map-pane flex flex-col bg-obsidian overflow-hidden">
        <div className="relative flex-1 w-full min-h-0">
          <MapView
            ref={mapRef}
            mode="results"
            hasLocation={hasLocation}
            userLocation={userLocation}
            radiusKm={radiusKm}
            cells={cells}
            hourIdx={safeHourIdx}
            topSpots={top3}
            selectedSpot={selectedSpot}
            onSelectSpot={handleMapSelectSpot}
            onFocusSpot={handleSpotCardClick}
          />

          {/* Top-right stacked zoom / recenter controls */}
          <div className="absolute top-3 right-3 z-10 flex flex-col hairline-all bg-obsidian/90 backdrop-blur-sm">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              title="Zoom in"
              aria-label="Zoom in"
              className="w-9 h-9 flex items-center justify-center font-mono text-sm text-silver hover:text-brass hover:bg-panel transition-colors hairline-b cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              title="Zoom out"
              aria-label="Zoom out"
              className="w-9 h-9 flex items-center justify-center font-mono text-sm text-silver hover:text-brass hover:bg-panel transition-colors hairline-b cursor-pointer"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.recenter()}
              title="Recenter map"
              aria-label="Recenter map"
              className="w-9 h-9 flex items-center justify-center font-mono text-xs text-starlight hover:text-brass hover:bg-panel transition-colors cursor-pointer"
            >
              ⌖
            </button>
          </div>

          {/* Top-left floating status chip */}
          <div className="pointer-events-none absolute top-3 left-3 z-10 bg-obsidian/85 backdrop-blur-sm hairline-all px-3 py-1.5 font-mono text-[10px] tracking-[0.12em] uppercase text-slateviolet flex items-center gap-2">
            <span className="h-1.5 w-1.5 bg-brass inline-block" />
            <span>{mapStatusText}</span>
          </div>

          {/* Bottom-left floating Sky Quality scale overlay */}
          <div
            className={`pointer-events-none absolute bottom-[64px] left-3 min-[900px]:bottom-4 min-[900px]:left-4 z-10 bg-obsidian/95 backdrop-blur-md border border-starlight/35 shadow-[0_8px_28px_rgba(0,0,0,0.7)] px-3 py-2 min-[900px]:px-4 min-[900px]:py-3 w-56 min-[900px]:w-80 ${
              mobileSheetOpen ? 'hidden min-[900px]:block' : 'block'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] sm:text-[10.5px] font-medium tracking-[0.18em] uppercase text-silver">
                Sky Quality
              </span>
              <span className="font-mono text-[9px] tracking-[0.1em] uppercase text-slateviolet">
                Overcast → Clear
              </span>
            </div>
            <div
              className="h-3 w-full mt-2 rounded-[1px] ring-1 ring-white/15"
              style={{
                background:
                  'linear-gradient(90deg, #33145C 0%, #4A2B96 35%, #225FA8 52%, #159E9A 68%, #4DD4A4 78%, #E8C86E 85%, #FFF0A8 100%)',
              }}
            />
            <div className="relative mt-2 h-3.5 font-mono text-[9.5px] sm:text-[10px] font-medium uppercase tracking-[0.08em]">
              <span className="absolute left-0 text-[#b89aff]">Poor</span>
              <span className="absolute -translate-x-1/2 text-[#7ec0ff]" style={{ left: '48%' }}>
                Fair
              </span>
              <span className="absolute -translate-x-1/2 text-[#5ce0d0]" style={{ left: '72%' }}>
                Good
              </span>
              <span className="absolute right-0 text-[#f5dc93]">Prime</span>
            </div>
          </div>
        </div>

        {/* Bottom live-view bar (desktop only; shown in mobile sheet handle bar) */}
        <div className="hidden min-[900px]:flex hairline-t bg-obsidian px-4 sm:px-5 py-3 items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slateviolet">
            <span className="h-1.5 w-1.5 bg-brass inline-block" />
            <span>
              Live View:{' '}
              <span className="text-silver">
                {activeHour ? `${activeHour.label12h} ${activeHour.tzAbbr}` : '—'}
              </span>
            </span>
          </div>
          <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-slateviolet/70 hidden sm:inline">
            Scroll to zoom · Drag to pan
          </span>
        </div>
      </div>

      {/* Right Pane / Mobile Bottom Sheet: Action Hierarchy */}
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
          aria-label={mobileSheetOpen ? 'Collapse controls to view full map' : 'Expand controls'}
          className="min-[900px]:hidden shrink-0 h-[52px] px-4 flex flex-col justify-center bg-obsidian/95 hairline-b cursor-pointer select-none"
        >
          <div className="w-9 h-1 rounded-full bg-slateviolet/40 mx-auto mb-1" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 font-mono text-[10px] uppercase tracking-[0.12em] text-silver truncate">
              <span className="h-1.5 w-1.5 bg-brass inline-block shrink-0" />
              <span className="truncate">
                {activeHour ? `${activeHour.label12h} ${activeHour.tzAbbr}` : 'Live View'}
                {hasLocation ? ` · ${radiusKm} km` : ''}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-starlight">
              {mobileSheetOpen ? '▼ Full Map' : '▲ Controls'}
            </span>
          </div>
        </div>

        <div className="flex flex-col overflow-y-auto flex-1">
          {dataStatus === 'error' && (
            <div className="mx-4 sm:mx-6 mt-4 hairline-all border-brass/50 bg-obsidian/85 px-3.5 py-3 flex items-center justify-between gap-3">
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

          {/* 1. Primary Header: Viewing Time + Best Time Tonight */}
          <div className="p-4 sm:p-6 hairline-b bg-obsidian/45">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  disabled={hours.length <= 1}
                  className="btn-ghost min-w-[44px] min-h-[44px] flex items-center justify-center font-mono text-xs cursor-pointer shrink-0 disabled:opacity-40"
                  title={isPlaying ? 'Pause hourly forecast' : 'Play hourly forecast'}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  <span>{isPlaying ? '❚❚' : '▶'}</span>
                </button>
                <div className="min-w-0">
                  <span className="font-mono text-[9.5px] tracking-[0.2em] uppercase text-starlight flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 bg-starlight inline-block" />
                    Viewing
                  </span>
                  <div className="flex items-end gap-2 mt-0.5">
                    <h2 className="font-serif text-4xl sm:text-5xl text-silver font-normal tracking-tight leading-none whitespace-nowrap">
                      {activeHour ? activeHour.time12h : '—'}
                    </h2>
                    {activeHour && (
                      <div className="flex flex-col leading-tight pb-0.5 shrink-0">
                        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-silver/85">
                          {activeHour.period}
                        </span>
                        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slateviolet">
                          {activeHour.tzAbbr}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleJumpToBestTime}
                disabled={!bestHour}
                title="Jump to best time and spot inside current radius"
                className="text-right shrink-0 hairline-l pl-3 flex flex-col items-end justify-center bg-transparent border-0 cursor-pointer group disabled:cursor-default"
              >
                <span className="font-mono text-[9px] tracking-[0.14em] uppercase text-brass group-hover:underline">
                  Best time tonight
                </span>
                <span className="mt-1 font-mono text-sm text-silver group-hover:text-brass transition-colors">
                  {bestHour ? bestHour.label12h : '—'}
                </span>
              </button>
            </div>

            {/* 2. Hourly Time Slider */}
            <div className="mt-4">
              <input
                type="range"
                min={0}
                max={Math.max(0, hours.length - 1)}
                step={1}
                value={safeHourIdx}
                disabled={hours.length <= 1}
                onChange={(e) => handleManualHourChange(Number(e.target.value))}
                className="atlas-slider"
                aria-label="Forecast hour"
              />
              <div className="relative mt-2 h-3.5 font-mono text-[9px] text-slateviolet/75">
                {hours.map((h, i) => {
                  const isFirst = i === 0;
                  const isLast = i === hours.length - 1;
                  const ratio = hours.length > 1 ? i / (hours.length - 1) : 0;
                  return (
                    <span
                      key={h.raw}
                      className={
                        isFirst
                          ? 'absolute left-0 whitespace-nowrap'
                          : isLast
                          ? 'absolute right-0 whitespace-nowrap'
                          : 'absolute -translate-x-1/2 whitespace-nowrap'
                      }
                      style={
                        isFirst || isLast
                          ? undefined
                          : { left: `calc(6px + (100% - 12px) * ${ratio})` }
                      }
                    >
                      {h.tick12h}
                    </span>
                  );
                })}
              </div>
              <div ref={scoreInfoRef} className="relative mt-2.5 flex items-center justify-between gap-2">
                <span className="font-mono text-[9px] tracking-[0.12em] uppercase text-slateviolet/75">
                  Hourly clouds &amp; visibility
                </span>
                <button
                  type="button"
                  onClick={() => setShowScoreInfo((open) => !open)}
                  aria-expanded={showScoreInfo}
                  aria-label="How sky scores are calculated"
                  className="text-slateviolet hover:text-starlight border border-borderline hover:border-starlight/50 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span aria-hidden="true">ⓘ</span>
                  <span>Scoring</span>
                </button>

                {showScoreInfo && (
                  <div className="absolute right-0 top-full mt-1.5 z-30 w-64 sm:w-72 bg-obsidian/98 backdrop-blur-md border border-starlight/35 shadow-[0_8px_24px_rgba(0,0,0,0.75)] p-3 text-left">
                    <div className="font-mono text-[9.5px] tracking-[0.16em] uppercase text-brass">
                      How Scores Work
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-silver/90">
                      Scores update hourly for live cloud cover and visibility, combined with local light pollution and elevation.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Live Search Radius Slider */}
            <div className="mt-5 pt-4 hairline-t">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-slateviolet">
                  Search Radius
                </span>
                <span className="font-mono text-xs text-silver">{radiusKm} km</span>
              </div>
              <input
                type="range"
                min={5}
                max={200}
                step={1}
                value={radiusKm}
                onChange={(e) => onRadiusChange(applyMagneticSnap(Number(e.target.value)))}
                className="atlas-slider"
                aria-label="Search radius in kilometers"
              />
              <div className="relative mt-2 h-3 font-mono text-[9px] text-slateviolet/65">
                <span className="absolute left-0">5</span>
                <span className="absolute -translate-x-1/2" style={{ left: '23.08%' }}>
                  50
                </span>
                <span className="absolute -translate-x-1/2" style={{ left: '48.72%' }}>
                  100
                </span>
                <span className="absolute -translate-x-1/2" style={{ left: '74.36%' }}>
                  150
                </span>
                <span className="absolute right-0">200 km</span>
              </div>
            </div>
          </div>

          {/* 4. Top 3 Spots */}
          <div className="p-4 sm:p-6">
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-slateviolet">
                Top 3 spots at {activeHour ? activeHour.label12h : '—'}
              </span>
              <span className="font-mono text-[9.5px] text-slateviolet/70 uppercase">
                {radiusCells.length} in radius
              </span>
            </div>

            {top3.length === 0 ? (
              <p className="font-mono text-[11px] text-slateviolet py-3">
                {dataStatus === 'loading' ? 'Loading forecast cells...' : 'No cells available.'}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {top3.map((cell, i) => {
                  const score = cell.scores[safeHourIdx] ?? 0;
                  const rating = skyRating(score);
                  const isActive = selectedSpot?.id === cell.id;
                  const distKm = hasLocation
                    ? Math.round(haversineKm(userLocation.lat, userLocation.lon, cell.lat, cell.lon))
                    : null;

                  return (
                    <div
                      key={cell.id}
                      onClick={() => handleSpotCardClick(cell)}
                      className={`spot-row ${isActive ? 'active-spot' : ''} hairline-all bg-obsidian/65 px-3 py-2.5 cursor-pointer flex items-center justify-between gap-2 min-h-[48px]`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-brass">#{i + 1}</span>
                          <span
                            className={`font-mono text-[10px] uppercase tracking-[0.12em] ${rating.cls} px-1.5 py-0.5 hairline-all`}
                          >
                            {rating.label}
                          </span>
                          {distKm !== null && (
                            <span className="font-mono text-[10px] text-starlight">
                              {distKm} km away
                            </span>
                          )}
                        </div>
                        <div className="mt-1 font-mono text-[10.5px] text-silver truncate">
                          {formatCoords(cell.lat, cell.lon)}
                        </div>
                      </div>
                      <a
                        href={googleMapsUrl(cell.lat, cell.lon)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0 btn-ghost px-2.5 py-2 min-h-[36px] flex items-center font-mono text-[9.5px] uppercase tracking-[0.1em]"
                      >
                        Maps ↗
                      </a>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Subtle readout when user clicks a land cell outside Top 3 */}
            {selectedSpot && isSelectedOutsideTop3 && (
              <div className="mt-3 pt-3 hairline-t">
                <div className="font-mono text-[9px] tracking-[0.16em] uppercase text-brass mb-1.5">
                  Selected on map
                </div>
                <div className="hairline-all border-brass/50 bg-brass/[0.06] px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                          skyRating(selectedSpot.scores[safeHourIdx] ?? 0).cls
                        } px-1.5 py-0.5 hairline-all`}
                      >
                        {skyRating(selectedSpot.scores[safeHourIdx] ?? 0).label}
                      </span>
                      {hasLocation && (
                        <span className="font-mono text-[10px] text-starlight">
                          {Math.round(
                            haversineKm(
                              userLocation.lat,
                              userLocation.lon,
                              selectedSpot.lat,
                              selectedSpot.lon
                            )
                          )}{' '}
                          km away
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-mono text-[10.5px] text-silver truncate">
                      {formatCoords(selectedSpot.lat, selectedSpot.lon)}
                    </div>
                  </div>
                  <a
                    href={googleMapsUrl(selectedSpot.lat, selectedSpot.lon)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0 btn-ghost px-2.5 py-1.5 flex items-center font-mono text-[9.5px] uppercase tracking-[0.1em]"
                  >
                    Maps ↗
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 6. Footer */}
        <div className="p-4 sm:p-5 hairline-t bg-obsidian/40 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onChangeLocation();
            }}
            className="btn-ghost px-3.5 py-2 font-mono text-[10px] tracking-[0.16em] uppercase cursor-pointer"
          >
            ← Change Location
          </button>
          <span className="font-mono text-[9.5px] text-slateviolet/70 uppercase">5 km grid</span>
        </div>
      </aside>
    </section>
  );
}
