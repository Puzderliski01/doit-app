import React from 'react';
import { Capacitor } from '@capacitor/core';
import {
  ArrowRight,
  CalendarCheck2,
  Check,
  Download,
  Dumbbell,
  Globe,
  Home,
  Sparkles,
} from 'lucide-react';
import {
  APP_DOWNLOAD_URL,
  LANDING_ACTION_LABELS,
  LANDING_FEATURES,
  LANDING_TEXT,
  landingActions,
} from '../features/platform/landing';
import { trackAction } from '../features/analytics/useAnalytics';
import { haptic } from '../utils/haptics';
import { BrandMark } from './BrandMark';
import { BRAND, privacyUrl } from '../features/brand/brand';

interface LandingPageProps {
  /** Prelazak u web app (`#/home`) — prijava ili već aktivna sesija. */
  onOpenWeb: () => void;
  downloadUrl?: string;
}

const FEATURE_ICONS: Record<(typeof LANDING_FEATURES)[number]['id'], React.ReactNode> = {
  tasks: <CalendarCheck2 className="h-5 w-5" />,
  house: <Home className="h-5 w-5" />,
  fitness: <Dumbbell className="h-5 w-5" />,
  ai: <Sparkles className="h-5 w-5" />,
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenWeb,
  downloadUrl = APP_DOWNLOAD_URL,
}) => {
  const native = Capacitor.isNativePlatform();
  const actions = landingActions(native);

  const openWeb = () => {
    haptic.mediumClick();
    trackAction('landing_open_web');
    onOpenWeb();
  };

  return (
    <div
      data-testid="landing-page"
      className="min-h-screen bg-[#0b0a09] text-white overflow-x-hidden relative"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(900px 420px at 15% -10%, rgba(198,166,103,0.16), transparent 60%), radial-gradient(700px 360px at 100% 20%, rgba(198,166,103,0.08), transparent 65%)',
        }}
      />

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <BrandMark size={36} showWordmark wordmarkClassName="text-lg" />
          <span className="rounded-full border border-[#c6a667]/30 bg-[#c6a667]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#c6a667]">
            Beta
          </span>
        </div>
        <button
          type="button"
          onClick={openWeb}
          className="text-xs font-semibold text-white/60 transition hover:text-white"
        >
          {LANDING_TEXT.loginLink}
        </button>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl px-5 pb-16 pt-8 sm:pt-14">
        <section className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#c6a667]">
            {LANDING_TEXT.badge}
          </span>
          <h1 className="mt-5 font-heading text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
            {LANDING_TEXT.title}
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/55 sm:text-base">
            {LANDING_TEXT.subtitle}
          </p>

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            {actions.download && (
              <a
                href={downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  haptic.lightTap();
                  trackAction('landing_download_click');
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#c6a667] px-5 py-3 text-sm font-semibold text-[#14120e] transition hover:bg-[#d0b078] active:scale-[0.98]"
              >
                <Download className="h-4 w-4" />
                {LANDING_ACTION_LABELS.download}
              </a>
            )}
            {actions.openWeb && (
              <button
                type="button"
                onClick={openWeb}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/[0.08] active:scale-[0.98]"
              >
                <Globe className="h-4 w-4" />
                {LANDING_ACTION_LABELS.openWeb}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mt-3 text-[11px] text-white/30">{LANDING_TEXT.footnote}</p>
        </section>

        <section className="mt-12 grid gap-3 sm:grid-cols-2">
          {LANDING_FEATURES.map((feature) => (
            <article
              key={feature.id}
              className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-5"
            >
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#c6a667]/12 text-[#c6a667]">
                {FEATURE_ICONS[feature.id]}
              </div>
              <h2 className="font-heading text-base font-semibold text-white">{feature.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-white/45">{feature.description}</p>
            </article>
          ))}
        </section>

        <section className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-white/35">
          {['Bez reklama', 'Podaci na uređaju ili u tvom cloudu', 'Free plan zauvek'].map((line) => (
            <span key={line} className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-[#c6a667]" />
              {line}
            </span>
          ))}
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-5 text-[11px] text-white/35">
        <span>
          © {new Date().getFullYear()} {BRAND.name} · {BRAND.tagline}
        </span>
        <a
          href={privacyUrl(native)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-white/50 transition hover:text-[#c6a667]"
        >
          {LANDING_TEXT.privacyLink}
        </a>
      </footer>
    </div>
  );
};
