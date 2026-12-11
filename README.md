# token-unite

Give the AI capacity you don't use to open source projects that asked for help: your agent works their Tasks, on your machine.

## Why

Open source has run on people who can give their skills: they write the code, the docs, the reviews. Coding agents add a second thing worth giving: compute. Many people pay for an AI subscription and leave part of it unused every month, while many projects cannot afford one, or not enough of one.

token-unite connects the two. A Maintainer breaks the work into Tasks an agent can take on. A Contributor claims one and spends their spare capacity on it, with their own agent. Open source widens from people with the skills to contribute to people with compute to offer.

Skill still counts: the Contributor steers the agent and checks what it delivers, and the Maintainer judges every Submission before it lands.

## How it works

1. A **Maintainer** lists a repository as a **Project** and posts **Tasks** in a **Goal**.
2. A **Contributor** comments `/claim` on a Task and works it with their own agent.
3. The Contributor delivers a **Submission**. The Maintainer accepts it or sends it back.
4. The site shows the Projects and their Tasks.

Two parts:

- **The Action**, a GitHub Action that lives in each Project. It carries out comment commands such as `/claim` and `/submit` on the Project's Tasks.
- **The site**, a showcase of the Projects and their Tasks. It only reads GitHub: GitHub is the source of truth ([ADR 0001](docs/adr/0001-github-is-the-source-of-truth.md)).

## Documentation

| Page | For |
|---|---|
| [Concepts](docs/concepts.md) | Anyone: Goals, Tasks, statuses, Claims. |
| [Maintainers](docs/maintainers.md) | A Maintainer joining a repository and running it. |
| [Contributors](docs/contributors.md) | A Contributor taking and delivering a Task. |
| [Commands](docs/commands.md) | Reference for every command and the proposal format. |
| [Development](docs/development.md) | Someone working on token-unite itself. |
| [GLOSSARY.md](GLOSSARY.md) | The terms, defined. |
| [docs/adr](docs/adr) | The decisions behind the design. |

The full index is [docs/README.md](docs/README.md).

## Current limits

- Projects are assumed safe to work on, and Contributors to act in good faith.
- How a Contributor's agent is isolated while it works on someone else's repository is undecided ([ADR 0002](docs/adr/0002-agent-isolation-is-open.md)).
- There is no Contributor's CLI yet: Contributors act by hand, as described in [Contributors](docs/contributors.md).
- GitHub keeps only one pending run per concurrency group, so several commands on one Task within a few seconds can lose one without a reply. Send it again.
- Two `/claim`s on different implement Tasks at the same moment can exceed `max_open_prs` by one.

## License

[MIT](LICENSE).
