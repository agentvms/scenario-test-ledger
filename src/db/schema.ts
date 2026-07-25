export const SCHEMA_TABLE_SQL: string[] = [
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,

  `CREATE TABLE IF NOT EXISTS scenarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    source_prompt TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
      'draft','ready','exploring','explore_failed','explored','codifying','codified','running','passing','failing','requires_bug_fix'
    )),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
    tags TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,

  `CREATE TABLE IF NOT EXISTS explorations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scenario_id INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','passed','failed')),
    notes TEXT,
    actions TEXT NOT NULL DEFAULT '[]',
    dom_observations TEXT NOT NULL DEFAULT '[]',
    error_details TEXT,
    agent_id TEXT,
    started_at INTEGER,
    completed_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,

  `CREATE TABLE IF NOT EXISTS codified_tests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scenario_id INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    exploration_id INTEGER NOT NULL REFERENCES explorations(id) ON DELETE CASCADE,
    content TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','outdated','deprecated')),
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,

  `CREATE TABLE IF NOT EXISTS test_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codified_test_id INTEGER NOT NULL REFERENCES codified_tests(id) ON DELETE CASCADE,
    scenario_id INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','passed','failed','error')),
    attempt INTEGER NOT NULL DEFAULT 1,
    step_delay_ms INTEGER NOT NULL DEFAULT 0,
    exit_code INTEGER,
    stdout TEXT,
    stderr TEXT,
    vnc_session_id INTEGER REFERENCES vnc_sessions(id),
    started_at INTEGER,
    completed_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,

  `CREATE TABLE IF NOT EXISTS evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    test_run_id INTEGER NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('screenshot','video')),
    file_path TEXT NOT NULL,
    step_name TEXT,
    size_bytes INTEGER,
    captured_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,

  `CREATE TABLE IF NOT EXISTS run_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scenario_id INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    test_run_id INTEGER REFERENCES test_runs(id) ON DELETE SET NULL,
    timestamp_seconds REAL,
    note_text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
    author TEXT,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    resolved_at INTEGER
  )`,

  `CREATE TABLE IF NOT EXISTS run_annotations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    test_run_id INTEGER NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    timestamp_seconds REAL NOT NULL,
    note_text TEXT NOT NULL DEFAULT '',
    drawing_payload TEXT NOT NULL DEFAULT '{}',
    screenshot_path TEXT,
    author TEXT,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    deleted_at INTEGER
  )`,

  `CREATE TABLE IF NOT EXISTS bug_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scenario_id INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    test_run_id INTEGER REFERENCES test_runs(id),
    external_id TEXT,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,

  `CREATE TABLE IF NOT EXISTS vnc_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    display_number INTEGER NOT NULL,
    vnc_port INTEGER NOT NULL,
    ws_port INTEGER NOT NULL,
    novnc_port INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'starting' CHECK (status IN ('starting','running','stopped','error')),
    pids TEXT NOT NULL DEFAULT '{}',
    started_at INTEGER,
    stopped_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`,
];

export const SCHEMA_INDEX_SQL: string[] = [
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_scenarios_slug ON scenarios(slug)`,
  `CREATE INDEX IF NOT EXISTS idx_scenarios_status ON scenarios(status)`,
  `CREATE INDEX IF NOT EXISTS idx_scenarios_priority ON scenarios(priority)`,
  `CREATE INDEX IF NOT EXISTS idx_explorations_scenario_id ON explorations(scenario_id)`,
  `CREATE INDEX IF NOT EXISTS idx_explorations_status ON explorations(status)`,
  `CREATE INDEX IF NOT EXISTS idx_codified_tests_scenario_id ON codified_tests(scenario_id)`,
  `CREATE INDEX IF NOT EXISTS idx_codified_tests_status ON codified_tests(status)`,
  `CREATE INDEX IF NOT EXISTS idx_test_runs_codified_test_id ON test_runs(codified_test_id)`,
  `CREATE INDEX IF NOT EXISTS idx_test_runs_scenario_id ON test_runs(scenario_id)`,
  `CREATE INDEX IF NOT EXISTS idx_test_runs_status ON test_runs(status)`,
  `CREATE INDEX IF NOT EXISTS idx_evidence_test_run_id ON evidence(test_run_id)`,
  `CREATE INDEX IF NOT EXISTS idx_run_notes_scenario_id ON run_notes(scenario_id)`,
  `CREATE INDEX IF NOT EXISTS idx_run_notes_test_run_id ON run_notes(test_run_id)`,
  `CREATE INDEX IF NOT EXISTS idx_run_notes_status ON run_notes(status)`,
  `CREATE INDEX IF NOT EXISTS idx_run_annotations_test_run_id ON run_annotations(test_run_id)`,
  `CREATE INDEX IF NOT EXISTS idx_run_annotations_deleted_at ON run_annotations(deleted_at)`,
  `CREATE INDEX IF NOT EXISTS idx_bug_reports_scenario_id ON bug_reports(scenario_id)`,
  `CREATE INDEX IF NOT EXISTS idx_bug_reports_status ON bug_reports(status)`,
  `CREATE INDEX IF NOT EXISTS idx_vnc_sessions_status ON vnc_sessions(status)`
];
