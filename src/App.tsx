import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CloudRain,
  Download,
  Map as MapIcon,
  Menu,
  Microscope,
  Sprout,
  X,
} from 'lucide-react';
import {
  ETHIOPIA_REGIONS,
  buildBaselineWeatherSeries,
  computeWaterBalanceSummary,
  getEthiopianSeason,
  type CropId,
  type DailyWeatherPoint,
  type EthiopianSeason,
  type LanguageCode,
  type SoilTypeId,
  type WaterBalanceSummary,
} from './lib/agronomy';
import { LANGUAGES, TRANSLATIONS } from './lib/i18n';
import { ClimateDashboard } from './components/ClimateDashboard';
import { CropAdvisor } from './components/CropAdvisor';
import { PathologyLab } from './components/PathologyLab';
import { SeasonalSimulator, type FarmPlotRecord } from './components/SeasonalSimulator';
import { LeafletAgriMap } from './components/LeafletAgriMap';

type WorkspaceTab = 'map' | 'climate' | 'advisor' | 'pathology' | 'simulator';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('map');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [regionId, setRegionId] = useState<string>('debre-markos');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const region =
    ETHIOPIA_REGIONS.find((r) => r.id === regionId) ?? ETHIOPIA_REGIONS[0];
  const t = TRANSLATIONS[language];

  const [daily, setDaily] = useState<DailyWeatherPoint[]>(() =>
    buildBaselineWeatherSeries(region)
  );
  const [summary, setSummary] = useState<WaterBalanceSummary>(() =>
    computeWaterBalanceSummary(buildBaselineWeatherSeries(region))
  );
  const [season, setSeason] = useState<{ season: EthiopianSeason; monthsLabel: string }>(
    () => getEthiopianSeason(new Date())
  );
  const [source, setSource] = useState<'open-meteo-live' | 'climatology-baseline'>(
    'climatology-baseline'
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState<boolean>(true);
  const [plots, setPlots] = useState<FarmPlotRecord[]>([]);

  const loadTelemetry = useCallback(async (targetRegionId: string) => {
    setLoadingTelemetry(true);
    try {
      const res = await fetch(
        `/api/climate/live?regionId=${encodeURIComponent(targetRegionId)}`
      );
      if (!res.ok) {
        throw new Error(`Telemetry HTTP ${res.status}`);
      }
      const data = await res.json();
      setDaily(data.daily);
      setSummary(data.summary);
      setSeason(data.season);
      setSource(data.source);
      setNotice(data.notice ?? null);
    } catch {
      const fallbackRegion =
        ETHIOPIA_REGIONS.find((r) => r.id === targetRegionId) ?? ETHIOPIA_REGIONS[0];
      const fallbackDaily = buildBaselineWeatherSeries(fallbackRegion);
      setDaily(fallbackDaily);
      setSummary(computeWaterBalanceSummary(fallbackDaily));
      setSource('climatology-baseline');
      setNotice('Live weather connection interrupted; showing regional baseline.');
    } finally {
      setLoadingTelemetry(false);
    }
  }, []);

  const loadPlots = useCallback(async () => {
    try {
      const res = await fetch('/api/plots');
      if (res.ok) {
        const data = await res.json();
        setPlots(data.plots ?? []);
      }
    } catch {
      // Keep existing list on transient error
    }
  }, []);

  useEffect(() => {
    loadTelemetry(regionId);
  }, [regionId, loadTelemetry]);

  useEffect(() => {
    loadPlots();
  }, [loadPlots]);

  async function handleSavePlot(payload: {
    regionId: string;
    regionName: string;
    cropId: CropId;
    soilId: SoilTypeId;
    hectares: number;
    suitabilityScore: number;
    suitabilityRating: string;
    projectedYieldTonsPerHa: number;
    notes: string;
  }) {
    const res = await fetch('/api/plots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      setPlots(data.plots ?? []);
    }
  }

  async function handleDeletePlot(id: string) {
    const res = await fetch(`/api/plots/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      setPlots(data.plots ?? []);
    }
  }

  function handleExportCsv() {
    const headers = [
      'Date',
      'Station',
      'Elevation_m',
      'Temp_Max_C',
      'Temp_Min_C',
      'Precipitation_mm',
      'ETo_mm',
      'Humidity_pct',
    ];
    const rows = daily.map((d) => [
      d.date,
      region.name,
      region.elevationM,
      d.tempMaxC,
      d.tempMinC,
      d.precipitationMm,
      d.et0Mm,
      d.humidityPct,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `climatefarm_${region.id}_7day_telemetry.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const navItems: { id: WorkspaceTab; label: string; icon: typeof CloudRain }[] = [
    { id: 'map', label: t.navMap, icon: MapIcon },
    { id: 'climate', label: t.navClimate, icon: CloudRain },
    { id: 'advisor', label: t.navAdvisor, icon: Sprout },
    { id: 'pathology', label: t.navPathology, icon: Microscope },
    { id: 'simulator', label: t.navSimulator, icon: Activity },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? t.navMap;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 p-5 justify-between">
        <div className="space-y-6">
          <div>
            <div className="text-lg font-bold tracking-tight text-slate-900">
              {t.brandName}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{t.tagline}</p>
          </div>

          <nav className="space-y-1" aria-label="Primary workspace navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium transition-colors text-left ${
                    active
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Station Selector */}
          <div className="pt-4 border-t border-slate-200">
            <label
              htmlFor="sidebar-region"
              className="block text-xs font-medium text-slate-500 mb-1.5"
            >
              {t.regionLabel}
            </label>
            <select
              id="sidebar-region"
              value={regionId}
              onChange={(e) => setRegionId(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            >
              {ETHIOPIA_REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.localNames[language]} ({r.elevationM}m)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Language Switcher */}
        <div className="pt-4 border-t border-slate-200">
          <div className="text-xs font-medium text-slate-500 mb-2">
            {t.languageLabel}
          </div>
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Language selection">
            {LANGUAGES.map((lang) => {
              const isSelected = language === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {lang.nativeLabel}
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="lg:hidden font-bold text-slate-900 whitespace-nowrap">
                {t.brandName}
              </span>
              <span className="lg:hidden text-slate-300">/</span>
              <span className="font-medium text-slate-900 truncate">{activeNavLabel}</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="hidden sm:inline text-xs font-mono text-slate-500 whitespace-nowrap">
                {region.localNames[language]} · {region.elevationM}m
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact Mobile Language Switch */}
            <select
              aria-label={t.languageLabel}
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="lg:hidden rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-800"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.shortLabel}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              aria-label={t.exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.exportCsv}</span>
            </button>
          </div>
        </header>

        {/* Mobile Drawer Navigation */}
        {mobileNavOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium ${
                      active
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-50 text-slate-700 border border-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div>
              <label htmlFor="mobile-region" className="block text-xs text-slate-500 mb-1">
                {t.regionLabel}
              </label>
              <select
                id="mobile-region"
                value={regionId}
                onChange={(e) => setRegionId(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
              >
                {ETHIOPIA_REGIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.localNames[language]} ({r.elevationM}m)
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Active Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1480px] w-full mx-auto">
          {activeTab === 'map' && <LeafletAgriMap language={language} />}

          {activeTab === 'climate' && (
            <ClimateDashboard
              region={region}
              onSelectRegion={setRegionId}
              language={language}
              t={t}
              daily={daily}
              summary={summary}
              season={season}
              source={source}
              notice={notice}
              loading={loadingTelemetry}
              onRefresh={() => loadTelemetry(regionId)}
            />
          )}

          {activeTab === 'advisor' && (
            <CropAdvisor
              region={region}
              language={language}
              t={t}
              summary={summary}
              onSavePlot={handleSavePlot}
            />
          )}

          {activeTab === 'pathology' && (
            <PathologyLab region={region} language={language} t={t} />
          )}

          {activeTab === 'simulator' && (
            <SeasonalSimulator
              region={region}
              language={language}
              t={t}
              plots={plots}
              onDeletePlot={handleDeletePlot}
            />
          )}
        </main>
      </div>
    </div>
  );
}
