interface ExplorePromptInput {
  explorationId: number;
  scenarioId: number;
  slug: string;
  title: string;
  content: string;
  nextRunContextSection?: string;
}

export function buildExplorePrompt(input: ExplorePromptInput): string {
  return [
    `Exploration ID: ${input.explorationId}`,
    `Scenario ID: ${input.scenarioId}`,
    `Scenario Slug: ${input.slug}`,
    `Title: ${input.title}`,
    "",
    "Scenario content:",
    input.content,
    "",
    input.nextRunContextSection?.trim() || "Next run context (unresolved notes + annotations):\n- None.",
    "",
    "Exploration agent instructions:",
    "1) Navigate the app according to the scenario.",
    "2) Record each action with selector/url/value/description/timestamp.",
    "3) Record DOM observations useful for robust selectors.",
    "4) If blocked or failing, capture clear error details.",
    "",
    "When complete, run:",
    `stl explore complete ${input.explorationId} --status passed|failed --notes \"...\" --actions '[...]' --dom '[...]'`,
  ].join("\n");
}
