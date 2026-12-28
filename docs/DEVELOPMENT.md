# Development reference

DesignHub uses Go 1.24, vendored dependencies, PostgreSQL 17 in CI, Node 22 and Svelte 5/Vite. The application embeds its bundled frontend; no runtime internet assets. Current source, tests and the assigned specification determine the actual implementation. Historical handoffs are evidence only.

## Project constraints

- Never use em dashes in any output, including code comments, UI text and docs.
- The app shows only DesignHub branding. Only exception: the Google sign-in button.
- Do not mention or include EPLAN.
- Normal installation and operation must not require users to manually install Python or other programming runtimes or application libraries on their PC or Docker host. Python and other appropriate technologies are permitted in development, CI and application functionality when justified and packaged in the delivered image, managed service or installer. Follow the [central self-contained application policy](https://github.com/Shwhat/Agents/blob/main/docs/self-contained-application-policy.md); keep the existing Go/Svelte architecture unless an authorized change justifies a different approach. Preserve bundled assets, offline behavior, permissions and security isolation.
- Deliverable documents contain no tips or meta-commentary.
- Preserve engineering record numbering, revisions, change-order signatures and signed baselines, permissions, CSRF, access restrictions, audit history, backup/restore and user data. Application software release is distinct from releasing an engineering record inside DesignHub.
- Update affected About pages and reviewed release notes when relevant to the assigned integration; add a new section at the top as `## Short title`, without a number, one per pull request and with `### Topic` headings inside it for several topics. The last number of the version is counted for every merge to main under the [automatic version rule](https://github.com/Shwhat/Agents/blob/main/docs/automatic-versioning.md); nobody types it. Only release preparation changes MAJOR.MINOR.0 in web/package.json and web/package-lock.json. See [release operations](RELEASE.md).
- Scope requirements to the assigned feature; the product roadmap is not an automatic work queue. Actual security and data constraints remain applicable.
- Run focused checks for the assignment. The existing full CI includes npm ci, Svelte checks/build, go vet and go test against disposable PostgreSQL. Do not skip database-backed verification by omitting DESIGNHUB_TEST_DATABASE_URL.

## Source map

The original code map covers the following areas; verify paths against current source.

| Path | Contents |
|---|---|
| `cmd/designhub/` | Commands: `serve`, `init-secrets`, `setup-admin`, `seed`, `backup`, `restore`, `backups`, `healthcheck`, `version` |
| `internal/app/` | HTTP API and business rules: sessions, CSRF, permissions, record locking, items and numbering, BOM, pages, change orders and signatures, work items and NCR workflow, notifications, live updates (Server-Sent Events), search, audit log, backups, scheduler, seed data, user preferences (`users.go`) |
| `internal/model/` | Item format, identifiers, BOM rollup, validation |
| `internal/repo/` | Git repository: commits, branches, merges, signed tags, history |
| `internal/db/` | Connection and migrations (`migrations/0001_schema.sql`, `0002_initial_data.sql`) |
| `internal/auth/`, `internal/config/`, `internal/secrets/` | Password hashing, environment settings, generated secrets |
| `web/` | Svelte frontend: `src/App.svelte` routes and remounts each page per path, `src/pages/` one file per screen, `src/components/` shared parts, `src/lib/` API client, router and state, `src/app.css` shared styles |
| `Dockerfile`, `docker-compose.yml`, `.github/workflows/docker.yml` | Image, deployment and CI |

### Frontend notes

- User preferences are stored per user and key with `GET` and `PUT /api/prefs/{key}`. An unset key returns `null`. Keys in use: `library.cols.<tab>`, `worklist.work`, `worklist.ncr`, `board.work`, `board.ncr`, `mywork`, `editor.mode`, and a BOM tree key per assembly.
- Every page component reads its route `params` once, wrapped in `untrack`. This is correct only because `App.svelte` remounts the page on every path change. If that `{#key}` is ever removed, those reads must become reactive.
- Banners (`.banner`, `.banner.info`, `.banner.warn`) are plain text blocks. Put buttons inline in the text.



## Local verification

Run on a disposable development/test environment, never against a production database or customer repository. Go dependencies are vendored. Build the web bundle before compiling the embedded server.

```sh
cd web && npm ci && npm run check && npm run build && cd ..
go vet -mod=vendor ./...
DESIGNHUB_TEST_DATABASE_URL='postgres://user:password@localhost:5432/designhub_test?sslmode=disable' go test -mod=vendor ./...
CGO_ENABLED=0 go build -mod=vendor -trimpath -ldflags "-s -w" -o designhub ./cmd/designhub
```

The URL is a placeholder for a disposable test database. Without it, database-backed tests can skip. Verify the actual executed tests and report skips. The historic cloud-session limitations in [HANDOFF.md](HANDOFF.md) are not assumptions about the current worker. Local builds require no separate approval when part of authorized implementation; merging, publishing, deploying and destructive operations require their own authorization.

See [SPEC.md](SPEC.md), [DATA-MODEL.md](DATA-MODEL.md), [SCREENS.md](SCREENS.md), [FRONTEND.md](FRONTEND.md), [TEST-PLAN.md](TEST-PLAN.md) and [TEST-PLAN-V2.md](TEST-PLAN-V2.md) for applicable requirements and test cases. Use [README](../README.md) for current operator guidance; actual deployment files and code govern. The historical handoff preserves decisions and test evidence, not active tasks.
