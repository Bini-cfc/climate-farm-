import type { CropId, EthiopianSeason, LanguageCode, SoilTypeId } from './agronomy';

export interface LanguageOption {
  code: LanguageCode;
  nativeLabel: string;
  shortLabel: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'en', nativeLabel: 'English', shortLabel: 'EN' },
  { code: 'am', nativeLabel: 'አማርኛ', shortLabel: 'አማ' },
];

export interface TranslationBundle {
  brandName: string;
  tagline: string;
  navMap: string;
  navRainfall: string;
  navDrought: string;
  navOutlook: string;
  navValidation: string;
  navMethodology: string;
  navClimate: string;
  navAdvisor: string;
  navPathology: string;
  navSimulator: string;
  languageLabel: string;
  regionLabel: string;
  exportCsv: string;
  elevation: string;
  agroZone: string;
  seasonLabel: string;
  liveSourceLabel: string;
  baselineSourceLabel: string;
  refreshTelemetry: string;
  precip7d: string;
  et07d: string;
  netBalance: string;
  tempRange: string;
  humidityMean: string;
  gdd7d: string;
  climateStatus: string;
  mapTitle: string;
  mapSubtitle: string;
  chartTitle: string;
  chartSubtitle: string;
  rainfallMm: string;
  et0Mm: string;
  cropCalendarTitle: string;
  regionalCropsTitle: string;
  soilDominant: string;
  annualRain: string;
  meanTemp: string;
  suitabilityTitle: string;
  suitabilityScore: string;
  cropSelectLabel: string;
  soilSelectLabel: string;
  hectaresLabel: string;
  farmGoalLabel: string;
  generateAdvisoryBtn: string;
  generatingAdvisory: string;
  savePlotBtn: string;
  plotSavedMsg: string;
  advisorySummaryTitle: string;
  sowingWindowTitle: string;
  soilFertilizerTitle: string;
  waterPlanTitle: string;
  pestWatchTitle: string;
  expectedYieldLabel: string;
  pathologyTitle: string;
  pathologySubtitle: string;
  sampleSpecimensLabel: string;
  uploadSpecimenLabel: string;
  symptomsPlaceholder: string;
  runDiagnosisBtn: string;
  diagnosingBtn: string;
  diagnosisResultTitle: string;
  pathogenLabel: string;
  severityLabel: string;
  climateTriggerLabel: string;
  immediateActionsLabel: string;
  organicTreatmentsLabel: string;
  preventionLabel: string;
  simulatorTitle: string;
  simulatorSubtitle: string;
  rainfallAnomalyLabel: string;
  tempShiftLabel: string;
  irrigationEffLabel: string;
  projectedYieldLabel: string;
  waterDeficitLabel: string;
  totalHarvestLabel: string;
  estimatedRevenueLabel: string;
  droughtRiskLabel: string;
  ledgerTitle: string;
  ledgerEmpty: string;
  deletePlot: string;
  waterNeedHeader: string;
  statusHeader: string;
  actionHeader: string;
  vsBaselineLabel: string;
  ratings: {
    Optimal: string;
    'Suitable': string;
    Marginal: string;
    'High Risk': string;
  };
  droughtRisks: {
    Low: string;
    Moderate: string;
    Severe: string;
  };
  statusLabels: {
    Nominal: string;
    Watch: string;
    Alert: string;
  };
  seasons: Record<EthiopianSeason, string>;
  crops: Record<CropId, string>;
  soils: Record<SoilTypeId, string>;
  askExtensionTitle: string;
  askExtensionPlaceholder: string;
  askExtensionBtn: string;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationBundle> = {
  en: {
    brandName: 'ClimateFarm AI',
    tagline: 'Smarter Climate. Smarter Farming.',
    navMap: 'Overview',
    navRainfall: 'Rainfall',
    navDrought: 'Drought',
    navOutlook: 'Drought Outlook',
    navValidation: 'Validation',
    navMethodology: 'Methodology & Docs',
    navClimate: 'Climate Intelligence',
    navAdvisor: 'Crop Decision Engine',
    navPathology: 'Crop Pathology Lab',
    navSimulator: 'Seasonal Simulator',
    languageLabel: 'Interface & Advisory Language',
    regionLabel: 'Agricultural Station',
    exportCsv: 'Export CSV',
    elevation: 'Elevation',
    agroZone: 'Agro-Ecological Zone',
    seasonLabel: 'Season',
    liveSourceLabel: 'Open-Meteo Live Feed',
    baselineSourceLabel: 'Climatology Baseline',
    refreshTelemetry: 'Refresh Data',
    precip7d: '7-Day Rainfall',
    et07d: '7-Day Evapotranspiration',
    netBalance: 'Moisture Balance',
    tempRange: 'Mean Max / Min Temp',
    humidityMean: 'Canopy Humidity',
    gdd7d: 'Growing Degree Days',
    climateStatus: 'Climate Risk State',
    mapTitle: 'Ethiopia Agro-Ecological Telemetry Network',
    mapSubtitle: 'Select any highland, rift valley, or lowland basin station to inspect live rainfall, ETo, and crop suitability.',
    chartTitle: '7-Day Precipitation vs. Reference Evapotranspiration (ETo)',
    chartSubtitle: 'Hover over bars to inspect daily moisture surplus or deficit.',
    rainfallMm: 'Rainfall (mm)',
    et0Mm: 'ETo (mm)',
    cropCalendarTitle: 'Regional Crop Suitability Matrix',
    regionalCropsTitle: 'Priority Regional Crops',
    soilDominant: 'Dominant Soil',
    annualRain: 'Annual Rainfall',
    meanTemp: 'Mean Temp',
    suitabilityTitle: 'Climate-Crop Suitability Index',
    suitabilityScore: 'Suitability Score',
    cropSelectLabel: 'Target Crop',
    soilSelectLabel: 'Plot Soil Class',
    hectaresLabel: 'Farm Area (ha)',
    farmGoalLabel: 'Management Priority',
    generateAdvisoryBtn: 'Generate AI Climate Advisory',
    generatingAdvisory: 'Analyzing Climate & Soil Profile...',
    savePlotBtn: 'Save to Plot Ledger',
    plotSavedMsg: 'Saved to regional ledger',
    advisorySummaryTitle: 'Agronomic Brief',
    sowingWindowTitle: 'Optimal Sowing & Harvest Window',
    soilFertilizerTitle: 'Soil & NPSB Nutrient Schedule',
    waterPlanTitle: 'Water & Drainage Protocol',
    pestWatchTitle: 'Climate-Linked Pest & Disease Watch',
    expectedYieldLabel: 'Projected Yield',
    pathologyTitle: 'Multimodal Crop Health & Disease Lab',
    pathologySubtitle: 'Inspect field specimens or upload leaf imagery for AI pathology diagnosis tailored to Ethiopian crops.',
    sampleSpecimensLabel: 'Ethiopian Field Reference Specimens',
    uploadSpecimenLabel: 'Upload Leaf or Crop Photo',
    symptomsPlaceholder: 'Describe field observations (e.g., yellow-orange powder under coffee leaves after Kiremt rain)...',
    runDiagnosisBtn: 'Diagnose Specimen',
    diagnosingBtn: 'Inspecting Leaf Pathology...',
    diagnosisResultTitle: 'Pathology Assessment',
    pathogenLabel: 'Causal Agent / Condition',
    severityLabel: 'Severity',
    climateTriggerLabel: 'Climate Trigger',
    immediateActionsLabel: 'Immediate Field Actions',
    organicTreatmentsLabel: 'Local & Low-Input Treatments',
    preventionLabel: 'Next-Season Climate Resilience',
    simulatorTitle: 'Seasonal Climate Stress & Irrigation Simulator',
    simulatorSubtitle: 'Model El Niño drought anomalies, warming scenarios, and irrigation efficiency across 6-month growing cycles.',
    rainfallAnomalyLabel: 'Seasonal Rainfall Anomaly',
    tempShiftLabel: 'Temperature Warming Shift',
    irrigationEffLabel: 'Irrigation & Mulch Capture',
    projectedYieldLabel: 'Projected Yield',
    waterDeficitLabel: 'Crop Water Deficit',
    totalHarvestLabel: 'Estimated Harvest',
    estimatedRevenueLabel: 'Gross Farm Revenue',
    droughtRiskLabel: 'Drought Stress Risk',
    ledgerTitle: 'Regional Farm Plot Ledger',
    ledgerEmpty: 'No farm plots recorded yet. Save an assessment from the Crop Decision Engine.',
    deletePlot: 'Remove plot',
    waterNeedHeader: 'Water Need',
    statusHeader: 'Status',
    actionHeader: 'Action',
    vsBaselineLabel: 'vs baseline',
    ratings: {
      Optimal: 'Optimal',
      Suitable: 'Suitable',
      Marginal: 'Marginal',
      'High Risk': 'High Risk',
    },
    droughtRisks: {
      Low: 'Low',
      Moderate: 'Moderate',
      Severe: 'Severe',
    },
    statusLabels: {
      Nominal: 'Nominal',
      Watch: 'Watch',
      Alert: 'Alert',
    },
    seasons: {
      Kiremt: 'Kiremt (Main Rains)',
      Belg: 'Belg (Short Rains)',
      Bega: 'Bega (Dry Harvest)',
    },
    crops: {
      teff: 'Teff (Quncho)',
      coffee: 'Arabica Coffee',
      maize: 'Highland Maize',
      wheat: 'Bread Wheat',
      sorghum: 'Sorghum',
      enset: 'Enset (False Banana)',
    },
    soils: {
      vertisol: 'Vertisol (Walka Clay)',
      nitisol: 'Nitisol (Red Highland)',
      andosol: 'Andosol (Rift Volcanic)',
      cambisol: 'Cambisol (Terraced Loam)',
      fluvisol: 'Fluvisol (Basin Silt)',
    },
    askExtensionTitle: 'Ask Ethiopian Climate Agronomist',
    askExtensionPlaceholder: 'Ask about intercropping, NPSB timing, rust control, or irrigation...',
    askExtensionBtn: 'Ask Advisor',
  },
  am: {
    brandName: 'ክላይሜትፋርም AI',
    tagline: 'ብልህ የአየር ንብረት። ብልህ ግብርና።',
    navMap: 'አጠቃላይ እይታ',
    navRainfall: 'ዝናብ',
    navDrought: 'ድርቅ',
    navOutlook: 'የድርቅ አዝማሚያ ትንበያ',
    navValidation: 'ማረጋገጫ',
    navMethodology: 'ዘዴ እና ማብራሪያ',
    navClimate: 'የአየር ንብረት መረጃ',
    navAdvisor: 'የሰብል ውሳኔ ሞተር',
    navPathology: 'የሰብል በሽታ ምርመራ',
    navSimulator: 'የወቅት ድርቅ ማስመሰያ',
    languageLabel: 'የቋንቋ ምርጫ',
    regionLabel: 'የግብርና ጣቢያ',
    exportCsv: 'CSV አውርድ',
    elevation: 'ከፍታ',
    agroZone: 'የአየር ንብረት ቀጠና',
    seasonLabel: 'ወቅት',
    liveSourceLabel: 'ቀጥታ የአየር ሁኔታ መረጃ',
    baselineSourceLabel: 'መደበኛ የአየር ንብረት መረጃ',
    refreshTelemetry: 'መረጃ አድስ',
    precip7d: 'የ7 ቀን ዝናብ',
    et07d: 'የ7 ቀን ትነት (ETo)',
    netBalance: 'የእርጥበት ሚዛን',
    tempRange: 'ከፍተኛ / ዝቅተኛ ሙቀት',
    humidityMean: 'የአየር እርጥበት',
    gdd7d: 'የእድገት ሙቀት ቀናት',
    climateStatus: 'የአየር ንብረት ስጋት ሁኔታ',
    mapTitle: 'የኢትዮጵያ የግብርና አየር ንብረት መረብ',
    mapSubtitle: 'የዝናብ፣ የትነት እና የሰብል ተስማሚነት መረጃን ለማየት የግብርና ጣቢያ ይምረጡ።',
    chartTitle: 'የ7 ቀን ዝናብ ከትነት (ETo) ጋር ሲነጻጸር',
    chartSubtitle: 'የየዕለቱን የእርጥበት ትርፍ ወይም እጥረት ለማየት ጠቋሚውን ያሳርፉ።',
    rainfallMm: 'ዝናብ (ሚሜ)',
    et0Mm: 'ትነት (ሚሜ)',
    cropCalendarTitle: 'የክልል ሰብል ተስማሚነት ሰንጠረዥ',
    regionalCropsTitle: 'ዋና የክልል ሰብሎች',
    soilDominant: 'ዋና የአፈር አይነት',
    annualRain: 'ዓመታዊ ዝናብ',
    meanTemp: 'አማካይ ሙቀት',
    suitabilityTitle: 'የአየር ንብረትና የሰብል ተስማሚነት',
    suitabilityScore: 'የተስማሚነት ነጥብ',
    cropSelectLabel: 'የተመረጠ ሰብል',
    soilSelectLabel: 'የማሳ አፈር አይነት',
    hectaresLabel: 'የማሳ ስፋት (ሄክታር)',
    farmGoalLabel: 'የእርሻ ዓላማ',
    generateAdvisoryBtn: 'የAI የግብርና ምክር አዘጋጅ',
    generatingAdvisory: 'የአየር ንብረት እና የአፈር መረጃ በመተንተን ላይ...',
    savePlotBtn: 'በማሳ መዝገብ አስቀምጥ',
    plotSavedMsg: 'በማሳ መዝገብ ተመዝግቧል',
    advisorySummaryTitle: 'የግብርና ማጠቃለያ',
    sowingWindowTitle: 'ተስማሚ የዘርና የመከር ወቅት',
    soilFertilizerTitle: 'የአፈር እና NPSB ማዳበሪያ መርሃ ግብር',
    waterPlanTitle: 'የውሃ እና የፍሳሽ አያያዝ',
    pestWatchTitle: 'ከአየር ንብረት ጋር የተያያዘ የተባይ ክትትል',
    expectedYieldLabel: 'የሚጠበቅ ምርት',
    pathologyTitle: 'የሰብል ጤና እና በሽታ ምርመራ ላብራቶሪ',
    pathologySubtitle: 'የሰብል ቅጠል ምስል ይምረጡ ወይም ይጫኑና የAI በሽታ ምርመራ እና መፍትሄ ያግኙ።',
    sampleSpecimensLabel: 'የኢትዮጵያ የሰብል ናሙናዎች',
    uploadSpecimenLabel: 'የቅጠል ወይም የሰብል ፎቶ ይጫኑ',
    symptomsPlaceholder: 'የታየውን ምልክት ይግለጹ (ለምሳሌ ከዝናብ በኋላ በቡና ቅጠል ላይ ቢጫ ዱቄት)...',
    runDiagnosisBtn: 'ናሙናውን መርምር',
    diagnosingBtn: 'የሰብል በሽታ በመመርመር ላይ...',
    diagnosisResultTitle: 'የምርመራ ውጤት',
    pathogenLabel: 'የበሽታው መንስኤ',
    severityLabel: 'የጉዳት መጠን',
    climateTriggerLabel: 'የአየር ንብረት ቀስቃሽ',
    immediateActionsLabel: 'አስቸኳይ የማሳ እርምጃዎች',
    organicTreatmentsLabel: 'ተፈጥሯዊ እና ቀላል ህክምናዎች',
    preventionLabel: 'ለቀጣይ ወቅት መከላከያ',
    simulatorTitle: 'የወቅት ድርቅ እና የመስኖ ማስመሰያ',
    simulatorSubtitle: 'የዝናብ መቀነስን፣ የሙቀት መጨመርን እና የመስኖ ውጤታማነትን በ6 ወር ዑደት ውስጥ ይገምቱ።',
    rainfallAnomalyLabel: 'የዝናብ ለውጥ (%)',
    tempShiftLabel: 'የሙቀት መጨመር (°C)',
    irrigationEffLabel: 'የመስኖ እና ጉዝጓዝ ውጤታማነት',
    projectedYieldLabel: 'የሚጠበቅ ምርት',
    waterDeficitLabel: 'የውሃ እጥረት',
    totalHarvestLabel: 'ጠቅላላ ምርት (ኩንታል)',
    estimatedRevenueLabel: 'የሚገመት ገቢ (ብር)',
    droughtRiskLabel: 'የድርቅ ስጋት',
    ledgerTitle: 'የክልል ማሳዎች መዝገብ',
    ledgerEmpty: 'እስካሁን የተመዘገበ ማሳ የለም። ከሰብል ውሳኔ ሞተር ያስቀምጡ።',
    deletePlot: 'ማሳ ሰርዝ',
    waterNeedHeader: 'የውሃ ፍላጎት',
    statusHeader: 'ሁኔታ',
    actionHeader: 'ድርጊት',
    vsBaselineLabel: 'ከመደበኛው ጋር',
    ratings: {
      Optimal: 'በጣም ተስማሚ',
      Suitable: 'ተስማሚ',
      Marginal: 'መካከለኛ',
      'High Risk': 'ከፍተኛ ስጋት',
    },
    droughtRisks: {
      Low: 'ዝቅተኛ',
      Moderate: 'መካከለኛ',
      Severe: 'ከፍተኛ',
    },
    statusLabels: {
      Nominal: 'መደበኛ',
      Watch: 'ክትትል',
      Alert: 'ማስጠንቀቂያ',
    },
    seasons: {
      Kiremt: 'ክረምት (ዋና ዝናብ)',
      Belg: 'በልግ (አጭር ዝናብ)',
      Bega: 'በጋ (ደረቅ ወቅት)',
    },
    crops: {
      teff: 'ጤፍ (ቁንጮ)',
      coffee: 'ቡና (አረቢካ)',
      maize: 'በቆሎ',
      wheat: 'ስንዴ',
      sorghum: 'ማሽላ',
      enset: 'እንሰት',
    },
    soils: {
      vertisol: 'ዋልካ (ጥቁር አፈር)',
      nitisol: 'ቀይ አፈር',
      andosol: 'የስምጥ ሸለቆ አፈር',
      cambisol: 'የተረከዝ አፈር',
      fluvisol: 'የወንዝ ዳር አፈር',
    },
    askExtensionTitle: 'የአየር ንብረት ግብርና አማካሪን ይጠይቁ',
    askExtensionPlaceholder: 'ስለ ማዳበሪያ ጊዜ፣ ቡና ዋግ ወይም መስኖ ይጠይቁ...',
    askExtensionBtn: 'ጠይቅ',
  },
  om: {
    brandName: 'ClimateFarm AI',
    tagline: 'Haala Qilleensaa Qaroo. Qonna Qaroo.',
    navMap: 'Ilaalcha Waliigalaa',
    navRainfall: 'Rooba',
    navDrought: 'Hongee',
    navOutlook: 'Tilmaama Hongee',
    navValidation: 'Mirkaneessa',
    navMethodology: 'Mala fi Qorannoo',
    navClimate: 'Odeeffannoo Qilleensaa',
    navAdvisor: 'Murtii Midhaanii',
    navPathology: 'Qorannoo Dhukkuba Midhaanii',
    navSimulator: 'Tilmaama Hongee Waqtii',
    languageLabel: 'Afaan Tajaajilaa',
    regionLabel: 'Buufata Qonnaa',
    exportCsv: 'CSV Buufadhu',
    elevation: 'Olka’iinsa',
    agroZone: 'Naannoo Qilleensaa',
    seasonLabel: 'Waqtii',
    liveSourceLabel: 'Odeeffannoo Kallattii Open-Meteo',
    baselineSourceLabel: 'Bu’uura Qilleensaa',
    refreshTelemetry: 'Odeeffannoo Haaromsi',
    precip7d: 'Rooba Guyyaa 7',
    et07d: 'Hurka Guyyaa 7 (ETo)',
    netBalance: 'Madaallii Jiidhinsaa',
    tempRange: 'Ho’a Olaanaa / Gadi Aanaa',
    humidityMean: 'Jiidhinsa Qilleensaa',
    gdd7d: 'Guyyoota Guddinaa (GDD)',
    climateStatus: 'Haala Balaa Qilleensaa',
    mapTitle: 'Nannoowwan Qilleensa Qonnaa Itoophiyaa',
    mapSubtitle: 'Rooba, hurkaafi mijataa midhaanii ilaaluuf buufata qonnaa filadhu.',
    chartTitle: 'Rooba Guyyaa 7 fi Hurka (ETo) Walbira Qabuun',
    chartSubtitle: 'Haftee ykn hanqina jiidhinsaa guyyaa ilaaluuf sarara irratti tuqi.',
    rainfallMm: 'Rooba (mm)',
    et0Mm: 'Hurka ETo (mm)',
    cropCalendarTitle: 'Gabatee Mijataa Midhaanii Naannoo',
    regionalCropsTitle: 'Midhaan Ijoo Naannichaa',
    soilDominant: 'Gosa Biyyee Ijoo',
    annualRain: 'Rooba Waggaa',
    meanTemp: 'Ho’a Giddugaleessaa',
    suitabilityTitle: 'Mijataa Qilleensaafi Midhaanii',
    suitabilityScore: 'Qabxii Mijataa',
    cropSelectLabel: 'Midhaan Filatame',
    soilSelectLabel: 'Gosa Biyyee Maasi',
    hectaresLabel: 'Bal’ina Maasi (Hektaara)',
    farmGoalLabel: 'Kaayyoo Qonnaa',
    generateAdvisoryBtn: 'Gorsa Qonnaa AI Qopheessi',
    generatingAdvisory: 'Haala qilleensaafi biyyee qorachaa jira...',
    savePlotBtn: 'Galmee Maasiatti Olkaa’i',
    plotSavedMsg: 'Galmee keessatti olkaa’ameera',
    advisorySummaryTitle: 'Cuunfaa Gorsa Qonnaa',
    sowingWindowTitle: 'Yeroo Facaasaa fi Haamaa Mijataa',
    soilFertilizerTitle: 'Sagantaa Biyyee fi Xaa’oo NPSB',
    waterPlanTitle: 'To’annoo Bishaanii fi Dhangala’aa',
    pestWatchTitle: 'To’annoo Ilbiisotaafi Dhukkubaa',
    expectedYieldLabel: 'Oomisha Tilmaamamu',
    pathologyTitle: 'Laaboraatoorii Fayyaa fi Dhukkuba Midhaanii',
    pathologySubtitle: 'Suuraa baala midhaanii filadhu ykn olkaa’ii qorannoo AI fi yaala argadhu.',
    sampleSpecimensLabel: 'Fakkeenyota Midhaanii Itoophiyaa',
    uploadSpecimenLabel: 'Suuraa Baalaa Olkaa’i',
    symptomsPlaceholder: 'Mallattoo mul’ate barreessi (fkn, rooba Gannaa booda baala bunaa irratti daakuu keelloo)...',
    runDiagnosisBtn: 'Dhukkuba Qoradhu',
    diagnosingBtn: 'Mallattoo baalaa qorachaa jira...',
    diagnosisResultTitle: 'Bu’aa Qorannoo',
    pathogenLabel: 'Sababa Dhukkubaa',
    severityLabel: 'Sadarkaa Miidhaa',
    climateTriggerLabel: 'Kakaastuu Qilleensaa',
    immediateActionsLabel: 'Tarkaanfii Ariifachiisaa Maasi',
    organicTreatmentsLabel: 'Yaala Uumamaa fi Naannoo',
    preventionLabel: 'Ittisa Waqtii Itti Aanu',
    simulatorTitle: 'Tilmaamtuu Hongee Waqtii fi Jallisii',
    simulatorSubtitle: 'Hir’ina roobaa, daballii ho’aafi bu’a qabeessummaa jallisii ji’oota 6 keessatti tilmaami.',
    rainfallAnomalyLabel: 'Jijjiirama Roobaa (%)',
    tempShiftLabel: 'Daballii Ho’aa (°C)',
    irrigationEffLabel: 'Dandeettii Jallisii fi Uffisa Biyyee',
    projectedYieldLabel: 'Oomisha Tilmaamamu',
    waterDeficitLabel: 'Hanqina Bishaanii',
    totalHarvestLabel: 'Oomisha Waliigalaa (Kuntaala)',
    estimatedRevenueLabel: 'Galii Tilmaamamu (ETB)',
    droughtRiskLabel: 'Balaa Hongee',
    ledgerTitle: 'Galmee Maasiwwan Naannoo',
    ledgerEmpty: 'Maasiin galmaa’e hin jiru. Murtii Midhaanii irraa olkaa’i.',
    deletePlot: 'Maasii haqi',
    waterNeedHeader: 'Barbaachisummaa Bishaanii',
    statusHeader: 'Haala',
    actionHeader: 'Gochuu',
    vsBaselineLabel: 'bu’uura waliin',
    ratings: {
      Optimal: 'Baay’ee Mijataa',
      Suitable: 'Mijataa',
      Marginal: 'Giddugaleessa',
      'High Risk': 'Balaa Guddaa',
    },
    droughtRisks: {
      Low: 'Gadi aanaa',
      Moderate: 'Giddugaleessa',
      Severe: 'Cimaa',
    },
    statusLabels: {
      Nominal: 'Idilee',
      Watch: 'Hordoffii',
      Alert: 'Akeekkachiisa',
    },
    seasons: {
      Kiremt: 'Ganna (Rooba Guddaa)',
      Belg: 'Arfaasaa (Rooba Gabaabaa)',
      Bega: 'Bona (Waqtii Goggogaa)',
    },
    crops: {
      teff: 'Xaafii (Qunchoo)',
      coffee: 'Buna Arabikaa',
      maize: 'Boqqolloo',
      wheat: 'Qamadii',
      sorghum: 'Bisingaa',
      enset: 'Warqee (Enset)',
    },
    soils: {
      vertisol: 'Koticha (Biyyee Gurraacha)',
      nitisol: 'Biyyee Diimaa',
      andosol: 'Biyyee Sulula Qiinxamaa',
      cambisol: 'Biyyee Gaarreenii',
      fluvisol: 'Biyyee Qarqara Lagaa',
    },
    askExtensionTitle: 'Ogeessa Qilleensaa fi Qonnaa Gaafadhu',
    askExtensionPlaceholder: 'Waa’ee yeroo xaa’oo, waagii bunaa ykn jallisii gaafadhu...',
    askExtensionBtn: 'Gaafadhu',
  },
  ti: {
    brandName: 'ClimateFarm AI',
    tagline: 'ብልሒ ዘለዎ ክሊማ። ብልሒ ዘለዎ ሕርሻ።',
    navMap: 'ሓፈሻዊ ትዕዝብቲ',
    navRainfall: 'ዝናብ',
    navDrought: 'ድርቂ',
    navOutlook: 'ትንቢት ኣንፈት ድርቂ',
    navValidation: 'መረጋገጺ',
    navMethodology: 'ኣገባብን ሰነዳትን',
    navClimate: 'ሓበሬታ ክሊማ',
    navAdvisor: 'ውሳነ ዘርእን ኣዝርእትን',
    navPathology: 'ምርመራ ሕማም ተኽሊ',
    navSimulator: 'ምስሊ ድርቅን መስኖን',
    languageLabel: 'ቋንቋ ስርዓት',
    regionLabel: 'ጣብያ ሕርሻ',
    exportCsv: 'CSV ኣውርድ',
    elevation: 'ብራኸ',
    agroZone: 'ዞባ ክሊማ ሕርሻ',
    seasonLabel: 'ወቕቲ',
    liveSourceLabel: 'ቀጥታ ሓበሬታ Open-Meteo',
    baselineSourceLabel: 'መደበኛ መረዳእታ ክሊማ',
    refreshTelemetry: 'ሓበሬታ ኣሐድስ',
    precip7d: 'ዝናብ 7 መዓልቲ',
    et07d: 'ሃፋ 7 መዓልቲ (ETo)',
    netBalance: 'ሚዛን ጠሊ',
    tempRange: 'ዝለዓለ / ዝተሓተ ሙቐት',
    humidityMean: 'ጠሊ ኣየር',
    gdd7d: 'መዓልታት ዕብየት ሙቐት',
    climateStatus: 'ኩነታት ሓደጋ ክሊማ',
    mapTitle: 'መርበብ ክሊማ ሕርሻ ኢትዮጵያ',
    mapSubtitle: 'ዝናብን ሃፋን ብቕዓት ኣዝርእትን ንምርኣይ ጣብያ ሕርሻ ምረጽ።',
    chartTitle: 'ዝናብ 7 መዓልቲ ምስ ሃፋ (ETo)',
    chartSubtitle: 'ዕለታዊ ተረፍ ወይ ሕጽረት ጠሊ ንምርኣይ ኣብ ልዕሊኡ ኣዕርፍ።',
    rainfallMm: 'ዝናብ (ሚሜ)',
    et0Mm: 'ሃፋ ETo (ሚሜ)',
    cropCalendarTitle: 'ሰንጠረዥ ብቕዓት ኣዝርእቲ ዞባ',
    regionalCropsTitle: 'ቀንዲ ኣዝርእቲ ዞባ',
    soilDominant: 'ቀንዲ ዓይነት ሓመድ',
    annualRain: 'ዓመታዊ ዝናብ',
    meanTemp: 'ማእከላይ ሙቐት',
    suitabilityTitle: 'ብቕዓት ክሊማን ኣዝርእትን',
    suitabilityScore: 'ነጥቢ ብቕዓት',
    cropSelectLabel: 'ዝተመርጸ ኣዝርእቲ',
    soilSelectLabel: 'ዓይነት ሓመድ ግራት',
    hectaresLabel: 'ስፍሓት ግራት (ሄክታር)',
    farmGoalLabel: 'ቀዳምነት ሕርሻ',
    generateAdvisoryBtn: 'ምኽሪ AI ክሊማ ኣዳሉ',
    generatingAdvisory: 'ኩነታት ክሊማን ሓመድን ይትንተን ኣሎ...',
    savePlotBtn: 'ኣብ መዝገብ ግራት ኣቐምጥ',
    plotSavedMsg: 'ኣብ መዝገብ ተዓቂቡ ኣሎ',
    advisorySummaryTitle: 'ጽሟቕ ምኽሪ ሕርሻ',
    sowingWindowTitle: 'ብቑዕ እዋን ዘርእን ዓጺድን',
    soilFertilizerTitle: 'መደብ ሓመድን ድኹዒ NPSBን',
    waterPlanTitle: 'ኣተሓሕዛ ማይን ምውጋድ ረብረብን',
    pestWatchTitle: 'ምስ ክሊማ ዝተኣሳሰረ ምክትታል ባልዕ',
    expectedYieldLabel: 'ዝግመት እቶት',
    pathologyTitle: 'ላቦራቶሪ ጥዕናን ሕማምን ኣዝርእቲ',
    pathologySubtitle: 'ናሙና ቆጽሊ ምረጽ ወይ ስእሊ ጽዓን እሞ ብAI ምርመራን መፍትሕን ርኸብ።',
    sampleSpecimensLabel: 'ናሙናታት ሕርሻ ኢትዮጵያ',
    uploadSpecimenLabel: 'ስእሊ ቆጽሊ ወይ ተኽሊ ጽዓን',
    symptomsPlaceholder: 'ዝረኣኻዮ ምልክት ግለጽ (ንኣብነት ድሕሪ ዝናብ ክረምቲ ኣብ ቆጽሊ ቡን ብጫ ሓመድ)...',
    runDiagnosisBtn: 'ናሙና መርምር',
    diagnosingBtn: 'ሕማም ተኽሊ ይምርመር ኣሎ...',
    diagnosisResultTitle: 'ውጽኢት ምርመራ',
    pathogenLabel: 'ጠንቂ ሕማም',
    severityLabel: 'ደረጃ ጉድኣት',
    climateTriggerLabel: 'ቀስቃሲ ክሊማ',
    immediateActionsLabel: 'ህጹጽ ስጉምትታት ግራት',
    organicTreatmentsLabel: 'ባህላውን ቀሊልን ፍወሳ',
    preventionLabel: 'ምክልኻል ዝመጽእ ወቕቲ',
    simulatorTitle: 'መመዘኒ ድርቅን መስኖን ወቕቲ',
    simulatorSubtitle: 'ምንካይ ዝናብ፣ ወሰኽ ሙቐትን ብቕዓት መስኖን ኣብ 6 ወርሒ ገምግም።',
    rainfallAnomalyLabel: 'ለውጢ ዝናብ (%)',
    tempShiftLabel: 'ወሰኽ ሙቐት (°C)',
    irrigationEffLabel: 'ብቕዓት መስኖን ጉዝጓዝን',
    projectedYieldLabel: 'ዝግመት እቶት',
    waterDeficitLabel: 'ሕጽረት ማይ ተኽሊ',
    totalHarvestLabel: 'ጠቕላላ ምህርቲ (ኩንታል)',
    estimatedRevenueLabel: 'ዝግመት እቶት (ብር)',
    droughtRiskLabel: 'ሓደጋ ድርቂ',
    ledgerTitle: 'መዝገብ ግራውቲ ዞባ',
    ledgerEmpty: 'ክሳብ ሕጂ ዝተመዝገበ ግራት የለን። ካብ ውሳነ ኣዝርእቲ ኣቐምጥ።',
    deletePlot: 'ግራት ሰርዝ',
    waterNeedHeader: 'ድሌት ማይ',
    statusHeader: 'ኩነታት',
    actionHeader: 'ተግባር',
    vsBaselineLabel: 'ምስ መደበኛ',
    ratings: {
      Optimal: 'ብሉጽ',
      Suitable: 'ብቑዕ',
      Marginal: 'ማእከላይ',
      'High Risk': 'ልዑል ሓደጋ',
    },
    droughtRisks: {
      Low: 'ትሑት',
      Moderate: 'ማእከላይ',
      Severe: 'ከቢድ',
    },
    statusLabels: {
      Nominal: 'ስሩዕ',
      Watch: 'ክትትል',
      Alert: 'መጠንቀቕታ',
    },
    seasons: {
      Kiremt: 'ክረምቲ (ቀንዲ ዝናብ)',
      Belg: 'ኣዝመራ (ሓጺር ዝናብ)',
      Bega: 'ሓጋይ (ደረቕ ወቕቲ)',
    },
    crops: {
      teff: 'ጣፍ (ቁንጮ)',
      coffee: 'ቡን (ኣረቢካ)',
      maize: 'ዕፉን',
      wheat: 'ስርናይ',
      sorghum: 'መሸላ',
      enset: 'እንሰት',
    },
    soils: {
      vertisol: 'ዋልካ (ጸሊም ሓመድ)',
      nitisol: 'ቀይሕ ሓመድ',
      andosol: 'ሓመድ ስምጥ ሽንጥሮ',
      cambisol: 'ሓመድ ጎቦ',
      fluvisol: 'ሓመድ ገምገም ሩባ',
    },
    askExtensionTitle: 'ክኢላ ክሊማን ሕርሻን ሕተት',
    askExtensionPlaceholder: 'ብዛዕባ እዋን ድኹዒ፣ ሕማም ቡን ወይ መስኖ ሕተት...',
    askExtensionBtn: 'ሕተት',
  },
};
