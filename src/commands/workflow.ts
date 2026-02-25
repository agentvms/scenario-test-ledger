import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb } from "../db/client";
import { buildWorkflowPrompt } from "../prompts/workflow";
import { buildNextRunContextSection, loadUnresolvedNotesPayload } from "../notes/handoff";

interface WorkflowPromptOptions {
  json?: boolean;
}

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function safeJsonArray(input: string): string[] {
  try {
    const parsed = JSON.parse(input);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.map((item) => String(item));
  } catch {
    return [];
  }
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

export function registerWorkflowCommands(program: Command): void {
  const workflow = program.command("workflow").description("Workflow helper commands");

  workflow
    .command("prompt")
    .description("Print workflow instructions for one scenario")
    .argument("[scenario-id-or-slug]", "Scenario ID/slug. If omitted, picks next ready scenario")
    .option("--json", "Emit JSON output")
    .action((scenarioIdOrSlug: string | undefined, options: WorkflowPromptOptions, command: Command) => {
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const row = scenarioIdOrSlug
          ? (() => {
              const { clause, arg } = resolveScenarioWhereClause(scenarioIdOrSlug);
              return ctx.db
                .query<Record<string, unknown>, [string | number]>(
                  `SELECT id, slug, title, content, source_prompt, status, priority, tags, created_at, updated_at
                   FROM scenarios
                   WHERE ${clause}
                   LIMIT 1`,
                )
                .get(arg);
            })()
          : ctx.db
              .query<Record<string, unknown>, []>(
                `SELECT id, slug, title, content, source_prompt, status, priority, tags, created_at, updated_at
                 FROM scenarios
                 WHERE status = 'ready'
                 ORDER BY
                   CASE priority
                     WHEN 'critical' THEN 4
                     WHEN 'high' THEN 3
                     WHEN 'medium' THEN 2
                     ELSE 1
                   END DESC,
                   id ASC
                 LIMIT 1`,
              )
              .get();

        if (!row) {
          if (scenarioIdOrSlug) {
            throw new Error(`Scenario not found: ${scenarioIdOrSlug}`);
          }

          throw new Error("No ready scenarios found.");
        }

        const normalized = {
          ...row,
          tags: safeJsonArray(String(row.tags ?? "[]")),
        };

        const scenarioId = Number((row as Record<string, unknown>).id);
        const unresolvedNotes = loadUnresolvedNotesPayload(ctx.db, scenarioId);

        const prompt = buildWorkflowPrompt({
          scenarioId,
          slug: String((row as Record<string, unknown>).slug),
          title: String((row as Record<string, unknown>).title),
          priority: String((row as Record<string, unknown>).priority),
          status: String((row as Record<string, unknown>).status),
          tags: normalized.tags,
          content: String((row as Record<string, unknown>).content ?? ""),
          nextRunContextSection: buildNextRunContextSection(unresolvedNotes),
        });

        if (options.json) {
          console.log(
            JSON.stringify(
              {
                scenario: normalized,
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
      } finally {
        ctx.db.close();
      }
    });
}
