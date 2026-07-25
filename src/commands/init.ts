import type { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb, resolveLedgerPath } from "../db/client";
import { runMigrations } from "../db/migrations";

const DEFAULT_SETTINGS: Array<{ key: string; value: string }> = [
  { key: "vnc_enabled", value: "0" },
  { key: "base_display", value: "99" },
  { key: "evidence_enabled", value: "1" },
];

export function registerInitCommand(program: Command): void {
  program
    .command("init")
    .description("Create .ledger/ledger.db in the current repository")
    .action((_, command) => {
      const ledgerPath = resolveLedgerPath({
        ledgerOverride: resolveLedgerOverride(command),
        createIfMissing: true,
      });

      const ctx = openDb({ ledgerOverride: ledgerPath, createIfMissing: true });

      try {
        const migrationResult = runMigrations(ctx.db);
        const insertSetting = ctx.db.query(
          "INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, unixepoch())",
        );

        for (const setting of DEFAULT_SETTINGS) {
          insertSetting.run(setting.key, setting.value);
        }

        const migrationMessage = migrationResult.applied.length
          ? `Applied migrations: ${migrationResult.applied.join(", ")}`
          : "Ledger already up to date.";

        console.log(`Ledger ready at ${ledgerPath}`);
        console.log(migrationMessage);
      } finally {
        ctx.db.close();
      }
    });
}
