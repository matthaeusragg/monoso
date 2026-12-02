---
name: build-feature
description: Implement, test, and review an approved software feature spec. Use when the user asks to build a specific spec.
---

# Build a feature

1. Treat the user's explicit `$build-feature` request with a spec path, or an equivalent request to implement an identified spec, as approval of that spec. If the spec is ambiguous, ask which file to use. If the user only asks for feedback or a preview, respect that scope. Read the spec, repo guidance, and relevant code and tests before editing.
2. Implement the agreed behavior using the repo's conventions. Resolve routine implementation choices in the code. If an open decision or a conflict with the current code would change the agreed behavior, scope, or design, ask the user before making that change and continue any independent work. Record material decisions in the spec so the handoff remains current.
3. Add focused tests for the main behavior and meaningful failure or regression cases. Use the existing test setup where possible and keep any new setup proportionate. Run the relevant tests and repo checks. For visible UI changes, exercise the main flow in a browser when available.
4. Review the diff against the acceptance criteria. Fix concrete findings and rerun affected checks. Repeat while the findings are actionable and the fixes stay within scope. If a check remains blocked or a decision still needs the user, report the specific gap.

Finish with a short report on what changed, which checks ran and their results, and anything that remains open or unverified.
