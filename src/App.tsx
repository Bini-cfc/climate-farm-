import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Download, Menu, Sprout, X } from 'lucide-react';
import {
  ETHIOPIA_REGIONS,
  buildBaselineWeatherSeries,
  type DailyWeatherPoint,
} from './lib/agronomy';
import {
  buildAppUrl,
  parseAppRoute,
  type AppViewMode,
  type WorkspaceTab,
} from './lib/appRoutes';
import {
  bi,
  persistSiteLanguage,
  resolveInitialSiteLanguage,
  txPlaceName,
  type SiteLanguage,
} from './lib/bilingualText';
import { auth, googleAuthProvider } from './lib/firebase';
import { TRANSLATIONS } from './lib/i18n';
import { DroughtView } from './components/DroughtView';
import { LandingPage } from './components/LandingPage';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { OverviewView } from './components/OverviewView';
import { RainfallForecastView } from './components/RainfallForecastView';
import { ScientificValidationView } from './components/ScientificValidationView';
import type {
  SharedLocationState,
  SpatialBoundaryOption,
} from './components/SharedLocationBar';

const DEFAULT_SHARED_LOCATION: SharedLocationState = {
  lat: 10.32,
  lon: 37.76,
  regionCode: 'ET-AMH',
  zoneCode: '',
  woredaCode: 'ET-TOWN-DM',
  label: 'Debre Markos, Amhara Region',
};

export default function App() {
  const initialRoute =
    typeof window !== 'undefined'
      ? parseAppRoute(window.location.pathname, window.location.search)
      : { mode: 'landing' as AppViewMode, tab: 'overview' as WorkspaceTab };

  const [viewMode, setViewMode] = useState<AppViewMode>(initialRoute.mode);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialRoute.tab);
  const [language, setLanguage] = useState<SiteLanguage>(() => resolveInitialSiteLanguage());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [boundaries, setBoundaries] = useState<SpatialBoundaryOption[]>([]);
  const [sharedLocation, setSharedLocation] = useState<SharedLocationState>(
    DEFAULT_SHARED_LOCATION
  );

  const region = ETHIOPIA_REGIONS[0];
  const t = TRANSLATIONS[language];

  const [daily, setDaily] = useState<DailyWeatherPoint[]>(() =>
    buildBaselineWeatherSeries(region)
  );

  useEffect(() => {
    persistSiteLanguage(language);
  }, [language]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = parseAppRoute(window.location.pathname, window.location.search);
      setViewMode(next.mode);
      setActiveTab(next.tab);
      setMobileNavOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateApp = useCallback(
    (nextMode: AppViewMode, nextTab: WorkspaceTab = 'overview') => {
      setViewMode(nextMode);
      setActiveTab(nextTab);
      setMobileNavOpen(false);
      if (typeof window !== 'undefined') {
        const nextUrl = buildAppUrl(nextMode, nextTab);
        if (window.location.pathname + window.location.search !== nextUrl) {
          window.history.pushState(null, '', nextUrl);
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    []
  );

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : bi(language, 'Google sign-in failed', 'በGoogle መግባት አልተሳካም')
      );
    }
  }, [language]);

  const handleSignOut = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  useEffect(() => {
    if (viewMode !== 'dashboard') return;
    let mounted = true;
    fetch('/api/spatial/boundaries')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (mounted && data?.boundaries) {
          setBoundaries(data.boundaries as SpatialBoundaryOption[]);
        }
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      mounted = false;
    };
  }, [viewMode]);

  const loadTelemetry = useCallback(async () => {
    if (viewMode !== 'dashboard') return;
    try {
      const res = await fetch(`/api/climate/live?regionId=${encodeURIComponent(region.id)}`);
      if (!res.ok) throw new Error(`Telemetry HTTP ${res.status}`);
      const data = await res.json();
      if (data.daily) setDaily(data.daily);
    } catch {
      setDaily(buildBaselineWeatherSeries(region));
    }
  }, [region, viewMode]);

  useEffect(() => {
    loadTelemetry();
  }, [loadTelemetry]);

  function handleExportCsv() {
    const headers =
      language === 'am'
        ? [
            'ቀን',
            'ቦታ',
            'ኬክሮስ',
            'ኬንትሮስ',
            'ከፍተኛ_ሙቀት_C',
            'ዝቅተኛ_ሙቀት_C',
            'ዝናብ_ሚሜ',
            'ትነት_ሚሜ',
            'እርጥበት_pct',
          ]
        : [
            'date',
            'location',
            'latitude',
            'longitude',
            'temp_max_c',
            'temp_min_c',
            'precipitation_mm',
            'et0_mm',
            'humidity_pct',
          ];
    const displayLabel = txPlaceName(language, sharedLocation.label, boundaries);
    const rows = daily.map((d) => [
      d.date,
      `"${displayLabel.replace(/"/g, '""')}"`,
      sharedLocation.lat.toFixed(4),
      sharedLocation.lon.toFixed(4),
      d.tempMaxC,
      d.tempMinC,
      d.precipitationMm,
      d.et0Mm,
      d.humidityPct,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `climatefarm_${sharedLocation.lat.toFixed(2)}_${sharedLocation.lon.toFixed(2)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  if (viewMode === 'landing') {
    return (
      <LandingPage
        language={language}
        onChangeLanguage={setLanguage}
        user={user}
        authError={authError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onEnterDashboard={(tab = 'overview') => navigateApp('dashboard', tab)}
      />
    );
  }

  const navItems: { id: WorkspaceTab; label: string }[] = [
    { id: 'overview', label: t.navMap },
    { id: 'rainfall', label: t.navRainfall },
    { id: 'drought', label: t.navDrought },
    { id: 'validation', label: t.navValidation },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Minimal Clean Top Bar (English & Amharic) */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => navigateApp('landing')}
              aria-label={bi(language, 'ClimateFarm AI — Back to Home', 'ክላይሜትፋርም AI — ወደ መነሻ ገጽ')}
              className="flex items-center gap-2 text-left shrink-0"
            >
              <span className="w-7 h-7 rounded bg-emerald-800 text-white inline-flex items-center justify-center">
                <Sprout className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold tracking-tight text-slate-900 whitespace-nowrap">
                {t.brandName}
              </span>
            </button>

            <nav
              className="hidden md:flex items-center gap-1"
              aria-label={bi(language, 'Main navigation', 'ዋና ማውጫ')}
            >
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateApp('dashboard', item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`px-3 py-4 text-sm border-b-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'border-emerald-700 text-emerald-950 font-medium'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher language={language} onChange={setLanguage} tone="dashboard" />

            <button
              type="button"
              onClick={handleExportCsv}
              aria-label={t.exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.exportCsv}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={bi(language, 'Toggle navigation menu', 'የማውጫ ዝርዝር ክፈት ወይም ዝጋ')}
              aria-expanded={mobileNavOpen}
              className="md:hidden p-1.5 rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="md:hidden border-t border-slate-100 bg-white px-4 py-3 space-y-2">
            <nav
              className="grid grid-cols-2 gap-1.5"
              aria-label={bi(language, 'Mobile navigation', 'የሞባይል ማውጫ')}
            >
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      navigateApp('dashboard', item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`px-3 py-2 rounded text-xs font-medium text-left ${
                      active
                        ? 'bg-emerald-800 text-white'
                        : 'border border-slate-200 text-slate-700'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => navigateApp('landing')}
              className="w-full py-1.5 text-xs text-slate-600 hover:text-slate-900 text-center border-t border-slate-100 pt-2"
            >
              {bi(language, 'Back to Home', 'ወደ መነሻ ገጽ ተመለስ')}
            </button>
          </div>
        )}
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'overview' && (
          <OverviewView
            language={language}
            location={sharedLocation}
            onChangeLocation={setSharedLocation}
            boundaries={boundaries}
            onNavigateTab={(tab) => navigateApp('dashboard', tab)}
          />
        )}

        {activeTab === 'rainfall' && (
          <RainfallForecastView
            language={language}
            location={sharedLocation}
            onChangeLocation={setSharedLocation}
            boundaries={boundaries}
          />
        )}

        {activeTab === 'drought' && (
          <DroughtView
            language={language}
            location={sharedLocation}
            onChangeLocation={setSharedLocation}
            boundaries={boundaries}
          />
        )}

        {activeTab === 'validation' && (
          <ScientificValidationView
            language={language}
            location={sharedLocation}
            onChangeLocation={setSharedLocation}
            boundaries={boundaries}
          />
        )}
      </main>
    </div>
  );
}
