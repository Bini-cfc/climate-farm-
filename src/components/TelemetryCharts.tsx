import { useState } from 'react';
import type { DailyWeatherPoint, MonthlySimulationPoint } from '../lib/agronomy';

interface WeeklyHydrologyChartProps {
  daily: DailyWeatherPoint[];
  rainfallLabel: string;
  et0Label: string;
}

export function WeeklyHydrologyChart({
  daily,
  rainfallLabel,
  et0Label,
}: WeeklyHydrologyChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (daily.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center border border-slate-200 rounded-lg text-sm text-slate-500">
        No daily forecast telemetry available.
      </div>
    );
  }

  const width = 560;
  const height = 220;
  const pad = { top: 20, right: 20, bottom: 32, left: 38 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    12,
    ...daily.map((d) => Math.max(d.precipitationMm, d.et0Mm))
  );
  const yCeiling = Math.ceil(maxVal / 5) * 5;
  const stepX = plotW / daily.length;
  const barW = Math.min(34, stepX * 0.48);

  const et0Points = daily
    .map((d, i) => {
      const cx = pad.left + i * stepX + stepX / 2;
      const cy = pad.top + plotH - (d.et0Mm / yCeiling) * plotH;
      return `${cx},${cy}`;
    })
    .join(' ');

  const hovered = hoveredIdx !== null ? daily[hoveredIdx] : null;

  return (
    <div className="relative">
      <div className="flex items-center justify-between gap-4 mb-2 text-xs text-slate-600">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 bg-sky-600 inline-block rounded-xs" />
            {rainfallLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-amber-600 inline-block" />
            {et0Label}
          </span>
        </div>
        {hovered && (
          <div className="font-mono tabular-nums text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
            {hovered.date.slice(5)} · Rain {hovered.precipitationMm}mm · ETo {hovered.et0Mm}mm ·{' '}
            {hovered.tempMaxC}°/{hovered.tempMinC}°C
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label="7-Day Rainfall vs Evapotranspiration Chart"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const y = pad.top + plotH * (1 - frac);
          const val = Math.round(yCeiling * frac);
          return (
            <g key={frac}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {val}
              </text>
            </g>
          );
        })}

        {daily.map((d, i) => {
          const cx = pad.left + i * stepX + stepX / 2;
          const barH = (d.precipitationMm / yCeiling) * plotH;
          const barY = pad.top + plotH - barH;
          const isHovered = hoveredIdx === i;

          return (
            <g
              key={d.date}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-crosshair"
            >
              <rect
                x={pad.left + i * stepX}
                y={pad.top}
                width={stepX}
                height={plotH}
                fill={isHovered ? '#f1f5f9' : 'transparent'}
              />
              <rect
                x={cx - barW / 2}
                y={barY}
                width={barW}
                height={Math.max(1, barH)}
                rx="2"
                fill={isHovered ? '#0369a1' : '#0284c7'}
              />
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {d.date.slice(5)}
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke="#d97706"
          strokeWidth="2"
          points={et0Points}
        />

        {daily.map((d, i) => {
          const cx = pad.left + i * stepX + stepX / 2;
          const cy = pad.top + plotH - (d.et0Mm / yCeiling) * plotH;
          return (
            <circle
              key={`pt-${d.date}`}
              cx={cx}
              cy={cy}
              r={hoveredIdx === i ? 4.5 : 3}
              fill="#d97706"
              stroke="#ffffff"
              strokeWidth="1.5"
              pointerEvents="none"
            />
          );
        })}
      </svg>
    </div>
  );
}

interface SeasonalWaterYieldChartProps {
  series: MonthlySimulationPoint[];
}

export function SeasonalWaterYieldChart({ series }: SeasonalWaterYieldChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const width = 620;
  const height = 240;
  const pad = { top: 20, right: 20, bottom: 32, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxMm = Math.max(
    100,
    ...series.map((s) => Math.max(s.baselineRainMm, s.scenarioRainMm, s.cropWaterNeedMm))
  );
  const yMax = Math.ceil(maxMm / 50) * 50;
  const stepX = plotW / Math.max(1, series.length);
  const barW = Math.min(24, stepX * 0.28);

  const demandLine = series
    .map((s, i) => {
      const cx = pad.left + i * stepX + stepX / 2;
      const cy = pad.top + plotH - (s.cropWaterNeedMm / yMax) * plotH;
      return `${cx},${cy}`;
    })
    .join(' ');

  const hovered = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-2 text-xs text-slate-600">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 bg-slate-300 inline-block rounded-xs" />
            Baseline Rain (mm)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 bg-emerald-700 inline-block rounded-xs" />
            Scenario Rain (mm)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-amber-600 inline-block" />
            Crop Water Demand (mm)
          </span>
        </div>
        {hovered && (
          <div className="font-mono tabular-nums text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
            {hovered.monthLabel} · Base {hovered.baselineRainMm}mm · Sim {hovered.scenarioRainMm}mm ·
            Need {hovered.cropWaterNeedMm}mm
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label="Seasonal Water Balance Projection Chart"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const y = pad.top + plotH * (1 - frac);
          const val = Math.round(yMax * frac);
          return (
            <g key={frac}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {val}
              </text>
            </g>
          );
        })}

        {series.map((s, i) => {
          const cx = pad.left + i * stepX + stepX / 2;
          const baseH = (s.baselineRainMm / yMax) * plotH;
          const scenH = (s.scenarioRainMm / yMax) * plotH;
          return (
            <g
              key={s.monthLabel}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-crosshair"
            >
              <rect
                x={pad.left + i * stepX}
                y={pad.top}
                width={stepX}
                height={plotH}
                fill={hoveredIdx === i ? '#f8fafc' : 'transparent'}
              />
              <rect
                x={cx - barW - 2}
                y={pad.top + plotH - baseH}
                width={barW}
                height={Math.max(1, baseH)}
                rx="2"
                fill="#cbd5e1"
              />
              <rect
                x={cx + 2}
                y={pad.top + plotH - scenH}
                width={barW}
                height={Math.max(1, scenH)}
                rx="2"
                fill="#15803d"
              />
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-600 text-[11px] font-mono"
              >
                {s.monthLabel}
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke="#d97706"
          strokeWidth="2.2"
          points={demandLine}
        />

        {series.map((s, i) => {
          const cx = pad.left + i * stepX + stepX / 2;
          const cy = pad.top + plotH - (s.cropWaterNeedMm / yMax) * plotH;
          return (
            <circle
              key={`need-${s.monthLabel}`}
              cx={cx}
              cy={cy}
              r={hoveredIdx === i ? 4.5 : 3.2}
              fill="#d97706"
              stroke="#ffffff"
              strokeWidth="1.5"
              pointerEvents="none"
            />
          );
        })}
      </svg>
    </div>
  );
}
