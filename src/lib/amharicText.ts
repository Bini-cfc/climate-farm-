import type { SpatialBoundaryOption } from '../components/SharedLocationBar';

const REGION_AND_TOWN_AM: Record<string, string> = {
  'Tigray Region': 'ትግራይ ክልል',
  Tigray: 'ትግራይ',
  'Afar Region': 'አፋር ክልል',
  Afar: 'አፋር',
  'Amhara Region': 'አማራ ክልል',
  Amhara: 'አማራ',
  'Benishangul-Gumuz Region': 'ቤንሻንጉል ጉሙዝ ክልል',
  'Benishangul-Gumuz': 'ቤንሻንጉል ጉሙዝ',
  'Gambela Region': 'ጋምቤላ ክልል',
  'Oromia Region': 'ኦሮሚያ ክልል',
  Oromia: 'ኦሮሚያ',
  'Addis Ababa': 'አዲስ አበባ',
  'Dire Dawa': 'ድሬዳዋ',
  'Harari Region': 'ሐረሪ ክልል',
  Harari: 'ሐረሪ',
  'Central Ethiopia Region': 'ማዕከላዊ ኢትዮጵያ ክልል',
  'Central Ethiopia': 'ማዕከላዊ ኢትዮጵያ',
  'Sidama Region': 'ሲዳማ ክልል',
  Sidama: 'ሲዳማ',
  "South West Ethiopia Peoples' Region": 'ደቡብ ምዕራብ ኢትዮጵያ ህዝቦች ክልል',
  'South Ethiopia Region': 'ደቡብ ኢትዮጵያ ክልል',
  'Somali Region': 'ሶማሌ ክልል',
  Somali: 'ሶማሌ',
  'East Gojjam Zone': 'ምስራቅ ጎጃም ዞን',
  'East Gojjam': 'ምስራቅ ጎጃም',
  'Jimma Zone': 'ጅማ ዞን',
  'Addis Ababa (Bole)': 'አዲስ አበባ (ቦሌ)',
  'Akaki-Kality': 'አቃቂ ቃሊቲ',
  'Melka Jebdu': 'መልካ ጀብዱ',
  Harar: 'ሐረር',
  Sofi: 'ሶፊ',
  Semera: 'ሰመራ',
  Asaita: 'አሳይታ',
  'Awash Sebat Kilo': 'አዋሽ ሰባት ኪሎ',
  Mekelle: 'መቀሌ',
  'Shire (Inda Silase)': 'ሽሬ (እንዳሥላሴ)',
  Adigrat: 'አዲግራት',
  Humera: 'ሁመራ',
  'Debre Markos': 'ደብረ ማርቆስ',
  'Bahir Dar': 'ባህር ዳር',
  Gondar: 'ጎንደር',
  Dessie: 'ደሴ',
  'Debre Birhan': 'ደብረ ብርሃን',
  Asosa: 'አሶሳ',
  'Gilgel Beles': 'ግልገል በለስ',
  Pawi: 'ፓዊ',
  Gambela: 'ጋምቤላ',
  Abobo: 'አቦቦ',
  Pugnido: 'ፑኝዶ',
  Adama: 'አዳማ',
  Jimma: 'ጅማ',
  Nekemte: 'ነቀምቴ',
  Shashamane: 'ሻሸመኔ',
  'Bale Robe': 'ባሌ ሮቤ',
  Chiro: 'ጭሮ',
  Yabello: 'ያቤሎ',
  Hosaena: 'ሆሳዕና',
  Welkite: 'ወልቂጤ',
  Butajira: 'ቡታጅራ',
  Hawassa: 'ሀዋሳ',
  Yirgalem: 'ይርጋለም',
  Bonga: 'ቦንጋ',
  'Mizan Teferi': 'ሚዛን ተፈሪ',
  Tepi: 'ቴፒ',
  'Arba Minch': 'አርባ ምንጭ',
  'Wolaita Sodo': 'ወላይታ ሶዶ',
  Jinka: 'ጂንካ',
  Dilla: 'ዲላ',
  Jijiga: 'ጅጅጋ',
  Gode: 'ጎዴ',
  'Kebri Dehar': 'ቀብሪ ደሀር',
  'Dollo Ado': 'ዶሎ አዶ',
  'Debre Markos (Highland)': 'ደብረ ማርቆስ (ደጋ)',
  'Jimma (Humid SW)': 'ጅማ (ደቡብ ምዕራብ)',
  'Adama (Rift Valley)': 'አዳማ (ስምጥ ሸለቆ)',
  'Mekelle (Northern)': 'መቀሌ (ሰሜን)',
  'Debre Markos Station (Demo)': 'ደብረ ማርቆስ ጣቢያ (ናሙና)',
  'Jimma Coffee Research Plot (Demo)': 'ጅማ ቡና ምርምር ማሳ (ናሙና)',
  'Adama Rift Valley Plot (Demo)': 'አዳማ ስምጥ ሸለቆ ማሳ (ናሙና)',
  'Mekelle Highland Station (Demo)': 'መቀሌ ደጋ ጣቢያ (ናሙና)',
  'Hawassa Basin Plot (Demo)': 'ሀዋሳ ተፋሰስ ማሳ (ናሙና)',
  Ethiopia: 'ኢትዮጵያ',
  Unknown: 'ያልታወቀ',
};

const DROUGHT_STATUS_AM: Record<string, string> = {
  'No drought': 'ድርቅ የለም',
  'Near normal': 'መደበኛ ሁኔታ',
  'Abnormally dry': 'ከመደበኛ በላይ ደረቅ',
  'Moderately dry': 'መካከለኛ ደረቅ',
  'Moderate drought': 'መካከለኛ ድርቅ',
  'Severely dry': 'ከባድ ደረቅ',
  'Severe drought': 'ከባድ ድርቅ',
  'Extremely dry': 'እጅግ ከባድ ደረቅ',
  'Extreme drought': 'እጅግ ከባድ ድርቅ',
  'Moderately wet': 'መካከለኛ እርጥብ',
  'Very wet': 'በጣም እርጥብ',
  'Severely wet': 'ከባድ እርጥብ',
  'Extremely wet': 'እጅግ ከባድ እርጥብ',
  'Watch / Short-term dryness': 'ክትትል / የአጭር ጊዜ መድረቅ',
  'Watch / Emerging Dryness': 'ክትትል / የመድረቅ አዝማሚያ',
  'Low Drought Risk': 'ዝቅተኛ የድርቅ ስጋት',
  'Elevated Drought Risk': 'ከፍ ያለ የድርቅ ስጋት',
  'High Drought Risk': 'ከፍተኛ የድርቅ ስጋት',
  'Monitoring Only (Forecast Unavailable)': 'ክትትል ብቻ (ትንበያ አይገኝም)',
  'Normal soil moisture': 'መደበኛ የአፈር እርጥበት',
  'Dry soil': 'ደረቅ አፈር',
  'Abnormally dry soil': 'ከመደበኛ በላይ ደረቅ አፈር',
  'Severely dry soil': 'እጅግ ደረቅ አፈር',
  'Wet soil': 'እርጥብ አፈር',
  'Wet soil anomaly': 'ከመደበኛ በላይ እርጥብ አፈር',
  'Stressed vegetation': 'ጭንቀት ላይ ያለ እፅዋት',
  'Below seasonal normal': 'ከወቅቱ መደበኛ በታች',
  'Above seasonal normal': 'ከወቅቱ መደበኛ በላይ',
  'Healthy vegetation': 'ጤናማ እፅዋት',
  'Normal vegetation': 'መደበኛ እፅዋት',
  'Hyper-arid': 'እጅግ ደረቅ ቆላ',
  Arid: 'ደረቅ ቆላ',
  'Semi-arid': 'ከፊል ደረቅ',
  'Dry sub-humid': 'ከፊል እርጥበታማ',
  Humid: 'እርጥበታማ',
  'Insufficient data': 'በቂ መረጃ የለም',
  'Rate limited': 'ጥያቄ በጊዜያዊነት ተገድቧል',
  'Service unavailable': 'አገልግሎቱ አይገኝም',
  Unavailable: 'አይገኝም',
  Low: 'ዝቅተኛ',
  Moderate: 'መካከለኛ',
  High: 'ከፍተኛ',
  Severe: 'ከባድ',
  Extreme: 'እጅግ ከባድ',
  'Low–Moderate': 'ዝቅተኛ–መካከለኛ',
  'Moderate–High': 'መካከለኛ–ከፍተኛ',
  'High (Extended Range)': 'ከፍተኛ (የተራዘመ ክልል)',
};

const HORIZON_LABEL_AM: Record<string, string> = {
  '1–3 Days (Short-Term)': '1–3 ቀናት (አጭር ጊዜ)',
  '4–7 Days (Medium-Range)': '4–7 ቀናት (መካከለኛ ጊዜ)',
  '8–14 Days (Extended)': '8–14 ቀናት (የተራዘመ)',
  '1–14 Days (Cumulative)': '1–14 ቀናት (ድምር)',
  '1-Month Drought Transition Outlook': 'የ1 ወር የድርቅ ሽግግር ትንበያ',
  '3-Month Seasonal Drought Risk Outlook': 'የ3 ወር ወቅታዊ የድርቅ ስጋት ትንበያ',
  'Statistical + Climate Forcing': 'ስታቲስቲካዊ + የአየር ንብረት ትንበያ',
  'Statistical Land-Memory Only': 'በመሬት እርጥበት ታሪክ ብቻ',
  'Low–Moderate': 'ዝቅተኛ–መካከለኛ',
  'Moderate–High': 'መካከለኛ–ከፍተኛ',
  'High (Extended Range)': 'ከፍተኛ (የተራዘመ ክልል)',
};

const TENDENCY_LABEL_AM: Record<string, string> = {
  'Above normal tendency': 'ከመደበኛ በላይ አዝማሚያ',
  'Near normal tendency': 'ወደ መደበኛ የቀረበ አዝማሚያ',
  'Below normal tendency': 'ከመደበኛ በታች አዝማሚያ',
  Unavailable: 'አይገኝም',
};

const MODEL_NAME_AM: Record<string, string> = {
  'Expanding Seasonal Climatology': 'የወቅቱ ታሪካዊ አማካይ (መነሻ)',
  'Expanding Seasonal Climatology (Baseline)': 'የወቅቱ ታሪካዊ አማካይ (መነሻ)',
  'Lag-1 Anomaly Persistence (Baseline)': 'ያለፈው ወር ልዩነት ቀጣይነት (መነሻ)',
  'Ridge Regularized Linear Regression': 'ሪጅ ሊኒየር ሪግሬሽን (Ridge)',
  'Ridge Linear Regression': 'ሪጅ ሊኒየር ሪግሬሽን (Ridge)',
  'Random Forest Ensemble': 'ራንደም ፎረስት (Random Forest)',
  'Random Forest Regressor (14 Trees)': 'ራንደም ፎረስት ሪግሬሰር (14 ዛፎች)',
  'Gradient Boosted Decision Trees (GBDT)': 'ግራዲየንት ቡስትድ ዛፎች (GBDT)',
  'Gradient Boosted Trees (XGBoost-style)': 'ግራዲየንት ቡስትድ ዛፎች (XGBoost)',
  'Logistic Regression Classifier': 'ሎጂስቲክ ሪግሬሽን መለያ',
  'Chronological Logistic Classifier': 'በጊዜ ቅደም ተከተል ሎጂስቲክ መለያ',
  'Random Forest Classifier': 'ራንደም ፎረስት መለያ',
  'Persistence Baseline': 'የቀደመው ወር መነሻ',
  'Persistence Baseline (SPI <= -1.0)': 'የቀደመው ወር መነሻ (SPI ≤ -1.0)',
  'ECMWF IFS 0.25° Archived NWP': 'ECMWF IFS 0.25° የተቀመጠ ትንበያ',
  Baseline: 'መነሻ ሞዴል',
  'Statistical / ML': 'ስታቲስቲካዊ / ML',
  'Operational NWP': 'የአየር ትንበያ ሞዴል (NWP)',
  '1-Month': '1-ወር',
  '3-Month': '3-ወር',
  '3-Month Seasonal': '3-ወር ወቅታዊ',
  '1-Day Operational NWP': 'የ1-ቀን NWP ትንበያ',
};

const MONTH_ABBR_AM: Record<string, string> = {
  Jan: 'ጃን',
  Feb: 'ፌብ',
  Mar: 'ማር',
  Apr: 'ኤፕ',
  May: 'ሜይ',
  Jun: 'ጁን',
  Jul: 'ጁላ',
  Aug: 'ኦገ',
  Sep: 'ሴፕ',
  Oct: 'ኦክ',
  Nov: 'ኖቬ',
  Dec: 'ዲሴ',
};

const AGRO_ZONE_AM: Record<string, string> = {
  Dega: 'ደጋ',
  'Weyna Dega': 'ወይና ደጋ',
  Kolla: 'ቆላ',
};

const LAYER_TITLE_AM: Record<string, { name: string; unit: string }> = {
  rainfall: { name: 'ዓመታዊ የዝናብ መጠን', unit: 'ሚሜ/ዓመት' },
  droughtRisk: { name: 'የድርቅ ስጋት ደረጃ', unit: 'SPI-3 መመዘኛ' },
  soil: { name: 'ዋና የአፈር አይነት', unit: 'ISRIC SoilGrids' },
  vegetation: { name: 'የእፅዋት ጤና (NDVI)', unit: 'NDVI መለኪያ' },
  crops: { name: 'ዋና የሰብል ቀጠናዎች', unit: 'ዋና ሰብል' },
};

const LAYER_STOP_AM: Record<string, string> = {
  'Humid Highland (>1350 mm)': 'እርጥበታማ ደጋ (>1350 ሚሜ)',
  'Sub-Humid Highland (950–1350 mm)': 'መካከለኛ ደጋ (950–1350 ሚሜ)',
  'Semi-Arid Rift / Mid (500–950 mm)': 'ከፊል ደረቅ ስምጥ ሸለቆ (500–950 ሚሜ)',
  'Arid Lowland (<500 mm)': 'ደረቅ ቆላ (<500 ሚሜ)',
  'Low Risk (SPI > -0.5)': 'ዝቅተኛ ስጋት (SPI > -0.5)',
  'Moderate / Watch (-1.5 to -0.5)': 'መካከለኛ / ክትትል (-1.5 እስከ -0.5)',
  'High Drought Risk (-2.0 to -1.5)': 'ከፍተኛ ስጋት (-2.0 እስከ -1.5)',
  'Severe Risk (SPI ≤ -2.0)': 'ከባድ ስጋት (SPI ≤ -2.0)',
  'Vertisol (Walka Black Clay)': 'ዋልካ (ጥቁር አፈር)',
  'Nitisol (Red Highland)': 'ቀይ የደጋ አፈር',
  'Andosol (Rift Volcanic)': 'የስምጥ ሸለቆ አፈር',
  'Cambisol / Fluvisol / Aridisol': 'የተረከዝ / የወንዝ ዳር / ቆላ አፈር',
  'Dense Canopy (NDVI ≥ 0.65)': 'ጥቅጥቅ ያለ እፅዋት (NDVI ≥ 0.65)',
  'Moderate Crop Cover (0.45–0.64)': 'መካከለኛ ሰብል (0.45–0.64)',
  'Sparse / Dry Cover (0.25–0.44)': 'ስስ / ደረቅ ሽፋን (0.25–0.44)',
  'Bare / Arid Soil (< 0.25)': 'ባዶ / ደረቅ መሬት (< 0.25)',
  'Coffee / Enset Humid Belt': 'የቡና / እንሰት ቀጠና',
  'Teff / Wheat Highland Belt': 'የጤፍ / ስንዴ ቀጠና',
  'Maize / Sorghum Mid-Altitude': 'የበቆሎ / ማሽላ ቀጠና',
  'Pastoral / Irrigated Lowland': 'የአርብቶ አደር / መስኖ ቆላ',
};

const CROP_AND_SOIL_TEXT_AM: Record<string, string> = {
  'Teff (Quncho)': 'ጤፍ (ቁንጮ)',
  'Arabica Coffee': 'ቡና (አረቢካ)',
  'Highland Maize': 'በቆሎ',
  'Bread Wheat': 'ስንዴ',
  Sorghum: 'ማሽላ',
  'Enset (False Banana)': 'እንሰት',
  'Vertisol (Walka Clay)': 'ዋልካ (ጥቁር አፈር)',
  'Nitisol (Red Highland)': 'ቀይ አፈር',
  'Andosol (Rift Volcanic)': 'የስምጥ ሸለቆ አፈር',
  'Cambisol (Terraced Loam)': 'የተረከዝ አፈር',
  'Fluvisol (Basin Silt)': 'የወንዝ ዳር አፈር',
};

export function amPlaceName(
  englishName: string | null | undefined,
  boundaries: SpatialBoundaryOption[] = []
): string {
  if (!englishName) return 'ያልታወቀ';
  const trimmed = englishName.trim();
  const byBoundary = boundaries.find(
    (b) => b.name.toLowerCase() === trimmed.toLowerCase() || b.code === trimmed
  );
  if (byBoundary?.localNameAm) return byBoundary.localNameAm;

  if (REGION_AND_TOWN_AM[trimmed]) return REGION_AND_TOWN_AM[trimmed];

  if (trimmed.includes(',')) {
    return trimmed
      .split(',')
      .map((part) => amPlaceName(part.trim(), boundaries))
      .join('፣ ');
  }

  return trimmed;
}

export function amDroughtStatus(status: string | null | undefined): string {
  if (!status) return 'አይገኝም';
  const trimmed = status.trim();
  if (/[\u1200-\u137F]{3,}/.test(trimmed)) return trimmed;
  if (DROUGHT_STATUS_AM[trimmed]) return DROUGHT_STATUS_AM[trimmed];
  const lower = trimmed.toLowerCase();
  const matched = Object.entries(DROUGHT_STATUS_AM).find(([k]) => k.toLowerCase() === lower);
  return matched ? matched[1] : trimmed;
}

export function amHorizonLabel(label: string | null | undefined): string {
  if (!label) return '';
  const trimmed = label.trim();
  if (/[\u1200-\u137F]{3,}/.test(trimmed)) return trimmed;
  return HORIZON_LABEL_AM[trimmed] ?? trimmed;
}

export function amTendencyLabel(label: string | null | undefined): string {
  if (!label) return 'አይገኝም';
  const trimmed = label.trim();
  if (/[\u1200-\u137F]{3,}/.test(trimmed)) return trimmed;
  return TENDENCY_LABEL_AM[trimmed] ?? trimmed;
}

export function amModelName(name: string | null | undefined): string {
  if (!name) return '';
  const trimmed = name.trim();
  if (/[\u1200-\u137F]{3,}/.test(trimmed)) return trimmed;
  return MODEL_NAME_AM[trimmed] ?? trimmed;
}

export function amAgroZone(zone: string | null | undefined): string {
  if (!zone) return '';
  return AGRO_ZONE_AM[zone.trim()] ?? zone;
}

export function amMonthLabel(label: string | null | undefined): string {
  if (!label) return '';
  let out = label;
  for (const [en, am] of Object.entries(MONTH_ABBR_AM)) {
    out = out.replace(new RegExp(`\\b${en}\\b`, 'g'), am);
  }
  return out
    .replace(/Past 14d to/gi, 'ያለፉት 14 ቀናት እስከ')
    .replace(/Past 60d to/gi, 'ያለፉት 60 ቀናት እስከ')
    .replace(/\(0\.1° operational\) · Archive 429/gi, '(0.1° መለኪያ)')
    .replace(/\bto\b/gi, 'እስከ')
    .replace(/\band\b/gi, 'እና')
    .replace(/(\d+)\s*yrs?\b/gi, '$1 ዓመታት')
    .replace(/(\d+)\s*mos?\b/gi, '$1 ወራት')
    .replace(/\bN\/A\b/g, 'አይገኝም');
}

export function amDayRangeLabel(label: string | null | undefined): string {
  if (!label) return '';
  return label
    .replace(/\bDays?\b/gi, 'ቀናት')
    .replace(/\bto\b/gi, 'እስከ');
}

export function amLayerTitle(id: string, fallbackName: string, fallbackUnit: string): { name: string; unit: string } {
  return LAYER_TITLE_AM[id] ?? { name: fallbackName, unit: fallbackUnit };
}

export function amLayerStopLabel(label: string): string {
  return LAYER_STOP_AM[label] ?? label;
}

export function amCropOrSoil(text: string): string {
  let out = CROP_AND_SOIL_TEXT_AM[text] ?? text;
  out = out
    .replace(/\bTeff\b/gi, 'ጤፍ')
    .replace(/\bCoffee\b/gi, 'ቡና')
    .replace(/\bMaize\b/gi, 'በቆሎ')
    .replace(/\bWheat\b/gi, 'ስንዴ')
    .replace(/\bSorghum\b/gi, 'ማሽላ')
    .replace(/\bEnset\b/gi, 'እንሰት')
    .replace(/\bBarley\b/gi, 'ገብስ')
    .replace(/\bMillet\b/gi, 'ዳጉሳ')
    .replace(/\bSesame\b/gi, 'ሰሊጥ')
    .replace(/\bPastoralism\b/gi, 'አርብቶ አደርነት')
    .replace(/\bIrrigated\b/gi, 'መስኖ');
  return out;
}

export function amDynamicSummary(text: string | null | undefined): string {
  if (!text) return '';
  const t = text.trim();

  if (DROUGHT_STATUS_AM[t]) return DROUGHT_STATUS_AM[t];

  // If already primarily Ethiopic script (e.g., translated live by Addis AI), return directly
  if (/[\u1200-\u137F]{4,}/.test(t)) {
    return t;
  }

  // Deterministic Amharic templates for common scientific dynamic summaries
  const mSevereArid = t.match(
    /Severe arid water-balance deficit \(([^)]+) mm rain vs ([^)]+) mm ET0 over (\d+) days; Aridity Index ([^)]+)\)(?: with critically dry soil \(([^)]+) m³\/m³\))?/i
  );
  if (mSevereArid) {
    const soilPart = mSevereArid[5]
      ? `፤ የአፈር እርጥበት በእጅጉ ደርቋል (${mSevereArid[5]} ሜ³/ሜ³)`
      : '';
    return `በደረቅ ቆላ ከባድ የውሃ እጥረት ተመዝግቧል (በ${mSevereArid[3]} ቀናት ${mSevereArid[1]} ሚሜ ዝናብ ከ${mSevereArid[2]} ሚሜ የትነት ፍላጎት ጋር፤ AI = ${mSevereArid[4]})${soilPart}።`;
  }

  const mActiveArid = t.match(
    /Active arid-zone moisture deficit \(([^,]+), AI = ([^;]+); (\d+)-day P-ET0 = ([^)]+) mm\)(?: with latest month(?: water balance)? below normal \((SPI-1|SPEI-1) = ([^)]+)\))?/i
  );
  if (mActiveArid) {
    const idxPart = mActiveArid[6]
      ? `፤ የቅርብ ወር ሁኔታ ከመደበኛ በታች ነው (${mActiveArid[5].toUpperCase()} = ${mActiveArid[6]})`
      : '';
    return `በ${amDroughtStatus(mActiveArid[1])} አካባቢ ንቁ የእርጥበት እጥረት አለ (AI = ${mActiveArid[2]}፤ የ${mActiveArid[3]} ቀን P−ET₀ = ${mActiveArid[4]} ሚሜ)${idxPart}።`;
  }

  const mChronicArid = t.match(/Chronically arid pastoral climate \(annual AI = ([^,]+),/i);
  if (mChronicArid) {
    return `ቋሚ ደረቅ የአርብቶ አደር አየር ንብረት (ዓመታዊ AI = ${mChronicArid[1]}፣ ከፍተኛ የትነት ፍላጎት ከዝናብ አንጻር)፤ የእርጥበት ጭንቀት ስጋት ይቀጥላል።`;
  }

  const mAcuteEvap = t.match(
    /Acute (\d+)-day evaporative water deficit in (.+?) zone \(([^)]+) mm rain vs ([^)]+) mm ET0; balance ([^)]+) mm\)/i
  );
  if (mAcuteEvap) {
    return `በ${amDroughtStatus(mAcuteEvap[2])} ቀጠና ውስጥ ከባድ የ${mAcuteEvap[1]} ቀን የትነት የውሃ እጥረት ተከስቷል (${mAcuteEvap[3]} ሚሜ ዝናብ ከ${mAcuteEvap[4]} ሚሜ ET₀ ጋር፤ ልዩነት ${mAcuteEvap[5]} ሚሜ)።`;
  }

  const mPersist3m = t.match(/Persistent 3-month (.+?) deficit \(([^)]+)\)/i);
  if (mPersist3m) {
    return `ተከታታይ የ3 ወር የዝናብ እና የእርጥበት እጥረት ተመዝግቧል (${mPersist3m[2]})።`;
  }

  const mSingleMonth = t.match(
    /Single-month rainfall anomaly detected \((SPI-1|SPEI-1) = ([^)]+)\).*SPI-3 = ([^)]+)\)/i
  );
  if (mSingleMonth) {
    return `የአንድ ወር የዝናብ እጥረት ታይቷል (${mSingleMonth[1].toUpperCase()} = ${mSingleMonth[2]})፤ ሆኖም የ3 ወር ድምር ዝናብ ወደ መደበኛ የቀረበ ነው (SPI-3 = ${mSingleMonth[3]})።`;
  }

  const mCritSoil = t.match(
    /Root-zone volumetric moisture is critically depleted \(([^)]+) m³\/m³\) under severe (\d+)-day evaporative deficit \(([^)]+) mm\)/i
  );
  if (mCritSoil) {
    return `የሥር-ዞን የአፈር እርጥበት በእጅጉ ተሟጧል (${mCritSoil[1]} ሜ³/ሜ³)፤ በ${mCritSoil[2]} ቀን ከፍተኛ የትነት እጥረት ምክንያት (${mCritSoil[3]} ሚሜ)።`;
  }

  const mLowSoil = t.match(
    /Root-zone volumetric moisture is abnormally low \(([^)]+) m³\/m³\) under (\d+)-day evaporative deficit \(([^)]+) mm\)/i
  );
  if (mLowSoil) {
    return `የሥር-ዞን የአፈር እርጥበት ከመደበኛ በታች ዝቅ ብሏል (${mLowSoil[1]} ሜ³/ሜ³)፤ በ${mLowSoil[2]} ቀን የትነት እጥረት ምክንያት (${mLowSoil[3]} ሚሜ)።`;
  }

  const mSoilDelta = t.match(
    /Root-zone soil moisture is ([^%]+%) relative to normal \(z = ([^)]+)\)(?: and MODIS NDVI is ([^.]+))?/i
  );
  if (mSoilDelta) {
    const ndviPart = mSoilDelta[3] ? ` እና MODIS NDVI ${amDroughtStatus(mSoilDelta[3])} ነው` : '';
    return `የሥር-ዞን የአፈር እርጥበት ከመደበኛው በ${mSoilDelta[1]} ያነሰ ነው (z = ${mSoilDelta[2]})${ndviPart}።`;
  }

  const mSoilNorm = t.match(/Root-zone soil moisture is within seasonal norms \(z = ([^,)]+)/i);
  if (mSoilNorm) {
    return `የሥር-ዞን የአፈር እርጥበት በወቅቱ መደበኛ ክልል ውስጥ ነው (z = ${mSoilNorm[1]})።`;
  }

  if (/Isolated root-zone moisture or canopy signal detected/i.test(t)) {
    return 'ውስን የአፈር እርጥበት ወይም የእፅዋት ጭንቀት ምልክት ታይቷል፤ ሙሉ የድርቅ መገጣጠም ገና አልተረጋገጠም።';
  }

  const mHydroDeficit = t.match(
    /Multi-month to 12-month accumulation shows prolonged basin moisture deficit \(([^)]+)\)/i
  );
  if (mHydroDeficit) {
    return `የ6 እስከ 12 ወር ድምር ዝናብ እና እርጥበት ዘላቂ የተፋሰስ እጥረት ያሳያል (${mHydroDeficit[1]})።`;
  }

  const mHydroNorm = t.match(/6-to-12-month accumulated moisture remains (.+?) \(([^)]+)\)/i);
  if (mHydroNorm) {
    return `የ6 እስከ 12 ወር ድምር እርጥበት ${amDroughtStatus(mHydroNorm[1])} ነው (${mHydroNorm[2]})።`;
  }

  if (/Open-Meteo Archive rate-limited; SPEI and soil wetness baseline supplied by NASA POWER/i.test(t)) {
    return 'የOpen-Meteo ታሪካዊ ማህደር በጊዜያዊነት ተገድቧል፤ SPEI እና የአፈር እርጥበት መነሻ ከNASA POWER MERRA-2 FAO-56 እና ከ0.1° የቅርብ መለኪያዎች ተሰልተዋል።';
  }

  if (/Climate observations and drought indices computed from NASA POWER FAO-56/i.test(t)) {
    return 'የአየር ንብረት መረጃዎች እና የድርቅ ጠቋሚዎች ከNASA POWER FAO-56 የውሃ ሚዛን እና ከOpen-Meteo 0.1° የቅርብ መለኪያዎች ተሰልተዋል።';
  }

  const mSpi3 = t.match(/3-month precipitation is (.+?) \(SPI-3 = ([^)]+)\) against the (.+?) baseline/i);
  if (mSpi3) {
    const baselineAm = mSpi3[3].replace(/(\d+)\s*yrs?\b/gi, '$1 ዓመታት');
    return `የ3 ወር ዝናብ ከ${baselineAm} ታሪካዊ መነሻ አንጻር ${amDroughtStatus(mSpi3[1])} ነው (SPI-3 = ${mSpi3[2]})።`;
  }

  if (/Current 3[–-]month rainfall index/i.test(t)) {
    const val = t.match(/\(([^)]+)\)/)?.[1] ?? '';
    return `የአሁኑ የ3 ወር የዝናብ መረጃ ጠቋሚ ${val ? `(${val})` : ''}`.trim();
  }

  if (/Antecedent basin & soil state/i.test(t)) {
    const val = t.match(/\(([^)]+)\)/)?.[1] ?? '';
    return `የቀደመው ተፋሰስ እና የአፈር እርጥበት ሁኔታ ${val ? `(${val})` : ''}`.trim();
  }

  if (/14-day NWP/i.test(t)) {
    return t
      .replace(/14-day NWP rainfall anomaly/gi, 'የ14 ቀን NWP የዝናብ ልዩነት')
      .replace(/Seasonal ensemble forcing/gi, 'ወቅታዊ የዝናብ ስብስብ ትንበያ');
  }

  if (/Seasonal monthly ensemble outlook currently unavailable/i.test(t)) {
    return 'ወቅታዊ ወርሃዊ የዝናብ አዝማሚያ በአሁኑ ጊዜ አይገኝም።';
  }

  if (/Exact zone and woreda polygon boundaries are unavailable/i.test(t)) {
    return 'ለአብዛኞቹ የኢትዮጵያ ወረዳዎች ትክክለኛ የዞን እና የወረዳ ካርታ ድንበር ገና አልተጫነም፤ መጋጠሚያው በክልል ድንበር፣ በOSM እና በቅርብ PostGIS የማጣቀሻ ከተማ ተረጋግጧል።';
  }

  if (/Regional and zone boundaries verified in PostGIS/i.test(t)) {
    return 'የክልል እና የዞን ድንበሮች በPostGIS ተረጋግጠዋል፤ ትክክለኛ የወረዳ ድንበር ስላልተጫነ የቅርቡ ከተማ እና የOSM አካባቢ ተዘግቧል።';
  }

  if (/Coordinates appear outside Ethiopia/i.test(t)) {
    return 'የተመረጡት መጋጠሚያዎች ከኢትዮጵያ አስተዳደራዊ ድንበር ውጭ ይመስላሉ።';
  }

  if (/Direct CHIRPS GeoTIFF server blocked anonymous requests/i.test(t)) {
    return 'ቀጥተኛ የCHIRPS አገልጋይ ካልተፈቀደ ጥያቄ ተገድቧል፤ በምትኩ የተረጋገጠ የNASA POWER እና የOpen-Meteo የዝናብ መረጃ እየታየ ነው።';
  }

  if (/Direct UCSB CHIRPS HTTP GeoTIFF/i.test(t)) {
    return 'ቀጥተኛ የCHIRPS አገልጋይ ነጥብ-በነጥብ JSON አይሰጥም፤ በምትኩ የNASA POWER 31-ዓመት PRECTOTCORR እና Copernicus ERA5-Land ይጠቀማል።';
  }

  if (/Authorized EMI synoptic station credentials are not configured/i.test(t)) {
    return 'የኢትዮጵያ ሚቲዎሮሎጂ ኢንስቲትዩት (EMI) ፈቃድ ቁልፍ አልተዋቀረም፤ ያልተረጋገጠ የEMI መለኪያ አይፈጠርም።';
  }

  if (/Direct cds\.climate\.copernicus\.eu async queue/i.test(t)) {
    return 'ቀጥተኛ Copernicus CDS ቁልፍ ስላልተዋቀረ የERA5-Land መረጃ ከOpen-Meteo Copernicus መስተዋት በቀጥታ ይመጣል።';
  }

  if (/Climate observations and drought indices retrieved successfully/i.test(t)) {
    return 'የአየር ንብረት መረጃዎች እና የድርቅ ጠቋሚዎች በተሳካ ሁኔታ ተገኝተዋል።';
  }

  if (/Showing previously retrieved valid/i.test(t)) {
    return 'ቀደም ሲል የተገኙ ትክክለኛ የአየር ንብረት መረጃዎች እየታዩ ናቸው።';
  }

  if (/Strict chronological expanding evaluation/i.test(t) || /Zero future leakage/i.test(t)) {
    return 'ሞዴሎች የሚሰለጥኑትም ሆነ የሚፈተሹት ከፈተናው ወር በፊት በነበሩ ታሪካዊ መረጃዎች ብቻ ነው፤ ከወደፊት መረጃ ምንም ፍሰት የለም።';
  }

  if (/requires authorization/i.test(t) || /unauthenticated/i.test(t)) {
    return 'የተፈቀደለት የውሂብ መዳረሻ ያስፈልገዋል፤ የኢትዮጵያ መረጃዎች ከNASA POWER እና ERA5-Land ይቀርባሉ።';
  }

  if (/4-Station Mean/i.test(t) || /spatial representativeness/i.test(t)) {
    return 'ነጠላ ነጥብ ትንበያ የኢትዮጵያን የተራራማ እና የስምጥ ሸለቆ ልዩነቶች ሙሉ በሙሉ ላያንጸባርቅ ይችላል።';
  }

  if (/Archived operational NWP forecast data could not be loaded/i.test(t) || /NWP verification unavailable/i.test(t)) {
    return 'ያለፈው የአየር ትንበያ (NWP) መረጃ ከOpen-Meteo ለጊዜው አልተገኘም።';
  }

  if (/Open-Meteo Historical Archive API temporarily restricting requests/i.test(t) || /rate limit/i.test(t)) {
    return 'የOpen-Meteo ታሪካዊ ማህደር በጊዜያዊነት ጥያቄዎችን ገድቧል (HTTP 429)፤ የNASA POWER SPI ጠቋሚዎች ግን እየታዩ ናቸው።';
  }

  if (/Open-Meteo Historical Archive provider is temporarily unavailable/i.test(t)) {
    return 'የOpen-Meteo ታሪካዊ ማህደር አገልግሎት ለጊዜው አይገኝም።';
  }

  if (/monthly observations loaded/i.test(t)) {
    const count = t.match(/(\d+)/)?.[1] ?? '';
    return `${count} ወርሃዊ የዝናብ መረጃዎች ተጭነዋል።`;
  }

  if (/historical composite\(s\) masked/i.test(t)) {
    const count = t.match(/(\d+)/)?.[1] ?? '0';
    return `${count} በደመና የተሸፈኑ ታሪካዊ የሳተላይት ምስሎች ከስሌት ተቀንሰዋል።`;
  }

  if (/Complete daily ERA5-Land dataset/i.test(t)) {
    return 'ሙሉ የERA5-Land ዕለታዊ የዝናብ፣ የትነት እና የአፈር እርጥበት መረጃ ተረጋግጧል።';
  }

  if (/All daily values pass chronological, physical-bounds, and schema checks/i.test(t)) {
    return 'ሁሉም ዕለታዊ መለኪያዎች የጊዜ፣ የአካላዊ ወሰን እና የመዋቅር ፍተሻን አልፈዋል።';
  }

  if (/Soil Moisture .* unavailable/i.test(t) || /Soil pixel masked/i.test(t)) {
    return 'ለዚህ አካባቢ የአፈር መረጃ ለጊዜው አይገኝም።';
  }

  return t;
}

export function amProviderLabel(provider: string | null | undefined): string {
  if (!provider) return '';
  if (provider.includes('Open-Meteo Seamless')) {
    return 'Open-Meteo NWP + ECMWF IFS 0.25°';
  }
  if (provider.includes('Open-Meteo Seasonal')) {
    return 'Open-Meteo ወቅታዊ የዝናብ ትንበያ (ECMWF SEAS5)';
  }
  if (provider.includes('NASA POWER')) {
    return 'NASA POWER የግብርና አየር ንብረት ማህደር';
  }
  if (provider.includes('ERA5-Land')) {
    return 'Copernicus ERA5-Land ዳግም-ትንተና';
  }
  if (provider.includes('MODIS')) {
    return 'NASA MODIS 250ሜ NDVI ሳተላይት';
  }
  if (provider.includes('CHIRPS')) {
    return 'UCSB CHIRPS v2.0 የዝናብ ዳታ';
  }
  if (provider.includes('Copernicus Climate Data Store')) {
    return 'Copernicus የአየር ንብረት ማህደር (CDS / ERA5-Land)';
  }
  return provider;
}
