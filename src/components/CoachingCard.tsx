import { AlertTriangle, Check, CheckCircle2, Loader2, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { getTranslations, type Locale } from '../i18n/translations';
import type { CoachChatMessage, SalesCallRecord } from '../types/call';
import { formatTimestamp } from '../utils/callAnalytics';

interface CoachingCardProps {
  call: SalesCallRecord;
  locale: Locale;
  onSeek: (timeSec: number) => void;
  onToggleNextStep: () => void;
}

export function CoachingCard({ call, locale, onSeek, onToggleNextStep }: CoachingCardProps) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<CoachChatMessage[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const t = getTranslations(locale);

  const askCoach = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isAsking) return;

    setChatError(null);
    const userMsg: CoachChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setIsAsking(true);

    try {
      const reply = await api.coachChat(call, trimmed, locale);

      const assistantMsg: CoachChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: reply,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to reach coaching assistant.');
    } finally {
      setIsAsking(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askCoach(question);
  };

  return (
    <section
      aria-label={t.coachingCardAria}
      data-testid="coaching-card-section"
      className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200"
    >
      {/* Header & Executive Summary */}
      <div className="p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
          <h2 className="font-display text-[15px] font-semibold text-slate-900">
            {t.coachingCardTitle}
          </h2>
          <span className="eyebrow text-slate-400">
            {call.methodology || 'General B2B'} · {t.coachingCardMetaSuffix}
          </span>
        </div>
        <p className="text-[13px] leading-[1.75] text-slate-600">{call.coaching.summary}</p>
      </div>

      {/* 3 Things Done Well */}
      <div className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          <h3 className="eyebrow text-slate-500">{t.thingsDoneWell}</h3>
        </div>

        <ol className="space-y-5">
          {call.coaching.strengths.slice(0, 3).map((item, idx) => (
            <li key={`strength-${idx}`} className="space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[13px] font-semibold text-slate-900 leading-snug">
                  <span className="font-mono text-[11px] font-normal text-slate-400 mr-2">
                    0{idx + 1}
                  </span>
                  {item.title}
                </p>
                <button
                  type="button"
                  onClick={() => onSeek(item.timestampSec)}
                  className="font-mono tabular-nums text-[11px] text-slate-400 hover:text-blue-700 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  {t.jump} {formatTimestamp(item.timestampSec)}
                </button>
              </div>
              <p className="text-[13px] text-slate-600 leading-relaxed">{item.detail}</p>
              <blockquote className="text-[12px] leading-relaxed text-slate-500 border-l border-slate-300 pl-3 italic">
                &ldquo;{item.evidenceQuote}&rdquo;
              </blockquote>
            </li>
          ))}
        </ol>
      </div>

      {/* 3 Missed Opportunities */}
      <div className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
          <h3 className="eyebrow text-slate-500">{t.missedOpportunities}</h3>
        </div>

        <ol className="space-y-5">
          {call.coaching.missedOpportunities.slice(0, 3).map((item, idx) => (
            <li key={`missed-${idx}`} className="space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[13px] font-semibold text-slate-900 leading-snug">
                  <span className="font-mono text-[11px] font-normal text-slate-400 mr-2">
                    0{idx + 1}
                  </span>
                  {item.title}
                </p>
                <button
                  type="button"
                  onClick={() => onSeek(item.timestampSec)}
                  className="font-mono tabular-nums text-[11px] text-slate-400 hover:text-blue-700 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  {t.jump} {formatTimestamp(item.timestampSec)}
                </button>
              </div>
              <p className="text-[13px] text-slate-600 leading-relaxed">{item.detail}</p>
              <blockquote className="text-[12px] leading-relaxed text-slate-500 border-l border-slate-300 pl-3 italic">
                &ldquo;{item.evidenceQuote}&rdquo;
              </blockquote>
            </li>
          ))}
        </ol>
      </div>

      {/* Recommended Next Step with persisted completion toggle */}
      <div className="p-5 bg-slate-50/70">
        <div className="flex items-center justify-between gap-3 mb-2">
          <h3 className="eyebrow text-slate-500">{t.recommendedNextStep}</h3>
          <button
            type="button"
            onClick={onToggleNextStep}
            aria-pressed={Boolean(call.coaching.nextStepCompleted)}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              call.coaching.nextStepCompleted
                ? 'text-emerald-700 bg-emerald-50'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Check className="w-3 h-3" />
            <span>{call.coaching.nextStepCompleted ? t.completed : t.markDone}</span>
          </button>
        </div>
        <p
          className={`text-[13px] leading-relaxed ${
            call.coaching.nextStepCompleted ? 'text-slate-400 line-through' : 'text-slate-800'
          }`}
        >
          {call.coaching.nextStepRecommendation}
        </p>
      </div>

      {/* Follow-up Coaching Q&A */}
      <div className="p-5 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="eyebrow text-slate-500">{t.followUpCoaching}</h3>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="text-[11px] text-slate-400 hover:text-slate-800"
            >
              {t.clearThread}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {t.quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isAsking}
              onClick={() => void askCoach(prompt)}
              className="text-left text-[11px] px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {messages.length > 0 && (
          <div className="space-y-2.5 max-h-56 overflow-y-auto pt-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`px-3 py-2.5 text-[12px] leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-slate-900 text-white ml-8 rounded-lg'
                    : 'bg-slate-50/80 text-slate-700 mr-2 rounded-lg'
                }`}
              >
                {msg.content}
              </div>
            ))}
          </div>
        )}

        {chatError && (
          <div
            role="alert"
            className="text-[12px] text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
          >
            {chatError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <label htmlFor="coach-question-input" className="sr-only">
            {t.askCoachAria}
          </label>
          <input
            id="coach-question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t.askCoachPlaceholder}
            className="flex-1 min-w-0 px-3 py-2 text-[13px] bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={!question.trim() || isAsking}
            aria-label={t.sendQuestionAria}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {isAsking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </section>
  );
}
