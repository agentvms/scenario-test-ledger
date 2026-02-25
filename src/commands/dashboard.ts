import { Command } from "commander";
import { resolve } from "node:path";
import { resolveLedgerOverride } from "./context";
import {
  buildDashboardExport,
  defaultDashboardOutputPath,
  writeDashboardExport,
} from "../dashboard/export";
import { startDashboardServer } from "../dashboard/server";

interface DashboardBuildOptions {
  out?: string;
  json?: boolean;
}

interface DashboardServeOptions {
  host?: string;
  port?: string;
  watch?: boolean;
}

function getLedgerOverride(commandLike: unknown): string | undefined {
  return resolveLedgerOverride(commandLike);
}

function parsePort(portInput: string | undefined): number {
  if (!portInput) {
    return 4199;
  }

  if (!/^\d+$/.test(portInput)) {
    throw new Error("--port must be a positive integer.");
  }

  const port = Number(portInput);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("--port must be in range 1-65535.");
  }

  return port;
}

export function registerDashboardCommands(program: Command): void {
  const dashboard = program.command("dashboard").description("Build and serve STL dashboard views");

  dashboard
    .command("build")
    .description("Export dashboard data JSON from the ledger")
    .option("--out <path>", "Output JSON file path")
    .option("--json", "Emit machine-readable command output")
    .action((options: DashboardBuildOptions, command: Command) => {
      const ledgerOverride = getLedgerOverride(command);
      const result = buildDashboardExport({ ledgerOverride });
      const outputPath = options.out
        ? resolve(process.cwd(), options.out)
        : defaultDashboardOutputPath(result.ledgerDir);

      const writtenPath = writeDashboardExport(outputPath, result.data);

      if (options.json) {
        console.log(
          JSON.stringify(
            {
              outputPath: writtenPath,
              summary: result.data.summary,
              generatedAt: result.data.generatedAt,
            },
            null,
            2,
          ),
        );
        return;
      }

      console.log(`Dashboard data written to ${writtenPath}`);
      console.log(
        `Summary: scenarios=${result.data.summary.scenarios} runs=${result.data.summary.runs} evidence=${result.data.summary.evidenceFiles}`,
      );
    });

  dashboard
    .command("serve")
    .description("Serve dashboard UI and data endpoint")
    .option("--host <host>", "Host/interface to bind", "127.0.0.1")
    .option("--port <port>", "Port to bind", "4199")
    .option("--watch", "Regenerate data on each /data.json request")
    .action((options: DashboardServeOptions, command: Command) => {
      const ledgerOverride = getLedgerOverride(command);
      const port = parsePort(options.port);
      const host = options.host?.trim() ? options.host.trim() : "127.0.0.1";
      const watch = process.argv.includes("--watch");

      const handle = startDashboardServer({
        ledgerOverride,
        host,
        port,
        watch,
      });

      console.log(`Dashboard server listening at ${handle.url}`);
      console.log(`Data endpoint: ${handle.url}/data.json`);
      if (watch) {
        console.log("Watch mode: enabled (data regenerates on each request)");
      }
    });
}
