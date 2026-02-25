import type { Database } from "bun:sqlite";
import {
  listActiveAnnotationsForScenario,
  listUnresolvedNotesForScenario,
  type RunAnnotation,
  type RunNote,
} from "./store";

export interface UnresolvedNotesPayload {
  scenarioId: number;
  notes: Array<{
    id: number;
    scenarioId: number;
    testRunId: number | null;
    timestampSeconds: number | null;
    noteText: string;
    author: string | null;
    createdAt: number;
  }>;
  annotations: Array<{
    id: number;
    testRunId: number;
    timestampSeconds: number;
    noteText: string;
    screenshotPath: string | null;
    author: string | null;
    createdAt: number;
  }>;
  summary: {
    openNotes: number;
    annotations: number;
  };
}

function toPayloadNote(note: RunNote): UnresolvedNotesPayload["notes"][number] {
  return {
    id: note.id,
    scenarioId: note.scenarioId,
    testRunId: note.testRunId,
    timestampSeconds: note.timestampSeconds,
    noteText: note.noteText,
    author: note.author,
    createdAt: note.createdAt,
  };
}

function toPayloadAnnotation(annotation: RunAnnotation): UnresolvedNotesPayload["annotations"][number] {
  return {
    id: annotation.id,
    testRunId: annotation.testRunId,
    timestampSeconds: annotation.timestampSeconds,
    noteText: annotation.noteText,
    screenshotPath: annotation.screenshotPath,
    author: annotation.author,
    createdAt: annotation.createdAt,
  };
}

function compactText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function formatTimestamp(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return "-";
  }

  const num = Number(value);
  return `${num.toFixed(3).replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1")}s`;
}

export function loadUnresolvedNotesPayload(db: Database, scenarioId: number): UnresolvedNotesPayload {
  const notes = listUnresolvedNotesForScenario(db, scenarioId).map(toPayloadNote);
  const annotations = listActiveAnnotationsForScenario(db, scenarioId).map(toPayloadAnnotation);

  return {
    scenarioId,
    notes,
    annotations,
    summary: {
      openNotes: notes.length,
      annotations: annotations.length,
    },
  };
}

export function buildNextRunContextSection(
  payload: UnresolvedNotesPayload,
  options: {
    maxNotes?: number;
    maxAnnotations?: number;
  } = {},
): string {
  const maxNotes = options.maxNotes ?? 8;
  const maxAnnotations = options.maxAnnotations ?? 8;

  const lines: string[] = [];
  lines.push("Next run context (unresolved notes + annotations):");

  if (payload.notes.length === 0 && payload.annotations.length === 0) {
    lines.push("- None.");
    return lines.join("\n");
  }

  lines.push(`- Open notes: ${payload.summary.openNotes}`);
  const noteSlice = payload.notes.slice(0, maxNotes);
  for (const note of noteSlice) {
    lines.push(
      `  - note#${note.id} run=${note.testRunId ?? "-"} time=${formatTimestamp(note.timestampSeconds)} author=${
        note.author ?? "-"
      } text="${compactText(note.noteText)}"`,
    );
  }
  if (payload.notes.length > noteSlice.length) {
    lines.push(`  - ... ${payload.notes.length - noteSlice.length} more open notes not shown`);
  }

  lines.push(`- Active annotations: ${payload.summary.annotations}`);
  const annotationSlice = payload.annotations.slice(0, maxAnnotations);
  for (const annotation of annotationSlice) {
    lines.push(
      `  - annotation#${annotation.id} run=${annotation.testRunId} time=${formatTimestamp(
        annotation.timestampSeconds,
      )} author=${annotation.author ?? "-"} screenshot=${annotation.screenshotPath ?? "-"} text="${
        compactText(annotation.noteText || "(none)")
      }"`,
    );
  }
  if (payload.annotations.length > annotationSlice.length) {
    lines.push(
      `  - ... ${payload.annotations.length - annotationSlice.length} more annotations not shown`,
    );
  }

  return lines.join("\n");
}
