import { closeSync, existsSync, mkdirSync, openSync, statSync, writeFileSync } from "node:fs";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { dirname, join } from "node:path";

export type VideoMode = "browser" | "desktop";

export interface PlaywrightRunInput {
  ledgerDir: string;
  codifiedTestId: number;
  testRunId: number;
  attempt: number;
  content: string;
  evidenceEnabled: boolean;
  display?: string;
  videoMode?: VideoMode;
  stepDelayMs?: number;
}

export interface PlaywrightRunResult {
  exitCode: number;
  status: "passed" | "failed" | "error";
  stdout: string;
  stderr: string;
  outputDir: string;
  generatedSpecPath: string;
}

interface DesktopRecorderHandle {
  process: ChildProcess;
  outputPath: string;
  logPath: string;
  logFd: number;
}

function resolvePlaywrightCommand(): { command: string; argsPrefix: string[] } {
  const direct = spawnSync("playwright", ["--version"], { encoding: "utf8" });
  if (!direct.error && (direct.status ?? 1) === 0) {
    return { command: "playwright", argsPrefix: [] };
  }

  return { command: "npx", argsPrefix: ["playwright"] };
}

function sleep(seconds: number): void {
  spawnSync("bash", ["-lc", `sleep ${seconds}`]);
}

function isPidRunning(pid: number | undefined): boolean {
  if (!pid) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function startDesktopRecorder(display: string, outputPath: string): DesktopRecorderHandle | null {
  const ffmpegPath = existsSync("/usr/bin/ffmpeg") ? "/usr/bin/ffmpeg" : "ffmpeg";
  const logPath = join(dirname(outputPath), "desktop-recorder.log");
  const logFd = openSync(logPath, "a");

  const recorder = spawn(
    ffmpegPath,
    [
      "-y",
      "-f",
      "x11grab",
      "-video_size",
      "1920x1080",
      "-i",
      display,
      "-r",
      "24",
      "-vcodec",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p",
      outputPath,
    ],
    {
      stdio: ["pipe", logFd, logFd],
      env: process.env,
    },
  );

  if (!recorder.pid) {
    try {
      closeSync(logFd);
    } catch {
      // ignore
    }
    return null;
  }

  return { process: recorder, outputPath, logPath, logFd };
}

function stopDesktopRecorder(recorder: DesktopRecorderHandle | null): void {
  if (!recorder || !recorder.process.pid) {
    return;
  }

  try {
    recorder.process.stdin?.write("q\n");
    recorder.process.stdin?.end();
  } catch {
    // ignore
  }

  sleep(0.8);

  if (isPidRunning(recorder.process.pid)) {
    try {
      process.kill(recorder.process.pid, "SIGINT");
    } catch {
      // ignore
    }
  }

  sleep(0.8);

  if (isPidRunning(recorder.process.pid)) {
    try {
      process.kill(recorder.process.pid, "SIGTERM");
    } catch {
      // ignore
    }
  }

  sleep(0.3);

  try {
    closeSync(recorder.logFd);
  } catch {
    // ignore
  }
}

export function runPlaywrightOnce(input: PlaywrightRunInput): PlaywrightRunResult {
  const videoMode: VideoMode = input.videoMode ?? "browser";

  const generatedDir = join(input.ledgerDir, "generated-tests");
  mkdirSync(generatedDir, { recursive: true });

  const outputDir = join(input.ledgerDir, "evidence", "runs", String(input.testRunId));
  const playwrightOutputDir = join(outputDir, "playwright");
  mkdirSync(outputDir, { recursive: true });
  mkdirSync(playwrightOutputDir, { recursive: true });

  const generatedSpecPath = join(
    generatedDir,
    `codified-${input.codifiedTestId}-run-${input.testRunId}-attempt-${input.attempt}.spec.ts`,
  );

  writeFileSync(generatedSpecPath, input.content, "utf8");

  const generatedConfigPath = join(
    generatedDir,
    `playwright-run-${input.testRunId}-attempt-${input.attempt}.config.mjs`,
  );
  const headless = input.display ? "false" : "true";
  const screenshotMode = input.evidenceEnabled ? "on" : "off";
  const videoModeForPlaywright = input.evidenceEnabled && videoMode === "browser" ? "on" : "off";
  const stepDelayMs =
    typeof input.stepDelayMs === "number" && Number.isFinite(input.stepDelayMs)
      ? Math.max(0, Math.trunc(input.stepDelayMs))
      : 0;
  const launchOptions = stepDelayMs > 0 ? `, launchOptions: { slowMo: ${stepDelayMs} }` : "";

  writeFileSync(
    generatedConfigPath,
    `export default { use: { headless: ${headless}, screenshot: '${screenshotMode}', video: '${videoModeForPlaywright}'${launchOptions} } };\n`,
    "utf8",
  );

  let recorderDiagnostic = "";
  const desktopRecorder =
    input.evidenceEnabled && videoMode === "desktop" && input.display
      ? startDesktopRecorder(input.display, join(outputDir, "desktop-full.mp4"))
      : null;

  if (videoMode === "desktop" && input.evidenceEnabled) {
    if (!input.display) {
      recorderDiagnostic = "desktop video skipped: missing DISPLAY (requires --vnc).";
    } else if (!desktopRecorder) {
      recorderDiagnostic = "desktop video skipped: recorder failed to start (check ffmpeg install).";
    } else {
      sleep(0.5);
      if (!isPidRunning(desktopRecorder.process.pid)) {
        recorderDiagnostic = "desktop video warning: recorder exited early.";
      }
    }
  }

  const resolved = resolvePlaywrightCommand();
  const args = [
    ...resolved.argsPrefix,
    "test",
    generatedSpecPath,
    "--reporter=line",
    "--output",
    playwrightOutputDir,
    "--config",
    generatedConfigPath,
  ];

  const env = {
    ...process.env,
    ...(input.display ? { DISPLAY: input.display } : {}),
  };

  const result = spawnSync(resolved.command, args, {
    encoding: "utf8",
    env,
  });

  stopDesktopRecorder(desktopRecorder);

  if (videoMode === "desktop" && desktopRecorder) {
    if (!existsSync(desktopRecorder.outputPath)) {
      recorderDiagnostic = `${recorderDiagnostic}\ndesktop video warning: no desktop video file generated (see ${desktopRecorder.logPath}).`.trim();
    } else {
      const size = statSync(desktopRecorder.outputPath).size;
      if (size === 0) {
        recorderDiagnostic = `${recorderDiagnostic}\ndesktop video warning: desktop video file is empty (see ${desktopRecorder.logPath}).`.trim();
      }
    }
  }

  const combinedStderr = `${result.stderr?.toString() ?? ""}${
    recorderDiagnostic ? `\n${recorderDiagnostic}` : ""
  }`.trim();

  if (result.error) {
    return {
      exitCode: -1,
      status: "error",
      stdout: result.stdout?.toString() ?? "",
      stderr: `${combinedStderr}\n${result.error.message}`.trim(),
      outputDir,
      generatedSpecPath,
    };
  }

  const exitCode = result.status ?? 1;

  return {
    exitCode,
    status: exitCode === 0 ? "passed" : "failed",
    stdout: result.stdout?.toString() ?? "",
    stderr: combinedStderr,
    outputDir,
    generatedSpecPath,
  };
}
