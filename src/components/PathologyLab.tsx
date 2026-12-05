import { useState } from 'react';
import { Microscope, Upload } from 'lucide-react';
import { ETHIOPIA_CROPS, type CropId, type LanguageCode, type RegionProfile } from '../lib/agronomy';
import type { TranslationBundle } from '../lib/i18n';

interface SampleSpecimen {
  id: string;
  label: string;
  cropId: CropId;
  filename: string;
  imageUrl: string;
  defaultSymptoms: string;
}

const SAMPLE_SPECIMENS: SampleSpecimen[] = [
  {
    id: 'coffee-rust',
    label: 'Arabica Coffee Leaf — Rust Pustules',
    cropId: 'coffee',
    filename: 'crop_coffee_rust_1796478716281.jpg',
    imageUrl: '/src/assets/images/crop_coffee_rust_1796478716281.jpg',
    defaultSymptoms:
      'Orange-yellow powdery pustules spreading across leaf surfaces after humid Kiremt showers.',
  },
  {
    id: 'maize-blight',
    label: 'Highland Maize — Necrotic Leaf Lesions',
    cropId: 'maize',
    filename: 'crop_maize_blight_1796478717052.jpg',
    imageUrl: '/src/assets/images/crop_maize_blight_1796478717052.jpg',
    defaultSymptoms:
      'Elongated gray-tan cigar-shaped necrotic lesions along lower and mid-canopy leaves.',
  },
  {
    id: 'teff-healthy',
    label: 'Amhara Highland Teff — Canopy Check',
    cropId: 'teff',
    filename: 'crop_teff_highland_1796478716876.jpg',
    imageUrl: '/src/assets/images/crop_teff_highland_1796478716876.jpg',
    defaultSymptoms: 'Checking terraced highland teff panicles for lodging or rust risk.',
  },
];

interface DiagnosisResult {
  conditionName: string;
  pathogenOrCause: string;
  confidenceLabel: string;
  severity: string;
  climateTrigger: string;
  immediateActions: string[];
  organicTreatments: string[];
  preventionNextSeason: string;
}

interface PathologyLabProps {
  region: RegionProfile;
  language: LanguageCode;
  t: TranslationBundle;
}

export function PathologyLab({ region, language, t }: PathologyLabProps) {
  const [selectedSample, setSelectedSample] = useState<SampleSpecimen | null>(SAMPLE_SPECIMENS[0]);
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(null);
  const [uploadedMime, setUploadedMime] = useState<string>('image/jpeg');
  const [cropId, setCropId] = useState<CropId>('coffee');
  const [symptoms, setSymptoms] = useState<string>(SAMPLE_SPECIMENS[0].defaultSymptoms);

  const [diagnosis, setDiagnosis] = useState<DiagnosisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgErrorIds, setImgErrorIds] = useState<Record<string, boolean>>({});

  function handleSelectSample(sample: SampleSpecimen) {
    setSelectedSample(sample);
    setUploadedDataUrl(null);
    setCropId(sample.cropId);
    setSymptoms(sample.defaultSymptoms);
    setDiagnosis(null);
    setError(null);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedSample(null);
    setUploadedMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedDataUrl(reader.result);
        setDiagnosis(null);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleRunDiagnosis(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const payload = uploadedDataUrl
        ? {
            imageBase64: uploadedDataUrl,
            mimeType: uploadedMime,
            cropId,
            regionId: region.id,
            symptoms,
            language,
          }
        : {
            sampleFilename: selectedSample?.filename,
            cropId,
            regionId: region.id,
            symptoms,
            language,
          };

      const res = await fetch('/api/ai/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Diagnosis failed');
      }
      setDiagnosis(data.diagnosis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete diagnosis');
    } finally {
      setLoading(false);
    }
  }

  const previewUrl = uploadedDataUrl ?? selectedSample?.imageUrl ?? null;

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h2 className="text-xl font-semibold text-slate-900">{t.pathologyTitle}</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {t.pathologySubtitle} · {region.localNames[language]}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Specimen Selection & Upload */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <div className="text-xs font-semibold text-slate-700 mb-2">
              {t.sampleSpecimensLabel}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SAMPLE_SPECIMENS.map((sample) => {
                const isActive = !uploadedDataUrl && selectedSample?.id === sample.id;
                const hasImgErr = imgErrorIds[sample.id];
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSelectSample(sample)}
                    className={`text-left rounded-md border overflow-hidden transition-colors ${
                      isActive
                        ? 'border-emerald-700 ring-2 ring-emerald-700/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden">
                      {!hasImgErr ? (
                        <img
                          src={sample.imageUrl}
                          alt={sample.label}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setImgErrorIds((prev) => ({ ...prev, [sample.id]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-50 to-slate-100 text-[10px] text-slate-500 p-2 text-center">
                          {sample.label}
                        </div>
                      )}
                    </div>
                    <div className="p-1.5 text-[11px] font-medium text-slate-800 truncate">
                      {t.crops[sample.cropId]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="specimen-upload"
              className="flex items-center justify-center gap-2 w-full px-3 py-2.5 border border-dashed border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4 text-slate-500" />
              {t.uploadSpecimenLabel}
              <input
                id="specimen-upload"
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          {previewUrl && (
            <div className="aspect-[4/3] rounded-md overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src={previewUrl}
                alt={selectedSample?.label || 'Uploaded crop specimen'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <form onSubmit={handleRunDiagnosis} className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="pathology-crop" className="block text-xs font-medium text-slate-700 mb-1">
                {t.cropSelectLabel}
              </label>
              <select
                id="pathology-crop"
                value={cropId}
                onChange={(e) => setCropId(e.target.value as CropId)}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              >
                {ETHIOPIA_CROPS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {t.crops[c.id]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pathology-symptoms" className="block text-xs font-medium text-slate-700 mb-1">
                Field Observations
              </label>
              <textarea
                id="pathology-symptoms"
                rows={3}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder={t.symptomsPlaceholder}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !previewUrl}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors disabled:opacity-60"
            >
              <Microscope className="w-4 h-4" />
              {loading ? t.diagnosingBtn : t.runDiagnosisBtn}
            </button>
          </form>
        </div>

        {/* Right Diagnosis Output */}
        <div className="lg:col-span-7 space-y-4">
          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800">
              {error}
            </div>
          )}

          {loading && (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 animate-pulse">
              <div className="h-6 bg-slate-200 rounded w-1/2" />
              <div className="h-4 bg-slate-100 rounded w-full" />
              <div className="h-24 bg-slate-100 rounded" />
              <div className="h-24 bg-slate-100 rounded" />
            </div>
          )}

          {!loading && !diagnosis && !error && (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Select one of the Ethiopian crop pathology specimens on the left or upload a leaf
                photo from your field, then click{' '}
                <span className="font-semibold text-slate-900">{t.runDiagnosisBtn}</span>.
              </p>
            </div>
          )}

          {!loading && diagnosis && (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div className="pb-4 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500">{t.diagnosisResultTitle}</div>
                  <h3 className="text-xl font-semibold text-slate-900 mt-0.5">
                    {diagnosis.conditionName}
                  </h3>
                  <div className="text-xs text-slate-500 mt-1">
                    {t.pathogenLabel}: {diagnosis.pathogenOrCause} · {diagnosis.confidenceLabel}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">{t.severityLabel}</div>
                  <div className="text-sm font-semibold text-amber-700 mt-0.5">
                    {diagnosis.severity}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-1">
                  {t.climateTriggerLabel}
                </h4>
                <p className="text-sm text-slate-800 leading-relaxed">
                  {diagnosis.climateTrigger}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100">
                <div>
                  <h4 className="text-xs font-semibold text-slate-500 mb-2">
                    {t.immediateActionsLabel}
                  </h4>
                  <ul className="space-y-1.5 text-sm text-slate-800 list-disc list-inside">
                    {diagnosis.immediateActions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-500 mb-2">
                    {t.organicTreatmentsLabel}
                  </h4>
                  <ul className="space-y-1.5 text-sm text-slate-800 list-disc list-inside">
                    {diagnosis.organicTreatments.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200">
                <h4 className="text-xs font-semibold text-slate-500 mb-1">
                  {t.preventionLabel}
                </h4>
                <p className="text-sm text-slate-800 leading-relaxed">
                  {diagnosis.preventionNextSeason}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
