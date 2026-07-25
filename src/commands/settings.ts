import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb } from "../db/client";

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function validateSetting(key: string, value: string): void {
  if (key === "base_display") {
    if (!/^\d+$/.test(value)) {
      throw new Error("base_display must be a positive integer");
    }
    return;
  }

  if (key === "vnc_enabled" || key === "evidence_enabled") {
    if (value !== "0" && value !== "1") {
      throw new Error(`${key} must be 0 or 1`);
    }
  }
}

export function registerSettingsCommands(program: Command): void {
  const settings = program.command("settings").description("Manage persisted runtime settings");

  settings
    .command("list")
    .description("List settings")
    .action((_, command: Command) => {
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const rows = ctx.db
          .query<{ key: string; value: string }, []>(
            "SELECT key, value FROM settings ORDER BY key ASC",
          )
          .all();

        if (rows.length === 0) {
          console.log("No settings found.");
          return;
        }

        for (const row of rows) {
          console.log(`${row.key}=${row.value}`);
        }
      } finally {
        ctx.db.close();
      }
    });

  settings
    .command("get")
    .description("Get one setting")
    .argument("<key>")
    .action((key: string, command: Command) => {
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const row = ctx.db
          .query<{ value: string }, [string]>("SELECT value FROM settings WHERE key = ? LIMIT 1")
          .get(key);

        if (!row) {
          throw new Error(`Unknown setting: ${key}`);
        }

        console.log(row.value);
      } finally {
        ctx.db.close();
      }
    });

  settings
    .command("set")
    .description("Set a setting")
    .argument("<key>")
    .argument("<value>")
    .action((key: string, value: string, command: Command) => {
      validateSetting(key, value);

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const result = ctx.db
          .query(
            `INSERT INTO settings (key, value, updated_at)
             VALUES (?, ?, unixepoch())
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = unixepoch()`,
          )
          .run(key, value);

        if (result.changes === 0) {
          throw new Error(`Failed to set ${key}`);
        }

        console.log(`Updated ${key}=${value}`);
      } finally {
        ctx.db.close();
      }
    });
}
