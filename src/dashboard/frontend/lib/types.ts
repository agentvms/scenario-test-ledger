export interface EvidenceItem {
  id: number;
  test_run_id: number;
  type: "screenshot" | "video";
  file_path: string;
  step_name: string | null;
  size_bytes: number | null;
  captured_at: number;
}

export interface RunNote {
  id: number;
  scenarioId: number;
  testRunId: number | null;
  timestampSeconds: number | null;
  noteText: string;
  status: "open" | "resolved";
  author: string | null;
  createdAt: number;
  resolvedAt: number | null;
}

export interface RunAnnotation {
  id: number;
  testRunId: number;
  timestampSeconds: number;
  noteText: string;
  drawingPayload: unknown;
  screenshotPath: string | null;
  author: string | null;
  createdAt: number;
  deletedAt: number | null;
}

export interface TestRun {
  id: number;
  status: string;
  attempt: number;
  stepDelayMs: number;
  exitCode: number | null;
  stdout: string | null;
  stderr: string | null;
  vncSessionId: number | null;
  startedAt: number | null;
  completedAt: number | null;
  createdAt: number;
  evidence: {
    screenshots: EvidenceItem[];
    videos: EvidenceItem[];
  };
  notes: RunNote[];
  annotations: RunAnnotation[];
}

export interface CodifiedTest {
  id: number;
  explorationId: number;
  status: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  runs: TestRun[];
}

export interface Exploration {
  id: number;
  status: string;
  notes: string | null;
  actions: unknown[];
  domObservations: unknown[];
  errorDetails: string | null;
  agentId: string | null;
  startedAt: number | null;
  completedAt: number | null;
  createdAt: number;
}

export interface BugReport {
  id: number;
  testRunId: number | null;
  externalId: string | null;
  title: string;
  description: string | null;
  status: string;
  createdAt: number;
  updatedAt: number;
}

export interface ScenarioData {
  id: number;
  slug: string;
  title: string;
  content: string;
  sourcePrompt: string | null;
  status: string;
  priority: string;
  tags: unknown[];
  createdAt: number;
  updatedAt: number;
  explorations: Exploration[];
  codifiedTests: CodifiedTest[];
  bugs: BugReport[];
  scenarioNotes: RunNote[];
}

export interface DashboardSummary {
  scenarios: number;
  explorations: number;
  codifiedTests: number;
  runs: number;
  passedRuns: number;
  failedRuns: number;
  evidenceFiles: number;
  bugReports: number;
  openNotes: number;
  annotations: number;
}

export interface DashboardData {
  generatedAt: string;
  summary: DashboardSummary;
  scenarios: ScenarioData[];
}

export interface SpecGroup {
  name: string;
  screenshots: string[];
  videos: string[];
}
