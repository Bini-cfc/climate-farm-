import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, MapPin, RefreshCw } from 'lucide-react';
import {
  bi,
  formatCoordsLabel,
  txDynamicSummary,
  txPlaceName,
  type SiteLanguage,
} from '../lib/bilingualText';
import type {
  SharedLocationState,
  SpatialBoundaryOption,
  VerifiedLocationInfo,
} from './SharedLocationBar';

interface CompactLocationBarProps {
  language: SiteLanguage;
  location: SharedLocationState;
  onChangeLocation: (next: SharedLocationState) => void;
  verifiedLocation: VerifiedLocationInfo | null;
  boundaries: SpatialBoundaryOption[];
  loading: boolean;
  onRefresh: () => void;
}

export function CompactLocationBar({
  language,
  location,
  onChangeLocation,
  verifiedLocation,
  boundaries,
  loading,
  onRefresh,
}: CompactLocationBarProps) {
  const [showCoords, setShowCoords] = useState(false);
  const [latInput, setLatInput] = useState(location.lat.toFixed(4));
  const [lonInput, setLonInput] = useState(location.lon.toFixed(4));
  const [coordError, setCoordError] = useState<string | null>(null);

  useEffect(() => {
    setLatInput(location.lat.toFixed(4));
    setLonInput(location.lon.toFixed(4));
    setCoordError(null);
  }, [location.lat, location.lon]);

  const regions = useMemo(
    () =>
      boundaries
        .filter((b) => b.level === 'region')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [boundaries]
  );

  const towns = useMemo(
    () =>
      boundaries
        .filter(
          (b) =>
            (b.level === 'town' || b.level === 'woreda') &&
            (!location.regionCode || b.parentCode === location.regionCode)
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [boundaries, location.regionCode]
  );

  function handleRegionSelect(code: string) {
    if (!code) {
      onChangeLocation({
        ...location,
        regionCode: '',
        zoneCode: '',
        woredaCode: '',
      });
      return;
    }
    const target = regions.find((r) => r.code === code);
    if (!target) return;
    onChangeLocation({
      lat: target.centroidLat,
      lon: target.centroidLon,
      regionCode: target.code,
      zoneCode: '',
      woredaCode: '',
      label: target.name,
    });
  }

  function handleTownSelect(code: string) {
    if (!code) {
      onChangeLocation({ ...location, woredaCode: '' });
      return;
    }
    const target = towns.find((w) => w.code === code);
    if (!target) return;
    onChangeLocation({
      lat: target.centroidLat,
      lon: target.centroidLon,
      regionCode: target.parentCode ?? location.regionCode,
      zoneCode: '',
      woredaCode: target.code,
      label: `${target.name}, ${target.regionName}`,
    });
  }

  function handleApplyCoords(e: React.FormEvent) {
    e.preventDefault();
    const parsedLat = Number(latInput);
    const parsedLon = Number(lonInput);
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLon) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLon < -180 ||
      parsedLon > 180
    ) {
      setCoordError(
        bi(
          language,
          'Enter valid coordinates (-90..90, -180..180).',
          'ትክክለኛ መጋጠሚያ ያስገቡ (-90..90፣ -180..180)።'
        )
      );
      return;
    }
    setCoordError(null);
    onChangeLocation({
      lat: Math.round(parsedLat * 10000) / 10000,
      lon: Math.round(parsedLon * 10000) / 10000,
      regionCode: '',
      zoneCode: '',
      woredaCode: '',
      label: `${parsedLat.toFixed(4)}°N, ${parsedLon.toFixed(4)}°E`,
    });
  }

  const elevUnit = bi(language, 'm', 'ሜ');
  const placeSummary = verifiedLocation
    ? [
        verifiedLocation.nearestTown?.name
          ? txPlaceName(language, verifiedLocation.nearestTown.name, boundaries)
          : verifiedLocation.osmSettlement,
        txPlaceName(language, verifiedLocation.regionName, boundaries),
        verifiedLocation.nearestTown ? `${verifiedLocation.nearestTown.elevationM}${elevUnit}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : txPlaceName(language, location.label, boundaries);

  return (
    <section
      aria-label={bi(language, 'Location selector', 'የቦታ መምረጫ')}
      className="border border-slate-200 bg-white rounded-md px-4 py-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-sm font-medium text-slate-900 truncate">{placeSummary}</span>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {formatCoordsLabel(language, location.lat, location.lon, 3)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={bi(language, 'Region', 'ክልል')}
            value={location.regionCode}
            onChange={(e) => handleRegionSelect(e.target.value)}
            className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
          >
            <option value="">
              {bi(language, `All Regions (${regions.length})`, `ሁሉም ክልሎች (${regions.length})`)}
            </option>
            {regions.map((r) => (
              <option key={r.code} value={r.code}>
                {txPlaceName(language, r.name, boundaries)}
              </option>
            ))}
          </select>

          <select
            aria-label={bi(language, 'Town or Woreda', 'ከተማ ወይም ወረዳ')}
            value={location.woredaCode}
            onChange={(e) => handleTownSelect(e.target.value)}
            className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
          >
            <option value="">
              {bi(language, `Nearest Town (${towns.length})`, `ቅርብ ከተማ (${towns.length})`)}
            </option>
            {towns.map((w) => (
              <option key={w.code} value={w.code}>
                {txPlaceName(language, w.name, boundaries)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowCoords((prev) => !prev)}
            aria-expanded={showCoords}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 bg-white text-xs text-slate-700 hover:border-emerald-700/50 whitespace-nowrap"
          >
            {bi(language, 'Coordinates', 'ኮርዲኔት')}
            {showCoords ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-emerald-700/30 bg-emerald-50/50 text-xs font-medium text-emerald-900 hover:bg-emerald-50 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? bi(language, 'Refreshing', 'በማደስ ላይ') : bi(language, 'Refresh', 'አድስ')}
          </button>
        </div>
      </div>

      {showCoords && (
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-end justify-between gap-3">
          <form onSubmit={handleApplyCoords} className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="compact-lat" className="block text-[11px] text-slate-500 mb-0.5">
                {bi(language, 'Latitude (°N)', 'ኬክሮስ (°ሰ)')}
              </label>
              <input
                id="compact-lat"
                type="text"
                inputMode="decimal"
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                className="w-24 rounded border border-slate-200 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="compact-lon" className="block text-[11px] text-slate-500 mb-0.5">
                {bi(language, 'Longitude (°E)', 'ኬንትሮስ (°ም)')}
              </label>
              <input
                id="compact-lon"
                type="text"
                inputMode="decimal"
                value={lonInput}
                onChange={(e) => setLonInput(e.target.value)}
                className="w-24 rounded border border-slate-200 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900"
            >
              {bi(language, 'Apply Location', 'ቦታውን ተግብር')}
            </button>
          </form>

          {verifiedLocation && (
            <p className="text-[11px] text-slate-500 max-w-2xl">
              {txPlaceName(language, verifiedLocation.regionName, boundaries)} (
              {verifiedLocation.regionVerifiedByPolygon
                ? bi(language, 'PostGIS polygon verified', 'በPostGIS ተረጋግጧል')
                : bi(language, 'Nearest region', 'ቅርብ ክልል')}
              )
              {verifiedLocation.osmWoredaOrCounty
                ? ` · ${bi(language, 'Woreda/Zone', 'ወረዳ/ዞን')}: ${verifiedLocation.osmWoredaOrCounty}`
                : ''}
              {' · '}
              {txDynamicSummary(language, verifiedLocation.limitationNote)}
            </p>
          )}
          {coordError && <p className="text-xs text-red-700">{coordError}</p>}
        </div>
      )}
    </section>
  );
}
