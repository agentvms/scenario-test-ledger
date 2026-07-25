interface WorkflowPromptInput {
  scenarioId: number;
  slug: string;
  title: string;
  priority: string;
  status: string;
  tags: string[];
  content: string;
  nextRunContextSection?: string;
}

export function buildWorkflowPrompt(input: WorkflowPromptInput): string {
  return [
    "STL Workflow Prompt",
    "",
    `Scenario ID: ${input.scenarioId}`,
    `Scenario Slug: ${input.slug}`,
    `Title: ${input.title}`,
    `Priority: ${input.priority}`,
    `Status: ${input.status}`,
    `Tags: ${input.tags.join(", ") || "-"}`,
    "",
    "Scenario content:",
    input.content,
    "",
    input.nextRunContextSection?.trim() || "Next run context (unresolved notes + annotations):\n- None.",
    "",
    "Workflow (single scenario):",
    `1) Start exploration: stl explore start ${input.scenarioId}`,
    "   - Capture the Exploration ID from command output.",
    "2) Perform exploration in the target app.",
    "3) Complete exploration:",
    "   stl explore complete <exploration-id> --status passed|failed --notes \"...\" --actions '[...]' --dom '[...]'",
    "4) If exploration failed, stop and report blockers.",
    "5) Start codification: stl codify start <exploration-id>",
    "   - Capture the Codified Test ID from command output.",
    "6) Write Playwright test source to a .spec.ts file in the repo.",
    "7) Complete codification: stl codify complete <codified-test-id> --content-file path/to/test.spec.ts",
    "8) Run test: stl run <codified-test-id>",
    `9) Report summary: stl report ${input.scenarioId}`,
    "",
    "Use --json on any command when machine-readable output is needed.",
  ].join("\n");
}
