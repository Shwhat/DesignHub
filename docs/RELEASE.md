# DesignHub software release operations

Software publication is separate from engineering change-order releases inside the application. Main merges, PRs and tag pushes do not publish images. The existing Docker image workflow retains test and image check contexts, PostgreSQL-backed Go tests and frontend checks/build. Its image job is a read-only marker. Merging gives a new version number, not a published image.

## Prepare and test

MAJOR.MINOR.0 is in web/package.json and web/package-lock.json. The last number counts the merges to main since it was committed; `node scripts/release-plan.mjs check` prints the full version in a checkout with full history. It is embedded in the Go executable by Docker build argument VERSION. The in-app history is web/src/about/11-release-notes.md. Every update has its own section. A pull request with changes users notice adds one at the top as `## Short title`, without a number, with `### Topic` headings inside it for several topics. Do not add to a section that is already on main or reword its title. The release workflow writes the number and date of each merge, and a short section for merges without one. Its published notes cover every update of the current MAJOR.MINOR. A local build shows titles without a number. For a bigger step that the owner calls, add its section and run the dry plan:

```sh
node scripts/release-plan.mjs prepare minor
```

Only an assigned release-preparation task repeats with --write, reviews the changes, runs CI and proposes a PR. No version change for routine agent work. No dependency or database edits are made by this tool.

## Release workflow

After this migration is merged, select Explicit DesignHub release in Actions, main, exact current main SHA, counted version and preview or stable. Dry run is true by default; it runs existing CI and builds a multi-architecture OCI archive (amd64 and arm64), validates image labels and records SHA-256. It does not publish or deploy. Notes and archive are workflow artifacts.

Live publication is a separately authorized operation. The owner sets repository variable RELEASE_PUBLICATION_ENABLED=true, selects the channel/version/SHA and supplies confirmation exactly as publish CHANNEL VERSION SHA. Configure protected stable-release and preview-release environments with allowed main branch and required owner reviewers where supported. This migration does not configure settings or grant agents release permissions. Keep the variable unset/false during onboarding and dry runs.

Preview publishes a source-specific immutable preview-<full SHA> tag then :preview. Stable preserves existing numeric version tags (e.g. :2.1.1) and updates :latest only after publishing a new immutable tag and checking version monotonicity against latest. Existing tags are never overwritten. No GitHub Releases or Git tags are created because DesignHub currently distributes through GHCR; reviewed notes and digests are run evidence. Registry transfer is unverified until a separately authorized release. If a partial transfer occurs, inspect tag/digest/alias and recover only with separate approval; do not blindly rerun. Concurrency serializes release jobs and main is rechecked before each registry write.

## Cutover and data safety

Verify legacy main/tag/manual image runs are terminal before merging; do not rerun old publication workflows. Leave opt-in off. The existing Compose file still uses :latest for both init and designhub; do not change their versions independently. For test preview use a separate disposable Compose installation with both images set to the same preview digest and separate volumes/ports. Never seed, restore or test against production data. Back up the engineering Git repository, PostgreSQL and attachments before an authorized upgrade and follow current operator procedures. No deployment is performed by the release workflow. Preserve existing TLS, proxy, internal PDF network, data paths and credentials.

## Agent hygiene

See [AGENTS.md](../AGENTS.md) and [central local audit](https://github.com/Shwhat/Agents/blob/main/Orchestrator/LOCAL-AUDIT.md). PR advisory inventory reports changed instruction paths, not semantic conflicts. On a worker host run the current central scanner outside this repository with --local and allow-entry AGENTS.md and .github/copilot-instructions.md; the scanner is developer tooling, not an end-user runtime prerequisite. Review untracked, ignored, global IDE and cached session sources separately. Findings are not proof and do not authorize deletion. Required checks and actual security policies remain independent.
