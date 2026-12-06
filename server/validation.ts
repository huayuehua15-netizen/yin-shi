import type { SalesCallRecord, TranscriptSegment } from '../src/types/call';

export const MAX_QUESTION_LENGTH = 2000;
export const MAX_TRANSCRIPT_TURNS = 500;
export const MAX_TITLE_LENGTH = 200;
export const MAX_SPEAKER_ROLE_LENGTH = 80;
export const MAX_RAW_TRANSCRIPT_LENGTH = 200_000;
export const MAX_TURN_TEXT_LENGTH = 4000;
export const MAX_COACH_NOTE_LENGTH = 1000;

export type ValidationResult<T> =
  { ok: true; value: T } | { ok: false; status: number; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function trimmedString(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() : null;
}

function finiteNumber(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Normalises the free-form fields of an ingest request: trims and caps the
 * strings a client can send, and drops nonsense durations instead of letting a
 * negative or infinite hint reach the analysis metadata.
 */
export interface AnalyzeFields {
  title: string;
  accountName: string;
  speakerARole: string;
  speakerBRole: string;
  durationHintSec?: number;
  rawTranscript: string;
}

export function normalizeAnalyzeFields(
  body: unknown,
  fallbackTitle: string
): ValidationResult<AnalyzeFields> {
  const input = isRecord(body) ? body : {};
  const rawTranscript = typeof input.rawTranscript === 'string' ? input.rawTranscript : '';

  if (rawTranscript.length > MAX_RAW_TRANSCRIPT_LENGTH) {
    return {
      ok: false,
      status: 413,
      error: `Transcript text exceeds the ${Math.round(MAX_RAW_TRANSCRIPT_LENGTH / 1000)}k character limit.`,
    };
  }

  const title = trimmedString(input.title) || fallbackTitle || 'Uploaded Sales Call';
  const accountName = trimmedString(input.accountName) || 'Prospect Account';
  const speakerARole = (trimmedString(input.speakerARole) || 'Sales Rep').slice(
    0,
    MAX_SPEAKER_ROLE_LENGTH
  );
  const speakerBRole = (trimmedString(input.speakerBRole) || 'Prospect').slice(
    0,
    MAX_SPEAKER_ROLE_LENGTH
  );

  const duration = finiteNumber(input.durationSec);
  const durationHintSec =
    duration !== null && duration > 0 && duration <= 86_400 ? Math.round(duration) : undefined;

  return {
    ok: true,
    value: {
      title: title.slice(0, MAX_TITLE_LENGTH),
      accountName: accountName.slice(0, MAX_TITLE_LENGTH),
      speakerARole,
      speakerBRole,
      durationHintSec,
      rawTranscript: rawTranscript.trim(),
    },
  };
}

/** Decoded byte length of a base64 payload, without allocating the Buffer. */
export function estimateBase64Bytes(value: string): number {
  const clean = value.replace(/\s/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

/** Validates the call context a client attaches to a coaching question. */
function validateTranscript(raw: unknown): ValidationResult<TranscriptSegment[]> {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ok: false, status: 400, error: 'Call context is missing its transcript turns.' };
  }
  if (raw.length > MAX_TRANSCRIPT_TURNS) {
    return {
      ok: false,
      status: 413,
      error: `Call context exceeds ${MAX_TRANSCRIPT_TURNS} transcript turns.`,
    };
  }

  const segments: TranscriptSegment[] = [];
  for (const [index, turn] of raw.entries()) {
    if (!isRecord(turn)) {
      return { ok: false, status: 400, error: `Transcript turn ${index} is not an object.` };
    }
    const text = typeof turn.text === 'string' ? turn.text.trim() : '';
    if (!text) {
      return { ok: false, status: 400, error: `Transcript turn ${index} has no text.` };
    }
    const startSec = finiteNumber(turn.startSec);
    const endSec = finiteNumber(turn.endSec);
    if (startSec === null || endSec === null) {
      return {
        ok: false,
        status: 400,
        error: `Transcript turn ${index} has invalid timestamps.`,
      };
    }
    const speaker = turn.speaker === 'Speaker B' ? 'Speaker B' : 'Speaker A';
    segments.push({
      id: typeof turn.id === 'string' && turn.id ? turn.id : `turn-${index}`,
      speaker,
      speakerLabel:
        (typeof turn.speakerLabel === 'string' && turn.speakerLabel.trim()) ||
        (speaker === 'Speaker A' ? 'Sales Rep' : 'Prospect'),
      startSec,
      endSec,
      text: text.slice(0, MAX_TURN_TEXT_LENGTH),
      sentimentScore: finiteNumber(turn.sentimentScore) ?? 0,
      topicTag: typeof turn.topicTag === 'string' ? turn.topicTag : undefined,
      bookmarked: turn.bookmarked === true,
      coachNote: typeof turn.coachNote === 'string' ? turn.coachNote : undefined,
    });
  }
  return { ok: true, value: segments };
}

export function validateCoachChatPayload(
  body: unknown
): ValidationResult<{ call: SalesCallRecord; question: string }> {
  if (!isRecord(body)) {
    return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
  }
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (!question) {
    return { ok: false, status: 400, error: 'Coaching question is required.' };
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Coaching question exceeds ${MAX_QUESTION_LENGTH} characters.`,
    };
  }
  if (!isRecord(body.call)) {
    return { ok: false, status: 400, error: 'Call context is required.' };
  }

  const raw = body.call;
  const transcript = validateTranscript(raw.transcript);
  if (!transcript.ok) {
    return transcript;
  }
  if (!isRecord(raw.coaching)) {
    return { ok: false, status: 400, error: 'Call context is missing its coaching card.' };
  }
  if (typeof raw.coaching.summary !== 'string') {
    return { ok: false, status: 400, error: 'Call context is missing its coaching summary.' };
  }

  const call: SalesCallRecord = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : 'client-call',
    title: (typeof raw.title === 'string' && raw.title) || 'Untitled call',
    accountName: (typeof raw.accountName === 'string' && raw.accountName) || 'Prospect Account',
    callDate: typeof raw.callDate === 'string' ? raw.callDate : '',
    durationSec: Math.max(0, finiteNumber(raw.durationSec) ?? 0),
    speakerARole: (typeof raw.speakerARole === 'string' && raw.speakerARole) || 'Sales Rep',
    speakerBRole: (typeof raw.speakerBRole === 'string' && raw.speakerBRole) || 'Prospect',
    methodology: raw.methodology as SalesCallRecord['methodology'],
    callStage: raw.callStage as SalesCallRecord['callStage'],
    audioUrl: typeof raw.audioUrl === 'string' ? raw.audioUrl : undefined,
    rawTranscript: typeof raw.rawTranscript === 'string' ? raw.rawTranscript : undefined,
    transcript: transcript.value,
    sentimentTimeline: Array.isArray(raw.sentimentTimeline)
      ? (raw.sentimentTimeline.filter(isRecord) as unknown as SalesCallRecord['sentimentTimeline'])
      : [],
    coaching: {
      summary: raw.coaching.summary as string,
      strengths: Array.isArray(raw.coaching.strengths)
        ? (raw.coaching.strengths.filter(
            isRecord
          ) as unknown as SalesCallRecord['coaching']['strengths'])
        : [],
      missedOpportunities: Array.isArray(raw.coaching.missedOpportunities)
        ? (raw.coaching.missedOpportunities.filter(
            isRecord
          ) as unknown as SalesCallRecord['coaching']['missedOpportunities'])
        : [],
      nextStepRecommendation:
        typeof raw.coaching.nextStepRecommendation === 'string'
          ? raw.coaching.nextStepRecommendation
          : '',
      nextStepCompleted: raw.coaching.nextStepCompleted === true,
    },
    sourceType: 'transcript',
  };

  return { ok: true, value: { call, question } };
}
