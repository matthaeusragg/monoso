---
name: spec-feature
description: Draft or revise a feature spec for a software project, from a rough idea or concrete requirements. Clarify behavior with the user and save a spec for their review before implementation.
---

# Specify a feature

1. Read the repo guidance, relevant code and tests, and related specs under `docs/features/`. Use prior specs to recover decisions and check the current code for behavior that matters to this feature. For a new project, use the context available. If revising a spec, edit that file and preserve decisions the user has already made.
2. Ask the user about ambiguities that materially affect the behavior, scope, or design. Group related questions and suggest a default when useful. Record reasonable assumptions for small decisions. If drafting while a material decision is pending, make it visible in the user-facing section and flag it before handoff.
3. Use [the spec template](assets/feature-spec.md) to write `docs/features/<feature-slug>.md` at the repo root. Keep the first section brief. Give the implementer observable acceptance criteria, relevant code or spec references, and a way to verify the important behavior. Add a sketch, flow, or mockup when it helps the user make a design decision. Split into linked specs only when the pieces can be approved and delivered independently, and record any dependencies.
4. Before handoff, check that the two sections agree, the criteria can be verified, and the spec can be understood from the repo alone. Fix gaps you can resolve and surface remaining decisions. Limit changes in this phase to specs and any supporting design artifacts.

Link the spec in your reply and summarize what the user should review. For revisions, invite them to use `$spec-feature` with the same path. Once they are satisfied, `$build-feature` with the spec path is the approval and handoff. For split specs, identify which can be built first.
