import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb } from "../db/client";

interface ReportOptions {
  json?: boolean;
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

interface RunEvidenceSummary {
  runId: number;
  screenshotsCount: number;
  videosCount: number;
  screenshotPaths: string[];
  videoPaths: string[];
}

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function resolveScenarioWhereClause(idOrSlug: string): {
  clause: string;
  arg: string | number;
} {
  if (/^\d+$/.test(idOrSlug)) {
    return { clause: "id = ?", arg: Number(idOrSlug) };
  }

  return { clause: "slug = ?", arg: idOrSlug };
}

function safeParseJsonArray(raw: string): unknown[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildRunEvidenceSummary(
  runs: Array<Record<string, unknown>>,
  evidence: EvidenceRow[],
  topN: number,
): {
  runEvidenceSummary: RunEvidenceSummary[];
  runEvidenceByRunId: Record<string, { screenshots: EvidenceRow[]; videos: EvidenceRow[] }>;
} {
  const grouped = new Map<number, { screenshots: EvidenceRow[]; videos: EvidenceRow[] }>();

  for (const row of evidence) {
    const runId = Number(row.test_run_id);
    const bucket = grouped.get(runId) ?? { screenshots: [], videos: [] };

    if (row.type === "screenshot") {
      bucket.screenshots.push(row);
    } else if (row.type === "video") {
      bucket.videos.push(row);
    }

    grouped.set(runId, bucket);
  }

  const runEvidenceSummary: RunEvidenceSummary[] = runs.map((run) => {
    const runId = Number(run.id);
    const bucket = grouped.get(runId) ?? { screenshots: [], videos: [] };

    return {
      runId,
      screenshotsCount: bucket.screenshots.length,
      videosCount: bucket.videos.length,
      screenshotPaths: bucket.screenshots.slice(0, topN).map((item) => item.file_path),
      videoPaths: bucket.videos.slice(0, topN).map((item) => item.file_path),
    };
  });

  const runEvidenceByRunId: Record<string, { screenshots: EvidenceRow[]; videos: EvidenceRow[] }> = {};
  for (const [runId, bucket] of grouped.entries()) {
    runEvidenceByRunId[String(runId)] = {
      screenshots: bucket.screenshots,
      videos: bucket.videos,
    };
  }

  return { runEvidenceSummary, runEvidenceByRunId };
}

export function registerReportCommand(program: Command): void {
  program
    .command("report")
    .description("Render scenario lifecycle report")
    .argument("<scenario-id-or-slug>")
    .option("--json", "Emit JSON output")
    .action((scenarioIdOrSlug: string, options: ReportOptions, command: Command) => {
      const { clause, arg } = resolveScenarioWhereClause(scenarioIdOrSlug);
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const scenario = ctx.db
          .query<Record<string, unknown>, [string | number]>(
            `SELECT id, slug, title, content, source_prompt, status, priority, tags, created_at, updated_at
             FROM scenarios
             WHERE ${clause}
             LIMIT 1`,
          )
          .get(arg);

        if (!scenario) {
          throw new Error(`Scenario not found: ${scenarioIdOrSlug}`);
        }

        const scenarioId = Number(scenario.id);

        const explorations = ctx.db
          .query<Record<string, unknown>, [number]>(
            `SELECT id, status, notes, actions, dom_observations, error_details, agent_id, started_at, completed_at, created_at
             FROM explorations
             WHERE scenario_id = ?
             ORDER BY id ASC`,
          )
          .all(scenarioId)
          .map((row) => ({
            ...row,
            actions: safeParseJsonArray(String(row.actions ?? "[]")),
            dom_observations: safeParseJsonArray(String(row.dom_observations ?? "[]")),
          }));

        const codifiedTests = ctx.db
          .query<Record<string, unknown>, [number]>(
            `SELECT id, exploration_id, status, content, created_at, updated_at
             FROM codified_tests
             WHERE scenario_id = ?
             ORDER BY id ASC`,
          )
          .all(scenarioId);

        const runs = ctx.db
          .query<Record<string, unknown>, [number]>(
            `SELECT id, codified_test_id, status, attempt, step_delay_ms, exit_code, started_at, completed_at, created_at, vnc_session_id
             FROM test_runs
             WHERE scenario_id = ?
             ORDER BY id ASC`,
          )
          .all(scenarioId);

        const evidence = ctx.db
          .query<EvidenceRow, [number]>(
            `SELECT e.id, e.test_run_id, e.type, e.file_path, e.step_name, e.size_bytes, e.captured_at
             FROM evidence e
             JOIN test_runs r ON r.id = e.test_run_id
             WHERE r.scenario_id = ?
             ORDER BY e.id ASC`,
          )
          .all(scenarioId);

        const bugs = ctx.db
          .query<Record<string, unknown>, [number]>(
            `SELECT id, test_run_id, external_id, title, description, status, created_at, updated_at
             FROM bug_reports
             WHERE scenario_id = ?
             ORDER BY id ASC`,
          )
          .all(scenarioId);

        const { runEvidenceSummary, runEvidenceByRunId } = buildRunEvidenceSummary(runs, evidence, 3);

        const payload = {
          scenario: {
            ...scenario,
            tags: safeParseJsonArray(String(scenario.tags ?? "[]")),
          },
          explorations,
          codifiedTests,
          runs,
          evidence,
          runEvidenceSummary,
          runEvidenceByRunId,
          bugs,
        };

        if (options.json) {
          console.log(JSON.stringify(payload, null, 2));
          return;
        }

        console.log(`Scenario #${payload.scenario.id} (${payload.scenario.slug})`);
        console.log(`Title: ${payload.scenario.title}`);
        console.log(`Status: ${payload.scenario.status}`);
        console.log(`Priority: ${payload.scenario.priority}`);
        console.log(`Tags: ${(payload.scenario.tags as unknown[]).join(", ") || "-"}`);
        console.log("");
        console.log(`Explorations: ${explorations.length}`);
        console.log(`Codified tests: ${codifiedTests.length}`);
        console.log(`Runs: ${runs.length}`);
        console.log(`Evidence files: ${evidence.length}`);
        console.log(`Bug reports: ${bugs.length}`);
        console.log("");

        for (const exploration of explorations) {
          console.log(`- Exploration #${exploration.id}: status=${exploration.status}`);
        }

        const runEvidenceSummaryById = new Map(
          runEvidenceSummary.map((summary) => [summary.runId, summary] as const),
        );

        for (const run of runs) {
          console.log(
            `- Run #${run.id}: codified_test=${run.codified_test_id} status=${run.status} attempt=${run.attempt} step_delay_ms=${run.step_delay_ms}`,
          );

          const summary = runEvidenceSummaryById.get(Number(run.id));
          const screenshotsCount = summary?.screenshotsCount ?? 0;
          const videosCount = summary?.videosCount ?? 0;
          console.log(`  Evidence: screenshots=${screenshotsCount} videos=${videosCount}`);

          if (summary && summary.screenshotPaths.length > 0) {
            console.log(`  Screenshot paths:`);
            for (const path of summary.screenshotPaths) {
              console.log(`    - ${path}`);
            }
          }

          if (summary && summary.videoPaths.length > 0) {
            console.log(`  Video paths:`);
            for (const path of summary.videoPaths) {
              console.log(`    - ${path}`);
            }
          }
        }

        for (const bug of bugs) {
          console.log(`- Bug #${bug.id}: status=${bug.status} external=${bug.external_id ?? "-"}`);
        }
      } finally {
        ctx.db.close();
      }
    });
}
