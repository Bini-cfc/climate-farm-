import type { LanguageCode, RegionProfile } from '../lib/agronomy';

interface EthiopiaMapProps {
  regions: RegionProfile[];
  selectedRegionId: string;
  onSelectRegion: (regionId: string) => void;
  language: LanguageCode;
}

export function EthiopiaMap({
  regions,
  selectedRegionId,
  onSelectRegion,
  language,
}: EthiopiaMapProps) {
  const activeRegion = regions.find((r) => r.id === selectedRegionId) ?? regions[0];

  return (
    <div className="flex flex-col h-full">
      <div className="relative bg-slate-50 border border-slate-200 rounded-lg overflow-hidden p-3">
        <svg
          viewBox="0 0 600 440"
          className="w-full h-auto max-h-[320px] select-none"
          role="img"
          aria-label="Ethiopia Agro-Ecological Telemetry Map"
        >
          <defs>
            <pattern id="topo-grid" width="30" height="30" patternUnits="userSpaceOnUse">
              <path
                d="M 30 0 L 0 0 0 30"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="0.7"
              />
            </pattern>
          </defs>

          <rect width="600" height="440" fill="url(#topo-grid)" />

          {/* Ethiopia national boundary stylized cartographic polygon */}
          <path
            d="M 275 32 L 348 45 L 395 88 L 435 128 L 478 168 L 515 215 L 542 252 L 568 278 L 518 338 L 476 382 L 428 408 L 368 386 L 308 398 L 245 412 L 188 386 L 138 352 L 108 308 L 96 248 L 128 198 L 154 148 L 185 95 L 228 54 Z"
            fill="#ffffff"
            stroke="#94a3b8"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />

          {/* Highland Dega / Weyna Dega Plateau Massif */}
          <path
            d="M 218 88 L 325 78 L 352 145 L 336 225 L 315 315 L 265 362 L 195 342 L 176 268 L 192 175 Z"
            fill="#f0fdf4"
            stroke="#bbf7d0"
            strokeWidth="1.2"
          />

          {/* Great Rift Valley Diagonal Corridor */}
          <path
            d="M 432 142 C 392 188, 354 242, 318 292 C 296 322, 282 356, 265 398"
            fill="none"
            stroke="#fde68a"
            strokeWidth="16"
            strokeLinecap="round"
            opacity="0.45"
          />

          {/* Lake Tana */}
          <ellipse cx="240" cy="146" rx="14" ry="10" fill="#bae6fd" stroke="#0284c7" strokeWidth="1" />

          {/* Blue Nile (Abay) River Arc */}
          <path
            d="M 240 156 C 262 185, 282 215, 245 235 C 202 252, 154 245, 110 218"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />

          {/* Wabi Shebelle River */}
          <path
            d="M 332 318 C 395 326, 455 348, 520 398"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.3"
            strokeDasharray="4 3"
          />

          {/* Elevation & Zone Labels */}
          <text x="204" y="122" className="fill-emerald-800/70 text-[10px] font-mono">
            HIGHLAND PLATEAU
          </text>
          <text
            x="336"
            y="246"
            transform="rotate(-38 336 246)"
            className="fill-amber-700/70 text-[9px] font-mono"
          >
            RIFT VALLEY
          </text>
          <text x="452" y="326" className="fill-slate-400 text-[9px] font-mono">
            OGADEN BASIN
          </text>

          {/* Station Markers */}
          {regions.map((region) => {
            const isSelected = region.id === selectedRegionId;
            const zoneFill =
              region.agroZone === 'Dega'
                ? '#047857'
                : region.agroZone === 'Weyna Dega'
                  ? '#0284c7'
                  : '#d97706';

            return (
              <g
                key={region.id}
                transform={`translate(${region.svgX}, ${region.svgY})`}
                onClick={() => onSelectRegion(region.id)}
                className="cursor-pointer"
              >
                {isSelected && (
                  <circle
                    r="14"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                )}
                <circle
                  r={isSelected ? 7.5 : 5.5}
                  fill={zoneFill}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  x={region.svgX > 430 ? -10 : 10}
                  y={4}
                  textAnchor={region.svgX > 430 ? 'end' : 'start'}
                  className={`text-[11px] font-sans ${
                    isSelected ? 'fill-slate-950 font-semibold' : 'fill-slate-600 font-medium'
                  }`}
                >
                  {region.localNames[language]}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Map Legend Strip */}
        <div className="mt-2 pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-700 inline-block" />
              Dega (&gt;2,300m)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" />
              Weyna Dega (1,500–2,300m)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
              Kolla (&lt;1,500m)
            </span>
          </div>
          <span className="font-mono tabular-nums text-slate-500">
            {activeRegion.lat.toFixed(2)}°N, {activeRegion.lon.toFixed(2)}°E
          </span>
        </div>
      </div>

      {/* Accessible Station Selector Buttons */}
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-label="Ethiopian agricultural stations">
        {regions.map((region) => {
          const active = region.id === selectedRegionId;
          return (
            <button
              key={region.id}
              type="button"
              onClick={() => onSelectRegion(region.id)}
              className={`px-2.5 py-2 text-left rounded-md border text-xs transition-colors truncate ${
                active
                  ? 'bg-emerald-700 text-white border-emerald-700 font-semibold'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <span className="block truncate">{region.localNames[language]}</span>
              <span
                className={`block text-[11px] font-mono tabular-nums ${
                  active ? 'text-emerald-100' : 'text-slate-400'
                }`}
              >
                {region.elevationM}m
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
