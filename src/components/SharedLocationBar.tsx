import { useEffect, useMemo, useState } from 'react';
import { MapPin, RefreshCw } from 'lucide-react';

export interface SpatialBoundaryOption {
  id: number;
  code: string;
  name: string;
  localNameAm?: string;
  level: 'region' | 'zone' | 'woreda' | 'town';
  parentCode: string | null;
  regionName: string;
  zoneName: string | null;
  agroZone: string;
  elevationM: number;
  centroidLat: number;
  centroidLon: number;
}

export interface VerifiedLocationInfo {
  coordinates: { lat: number; lon: number };
  withinEthiopia: boolean;
  regionName: string;
  regionCode: string | null;
  regionVerifiedByPolygon: boolean;
  zoneName: string | null;
  zoneCode: string | null;
  zoneStatus: 'verified' | 'unavailable';
  osmZoneDistrict: string | null;
  osmWoredaOrCounty: string | null;
  osmSettlement: string | null;
  nearestTown: {
    code: string;
    name: string;
    regionName: string;
    distanceKm: string;
    elevationM: number;
    agroZone: string;
  } | null;
  woredaBoundaryVerified: boolean;
  limitationNote: string;
  retrievedAt: string;
}

export interface SharedLocationState {
  lat: number;
  lon: number;
  regionCode: string;
  zoneCode: string;
  woredaCode: string;
  label: string;
}

interface SharedLocationBarProps {
  location: SharedLocationState;
  onChangeLocation: (next: SharedLocationState) => void;
  verifiedLocation: VerifiedLocationInfo | null;
  boundaries: SpatialBoundaryOption[];
  loading: boolean;
  onRefresh: () => void;
}

export function SharedLocationBar({
  location,
  onChangeLocation,
  verifiedLocation,
  boundaries,
  loading,
  onRefresh,
}: SharedLocationBarProps) {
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

  const zones = useMemo(
    () =>
      boundaries
        .filter(
          (b) =>
            b.level === 'zone' &&
            (!location.regionCode || b.parentCode === location.regionCode)
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [boundaries, location.regionCode]
  );

  const woredasOrTowns = useMemo(
    () =>
      boundaries
        .filter(
          (b) =>
            (b.level === 'woreda' || b.level === 'town') &&
            (!location.regionCode || b.parentCode === location.regionCode) &&
            (!location.zoneCode ||
              b.zoneName === zones.find((z) => z.code === location.zoneCode)?.name)
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [boundaries, location.regionCode, location.zoneCode, zones]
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

  function handleZoneSelect(code: string) {
    if (!code) {
      onChangeLocation({ ...location, zoneCode: '', woredaCode: '' });
      return;
    }
    const target = zones.find((z) => z.code === code);
    if (!target) return;
    onChangeLocation({
      lat: target.centroidLat,
      lon: target.centroidLon,
      regionCode: target.parentCode ?? location.regionCode,
      zoneCode: target.code,
      woredaCode: '',
      label: `${target.name}, ${target.regionName}`,
    });
  }

  function handleWoredaSelect(code: string) {
    if (!code) {
      onChangeLocation({ ...location, woredaCode: '' });
      return;
    }
    const target = woredasOrTowns.find((w) => w.code === code);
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
      setCoordError('Enter valid numeric latitude (-90 to 90) and longitude (-180 to 180).');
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

  return (
    <section
      aria-label="Shared monitoring location selector"
      className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>Monitoring Location</span>
          <span className="font-mono font-normal text-xs text-slate-500 tabular-nums">
            {location.lat.toFixed(4)}°N, {location.lon.toFixed(4)}°E
          </span>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Loading...' : 'Refresh Data'}
        </button>
      </div>

      {/* Administrative + Coordinate Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-3">
          <label htmlFor="shared-region-select" className="block text-xs font-medium text-slate-700 mb-1">
            Region ({regions.length})
          </label>
          <select
            id="shared-region-select"
            value={location.regionCode}
            onChange={(e) => handleRegionSelect(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
          >
            <option value="">All Ethiopian Regions ({regions.length})</option>
            {regions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="shared-zone-select" className="block text-xs font-medium text-slate-700 mb-1">
            Zone {zones.length > 0 ? `(${zones.length} mapped)` : '(Unmapped)'}
          </label>
          <select
            id="shared-zone-select"
            value={location.zoneCode}
            onChange={(e) => handleZoneSelect(e.target.value)}
            disabled={zones.length === 0}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 disabled:bg-slate-50 disabled:text-slate-500"
          >
            <option value="">
              {zones.length > 0 ? 'All / Verified Zones' : 'Boundary unavailable'}
            </option>
            {zones.map((z) => (
              <option key={z.code} value={z.code}>
                {z.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="shared-woreda-select" className="block text-xs font-medium text-slate-700 mb-1">
            Woreda / Nearest Town ({woredasOrTowns.length})
          </label>
          <select
            id="shared-woreda-select"
            value={location.woredaCode}
            onChange={(e) => handleWoredaSelect(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
          >
            <option value="">Select town / woreda ({woredasOrTowns.length})</option>
            {woredasOrTowns.map((w) => (
              <option key={w.code} value={w.code}>
                {w.name} ({w.regionName.replace(' Region', '')})
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleApplyCoords} className="sm:col-span-2 lg:col-span-4 grid grid-cols-3 gap-2 items-end">
          <div>
            <label htmlFor="shared-lat-input" className="block text-xs font-medium text-slate-700 mb-1">
              Lat (°N)
            </label>
            <input
              id="shared-lat-input"
              type="text"
              inputMode="decimal"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-2.5 py-2 text-xs font-mono tabular-nums text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="shared-lon-input" className="block text-xs font-medium text-slate-700 mb-1">
              Lon (°E)
            </label>
            <input
              id="shared-lon-input"
              type="text"
              inputMode="decimal"
              value={lonInput}
              onChange={(e) => setLonInput(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-2.5 py-2 text-xs font-mono tabular-nums text-slate-900"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap"
          >
            Verify Pin
          </button>
        </form>
      </div>

      {coordError && (
        <p className="text-xs text-rose-700">{coordError}</p>
      )}

      {/* PostGIS & OSM Boundary Verification Line (Zero-Pill Plain Metadata) */}
      {verifiedLocation && (
        <div className="pt-2.5 border-t border-slate-100 text-xs text-slate-600 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Region: <strong className="text-slate-900">{verifiedLocation.regionName}</strong>{' '}
              ({verifiedLocation.regionVerifiedByPolygon ? 'PostGIS polygon verified' : 'nearest region'})
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Zone:{' '}
              <strong className="text-slate-900">
                {verifiedLocation.zoneStatus === 'verified' && verifiedLocation.zoneName
                  ? verifiedLocation.zoneName
                  : 'Unverified / Boundary unavailable'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Nearest Town / Woreda Ref:{' '}
              <strong className="text-slate-900">
                {verifiedLocation.nearestTown
                  ? `${verifiedLocation.nearestTown.name} (${verifiedLocation.nearestTown.distanceKm} km, ${verifiedLocation.nearestTown.elevationM}m)`
                  : 'N/A'}
              </strong>
              {verifiedLocation.osmWoredaOrCounty ? ` / OSM: ${verifiedLocation.osmWoredaOrCounty}` : ''}
            </span>
          </div>
          <p className="text-[11px] text-slate-500">{verifiedLocation.limitationNote}</p>
        </div>
      )}
    </section>
  );
}
