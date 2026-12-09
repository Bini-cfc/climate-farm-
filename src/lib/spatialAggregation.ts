export interface SpatialPointSample {
  name: string;
  lat: number;
  lon: number;
  elevationM?: number | null;
  valueMm: number | null;
}

export interface SpatialAggregationResult {
  regionName: string;
  datasetResolution: string;
  sampleCount: number;
  validSampleCount: number;
  meanMm: number | null;
  minMm: number | null;
  maxMm: number | null;
  spatialSpreadMm: number | null;
  coefficientOfVariationPct: number | null;
  representativenessWarning: string;
}

/**
 * Aggregates meteorological values across multiple spatial coordinates inside an administrative region
 * rather than assuming a single point represents an entire Ethiopian region or woreda.
 */
export function aggregateRegionalSamples(
  regionName: string,
  datasetResolution: string,
  samples: SpatialPointSample[]
): SpatialAggregationResult {
  const validValues = samples
    .map((s) => s.valueMm)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (validValues.length === 0) {
    return {
      regionName,
      datasetResolution,
      sampleCount: samples.length,
      validSampleCount: 0,
      meanMm: null,
      minMm: null,
      maxMm: null,
      spatialSpreadMm: null,
      coefficientOfVariationPct: null,
      representativenessWarning: `No valid observations available across ${samples.length} sample point(s) in ${regionName}.`,
    };
  }

  const mean = validValues.reduce((a, b) => a + b, 0) / validValues.length;
  const min = Math.min(...validValues);
  const max = Math.max(...validValues);
  const variance =
    validValues.length > 1
      ? validValues.reduce((sum, x) => sum + (x - mean) * (x - mean), 0) /
        (validValues.length - 1)
      : 0;
  const stdDev = Math.sqrt(variance);
  const cvPct = mean > 0.5 && validValues.length > 1 ? Math.round((stdDev / mean) * 1000) / 10 : null;

  const warning =
    validValues.length === 1
      ? `Single-coordinate estimate at ${datasetResolution} grid spacing. Do not assume one location represents all micro-climates across ${regionName}.`
      : `Aggregated across ${validValues.length} distinct reference points in ${regionName} (grid resolution ${datasetResolution}). Spatial range ${min.toFixed(1)}–${max.toFixed(1)} mm reflects elevation & orographic gradients; grid cells still smooth sub-grid local convective storms.`;

  return {
    regionName,
    datasetResolution,
    sampleCount: samples.length,
    validSampleCount: validValues.length,
    meanMm: Math.round(mean * 10) / 10,
    minMm: Math.round(min * 10) / 10,
    maxMm: Math.round(max * 10) / 10,
    spatialSpreadMm: Math.round((max - min) * 10) / 10,
    coefficientOfVariationPct: cvPct,
    representativenessWarning: warning,
  };
}
