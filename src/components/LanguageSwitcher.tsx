import type { SiteLanguage } from '../lib/bilingualText';

interface LanguageSwitcherProps {
  language: SiteLanguage;
  onChange: (lang: SiteLanguage) => void;
  tone?: 'landing' | 'dashboard';
}

export function LanguageSwitcher({
  language,
  onChange,
  tone = 'dashboard',
}: LanguageSwitcherProps) {
  const isLanding = tone === 'landing';

  return (
    <div
      role="group"
      aria-label={language === 'am' ? 'የቋንቋ መቀየሪያ' : 'Language selector'}
      className={`inline-flex items-center rounded p-0.5 border shrink-0 ${
        isLanding ? 'border-[#252B27]/20 bg-white/70' : 'border-slate-200 bg-slate-50'
      }`}
    >
      <button
        type="button"
        onClick={() => onChange('en')}
        aria-pressed={language === 'en'}
        className={`px-2 py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap ${
          language === 'en'
            ? isLanding
              ? 'bg-[#173F35] text-[#F7F8F3]'
              : 'bg-emerald-800 text-white'
            : isLanding
              ? 'text-[#252B27]/80 hover:text-[#173F35]'
              : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => onChange('am')}
        aria-pressed={language === 'am'}
        className={`px-2 py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap ${
          language === 'am'
            ? isLanding
              ? 'bg-[#173F35] text-[#F7F8F3]'
              : 'bg-emerald-800 text-white'
            : isLanding
              ? 'text-[#252B27]/80 hover:text-[#173F35]'
              : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        አማ
      </button>
    </div>
  );
}
