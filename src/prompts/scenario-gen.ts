export function buildScenarioGenerationPrompt(): string {
  return [
    "Generate one or more E2E test scenario definitions as JSON.",
    "Output a single JSON object using this exact shape:",
    "{",
    "  \"slug\": \"kebab-case-identifier\",",
    "  \"title\": \"Human readable title\",",
    "  \"priority\": \"low|medium|high|critical\",",
    "  \"tags\": [\"tag-a\", \"tag-b\"],",
    "  \"content\": \"Full markdown scenario including prerequisites, steps, and expected results\"",
    "}",
    "Do not include explanation text outside the JSON object.",
  ].join("\n");
}
