import fs from 'node:fs';
import type { Express, Request, Response } from 'express';
import { getStore } from '../store';
import { resolveAudioMimeType } from '../config';
import { sendError } from '../http';
import { MAX_COACH_NOTE_LENGTH, MAX_SPEAKER_ROLE_LENGTH, MAX_TITLE_LENGTH } from '../validation';

function cleanString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

/** Persisted call library CRUD plus Range-enabled audio streaming. */
export function registerCallRoutes(app: Express): void {
  const store = getStore();

  app.get('/api/calls', async (_req: Request, res: Response) => {
    try {
      const calls = await store.readAll();
      res.json({ calls });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.patch('/api/calls/:id', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as {
        title?: unknown;
        accountName?: unknown;
        speakerARole?: unknown;
        speakerBRole?: unknown;
        nextStepCompleted?: unknown;
        toggleBookmarkTurnId?: unknown;
        coachNoteUpdate?: { turnId?: unknown; note?: unknown };
      };

      if (typeof body.coachNoteUpdate?.note === 'string') {
        if (body.coachNoteUpdate.note.length > MAX_COACH_NOTE_LENGTH) {
          res.status(400).json({
            error: `Coach note exceeds ${MAX_COACH_NOTE_LENGTH} characters.`,
          });
          return;
        }
      }

      const nextTitle = cleanString(body.title, MAX_TITLE_LENGTH);
      const nextAccountName = cleanString(body.accountName, MAX_TITLE_LENGTH);
      const nextSpeakerA = cleanString(body.speakerARole, MAX_SPEAKER_ROLE_LENGTH);
      const nextSpeakerB = cleanString(body.speakerBRole, MAX_SPEAKER_ROLE_LENGTH);
      const toggleId =
        typeof body.toggleBookmarkTurnId === 'string' ? body.toggleBookmarkTurnId : null;
      const noteUpdate =
        body.coachNoteUpdate && typeof body.coachNoteUpdate.turnId === 'string'
          ? {
              turnId: body.coachNoteUpdate.turnId,
              note: typeof body.coachNoteUpdate.note === 'string' ? body.coachNoteUpdate.note : '',
            }
          : null;

      const updated = await store.update(id, (current) => {
        let nextTranscript = Array.isArray(current.transcript) ? current.transcript : [];
        const nextSpeakerARole = nextSpeakerA ?? current.speakerARole;
        const nextSpeakerBRole = nextSpeakerB ?? current.speakerBRole;

        if (
          nextSpeakerARole !== current.speakerARole ||
          nextSpeakerBRole !== current.speakerBRole
        ) {
          nextTranscript = nextTranscript.map((seg) => ({
            ...seg,
            speakerLabel: seg.speaker === 'Speaker A' ? nextSpeakerARole : nextSpeakerBRole,
          }));
        }

        if (toggleId) {
          nextTranscript = nextTranscript.map((seg) =>
            seg.id === toggleId ? { ...seg, bookmarked: !seg.bookmarked } : seg
          );
        }

        if (noteUpdate) {
          const cleanNote = noteUpdate.note.trim().slice(0, MAX_COACH_NOTE_LENGTH);
          nextTranscript = nextTranscript.map((seg) =>
            seg.id === noteUpdate.turnId ? { ...seg, coachNote: cleanNote || undefined } : seg
          );
        }

        return {
          ...current,
          title: nextTitle ?? current.title,
          accountName: nextAccountName ?? current.accountName,
          speakerARole: nextSpeakerARole,
          speakerBRole: nextSpeakerBRole,
          transcript: nextTranscript,
          coaching:
            typeof body.nextStepCompleted === 'boolean'
              ? { ...current.coaching, nextStepCompleted: body.nextStepCompleted }
              : current.coaching,
        };
      });

      if (!updated) {
        res.status(404).json({ error: 'Call record not found.' });
        return;
      }

      res.json({ call: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/calls/:id', async (req: Request, res: Response) => {
    try {
      const calls = await store.delete(req.params.id);
      res.json({ calls });
    } catch (err) {
      sendError(res, err);
    }
  });

  // Stream uploaded audio with HTTP Range support
  app.get('/api/audio/:filename', (req: Request, res: Response) => {
    const filePath = store.resolveAudioPath(req.params.filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Audio file not found.' });
      return;
    }

    const stat = fs.statSync(filePath);
    const mimeType = resolveAudioMimeType(undefined, filePath);
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) {
        res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(stat.size - 1, parseInt(match[2], 10)) : stat.size - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
        res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': mimeType,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': stat.size,
        'Content-Type': mimeType,
        'Accept-Ranges': 'bytes',
      });
      fs.createReadStream(filePath).pipe(res);
    }
  });
}
