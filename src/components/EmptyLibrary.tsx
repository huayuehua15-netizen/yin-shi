import { CheckCircle2, Languages, Upload } from 'lucide-react';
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
    <div
      data-testid="empty-library"
      className="min-h-screen flex flex-col bg-slate-50 text-slate-900"
    >
      <header className="h-16 shrink-0 px-4 sm:px-6 flex items-center justify-between border-b border-slate-200 bg-white">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900">
          {t.brandName}
        </span>
        <button
          type="button"
          onClick={onToggleLocale}
          aria-label={t.switchLangAria}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs sm:text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Languages className="w-4 h-4 text-slate-500 shrink-0" />
          <span>{t.langButtonLabel}</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12">
        <div className="w-full max-w-xl">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white grid place-items-center">
            <Upload className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="mt-6 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 text-balance">
            {t.emptyLibraryTitle}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">{t.emptyLibraryBody}</p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-medium hover:bg-blue-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            {t.emptyLibraryCta}
          </button>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">{t.emptyLibraryFootnote}</p>

          <ul className="mt-8 space-y-2.5 border-t border-slate-200 pt-6">
            {[t.emptyFeatureTranscript, t.emptyFeatureTimeline, t.emptyFeatureCoaching].map(
              (feature) => (
                <li key={feature} className="flex items-start gap-2 text-xs text-slate-600">
                  <CheckCircle2
                    className="w-3.5 h-3.5 mt-px shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{feature}</span>
                </li>
              )
            )}
          </ul>
        </div>
      </main>
    </div>
  );
}
