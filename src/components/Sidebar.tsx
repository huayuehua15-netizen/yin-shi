import { BarChart3, FileText, Keyboard, Mic, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getTranslations, type Locale } from '../i18n/translations';
import type { SalesCallRecord } from '../types/call';
import { formatDurationLabel } from '../utils/callAnalytics';

interface SidebarProps {
  calls: SalesCallRecord[];
  activeCallId: string;
  activeView: 'call' | 'overview';
  locale: Locale;
  onChangeView: (view: 'call' | 'overview') => void;
  onSelectCall: (callId: string) => void;
  onOpenUploadModal: (initialMode: 'upload' | 'record' | 'transcript') => void;
  onDeleteCall: (callId: string) => void;
  onOpenShortcuts: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  calls,
  activeCallId,
  activeView,
  locale,
  onChangeView,
  onSelectCall,
  onOpenUploadModal,
  onDeleteCall,
  onOpenShortcuts,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [libraryQuery, setLibraryQuery] = useState('');
  const t = getTranslations(locale);
  const showSearch = calls.length > 2;

  // The search box disappears in a tiny library; an invisible active filter
  // would hide rows with no way to clear it.
  useEffect(() => {
    if (!showSearch) setLibraryQuery('');
  }, [showSearch]);

  const visibleCalls = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    if (!q) return calls;
    return calls.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.accountName.toLowerCase().includes(q) ||
        (c.methodology ? c.methodology.toLowerCase().includes(q) : false)
    );
  }, [calls, libraryQuery]);

  const sidebarBody = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      <div className="flex items-center justify-between px-5 h-16">
        <span className="inline-flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-[3px] bg-blue-500" aria-hidden="true" />
          <span className="font-display text-[17px] font-semibold tracking-[-0.03em] text-white">
            {t.brandName}
          </span>
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={t.closeNavAria}
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Workspace view switcher */}
      <div className="px-4 pt-2 pb-4">
        <div
          role="group"
          aria-label={t.workspaceViewAria}
          className="grid grid-cols-2 gap-0.5 p-1 bg-white/5 rounded-lg"
        >
          <button
            type="button"
            onClick={() => {
              onChangeView('call');
              onCloseMobile();
            }}
            aria-pressed={activeView === 'call'}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-[6px] transition-colors whitespace-nowrap ${
              activeView === 'call' ? 'bg-white text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>{t.callDetail}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeView('overview');
              onCloseMobile();
            }}
            aria-pressed={activeView === 'overview'}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-[6px] transition-colors whitespace-nowrap ${
              activeView === 'overview'
                ? 'bg-white text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            <span>{t.overview}</span>
          </button>
        </div>
      </div>

      <div className="px-4 pb-5 space-y-2">
        <button
          type="button"
          onClick={() => {
            onOpenUploadModal('upload');
            onCloseMobile();
          }}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-slate-950 text-[13px] font-semibold hover:bg-slate-100 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          <Upload className="w-4 h-4 shrink-0" />
          <span>{t.uploadAudio}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenUploadModal('record');
            onCloseMobile();
          }}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-white/15 text-slate-200 text-[13px] font-medium hover:bg-white/5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <Mic className="w-4 h-4 shrink-0 text-blue-300" />
          <span>{t.recordMicrophone}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <div className="flex items-center justify-between px-2 mb-2.5">
          <h2 className="eyebrow text-slate-500">
            {t.callLibrary} <span className="font-mono tabular-nums">({calls.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => onOpenUploadModal('transcript')}
            aria-label={t.addNewCallAria}
            className="inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-500 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {showSearch && (
          <div className="relative px-1 mb-2.5">
            <label htmlFor="sidebar-call-search" className="sr-only">
              {t.filterCallLibraryLabel}
            </label>
            <Search
              className="w-3.5 h-3.5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="sidebar-call-search"
              type="text"
              value={libraryQuery}
              onChange={(e) => setLibraryQuery(e.target.value)}
              placeholder={t.filterCallsPlaceholder}
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white/5 border border-white/10 rounded-md text-white placeholder:text-slate-500 focus:outline-none focus:bg-white/10 focus:ring-1 focus:ring-blue-400"
            />
            {libraryQuery && (
              <button
                type="button"
                onClick={() => setLibraryQuery('')}
                aria-label={t.clearSearchAria}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-5 h-5 rounded text-slate-500 hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        <nav aria-label={t.salesCallLibraryAria} className="space-y-0.5">
          {visibleCalls.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-500 text-center">{t.noMatchingCalls}</p>
          ) : (
            visibleCalls.map((call) => {
              const isActive = activeView === 'call' && call.id === activeCallId;
              return (
                <div
                  key={call.id}
                  className={`group relative rounded-lg transition-colors ${
                    isActive ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2.5 bottom-2.5 w-0.5 rounded-full bg-blue-400"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCall(call.id);
                      onChangeView('call');
                      onCloseMobile();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    title={`${call.title} · ${call.accountName} · ${call.callDate}`}
                    className="w-full text-left pl-3 pr-9 py-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    <div
                      className={`text-[13px] font-medium leading-snug line-clamp-2 ${
                        isActive ? 'text-white' : 'text-slate-200'
                      }`}
                    >
                      {call.title}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="truncate">{call.accountName}</span>
                      <span className="text-slate-600 shrink-0" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {formatDurationLabel(call.durationSec)}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCall(call.id);
                    }}
                    aria-label={`${t.deleteCallAria} ${call.title}`}
                    className="opacity-0 group-hover:opacity-100 max-lg:opacity-100 focus-visible:opacity-100 absolute right-2 top-2.5 inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-500 hover:text-red-300 hover:bg-red-500/10 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </nav>
      </div>

      <div className="px-3 py-3 border-t border-white/10">
        <button
          type="button"
          onClick={() => {
            onOpenShortcuts();
            onCloseMobile();
          }}
          className="w-full inline-flex items-center justify-between px-2.5 py-2 rounded-md text-[11px] font-medium text-slate-400 hover:bg-white/5 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <span className="inline-flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-slate-500" aria-hidden="true" />
            {t.shortcutsHint}
          </span>
          <kbd className="inline-flex items-center px-1.5 py-0.5 rounded border border-white/15 bg-white/5 font-mono text-[10px] text-slate-400">
            ?
          </kbd>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-68 shrink-0 h-screen sticky top-0">{sidebarBody}</aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label={t.closeBackdropAria}
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/60"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-slate-950">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
