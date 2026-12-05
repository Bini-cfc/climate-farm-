import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  ETHIOPIA_CROPS,
  ETHIOPIA_SOILS,
  simulateSeasonalScenario,
  type CropId,
  type LanguageCode,
  type RegionProfile,
  type SoilTypeId,
} from '../lib/agronomy';
import type { TranslationBundle } from '../lib/i18n';
import { SeasonalWaterYieldChart } from './TelemetryCharts';

export interface FarmPlotRecord {
  id: string;
  createdAt: string;
  regionId: string;
  regionName: string;
  cropId: CropId;
  soilId: SoilTypeId;
  hectares: number;
  suitabilityScore: number;
  suitabilityRating: string;
  projectedYieldTonsPerHa: number;
  notes: string;
}

interface SeasonalSimulatorProps {
  region: RegionProfile;
  language: LanguageCode;
  t: TranslationBundle;
  plots: FarmPlotRecord[];
  onDeletePlot: (id: string) => Promise<void>;
}

export function SeasonalSimulator({
  region,
  language,
  t,
  plots,
  onDeletePlot,
}: SeasonalSimulatorProps) {
  const [cropId, setCropId] = useState<CropId>(region.primaryCrops[0] ?? 'teff');
  const [soilId, setSoilId] = useState<SoilTypeId>(region.dominantSoil);
  const [hectares, setHectares] = useState<number>(2.5);
  const [rainfallAnomalyPct, setRainfallAnomalyPct] = useState<number>(-15);
  const [tempShiftC, setTempShiftC] = useState<number>(1.2);
  const [irrigationEfficiencyPct, setIrrigationEfficiencyPct] = useState<number>(35);

  useEffect(() => {
    setCropId(region.primaryCrops[0] ?? 'teff');
    setSoilId(region.dominantSoil);
  }, [region.id, region.primaryCrops, region.dominantSoil]);

  const crop = ETHIOPIA_CROPS.find((c) => c.id === cropId) ?? ETHIOPIA_CROPS[0];
  const soil = ETHIOPIA_SOILS.find((s) => s.id === soilId) ?? ETHIOPIA_SOILS[0];

  const result = simulateSeasonalScenario({
    region,
    crop,
    soil,
    hectares,
    rainfallAnomalyPct,
    tempShiftC,
    irrigationEfficiencyPct,
  });

  const riskClass =
    result.droughtRisk === 'Low'
      ? 'text-emerald-700'
      : result.droughtRisk === 'Moderate'
        ? 'text-amber-700'
        : 'text-rose-700';

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h2 className="text-xl font-semibold text-slate-900">{t.simulatorTitle}</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {t.simulatorSubtitle} · {region.localNames[language]}
        </p>
      </div>

      {/* 4-Column Scenario KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">{t.projectedYieldLabel}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {result.projectedYieldTonsPerHa.toFixed(2)}
            </span>
            <span className="text-xs font-mono uppercase text-slate-400">t/ha</span>
          </div>
          <div
            className={`mt-1 text-xs font-mono tabular-nums ${
              result.yieldChangePct >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {result.yieldChangePct >= 0 ? '+' : ''}
            {result.yieldChangePct}% {t.vsBaselineLabel}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">{t.totalHarvestLabel}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {result.totalHarvestQuintals.toFixed(1)}
            </span>
            <span className="text-xs font-mono uppercase text-slate-400">qtl</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Baseline: {result.baselineHarvestQuintals.toFixed(1)} qtl
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">{t.waterDeficitLabel}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {result.waterDeficitMm.toFixed(0)}
            </span>
            <span className="text-xs font-mono uppercase text-slate-400">mm</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Supply {result.effectiveWaterMm} / Need {result.cropWaterDemandMm} mm
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">{t.estimatedRevenueLabel}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {result.estimatedRevenueEtb.toLocaleString()}
            </span>
            <span className="text-xs font-mono uppercase text-slate-400">ETB</span>
          </div>
          <div className={`mt-1 text-xs font-semibold ${riskClass}`}>
            {t.droughtRiskLabel}: {t.droughtRisks[result.droughtRisk]}
          </div>
        </div>
      </div>

      {/* Controls + Seasonal Projection Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sim-crop" className="block text-xs font-medium text-slate-700 mb-1">
                {t.cropSelectLabel}
              </label>
              <select
                id="sim-crop"
                value={cropId}
                onChange={(e) => setCropId(e.target.value as CropId)}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {ETHIOPIA_CROPS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {t.crops[c.id]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sim-soil" className="block text-xs font-medium text-slate-700 mb-1">
                {t.soilSelectLabel}
              </label>
              <select
                id="sim-soil"
                value={soilId}
                onChange={(e) => setSoilId(e.target.value as SoilTypeId)}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {ETHIOPIA_SOILS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t.soils[s.id]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="sim-rain" className="font-medium text-slate-700">
                {t.rainfallAnomalyLabel}
              </label>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {rainfallAnomalyPct >= 0 ? '+' : ''}
                {rainfallAnomalyPct}%
              </span>
            </div>
            <input
              id="sim-rain"
              type="range"
              min={-40}
              max={40}
              step={5}
              value={rainfallAnomalyPct}
              onChange={(e) => setRainfallAnomalyPct(Number(e.target.value))}
              className="w-full accent-emerald-700"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="sim-temp" className="font-medium text-slate-700">
                {t.tempShiftLabel}
              </label>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                +{tempShiftC.toFixed(1)}°C
              </span>
            </div>
            <input
              id="sim-temp"
              type="range"
              min={0}
              max={3.5}
              step={0.1}
              value={tempShiftC}
              onChange={(e) => setTempShiftC(Number(e.target.value))}
              className="w-full accent-amber-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="sim-irrigation" className="font-medium text-slate-700">
                {t.irrigationEffLabel}
              </label>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {irrigationEfficiencyPct}%
              </span>
            </div>
            <input
              id="sim-irrigation"
              type="range"
              min={0}
              max={85}
              step={5}
              value={irrigationEfficiencyPct}
              onChange={(e) => setIrrigationEfficiencyPct(Number(e.target.value))}
              className="w-full accent-sky-600"
            />
          </div>

          <div>
            <label htmlFor="sim-ha" className="block text-xs font-medium text-slate-700 mb-1">
              {t.hectaresLabel}
            </label>
            <input
              id="sim-ha"
              type="number"
              min={0.25}
              max={500}
              step={0.25}
              value={hectares}
              onChange={(e) => setHectares(Math.max(0.25, Number(e.target.value) || 0.25))}
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900"
            />
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-3">
            <h3 className="text-base font-semibold text-slate-900">
              6-Month Growing Cycle Water Balance ({region.localNames[language]})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparing historical baseline precipitation against stressed scenario rainfall and crop
              evapotranspiration demand.
            </p>
          </div>
          <SeasonalWaterYieldChart series={result.monthlySeries} />
        </div>
      </div>

      {/* Regional Farm Plot Ledger */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-base font-semibold text-slate-900 mb-3">{t.ledgerTitle}</h3>
        {plots.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">{t.ledgerEmpty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 text-left font-medium">{t.regionLabel}</th>
                  <th className="py-2 text-left font-medium">{t.cropSelectLabel}</th>
                  <th className="py-2 text-left font-medium">{t.soilSelectLabel}</th>
                  <th className="py-2 text-right font-medium">{t.hectaresLabel}</th>
                  <th className="py-2 text-right font-medium">{t.suitabilityScore}</th>
                  <th className="py-2 text-right font-medium">{t.projectedYieldLabel}</th>
                  <th className="py-2 text-right font-medium">{t.actionHeader}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {plots.map((plot) => (
                  <tr key={plot.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{plot.regionName}</div>
                      <div className="text-xs text-slate-400 truncate max-w-[260px]">
                        {plot.notes}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-slate-700">
                      {t.crops[plot.cropId] ?? plot.cropId}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-slate-600">
                      {t.soils[plot.soilId] ?? plot.soilId}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800">
                      {plot.hectares.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-medium text-slate-900">
                      {plot.suitabilityScore}/100
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800">
                      {plot.projectedYieldTonsPerHa.toFixed(2)} t/ha
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => onDeletePlot(plot.id)}
                        aria-label={`${t.deletePlot} ${plot.regionName}`}
                        className="p-1.5 text-slate-400 hover:text-rose-700 rounded transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
