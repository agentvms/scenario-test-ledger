import { Database } from "bun:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";

export const LEDGER_DIRNAME = ".ledger";
export const LEDGER_FILENAME = "ledger.db";

export interface DbContext {
  db: Database;
  ledgerPath: string;
  ledgerDir: string;
}

export interface ResolveLedgerOptions {
  ledgerOverride?: string;
  startDir?: string;
  createIfMissing?: boolean;
}

function normalizeOverridePath(ledgerOverride: string): string {
  const candidate = isAbsolute(ledgerOverride)
    ? ledgerOverride
    : resolve(process.cwd(), ledgerOverride);

  if (candidate.endsWith(".db")) {
    return candidate;
  }

  return join(candidate, LEDGER_FILENAME);
}

function discoverLedgerPath(startDir: string): string | null {
  let current = resolve(startDir);

  while (true) {
    const candidate = join(current, LEDGER_DIRNAME, LEDGER_FILENAME);
    if (existsSync(candidate)) {
      return candidate;
    }

    const parent = dirname(current);
    if (parent === current) {
      return null;
    }

    current = parent;
  }
}

export function resolveLedgerPath(options: ResolveLedgerOptions = {}): string {
  const { ledgerOverride, startDir = process.cwd(), createIfMissing = false } = options;

  let ledgerPath = ledgerOverride
    ? normalizeOverridePath(ledgerOverride)
    : discoverLedgerPath(startDir);

  if (!ledgerPath) {
    if (!createIfMissing) {
      throw new Error(
        "Ledger database not found. Run `stl init` in this repo, or pass `--ledger <path>`.",
      );
    }

    ledgerPath = join(resolve(startDir), LEDGER_DIRNAME, LEDGER_FILENAME);
  }

  const ledgerDir = dirname(ledgerPath);
  if (createIfMissing && !existsSync(ledgerDir)) {
    mkdirSync(ledgerDir, { recursive: true });
  }

  return ledgerPath;
}

export function openDb(options: ResolveLedgerOptions = {}): DbContext {
  const ledgerPath = resolveLedgerPath(options);
  const db = new Database(ledgerPath, { create: true, strict: true });
  db.exec("PRAGMA foreign_keys = ON;");

  return {
    db,
    ledgerPath,
    ledgerDir: dirname(ledgerPath),
  };
}

export function withDb<T>(options: ResolveLedgerOptions, fn: (ctx: DbContext) => T): T {
  const ctx = openDb(options);

  try {
    return fn(ctx);
  } finally {
    ctx.db.close();
  }
}
