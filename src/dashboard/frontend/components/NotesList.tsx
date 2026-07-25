import { useState } from "react";
import { formatDate } from "../lib/api";
import { Badge } from "./Badge";
import type { RunNote } from "../lib/types";

interface NotesListProps {
  notes: RunNote[];
  onResolve: (id: number) => void;
  onAdd: (body: string) => void;
}

export function NotesList({ notes, onResolve, onAdd }: NotesListProps) {
  const [showForm, setShowForm] = useState(false);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSubmitting(true);
    try {
      await onAdd(text.trim());
      setText("");
      setShowForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      {notes.map((note) => (
        <div key={note.id} className="note-item">
          <div className="note-text">
            <Badge status={note.status} />
            {note.noteText}
          </div>
          <div className="note-meta">
            {[note.author, formatDate(note.createdAt)].filter(Boolean).join(" · ")}
            {note.status === "resolved" && note.resolvedAt
              ? ` · resolved ${formatDate(note.resolvedAt)}`
              : ""}
          </div>
          {note.status === "open" && (
            <div className="note-actions">
              <button type="button" className="resolve-btn" onClick={() => onResolve(note.id)}>
                resolve
              </button>
            </div>
          )}
        </div>
      ))}

      {showForm ? (
        <form className="add-form open" onSubmit={handleSubmit}>
          <textarea
            className="inline-form"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Note text…"
            rows={2}
            autoFocus
          />
          <div className="inline-form">
            <button type="submit" className="action-btn" disabled={submitting || !text.trim()}>
              Add note
            </button>
            <button type="button" className="action-btn" onClick={() => { setShowForm(false); setText(""); }}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="add-form-btn" onClick={() => setShowForm(true)}>
          + add note
        </button>
      )}
    </div>
  );
}
