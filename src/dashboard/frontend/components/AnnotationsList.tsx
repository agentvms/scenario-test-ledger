import { formatDate, formatHHMMSS } from "../lib/api";
import type { RunAnnotation } from "../lib/types";

interface AnnotationsListProps {
  annotations: RunAnnotation[];
  onDelete: (id: number) => void;
}

export function AnnotationsList({ annotations, onDelete }: AnnotationsListProps) {
  if (annotations.length === 0) {
    return <div className="note-meta" style={{ padding: "4px 0" }}>No annotations yet.</div>;
  }

  return (
    <div>
      {annotations.map((ann, idx) => (
        <div key={ann.id} className="annotation-item">
          <div className="note-text">
            <span style={{ color: "var(--text-dim)", minWidth: "20px", display: "inline-block" }}>
              {idx + 1}.
            </span>
            <span style={{ color: "var(--primary)", fontSize: "10px" }}>
              {formatHHMMSS(ann.timestampSeconds)}
            </span>
            {ann.noteText && <span>{ann.noteText}</span>}
            {ann.screenshotPath && (
              <a href={`/${ann.screenshotPath}`} target="_blank" rel="noreferrer" style={{ fontSize: "10px" }}>
                [screenshot]
              </a>
            )}
          </div>
          <div className="note-meta">
            {[ann.author, formatDate(ann.createdAt)].filter(Boolean).join(" · ")}
          </div>
          <div className="note-actions">
            <button type="button" className="delete-btn" onClick={() => onDelete(ann.id)}>
              delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
