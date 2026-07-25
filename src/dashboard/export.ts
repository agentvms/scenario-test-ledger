import type { Database } from "bun:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { openDb } from "../db/client";

interface ScenarioRow {
  id: number;
  slug: string;
  title: string;
  content: string;
  source_prompt: string | null;
  status: string;
  priority: string;
  tags: string;
  created_at: number;
  updated_at: number;
}

interface ExplorationRow {
  id: number;
  scenario_id: number;
  status: string;
  notes: string | null;
  actions: string;
  dom_observations: string;
  error_details: string | null;
  agent_id: string | null;
  started_at: number | null;
  completed_at: number | null;
  created_at: number;
}

interface CodifiedTestRow {
  id: number;
  scenario_id: number;
  exploration_id: number;
  status: string;
  content: string;
  created_at: number;
  updated_at: number;
}

interface TestRunRow {
  id: number;
  codified_test_id: number;
  scenario_id: number;
  status: string;
  attempt: number;
  step_delay_ms: number;
  exit_code: number | null;
  stdout: string | null;
  stderr: string | null;
  vnc_session_id: number | null;
  started_at: number | null;
  completed_at: number | null;
  created_at: number;
}

interface EvidenceRow {
  id: number;
  test_run_id: number;
  type: "screenshot" | "video";
  file_path: string;
  step_name: string | null;
  size_bytes: number | null;
  captured_at: number;
}

interface RunNoteRow {
  id: number;
  scenario_id: number;
  test_run_id: number | null;
  timestamp_seconds: number | null;
  note_text: string;
  status: "open" | "resolved";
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

interface BugRow {
  id: number;
  scenario_id: number;
  test_run_id: number | null;
  external_id: string | null;
  title: string;
  description: string | null;
  status: string;
  created_at: number;
  updated_at: number;
}

export interface DashboardData {
  generatedAt: string;
  summary: {
    scenarios: number;
    explorations: number;
    codifiedTests: number;
    runs: number;
    passedRuns: number;
    failedRuns: number;
    evidenceFiles: number;
    bugReports: number;
    openNotes: number;
    annotations: number;
  };
  scenarios: Array<{
    id: number;
    slug: string;
    title: string;
    content: string;
    sourcePrompt: string | null;
    status: string;
    priority: string;
    tags: unknown[];
    createdAt: number;
    updatedAt: number;
    explorations: Array<{
      id: number;
      status: string;
      notes: string | null;
      actions: unknown[];
      domObservations: unknown[];
      errorDetails: string | null;
      agentId: string | null;
      startedAt: number | null;
      completedAt: number | null;
      createdAt: number;
    }>;
    codifiedTests: Array<{
      id: number;
      explorationId: number;
      status: string;
      content: string;
      createdAt: number;
      updatedAt: number;
      runs: Array<{
        id: number;
        status: string;
        attempt: number;
        stepDelayMs: number;
        exitCode: number | null;
        stdout: string | null;
        stderr: string | null;
        vncSessionId: number | null;
        startedAt: number | null;
        completedAt: number | null;
        createdAt: number;
        evidence: {
          screenshots: EvidenceRow[];
          videos: EvidenceRow[];
        };
        notes: Array<{
          id: number;
          scenarioId: number;
          testRunId: number | null;
          timestampSeconds: number | null;
          noteText: string;
          status: "open" | "resolved";
          author: string | null;
          createdAt: number;
          resolvedAt: number | null;
        }>;
        annotations: Array<{
          id: number;
          testRunId: number;
          timestampSeconds: number;
          noteText: string;
          drawingPayload: unknown;
          screenshotPath: string | null;
          author: string | null;
          createdAt: number;
          deletedAt: number | null;
        }>;
      }>;
    }>;
    bugs: Array<{
      id: number;
      testRunId: number | null;
      externalId: string | null;
      title: string;
      description: string | null;
      status: string;
      createdAt: number;
      updatedAt: number;
    }>;
    scenarioNotes: Array<{
      id: number;
      scenarioId: number;
      testRunId: number | null;
      timestampSeconds: number | null;
      noteText: string;
      status: "open" | "resolved";
      author: string | null;
      createdAt: number;
      resolvedAt: number | null;
    }>;
  }>;
}

export interface DashboardExportResult {
  ledgerPath: string;
  ledgerDir: string;
  data: DashboardData;
}

function safeParseJsonArray(raw: string): unknown[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeParseJsonValue(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function groupEvidenceByRun(evidenceRows: EvidenceRow[]): Map<number, { screenshots: EvidenceRow[]; videos: EvidenceRow[] }> {
  const grouped = new Map<number, { screenshots: EvidenceRow[]; videos: EvidenceRow[] }>();

  for (const row of evidenceRows) {
    const runId = Number(row.test_run_id);
    const bucket = grouped.get(runId) ?? { screenshots: [], videos: [] };
    if (row.type === "screenshot") {
      bucket.screenshots.push(row);
    } else if (row.type === "video") {
      bucket.videos.push(row);
    }
    grouped.set(runId, bucket);
  }

  return grouped;
}

function groupByNumberKey<T>(rows: T[], getKey: (row: T) => number): Map<number, T[]> {
  const grouped = new Map<number, T[]>();

  for (const row of rows) {
    const keyValue = Number(getKey(row));
    const bucket = grouped.get(keyValue) ?? [];
    bucket.push(row);
    grouped.set(keyValue, bucket);
  }

  return grouped;
}

function loadDashboardData(db: Database): DashboardData {
  const scenarios = db
    .query<ScenarioRow, []>(
      `SELECT id, slug, title, content, source_prompt, status, priority, tags, created_at, updated_at
       FROM scenarios
       ORDER BY id ASC`,
    )
    .all();

  const explorations = db
    .query<ExplorationRow, []>(
      `SELECT id, scenario_id, status, notes, actions, dom_observations, error_details, agent_id, started_at, completed_at, created_at
       FROM explorations
       ORDER BY id ASC`,
    )
    .all();

  const codifiedTests = db
    .query<CodifiedTestRow, []>(
      `SELECT id, scenario_id, exploration_id, status, content, created_at, updated_at
       FROM codified_tests
       ORDER BY id ASC`,
    )
    .all();

  const runs = db
    .query<TestRunRow, []>(
      `SELECT id, codified_test_id, scenario_id, status, attempt, step_delay_ms, exit_code, stdout, stderr, vnc_session_id, started_at, completed_at, created_at
       FROM test_runs
       ORDER BY id ASC`,
    )
    .all();

  const evidence = db
    .query<EvidenceRow, []>(
      `SELECT id, test_run_id, type, file_path, step_name, size_bytes, captured_at
       FROM evidence
       ORDER BY id ASC`,
    )
    .all();

  const runNotes = db
    .query<RunNoteRow, []>(
      `SELECT id, scenario_id, test_run_id, timestamp_seconds, note_text, status, author, created_at, resolved_at
       FROM run_notes
       ORDER BY id ASC`,
    )
    .all();

  const runAnnotations = db
    .query<RunAnnotationRow, []>(
      `SELECT id, test_run_id, timestamp_seconds, note_text, drawing_payload, screenshot_path, author, created_at, deleted_at
       FROM run_annotations
       WHERE deleted_at IS NULL
       ORDER BY id ASC`,
    )
    .all();

  const bugs = db
    .query<BugRow, []>(
      `SELECT id, scenario_id, test_run_id, external_id, title, description, status, created_at, updated_at
       FROM bug_reports
       ORDER BY id ASC`,
    )
    .all();

  const explorationsByScenario = groupByNumberKey(explorations, (row) => row.scenario_id);
  const codifiedByScenario = groupByNumberKey(codifiedTests, (row) => row.scenario_id);
  const runsByCodified = groupByNumberKey(runs, (row) => row.codified_test_id);
  const bugsByScenario = groupByNumberKey(bugs, (row) => row.scenario_id);
  const evidenceByRun = groupEvidenceByRun(evidence);
  const notesByRun = groupByNumberKey(
    runNotes.filter((note) => note.test_run_id !== null),
    (row) => Number(row.test_run_id),
  );
  const annotationsByRun = groupByNumberKey(runAnnotations, (row) => row.test_run_id);
  const scenarioNotesByScenario = groupByNumberKey(
    runNotes.filter((note) => note.test_run_id === null),
    (row) => row.scenario_id,
  );

  const scenarioPayload = scenarios.map((scenario) => {
    const scenarioExplorations = (explorationsByScenario.get(scenario.id) ?? []).map((exploration) => ({
      id: exploration.id,
      status: exploration.status,
      notes: exploration.notes,
      actions: safeParseJsonArray(exploration.actions ?? "[]"),
      domObservations: safeParseJsonArray(exploration.dom_observations ?? "[]"),
      errorDetails: exploration.error_details,
      agentId: exploration.agent_id,
      startedAt: exploration.started_at,
      completedAt: exploration.completed_at,
      createdAt: exploration.created_at,
    }));

    const scenarioCodifiedTests = (codifiedByScenario.get(scenario.id) ?? []).map((codified) => {
      const codifiedRuns = (runsByCodified.get(codified.id) ?? []).map((run) => {
        const runEvidence = evidenceByRun.get(run.id) ?? { screenshots: [], videos: [] };
        const notes = (notesByRun.get(run.id) ?? []).map((note) => ({
          id: note.id,
          scenarioId: note.scenario_id,
          testRunId: note.test_run_id,
          timestampSeconds: note.timestamp_seconds,
          noteText: note.note_text,
          status: note.status,
          author: note.author,
          createdAt: note.created_at,
          resolvedAt: note.resolved_at,
        }));
        const annotations = (annotationsByRun.get(run.id) ?? []).map((annotation) => ({
          id: annotation.id,
          testRunId: annotation.test_run_id,
          timestampSeconds: annotation.timestamp_seconds,
          noteText: annotation.note_text,
          drawingPayload: safeParseJsonValue(annotation.drawing_payload),
          screenshotPath: annotation.screenshot_path,
          author: annotation.author,
          createdAt: annotation.created_at,
          deletedAt: annotation.deleted_at,
        }));

        return {
          id: run.id,
          status: run.status,
          attempt: run.attempt,
          stepDelayMs: run.step_delay_ms,
          exitCode: run.exit_code,
          stdout: run.stdout,
          stderr: run.stderr,
          vncSessionId: run.vnc_session_id,
          startedAt: run.started_at,
          completedAt: run.completed_at,
          createdAt: run.created_at,
          evidence: runEvidence,
          notes,
          annotations,
        };
      });

      return {
        id: codified.id,
        explorationId: codified.exploration_id,
        status: codified.status,
        content: codified.content,
        createdAt: codified.created_at,
        updatedAt: codified.updated_at,
        runs: codifiedRuns,
      };
    });

    const scenarioBugs = (bugsByScenario.get(scenario.id) ?? []).map((bug) => ({
      id: bug.id,
      testRunId: bug.test_run_id,
      externalId: bug.external_id,
      title: bug.title,
      description: bug.description,
      status: bug.status,
      createdAt: bug.created_at,
      updatedAt: bug.updated_at,
    }));

    const scenarioNotes = (scenarioNotesByScenario.get(scenario.id) ?? []).map((note) => ({
      id: note.id,
      scenarioId: note.scenario_id,
      testRunId: note.test_run_id,
      timestampSeconds: note.timestamp_seconds,
      noteText: note.note_text,
      status: note.status,
      author: note.author,
      createdAt: note.created_at,
      resolvedAt: note.resolved_at,
    }));

    return {
      id: scenario.id,
      slug: scenario.slug,
      title: scenario.title,
      content: scenario.content,
      sourcePrompt: scenario.source_prompt,
      status: scenario.status,
      priority: scenario.priority,
      tags: safeParseJsonArray(scenario.tags ?? "[]"),
      createdAt: scenario.created_at,
      updatedAt: scenario.updated_at,
      explorations: scenarioExplorations,
      codifiedTests: scenarioCodifiedTests,
      bugs: scenarioBugs,
      scenarioNotes,
    };
  });

  const failedStatuses = new Set(["failed", "error"]);

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      scenarios: scenarios.length,
      explorations: explorations.length,
      codifiedTests: codifiedTests.length,
      runs: runs.length,
      passedRuns: runs.filter((run) => run.status === "passed").length,
      failedRuns: runs.filter((run) => failedStatuses.has(run.status)).length,
      evidenceFiles: evidence.length,
      bugReports: bugs.length,
      openNotes: runNotes.filter((note) => note.status === "open").length,
      annotations: runAnnotations.length,
    },
    scenarios: scenarioPayload,
  };
}

export function buildDashboardExport(options: { ledgerOverride?: string } = {}): DashboardExportResult {
  const ctx = openDb({ ledgerOverride: options.ledgerOverride, createIfMissing: false });

  try {
    return {
      ledgerPath: ctx.ledgerPath,
      ledgerDir: ctx.ledgerDir,
      data: loadDashboardData(ctx.db),
    };
  } finally {
    ctx.db.close();
  }
}

export function writeDashboardExport(outputPath: string, data: DashboardData): string {
  const resolved = resolve(process.cwd(), outputPath);
  mkdirSync(dirname(resolved), { recursive: true });
  writeFileSync(resolved, JSON.stringify(data, null, 2) + "\n", "utf8");
  return resolved;
}

export function defaultDashboardOutputPath(ledgerDir: string): string {
  return join(ledgerDir, "dashboard.json");
}
