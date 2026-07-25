import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import type { Database } from "bun:sqlite";
import { openDb } from "../db/client";
import { runPlaywrightOnce, type VideoMode } from "../playwright/runner";
import { registerEvidenceForRun } from "../playwright/evidence";
import { runPlaywrightPreflight, formatPreflightForTerminal } from "../playwright/preflight";
import { getOrCreateRunningSession, type VncSessionInfo } from "../vnc/session";

const SLOW_MODE_PRESET_MS = 300;

interface RunOptions {
  noEvidence?: boolean;
  vnc?: boolean;
  videoMode?: VideoMode;
  slow?: boolean;
  stepDelayMs?: string;
  json?: boolean;
}

interface RunAllOptions {
  noEvidence?: boolean;
  json?: boolean;
}

interface CodifiedRow {
  id: number;
  scenario_id: number;
  content: string;
  status: string;
}

interface RunExecutionSummary {
  codifiedTestId: number;
  scenarioId: number;
  finalStatus: "passing" | "failing";
  attempts: number;
}

interface RunVncDetails {
  sessionId: number;
  displayNumber: number;
  vncPort: number;
  wsPort: number;
  novncPort: number;
  novncUrl: string;
  stopHint: string;
}

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function getEvidenceEnabled(db: Database, noEvidenceFlag: boolean | undefined): boolean {
  if (noEvidenceFlag) {
    return false;
  }

  const row = db
    .query<{ value: string }, [string]>("SELECT value FROM settings WHERE key = ? LIMIT 1")
    .get("evidence_enabled");

  return row ? row.value !== "0" : true;
}

function parseVideoMode(argv: string[]): VideoMode {
  const explicit = argv.find((arg) => arg.startsWith("--video-mode="));
  if (explicit) {
    const value = explicit.slice("--video-mode=".length);
    if (value === "browser" || value === "desktop") {
      return value;
    }
    throw new Error("--video-mode must be browser or desktop");
  }

  const index = argv.indexOf("--video-mode");
  if (index >= 0) {
    const value = argv[index + 1];
    if (value === "browser" || value === "desktop") {
      return value;
    }
    throw new Error("--video-mode must be browser or desktop");
  }

  return "browser";
}

function parseNonNegativeInteger(value: string, sourceName: string): number {
  if (!/^\d+$/.test(value)) {
    throw new Error(`${sourceName} must be a non-negative integer.`);
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${sourceName} must be a non-negative integer.`);
  }

  return parsed;
}

function readArgValue(argv: string[], optionName: string): string | undefined {
  const inline = argv.find((arg) => arg.startsWith(`${optionName}=`));
  if (inline) {
    return inline.slice(optionName.length + 1);
  }

  const index = argv.indexOf(optionName);
  if (index < 0) {
    return undefined;
  }

  const next = argv[index + 1];
  if (!next || next.startsWith("--")) {
    throw new Error(`${optionName} requires a value.`);
  }

  return next;
}

function resolveStepDelayMs(argv: string[]): number {
  const explicit = readArgValue(argv, "--step-delay-ms");
  if (explicit !== undefined) {
    return parseNonNegativeInteger(explicit, "--step-delay-ms");
  }

  if (argv.includes("--slow")) {
    return SLOW_MODE_PRESET_MS;
  }

  const envValue = process.env.STL_STEP_DELAY_MS?.trim();
  if (envValue) {
    return parseNonNegativeInteger(envValue, "STL_STEP_DELAY_MS");
  }

  return 0;
}

function buildNoVncUrl(session: VncSessionInfo): string {
  return `http://localhost:${session.novncPort}/vnc.html?host=localhost&port=${session.wsPort}`;
}

function buildVncDetails(session: VncSessionInfo | null): RunVncDetails | null {
  if (!session) {
    return null;
  }

  return {
    sessionId: session.id,
    displayNumber: session.displayNumber,
    vncPort: session.vncPort,
    wsPort: session.wsPort,
    novncPort: session.novncPort,
    novncUrl: buildNoVncUrl(session),
    stopHint: `stl vnc stop ${session.id}`,
  };
}

function executeCodifiedTest(
  db: Database,
  ledgerDir: string,
  codified: CodifiedRow,
  options: {
    noEvidence?: boolean;
    display?: string;
    vncSessionId?: number;
    videoMode?: VideoMode;
    stepDelayMs?: number;
  },
): RunExecutionSummary {
  if (!codified.content.trim()) {
    throw new Error(`Codified test ${codified.id} has empty content.`);
  }

  db.query("UPDATE scenarios SET status = 'running', updated_at = unixepoch() WHERE id = ?").run(
    codified.scenario_id,
  );

  const evidenceEnabled = getEvidenceEnabled(db, options.noEvidence);
  const stepDelayMs = options.stepDelayMs ?? 0;
  let finalStatus: "passing" | "failing" = "failing";
  let attemptsExecuted = 0;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    attemptsExecuted = attempt;
    const insertRun = db
      .query(
        `INSERT INTO test_runs
          (codified_test_id, scenario_id, status, attempt, vnc_session_id, step_delay_ms, started_at, created_at)
         VALUES (?, ?, 'running', ?, ?, ?, unixepoch(), unixepoch())`,
      )
      .run(codified.id, codified.scenario_id, attempt, options.vncSessionId ?? null, stepDelayMs);

    const runId = Number(insertRun.lastInsertRowid);
    const result = runPlaywrightOnce({
      ledgerDir,
      codifiedTestId: codified.id,
      testRunId: runId,
      attempt,
      content: codified.content,
      evidenceEnabled,
      display: options.display,
      videoMode: options.videoMode,
      stepDelayMs,
    });

    db.query(
      `UPDATE test_runs
       SET status = ?, exit_code = ?, stdout = ?, stderr = ?, completed_at = unixepoch()
       WHERE id = ?`,
    ).run(result.status, result.exitCode, result.stdout, result.stderr, runId);

    if (evidenceEnabled) {
      registerEvidenceForRun(db, {
        testRunId: runId,
        ledgerDir,
        outputDir: result.outputDir,
      });
    }

    if (result.status === "passed") {
      finalStatus = "passing";
      break;
    }
  }

  db.query("UPDATE scenarios SET status = ?, updated_at = unixepoch() WHERE id = ?").run(
    finalStatus,
    codified.scenario_id,
  );

  return {
    codifiedTestId: codified.id,
    scenarioId: codified.scenario_id,
    finalStatus,
    attempts: attemptsExecuted,
  };
}

function loadCodifiedById(db: Database, id: number): CodifiedRow {
  const codified = db
    .query<CodifiedRow, [number]>(
      "SELECT id, scenario_id, content, status FROM codified_tests WHERE id = ? LIMIT 1",
    )
    .get(id);

  if (!codified) {
    throw new Error(`Codified test not found: ${id}`);
  }

  return codified;
}

export function registerRunCommands(program: Command): void {
  program
    .command("run")
    .description("Run one codified Playwright test")
    .argument("<codified-test-id>")
    .option("--no-evidence", "Disable screenshot/video collection")
    .option("--vnc", "Run with VNC display")
    .option("--video-mode <mode>", "browser|desktop", "browser")
    .option("--slow", `Use slow mode (${SLOW_MODE_PRESET_MS}ms step delay)`)
    .option("--step-delay-ms <ms>", "Set Playwright slowMo delay in milliseconds")
    .option("--json", "Emit machine-readable JSON summary")
    .action(async (codifiedTestIdArg: string, options: RunOptions, command: Command) => {
      if (!/^\d+$/.test(codifiedTestIdArg)) {
        throw new Error("codified-test-id must be a number.");
      }

      const noEvidence = process.argv.includes("--no-evidence");
      const useVnc = process.argv.includes("--vnc");
      const videoMode = parseVideoMode(process.argv);
      const stepDelayMs = resolveStepDelayMs(process.argv);

      if (videoMode === "desktop" && !useVnc) {
        throw new Error("--video-mode desktop requires --vnc");
      }

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const codified = loadCodifiedById(ctx.db, Number(codifiedTestIdArg));
        const preflight = await runPlaywrightPreflight({ testContent: codified.content });

        if (!preflight.passed && !options.json) {
          console.log(formatPreflightForTerminal(preflight, { includePassed: false }));
        }

        if (preflight.hardFail) {
          if (options.json) {
            console.log(
              JSON.stringify(
                {
                  codifiedTestId: codified.id,
                  scenarioId: codified.scenario_id,
                  finalStatus: "preflight_failed",
                  attempts: 0,
                  vncSessionId: null,
                  vnc: null,
                  videoMode,
                  stepDelayMs,
                  evidenceEnabled: !noEvidence,
                  preflight,
                },
                null,
                2,
              ),
            );
            process.exitCode = 1;
            return;
          }

          throw new Error("Preflight failed with hard errors. Apply fixes and rerun.");
        }

        const vncSession = useVnc ? await getOrCreateRunningSession(ctx.db) : null;
        const vncDetails = buildVncDetails(vncSession);

        const summary = executeCodifiedTest(ctx.db, ctx.ledgerDir, codified, {
          noEvidence,
          display: vncSession ? `:${vncSession.displayNumber}` : undefined,
          vncSessionId: vncSession?.id,
          videoMode,
          stepDelayMs,
        });

        if (options.json) {
          console.log(
            JSON.stringify(
              {
                codifiedTestId: summary.codifiedTestId,
                scenarioId: summary.scenarioId,
                finalStatus: summary.finalStatus,
                attempts: summary.attempts,
                vncSessionId: vncSession?.id ?? null,
                vnc: vncDetails,
                videoMode,
                stepDelayMs,
                evidenceEnabled: !noEvidence,
                preflight,
              },
              null,
              2,
            ),
          );
          return;
        }

        console.log(
          `Run complete for codified test ${summary.codifiedTestId}: scenario ${summary.scenarioId} -> ${summary.finalStatus} after ${summary.attempts} attempt(s). stepDelayMs=${stepDelayMs}`,
        );

        if (vncDetails) {
          console.log(`VNC session: ${vncDetails.sessionId} (DISPLAY=:${vncDetails.displayNumber})`);
          console.log(
            `VNC ports: vnc=${vncDetails.vncPort} ws=${vncDetails.wsPort} novnc=${vncDetails.novncPort}`,
          );
          console.log(`noVNC URL: ${vncDetails.novncUrl}`);
          console.log(`Cleanup: ${vncDetails.stopHint}`);
        }
      } finally {
        ctx.db.close();
      }
    });

  program
    .command("run-all")
    .description("Run all active codified tests")
    .option("--no-evidence", "Disable screenshot/video collection")
    .option("--json", "Emit machine-readable JSON summary")
    .action((_options: RunAllOptions, command: Command) => {
      const noEvidence = process.argv.includes("--no-evidence");
      const jsonMode = process.argv.includes("--json");

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const codifiedRows = ctx.db
          .query<CodifiedRow, []>(
            `SELECT id, scenario_id, content, status
             FROM codified_tests
             WHERE status = 'active'
             ORDER BY id ASC`,
          )
          .all();

        const results: RunExecutionSummary[] = [];
        for (const codified of codifiedRows) {
          results.push(
            executeCodifiedTest(ctx.db, ctx.ledgerDir, codified, {
              noEvidence,
              videoMode: "browser",
              stepDelayMs: 0,
            }),
          );
        }

        const aggregate = {
          total: results.length,
          passing: results.filter((row) => row.finalStatus === "passing").length,
          failing: results.filter((row) => row.finalStatus === "failing").length,
        };

        if (jsonMode) {
          console.log(JSON.stringify({ aggregate, results }, null, 2));
          return;
        }

        console.log(
          `run-all complete: total=${aggregate.total} passing=${aggregate.passing} failing=${aggregate.failing}`,
        );
      } finally {
        ctx.db.close();
      }
    });
}
