import { useCallback, useEffect, useRef, useState } from "react";
import { addAnnotation, formatHHMMSS } from "../lib/api";

interface Stroke {
  tool: "draw" | "erase";
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
}

interface AnnotationModalProps {
  videoEl: HTMLVideoElement;
  runId: number;
  onClose: () => void;
  onSave: () => void;
}

export function AnnotationModal({ videoEl, runId, onClose, onSave }: AnnotationModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<"draw" | "erase">("draw");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [currentStroke, setCurrentStroke] = useState<Stroke | null>(null);
  const [noteText, setNoteText] = useState("");
  const [saving, setSaving] = useState(false);
  const isDrawingRef = useRef(false);
  const timestampRef = useRef(videoEl.currentTime);

  // Capture frame to canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set canvas size to video natural size or a sensible fallback
    const w = videoEl.videoWidth || 1280;
    const h = videoEl.videoHeight || 720;
    canvas.width = w;
    canvas.height = h;

    // Draw the current video frame
    ctx.drawImage(videoEl, 0, 0, w, h);
  }, [videoEl]);

  const redraw = useCallback((strokesToDraw: Stroke[], current: Stroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Redraw video frame
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

    const allStrokes = current ? [...strokesToDraw, current] : strokesToDraw;
    for (const stroke of allStrokes) {
      if (stroke.points.length < 2) continue;
      ctx.save();
      if (stroke.tool === "erase") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
        ctx.lineWidth = 24;
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
      }
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [videoEl]);

  const getCanvasPoint = (e: React.MouseEvent | React.TouchEvent): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    if ("touches" in e) {
      const touch = e.touches[0];
      if (!touch) return null;
      return {
        x: (touch.clientX - rect.left) * scaleX,
        y: (touch.clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    const pt = getCanvasPoint(e);
    if (!pt) return;
    isDrawingRef.current = true;
    const stroke: Stroke = {
      tool,
      points: [pt],
      color: "#f47090",
      width: 3,
    };
    setCurrentStroke(stroke);
  };

  const handlePointerMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawingRef.current || !currentStroke) return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    if (!pt) return;
    const updated = { ...currentStroke, points: [...currentStroke.points, pt] };
    setCurrentStroke(updated);
    redraw(strokes, updated);
  };

  const handlePointerUp = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (!isDrawingRef.current || !currentStroke) return;
    isDrawingRef.current = false;
    const finished = currentStroke;
    setStrokes((prev) => [...prev, finished]);
    setCurrentStroke(null);
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    try {
      const screenshotDataUrl = canvas.toDataURL("image/png");
      const drawingPayload = strokes.map((s) => ({ tool: s.tool, points: s.points }));
      await addAnnotation(runId, timestampRef.current, noteText || undefined, drawingPayload, screenshotDataUrl);
      onSave();
    } finally {
      setSaving(false);
    }
  };

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const frameLabel = `FRAME ${formatHHMMSS(timestampRef.current)}`;

  return (
    <div className="annot-modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="annot-modal">
        {/* Header */}
        <div className="annot-header">
          <span className="material-icons-outlined annot-header-icon">screenshot_region</span>
          <span className="annot-header-title">Scenario Test Ledger / Frame Annotation</span>
          <span className="badge badge-running" style={{ fontSize: "9px", letterSpacing: "0.1em" }}>LIVE EDIT</span>
          <button type="button" className="annot-close-btn" onClick={onClose}>
            <span className="material-icons-outlined" style={{ fontSize: "20px" }}>close</span>
          </button>
        </div>

        {/* Canvas area */}
        <div className="annot-canvas-wrap">
          <div className="annot-frame-label">{frameLabel}</div>
          <canvas
            ref={canvasRef}
            id="annot-canvas"
            style={{ touchAction: "none" }}
            onMouseDown={handlePointerDown}
            onMouseMove={handlePointerMove}
            onMouseUp={handlePointerUp}
            onMouseLeave={handlePointerUp}
            onTouchStart={handlePointerDown}
            onTouchMove={handlePointerMove}
            onTouchEnd={handlePointerUp}
          />
        </div>

        {/* Toolbar */}
        <div className="annot-toolbar">
          <button
            type="button"
            className={`tool-btn${tool === "draw" ? " active" : ""}`}
            onClick={() => setTool("draw")}
          >
            <span className="material-icons-outlined">edit</span>
            Draw
          </button>
          <button
            type="button"
            className={`tool-btn${tool === "erase" ? " active" : ""}`}
            onClick={() => setTool("erase")}
          >
            <span className="material-icons-outlined">auto_fix_high</span>
            Erase
          </button>
          <span style={{ width: "1px", background: "var(--border-mid)", alignSelf: "stretch" }} />
          <span className="annot-ts">{frameLabel}</span>
        </div>

        {/* Footer */}
        <div className="annot-footer">
          <textarea
            className="annot-note"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Add a note about this frame…"
          />
          <div className="annot-actions">
            <button type="button" className="annot-cancel" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="annot-save" onClick={handleSave} disabled={saving}>
              {saving ? "Saving…" : "Save Annotation"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
