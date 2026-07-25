# Scenario: Clear completed todos

## Goal
Verify completed todos can be removed in bulk.

## Preconditions
- App is running at `http://localhost:4173`

## Steps
1. Open the app.
2. Add todo `Task A` and `Task B`.
3. Mark both todos complete.
4. Click **Clear completed**.
5. Verify neither `Task A` nor `Task B` appears in the list.
6. Verify empty state `No todos yet.` is visible.

## Expected Result
All completed todos are removed when the clear button is clicked.
