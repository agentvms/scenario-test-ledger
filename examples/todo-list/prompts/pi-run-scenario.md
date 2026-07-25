# STL Scenario Runner Prompt

Run exactly one scenario lifecycle using `stl` in the current repository.

## Rules

- Use the provided `stl` binary path.
- Execute commands directly with the bash tool.
- Keep artifacts inside this repo.
- If Playwright dependencies are missing, install only what is needed.
- If app server is unavailable, start `python3 -m http.server 4173` in background.

## Workflow

1. Validate scenario exists:
   - `stl scenario get <scenario-id> --json`
2. Start exploration:
   - `stl explore start <scenario-id>`
   - Parse `Exploration ID` from output.
3. Complete exploration as passed:
   - Include concise notes.
   - Include a non-empty actions JSON array.
   - Include a non-empty DOM observations JSON array.
4. Start codification:
   - `stl codify start <exploration-id>`
   - Parse `Codified Test ID` from output.
5. Write Playwright test to:
   - `tests/generated/scenario-<scenario-id>.spec.ts`
   - Target URL: `http://localhost:4173`
   - Must assert expected scenario outcomes.
6. Complete codification:
   - `stl codify complete <codified-test-id> --content-file tests/generated/scenario-<scenario-id>.spec.ts`
7. Execute test:
   - `stl run <codified-test-id> --no-evidence`
8. Print report:
   - `stl report <scenario-id>`

## Final Output

Return a short summary with:
- scenario id
- exploration id
- codified test id
- run status/result
- files created/updated
