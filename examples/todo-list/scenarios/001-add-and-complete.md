# Scenario: Add and complete a todo

## Goal
Verify a user can add a todo, mark it complete, and see the active count update.

## Preconditions
- App is running at `http://localhost:4173`
- Browser localStorage for this origin can be cleared

## Steps
1. Open the app.
2. Enter `Buy milk` in the todo input.
3. Click **Add**.
4. Verify `Buy milk` appears in the list.
5. Verify the footer shows `1 item left`.
6. Check the todo checkbox.
7. Verify the item appears visually completed (line-through style).
8. Verify the footer shows `0 items left`.

## Expected Result
Todo is created and can be marked complete, with count updates shown in the footer.
