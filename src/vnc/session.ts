import type { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { allocateVncPorts, type VncPortAllocation } from "./ports";

interface VncPidMap {
  xvfb?: number;
  x11vnc?: number;
  websockify?: number;
  novnc?: number;
}

export interface VncSessionInfo {
  id: number;
  displayNumber: number;
  vncPort: number;
  wsPort: number;
  novncPort: number;
  status: string;
  pids: VncPidMap;
}

interface VncSessionRow {
  id: number;
  display_number: number;
  vnc_port: number;
  ws_port: number;
  novnc_port: number;
  status: string;
  pids: string;
}

function parsePidMap(input: string): VncPidMap {
  try {
    const parsed = JSON.parse(input);
    if (parsed && typeof parsed === "object") {
      return parsed as VncPidMap;
    }
  } catch {
    // ignore parse error
  }

  return {};
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function startDetached(command: string, args: string[]): number {
  const child = spawn(command, args, {
    detached: true,
    stdio: "ignore",
    env: process.env,
  });

  child.unref();
  if (!child.pid) {
    throw new Error(`Failed to start process: ${command}`);
  }

  return child.pid;
}

function killPid(pid: number): void {
  try {
    process.kill(pid, "SIGTERM");
  } catch {
    return;
  }

  try {
    process.kill(pid, "SIGKILL");
  } catch {
    // already exited
  }
}

function readBaseDisplay(db: Database): number {
  const row = db
    .query<{ value: string }, [string]>("SELECT value FROM settings WHERE key = ? LIMIT 1")
    .get("base_display");

  const parsed = Number(row?.value ?? "99");
  return Number.isFinite(parsed) ? parsed : 99;
}

function mapRow(row: VncSessionRow): VncSessionInfo {
  return {
    id: row.id,
    displayNumber: row.display_number,
    vncPort: row.vnc_port,
    wsPort: row.ws_port,
    novncPort: row.novnc_port,
    status: row.status,
    pids: parsePidMap(row.pids),
  };
}

function insertStartingSession(db: Database, alloc: VncPortAllocation): number {
  const result = db
    .query(
      `INSERT INTO vnc_sessions
        (display_number, vnc_port, ws_port, novnc_port, status, pids, created_at)
       VALUES (?, ?, ?, ?, 'starting', '{}', unixepoch())`,
    )
    .run(alloc.displayNumber, alloc.vncPort, alloc.wsPort, alloc.novncPort);

  return Number(result.lastInsertRowid);
}

function markSessionStatus(db: Database, sessionId: number, status: string, pids: VncPidMap = {}): void {
  db.query(
    `UPDATE vnc_sessions
     SET status = ?, pids = ?, started_at = CASE WHEN ? = 'running' THEN unixepoch() ELSE started_at END
     WHERE id = ?`,
  ).run(status, JSON.stringify(pids), status, sessionId);
}

export async function startVncSession(db: Database): Promise<VncSessionInfo> {
  const baseDisplay = readBaseDisplay(db);
  const alloc = await allocateVncPorts(baseDisplay);
  const sessionId = insertStartingSession(db, alloc);
  const pids: VncPidMap = {};

  const novncDir = join(homedir(), ".stl", "novnc");
  const websockifyRun = join(homedir(), ".stl", "websockify", "run");

  try {
    pids.xvfb = startDetached("Xvfb", [
      `:${alloc.displayNumber}`,
      "-screen",
      "0",
      "1920x1080x24",
    ]);
    await sleep(250);

    pids.x11vnc = startDetached("x11vnc", [
      "-display",
      `:${alloc.displayNumber}`,
      "-rfbport",
      String(alloc.vncPort),
      "-forever",
      "-nopw",
      "-noxdamage",
    ]);

    await sleep(250);

    if (existsSync(websockifyRun)) {
      pids.websockify = startDetached(websockifyRun, [
        String(alloc.wsPort),
        `localhost:${alloc.vncPort}`,
      ]);
    } else {
      pids.websockify = startDetached("websockify", [
        String(alloc.wsPort),
        `localhost:${alloc.vncPort}`,
      ]);
    }

    pids.novnc = startDetached("python3", [
      "-m",
      "http.server",
      String(alloc.novncPort),
      "--directory",
      novncDir,
    ]);

    markSessionStatus(db, sessionId, "running", pids);
  } catch (error) {
    for (const pid of Object.values(pids)) {
      if (typeof pid === "number") {
        killPid(pid);
      }
    }

    markSessionStatus(db, sessionId, "error", pids);
    throw error;
  }

  const row = db
    .query<VncSessionRow, [number]>(
      `SELECT id, display_number, vnc_port, ws_port, novnc_port, status, pids
       FROM vnc_sessions
       WHERE id = ?
       LIMIT 1`,
    )
    .get(sessionId);

  if (!row) {
    throw new Error("Failed to load VNC session after startup.");
  }

  return mapRow(row);
}

export function listVncSessions(db: Database): VncSessionInfo[] {
  const rows = db
    .query<VncSessionRow, []>(
      `SELECT id, display_number, vnc_port, ws_port, novnc_port, status, pids
       FROM vnc_sessions
       ORDER BY id DESC`,
    )
    .all();

  return rows.map(mapRow);
}

export function stopVncSession(db: Database, sessionId?: number): VncSessionInfo {
  const row = sessionId
    ? db
        .query<VncSessionRow, [number]>(
          `SELECT id, display_number, vnc_port, ws_port, novnc_port, status, pids
           FROM vnc_sessions
           WHERE id = ?
           LIMIT 1`,
        )
        .get(sessionId)
    : db
        .query<VncSessionRow, []>(
          `SELECT id, display_number, vnc_port, ws_port, novnc_port, status, pids
           FROM vnc_sessions
           WHERE status = 'running'
           ORDER BY id DESC
           LIMIT 1`,
        )
        .get();

  if (!row) {
    throw new Error("No matching VNC session found.");
  }

  const pids = parsePidMap(row.pids);
  for (const pid of Object.values(pids)) {
    if (typeof pid === "number") {
      killPid(pid);
    }
  }

  db.query(
    `UPDATE vnc_sessions
     SET status = 'stopped', stopped_at = unixepoch()
     WHERE id = ?`,
  ).run(row.id);

  return {
    ...mapRow(row),
    status: "stopped",
  };
}

export async function getOrCreateRunningSession(db: Database): Promise<VncSessionInfo> {
  const row = db
    .query<VncSessionRow, []>(
      `SELECT id, display_number, vnc_port, ws_port, novnc_port, status, pids
       FROM vnc_sessions
       WHERE status = 'running'
       ORDER BY id DESC
       LIMIT 1`,
    )
    .get();

  if (row) {
    return mapRow(row);
  }

  return startVncSession(db);
}
