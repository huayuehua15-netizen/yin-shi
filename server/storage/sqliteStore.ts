import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { SAMPLE_CALLS } from '../../src/data/sampleCalls';
import type {
  CoachingCard,
  SalesCallRecord,
  SentimentPoint,
  TranscriptSegment,
} from '../../src/types/call';
import { resolveDataDir, resolveStorePaths, type StorePaths } from './paths';
import type { Store } from './types';

export interface SqliteStoreOptions {
  /** Directory override; defaults to `CADENCE_DATA_DIR` or `<cwd>/data`. */
  baseDir?: string;
  /** Records written when the database has never been seeded. */
  seed?: SalesCallRecord[];
}

interface CallRow {
  seq: number;
  id: string;
  title: string;
  account_name: string;
  call_date: string;
  duration_sec: number;
  speaker_a_role: string;
  speaker_b_role: string;
  methodology: string | null;
  call_stage: string | null;
  audio_url: string | null;
  raw_transcript: string | null;
  coaching_json: string;
  source_type: string;
  created_at: number;
}

interface SegmentRow {
  call_id: string;
  idx: number;
  id: string;
  speaker: string;
  speaker_label: string;
  start_sec: number;
  end_sec: number;
  text: string;
  sentiment_score: number;
  topic_tag: string | null;
  bookmarked: number;
  coach_note: string | null;
}

interface SentimentRow {
  call_id: string;
  idx: number;
  time_sec: number;
  engagement: number;
  prospect_sentiment: number;
  rep_energy: number;
  label: string | null;
  milestone_type: string | null;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS calls (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    account_name TEXT NOT NULL,
    call_date TEXT NOT NULL,
    duration_sec INTEGER NOT NULL,
    speaker_a_role TEXT NOT NULL,
    speaker_b_role TEXT NOT NULL,
    methodology TEXT,
    call_stage TEXT,
    audio_url TEXT,
    raw_transcript TEXT,
    coaching_json TEXT NOT NULL,
    source_type TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transcript_segments (
    call_id TEXT NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    idx INTEGER NOT NULL,
    id TEXT NOT NULL,
    speaker TEXT NOT NULL,
    speaker_label TEXT NOT NULL,
    start_sec REAL NOT NULL,
    end_sec REAL NOT NULL,
    text TEXT NOT NULL,
    sentiment_score REAL NOT NULL,
    topic_tag TEXT,
    bookmarked INTEGER NOT NULL DEFAULT 0,
    coach_note TEXT,
    PRIMARY KEY (call_id, idx)
  );

  CREATE TABLE IF NOT EXISTS sentiment_points (
    call_id TEXT NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    idx INTEGER NOT NULL,
    time_sec REAL NOT NULL,
    engagement REAL NOT NULL,
    prospect_sentiment REAL NOT NULL,
    rep_energy REAL NOT NULL,
    label TEXT,
    milestone_type TEXT,
    PRIMARY KEY (call_id, idx)
  );

  CREATE INDEX IF NOT EXISTS idx_calls_created_at ON calls(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_calls_account ON calls(account_name);
  CREATE INDEX IF NOT EXISTS idx_transcript_call_time ON transcript_segments(call_id, start_sec);
  CREATE INDEX IF NOT EXISTS idx_sentiment_call_time ON sentiment_points(call_id, time_sec);
`;

const EMPTY_COACHING: CoachingCard = {
  summary: '',
  strengths: [],
  missedOpportunities: [],
  nextStepRecommendation: '',
};

/**
 * SQLite persistence.
 *
 * Calls live in `calls`; transcript turns and sentiment samples are normalised
 * into child tables so they can be indexed and paged independently. Coaching is
 * kept as a JSON document because it is an analysis payload, not a relational
 * entity. Writes are synchronous per statement, which is what removes the JSON
 * store's whole-file rewrite on every PATCH.
 */
export class SqliteStore implements Store {
  readonly driver = 'sqlite' as const;
  readonly dataDir: string;
  readonly dbPath: string;
  private readonly paths: StorePaths;
  private readonly db: Database.Database;
  private readonly seed: SalesCallRecord[];

  constructor(options: SqliteStoreOptions = {}) {
    this.dataDir = resolveDataDir(options.baseDir);
    this.paths = resolveStorePaths(this.dataDir);
    this.seed = options.seed ?? SAMPLE_CALLS;
    fs.mkdirSync(this.paths.uploadsDir, { recursive: true });

    this.dbPath = path.join(this.dataDir, 'cadence.sqlite');
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('busy_timeout = 5000');
    this.db.exec(SCHEMA);
    this.ensureSeeded();
  }

  async readAll(): Promise<SalesCallRecord[]> {
    const rows = this.db.prepare('SELECT * FROM calls ORDER BY seq DESC').all() as CallRow[];
    if (rows.length === 0) {
      return [];
    }

    const segments = new Map<string, TranscriptSegment[]>();
    for (const row of this.db
      .prepare('SELECT * FROM transcript_segments ORDER BY call_id, idx')
      .all() as SegmentRow[]) {
      const list = segments.get(row.call_id) ?? [];
      list.push(this.mapSegment(row));
      segments.set(row.call_id, list);
    }

    const points = new Map<string, SentimentPoint[]>();
    for (const row of this.db
      .prepare('SELECT * FROM sentiment_points ORDER BY call_id, idx')
      .all() as SentimentRow[]) {
      const list = points.get(row.call_id) ?? [];
      list.push(this.mapPoint(row));
      points.set(row.call_id, list);
    }

    return rows.map((row) =>
      this.mapCall(row, segments.get(row.id) ?? [], points.get(row.id) ?? [])
    );
  }

  async writeAll(calls: SalesCallRecord[]): Promise<void> {
    this.replaceAll(calls);
  }

  async add(newCall: SalesCallRecord): Promise<SalesCallRecord[]> {
    const write = this.db.transaction(() => {
      this.db.prepare('DELETE FROM calls WHERE id = ?').run(newCall.id);
      this.insertCall(newCall, Date.now());
    });
    write();
    return this.readAll();
  }

  async update(
    id: string,
    updater: (current: SalesCallRecord) => SalesCallRecord
  ): Promise<SalesCallRecord | null> {
    const current = this.readOne(id);
    if (!current) {
      return null;
    }
    const updated = { ...updater(current), id: current.id };

    const write = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE calls SET
             title = @title,
             account_name = @account_name,
             call_date = @call_date,
             duration_sec = @duration_sec,
             speaker_a_role = @speaker_a_role,
             speaker_b_role = @speaker_b_role,
             methodology = @methodology,
             call_stage = @call_stage,
             audio_url = @audio_url,
             raw_transcript = @raw_transcript,
             coaching_json = @coaching_json,
             source_type = @source_type
           WHERE id = @id`
        )
        .run(this.callParams(updated));
      this.replaceChildren(updated);
    });
    write();
    return updated;
  }

  async delete(id: string): Promise<SalesCallRecord[]> {
    const target = this.readOne(id);
    this.db.prepare('DELETE FROM calls WHERE id = ?').run(id);
    await this.removeAudio(target?.audioUrl);
    return this.readAll();
  }

  async saveAudio(callId: string, originalFilename: string, buffer: Buffer): Promise<string> {
    fs.mkdirSync(this.paths.uploadsDir, { recursive: true });
    const rawExt = path.extname(originalFilename || '').toLowerCase();
    const safeExt = /^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : '.webm';
    const safeFilename = `${callId.replace(/[^a-zA-Z0-9_-]/g, '')}${safeExt}`;
    fs.writeFileSync(path.join(this.paths.uploadsDir, safeFilename), buffer);
    return `/api/audio/${safeFilename}`;
  }

  async removeAudio(publicUrl: string | undefined): Promise<void> {
    if (!publicUrl?.startsWith('/api/audio/')) {
      return;
    }
    const safeName = path.basename(publicUrl);
    if (!safeName || safeName !== publicUrl.slice('/api/audio/'.length)) {
      return;
    }
    fs.rmSync(path.join(this.paths.uploadsDir, safeName), { force: true });
  }

  resolveAudioPath(filename: string): string | null {
    const safeBase = path.basename(filename);
    if (!safeBase || safeBase !== filename) {
      return null;
    }
    const fullPath = path.resolve(this.paths.uploadsDir, safeBase);
    if (!fullPath.startsWith(this.paths.uploadsDir + path.sep)) {
      return null;
    }
    return fullPath;
  }

  close(): void {
    this.db.close();
  }

  private ensureSeeded(): void {
    const seeded = this.db.prepare('SELECT value FROM meta WHERE key = ?').get('seeded') as
      { value: string } | undefined;
    if (seeded) {
      return;
    }

    let initial = this.seed;
    const callsFile = this.paths.callsFile;
    if (fs.existsSync(callsFile)) {
      try {
        const parsed: unknown = JSON.parse(fs.readFileSync(callsFile, 'utf-8'));
        if (!Array.isArray(parsed)) {
          throw new Error('calls.json must contain a JSON array');
        }
        initial = parsed as SalesCallRecord[];
        console.info(
          `[cadence] Imported ${initial.length} call(s) from calls.json into ${this.dbPath}.`
        );
      } catch {
        const backup = `${callsFile}.corrupt-${Date.now()}`;
        try {
          fs.renameSync(callsFile, backup);
        } catch {
          // Keep the original file if it cannot be moved; the seed still wins.
        }
        console.warn(
          `[cadence] calls.json could not be imported; SQLite was seeded with demo calls. ` +
            `Original preserved at ${backup}.`
        );
      }
    }

    this.replaceAll(initial);
  }

  /** Replaces the collection; used for seeding, migration and the "empty" state. */
  private replaceAll(calls: SalesCallRecord[]): void {
    const write = this.db.transaction(() => {
      this.db.prepare('DELETE FROM calls').run();
      // Insert tail-first so `seq DESC` returns the caller's original order.
      for (let index = calls.length - 1; index >= 0; index -= 1) {
        this.insertCall(calls[index], Date.now() - index);
      }
      this.db
        .prepare(
          `INSERT INTO meta (key, value) VALUES ('seeded', '1')
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        )
        .run();
    });
    write();
  }

  private readOne(id: string): SalesCallRecord | null {
    const row = this.db.prepare('SELECT * FROM calls WHERE id = ?').get(id) as CallRow | undefined;
    if (!row) {
      return null;
    }
    const segments = (
      this.db
        .prepare('SELECT * FROM transcript_segments WHERE call_id = ? ORDER BY idx')
        .all(id) as SegmentRow[]
    ).map((segment) => this.mapSegment(segment));
    const points = (
      this.db
        .prepare('SELECT * FROM sentiment_points WHERE call_id = ? ORDER BY idx')
        .all(id) as SentimentRow[]
    ).map((point) => this.mapPoint(point));
    return this.mapCall(row, segments, points);
  }

  private insertCall(call: SalesCallRecord, createdAt: number): void {
    this.db
      .prepare(
        `INSERT INTO calls (
           id, title, account_name, call_date, duration_sec,
           speaker_a_role, speaker_b_role, methodology, call_stage,
           audio_url, raw_transcript, coaching_json, source_type, created_at
         ) VALUES (
           @id, @title, @account_name, @call_date, @duration_sec,
           @speaker_a_role, @speaker_b_role, @methodology, @call_stage,
           @audio_url, @raw_transcript, @coaching_json, @source_type, @created_at
         )`
      )
      .run({ ...this.callParams(call), created_at: createdAt });
    this.replaceChildren(call);
  }

  private replaceChildren(call: SalesCallRecord): void {
    this.db.prepare('DELETE FROM transcript_segments WHERE call_id = ?').run(call.id);
    this.db.prepare('DELETE FROM sentiment_points WHERE call_id = ?').run(call.id);

    const insertSegment = this.db.prepare(
      `INSERT INTO transcript_segments (
         call_id, idx, id, speaker, speaker_label, start_sec, end_sec,
         text, sentiment_score, topic_tag, bookmarked, coach_note
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    call.transcript.forEach((segment, idx) => {
      insertSegment.run(
        call.id,
        idx,
        segment.id,
        segment.speaker,
        segment.speakerLabel,
        segment.startSec,
        segment.endSec,
        segment.text,
        segment.sentimentScore,
        segment.topicTag ?? null,
        segment.bookmarked ? 1 : 0,
        segment.coachNote ?? null
      );
    });

    const insertPoint = this.db.prepare(
      `INSERT INTO sentiment_points (
         call_id, idx, time_sec, engagement, prospect_sentiment, rep_energy,
         label, milestone_type
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    call.sentimentTimeline.forEach((point, idx) => {
      insertPoint.run(
        call.id,
        idx,
        point.timeSec,
        point.engagement,
        point.prospectSentiment,
        point.repEnergy,
        point.label ?? null,
        point.milestoneType ?? null
      );
    });
  }

  private callParams(call: SalesCallRecord) {
    return {
      id: call.id,
      title: call.title,
      account_name: call.accountName,
      call_date: call.callDate,
      duration_sec: call.durationSec,
      speaker_a_role: call.speakerARole,
      speaker_b_role: call.speakerBRole,
      methodology: call.methodology ?? null,
      call_stage: call.callStage ?? null,
      audio_url: call.audioUrl ?? null,
      raw_transcript: call.rawTranscript ?? null,
      coaching_json: JSON.stringify(call.coaching),
      source_type: call.sourceType,
    };
  }

  private mapCall(
    row: CallRow,
    transcript: TranscriptSegment[],
    sentimentTimeline: SentimentPoint[]
  ): SalesCallRecord {
    let coaching = EMPTY_COACHING;
    try {
      coaching = JSON.parse(row.coaching_json) as CoachingCard;
    } catch {
      // A bad analysis payload must not take down the whole library.
    }
    return {
      id: row.id,
      title: row.title,
      accountName: row.account_name,
      callDate: row.call_date,
      durationSec: row.duration_sec,
      speakerARole: row.speaker_a_role,
      speakerBRole: row.speaker_b_role,
      methodology: (row.methodology ?? undefined) as SalesCallRecord['methodology'],
      callStage: (row.call_stage ?? undefined) as SalesCallRecord['callStage'],
      audioUrl: row.audio_url ?? undefined,
      rawTranscript: row.raw_transcript ?? undefined,
      transcript,
      sentimentTimeline,
      coaching,
      sourceType: row.source_type as SalesCallRecord['sourceType'],
    };
  }

  private mapSegment(row: SegmentRow): TranscriptSegment {
    return {
      id: row.id,
      speaker: row.speaker as TranscriptSegment['speaker'],
      speakerLabel: row.speaker_label,
      startSec: row.start_sec,
      endSec: row.end_sec,
      text: row.text,
      sentimentScore: row.sentiment_score,
      topicTag: row.topic_tag ?? undefined,
      bookmarked: row.bookmarked ? true : undefined,
      coachNote: row.coach_note ?? undefined,
    };
  }

  private mapPoint(row: SentimentRow): SentimentPoint {
    return {
      timeSec: row.time_sec,
      engagement: row.engagement,
      prospectSentiment: row.prospect_sentiment,
      repEnergy: row.rep_energy,
      label: row.label ?? undefined,
      milestoneType: (row.milestone_type ?? undefined) as SentimentPoint['milestoneType'],
    };
  }
}
