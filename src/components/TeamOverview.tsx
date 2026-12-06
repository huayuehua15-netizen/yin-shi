import { ArrowUpRight, CheckCircle2, Circle } from 'lucide-react';
import { useMemo } from 'react';
import { getTranslations, type Locale } from '../i18n/translations';
import type { SalesCallRecord } from '../types/call';
import {
  computeConversationMetrics,
  computeEngagementSummary,
  computeLibraryOverview,
  computeTalkRatio,
  formatDurationLabel,
} from '../utils/callAnalytics';

interface TeamOverviewProps {
  calls: SalesCallRecord[];
  locale: Locale;
  onSelectCall: (callId: string) => void;
  onOpenUpload: () => void;
}

export function TeamOverview({ calls, locale, onSelectCall, onOpenUpload }: TeamOverviewProps) {
  const overview = useMemo(() => computeLibraryOverview(calls), [calls]);
  const t = getTranslations(locale);

  return (
    <div className="space-y-6" data-testid="team-overview-section">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="eyebrow text-slate-400">{t.teamOverview}</span>
          <h1 className="mt-1.5 font-display text-[28px] sm:text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] text-slate-950">
            {t.teamOverviewTitle}
          </h1>
          <p className="mt-1.5 text-[13px] text-slate-500">{t.teamOverviewSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-slate-900 text-white text-[12px] font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          {t.analyzeAnotherCall}
        </button>
      </div>

      {/* Deterministic Aggregate Summary Strip */}
      <div className="border-y border-slate-200 grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
        <div className="py-5 lg:pr-6">
          <div className="eyebrow text-slate-400">{t.callsAnalyzed}</div>
          <div className="mt-2 font-mono tabular-nums text-[28px] leading-none font-medium text-slate-950">
            {overview.totalCalls}
          </div>
          <div className="mt-2 text-[11px] text-slate-400 font-mono tabular-nums">
            {formatDurationLabel(overview.totalDurationSec)} {t.totalSuffix}
          </div>
        </div>

        <div className="py-5 lg:px-6">
          <div className="eyebrow text-slate-400">{t.avgRepTalkRatio}</div>
          <div className="mt-2 font-mono tabular-nums text-[28px] leading-none font-medium text-slate-950">
            {overview.avgRepTalkPercent}%
          </div>
          <div className="mt-2 text-[11px] text-slate-400">{t.targetTalkBalance}</div>
        </div>

        <div className="py-5 lg:px-6">
          <div className="eyebrow text-slate-400">{t.avgEngagement}</div>
          <div className="mt-2 font-mono tabular-nums text-[28px] leading-none font-medium text-blue-700">
            {overview.avgEngagement}%
          </div>
          <div className="mt-2 text-[11px] text-slate-400">{t.acrossAllSegments}</div>
        </div>

        <div className="py-5 lg:px-6">
          <div className="eyebrow text-slate-400">{t.avgProspectSentiment}</div>
          <div className="mt-2 font-mono tabular-nums text-[28px] leading-none font-medium text-emerald-700">
            {overview.avgProspectSentiment}%
          </div>
          <div className="mt-2 text-[11px] text-slate-400">{t.positiveToneIndex}</div>
        </div>

        <div className="py-5 col-span-2 lg:col-span-1 lg:pl-6">
          <div className="eyebrow text-slate-400">{t.repQuestionsLogged}</div>
          <div className="mt-2 font-mono tabular-nums text-[28px] leading-none font-medium text-slate-950">
            {overview.totalRepQuestions}
          </div>
          <div className="mt-2 text-[11px] text-slate-400">{t.openClarifyingPrompts}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* High-Density Call Comparison Table */}
        <section
          aria-label={t.callComparisonAria}
          className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[15px] font-semibold text-slate-900">
              {t.callBreakdownLedger}
            </h2>
            <span className="text-[11px] text-slate-400">{t.clickRowHint}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] uppercase tracking-[0.1em] font-semibold text-slate-400">
                  <th className="py-2.5 px-4 font-semibold">{t.colCallAccount}</th>
                  <th className="py-2.5 px-3 font-semibold">{t.colFramework}</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                    {t.colDuration}
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                    {t.colRepTalk}
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                    {t.colEngagement}
                  </th>
                  <th className="py-2.5 px-4 text-right font-semibold whitespace-nowrap">
                    {t.colQuestions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {calls.map((call) => {
                  const ratio = computeTalkRatio(call.transcript);
                  const eng = computeEngagementSummary(call.sentimentTimeline);
                  const metrics = computeConversationMetrics(call.transcript);

                  return (
                    <tr key={call.id} className="hover:bg-slate-50/70 transition-colors group">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectCall(call.id)}
                          className="text-left focus-visible:outline-none focus-visible:underline"
                        >
                          <div className="text-[13px] font-medium text-slate-900 group-hover:text-blue-700 inline-flex items-center gap-1">
                            <span>{call.title}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {call.accountName} / {call.callDate}
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-500 whitespace-nowrap">
                        {call.methodology || 'General B2B'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[11px] text-slate-600 whitespace-nowrap">
                        {formatDurationLabel(call.durationSec)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[11px] text-slate-600">
                        {ratio.speakerAPercent}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[11px] font-medium text-blue-700">
                        {eng.averageEngagement}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[11px] text-slate-600">
                        {metrics.repQuestionsCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Action tracker: the coaching card promises a next step, this panel
            shows whether it was actually closed out. */}
        <section
          aria-label={t.nextStepTracker}
          data-testid="next-step-tracker-section"
          className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5"
        >
          <h2 className="font-display text-[15px] font-semibold text-slate-900">
            {t.nextStepTracker}
          </h2>
          <p className="mt-1 text-[11px] text-slate-400 mb-5">{t.nextStepTrackerSubtitle}</p>

          {calls.length === 0 ? (
            <p className="text-[13px] text-slate-500">{t.noNextSteps}</p>
          ) : (
            <ul className="space-y-4">
              {calls.map((call) => {
                const done = call.coaching.nextStepCompleted;
                return (
                  <li key={call.id} className="flex items-start gap-2.5">
                    <span
                      className={`mt-0.5 shrink-0 ${done ? 'text-emerald-600' : 'text-slate-300'}`}
                      aria-hidden="true"
                    >
                      {done ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-slate-900 truncate">
                          {call.accountName}
                        </span>
                        <span
                          className={`shrink-0 text-[9px] font-semibold uppercase tracking-[0.12em] ${
                            done ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {done ? t.nextStepDone : t.nextStepOpen}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-500 line-clamp-2">
                        {call.coaching.nextStepRecommendation}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
