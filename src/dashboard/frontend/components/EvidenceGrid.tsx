import { useState } from "react";
import { groupBySpec } from "../lib/api";
import { VideoLightbox } from "./VideoLightbox";
import type { TestRun } from "../lib/types";

interface EvidenceGridProps {
  run: TestRun;
  onAnnotationSaved: () => void;
}

interface LightboxTarget {
  videos: string[];
  index: number;
  runId: number;
  specName: string;
}

export function EvidenceGrid({ run, onAnnotationSaved }: EvidenceGridProps) {
  const [lightboxTarget, setLightboxTarget] = useState<LightboxTarget | null>(null);
  const specGroups = groupBySpec(run.evidence);

  if (specGroups.length === 0) {
    return <div className="note-meta">No evidence files.</div>;
  }

  return (
    <div>
      {specGroups.map((group) => (
        <div key={group.name} className="spec-group">
          {group.name && <div className="spec-name">{group.name}</div>}
          <div className="spec-media">
            {group.screenshots.map((fp) => (
              <img
                key={fp}
                src={`/${fp}`}
                alt={fp}
                loading="lazy"
                onClick={() => window.open(`/${fp}`, "_blank")}
              />
            ))}
            {group.videos.map((fp, idx) => (
              <div
                key={fp}
                className="video-wrap"
                onClick={() =>
                  setLightboxTarget({
                    videos: group.videos,
                    index: idx,
                    runId: run.id,
                    specName: group.name,
                  })
                }
              >
                <video
                  src={`/${fp}`}
                  preload="metadata"
                  onError={(e) => {
                    (e.currentTarget as HTMLVideoElement).style.display = "none";
                  }}
                />
                <div className="video-play-hint">
                  <span className="material-icons-outlined">play_arrow</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {lightboxTarget && (
        <VideoLightbox
          videos={lightboxTarget.videos}
          initialIndex={lightboxTarget.index}
          runId={lightboxTarget.runId}
          specName={lightboxTarget.specName}
          onClose={() => setLightboxTarget(null)}
          onAnnotationSaved={onAnnotationSaved}
        />
      )}
    </div>
  );
}
