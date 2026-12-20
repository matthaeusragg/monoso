---
name: spec-feature
description: Draft or revise a feature spec for a software project, from a rough idea or concrete requirements. Clarify behavior with the user and save a spec for their review before implementation.
---

# Specify a feature

1. Read the repo guidance. When revising, find the spec in the current checkout or the repo's other worktrees. Use its recorded feature branch and target, and preserve earlier decisions. If a recorded branch is unavailable, or the user requests a conflicting base, ask how to proceed.
2. When a new branch is needed, use the base and pull request target explicitly named by the user, then any base already recorded in an older spec, then `develop`. Look for the chosen base locally and on the repo's remote, if configured. If neither has it, ask which base to use before creating the feature branch or writing the spec. If the base exists only on the remote, use its remote-tracking ref.
3. Read the relevant code, tests, and related specs under `documentation/feature/` on the chosen base or recorded feature branch. Use prior specs to recover decisions and the code to check current behavior. Ask about ambiguities that materially affect the behavior, scope, or design. Group related questions and suggest a default when useful. Record reasonable assumptions and flag material decisions that are still open.
4. Create a feature branch from the chosen base for each spec that lacks one, using an available name such as `feature/<feature-slug>`. Split into linked specs only when the pieces can be approved and delivered independently, and record any dependencies. Reuse the recorded branch's checkout when revising. Use separate worktrees when needed to preserve unrelated local work or keep drafts on their respective branches.
5. On the feature branch, use [the spec template](assets/feature-spec.md) to write `documentation/feature/<feature-slug>.md`, or revise the existing file. Fill in the exact feature branch name and the base branch name that will be the pull request target. Keep the first section brief. Give the implementer observable acceptance criteria, relevant repo references, and a way to verify the important behavior. Add a sketch, flow, or mockup when it helps the user make a design decision.
6. Before handoff, check that the branch and target are recorded, the two sections agree, and the spec can be understood and verified from the repo alone. Fix gaps you can resolve and surface remaining decisions. Limit file changes to specs and supporting design artifacts.

Link the spec in its actual checkout, name the feature branch, and summarize what the user should review. For revisions, invite them to use `$spec-feature` with the same path. Once they are satisfied, `$build-feature` with the spec path is the approval and handoff. For split specs, identify which can be built first.
