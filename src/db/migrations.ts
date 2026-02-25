import type { Database } from "bun:sqlite";
import { SCHEMA_INDEX_SQL, SCHEMA_TABLE_SQL } from "./schema";

export interface Migration {
  id: string;
  description: string;
  up: (db: Database) => void;
}

function hasColumn(db: Database, tableName: string, columnName: string): boolean {
  const rows = db.query<{ name: string }, []>(`PRAGMA table_info(${tableName})`).all();
  return rows.some((row) => row.name === columnName);
}

const migrations: Migration[] = [
  {
    id: "001_initial_schema",
    description: "Create all base ledger tables and indexes",
    up: (db) => {
      for (const sql of SCHEMA_TABLE_SQL) {
        db.exec(sql);
      }

      for (const sql of SCHEMA_INDEX_SQL) {
        db.exec(sql);
      }
    },
  },
  {
    id: "002_add_test_runs_step_delay_ms",
    description: "Add step_delay_ms column to test_runs",
    up: (db) => {
      if (!hasColumn(db, "test_runs", "step_delay_ms")) {
        db.exec("ALTER TABLE test_runs ADD COLUMN step_delay_ms INTEGER NOT NULL DEFAULT 0");
      }
    },
  },
  {
    id: "003_add_run_notes_and_annotations",
    description: "Add run_notes and run_annotations tables with supporting indexes",
    up: (db) => {
      db.exec(`CREATE TABLE IF NOT EXISTS run_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scenario_id INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
        test_run_id INTEGER REFERENCES test_runs(id) ON DELETE SET NULL,
        timestamp_seconds REAL,
        note_text TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
        author TEXT,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        resolved_at INTEGER
      )`);

      db.exec(`CREATE TABLE IF NOT EXISTS run_annotations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        test_run_id INTEGER NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
        timestamp_seconds REAL NOT NULL,
        note_text TEXT NOT NULL DEFAULT '',
        drawing_payload TEXT NOT NULL DEFAULT '{}',
        screenshot_path TEXT,
        author TEXT,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        deleted_at INTEGER
      )`);

      db.exec("CREATE INDEX IF NOT EXISTS idx_run_notes_scenario_id ON run_notes(scenario_id)");
      db.exec("CREATE INDEX IF NOT EXISTS idx_run_notes_test_run_id ON run_notes(test_run_id)");
      db.exec("CREATE INDEX IF NOT EXISTS idx_run_notes_status ON run_notes(status)");
      db.exec(
        "CREATE INDEX IF NOT EXISTS idx_run_annotations_test_run_id ON run_annotations(test_run_id)",
      );
      db.exec(
        "CREATE INDEX IF NOT EXISTS idx_run_annotations_deleted_at ON run_annotations(deleted_at)",
      );
    },
  },
];

function ensureMigrationTable(db: Database): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    description TEXT NOT NULL,
    applied_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`);
}

export function runMigrations(db: Database): {
  applied: string[];
  skipped: string[];
} {
  ensureMigrationTable(db);

  const rows = db
    .query<{ id: string }, []>("SELECT id FROM schema_migrations")
    .all();
  const appliedSet = new Set(rows.map((row) => row.id));

  const applied: string[] = [];
  const skipped: string[] = [];

  db.exec("BEGIN");
  try {
    for (const migration of migrations) {
      if (appliedSet.has(migration.id)) {
        skipped.push(migration.id);
        continue;
      }

      migration.up(db);
      db
        .query("INSERT INTO schema_migrations (id, description) VALUES (?, ?)")
        .run(migration.id, migration.description);
      applied.push(migration.id);
    }

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  return { applied, skipped };
}
