export type QualityStatus = 'pass' | 'warn' | 'fail' | 'unavailable';

export interface DatasetQualityReport {
  id: string;
  source: string;
  variable: string;
  units: string;
  spatialResolution: string;
  temporalResolution: string;
  historicalCoverage: string;
  lastUpdate: string;
  totalObservations: number;
  missingObservations: number;
  duplicateCount: number;
  outlierCount: number;
  unitConsistent: boolean;
  timezoneValid: boolean;
  qcStatus: QualityStatus;
  qcNotes: string[];
}

export interface SeriesAuditInput {
  id: string;
  source: string;
  variable: string;
  units: string;
  expectedUnits: string;
  spatialResolution: string;
  temporalResolution: string;
  historicalCoverage: string;
  lastUpdate: string;
  timestamps: string[];
  values: Array<number | null | undefined>;
  minPlausible: number;
  maxPlausible: number;
  timezone?: string;
  expectedTimezone?: string;
  unavailableReason?: string;
}

export function auditTimeSeriesQuality(input: SeriesAuditInput): DatasetQualityReport {
  if (input.unavailableReason || input.timestamps.length === 0) {
    return {
      id: input.id,
      source: input.source,
      variable: input.variable,
      units: input.units,
      spatialResolution: input.spatialResolution,
      temporalResolution: input.temporalResolution,
      historicalCoverage: input.historicalCoverage,
      lastUpdate: input.lastUpdate,
      totalObservations: 0,
      missingObservations: 0,
      duplicateCount: 0,
      outlierCount: 0,
      unitConsistent: input.units === input.expectedUnits,
      timezoneValid: !input.expectedTimezone || input.timezone === input.expectedTimezone,
      qcStatus: 'unavailable',
      qcNotes: [input.unavailableReason ?? 'No observations returned from external data provider.'],
    };
  }

  const seenDates = new Set<string>();
  let duplicateCount = 0;
  let invalidDateCount = 0;
  let missingObservations = 0;
  let outlierCount = 0;

  for (let i = 0; i < input.timestamps.length; i++) {
    const ts = input.timestamps[i];
    if (!/^\d{4}-\d{2}-\d{2}/.test(ts)) {
      invalidDateCount += 1;
    } else if (seenDates.has(ts)) {
      duplicateCount += 1;
    } else {
      seenDates.add(ts);
    }

    const val = input.values[i];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < -900) {
      missingObservations += 1;
    } else if (val < input.minPlausible || val > input.maxPlausible) {
      outlierCount += 1;
    }
  }

  const unitConsistent = input.units === input.expectedUnits;
  const timezoneValid =
    !input.expectedTimezone || !input.timezone || input.timezone === input.expectedTimezone;

  const qcNotes: string[] = [];
  if (missingObservations > 0) {
    qcNotes.push(
      `${missingObservations} missing/fill observation(s) flagged and preserved as null (never replaced with 0).`
    );
  }
  if (duplicateCount > 0) {
    qcNotes.push(`${duplicateCount} duplicate timestamp(s) detected.`);
  }
  if (outlierCount > 0) {
    qcNotes.push(
      `${outlierCount} physical-bounds outlier(s) outside [${input.minPlausible}, ${input.maxPlausible}] ${input.expectedUnits}.`
    );
  }
  if (invalidDateCount > 0) {
    qcNotes.push(`${invalidDateCount} malformed ISO date/timestamp entry(ies).`);
  }
  if (!unitConsistent) {
    qcNotes.push(`Unit mismatch: received "${input.units}", expected "${input.expectedUnits}".`);
  }
  if (!timezoneValid) {
    qcNotes.push(
      `Timezone mismatch: received "${input.timezone}", expected "${input.expectedTimezone}".`
    );
  }

  let qcStatus: QualityStatus = 'pass';
  if (!unitConsistent || !timezoneValid || invalidDateCount > 0 || missingObservations === input.timestamps.length) {
    qcStatus = 'fail';
  } else if (missingObservations > 0 || duplicateCount > 0 || outlierCount > 0) {
    qcStatus = 'warn';
  } else {
    qcNotes.push('All timestamp, unit, completeness, and physical-bounds checks passed.');
  }

  return {
    id: input.id,
    source: input.source,
    variable: input.variable,
    units: input.units,
    spatialResolution: input.spatialResolution,
    temporalResolution: input.temporalResolution,
    historicalCoverage: input.historicalCoverage,
    lastUpdate: input.lastUpdate,
    totalObservations: input.timestamps.length,
    missingObservations,
    duplicateCount,
    outlierCount,
    unitConsistent,
    timezoneValid,
    qcStatus,
    qcNotes,
  };
}
