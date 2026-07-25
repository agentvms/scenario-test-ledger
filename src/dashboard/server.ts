import { mkdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { withDb } from "../db/client";
import {
  addRunAnnotation,
  addRunNote,
  addScenarioNote,
  listRunAnnotations,
  listRunNotes,
  listScenarioNotes,
  resolveRunNote,
  softDeleteRunAnnotation,
  updateRunAnnotationScreenshotPath,
} from "../notes/store";
import { buildDashboardExport, type DashboardData } from "./export";
import dashboardHtml from "./static/index.html";
import scenarioHtml from "./static/scenario.html";

export interface DashboardServerOptions {
  ledgerOverride?: string;
  host: string;
  port: number;
  watch: boolean;
}

export interface DashboardServerHandle {
  host: string;
  port: number;
  url: string;
  stop: () => void;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function parsePositiveInteger(raw: string, fieldName: string): number {
  if (!/^\d+$/.test(raw)) {
    throw new Error(`${fieldName} must be a positive integer.`);
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${fieldName} must be a positive integer.`);
  }

  return parsed;
}

function parseOptionalNonNegativeNumber(raw: unknown, fieldName: string): number | undefined {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }

  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${fieldName} must be a non-negative number.`);
  }

  return value;
}

function parseRequiredNonNegativeNumber(raw: unknown, fieldName: string): number {
  const value = parseOptionalNonNegativeNumber(raw, fieldName);
  if (value === undefined) {
    throw new Error(`${fieldName} is required.`);
  }

  return value;
}

async function parseJsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const payload = await req.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Request body must be a JSON object.");
    }
    return payload as Record<string, unknown>;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON body: ${message}`);
  }
}

function decodePngData(rawInput: string): Uint8Array {
  const trimmed = rawInput.trim();
  const dataUrlMatch = /^data:image\/png;base64,([a-z0-9+/=\n\r]+)$/i.exec(trimmed);
  const base64Payload = dataUrlMatch ? dataUrlMatch[1] : trimmed;

  let bytes: Buffer;
  try {
    bytes = Buffer.from(base64Payload, "base64");
  } catch {
    throw new Error("Unable to decode screenshot payload as base64 PNG data.");
  }

  if (bytes.byteLength === 0) {
    throw new Error("Screenshot payload is empty.");
  }

  const pngSignature = [0x89, 0x50, 0x4e, 0x47];
  const hasPngSignature = pngSignature.every((value, index) => bytes[index] === value);
  if (!hasPngSignature) {
    throw new Error("Screenshot payload must be PNG data.");
  }

  return bytes;
}

function resolveUnderLedger(ledgerRoot: string, relativePath: string): string | null {
  const normalized = relativePath.replace(/^\/+/, "");
  const absolutePath = resolve(ledgerRoot, normalized);

  if (absolutePath !== ledgerRoot && !absolutePath.startsWith(`${ledgerRoot}${sep}`)) {
    return null;
  }

  return absolutePath;
}

export function startDashboardServer(options: DashboardServerOptions): DashboardServerHandle {
  const initialExport = buildDashboardExport({ ledgerOverride: options.ledgerOverride });
  const ledgerDir = resolve(initialExport.ledgerDir);
  let cachedData: DashboardData | null = initialExport.data;

  const loadData = (): DashboardData => {
    if (!options.watch && cachedData) {
      return cachedData;
    }

    const exportResult = buildDashboardExport({ ledgerOverride: options.ledgerOverride });
    cachedData = exportResult.data;
    return cachedData;
  };

  const invalidateDataCache = (): void => {
    cachedData = null;
  };

  const server = Bun.serve({
    hostname: options.host,
    port: options.port,
    routes: {
      "/": dashboardHtml,
      "/scenarios/:id": scenarioHtml,
    },
    async fetch(req: Request): Promise<Response> {
      const url = new URL(req.url);

      if (url.pathname === "/data.json") {
        const data = loadData();
        return jsonResponse(data, 200);
      }

      if (url.pathname.startsWith("/evidence/")) {
        const requestedRelativePath = decodeURIComponent(url.pathname.slice(1));
        const absolutePath = resolveUnderLedger(ledgerDir, requestedRelativePath);
        if (!absolutePath) {
          return new Response("Forbidden", { status: 403 });
        }

        const file = Bun.file(absolutePath);
        if (!(await file.exists())) {
          return new Response("Not Found", { status: 404 });
        }

        return new Response(file);
      }

      const runNotesMatch = /^\/api\/runs\/(\d+)\/notes$/.exec(url.pathname);
      if (runNotesMatch) {
        const runId = parsePositiveInteger(runNotesMatch[1], "runId");

        if (req.method === "GET") {
          const openOnly = ["1", "true", "yes"].includes(
            (url.searchParams.get("openOnly") ?? "").toLowerCase(),
          );

          const notes = withDb({ ledgerOverride: options.ledgerOverride, createIfMissing: false }, ({ db }) =>
            listRunNotes(db, { runId, openOnly }),
          );

          return jsonResponse({ runId, openOnly, notes });
        }

        if (req.method === "POST") {
          const payload = await parseJsonBody(req);
          const noteTextRaw = String(payload.noteText ?? "").trim();
          if (!noteTextRaw) {
            throw new Error("noteText is required.");
          }

          const timestampSeconds = parseOptionalNonNegativeNumber(
            payload.timestampSeconds,
            "timestampSeconds",
          );
          const author = payload.author === undefined ? undefined : String(payload.author ?? "");

          const note = withDb({ ledgerOverride: options.ledgerOverride, createIfMissing: false }, ({ db }) =>
            addRunNote(db, {
              runId,
              noteText: noteTextRaw,
              timestampSeconds,
              author,
            }),
          );

          invalidateDataCache();
          return jsonResponse({ note }, 201);
        }

        return new Response("Method Not Allowed", { status: 405 });
      }

      // Scenario notes endpoint (scenario-level notes, not tied to a specific run)
      const scenarioNotesMatch = /^\/api\/scenarios\/(\d+)\/notes$/.exec(url.pathname);
      if (scenarioNotesMatch) {
        const scenarioId = parsePositiveInteger(scenarioNotesMatch[1], "scenarioId");

        if (req.method === "GET") {
          const openOnly = ["1", "true", "yes"].includes(
            (url.searchParams.get("openOnly") ?? "").toLowerCase(),
          );

          const notes = withDb({ ledgerOverride: options.ledgerOverride, createIfMissing: false }, ({ db }) =>
            listScenarioNotes(db, { scenarioId, openOnly }),
          );

          return jsonResponse({ scenarioId, openOnly, notes });
        }

        if (req.method === "POST") {
          const payload = await parseJsonBody(req);
          const noteTextRaw = String(payload.noteText ?? "").trim();
          if (!noteTextRaw) {
            throw new Error("noteText is required.");
          }

          const timestampSeconds = parseOptionalNonNegativeNumber(
            payload.timestampSeconds,
            "timestampSeconds",
          );
          const author = payload.author === undefined ? undefined : String(payload.author ?? "");

          const note = withDb({ ledgerOverride: options.ledgerOverride, createIfMissing: false }, ({ db }) =>
            addScenarioNote(db, {
              scenarioId,
              noteText: noteTextRaw,
              timestampSeconds,
              author,
            }),
          );

          invalidateDataCache();
          return jsonResponse({ note }, 201);
        }

        return new Response("Method Not Allowed", { status: 405 });
      }

      const resolveNoteMatch = /^\/api\/notes\/(\d+)\/resolve$/.exec(url.pathname);
      if (resolveNoteMatch) {
        if (req.method !== "POST") {
          return new Response("Method Not Allowed", { status: 405 });
        }

        const noteId = parsePositiveInteger(resolveNoteMatch[1], "noteId");
        const result = withDb({ ledgerOverride: options.ledgerOverride, createIfMissing: false }, ({ db }) =>
          resolveRunNote(db, noteId),
        );

        if (!result) {
          return jsonResponse({ error: `Note not found: ${noteId}` }, 404);
        }

        invalidateDataCache();
        return jsonResponse(result);
      }

      const runAnnotationsMatch = /^\/api\/runs\/(\d+)\/annotations$/.exec(url.pathname);
      if (runAnnotationsMatch) {
        const runId = parsePositiveInteger(runAnnotationsMatch[1], "runId");

        if (req.method === "GET") {
          const includeDeleted = ["1", "true", "yes"].includes(
            (url.searchParams.get("includeDeleted") ?? "").toLowerCase(),
          );
          const annotations = withDb(
            { ledgerOverride: options.ledgerOverride, createIfMissing: false },
            ({ db }) => listRunAnnotations(db, { runId, includeDeleted }),
          );

          const normalized = annotations.map((annotation) => ({
            ...annotation,
            screenshotUrl: annotation.screenshotPath ? `/${annotation.screenshotPath}` : null,
          }));

          return jsonResponse({ runId, includeDeleted, annotations: normalized });
        }

        if (req.method === "POST") {
          const payload = await parseJsonBody(req);
          const timestampSeconds = parseRequiredNonNegativeNumber(
            payload.timestampSeconds,
            "timestampSeconds",
          );

          const noteText = payload.noteText === undefined ? undefined : String(payload.noteText ?? "");
          const drawingPayload = payload.drawingPayload;
          const author = payload.author === undefined ? undefined : String(payload.author ?? "");
          const screenshotData =
            payload.screenshotDataUrl === undefined
              ? undefined
              : String(payload.screenshotDataUrl ?? "").trim();

          let annotation = withDb(
            { ledgerOverride: options.ledgerOverride, createIfMissing: false },
            ({ db }) =>
              addRunAnnotation(db, {
                runId,
                timestampSeconds,
                noteText,
                drawingPayload,
                screenshotPath: null,
                author,
              }),
          );

          if (screenshotData) {
            const screenshotBytes = decodePngData(screenshotData);
            const annotationsDir = join(ledgerDir, "evidence", "annotations");
            mkdirSync(annotationsDir, { recursive: true });

            const screenshotFileName = `run-${runId}-annotation-${annotation.id}.png`;
            const screenshotAbsolutePath = join(annotationsDir, screenshotFileName);
            writeFileSync(screenshotAbsolutePath, screenshotBytes);

            const screenshotRelativePath = relative(ledgerDir, screenshotAbsolutePath);
            const updated = withDb(
              { ledgerOverride: options.ledgerOverride, createIfMissing: false },
              ({ db }) => updateRunAnnotationScreenshotPath(db, annotation.id, screenshotRelativePath),
            );

            if (updated) {
              annotation = updated;
            }
          }

          invalidateDataCache();
          return jsonResponse(
            {
              annotation: {
                ...annotation,
                screenshotUrl: annotation.screenshotPath ? `/${annotation.screenshotPath}` : null,
              },
            },
            201,
          );
        }

        return new Response("Method Not Allowed", { status: 405 });
      }

      const annotationMatch = /^\/api\/annotations\/(\d+)$/.exec(url.pathname);
      if (annotationMatch) {
        if (req.method !== "DELETE") {
          return new Response("Method Not Allowed", { status: 405 });
        }

        const annotationId = parsePositiveInteger(annotationMatch[1], "annotationId");
        const result = withDb({ ledgerOverride: options.ledgerOverride, createIfMissing: false }, ({ db }) =>
          softDeleteRunAnnotation(db, annotationId),
        );

        if (!result) {
          return jsonResponse({ error: `Annotation not found: ${annotationId}` }, 404);
        }

        invalidateDataCache();
        return jsonResponse({
          changed: result.changed,
          annotation: {
            ...result.annotation,
            screenshotUrl: result.annotation.screenshotPath ? `/${result.annotation.screenshotPath}` : null,
          },
        });
      }

      if (url.pathname === "/healthz") {
        return new Response("ok", { status: 200 });
      }

      return new Response("Not Found", { status: 404 });
    },
    error(error) {
      return jsonResponse(
        {
          error: error instanceof Error ? error.message : String(error),
        },
        400,
      );
    },
  });

  return {
    host: options.host,
    port: server.port as number,
    url: `http://${options.host}:${server.port}`,
    stop: () => {
      server.stop(true);
    },
  };
}
