import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { bi, type SiteLanguage } from '../lib/bilingualText';

interface ExpandableSectionProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  language?: SiteLanguage;
  children: ReactNode;
}

export function ExpandableSection({
  title,
  summary,
  defaultOpen = false,
  language = 'en',
  children,
}: ExpandableSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="border-t border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full py-3.5 px-4 flex items-center justify-between gap-4 text-left hover:bg-emerald-50/40 transition-colors"
      >
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-sm font-medium text-slate-900">{title}</span>
          {summary && <span className="text-xs text-slate-500 truncate">{summary}</span>}
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 shrink-0 whitespace-nowrap">
          {open ? bi(language, 'Hide', 'ደብቅ') : bi(language, 'Details', 'ዝርዝር')}
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {open && (
        <div className="px-4 pb-5 pt-2 border-t border-slate-100">{children}</div>
      )}
    </section>
  );
}
