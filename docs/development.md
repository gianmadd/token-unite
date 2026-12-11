# Development

Needs Node 24 and `npm ci`.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests (`node --test`). |
| `npm run typecheck` | Type-checks with `tsc`. |
| `npm run dev:sample` | Starts the site on the sample snapshot in `src/site/sample-snapshot.json`. No GitHub needed. |
| `npm run dev` | Starts the site on live data: it rebuilds the snapshot from GitHub every 5 minutes. Needs `GITHUB_TOKEN`, or a logged-in `gh`. |
| `npm run snapshot` | Writes `public/snapshot.json` from GitHub: every repository with the `token-unite` topic and a manifest. Same token. |
| `npm run build` | Writes the snapshot, then builds the site. |

## Map of the code

| Path | Holds |
|---|---|
| `src/core` | The domain model read from GitHub issues, the manifest, the Action's records, the snapshot, and the one interface to GitHub (`github.ts`). `fake-github.ts` is an in-memory GitHub used only by tests. |
| `src/action` | The commands, the proposal parser, the setup run, the hourly sweep, and `main.ts`, the entry point that turns the GitHub event into a handler call. |
| `src/site` | The showcase site (React), with its sample snapshot. |
| `scripts` | `snapshot.ts`, which builds the snapshot from GitHub. |
| `action.yml` | The Action: sets up Node, installs the dependencies, runs `src/action/main.ts`. |

Tests sit next to the code as `*.test.ts`.

## Decisions and mockups

- [docs/adr](adr): the decisions behind the design.
- [docs/mockups](mockups): the mockups of the site; [mockup C](mockups/c-index/README.md) is the chosen direction.
- [GLOSSARY.md](../GLOSSARY.md): the terms.
