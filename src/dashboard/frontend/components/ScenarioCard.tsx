import { useState } from "react";
import { addScenarioNote, resolveNote } from "../lib/api";
import { Badge } from "./Badge";
import { Chip } from "./Chip";
import { NotesList } from "./NotesList";
import { Panel } from "./Panel";
import { RunItem } from "./RunItem";
import type { ScenarioData } from "../lib/types";

interface ScenarioCardProps {
  scenario: ScenarioData;
  initialOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onDataChanged: () => void;
}

function getScenarioStatus(scenario: ScenarioData): string {
  const allRuns = scenario.codifiedTests.flatMap((ct) => ct.runs);
  if (allRuns.length === 0) return scenario.status || "draft";
  const lastRun = allRuns[allRuns.length - 1];
  return lastRun.status;
}

function isInactive(scenario: ScenarioData): boolean {
  const allRuns = scenario.codifiedTests.flatMap((ct) => ct.runs);
  if (allRuns.length > 0) return false;
  const status = (scenario.status || "").toLowerCase();
  return !["failing", "failed"].includes(status);
}

export function ScenarioCard({ scenario, initialOpen = false, onOpenChange, onDataChanged }: ScenarioCardProps) {
  const [open, setOpen] = useState(initialOpen);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    onOpenChange?.(next);
  };

  const allRuns = scenario.codifiedTests.flatMap((ct) => ct.runs);
  const openNotes = scenario.scenarioNotes.filter((n) => n.status === "open").length;
  const displayStatus = getScenarioStatus(scenario);
  const inactive = isInactive(scenario);

  // Count total run notes (open)
  const runOpenNotes = allRuns.flatMap((r) => r.notes).filter((n) => n.status === "open").length;
  const totalOpenNotes = openNotes + runOpenNotes;

  const handleResolveScenarioNote = async (noteId: number) => {
    await resolveNote(noteId);
    onDataChanged();
  };

  const handleAddScenarioNote = async (body: string) => {
    await addScenarioNote(scenario.id, body);
    onDataChanged();
  };

  // Build run items with global run numbering
  let runGlobalIdx = 0;
  const runItems: Array<{ run: (typeof allRuns)[0]; globalNum: number }> = [];
  for (const ct of scenario.codifiedTests) {
    for (const run of ct.runs) {
      runGlobalIdx++;
      runItems.push({ run, globalNum: runGlobalIdx });
    }
  }

  return (
    <article className={`scenario${inactive ? " is-inactive" : ""}`}>
      <div className="scenario-head" onClick={toggleOpen}>
        <span
          className="material-icons-outlined arrow"
          style={{ fontSize: "16px" }}
          onClick={(e) => { e.stopPropagation(); toggleOpen(); }}
        >
          {open ? "expand_less" : "expand_more"}
        </span>
        <a
          className="title"
          href={`/scenarios/${scenario.id}`}
          onClick={(e) => e.stopPropagation()}
          style={{ textDecoration: "none" }}
        >
          #{scenario.id} — {scenario.title}
        </a>
        <div className="head-right">
          {totalOpenNotes > 0 && (
            <Chip label={`${totalOpenNotes} note${totalOpenNotes !== 1 ? "s" : ""}`} alert />
          )}
          <Badge status={displayStatus} />
          {scenario.priority && scenario.priority !== "medium" && (
            <Badge status={scenario.priority} />
          )}
        </div>
      </div>

      {open && (
        <div className="scenario-body">
          {runItems.length === 0 ? (
            <div className="no-runs">No runs yet.</div>
          ) : (
            <div className="runs-list">
              {runItems.map(({ run, globalNum }) => (
                <RunItem
                  key={run.id}
                  run={run}
                  runNumber={globalNum}
                  onDataChanged={onDataChanged}
                />
              ))}
            </div>
          )}

          <div className="scenario-notes-panel">
            <Panel
              title="Scenario Notes"
              count={scenario.scenarioNotes.length}
              defaultOpen={false}
            >
              <NotesList
                notes={scenario.scenarioNotes}
                onResolve={handleResolveScenarioNote}
                onAdd={handleAddScenarioNote}
              />
            </Panel>
          </div>
        </div>
      )}
    </article>
  );
}
