#!/usr/bin/env bun
import { Command } from "commander";
import { registerInitCommand } from "./commands/init";
import { registerScenarioCommands } from "./commands/scenario";
import { registerExploreCommands } from "./commands/explore";
import { registerCodifyCommands } from "./commands/codify";
import { registerRunCommands } from "./commands/run";
import { registerSettingsCommands } from "./commands/settings";
import { registerVncCommands } from "./commands/vnc";
import { registerReportCommand } from "./commands/report";
import { registerWorkflowCommands } from "./commands/workflow";
import { registerDoctorCommands } from "./commands/doctor";
import { registerDashboardCommands } from "./commands/dashboard";
import { registerNotesCommands } from "./commands/notes";

const program = new Command();

program
  .name("stl")
  .description("Scenario Test Ledger CLI")
  .version("0.1.0")
  .option("--ledger <path>", "Path to ledger database file or ledger directory");

registerInitCommand(program);
registerScenarioCommands(program);
registerExploreCommands(program);
registerCodifyCommands(program);
registerRunCommands(program);
registerDoctorCommands(program);
registerDashboardCommands(program);
registerNotesCommands(program);
registerSettingsCommands(program);
registerVncCommands(program);
registerReportCommand(program);
registerWorkflowCommands(program);

try {
  await program.parseAsync(process.argv);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Error: ${message}`);
  process.exit(1);
}
