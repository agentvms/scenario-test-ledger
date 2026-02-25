import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb } from "../db/client";
import { addRunNote, listRunNotes, resolveRunNote } from "../notes/store";

interface NotesAddOptions {
  run?: string;
  note?: string;
  time?: string;
  author?: string;
  json?: boolean;
}

interface NotesListOptions {
  run?: string;
  openOnly?: boolean;
  json?: boolean;
}

interface NotesResolveOptions {
  note?: string;
  json?: boolean;
}

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function parsePositiveInteger(value: string | undefined, optionName: string): number {
  if (!value || !/^\d+$/.test(value)) {
    throw new Error(`${optionName} must be a positive integer.`);
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${optionName} must be a positive integer.`);
  }

  return parsed;
}

function parseNonNegativeNumber(value: string | undefined, optionName: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(value)) {
    throw new Error(`${optionName} must be a non-negative number.`);
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${optionName} must be a non-negative number.`);
  }

  return parsed;
}

function formatTimestampSeconds(seconds: number | null): string {
  if (seconds === null || seconds === undefined) {
    return "-";
  }

  return Number(seconds).toFixed(3).replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
}

export function registerNotesCommands(program: Command): void {
  const notes = program.command("notes").description("Manage persisted run notes");

  notes
    .command("add")
    .description("Add a note for a specific run")
    .requiredOption("--run <id>", "Run ID")
    .requiredOption("--note <text>", "Note text")
    .option("--time <seconds>", "Optional video timestamp in seconds")
    .option("--author <name>", "Optional author identifier")
    .option("--json", "Emit JSON output")
    .action((options: NotesAddOptions, command: Command) => {
      const runId = parsePositiveInteger(options.run, "--run");
      const noteText = options.note?.trim();
      if (!noteText) {
        throw new Error("--note cannot be empty.");
      }

      const timestampSeconds = parseNonNegativeNumber(options.time, "--time");
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const note = addRunNote(ctx.db, {
          runId,
          noteText,
          timestampSeconds,
          author: options.author,
        });

        if (options.json) {
          console.log(JSON.stringify({ note }, null, 2));
          return;
        }

        console.log(
          `Note added: id=${note.id} run=${note.testRunId} status=${note.status} time=${formatTimestampSeconds(note.timestampSeconds)}s`,
        );
      } finally {
        ctx.db.close();
      }
    });

  notes
    .command("list")
    .description("List notes for a specific run")
    .requiredOption("--run <id>", "Run ID")
    .option("--open-only", "Show only unresolved notes")
    .option("--json", "Emit JSON output")
    .action((options: NotesListOptions, command: Command) => {
      const runId = parsePositiveInteger(options.run, "--run");
      const openOnly = process.argv.includes("--open-only");
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const notesRows = listRunNotes(ctx.db, { runId, openOnly });

        if (options.json) {
          console.log(
            JSON.stringify(
              {
                runId,
                openOnly,
                notes: notesRows,
              },
              null,
              2,
            ),
          );
          return;
        }

        if (notesRows.length === 0) {
          console.log(`No notes found for run ${runId}.`);
          return;
        }

        console.log(["ID", "STATUS", "TIME(s)", "AUTHOR", "NOTE"].join("\t"));
        for (const note of notesRows) {
          console.log(
            [
              note.id,
              note.status,
              formatTimestampSeconds(note.timestampSeconds),
              note.author ?? "-",
              note.noteText,
            ].join("\t"),
          );
        }
      } finally {
        ctx.db.close();
      }
    });

  notes
    .command("resolve")
    .description("Mark a note as resolved")
    .requiredOption("--note <id>", "Note ID")
    .option("--json", "Emit JSON output")
    .action((options: NotesResolveOptions, command: Command) => {
      const noteId = parsePositiveInteger(options.note, "--note");
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const result = resolveRunNote(ctx.db, noteId);
        if (!result) {
          throw new Error(`Note not found: ${noteId}`);
        }

        if (options.json) {
          console.log(JSON.stringify({ changed: result.changed, note: result.note }, null, 2));
          return;
        }

        console.log(
          `Note ${result.note.id} status=${result.note.status} (changed=${result.changed ? "yes" : "no"})`,
        );
      } finally {
        ctx.db.close();
      }
    });
}
