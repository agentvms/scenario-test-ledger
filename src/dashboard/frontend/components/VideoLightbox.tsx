import { useEffect, useRef, useState } from "react";
import { AnnotationModal } from "./AnnotationModal";

interface VideoLightboxProps {
  videos: string[];
  initialIndex: number;
  runId: number;
  specName: string;
  onClose: () => void;
  onAnnotationSaved: () => void;
}

export function VideoLightbox({
  videos,
  initialIndex,
  runId,
  specName,
  onClose,
  onAnnotationSaved,
}: VideoLightboxProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [annotatingVideo, setAnnotatingVideo] = useState<HTMLVideoElement | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const filename = videos[currentIndex]?.split("/").at(-1) ?? "";
  const total = videos.length;

  const goTo = (idx: number) => {
    if (idx >= 0 && idx < total) setCurrentIndex(idx);
  };

  // Body scroll lock
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (annotatingVideo) return; // let AnnotationModal handle Escape
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "ArrowLeft") goTo(currentIndex - 1);
      if (e.key === "ArrowRight") goTo(currentIndex + 1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [currentIndex, annotatingVideo, onClose]);

  const handleAnnotate = () => {
    if (videoRef.current) setAnnotatingVideo(videoRef.current);
  };

  return (
    <div
      className="vl-overlay"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="vl-modal">
        {/* Header */}
        <div className="vl-header">
          <span className="material-icons-outlined vl-header-icon">movie</span>
          <span className="vl-header-title">
            {specName}{total > 1 ? ` — ${currentIndex + 1} / ${total}` : ""}
          </span>
          <span className="vl-filename">{filename}</span>
          <button type="button" className="annot-close-btn" onClick={onClose}>
            <span className="material-icons-outlined" style={{ fontSize: "20px" }}>close</span>
          </button>
        </div>

        {/* Video */}
        <div className="vl-video-wrap">
          <video
            key={currentIndex}
            ref={videoRef}
            src={`/${videos[currentIndex]}`}
            controls
            autoPlay
            onError={(e) => {
              (e.currentTarget as HTMLVideoElement).style.opacity = "0.3";
            }}
          />
        </div>

        {/* Footer */}
        <div className="vl-footer">
          <button
            type="button"
            className="vl-nav-btn"
            onClick={() => goTo(currentIndex - 1)}
            disabled={currentIndex === 0}
            aria-label="Previous video"
          >
            <span className="material-icons-outlined" style={{ fontSize: "16px" }}>chevron_left</span>
            Prev
          </button>

          <button
            type="button"
            className="annotate-btn"
            onClick={handleAnnotate}
          >
            <span className="material-icons-outlined" style={{ fontSize: "14px" }}>
              screenshot_region
            </span>
            Annotate this frame
          </button>

          <button
            type="button"
            className="vl-nav-btn"
            onClick={() => goTo(currentIndex + 1)}
            disabled={currentIndex === total - 1}
            aria-label="Next video"
          >
            Next
            <span className="material-icons-outlined" style={{ fontSize: "16px" }}>chevron_right</span>
          </button>
        </div>
      </div>

      {annotatingVideo && (
        <AnnotationModal
          videoEl={annotatingVideo}
          runId={runId}
          onClose={() => setAnnotatingVideo(null)}
          onSave={() => {
            setAnnotatingVideo(null);
            onAnnotationSaved();
          }}
        />
      )}
    </div>
  );
}
