---
name: build-feature
description: Implement, test, and review a software feature from an approved spec or a direct build request. Also handle the pull request choice for that build.
---

# Build a feature

1. Treat `$build-feature` with a spec path, or an equivalent request to implement an identified spec, as approval of that spec. With requirements directly in the request, use those as the scope and proceed without a spec. If the user refers to a spec you cannot locate, check the current checkout and repo worktrees for `documentation/feature/<feature-slug>.md`, then ask which file to use if it is still missing or ambiguous. Honor an explicit spec path from the user. If the user only asks for feedback or a preview, respect that scope. Read the repo guidance before editing.
2. With a spec that records a feature branch, work on that branch and use its recorded base as the pull request target. Reuse the branch's existing checkout if it has one. If the branch exists only on the remote, check it out locally. Ask before proceeding if either recorded branch is unavailable, the target cannot be determined, or the user requests a base that conflicts with the recorded one.
3. For a direct request or an older spec without a feature branch, use the base and pull request target explicitly named by the user, then any base already recorded in an older spec, then `develop`. Look for the chosen base locally and on the repo's remote, if configured. If neither has it, ask which branch to use before implementing. Create a feature branch from the chosen base, using the remote-tracking ref if the base exists only on the remote. If using an older spec, add the feature branch and pull request target to it.
4. Preserve any selected spec and unrelated local work when changing checkouts. Use a separate worktree when needed. Read the relevant code and tests on the feature branch and implement the agreed behavior using the repo's conventions. If an open decision or a conflict with the current code would change the agreed behavior, scope, or design, ask the user before making that change and continue any independent work. Record material decisions in the spec if there is one, or in the report for a direct build.
5. Add focused tests for the main behavior and meaningful failure or regression cases. Use the existing test setup where possible and keep any new setup proportionate. Run the relevant tests and repo checks. For visible UI changes, exercise the main flow in a browser when available.
6. Review the diff against the spec's acceptance criteria or the direct request. Fix concrete findings and rerun affected checks. Repeat while the findings are actionable and the fixes stay within scope. If a check remains blocked or a decision still needs the user, report the specific gap.

## Report and handoff

Report the feature branch, what changed, which checks ran and their results, and anything that remains open or unverified. End with the following prompt, using the actual target branch name.

> Any changes? If not, respond
> - **A** to accept the changes and I will create a pull request,
> - or **C** to complete the feature and I will create a pull request and merge it directly to `{target branch}`

Wait for the user's response before publishing. If they request changes, revise on the same feature branch, rerun affected checks, and report again. Both **A** and **C** authorize committing and pushing the feature changes as needed and opening a pull request against the chosen target branch. Reuse an open pull request for this feature branch and target when one exists.

- **A** leaves the pull request open. Report its link.
- **C** also authorizes merging the pull request into the target branch. Follow the repo's merge requirements, verify the result, and report the pull request link and merge status. If the merge is blocked, report the specific reason.
