import type { Database } from "bun:sqlite";

export type RunNoteStatus = "open" | "resolved";

interface TestRunLookupRow {
  id: number;
  scenario_id: number;
}

interface RunNoteRow {
  id: number;
  scenario_id: number;
  test_run_id: number | null;
  timestamp_seconds: number | null;
  note_text: string;
  status: RunNoteStatus;
  author: string | null;
  created_at: number;
  resolved_at: number | null;
}

interface RunAnnotationRow {
  id: number;
  test_run_id: number;
  timestamp_seconds: number;
  note_text: string;
  drawing_payload: string;
  screenshot_path: string | null;
  author: string | null;
  created_at: number;
  deleted_at: number | null;
}

export interface RunNote {
  id: number;
  scenarioId: number;
  testRunId: number | null;
  timestampSeconds: number | null;
  noteText: string;
  status: RunNoteStatus;
  author: string | null;
  createdAt: number;
  resolvedAt: number | null;
}

export interface RunAnnotation {
  id: number;
  testRunId: number;
  timestampSeconds: number;
  noteText: string;
  drawingPayload: unknown;
  drawingPayloadRaw: string;
  screenshotPath: string | null;
  author: string | null;
  createdAt: number;
  deletedAt: number | null;
}

function safeParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function mapRunNote(row: RunNoteRow): RunNote {
  return {
    id: row.id,
    scenarioId: row.scenario_id,
    testRunId: row.test_run_id,
    timestampSeconds: row.timestamp_seconds,
    noteText: row.note_text,
    status: row.status,
    author: row.author,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  };
}

function mapRunAnnotation(row: RunAnnotationRow): RunAnnotation {
  return {
    id: row.id,
    testRunId: row.test_run_id,
    timestampSeconds: row.timestamp_seconds,
    noteText: row.note_text,
    drawingPayload: safeParseJson(row.drawing_payload),
    drawingPayloadRaw: row.drawing_payload,
    screenshotPath: row.screenshot_path,
    author: row.author,
    createdAt: row.created_at,
    deletedAt: row.deleted_at,
  };
}

export function getRunScenarioId(db: Database, runId: number): number | null {
  const row = db
    .query<TestRunLookupRow, [number]>(
      "SELECT id, scenario_id FROM test_runs WHERE id = ? LIMIT 1",
    )
    .get(runId);

  if (!row) {
    return null;
  }

  return row.scenario_id;
}

export function scenarioExists(db: Database, scenarioId: number): boolean {
  const row = db
    .query<{ id: number }, [number]>(
      "SELECT id FROM scenarios WHERE id = ? LIMIT 1",
    )
    .get(scenarioId);

  return row !== null;
}

export function addRunNote(
  db: Database,
  input: {
    runId: number;
    noteText: string;
    timestampSeconds?: number;
    author?: string;
  },
): RunNote {
  const scenarioId = getRunScenarioId(db, input.runId);
  if (scenarioId === null) {
    throw new Error(`Run not found: ${input.runId}`);
  }

  const insert = db
    .query(
      `INSERT INTO run_notes
        (scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at)
       VALUES (?, ?, ?, ?, 'open', ?, unixepoch())`,
    )
    .run(
      scenarioId,
      input.runId,
      input.timestampSeconds ?? null,
      input.noteText,
      input.author?.trim() || null,
    );

  const row = db
    .query<RunNoteRow, [number]>(
      `SELECT id, scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at, resolved_at
       FROM run_notes
       WHERE id = ?
       LIMIT 1`,
    )
    .get(Number(insert.lastInsertRowid));

  if (!row) {
    throw new Error("Failed to load inserted note.");
  }

  return mapRunNote(row);
}

export function addScenarioNote(
  db: Database,
  input: {
    scenarioId: number;
    noteText: string;
    timestampSeconds?: number;
    author?: string;
  },
): RunNote {
  if (!scenarioExists(db, input.scenarioId)) {
    throw new Error(`Scenario not found: ${input.scenarioId}`);
  }

  const insert = db
    .query(
      `INSERT INTO run_notes
        (scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at)
       VALUES (?, NULL, ?, ?, 'open', ?, unixepoch())`,
    )
    .run(
      input.scenarioId,
      input.timestampSeconds ?? null,
      input.noteText,
      input.author?.trim() || null,
    );

  const row = db
    .query<RunNoteRow, [number]>(
      `SELECT id, scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at, resolved_at
       FROM run_notes
       WHERE id = ?
       LIMIT 1`,
    )
    .get(Number(insert.lastInsertRowid));

  if (!row) {
    throw new Error("Failed to load inserted note.");
  }

  return mapRunNote(row);
}

export function listRunNotes(
  db: Database,
  input: {
    runId: number;
    openOnly?: boolean;
  },
): RunNote[] {
  const rows = input.openOnly
    ? db
        .query<RunNoteRow, [number]>(
          `SELECT id, scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at, resolved_at
           FROM run_notes
           WHERE test_run_id = ? AND status = 'open'
           ORDER BY id ASC`,
        )
        .all(input.runId)
    : db
        .query<RunNoteRow, [number]>(
          `SELECT id, scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at, resolved_at
           FROM run_notes
           WHERE test_run_id = ?
           ORDER BY id ASC`,
        )
        .all(input.runId);

  return rows.map(mapRunNote);
}

export function listScenarioNotes(
  db: Database,
  input: {
    scenarioId: number;
    openOnly?: boolean;
  },
): RunNote[] {
  const rows = input.openOnly
    ? db
        .query<RunNoteRow, [number]>(
          `SELECT id, scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at, resolved_at
           FROM run_notes
           WHERE scenario_id = ? AND test_run_id IS NULL AND status = 'open'
           ORDER BY id ASC`,
        )
        .all(input.scenarioId)
    : db
        .query<RunNoteRow, [number]>(
          `SELECT id, scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at, resolved_at
           FROM run_notes
           WHERE scenario_id = ? AND test_run_id IS NULL
           ORDER BY id ASC`,
        )
        .all(input.scenarioId);

  return rows.map(mapRunNote);
}

export function resolveRunNote(
  db: Database,
  noteId: number,
): { note: RunNote; changed: boolean } | null {
  const update = db
    .query(
      `UPDATE run_notes
       SET status = 'resolved', resolved_at = COALESCE(resolved_at, unixepoch())
       WHERE id = ? AND status != 'resolved'`,
    )
    .run(noteId);

  const row = db
    .query<RunNoteRow, [number]>(
      `SELECT id, scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at, resolved_at
       FROM run_notes
       WHERE id = ?
       LIMIT 1`,
    )
    .get(noteId);

  if (!row) {
    return null;
  }

  return {
    note: mapRunNote(row),
    changed: update.changes > 0,
  };
}

export function addRunAnnotation(
  db: Database,
  input: {
    runId: number;
    timestampSeconds: number;
    noteText?: string;
    drawingPayload?: unknown;
    screenshotPath?: string | null;
    author?: string;
  },
): RunAnnotation {
  const scenarioId = getRunScenarioId(db, input.runId);
  if (scenarioId === null) {
    throw new Error(`Run not found: ${input.runId}`);
  }

  const drawingPayloadRaw =
    input.drawingPayload === undefined ? "{}" : JSON.stringify(input.drawingPayload);

  const insert = db
    .query(
      `INSERT INTO run_annotations
        (test_run_id, timestamp_seconds, note_text, drawing_payload, screenshot_path, author, created_at)
       VALUES (?, ?, ?, ?, ?, ?, unixepoch())`,
    )
    .run(
      input.runId,
      input.timestampSeconds,
      input.noteText?.trim() || "",
      drawingPayloadRaw,
      input.screenshotPath ?? null,
      input.author?.trim() || null,
    );

  const row = db
    .query<RunAnnotationRow, [number]>(
      `SELECT id, test_run_id, timestamp_seconds, note_text, drawing_payload, screenshot_path, author, created_at, deleted_at
       FROM run_annotations
       WHERE id = ?
       LIMIT 1`,
    )
    .get(Number(insert.lastInsertRowid));

  if (!row) {
    throw new Error("Failed to load inserted annotation.");
  }

  return mapRunAnnotation(row);
}

export function updateRunAnnotationScreenshotPath(
  db: Database,
  annotationId: number,
  screenshotPath: string,
): RunAnnotation | null {
  db
    .query(
      `UPDATE run_annotations
       SET screenshot_path = ?
       WHERE id = ?`,
    )
    .run(screenshotPath, annotationId);

  const row = db
    .query<RunAnnotationRow, [number]>(
      `SELECT id, test_run_id, timestamp_seconds, note_text, drawing_payload, screenshot_path, author, created_at, deleted_at
       FROM run_annotations
       WHERE id = ?
       LIMIT 1`,
    )
    .get(annotationId);

  return row ? mapRunAnnotation(row) : null;
}

export function listRunAnnotations(
  db: Database,
  input: {
    runId: number;
    includeDeleted?: boolean;
  },
): RunAnnotation[] {
  const rows = input.includeDeleted
    ? db
        .query<RunAnnotationRow, [number]>(
          `SELECT id, test_run_id, timestamp_seconds, note_text, drawing_payload, screenshot_path, author, created_at, deleted_at
           FROM run_annotations
           WHERE test_run_id = ?
           ORDER BY id ASC`,
        )
        .all(input.runId)
    : db
        .query<RunAnnotationRow, [number]>(
          `SELECT id, test_run_id, timestamp_seconds, note_text, drawing_payload, screenshot_path, author, created_at, deleted_at
           FROM run_annotations
           WHERE test_run_id = ? AND deleted_at IS NULL
           ORDER BY id ASC`,
        )
        .all(input.runId);

  return rows.map(mapRunAnnotation);
}

export function softDeleteRunAnnotation(
  db: Database,
  annotationId: number,
): { annotation: RunAnnotation; changed: boolean } | null {
  const update = db
    .query(
      `UPDATE run_annotations
       SET deleted_at = COALESCE(deleted_at, unixepoch())
       WHERE id = ?`,
    )
    .run(annotationId);

  const row = db
    .query<RunAnnotationRow, [number]>(
      `SELECT id, test_run_id, timestamp_seconds, note_text, drawing_payload, screenshot_path, author, created_at, deleted_at
       FROM run_annotations
       WHERE id = ?
       LIMIT 1`,
    )
    .get(annotationId);

  if (!row) {
    return null;
  }

  return {
    annotation: mapRunAnnotation(row),
    changed: update.changes > 0,
  };
}

export function listUnresolvedNotesForScenario(
  db: Database,
  scenarioId: number,
): RunNote[] {
  const rows = db
    .query<RunNoteRow, [number]>(
      `SELECT id, scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at, resolved_at
       FROM run_notes
       WHERE scenario_id = ? AND status = 'open'
       ORDER BY created_at ASC, id ASC`,
    )
    .all(scenarioId);

  return rows.map(mapRunNote);
}

export function listActiveAnnotationsForScenario(
  db: Database,
  scenarioId: number,
): RunAnnotation[] {
  const rows = db
    .query<RunAnnotationRow, [number]>(
      `SELECT a.id, a.test_run_id, a.timestamp_seconds, a.note_text, a.drawing_payload, a.screenshot_path, a.author, a.created_at, a.deleted_at
       FROM run_annotations a
       JOIN test_runs r ON r.id = a.test_run_id
       WHERE r.scenario_id = ? AND a.deleted_at IS NULL
       ORDER BY a.created_at ASC, a.id ASC`,
    )
    .all(scenarioId);

  return rows.map(mapRunAnnotation);
}
