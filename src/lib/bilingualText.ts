import type { SpatialBoundaryOption } from '../components/SharedLocationBar';
import {
  amAgroZone,
  amCropOrSoil,
  amDayRangeLabel,
  amDroughtStatus,
  amDynamicSummary,
  amHorizonLabel,
  amLayerStopLabel,
  amLayerTitle,
  amModelName,
  amMonthLabel,
  amPlaceName,
  amProviderLabel,
  amTendencyLabel,
} from './amharicText';

export type SiteLanguage = 'en' | 'am';

const STORAGE_KEY = 'climatefarm_lang';

const AMHARIC_TO_ENGLISH_PLACES: Record<string, string> = {
  'ትግራይ ክልል': 'Tigray Region',
  ትግራይ: 'Tigray',
  'አፋር ክልል': 'Afar Region',
  አፋር: 'Afar',
  'አማራ ክልል': 'Amhara Region',
  አማራ: 'Amhara',
  'ቤንሻንጉል ጉሙዝ ክልል': 'Benishangul-Gumuz Region',
  'ቤንሻንጉል ጉሙዝ': 'Benishangul-Gumuz',
  'ጋምቤላ ክልል': 'Gambela Region',
  'ኦሮሚያ ክልል': 'Oromia Region',
  ኦሮሚያ: 'Oromia',
  'አዲስ አበባ': 'Addis Ababa',
  ድሬዳዋ: 'Dire Dawa',
  'ሐረሪ ክልል': 'Harari Region',
  ሐረሪ: 'Harari',
  'ማዕከላዊ ኢትዮጵያ ክልል': 'Central Ethiopia Region',
  'ማዕከላዊ ኢትዮጵያ': 'Central Ethiopia',
  'ሲዳማ ክልል': 'Sidama Region',
  ሲዳማ: 'Sidama',
  'ደቡብ ምዕራብ ኢትዮጵያ ህዝቦች ክልል': "South West Ethiopia Peoples' Region",
  'ደቡብ ኢትዮጵያ ክልል': 'South Ethiopia Region',
  'ሶማሌ ክልል': 'Somali Region',
  ሶማሌ: 'Somali',
  'ምስራቅ ጎጃም ዞን': 'East Gojjam Zone',
  'ጅማ ዞን': 'Jimma Zone',
  ሰመራ: 'Semera',
  አሳይታ: 'Asaita',
  'አዋሽ ሰባት ኪሎ': 'Awash Sebat Kilo',
  መቀሌ: 'Mekelle',
  'ሽሬ (እንዳሥላሴ)': 'Shire (Inda Silase)',
  አዲግራት: 'Adigrat',
  ሁመራ: 'Humera',
  'ደብረ ማርቆስ': 'Debre Markos',
  'ባህር ዳር': 'Bahir Dar',
  ጎንደር: 'Gondar',
  ደሴ: 'Dessie',
  'ደብረ ብርሃን': 'Debre Birhan',
  አሶሳ: 'Asosa',
  'ግልገል በለስ': 'Gilgel Beles',
  ፓዊ: 'Pawi',
  ጋምቤላ: 'Gambela',
  አቦቦ: 'Abobo',
  ፑኝዶ: 'Pugnido',
  አዳማ: 'Adama',
  ጅማ: 'Jimma',
  ነቀምቴ: 'Nekemte',
  ሻሸመኔ: 'Shashamane',
  'ባሌ ሮቤ': 'Bale Robe',
  ጭሮ: 'Chiro',
  ያቤሎ: 'Yabello',
  ሆሳዕና: 'Hosaena',
  ወልቂጤ: 'Welkite',
  ቡታጅራ: 'Butajira',
  ሀዋሳ: 'Hawassa',
  ይርጋለም: 'Yirgalem',
  ቦንጋ: 'Bonga',
  'ሚዛን ተፈሪ': 'Mizan Teferi',
  ቴፒ: 'Tepi',
  'አርባ ምንጭ': 'Arba Minch',
  'ወላይታ ሶዶ': 'Wolaita Sodo',
  ጂንካ: 'Jinka',
  ዲላ: 'Dilla',
  ጅጅጋ: 'Jijiga',
  ጎዴ: 'Gode',
  'ቀብሪ ደሀር': 'Kebri Dehar',
  'ዶሎ አዶ': 'Dollo Ado',
  'ደብረ ማርቆስ (ደጋ)': 'Debre Markos (Highland)',
  'ጅማ (ደቡብ ምዕራብ)': 'Jimma (Humid SW)',
  'አዳማ (ስምጥ ሸለቆ)': 'Adama (Rift Valley)',
  'መቀሌ (ሰሜን)': 'Mekelle (Northern)',
  ኢትዮጵያ: 'Ethiopia',
  ያልታወቀ: 'Unknown',
};

export function resolveInitialSiteLanguage(): SiteLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get('lang');
    if (urlLang === 'en' || urlLang === 'am') {
      return urlLang;
    }
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'am') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function persistSiteLanguage(lang: SiteLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
  document.documentElement.lang = lang;
  document.title =
    lang === 'am'
      ? 'ክላይሜትፋርም AI — የዝናብ ትንበያ እና የድርቅ ክትትል'
      : 'ClimateFarm AI — Rainfall Forecasting & Drought Monitoring';
}

/** Concise bilingual inline helper */
export function bi(lang: SiteLanguage, enText: string, amText: string): string {
  return lang === 'am' ? amText : enText;
}

export function formatCoordsLabel(lang: SiteLanguage, lat: number, lon: number, decimals = 4): string {
  if (lang === 'am') {
    return `${lat.toFixed(decimals)}°ሰ, ${lon.toFixed(decimals)}°ም`;
  }
  return `${lat.toFixed(decimals)}°N, ${lon.toFixed(decimals)}°E`;
}

export function txPlaceName(
  lang: SiteLanguage,
  name: string | null | undefined,
  boundaries: SpatialBoundaryOption[] = []
): string {
  if (!name) return lang === 'am' ? 'ያልታወቀ' : 'Unknown';
  if (lang === 'am') return amPlaceName(name, boundaries);

  const trimmed = name.trim();
  const byBoundary = boundaries.find(
    (b) => b.localNameAm === trimmed || b.name.toLowerCase() === trimmed.toLowerCase() || b.code === trimmed
  );
  if (byBoundary?.name) return byBoundary.name;
  if (AMHARIC_TO_ENGLISH_PLACES[trimmed]) return AMHARIC_TO_ENGLISH_PLACES[trimmed];

  if (trimmed.includes('፣') || trimmed.includes(',')) {
    return trimmed
      .split(/[፣,]/)
      .map((part) => txPlaceName('en', part.trim(), boundaries))
      .join(', ');
  }

  // Convert Amharic coordinate suffix if cached in label
  return trimmed.replace(/°ሰ/g, '°N').replace(/°ም/g, '°E');
}

export function txDroughtStatus(lang: SiteLanguage, status: string | null | undefined): string {
  if (!status) return lang === 'am' ? 'አይገኝም' : 'Unavailable';
  return lang === 'am' ? amDroughtStatus(status) : status;
}

export function txDynamicSummary(lang: SiteLanguage, text: string | null | undefined): string {
  if (!text) return '';
  return lang === 'am' ? amDynamicSummary(text) : text;
}

export function txMonthLabel(lang: SiteLanguage, label: string | null | undefined): string {
  if (!label) return '';
  return lang === 'am' ? amMonthLabel(label) : label;
}

export function txDayRangeLabel(lang: SiteLanguage, label: string | null | undefined): string {
  if (!label) return '';
  return lang === 'am' ? amDayRangeLabel(label) : label;
}

export function txHorizonLabel(lang: SiteLanguage, label: string | null | undefined): string {
  if (!label) return '';
  return lang === 'am' ? amHorizonLabel(label) : label;
}

export function txTendencyLabel(lang: SiteLanguage, label: string | null | undefined): string {
  if (!label) return lang === 'am' ? 'አይገኝም' : 'Unavailable';
  return lang === 'am' ? amTendencyLabel(label) : label;
}

export function txModelName(lang: SiteLanguage, name: string | null | undefined): string {
  if (!name) return '';
  return lang === 'am' ? amModelName(name) : name;
}

export function txAgroZone(lang: SiteLanguage, zone: string | null | undefined): string {
  if (!zone) return '';
  return lang === 'am' ? amAgroZone(zone) : zone;
}

export function txProviderLabel(lang: SiteLanguage, provider: string | null | undefined): string {
  if (!provider) return '';
  return lang === 'am' ? amProviderLabel(provider) : provider;
}

export function txLayerTitle(
  lang: SiteLanguage,
  id: string,
  fallbackName: string,
  fallbackUnit: string
): { name: string; unit: string } {
  return lang === 'am' ? amLayerTitle(id, fallbackName, fallbackUnit) : { name: fallbackName, unit: fallbackUnit };
}

export function txLayerStopLabel(lang: SiteLanguage, label: string): string {
  return lang === 'am' ? amLayerStopLabel(label) : label;
}

export function txCropOrSoil(lang: SiteLanguage, text: string): string {
  return lang === 'am' ? amCropOrSoil(text) : text;
}
