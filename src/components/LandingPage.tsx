import { useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, LogIn, LogOut, Menu, Sprout, X } from 'lucide-react';
import heroFarmlandImg from '../assets/images/hero_ethiopian_farmland_1796828678450.jpg';
import cropsRainfallImg from '../assets/images/ethiopian_crops_rainfall_1796828679981.jpg';
import type { WorkspaceTab } from '../lib/appRoutes';

interface LandingPageProps {
  user: User | null;
  authError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onEnterDashboard: (tab?: WorkspaceTab) => void;
}

export function LandingPage({
  user,
  authError,
  onSignIn,
  onSignOut,
  onEnterDashboard,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [fieldImgFailed, setFieldImgFailed] = useState(false);

  const navLinks = [
    { href: '#home', label: 'መነሻ' },
    { href: '#features', label: 'ባህሪያት' },
    { href: '#how-it-works', label: 'እንዴት ይሰራል' },
    { href: '#about', label: 'ስለ እኛ' },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8F3] text-[#252B27] flex flex-col">
      {/* Top Navigation Bar (Strict 3-zone layout, single line) */}
      <header className="sticky top-0 z-40 bg-[#F7F8F3]/95 backdrop-blur-sm border-b border-[#252B27]/10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand wordmark */}
          <a
            href="#home"
            className="flex items-center gap-2.5 text-[#173F35] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#173F35]"
          >
            <span className="w-8 h-8 rounded bg-[#173F35] text-[#F7F8F3] inline-flex items-center justify-center">
              <Sprout className="w-4 h-4" />
            </span>
            <span className="text-base font-semibold tracking-tight text-[#252B27]">
              ክላይሜትፋርም AI
            </span>
          </a>

          {/* Zone 2: Primary anchor links */}
          <nav className="hidden md:flex items-center gap-7 text-sm text-[#252B27]/80" aria-label="የመነሻ ገጽ ማውጫ">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="hover:text-[#173F35] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: Sign In + Primary Get Started */}
          <div className="hidden md:flex items-center gap-4 shrink-0">
            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-[#252B27]/75 max-w-[140px] truncate">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1.5 text-sm text-[#252B27]/75 hover:text-[#173F35] transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  ውጣ
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#252B27] hover:text-[#173F35] transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                ይግቡ
              </button>
            )}

            <button
              type="button"
              onClick={() => onEnterDashboard('overview')}
              className="px-4 py-2 rounded-md bg-[#173F35] text-[#F7F8F3] text-sm font-medium hover:bg-[#112f27] transition-colors whitespace-nowrap shrink-0"
            >
              ጀምር
            </button>
          </div>

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="የመነሻ ገጽ ዝርዝር ክፈት ወይም ዝጋ"
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 rounded border border-[#252B27]/15 text-[#252B27] hover:bg-[#E9E8DC]/60"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#252B27]/10 bg-[#F7F8F3] px-4 py-4 space-y-3">
            <nav className="flex flex-col gap-2" aria-label="የሞባይል ገጽ ማውጫ">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2 text-sm font-medium text-[#252B27] border-b border-[#252B27]/10"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center justify-between gap-3 pt-1">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void onSignOut();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-[#252B27]/20 text-xs font-medium text-[#252B27]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  ውጣ ({user.displayName || user.email})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void onSignIn();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-[#252B27]/20 text-xs font-medium text-[#252B27]"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  ይግቡ
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onEnterDashboard('overview');
                }}
                className="px-4 py-2 rounded bg-[#173F35] text-[#F7F8F3] text-xs font-medium"
              >
                ጀምር
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Honest Auth Feedback if popup is cancelled or unavailable */}
      {authError && (
        <div
          role="alert"
          className="bg-[#E9E8DC] border-b border-[#252B27]/15 px-4 py-2 text-center text-xs text-[#252B27]"
        >
          በGoogle መግባት አልተጠናቀቀም፦ {authError}
        </div>
      )}

      <main className="flex-1">
        {/* Hero Section */}
        <section id="home" className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-medium tracking-wide text-[#4F8060]">
                ክላይሜትፋርም · የኢትዮጵያ የግብርና አየር ንብረት መረጃ
              </p>

              <h1
                className="font-semibold tracking-tight text-[#252B27] leading-[1.16]"
                style={{ fontSize: 'clamp(2.1rem, 3.8vw, 3.35rem)', textWrap: 'balance' }}
              >
                የአየር ንብረቱን ይረዱ፤ ምርቱን ይጠብቁ።
              </h1>

              <p className="text-base sm:text-lg text-[#252B27]/80 leading-relaxed max-w-xl">
                ክላይሜትፋርም የዝናብ ትንበያን እና የድርቅ ክትትልን በአንድ ላይ በማቅረብ የግብርና ማህበረሰቦች የሚለዋወጠውን የአየር ንብረት ሁኔታ በግልፅ እንዲረዱ ያግዛል።
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => onEnterDashboard('overview')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-md bg-[#173F35] text-[#F7F8F3] text-sm font-medium hover:bg-[#112f27] transition-colors whitespace-nowrap"
                >
                  ክላይሜትፋርምን ያስሱ
                  <ArrowRight className="w-4 h-4" />
                </button>

                <a
                  href="#how-it-works"
                  className="inline-flex items-center px-5 py-3 rounded-md border border-[#252B27]/20 text-[#252B27] text-sm font-medium hover:border-[#173F35] hover:bg-[#E9E8DC]/40 transition-colors whitespace-nowrap"
                >
                  እንዴት እንደሚሰራ ይወቁ
                </a>
              </div>

              <p className="text-xs text-[#252B27]/65 pt-1">
                የአየር ንብረትዎን ይረዱ፤ የተሻለ የግብርና ውሳኔ ያድርጉ።
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-lg overflow-hidden border border-[#252B27]/12 bg-[#E9E8DC] aspect-[16/10]">
                {!heroImgFailed ? (
                  <img
                    src={heroFarmlandImg}
                    alt="በኢትዮጵያ ደጋማ አካባቢዎች የሚገኙ አረንጓዴ የእርሻ እርከኖች በጠዋት ፀሐይ"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-8 text-sm text-[#173F35]">
                    የኢትዮጵያ የእርሻ መልክዓ ምድር
                  </div>
                )}

                {/* Subtle topographic contour overlay & measured bottom scrim */}
                <svg
                  viewBox="0 0 640 400"
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full pointer-events-none opacity-20"
                >
                  <path
                    d="M-20 290 C 120 240, 260 320, 420 250 C 520 205, 590 225, 660 190"
                    fill="none"
                    stroke="#F7F8F3"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M-20 330 C 140 280, 290 350, 440 285 C 535 242, 600 260, 660 230"
                    fill="none"
                    stroke="#F7F8F3"
                    strokeWidth="1"
                  />
                  <path
                    d="M160 155 L 490 155 M 210 110 L 440 110"
                    fill="none"
                    stroke="#F7F8F3"
                    strokeWidth="0.7"
                    strokeDasharray="4 6"
                  />
                </svg>

                <div
                  className="absolute inset-x-0 bottom-0 px-4 py-3 bg-gradient-to-t from-[#173F35]/85 via-[#173F35]/40 to-transparent text-[#F7F8F3] flex items-center justify-between text-xs"
                >
                  <span>የኢትዮጵያ ደጋማ የእርሻ ቀጠና</span>
                  <span className="font-mono tabular-nums opacity-90">10.32°ሰ · 37.76°ም</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* The Problem Section */}
        <section className="bg-[#E9E8DC]/55 border-y border-[#252B27]/10">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-14 lg:py-16 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium text-[#4F8060]">ችግሩ</p>
              <h2
                className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#252B27]"
                style={{ textWrap: 'balance' }}
              >
                ግብርና በአየር ንብረት ላይ የተመሰረተ ነው፤ የአየር ንብረቱ ግን እየተለዋወጠ ነው።
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <article className="bg-[#F7F8F3] border border-[#252B27]/10 rounded-lg p-6 space-y-2.5">
                <p className="text-xs font-mono tabular-nums text-[#4F8060]">01.</p>
                <h3 className="text-base font-semibold text-[#252B27]">ያልተጠበቀ የዝናብ ስርጭት</h3>
                <p className="text-sm text-[#252B27]/75 leading-relaxed">
                  የዝናብ መጀመሪያና መቋረጫ ጊዜ መዛባት የዘር ወቅትን፣ የሰብል እድገትን እና የመስክ ዝግጅትን ለስጋት ያጋልጣል።
                </p>
              </article>

              <article className="bg-[#F7F8F3] border border-[#252B27]/10 rounded-lg p-6 space-y-2.5">
                <p className="text-xs font-mono tabular-nums text-[#4F8060]">02.</p>
                <h3 className="text-base font-semibold text-[#252B27]">የተራዘሙ የድርቅ ወቅቶች</h3>
                <p className="text-sm text-[#252B27]/75 leading-relaxed">
                  ተከታታይ የዝናብ እጥረት እና የአፈር እርጥበት መቀነስ በወቅቱ ካልታዩ የምርት ጉዳትን ከፍ ያደርጋሉ።
                </p>
              </article>

              <article className="bg-[#F7F8F3] border border-[#252B27]/10 rounded-lg p-6 space-y-2.5">
                <p className="text-xs font-mono tabular-nums text-[#4F8060]">03.</p>
                <h3 className="text-base font-semibold text-[#252B27]">የአካባቢ ተኮር መረጃ ውስንነት</h3>
                <p className="text-sm text-[#252B27]/75 leading-relaxed">
                  አጠቃላይ ሀገራዊ ማጠቃለያዎች የኢትዮጵያን የተራራማ እና የስምጥ ሸለቆ አካባቢያዊ የአየር ንብረት ልዩነት በበቂ ሁኔታ አያሳዩም።
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Core Features (Strictly Two Primary Features) */}
        <section id="features" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 lg:py-20 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-[#4F8060]">ዋና ባህሪያት</p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#252B27]">
              ለእርሻ ውሳኔ የተዘጋጁ ሁለት የተቀናጁ መሳሪያዎች።
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Feature 1: Rainfall Forecasting */}
            <div className="bg-white border border-[#252B27]/10 rounded-lg p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-mono tabular-nums text-[#4F8060]">01 · የዝናብ ትንበያ</p>
                  <h3 className="text-xl font-semibold text-[#252B27]">የዝናብ ትንበያ</h3>
                  <p className="text-sm text-[#252B27]/80">
                    በአካባቢዎ የሚጠበቀውን የዝናብ ሁኔታ ይረዱ።
                  </p>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm text-[#252B27]/85 pt-1">
                  <li className="border-t border-[#252B27]/10 pt-2">የዝናብ የመሆን እድል (%)</li>
                  <li className="border-t border-[#252B27]/10 pt-2">የሚጠበቅ ዝናብ በሚሊሜትር (ሚሜ)</li>
                  <li className="border-t border-[#252B27]/10 pt-2">ዕለታዊ እና በሰዓት የተከፋፈለ ትንበያ</li>
                  <li className="border-t border-[#252B27]/10 pt-2">በቦታ ላይ የተመሰረተ ትንበያ</li>
                </ul>

                {/* Restrained schematic diagram (clearly labeled methodological guide, no fake live numbers) */}
                <div className="rounded-md bg-[#F7F8F3] border border-[#252B27]/10 p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#252B27]/70">
                    <span>የዕለታዊ ትንበያ መዋቅር (ሚሜ እና እድል %)</span>
                    <span>የእይታ ናሙና መመሪያ</span>
                  </div>
                  <svg
                    viewBox="0 0 360 96"
                    className="w-full h-24"
                    role="img"
                    aria-label="የዝናብ መጠን እና የእድል መለያየት መዋቅራዊ ምሳሌ"
                  >
                    <line x1="20" y1="78" x2="340" y2="78" stroke="#252B27" strokeOpacity="0.18" strokeWidth="1" />
                    <line x1="150" y1="12" x2="150" y2="78" stroke="#173F35" strokeDasharray="3 3" strokeOpacity="0.4" />
                    <text x="154" y="20" fontSize="9" fill="#173F35">ዛሬ</text>
                    {/* Past observed bars (slate-beige) */}
                    <rect x="34" y="54" width="18" height="24" rx="2" fill="#252B27" fillOpacity="0.22" />
                    <rect x="70" y="62" width="18" height="16" rx="2" fill="#252B27" fillOpacity="0.22" />
                    <rect x="106" y="44" width="18" height="34" rx="2" fill="#252B27" fillOpacity="0.22" />
                    {/* Forecast bars (forest green) */}
                    <rect x="166" y="38" width="18" height="40" rx="2" fill="#4F8060" />
                    <rect x="202" y="26" width="18" height="52" rx="2" fill="#173F35" />
                    <rect x="238" y="48" width="18" height="30" rx="2" fill="#4F8060" />
                    <rect x="274" y="64" width="18" height="14" rx="2" fill="#4F8060" />
                    <rect x="310" y="58" width="18" height="20" rx="2" fill="#4F8060" />
                    {/* Probability dashed line */}
                    <polyline
                      fill="none"
                      stroke="#173F35"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                      points="43,48 79,56 115,38 175,30 211,20 247,42 283,55 319,50"
                    />
                  </svg>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onEnterDashboard('rainfall')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#173F35] hover:underline underline-offset-4"
                >
                  የዝናብ ትንበያን ይመልከቱ
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Feature 2: Drought Monitoring */}
            <div className="bg-white border border-[#252B27]/10 rounded-lg p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-mono tabular-nums text-[#4F8060]">02 · የድርቅ ክትትል</p>
                  <h3 className="text-xl font-semibold text-[#252B27]">የድርቅ ክትትል</h3>
                  <p className="text-sm text-[#252B27]/80">
                    የአሁኑ የአየር ንብረት ሁኔታ ከታሪካዊ መደበኛው ጋር እንዴት እንደሚነጻጸር ይረዱ።
                  </p>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm text-[#252B27]/85 pt-1">
                  <li className="border-t border-[#252B27]/10 pt-2">መደበኛ የዝናብ መረጃ ጠቋሚ (SPI)</li>
                  <li className="border-t border-[#252B27]/10 pt-2">ታሪካዊ የዝናብ ልዩነቶች</li>
                  <li className="border-t border-[#252B27]/10 pt-2">የአፈር እርጥበት ልዩነቶች (መረጃ ሲገኝ)</li>
                  <li className="border-t border-[#252B27]/10 pt-2">የእፅዋት ጤና አመልካቾች (መረጃ ሲገኝ)</li>
                </ul>

                {/* Restrained WMO SPI Reference Scale schematic (no fabricated live values) */}
                <div className="rounded-md bg-[#F7F8F3] border border-[#252B27]/10 p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#252B27]/70">
                    <span>የWMO SPI መለኪያ ማዕቀፍ (SPI-3 / 6 / 12)</span>
                    <span>ታሪካዊ መደበኛ ንጽጽር</span>
                  </div>
                  <svg
                    viewBox="0 0 360 96"
                    className="w-full h-24"
                    role="img"
                    aria-label="የWMO SPI የድርቅ መለኪያ ደረጃዎች መዋቅራዊ ምሳሌ"
                  >
                    {/* Gradient zone bands */}
                    <rect x="20" y="34" width="64" height="14" rx="2" fill="#991B1B" fillOpacity="0.75" />
                    <rect x="86" y="34" width="62" height="14" rx="2" fill="#D97706" fillOpacity="0.7" />
                    <rect x="150" y="34" width="62" height="14" rx="2" fill="#E9E8DC" />
                    <rect x="214" y="34" width="126" height="14" rx="2" fill="#4F8060" fillOpacity="0.85" />
                    {/* Labels */}
                    <text x="20" y="65" fontSize="9" fill="#252B27" fillOpacity="0.7" fontFamily="monospace">-2.0 ከባድ ድርቅ</text>
                    <text x="150" y="65" fontSize="9" fill="#252B27" fillOpacity="0.7" fontFamily="monospace">0.0 መደበኛ</text>
                    <text x="285" y="65" fontSize="9" fill="#173F35" fontFamily="monospace">+2.0 እርጥብ</text>
                    <line x1="181" y1="24" x2="181" y2="54" stroke="#252B27" strokeOpacity="0.4" strokeWidth="1" />
                  </svg>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onEnterDashboard('drought')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#173F35] hover:underline underline-offset-4"
                >
                  የድርቅ ክትትልን ይመልከቱ
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="bg-[#E9E8DC]/45 border-y border-[#252B27]/10">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
              <div className="lg:col-span-7 space-y-8">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#4F8060]">እንዴት ይሰራል</p>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#252B27]">
                    በሶስት ግልፅ ደረጃዎች የአየር ንብረት ሁኔታን ይመልከቱ።
                  </h2>
                  <p className="text-sm text-[#252B27]/75 leading-relaxed max-w-xl">
                    ትንበያዎች እና የአካባቢ አመልካቾች ከውጭ ሳይንሳዊ የመረጃ ቋቶች እና ከተሰነዱ የስሌት ዘዴዎች በቀጥታ ይሰላሉ።
                  </p>
                </div>

                <div className="space-y-5">
                  <div className="border-t border-[#252B27]/15 pt-4 grid grid-cols-[44px_1fr] gap-3">
                    <span className="font-mono text-sm font-semibold text-[#173F35] tabular-nums">01.</span>
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-[#252B27]">ቦታዎን ይምረጡ</h3>
                      <p className="text-sm text-[#252B27]/75">
                        የኢትዮጵያን ክልል፣ ከተማ ወይም ትክክለኛ የኬክሮስ እና ኬንትሮስ መጋጠሚያ በካርታው ወይም በመምረጫው ይወስኑ።
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-[#252B27]/15 pt-4 grid grid-cols-[44px_1fr] gap-3">
                    <span className="font-mono text-sm font-semibold text-[#173F35] tabular-nums">02.</span>
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-[#252B27]">ሳይንሳዊ የአየር ንብረት መረጃ ያግኙ</h3>
                      <p className="text-sm text-[#252B27]/75">
                        መድረኩ የቅርብ ጊዜ ትንበያዎችን፣ ታሪካዊ የዝናብ መዛግብትን እና የአፈር እርጥበት መለኪያዎችን ከተረጋገጡ ሳይንሳዊ ምንጮች ያመጣል።
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-[#252B27]/15 pt-4 grid grid-cols-[44px_1fr] gap-3">
                    <span className="font-mono text-sm font-semibold text-[#173F35] tabular-nums">03.</span>
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-[#252B27]">የአካባቢዎን የዝናብ እና የድርቅ ሁኔታ ይረዱ</h3>
                      <p className="text-sm text-[#252B27]/75">
                        የዝናብ እድልን፣ የSPI የድርቅ ደረጃን እና የታሪክ ሙከራ ውጤቶችን በግልፅ በመመልከት ለግብርና ስራዎች ዝግጁ ይሁኑ።
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-lg overflow-hidden border border-[#252B27]/12 bg-[#E9E8DC] aspect-[4/3]">
                  {!fieldImgFailed ? (
                    <img
                      src={cropsRainfallImg}
                      alt="በዝናብ እርጥበት በለመለመ ጥቁር የኢትዮጵያ የእርሻ አፈር ላይ የበቀለ የጤፍ ሰብል"
                      referrerPolicy="no-referrer"
                      onError={() => setFieldImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-6 text-sm text-[#173F35]">
                      የሰብል እና የአፈር እርጥበት ክትትል
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Scientific Transparency */}
        <section id="about" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 lg:py-20 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs font-medium text-[#4F8060]">ሳይንሳዊ ግልፅነት</p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#252B27]">
                በእውነተኛ የአየር ንብረት መረጃ የተገነባ።
              </h2>
              <p className="text-sm text-[#252B27]/80 leading-relaxed">
                ክላይሜትፋርም በ<strong className="font-semibold text-[#252B27]">ትንበያዎች</strong>፣ በ<strong className="font-semibold text-[#252B27]">ታሪካዊ መለኪያዎች</strong> እና በ<strong className="font-semibold text-[#252B27]">የተሰሉ አመልካቾች</strong> (SPI / SPEI) መካከል ያለውን ልዩነት በግልፅ ይለያል። የአየር ትንበያ ወይም አመልካች ቁጥሮች በፍፁም አይፈጠሩም፤ የማረጋገጫ ገጹም እያንዳንዱ ስሌት በታሪካዊ መረጃ ላይ ያለውን ትክክለኛ ውጤት ያሳያል።
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onEnterDashboard('validation')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#173F35] hover:underline underline-offset-4"
                >
                  የሞዴል ማረጋገጫ ገጹን ይመልከቱ
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white border border-[#252B27]/10 rounded-lg p-5 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#173F35]">Open-Meteo</h3>
                <p className="text-xs text-[#252B27]/75 leading-relaxed">
                  የ14 ቀን ዕለታዊ እና የሰዓት የዝናብ ትንበያዎች፣ የዝናብ እድል (%) እና ECMWF IFS 0.25° ውህደት።
                </p>
              </div>

              <div className="bg-white border border-[#252B27]/10 rounded-lg p-5 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#173F35]">NASA POWER</h3>
                <p className="text-xs text-[#252B27]/75 leading-relaxed">
                  ከ1995 ዓ.ም (እ.ኤ.አ) ጀምሮ ወርሃዊ እና ዕለታዊ የዝናብ እና የግብርና ሜትሮሎጂ ታሪካዊ መዛግብት።
                </p>
              </div>

              <div className="bg-white border border-[#252B27]/10 rounded-lg p-5 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#173F35]">Copernicus Climate Data Store</h3>
                <p className="text-xs text-[#252B27]/75 leading-relaxed">
                  የERA5-Land የአፈር እርጥበት (7–28 ሴሜ)፣ የውሃ ሚዛን (P − ETo) እና ታሪካዊ ዳግም-ትንተና መረጃ።
                </p>
              </div>

              <div className="bg-white border border-[#252B27]/10 rounded-lg p-5 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#173F35]">CHIRPS</h3>
                <p className="text-xs text-[#252B27]/75 leading-relaxed">
                  የተፈቀደ የመዳረሻ አገልግሎት ሲዋቀር ለዝናብ ግምት፤ ሳይኖር ሲቀር ውሂብ ሳይፈጠር በNASA POWER እና ERA5-Land ይሰራል።
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pb-16 lg:pb-20">
          <div className="rounded-lg bg-[#173F35] text-[#F7F8F3] px-6 py-12 sm:px-12 sm:py-14 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2
                className="text-2xl sm:text-3xl font-semibold tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                የተሻለ የአየር ንብረት መረጃ፤ የተሻለ የግብርና ውሳኔ።
              </h2>
              <p className="text-sm sm:text-base text-[#E9E8DC]/90">
                በመረጡት አካባቢ ያለውን የአየር ንብረት ሁኔታ ይመልከቱ።
              </p>
            </div>

            <button
              type="button"
              onClick={() => onEnterDashboard('overview')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-[#F7F8F3] text-[#173F35] text-sm font-semibold hover:bg-[#E9E8DC] transition-colors whitespace-nowrap shrink-0"
            >
              ክላይሜትፋርምን ያስሱ
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#252B27]/10 bg-[#F7F8F3]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8 text-xs text-[#252B27]/75">
          <div className="md:col-span-5 space-y-2">
            <div className="flex items-center gap-2 text-[#173F35]">
              <span className="w-6 h-6 rounded bg-[#173F35] text-[#F7F8F3] inline-flex items-center justify-center">
                <Sprout className="w-3.5 h-3.5" />
              </span>
              <span className="text-sm font-semibold text-[#252B27]">ክላይሜትፋርም AI</span>
            </div>
            <p className="max-w-sm leading-relaxed">
              የአየር ንብረትዎን ይረዱ፤ የተሻለ የግብርና ውሳኔ ያድርጉ። ለኢትዮጵያ ግብርና የተዘጋጀ ሳይንሳዊ የዝናብ ትንበያ እና የድርቅ ክትትል መድረክ።
            </p>
          </div>

          <div className="md:col-span-3 space-y-2">
            <div className="font-semibold text-[#252B27]">ማውጫ</div>
            <ul className="space-y-1.5">
              <li>
                <a href="#home" className="hover:text-[#173F35]">መነሻ</a>
              </li>
              <li>
                <a href="#features" className="hover:text-[#173F35]">ባህሪያት</a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-[#173F35]">እንዴት ይሰራል</a>
              </li>
              <li>
                <a href="#about" className="hover:text-[#173F35]">ስለ እኛ</a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onEnterDashboard('overview')}
                  className="hover:text-[#173F35] text-left"
                >
                  ዳሽቦርድ ክፈት
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2">
            <div className="font-semibold text-[#252B27]">የመረጃ ምንጮች</div>
            <p className="leading-relaxed">
              Open-Meteo · NASA POWER · Copernicus Climate Data Store (ERA5-Land) · UCSB CHIRPS · ISRIC SoilGrids
            </p>
            <p className="text-[11px] text-[#252B27]/55 pt-1">
              © 2026 ክላይሜትፋርም AI
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
