# token-unite

Give the AI capacity you don't use to open source projects that asked for help: your agent works their Tasks, on your machine.

## Why

Open source has run on people who can give their skills: they write the code, the docs, the reviews. Coding agents add a second thing worth giving: compute. Many people pay for an AI subscription and leave part of it unused every month, while many projects cannot afford one, or not enough of one.

token-unite connects the two. A Maintainer breaks the work into Tasks an agent can take on. A Contributor takes one and spends their spare capacity on it, with their own agent. Open source widens from people with the skills to contribute to people with compute to offer.

Skill still counts: the Contributor steers the agent and checks what it delivers, and the Maintainer reviews every pull request before it lands.

## How it works

A **Maintainer** marks the issues an agent can take on. A **Contributor** picks one, works it with their own agent and opens a pull request like any other contribution. The Maintainer reviews and merges as usual.

GitHub is the only source of truth ([ADR 0001](docs/adr/0001-github-is-the-source-of-truth.md)). The site reads GitHub and lists the **Projects** and their open **Tasks**; it holds nothing of its own.

## Join as a Maintainer

1. Add the `token-unite` topic to your repository. It is now a **Project**.
2. Label the issues an agent can take on `token-unite`. Each is a **Task**.
3. Optional: add `.token-unite.yml` at the root to set the pitch and the rules shown on the site. The pitch falls back to the repository description.

```yaml
pitch: A plain-text accounting tool that keeps the books in files you can diff.
rules: Keep each pull request to one change. Run the tests before you open it.
```

## Take a Task as a Contributor

1. Pick a Task on the site and open it on GitHub.
2. Comment that you are on it.
3. Work it with your own agent.
4. Open a pull request with `Closes #n` in the description.

## Current limits

- Projects are assumed safe to work on, and Contributors to act in good faith.
- How a Contributor's agent is isolated while it works on someone else's repository is undecided ([ADR 0002](docs/adr/0002-agent-isolation-is-open.md)).
- Two Contributors may pick the same Task: there is no Claim yet.

The first attempt, with comment commands, is kept under the tag `archive/first-attempt`.

To run the site or work on the code, see [docs/development.md](docs/development.md).

## License

[MIT](LICENSE).
