import { readFileSync } from "node:fs";
import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb } from "../db/client";
import { buildCodifyPrompt } from "../prompts/codify";
import { buildNextRunContextSection, loadUnresolvedNotesPayload } from "../notes/handoff";

interface ExplorationForCodify {
  exploration_id: number;
  scenario_id: number;
  notes: string | null;
  actions: string;
  dom_observations: string;
  scenario_slug: string;
  scenario_title: string;
  scenario_content: string;
}

interface CodifiedRow {
  id: number;
  scenario_id: number;
}

interface CodifyStartOptions {
  json?: boolean;
}

interface CodifyCompleteOptions {
  content?: string;
  contentFile?: string;
}

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function resolveCodifiedContent(options: CodifyCompleteOptions): string {
  if (options.content && options.contentFile) {
    throw new Error("Use either --content or --content-file, not both.");
  }

  if (options.contentFile) {
    return readFileSync(options.contentFile, "utf8");
  }

  if (options.content) {
    return options.content;
  }

  throw new Error("Provide --content or --content-file.");
}

export function registerCodifyCommands(program: Command): void {
  const codify = program.command("codify").description("Codification lifecycle commands");

  codify
    .command("start")
    .description("Start codifying a completed exploration")
    .argument("<exploration-id>")
    .option("--json", "Emit JSON output")
    .action((explorationIdArg: string, options: CodifyStartOptions, command: Command) => {
      if (!/^\d+$/.test(explorationIdArg)) {
        throw new Error("exploration-id must be a number.");
      }

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const data = ctx.db
          .query<ExplorationForCodify, [number]>(
            `SELECT
                e.id as exploration_id,
                e.scenario_id as scenario_id,
                e.notes as notes,
                e.actions as actions,
                e.dom_observations as dom_observations,
                s.slug as scenario_slug,
                s.title as scenario_title,
                s.content as scenario_content
             FROM explorations e
             JOIN scenarios s ON s.id = e.scenario_id
             WHERE e.id = ?
             LIMIT 1`,
          )
          .get(Number(explorationIdArg));

        if (!data) {
          throw new Error(`Exploration not found: ${explorationIdArg}`);
        }

        ctx.db.exec("BEGIN");
        try {
          const insertResult = ctx.db
            .query(
              `INSERT INTO codified_tests
                (scenario_id, exploration_id, content, status, created_at, updated_at)
               VALUES (?, ?, '', 'active', unixepoch(), unixepoch())`,
            )
            .run(data.scenario_id, data.exploration_id);

          ctx.db
            .query(
              `UPDATE scenarios
               SET status = 'codifying', updated_at = unixepoch()
               WHERE id = ?`,
            )
            .run(data.scenario_id);

          ctx.db.exec("COMMIT");

          const codifiedTestId = Number(insertResult.lastInsertRowid);
          const unresolvedNotes = loadUnresolvedNotesPayload(ctx.db, data.scenario_id);
          const prompt = buildCodifyPrompt({
            codifiedTestId,
            explorationId: data.exploration_id,
            scenarioId: data.scenario_id,
            scenarioSlug: data.scenario_slug,
            scenarioTitle: data.scenario_title,
            scenarioContent: data.scenario_content,
            notes: data.notes ?? "",
            actions: data.actions ?? "[]",
            domObservations: data.dom_observations ?? "[]",
            nextRunContextSection: buildNextRunContextSection(unresolvedNotes),
          });

          if (options.json) {
            console.log(
              JSON.stringify(
                {
                  codifiedTestId,
                  explorationId: data.exploration_id,
                  scenarioId: data.scenario_id,
                  scenarioSlug: data.scenario_slug,
                  scenarioTitle: data.scenario_title,
                  scenarioContent: data.scenario_content,
                  notes: data.notes ?? "",
                  actions: data.actions ?? "[]",
                  domObservations: data.dom_observations ?? "[]",
                  unresolvedNotes,
                  prompt,
                },
                null,
                2,
              ),
            );
            return;
          }

          console.log(prompt);
        } catch (error) {
          ctx.db.exec("ROLLBACK");
          throw error;
        }
      } finally {
        ctx.db.close();
      }
    });

  codify
    .command("complete")
    .description("Persist completed Playwright test source")
    .argument("<codified-id>")
    .option("--content <code>", "Inline Playwright test source")
    .option("--content-file <path>", "Path to Playwright test source file")
    .action((codifiedIdArg: string, options: CodifyCompleteOptions, command: Command) => {
      if (!/^\d+$/.test(codifiedIdArg)) {
        throw new Error("codified-id must be a number.");
      }

      const content = resolveCodifiedContent(options);
      if (!content.trim()) {
        throw new Error("Codified content cannot be empty.");
      }

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const codified = ctx.db
          .query<CodifiedRow, [number]>(
            "SELECT id, scenario_id FROM codified_tests WHERE id = ? LIMIT 1",
          )
          .get(Number(codifiedIdArg));

        if (!codified) {
          throw new Error(`Codified test not found: ${codifiedIdArg}`);
        }

        ctx.db.exec("BEGIN");
        try {
          ctx.db
            .query(
              `UPDATE codified_tests
               SET content = ?, status = 'active', updated_at = unixepoch()
               WHERE id = ?`,
            )
            .run(content, codified.id);

          ctx.db
            .query(
              `UPDATE scenarios
               SET status = 'codified', updated_at = unixepoch()
               WHERE id = ?`,
            )
            .run(codified.scenario_id);

          ctx.db.exec("COMMIT");
          console.log(`Codified test ${codified.id} saved; scenario ${codified.scenario_id} -> codified`);
        } catch (error) {
          ctx.db.exec("ROLLBACK");
          throw error;
        }
      } finally {
        ctx.db.close();
      }
    });
}
