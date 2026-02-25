import { Command } from "commander";
import { resolveLedgerOverride } from "./context";
import { openDb } from "../db/client";
import { installVncStack } from "../vnc/installer";
import { listVncSessions, startVncSession, stopVncSession } from "../vnc/session";

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

export function registerVncCommands(program: Command): void {
  const vnc = program.command("vnc").description("Manage VNC sessions");

  vnc
    .command("install")
    .description("Install VNC dependencies and noVNC/websockify")
    .action(() => {
      const result = installVncStack();
      if (result.stdout.trim()) {
        console.log(result.stdout.trim());
      }
      if (result.stderr.trim()) {
        console.error(result.stderr.trim());
      }

      if (result.exitCode !== 0) {
        throw new Error(`VNC install failed with exit code ${result.exitCode}`);
      }

      console.log("VNC dependencies installed.");
    });

  vnc
    .command("start")
    .description("Start a VNC session")
    .action(async (_, command: Command) => {
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const session = await startVncSession(ctx.db);
        console.log(`Session ${session.id} running on DISPLAY=:${session.displayNumber}`);
        console.log(`VNC port: ${session.vncPort}`);
        console.log(`WebSockify port: ${session.wsPort}`);
        console.log(`noVNC URL: http://localhost:${session.novncPort}/vnc.html?host=localhost&port=${session.wsPort}`);
      } finally {
        ctx.db.close();
      }
    });

  vnc
    .command("stop")
    .description("Stop a VNC session (defaults to most recent running)")
    .argument("[session-id]")
    .action((sessionIdArg: string | undefined, command: Command) => {
      const sessionId = sessionIdArg ? Number(sessionIdArg) : undefined;
      if (sessionIdArg && !/^\d+$/.test(sessionIdArg)) {
        throw new Error("session-id must be numeric");
      }

      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const stopped = stopVncSession(ctx.db, sessionId);
        console.log(`Stopped VNC session ${stopped.id}`);
      } finally {
        ctx.db.close();
      }
    });

  vnc
    .command("status")
    .description("List VNC sessions")
    .action((_, command: Command) => {
      const ledgerOverride = getLedgerOverride(command);
      const ctx = openDb({ ledgerOverride, createIfMissing: false });

      try {
        const sessions = listVncSessions(ctx.db);
        if (sessions.length === 0) {
          console.log("No VNC sessions found.");
          return;
        }

        console.log("ID\tSTATUS\tDISPLAY\tVNC\tWS\tNOVNC");
        for (const session of sessions) {
          console.log(
            [
              session.id,
              session.status,
              `:${session.displayNumber}`,
              session.vncPort,
              session.wsPort,
              session.novncPort,
            ].join("\t"),
          );
        }
      } finally {
        ctx.db.close();
      }
    });
}
