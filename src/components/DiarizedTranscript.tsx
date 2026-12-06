import { Bookmark, MessageSquarePlus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getTranslations, type Locale } from '../i18n/translations';
import type { SpeakerRole, TranscriptSegment } from '../types/call';
import {
  filterTranscriptSegments,
  findActiveSegmentAtTime,
  formatTimestamp,
} from '../utils/callAnalytics';

interface DiarizedTranscriptProps {
  segments: TranscriptSegment[];
  speakerARole: string;
  speakerBRole: string;
  currentTimeSec: number;
  locale: Locale;
  onSeek: (timeSec: number) => void;
  onToggleBookmark: (turnId: string) => void;
  onSaveCoachNote: (turnId: string, note: string) => void;
}

export function DiarizedTranscript({
  segments,
  speakerARole,
  speakerBRole,
  currentTimeSec,
  locale,
  onSeek,
  onToggleBookmark,
  onSaveCoachNote,
}: DiarizedTranscriptProps) {
  const [speakerFilter, setSpeakerFilter] = useState<'all' | SpeakerRole | 'bookmarked'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingNoteTurnId, setEditingNoteTurnId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const t = getTranslations(locale);

  const activeSegment = useMemo(
    () => findActiveSegmentAtTime(segments, currentTimeSec),
    [segments, currentTimeSec]
  );

  const filteredSegments = useMemo(
    () => filterTranscriptSegments(segments, speakerFilter, searchQuery),
    [segments, speakerFilter, searchQuery]
  );

  const bookmarkedCount = useMemo(() => segments.filter((s) => s.bookmarked).length, [segments]);

  const hasFilters = speakerFilter !== 'all' || searchQuery.trim().length > 0;

  const openNoteEditor = (seg: TranscriptSegment) => {
    setEditingNoteTurnId(seg.id);
    setDraftNote(seg.coachNote || '');
  };

  const submitNote = (turnId: string) => {
    onSaveCoachNote(turnId, draftNote);
    setEditingNoteTurnId(null);
    setDraftNote('');
  };

  return (
    <section
      aria-label={t.diarizedTranscriptAria}
      data-testid="diarized-transcript-section"
      className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden"
    >
      <div className="p-5 border-b border-slate-200 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-slate-900">
              {t.diarizedTranscriptTitle}
            </h2>
            <p className="mt-1 text-[11px] text-slate-500">
              {t.speakerA}: {speakerARole}
              <span className="text-slate-300" aria-hidden="true">
                {' '}
                /{' '}
              </span>
              {t.speakerB}: {speakerBRole}
            </p>
          </div>

          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {filteredSegments.length} {t.ofWord} {segments.length} {t.turnsCountSuffix}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div
            role="group"
            aria-label={t.filterSpeakerAria}
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md shrink-0 overflow-x-auto"
          >
            {(['all', 'Speaker A', 'Speaker B', 'bookmarked'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setSpeakerFilter(option)}
                aria-pressed={speakerFilter === option}
                className={`px-2.5 py-1.5 text-[11px] font-medium rounded-[5px] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  speakerFilter === option
                    ? 'bg-white text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {option === 'all'
                  ? t.allSpeakers
                  : option === 'bookmarked'
                    ? `${t.bookmarked} (${bookmarkedCount})`
                    : option === 'Speaker A'
                      ? t.speakerA
                      : t.speakerB}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-0">
            <label htmlFor="transcript-search" className="sr-only">
              {t.searchTranscriptAria}
            </label>
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="transcript-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchTranscriptPlaceholder}
              className="w-full pl-9 pr-8 py-1.5 text-[12px] bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.clearSearchAria}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-6 h-6 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
        {filteredSegments.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <p className="text-sm font-medium text-slate-800">{t.noTranscriptMatches}</p>
            <p className="text-xs text-slate-500">{t.noTranscriptMatchesHint}</p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSpeakerFilter('all');
                  setSearchQuery('');
                }}
                className="mt-1 inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t.resetFilters}
              </button>
            )}
          </div>
        ) : (
          filteredSegments.map((seg) => {
            const isActive = activeSegment?.id === seg.id;
            const isSpeakerA = seg.speaker === 'Speaker A';
            const isEditingNote = editingNoteTurnId === seg.id;

            return (
              <div
                key={seg.id}
                data-active-segment={isActive ? 'true' : 'false'}
                className={`group border-l-2 pl-[18px] pr-5 py-4 transition-colors ${
                  isActive
                    ? 'border-blue-600 bg-blue-50/40'
                    : 'border-transparent hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <div className="flex items-center gap-2 text-[11px] min-w-0">
                    <span
                      className={`font-semibold uppercase tracking-[0.08em] whitespace-nowrap ${
                        isSpeakerA ? 'text-blue-700' : 'text-emerald-700'
                      }`}
                    >
                      {isSpeakerA ? t.speakerA : t.speakerB}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <span className="text-slate-500 truncate">{seg.speakerLabel}</span>
                    {seg.topicTag && (
                      <>
                        <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                          /
                        </span>
                        <span className="text-slate-400 hidden sm:inline truncate">
                          {seg.topicTag}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(seg.id)}
                      aria-label={
                        seg.bookmarked
                          ? `${t.removeBookmarkAria} ${formatTimestamp(seg.startSec)}`
                          : `${t.bookmarkTurnAria} ${formatTimestamp(seg.startSec)}`
                      }
                      aria-pressed={Boolean(seg.bookmarked)}
                      className={`inline-flex items-center justify-center w-7 h-7 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        seg.bookmarked
                          ? 'text-blue-700 bg-blue-50'
                          : 'text-slate-400 opacity-70 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${seg.bookmarked ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => openNoteEditor(seg)}
                      aria-label={`${t.addCoachNoteAria} ${formatTimestamp(seg.startSec)}`}
                      className="inline-flex items-center justify-center w-7 h-7 rounded text-slate-400 opacity-70 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSeek(seg.startSec)}
                      aria-label={`${t.jumpToAria} ${formatTimestamp(seg.startSec)}`}
                      className={`font-mono tabular-nums text-[11px] px-1 py-0.5 rounded transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isActive
                          ? 'text-blue-700 font-medium'
                          : 'text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      {formatTimestamp(seg.startSec)}
                    </button>
                  </div>
                </div>

                <p className="text-[13.5px] leading-[1.75] text-slate-800">{seg.text}</p>

                {seg.coachNote && !isEditingNote && (
                  <div className="mt-2.5 px-3 py-1.5 rounded-r-md bg-amber-50/60 border-l-2 border-amber-400 text-[12px] text-slate-700 flex items-start justify-between gap-2">
                    <div>
                      <span className="font-semibold text-amber-800 mr-1">{t.coachNotePrefix}</span>
                      <span>{seg.coachNote}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openNoteEditor(seg)}
                      className="text-amber-800 hover:text-amber-950 hover:underline shrink-0"
                    >
                      {t.edit}
                    </button>
                  </div>
                )}

                {isEditingNote && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <label htmlFor={`note-input-${seg.id}`} className="sr-only">
                      {t.coachNoteForPrefix} {formatTimestamp(seg.startSec)}
                    </label>
                    <input
                      id={`note-input-${seg.id}`}
                      type="text"
                      value={draftNote}
                      onChange={(e) => setDraftNote(e.target.value)}
                      placeholder={t.coachNotePlaceholder}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-[12px] bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => submitNote(seg.id)}
                      className="px-2.5 py-1.5 rounded-md bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800"
                    >
                      {t.save}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingNoteTurnId(null)}
                      className="px-2 py-1.5 rounded-md text-[11px] text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                    >
                      {t.cancel}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
