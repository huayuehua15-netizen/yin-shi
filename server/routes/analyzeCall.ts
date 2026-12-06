import { randomUUID } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { getStore } from '../store';
import {
  getProviderCapabilities,
  hasAudioTranscriptionBackend,
  hasValidGeminiKey,
  MAX_UPLOAD_BYTES,
  resolveAudioMimeType,
  resolveCallStage,
  resolveMethodology,
} from '../config';
import { sendError } from '../http';
import { estimateBase64Bytes, normalizeAnalyzeFields } from '../validation';
import { analyzeTranscriptLocally } from '../localAnalyzer';
import { withLocalFallback } from '../analysis/fallback';
import {
  analyzeTranscriptWithGemini,
  getGeminiClient,
  transcribeWithGemini,
} from '../analysis/gemini';
import {
  analyzeTranscriptWithOpenAiCompatible,
  transcribeWithOpenAiCompatible,
} from '../analysis/openai';
import type { AnalysisMeta, AnalysisResult } from '../analysis/types';
import type { LlmProviderMode, SalesCallRecord } from '../../src/types/call';
import type { MultipartUpload } from './upload';

/**
 * Routes an analysis request to the selected provider. When that provider is
 * temporarily unavailable (503 / UNAVAILABLE), the deterministic local engine
 * answers instead of failing the request.
 */
function runAnalysis(
  provider: LlmProviderMode,
  rawTranscript: string,
  meta: AnalysisMeta
): Promise<AnalysisResult> {
  const local = () => analyzeTranscriptLocally(rawTranscript, meta);
  if (provider === 'local') {
    return Promise.resolve(local());
  }
  if (provider === 'openai-compatible') {
    return withLocalFallback(
      () => analyzeTranscriptWithOpenAiCompatible(rawTranscript, meta),
      local
    );
  }
  return withLocalFallback(
    () => analyzeTranscriptWithGemini(getGeminiClient(), rawTranscript, meta),
    local
  );
}

export function registerAnalyzeCallRoute(app: Express, upload: MultipartUpload): void {
  const store = getStore();

  // Full sales call ingestion & coaching intelligence pipeline (Gemini, Ollama/OpenAI, or Zero-Key Local Engine)
  app.post('/api/analyze-call', upload.single('audio'), async (req: Request, res: Response) => {
    // Set as soon as the upload lands on disk; removed if the request fails so a
    // rejected analysis never leaves an orphan file behind.
    let storedAudioUrl: string | undefined;
    try {
      const capabilities = getProviderCapabilities();
      // A timestamp id collides when two clients post in the same millisecond,
      // and `Store.add` would silently replace the earlier call. A UUID cannot.
      const callId = `call-${randomUUID()}`;
      const fallbackTitle = req.file?.originalname
        ? req.file.originalname.replace(/\.[^/.]+$/, '')
        : 'Uploaded Sales Call';
      const fields = normalizeAnalyzeFields(req.body, fallbackTitle);
      if (!fields.ok) {
        res.status(fields.status).json({ error: fields.error });
        return;
      }
      const { title, accountName, speakerARole, speakerBRole, durationHintSec } = fields.value;
      const methodology = resolveMethodology(req.body?.methodology);
      const callStage = resolveCallStage(req.body?.callStage);
      const sourceType =
        req.body?.sourceType === 'microphone'
          ? 'microphone'
          : req.body?.sourceType === 'transcript'
            ? 'transcript'
            : 'uploaded';

      let rawTranscript = fields.value.rawTranscript;

      if (req.file) {
        const mimeType = resolveAudioMimeType(req.file.mimetype, req.file.originalname);
        storedAudioUrl = await store.saveAudio(callId, req.file.originalname, req.file.buffer);
        if (!rawTranscript) {
          if (hasValidGeminiKey()) {
            rawTranscript = await transcribeWithGemini(
              getGeminiClient(),
              req.file.buffer.toString('base64'),
              mimeType,
              speakerARole,
              speakerBRole
            );
          } else if (hasAudioTranscriptionBackend()) {
            rawTranscript = await transcribeWithOpenAiCompatible(
              req.file.buffer,
              req.file.originalname,
              mimeType
            );
          }
        }
      } else if (
        !rawTranscript &&
        typeof req.body?.audioBase64 === 'string' &&
        req.body.audioBase64
      ) {
        const audioBase64 = req.body.audioBase64 as string;
        if (estimateBase64Bytes(audioBase64) > MAX_UPLOAD_BYTES) {
          res.status(413).json({ error: 'Audio payload exceeds the 25 MB upload limit.' });
          return;
        }
        const mimeType = resolveAudioMimeType(req.body.mimeType, 'recording.webm');
        if (hasValidGeminiKey()) {
          rawTranscript = await transcribeWithGemini(
            getGeminiClient(),
            audioBase64,
            mimeType,
            speakerARole,
            speakerBRole
          );
        } else if (hasAudioTranscriptionBackend()) {
          rawTranscript = await transcribeWithOpenAiCompatible(
            Buffer.from(audioBase64, 'base64'),
            'recording.webm',
            mimeType
          );
        }
      }

      if (!rawTranscript) {
        await store.removeAudio(storedAudioUrl);
        storedAudioUrl = undefined;
        res.status(400).json({
          error: capabilities.audioTranscription
            ? 'Provide an audio recording or a transcript to generate coaching intelligence.'
            : 'No audio transcription API key is configured. Paste the transcript text alongside your audio file (or use Paste Text / browser speech-to-text) to analyze in Zero-Key Local mode.',
        });
        return;
      }

      const requestedEngine = req.body?.analysisEngine === 'local' ? 'local' : 'auto';
      const effectiveProvider: LlmProviderMode =
        requestedEngine === 'local' ? 'local' : capabilities.llmProvider;

      const meta: AnalysisMeta = {
        title,
        accountName,
        speakerARole,
        speakerBRole,
        methodology,
        callStage,
        durationHintSec,
      };

      const analysis = await runAnalysis(effectiveProvider, rawTranscript, meta);

      const callRecord: SalesCallRecord = {
        id: callId,
        title,
        accountName,
        callDate: new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        durationSec: analysis.durationSec,
        speakerARole,
        speakerBRole,
        methodology,
        callStage,
        audioUrl: storedAudioUrl,
        rawTranscript,
        transcript: analysis.transcript,
        sentimentTimeline: analysis.sentimentTimeline,
        coaching: analysis.coaching,
        sourceType,
      };

      await store.add(callRecord);
      res.json({ call: callRecord });
    } catch (err) {
      if (storedAudioUrl) {
        await store.removeAudio(storedAudioUrl).catch(() => undefined);
      }
      sendError(res, err);
    }
  });
}
