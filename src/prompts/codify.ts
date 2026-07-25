interface CodifyPromptInput {
  codifiedTestId: number;
  explorationId: number;
  scenarioId: number;
  scenarioSlug: string;
  scenarioTitle: string;
  scenarioContent: string;
  notes: string;
  actions: string;
  domObservations: string;
  nextRunContextSection?: string;
}

export function buildCodifyPrompt(input: CodifyPromptInput): string {
  return [
    `Codified Test ID: ${input.codifiedTestId}`,
    `Exploration ID: ${input.explorationId}`,
    `Scenario ID: ${input.scenarioId}`,
    `Scenario Slug: ${input.scenarioSlug}`,
    `Scenario Title: ${input.scenarioTitle}`,
    "",
    "Scenario markdown:",
    input.scenarioContent,
    "",
    "Exploration notes:",
    input.notes || "(none)",
    "",
    "Exploration actions JSON:",
    input.actions || "[]",
    "",
    "DOM observations JSON:",
    input.domObservations || "[]",
    "",
    input.nextRunContextSection?.trim() || "Next run context (unresolved notes + annotations):\n- None.",
    "",
    "Codifier instructions:",
    "- Produce a full Playwright TypeScript test.",
    "- Prefer selectors captured during exploration.",
    "- Include assertions for expected outcomes.",
    "",
    "When complete, run:",
    `stl codify complete ${input.codifiedTestId} --content-file path/to/test.spec.ts`,
  ].join("\n");
}
