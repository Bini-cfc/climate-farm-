import { BookOpen, Database, ExternalLink, Scale, ShieldAlert } from 'lucide-react';

const DATA_SOURCES = [
  {
    name: 'Open-Meteo NWP & ECMWF IFS 0.25°',
    resolution: '~9–25 km Seamless / 0.25° (~28 km) IFS',
    cadence: 'Hourly & Daily (Up to 14 Days)',
    usage: 'Short-range (1–3d), medium-range (4–7d), and extended-range (8–14d) precipitation, rain probability, temperature, and humidity.',
    limitation: 'Convective precipitation timing beyond day 5 exhibits high inter-model spread over Ethiopian highlands.',
    url: 'https://open-meteo.com/en/docs',
  },
  {
    name: 'Open-Meteo Seasonal Forecast Ensemble',
    resolution: '~36–100 km Coupled Seasonal Grid (51 Members)',
    cadence: '92-Day Monthly Ensemble Aggregation',
    usage: 'Monthly rainfall anomaly tendency (P10–P90 spread & ensemble mean) and 3-month seasonal drought outlook forcing.',
    limitation: 'Strictly aggregated to monthly totals; never predicts exact rainfall amounts on specific calendar dates.',
    url: 'https://open-meteo.com/en/docs/seasonal-forecast-api',
  },
  {
    name: 'Copernicus C3S ERA5-Land Reanalysis',
    resolution: '0.1° × 0.1° (~11 km grid)',
    cadence: 'Daily (2001–Present)',
    usage: 'Historical seasonal climatology baseline, FAO-56 ET₀ water balance for SPEI-1/3/6/12, and 0–7cm / 7–28cm volumetric soil moisture anomalies.',
    limitation: 'Grid-averaged reanalysis smooths steep Rift Valley and escarpment microclimates; 2–5 day ingestion lag at near-real-time edge.',
    url: 'https://cds.climate.copernicus.eu/',
  },
  {
    name: 'NASA POWER Agroclimatology (MERRA-2 / GPM)',
    resolution: '0.5° × 0.625° (~55 km grid)',
    cadence: 'Monthly (1995–Present)',
    usage: '30-year precipitation climatology for WMO Gamma MLE SPI-1/3/6/12 calibration and multi-station Ethiopian benchmarking.',
    limitation: 'Coarser 0.5° footprint smooths localized orographic maxima.',
    url: 'https://power.larc.nasa.gov/',
  },
  {
    name: 'NASA MODIS Terra MOD13Q1 (ORNL DAAC)',
    resolution: '250 m × 250 m',
    cadence: '16-Day Composite',
    usage: 'Vegetation Condition Index (VCI) and NDVI anomaly monitoring for agricultural drought confirmation.',
    limitation: 'Kiremt heavy cloud cover masks optical pixels; fill/cloudy values (-3000) are strictly excluded rather than interpolated.',
    url: 'https://modis.ornl.gov/',
  },
  {
    name: 'UCSB CHIRPS v2.0 (Quasi-Global Rainfall)',
    resolution: '0.05° × 0.05° (~5.5 km)',
    cadence: 'Monthly / Pentadal / Daily Raster Archive',
    usage: 'Optional authorized endpoint (CHIRPS_API_URL); when unauthenticated GeoTIFF access returns HTTP 403, platform transparently relies on NASA POWER + ERA5-Land without fabricating CHIRPS numbers.',
    limitation: 'Requires authorized raster subsetting service for on-demand point JSON slicing.',
    url: 'https://www.chc.ucsb.edu/data/chirps',
  },
];

export function MethodologyView() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">
          Scientific Methodology, Data Quality &amp; References
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Transparent documentation of meteorological equations, standardization baselines, leakage-free ML evaluation, and known limitations.
        </p>
      </div>

      {/* Scientific Integrity Rules */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-slate-900">
            Data Integrity &amp; Leakage Prevention Guarantees
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 leading-relaxed">
          <ul className="list-disc pl-4 space-y-1.5">
            <li>
              <strong>No Generative AI Weather Numbers:</strong> Gemini LLM modules operate strictly in the Crop Decision Engine / Pathology Lab for agronomic advice and never generate forecasts, rainfall totals, SPI/SPEI values, or accuracy statistics.
            </li>
            <li>
              <strong>Honest Missing-Data Accounting:</strong> Missing values, MODIS fill pixels (-3000), and NASA POWER fill flags (-999) are preserved as <code className="font-mono">null</code> and flagged in Dataset Quality Control—never replaced with zero.
            </li>
            <li>
              <strong>Monitoring vs. Prediction Separation:</strong> Current/historical SPI, SPEI, Soil Moisture, and NDVI strictly report observed/reanalysis past states; future drought transition risk is isolated in the Drought Outlook module.
            </li>
          </ul>
          <ul className="list-disc pl-4 space-y-1.5">
            <li>
              <strong>Zero Future Leakage in Backtests:</strong> Expanding seasonal climatology, standardization z-scores, and ML model parameters for test date <em>t</em> are computed exclusively from observations strictly prior to <em>t</em>.
            </li>
            <li>
              <strong>Historical Training Gate:</strong> Statistical and ML models are strictly blocked whenever fewer than 180 quality-controlled months (15 years) exist at the queried location.
            </li>
            <li>
              <strong>No Random Splits:</strong> Time-series models are never evaluated with shuffled K-fold or random train/test splits; only chronological rolling-origin splits are permitted.
            </li>
          </ul>
        </div>
      </section>

      {/* Mathematical Equations & Drought Indicators */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Drought Index Formulations (SPI &amp; SPEI)
            </h3>
          </div>
          <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
            <div>
              <h4 className="font-semibold text-slate-900">Standardized Precipitation Index (SPI-1, 3, 6, 12)</h4>
              <p className="mt-0.5">
                Follows the WMO SPI User Guide (McKee et al., 1993; Thom 1958 2-parameter Gamma MLE). Rolling k-month precipitation totals are fitted per calendar window with zero-inflation adjustment{' '}
                <code className="font-mono bg-slate-100 px-1 rounded">H(x) = q + (1 - q)·G(x; α, β)</code> and transformed via Abramowitz &amp; Stegun inverse normal CDF into standardized N(0,1) scores.
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900">Standardized Precipitation Evapotranspiration Index (SPEI-1, 3, 6, 12)</h4>
              <p className="mt-0.5">
                Follows Vicente-Serrano et al. (2010) on monthly climatic water balance{' '}
                <code className="font-mono bg-slate-100 px-1 rounded">D = P − FAO-56 ET₀</code> using ERA5-Land daily archives (&ge; 20 valid days/month required) fitted via Hosking (1990) 3-parameter Log-Logistic Probability Weighted Moments (w₀, w₁, w₂).
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900">Drought Transition Outlook &amp; Classification Tiers</h4>
              <p className="mt-0.5">
                Chronological L2-regularized logistic regression estimates <code className="font-mono bg-slate-100 px-1 rounded">P(SPI-3 ≤ −1.0)</code> from antecedent SPI-3, SPEI-1, root-zone soil moisture, and seasonal harmonics, updated in log-odds space using 14-day NWP and 92-day seasonal ensemble precipitation anomalies.
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              WMO Drought Severity Classification Scale
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">SPI / SPEI Value</th>
                  <th className="py-2 px-3 font-medium">Category Label</th>
                  <th className="py-2 pl-3 font-medium">Operational Meaning</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2 pr-3 font-mono">≥ +2.0</td>
                  <td className="py-2 px-3 font-medium text-sky-700">Extremely wet</td>
                  <td className="py-2 pl-3">Extreme surplus; waterlogging / Vertisol drainage risk</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-mono">+1.50 to +1.99</td>
                  <td className="py-2 px-3 font-medium text-sky-700">Severely wet</td>
                  <td className="py-2 pl-3">Substantial seasonal surplus above climatology</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-mono">+1.00 to +1.49</td>
                  <td className="py-2 px-3 font-medium text-emerald-700">Moderately wet</td>
                  <td className="py-2 pl-3">Favorable moisture surplus</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-mono">−0.99 to +0.99</td>
                  <td className="py-2 px-3 font-medium text-slate-800">Near normal</td>
                  <td className="py-2 pl-3">Within normal inter-annual climatic variability</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-mono">−1.00 to −1.49</td>
                  <td className="py-2 px-3 font-medium text-amber-700">Moderate drought</td>
                  <td className="py-2 pl-3">Emerging precipitation deficit; monitor soil reserves</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-mono">−1.50 to −1.99</td>
                  <td className="py-2 px-3 font-medium text-rose-700">Severe drought</td>
                  <td className="py-2 pl-3">Substantial crop/pasture stress likely</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-mono">≤ −2.00</td>
                  <td className="py-2 px-3 font-medium text-rose-800">Extreme drought</td>
                  <td className="py-2 pl-3">Widespread multi-sector moisture failure</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Data Sources & Spatial Resolution Registry */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-slate-900">
            Integrated Scientific Data Sources &amp; Spatial Limitations
          </h3>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {DATA_SOURCES.map((ds) => (
            <div key={ds.name} className="py-3 grid grid-cols-1 lg:grid-cols-12 gap-2">
              <div className="lg:col-span-3 space-y-0.5">
                <a
                  href={ds.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-slate-900 hover:text-emerald-700 inline-flex items-center gap-1"
                >
                  <span>{ds.name}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
                <div className="text-[11px] font-mono text-slate-500">{ds.resolution}</div>
              </div>
              <div className="lg:col-span-2 text-[11px] font-mono text-slate-600">{ds.cadence}</div>
              <div className="lg:col-span-4 text-slate-700">{ds.usage}</div>
              <div className="lg:col-span-3 text-[11px] text-slate-500">{ds.limitation}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
