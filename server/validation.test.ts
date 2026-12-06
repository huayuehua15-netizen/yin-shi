import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateBase64Bytes,
  MAX_RAW_TRANSCRIPT_LENGTH,
  MAX_SPEAKER_ROLE_LENGTH,
  MAX_TRANSCRIPT_TURNS,
  normalizeAnalyzeFields,
  validateCoachChatPayload,
} from './validation';

const validCall = {
  id: 'call-1',
  title: 'Q4 Renewal',
  accountName: 'Acme',
  callDate: 'Dec 1, 2026',
  durationSec: 300,
  speakerARole: 'AE',
  speakerBRole: 'VP Ops',
  transcript: [
    {
      id: 't1',
      speaker: 'Speaker A',
      speakerLabel: 'AE',
      startSec: 0,
      endSec: 5,
      text: 'Thanks for joining.',
      sentimentScore: 0.2,
    },
    {
      id: 't2',
      speaker: 'Speaker B',
      speakerLabel: 'VP Ops',
      startSec: 5,
      endSec: 12,
      text: 'Happy to be here.',
      sentimentScore: 0.6,
    },
  ],
  sentimentTimeline: [{ timeSec: 0, engagement: 60, prospectSentiment: 55, repEnergy: 70 }],
  coaching: {
    summary: 'Solid discovery call.',
    strengths: [],
    missedOpportunities: [],
    nextStepRecommendation: 'Send the security questionnaire.',
  },
};

test('normalizeAnalyzeFields drops non-positive, non-finite and absurd durations', () => {
  const cases: Array<[unknown, number | undefined]> = [
    [-5, undefined],
    [0, undefined],
    ['0', undefined],
    ['abc', undefined],
    [Infinity, undefined],
    [86_401, undefined],
    [245.6, 246],
  ];
  for (const [input, expected] of cases) {
    const result = normalizeAnalyzeFields({ durationSec: input }, 'Fallback');
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.value.durationHintSec, expected, `input ${String(input)}`);
  }
});

test('normalizeAnalyzeFields trims and caps client strings', () => {
  const result = normalizeAnalyzeFields(
    {
      title: `   ${'x'.repeat(400)}   `,
      accountName: '  Acme  ',
      speakerARole: 'r'.repeat(200),
      speakerBRole: '',
      rawTranscript: '  hello  ',
    },
    'Fallback'
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.title.length, 200);
  assert.equal(result.value.accountName, 'Acme');
  assert.equal(result.value.speakerARole.length, MAX_SPEAKER_ROLE_LENGTH);
  assert.equal(result.value.speakerBRole, 'Prospect');
  assert.equal(result.value.rawTranscript, 'hello');
});

test('normalizeAnalyzeFields rejects an oversized transcript with 413', () => {
  const result = normalizeAnalyzeFields(
    { rawTranscript: 'a'.repeat(MAX_RAW_TRANSCRIPT_LENGTH + 1) },
    'Fallback'
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 413);
    assert.match(result.error, /character limit/);
  }
});

test('estimateBase64Bytes matches Buffer.byteLength for padded and raw payloads', () => {
  for (const sample of ['', 'A', 'AA', 'AAA', 'AAAA', 'hello world', 'x'.repeat(1001)]) {
    const encoded = Buffer.from(sample).toString('base64');
    assert.equal(estimateBase64Bytes(encoded), Buffer.byteLength(sample), sample.slice(0, 12));
  }
});

test('validateCoachChatPayload accepts a full call and normalises speakers', () => {
  const result = validateCoachChatPayload({
    call: { ...validCall, transcript: [{ ...validCall.transcript[0], id: undefined }] },
    question: '  What should I have asked?  ',
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.question, 'What should I have asked?');
  assert.equal(result.value.call.transcript[0].speaker, 'Speaker A');
  assert.equal(result.value.call.transcript[0].id, 'turn-0');
  assert.equal(result.value.call.sourceType, 'transcript');
});

test('validateCoachChatPayload rejects malformed client payloads instead of throwing', () => {
  const missingQuestion = validateCoachChatPayload({ call: validCall });
  assert.equal(missingQuestion.ok, false);
  if (!missingQuestion.ok) assert.equal(missingQuestion.status, 400);

  const noTranscript = validateCoachChatPayload({
    call: { ...validCall, transcript: 'not-an-array' },
    question: 'Why?',
  });
  assert.equal(noTranscript.ok, false);
  if (!noTranscript.ok) assert.equal(noTranscript.status, 400);

  const badTurn = validateCoachChatPayload({
    call: { ...validCall, transcript: [{ ...validCall.transcript[0], text: '' }] },
    question: 'Why?',
  });
  assert.equal(badTurn.ok, false);
  if (!badTurn.ok) assert.match(badTurn.error, /no text/);

  const badTimestamp = validateCoachChatPayload({
    call: { ...validCall, transcript: [{ ...validCall.transcript[0], startSec: 'soon' }] },
    question: 'Why?',
  });
  assert.equal(badTimestamp.ok, false);
  if (!badTimestamp.ok) assert.match(badTimestamp.error, /invalid timestamps/);

  const noCoaching = validateCoachChatPayload({
    call: { ...validCall, coaching: null },
    question: 'Why?',
  });
  assert.equal(noCoaching.ok, false);
  if (!noCoaching.ok) assert.match(noCoaching.error, /coaching card/);

  const longQuestion = validateCoachChatPayload({ call: validCall, question: 'q'.repeat(2001) });
  assert.equal(longQuestion.ok, false);
  if (!longQuestion.ok) assert.equal(longQuestion.status, 400);
});

test('validateCoachChatPayload caps transcript length', () => {
  const turn = validCall.transcript[0];
  const result = validateCoachChatPayload({
    call: {
      ...validCall,
      transcript: Array.from({ length: MAX_TRANSCRIPT_TURNS + 1 }, (_, index) => ({
        ...turn,
        id: `t${index}`,
      })),
    },
    question: 'Why?',
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 413);
});
