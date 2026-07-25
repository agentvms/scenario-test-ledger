import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb } from "../db/client";
import { formatPreflightForTerminal, runPlaywrightPreflight } from "../playwright/preflight";

interface DoctorRunOptions {
  json?: boolean;
}

interface CodifiedRow {
  id: number;
  scenario_id: number;
  content: string;
}

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function loadCodifiedById(db: ReturnType<typeof openDb>["db"], id: number): CodifiedRow {
  const codified = db
    .query<CodifiedRow, [number]>(
      "SELECT id, scenario_id, content FROM codified_tests WHERE id = ? LIMIT 1",
    )
    .get(id);

  if (!codified) {
    throw new Error(`Codified test not found: ${id}`);
  }

  return codified;
}

export function registerDoctorCommands(program: Command): void {
  const doctor = program.command("doctor").description("Run diagnostics and setup checks");

  doctor
    .command("run")
    .description("Run preflight checks for a codified test")
    .argument("<codified-test-id>")
    .option("--json", "Emit machine-readable JSON")
    .action(async (codifiedTestIdArg: string, options: DoctorRunOptions, command: Command) => {
      if (!/^\d+$/.test(codifiedTestIdArg)) {
        throw new Error("codified-test-id must be a number.");
      }

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const codified = loadCodifiedById(ctx.db, Number(codifiedTestIdArg));
        const preflight = await runPlaywrightPreflight({ testContent: codified.content });

        const payload = {
          codifiedTestId: codified.id,
          scenarioId: codified.scenario_id,
          preflight,
        };

        if (options.json) {
          console.log(JSON.stringify(payload, null, 2));
          if (preflight.hardFail) {
            process.exitCode = 1;
          }
          return;
        }

        console.log(`Doctor report for codified test ${codified.id} (scenario ${codified.scenario_id})`);
        console.log(formatPreflightForTerminal(preflight, { includePassed: true }));
        console.log(
          `Overall: ${preflight.passed ? "PASS" : "ISSUES FOUND"}${preflight.hardFail ? " (hard fail)" : ""}`,
        );

        if (preflight.hardFail) {
          process.exitCode = 1;
        }
      } finally {
        ctx.db.close();
      }
    });
}
