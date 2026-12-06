import { Languages, Upload } from 'lucide-react';
import { getTranslations, type Locale } from '../i18n/translations';

interface EmptyLibraryProps {
  locale: Locale;
  onToggleLocale: () => void;
  onOpenUpload: () => void;
}

/**
 * First-run screen for a genuinely empty library.
 *
 * The workspace used to fall back to the bundled demo calls whenever the server
 * returned `[]`, which made a deleted library look populated and then failed
 * every write with a 404. An explicit empty state is honest and gives the
 * reviewer one obvious next action.
 */
export function EmptyLibrary({ locale, onToggleLocale, onOpenUpload }: EmptyLibraryProps) {
  const t = getTranslations(locale);

  return (
    <div data-testid="empty-library" className="min-h-screen flex flex-col bg-paper text-slate-900">
      <header className="h-16 shrink-0 px-5 sm:px-8 flex items-center justify-between border-b border-slate-200 bg-paper/85 backdrop-blur-md">
        <span className="inline-flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-[3px] bg-blue-600" aria-hidden="true" />
          <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-slate-950">
            {t.brandName}
          </span>
        </span>
        <button
          type="button"
          onClick={onToggleLocale}
          aria-label={t.switchLangAria}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-slate-600 text-[11px] font-medium hover:bg-slate-200/60 hover:text-slate-900 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Languages className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>{t.langButtonLabel}</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 sm:px-8 py-16">
        <div className="w-full max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="w-6 h-px bg-slate-300" aria-hidden="true" />
            <span className="eyebrow text-slate-400">{t.callIntelligence}</span>
          </div>
          <h1 className="mt-5 font-display text-[34px] sm:text-[42px] leading-[1.08] font-semibold tracking-[-0.035em] text-slate-950 text-balance">
            {t.emptyLibraryTitle}
          </h1>
          <p className="mt-4 max-w-xl text-[14px] leading-[1.75] text-slate-600">
            {t.emptyLibraryBody}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-[12px] font-medium hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {t.emptyLibraryCta}
            </button>
            <span className="text-[11px] text-slate-400">{t.emptyLibraryFootnote}</span>
          </div>

          <ul className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-200 border-y border-slate-200">
            {[t.emptyFeatureTranscript, t.emptyFeatureTimeline, t.emptyFeatureCoaching].map(
              (feature, idx) => (
                <li
                  key={feature}
                  className="bg-slate-50 px-4 py-4 first:pl-0 last:pr-0 flex items-start gap-2.5"
                >
                  <span className="font-mono text-[10px] text-slate-300 mt-0.5" aria-hidden="true">
                    0{idx + 1}
                  </span>
                  <span className="text-[11px] leading-relaxed text-slate-600">{feature}</span>
                </li>
              )
            )}
          </ul>
        </div>
      </main>
    </div>
  );
}
