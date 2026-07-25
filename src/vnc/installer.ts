import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

export interface InstallVncResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function runCommand(command: string, args: string[]): InstallVncResult {
  const result = spawnSync(command, args, { encoding: "utf8" });
  return {
    exitCode: result.status ?? 1,
    stdout: result.stdout?.toString() ?? "",
    stderr: result.stderr?.toString() ?? "",
  };
}

function runInlineInstall(): InstallVncResult {
  const script = [
    "set -euo pipefail",
    "STL_HOME=\"${HOME}/.stl\"",
    "NOVNC_DIR=\"${STL_HOME}/novnc\"",
    "WEBSOCKIFY_DIR=\"${STL_HOME}/websockify\"",
    "sudo DEBIAN_FRONTEND=noninteractive apt-get update",
    "sudo DEBIAN_FRONTEND=noninteractive apt-get install -y xvfb x11vnc ffmpeg python3 git",
    "mkdir -p \"${STL_HOME}\"",
    "if [ ! -d \"${NOVNC_DIR}/.git\" ]; then git clone https://github.com/novnc/noVNC.git \"${NOVNC_DIR}\"; else git -C \"${NOVNC_DIR}\" pull --ff-only; fi",
    "if [ ! -d \"${WEBSOCKIFY_DIR}/.git\" ]; then git clone https://github.com/novnc/websockify.git \"${WEBSOCKIFY_DIR}\"; else git -C \"${WEBSOCKIFY_DIR}\" pull --ff-only; fi",
  ].join(" && ");

  return runCommand("bash", ["-lc", script]);
}

export function installVncStack(scriptPath = "scripts/install-vnc.sh"): InstallVncResult {
  const cwdScript = resolve(process.cwd(), scriptPath);
  const binaryRelativeScript = resolve(dirname(process.execPath), "..", "scripts", "install-vnc.sh");
  const candidate = [cwdScript, binaryRelativeScript].find((path) => existsSync(path));

  if (candidate) {
    return runCommand("bash", [candidate]);
  }

  return runInlineInstall();
}
