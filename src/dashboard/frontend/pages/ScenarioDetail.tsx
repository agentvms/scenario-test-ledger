import { useEffect, useState } from "react";
import { addScenarioNote, deleteAnnotation, formatDate, resolveNote, useDashboardData } from "../lib/api";
import { AnnotationsList } from "../components/AnnotationsList";
import { Badge } from "../components/Badge";
import { EvidenceGrid } from "../components/EvidenceGrid";
import { Header } from "../components/Header";
import { NotesList } from "../components/NotesList";
import { Panel } from "../components/Panel";
import type { ScenarioData, TestRun } from "../lib/types";

function getScenarioId(): number | null {
  const match = /\/scenarios\/(\d+)/.exec(window.location.pathname);
  if (!match) return null;
  return parseInt(match[1], 10);
}

function getLatestStatus(scenario: ScenarioData): string {
  const allRuns = scenario.codifiedTests.flatMap((ct) => ct.runs);
  if (allRuns.length === 0) return scenario.status || "draft";
  return allRuns[allRuns.length - 1].status;
}

function getLatestRun(scenario: ScenarioData): TestRun | null {
  const allRuns = scenario.codifiedTests.flatMap((ct) => ct.runs);
  return allRuns.length > 0 ? allRuns[allRuns.length - 1] : null;
}

export function ScenarioDetail() {
  const { data, error, refresh } = useDashboardData();
  const scenarioId = getScenarioId();

  const scenario = data?.scenarios.find((s) => s.id === scenarioId) ?? null;
  const latestStatus = scenario ? getLatestStatus(scenario) : null;
  const latestRun = scenario ? getLatestRun(scenario) : null;

  useEffect(() => {
    if (scenario) {
      document.title = `#${scenario.id} ${scenario.title} — STL`;
    }
  }, [scenario]);

  const handleResolveNote = async (noteId: number) => {
    await resolveNote(noteId);
    refresh();
  };

  const handleAddNote = async (body: string) => {
    if (!scenario) return;
    await addScenarioNote(scenario.id, body);
    refresh();
  };

  const handleDeleteAnnotation = async (annotationId: number) => {
    await deleteAnnotation(annotationId);
    refresh();
  };

  const borderColor =
    latestStatus === "passed"
      ? "var(--green)"
      : latestStatus === "failed" || latestStatus === "error"
        ? "var(--red)"
        : "var(--border-mid)";

  const allRunNotes = scenario?.codifiedTests.flatMap((ct) => ct.runs.flatMap((r) => r.notes)) ?? [];
  const allAnnotations = scenario?.codifiedTests.flatMap((ct) => ct.runs.flatMap((r) => r.annotations)) ?? [];

  return (
    <>
      <Header meta={data ? `${data.scenarios.length} scenario${data.scenarios.length !== 1 ? "s" : ""}` : undefined} />
      <main className="main-container">
        {/* Breadcrumb */}
        <nav style={{ fontSize: "11px", color: "var(--text-dim)", marginBottom: "4px" }}>
          <a href="/">Dashboard</a>
          <span style={{ margin: "0 6px" }}>/</span>
          <span style={{ color: "var(--text)" }}>
            {scenario ? `#${scenario.id} ${scenario.title}` : `Scenario ${scenarioId}`}
          </span>
        </nav>

        {error && (
          <div style={{ color: "var(--red)", padding: "12px", background: "var(--red-bg)", borderRadius: "var(--r)" }}>
            Error: {error}
          </div>
        )}
        {!data && !error && (
          <div style={{ color: "var(--text-dim)", padding: "16px" }}>Loading…</div>
        )}
        {data && !scenario && (
          <div style={{ color: "var(--red)", padding: "16px" }}>
            Scenario #{scenarioId} not found.{" "}
            <a href="/">← Back to Dashboard</a>
          </div>
        )}

        {scenario && (
          <article
            className="scenario"
            style={{
              borderLeft: `4px solid ${borderColor}`,
              boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)",
            }}
          >
            {/* Header section */}
            <div style={{ padding: "24px 32px", borderBottom: "1px solid var(--border)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
                {latestStatus && <Badge status={latestStatus} />}
                <span style={{ fontSize: "11px", color: "var(--text-dim)", fontFamily: "var(--font)" }}>
                  #{scenario.id}
                </span>
              </div>
              <h2
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: "22px",
                  fontWeight: 700,
                  color: "var(--text-hi)",
                  lineHeight: 1.3,
                  marginBottom: "12px",
                }}
              >
                {scenario.title}
              </h2>
              {latestRun && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "var(--text-dim)" }}>
                  <span
                    style={{
                      width: "8px",
                      height: "8px",
                      borderRadius: "50%",
                      background: latestStatus === "failed" ? "var(--red)" : "var(--green)",
                      flexShrink: 0,
                    }}
                  />
                  Run #{latestRun.id}
                  {latestRun.status === "failed" ? " FAILED" : latestRun.status === "passed" ? " PASSED" : ""}
                  {latestRun.completedAt && ` · ${formatDate(latestRun.completedAt)}`}
                </div>
              )}
            </div>

            {/* Latest evidence */}
            {latestRun && (latestRun.evidence.screenshots.length > 0 || latestRun.evidence.videos.length > 0) && (
              <div style={{ padding: "24px 32px", borderBottom: "1px solid var(--border)" }}>
                <div
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    color: "var(--text-dim)",
                    marginBottom: "12px",
                  }}
                >
                  Evidence — Latest Run
                </div>
                <EvidenceGrid run={latestRun} onAnnotationSaved={refresh} />
              </div>
            )}

            {/* All runs list */}
            {(() => {
              let runIdx = 0;
              const allRunItems: Array<{ run: TestRun; num: number }> = [];
              for (const ct of scenario.codifiedTests) {
                for (const run of ct.runs) {
                  runIdx++;
                  allRunItems.push({ run, num: runIdx });
                }
              }
              if (allRunItems.length <= 1) return null;
              return (
                <div style={{ borderBottom: "1px solid var(--border)" }}>
                  <Panel title="Run History" count={allRunItems.length} defaultOpen={false}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      {allRunItems.map(({ run, num }) => (
                        <div
                          key={run.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "6px 0",
                            borderBottom: "1px solid var(--border)",
                            fontSize: "12px",
                          }}
                        >
                          <span
                            style={{
                              width: "7px",
                              height: "7px",
                              borderRadius: "50%",
                              background:
                                run.status === "passed"
                                  ? "var(--green)"
                                  : run.status === "failed"
                                    ? "var(--red)"
                                    : "var(--slate)",
                              flexShrink: 0,
                            }}
                          />
                          <span style={{ color: "var(--text-hi)", minWidth: "60px" }}>Run #{num}</span>
                          <Badge status={run.status} />
                          {run.completedAt && (
                            <span style={{ color: "var(--text-dim)", fontSize: "10px" }}>
                              {formatDate(run.completedAt)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </Panel>
                </div>
              );
            })()}

            {/* Notes panels */}
            <div style={{ borderBottom: "1px solid var(--border)" }}>
              <Panel title="Run Notes" count={allRunNotes.length} defaultOpen={allRunNotes.length > 0}>
                <NotesList notes={allRunNotes} onResolve={handleResolveNote} onAdd={handleAddNote} />
              </Panel>
            </div>

            <div style={{ borderBottom: "1px solid var(--border)" }}>
              <Panel title="Annotations" count={allAnnotations.length} defaultOpen={false}>
                <AnnotationsList annotations={allAnnotations} onDelete={handleDeleteAnnotation} />
              </Panel>
            </div>

            {/* Scenario notes (persistent context) */}
            <div style={{ padding: "24px 32px", background: "var(--bg)" }}>
              <div
                style={{
                  fontSize: "10px",
                  fontWeight: 700,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: "var(--text-dim)",
                  marginBottom: "12px",
                }}
              >
                Scenario Notes
              </div>
              <NotesList
                notes={scenario.scenarioNotes}
                onResolve={handleResolveNote}
                onAdd={handleAddNote}
              />
            </div>
          </article>
        )}
      </main>
    </>
  );
}
