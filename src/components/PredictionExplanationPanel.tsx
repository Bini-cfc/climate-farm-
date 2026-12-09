import { Info } from 'lucide-react';
import { bi, type SiteLanguage } from '../lib/bilingualText';

export interface PredictionExplanationProps {
  language?: SiteLanguage;
  title?: string;
  whatPredicted: string;
  supportingData: string;
  scientificMethod: string;
  forecastPeriod: string;
  uncertaintyNote: string;
  lastUpdated: string;
  independentPerformance: string;
}

export function PredictionExplanationPanel({
  language = 'en',
  title,
  whatPredicted,
  supportingData,
  scientificMethod,
  forecastPeriod,
  uncertaintyNote,
  lastUpdated,
  independentPerformance,
}: PredictionExplanationProps) {
  const resolvedTitle = title ?? bi(language, 'Prediction Basis & Transparency', 'የትንበያ መሠረት እና ግልጽነት');
  const rows = [
    { label: bi(language, '1. What is Predicted', '1. የሚተነበየው ምንድን ነው'), value: whatPredicted },
    { label: bi(language, '2. Supporting Data Sources', '2. ደጋፊ የመረጃ ምንጮች'), value: supportingData },
    { label: bi(language, '3. Scientific Method', '3. ሳይንሳዊ ዘዴ'), value: scientificMethod },
    { label: bi(language, '4. Forecast / Reference Period', '4. የትንበያ ጊዜ'), value: forecastPeriod },
    { label: bi(language, '5. Uncertainty & Spread', '5. የእርግጠኛነት መጠን'), value: uncertaintyNote },
    { label: bi(language, '6. Last Updated', '6. የመጨረሻ ማሻሻያ'), value: lastUpdated },
    { label: bi(language, '7. Independent Validation', '7. ነፃ ማረጋገጫ'), value: independentPerformance },
  ];

  return (
    <section
      aria-label={resolvedTitle}
      className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
        <Info className="w-4 h-4 text-slate-600 shrink-0" />
        <h3 className="text-xs font-semibold text-slate-900 tracking-wide">
          {resolvedTitle}
        </h3>
      </div>

      <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-3 text-xs">
        {rows.map((row) => (
          <div key={row.label} className="space-y-0.5">
            <dt className="text-[11px] font-medium text-slate-500">{row.label}</dt>
            <dd className="text-slate-800 leading-relaxed">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
