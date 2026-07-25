import { useEffect, useRef, useState } from "react";
import type { DashboardData, RunAnnotation, RunNote } from "./types";

export function useDashboardData(): { data: DashboardData | null; error: string | null; refresh: () => void } {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastHashRef = useRef<string | null>(null);

  const fetchData = async () => {
    try {
      const res = await fetch("/data.json");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      // Simple hash: use length + first 64 chars to detect changes
      const hash = `${text.length}:${text.slice(0, 64)}`;
      if (hash !== lastHashRef.current) {
        lastHashRef.current = hash;
        setData(JSON.parse(text) as DashboardData);
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10_000);
    return () => clearInterval(interval);
  }, []);

  return { data, error, refresh: fetchData };
}

export async function addRunNote(runId: number, noteText: string, author?: string): Promise<RunNote> {
  const res = await fetch(`/api/runs/${runId}/notes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ noteText, author }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json() as { note: RunNote };
  return body.note;
}

export async function addScenarioNote(scenarioId: number, noteText: string, author?: string): Promise<RunNote> {
  const res = await fetch(`/api/scenarios/${scenarioId}/notes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ noteText, author }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json() as { note: RunNote };
  return body.note;
}

export async function resolveNote(noteId: number): Promise<RunNote> {
  const res = await fetch(`/api/notes/${noteId}/resolve`, { method: "POST" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<RunNote>;
}

export async function addAnnotation(
  runId: number,
  timestampSeconds: number,
  noteText?: string,
  drawingPayload?: unknown,
  screenshotDataUrl?: string,
): Promise<RunAnnotation> {
  const res = await fetch(`/api/runs/${runId}/annotations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ timestampSeconds, noteText, drawingPayload, screenshotDataUrl }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json() as { annotation: RunAnnotation };
  return body.annotation;
}

export async function deleteAnnotation(annotationId: number): Promise<void> {
  const res = await fetch(`/api/annotations/${annotationId}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

// ─── Utilities ────────────────────────────────────────────────────────────────

export function formatTimestamp(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return "-";
  const v = Number(seconds);
  return `${v.toFixed(3).replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1")}s`;
}

export function formatHHMMSS(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return "00:00:00";
  const v = Math.floor(Number(seconds));
  const h = Math.floor(v / 3600);
  const m = Math.floor((v % 3600) / 60);
  const s = v % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatDate(value: number | string | null | undefined): string {
  if (!value) return "";
  const str = String(value);
  let date: Date;
  if (/^\d{10}$/.test(str)) {
    date = new Date(Number(str) * 1000);
  } else {
    date = new Date(str);
  }
  if (isNaN(date.getTime())) return str;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const now = new Date();
  const y = date.getFullYear() !== now.getFullYear() ? ` ${date.getFullYear()}` : "";
  return `${months[date.getMonth()]} ${date.getDate()}${y} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function extractSpecName(filePath: string): string {
  const folder = (filePath || "").split("/").at(-2) ?? "";
  const segs = folder.split("-");
  const hashIdx = segs.findIndex((s) => /^[0-9a-f]{5}$/i.test(s));
  if (hashIdx < 0) return folder.replace(/-/g, " ").trim() || "spec";
  return segs.slice(hashIdx + 1).join(" ").trim() || folder;
}

export function groupBySpec(evidence: { screenshots: { file_path: string }[]; videos: { file_path: string }[] }): Array<{ name: string; screenshots: string[]; videos: string[] }> {
  const map = new Map<string, { name: string; screenshots: string[]; videos: string[] }>();
  const allItems = [
    ...evidence.screenshots.map((i) => ({ fp: i.file_path, type: "screenshot" as const })),
    ...evidence.videos.map((i) => ({ fp: i.file_path, type: "video" as const })),
  ];
  for (const { fp, type } of allItems) {
    const folder = fp.split("/").at(-2) ?? "unknown";
    if (!map.has(folder)) {
      map.set(folder, { name: extractSpecName(fp), screenshots: [], videos: [] });
    }
    const group = map.get(folder)!;
    if (type === "screenshot") {
      group.screenshots.push(fp);
    } else {
      group.videos.push(fp);
    }
  }
  return Array.from(map.values());
}
