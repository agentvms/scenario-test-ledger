import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb } from "../db/client";
import { buildScenarioGenerationPrompt } from "../prompts/scenario-gen";

const ALLOWED_PRIORITIES = new Set(["low", "medium", "high", "critical"]);
const ALLOWED_SCENARIO_STATUS = new Set([
  "draft",
  "ready",
  "exploring",
  "explore_failed",
  "explored",
  "codifying",
  "codified",
  "running",
  "passing",
  "failing",
  "requires_bug_fix",
]);

interface ScenarioAddOptions {
  title?: string;
  content?: string;
  contentFile?: string;
  slug?: string;
  priority?: string;
  tags?: string;
  sourcePrompt?: string;
}

interface ScenarioListOptions {
  status?: string;
  json?: boolean;
}

interface ScenarioGetOptions {
  json?: boolean;
}

interface ScenarioNextOptions {
  json?: boolean;
}

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function openEditor(initialContent = ""): string {
  const baseDir = mkdtempSync(join(tmpdir(), "stl-scenario-"));
  const tempFile = join(baseDir, "scenario.md");

  try {
    writeFileSync(tempFile, initialContent, "utf8");
    const editor = process.env.EDITOR || "vi";

    const result = spawnSync(editor, [tempFile], { stdio: "inherit" });
    if (result.error) {
      throw result.error;
    }

    if ((result.status ?? 0) !== 0) {
      throw new Error(`Editor exited with code ${result.status}`);
    }

    return readFileSync(tempFile, "utf8").trim();
  } finally {
    rmSync(baseDir, { recursive: true, force: true });
  }
}

function resolveScenarioContent(options: ScenarioAddOptions): string {
  if (options.content && options.contentFile) {
    throw new Error("Use either --content or --content-file, not both.");
  }

  if (options.content) {
    return options.content.trim();
  }

  if (options.contentFile) {
    return readFileSync(options.contentFile, "utf8").trim();
  }

  return openEditor(`# Scenario\n\n## Steps\n\n1. ...\n`);
}

function parseTags(tagsInput?: string): string {
  if (!tagsInput) {
    return "[]";
  }

  const tags = tagsInput
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return JSON.stringify(tags);
}

function safeJsonArray(input: string): unknown[] {
  try {
    const parsed = JSON.parse(input);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function printScenarioRows(rows: Array<Record<string, unknown>>): void {
  if (rows.length === 0) {
    console.log("No scenarios found.");
    return;
  }

  console.log(["ID", "SLUG", "STATUS", "PRIORITY", "TITLE"].join("\t"));
  for (const row of rows) {
    console.log(
      [row.id, row.slug, row.status, row.priority, row.title]
        .map((value) => String(value ?? ""))
        .join("\t"),
    );
  }
}

function resolveScenarioWhereClause(idOrSlug: string): {
  clause: string;
  args: [string | number];
} {
  if (/^\d+$/.test(idOrSlug)) {
    return { clause: "id = ?", args: [Number(idOrSlug)] };
  }

  return { clause: "slug = ?", args: [idOrSlug] };
}

export function registerScenarioCommands(program: Command): void {
  const scenario = program.command("scenario").description("Scenario management commands");

  scenario
    .command("generate")
    .description("Print prompt contract for scenario generation")
    .action(() => {
      console.log(buildScenarioGenerationPrompt());
    });

  scenario
    .command("add")
    .description("Add a scenario to the ledger")
    .option("--title <title>", "Scenario title")
    .option("--content <text>", "Scenario markdown content")
    .option("--content-file <path>", "Read scenario markdown from file")
    .option("--slug <slug>", "Stable scenario slug")
    .option("--priority <priority>", "low|medium|high|critical", "medium")
    .option("--tags <tags>", "Comma-separated tags")
    .option("--source-prompt <text>", "Prompt/ticket source context")
    .action((options: ScenarioAddOptions, command: Command) => {
      if (!options.title?.trim()) {
        throw new Error("--title is required.");
      }

      const priority = (options.priority ?? "medium").toLowerCase();
      if (!ALLOWED_PRIORITIES.has(priority)) {
        throw new Error("--priority must be one of: low, medium, high, critical");
      }

      const content = resolveScenarioContent(options);
      if (!content) {
        throw new Error("Scenario content cannot be empty.");
      }

      const slug = options.slug?.trim() || slugify(options.title);
      if (!slug) {
        throw new Error("Unable to derive slug. Provide --slug explicitly.");
      }

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const insert = ctx.db.query(
          `INSERT INTO scenarios
            (slug, title, content, source_prompt, status, priority, tags, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'draft', ?, ?, unixepoch(), unixepoch())`,
        );

        const result = insert.run(
          slug,
          options.title.trim(),
          content,
          options.sourcePrompt?.trim() || null,
          priority,
          parseTags(options.tags),
        );

        console.log(`Scenario created: id=${result.lastInsertRowid} slug=${slug} status=draft`);
      } catch (error) {
        const message = String(error instanceof Error ? error.message : error);
        if (message.includes("UNIQUE") && message.includes("scenarios.slug")) {
          throw new Error(`Scenario slug already exists: ${slug}`);
        }

        throw error;
      } finally {
        ctx.db.close();
      }
    });

  scenario
    .command("list")
    .description("List scenarios")
    .option("--status <status>", "Filter by scenario status")
    .option("--json", "Print JSON output")
    .action((options: ScenarioListOptions, command: Command) => {
      if (options.status && !ALLOWED_SCENARIO_STATUS.has(options.status)) {
        throw new Error(`Unknown status: ${options.status}`);
      }

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const rows = options.status
          ? ctx.db
              .query<Record<string, unknown>, [string]>(
                `SELECT id, slug, title, status, priority, tags, created_at, updated_at
                 FROM scenarios
                 WHERE status = ?
                 ORDER BY id ASC`,
              )
              .all(options.status)
          : ctx.db
              .query<Record<string, unknown>, []>(
                `SELECT id, slug, title, status, priority, tags, created_at, updated_at
                 FROM scenarios
                 ORDER BY id ASC`,
              )
              .all();

        const normalized = rows.map((row) => ({
          ...row,
          tags: safeJsonArray(String(row.tags ?? "[]")),
        }));

        if (options.json) {
          console.log(JSON.stringify(normalized, null, 2));
          return;
        }

        printScenarioRows(rows);
      } finally {
        ctx.db.close();
      }
    });

  scenario
    .command("next")
    .description("Get the next ready scenario by priority")
    .option("--json", "Print JSON output")
    .action((options: ScenarioNextOptions, command: Command) => {
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const row = ctx.db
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
          if (options.json) {
            console.log("null");
            return;
          }

          console.log("No ready scenarios found.");
          return;
        }

        const normalized = {
          ...row,
          tags: safeJsonArray(String(row.tags ?? "[]")),
        };

        if (options.json) {
          console.log(JSON.stringify(normalized, null, 2));
          return;
        }

        console.log("Next scenario in queue:");
        console.log(`ID: ${normalized.id}`);
        console.log(`Slug: ${normalized.slug}`);
        console.log(`Title: ${normalized.title}`);
        console.log(`Status: ${normalized.status}`);
        console.log(`Priority: ${normalized.priority}`);
        console.log(`Tags: ${(normalized.tags as unknown[]).join(", ") || "-"}`);
        console.log(`Source prompt: ${normalized.source_prompt ?? "-"}`);
        console.log("");
        console.log(`Next step: stl explore start ${normalized.id}`);
      } finally {
        ctx.db.close();
      }
    });

  scenario
    .command("get")
    .description("Get a scenario by ID or slug")
    .argument("<id-or-slug>")
    .option("--json", "Print JSON output")
    .action((idOrSlug: string, options: ScenarioGetOptions, command: Command) => {
      const { clause, args } = resolveScenarioWhereClause(idOrSlug);

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const row = ctx.db
          .query<Record<string, unknown>, [string | number]>(
            `SELECT id, slug, title, content, source_prompt, status, priority, tags, created_at, updated_at
             FROM scenarios
             WHERE ${clause}
             LIMIT 1`,
          )
          .get(...args);

        if (!row) {
          throw new Error(`Scenario not found: ${idOrSlug}`);
        }

        const normalized = {
          ...row,
          tags: safeJsonArray(String(row.tags ?? "[]")),
        };

        if (options.json) {
          console.log(JSON.stringify(normalized, null, 2));
          return;
        }

        console.log(`ID: ${normalized.id}`);
        console.log(`Slug: ${normalized.slug}`);
        console.log(`Title: ${normalized.title}`);
        console.log(`Status: ${normalized.status}`);
        console.log(`Priority: ${normalized.priority}`);
        console.log(`Tags: ${(normalized.tags as unknown[]).join(", ") || "-"}`);
        console.log(`Source prompt: ${normalized.source_prompt ?? "-"}`);
        console.log("");
        console.log(String(normalized.content ?? ""));
      } finally {
        ctx.db.close();
      }
    });

  scenario
    .command("set-status")
    .description("Set scenario status")
    .argument("<id-or-slug>")
    .argument("<status>")
    .action((idOrSlug: string, status: string, command: Command) => {
      if (!ALLOWED_SCENARIO_STATUS.has(status)) {
        throw new Error(`Invalid status: ${status}`);
      }

      const { clause, args } = resolveScenarioWhereClause(idOrSlug);
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const result = ctx.db
          .query(
            `UPDATE scenarios
             SET status = ?, updated_at = unixepoch()
             WHERE ${clause}`,
          )
          .run(status, ...args);

        if (result.changes === 0) {
          throw new Error(`Scenario not found: ${idOrSlug}`);
        }

        console.log(`Scenario ${idOrSlug} status updated to ${status}`);
      } finally {
        ctx.db.close();
      }
    });
}
