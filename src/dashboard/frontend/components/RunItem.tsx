import { useState } from "react";
import { addRunNote, deleteAnnotation, formatDate, resolveNote } from "../lib/api";
import { AnnotationsList } from "./AnnotationsList";
import { Badge } from "./Badge";
import { EvidenceGrid } from "./EvidenceGrid";
import { NotesList } from "./NotesList";
import { Panel } from "./Panel";
import type { TestRun } from "../lib/types";

interface RunItemProps {
  run: TestRun;
  runNumber: number;
  onDataChanged: () => void;
}

export function RunItem({ run, runNumber, onDataChanged }: RunItemProps) {
  const [showEvidence, setShowEvidence] = useState(false);

  const evidenceCount = run.evidence.screenshots.length + run.evidence.videos.length;
  const openNotes = run.notes.filter((n) => n.status === "open").length;
  const allNotes = run.notes;

  const handleResolveNote = async (noteId: number) => {
    await resolveNote(noteId);
    onDataChanged();
  };

  const handleAddNote = async (body: string) => {
    await addRunNote(run.id, body);
    onDataChanged();
  };

  const handleDeleteAnnotation = async (annotationId: number) => {
    await deleteAnnotation(annotationId);
    onDataChanged();
  };

  return (
    <div className={`run-item status-${run.status}`}>
      <div className="run-row">
        <span className="run-status-dot" />
        <span className="run-id">Run #{runNumber}</span>
        <Badge status={run.status} />
        {run.completedAt && (
          <span className="run-date">{formatDate(run.completedAt)}</span>
        )}
        {evidenceCount > 0 && (
          <button
            type="button"
            className="evidence-toggle-btn"
            onClick={() => setShowEvidence((v) => !v)}
          >
            {showEvidence ? "Hide" : `${evidenceCount} file${evidenceCount !== 1 ? "s" : ""}`}
          </button>
        )}
        {openNotes > 0 && (
          <span className="chip chip-alert">{openNotes} note{openNotes !== 1 ? "s" : ""}</span>
        )}
      </div>

      {showEvidence && (
        <div className="evidence-section open">
          <EvidenceGrid run={run} onAnnotationSaved={onDataChanged} />
        </div>
      )}

      <div className="run-panels">
        {allNotes.length > 0 && (
          <Panel title="Notes" count={allNotes.length} defaultOpen={false}>
            <NotesList notes={allNotes} onResolve={handleResolveNote} onAdd={handleAddNote} />
          </Panel>
        )}
        {run.annotations.length > 0 && (
          <Panel title="Annotations" count={run.annotations.length} defaultOpen={false}>
            <AnnotationsList annotations={run.annotations} onDelete={handleDeleteAnnotation} />
          </Panel>
        )}
        {allNotes.length === 0 && (
          <Panel title="Notes" count={0} defaultOpen={false}>
            <NotesList notes={[]} onResolve={handleResolveNote} onAdd={handleAddNote} />
          </Panel>
        )}
      </div>
    </div>
  );
}
