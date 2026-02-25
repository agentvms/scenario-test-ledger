import { readFileSync } from "node:fs";
import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb } from "../db/client";
import { buildExplorePrompt } from "../prompts/explore";
import { buildNextRunContextSection, loadUnresolvedNotesPayload } from "../notes/handoff";

interface ExploreStartRow {
  id: number;
  slug: string;
  title: string;
  content: string;
}

interface ExploreCompleteRow {
  id: number;
  scenario_id: number;
}

interface ExploreStartOptions {
  json?: boolean;
}

interface ExploreCompleteOptions {
  status?: string;
  notes?: string;
  actions?: string;
  actionsFile?: string;
  dom?: string;
  domFile?: string;
  error?: string;
  agentId?: string;
}

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function resolveScenarioWhereClause(idOrSlug: string): {
  clause: string;
  arg: number | string;
} {
  if (/^\d+$/.test(idOrSlug)) {
    return { clause: "id = ?", arg: Number(idOrSlug) };
  }

  return { clause: "slug = ?", arg: idOrSlug };
}

function parseJsonArrayOrEmpty(raw: string | undefined, label: string): string {
  if (!raw?.trim()) {
    return "[]";
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error(`${label} must be a JSON array.`);
    }

    return JSON.stringify(parsed);
  } catch (error) {
    throw new Error(`Invalid ${label} JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function loadInlineOrFile(inlineValue: string | undefined, filePath: string | undefined, label: string): string | undefined {
  if (inlineValue && filePath) {
    throw new Error(`Use either --${label} or --${label}-file, not both.`);
  }

  if (filePath) {
    return readFileSync(filePath, "utf8");
  }

  return inlineValue;
}

export function registerExploreCommands(program: Command): void {
  const explore = program.command("explore").description("Exploration lifecycle commands");

  explore
    .command("start")
    .description("Start an exploration attempt for a scenario")
    .argument("<scenario-id-or-slug>")
    .option("--json", "Emit JSON output")
    .action((scenarioIdOrSlug: string, options: ExploreStartOptions, command: Command) => {
      const { clause, arg } = resolveScenarioWhereClause(scenarioIdOrSlug);
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const scenario = ctx.db
          .query<ExploreStartRow, [number | string]>(
            `SELECT id, slug, title, content FROM scenarios WHERE ${clause} LIMIT 1`,
          )
          .get(arg);

        if (!scenario) {
          throw new Error(`Scenario not found: ${scenarioIdOrSlug}`);
        }

        ctx.db.exec("BEGIN");
        try {
          const insertResult = ctx.db
            .query(
              `INSERT INTO explorations (scenario_id, status, started_at, created_at)
               VALUES (?, 'running', unixepoch(), unixepoch())`,
            )
            .run(scenario.id);

          ctx.db
            .query(
              `UPDATE scenarios
               SET status = 'exploring', updated_at = unixepoch()
               WHERE id = ?`,
            )
            .run(scenario.id);

          ctx.db.exec("COMMIT");

          const explorationId = Number(insertResult.lastInsertRowid);
          const unresolvedNotes = loadUnresolvedNotesPayload(ctx.db, scenario.id);
          const prompt = buildExplorePrompt({
            explorationId,
            scenarioId: scenario.id,
            slug: scenario.slug,
            title: scenario.title,
            content: scenario.content,
            nextRunContextSection: buildNextRunContextSection(unresolvedNotes),
          });

          if (options.json) {
            console.log(
              JSON.stringify(
                {
                  explorationId,
                  scenarioId: scenario.id,
                  slug: scenario.slug,
                  title: scenario.title,
                  content: scenario.content,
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

  explore
    .command("complete")
    .description("Complete an exploration attempt")
    .argument("<exploration-id>")
    .requiredOption("--status <status>", "passed|failed")
    .option("--notes <text>", "Exploration notes")
    .option("--actions <json>", "Actions JSON array")
    .option("--actions-file <path>", "Actions JSON file path")
    .option("--dom <json>", "DOM observations JSON array")
    .option("--dom-file <path>", "DOM observations JSON file path")
    .option("--error <text>", "Failure details")
    .option("--agent-id <id>", "Agent identifier")
    .action((explorationIdArg: string, options: ExploreCompleteOptions, command: Command) => {
      if (!/^\d+$/.test(explorationIdArg)) {
        throw new Error("exploration-id must be a number.");
      }

      const normalizedStatus = (options.status ?? "").toLowerCase();
      if (normalizedStatus !== "passed" && normalizedStatus !== "failed") {
        throw new Error("--status must be passed or failed");
      }

      const actionsRaw = loadInlineOrFile(options.actions, options.actionsFile, "actions");
      const domRaw = loadInlineOrFile(options.dom, options.domFile, "dom");
      const actions = parseJsonArrayOrEmpty(actionsRaw, "actions");
      const domObservations = parseJsonArrayOrEmpty(domRaw, "dom observations");

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const exploration = ctx.db
          .query<ExploreCompleteRow, [number]>(
            "SELECT id, scenario_id FROM explorations WHERE id = ? LIMIT 1",
          )
          .get(Number(explorationIdArg));

        if (!exploration) {
          throw new Error(`Exploration not found: ${explorationIdArg}`);
        }

        const scenarioStatus = normalizedStatus === "passed" ? "explored" : "explore_failed";

        ctx.db.exec("BEGIN");
        try {
          ctx.db
            .query(
              `UPDATE explorations
               SET status = ?,
                   notes = ?,
                   actions = ?,
                   dom_observations = ?,
                   error_details = ?,
                   agent_id = ?,
                   completed_at = unixepoch()
               WHERE id = ?`,
            )
            .run(
              normalizedStatus,
              options.notes?.trim() || null,
              actions,
              domObservations,
              options.error?.trim() || null,
              options.agentId?.trim() || null,
              exploration.id,
            );

          ctx.db
            .query(
              `UPDATE scenarios
               SET status = ?, updated_at = unixepoch()
               WHERE id = ?`,
            )
            .run(scenarioStatus, exploration.scenario_id);

          ctx.db.exec("COMMIT");
          console.log(
            `Exploration ${exploration.id} marked ${normalizedStatus}; scenario ${exploration.scenario_id} -> ${scenarioStatus}`,
          );
        } catch (error) {
          ctx.db.exec("ROLLBACK");
          throw error;
        }
      } finally {
        ctx.db.close();
      }
    });
}
