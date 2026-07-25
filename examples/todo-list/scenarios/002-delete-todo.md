# Scenario: Delete a todo

## Goal
Verify a user can remove a todo from the list.

## Preconditions
- App is running at `http://localhost:4173`
- At least one todo exists

## Steps
1. Open the app.
2. Add a todo with text `Call dentist`.
3. Confirm `Call dentist` appears in the list.
4. Click the **Delete** button for `Call dentist`.
5. Verify `Call dentist` is no longer visible.

## Expected Result
The selected todo is deleted from the UI.
