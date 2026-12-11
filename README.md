# token-unite

People spend the AI subscription capacity they would otherwise waste on open source projects that asked for help, each with their own agent on their own machine.

A **Maintainer** lists a repository as a **Project** and breaks what they want into **Tasks**. A **Contributor** claims a Task, works it with their own agent, and delivers a **Submission**. The Maintainer accepts it or sends it back.

Two parts:

- **The Action**, a GitHub Action that lives in each Project. It carries out comment commands such as `/claim` and `/submit` on the Project's Tasks.
- **The site**, a showcase of the Projects and their Tasks. It only reads GitHub: GitHub is the source of truth ([ADR 0001](docs/adr/0001-github-is-the-source-of-truth.md)).

Terms are defined in [GLOSSARY.md](GLOSSARY.md). Decisions are in [docs/adr](docs/adr).

## Current limits

- Projects are assumed safe to work on, and Contributors to act in good faith.
- How a Contributor's agent is isolated while it works on someone else's repository is undecided ([ADR 0002](docs/adr/0002-agent-isolation-is-open.md)).
- There is no Contributor's CLI yet: Contributors act by hand, as described below.
- GitHub keeps only one pending run per concurrency group, so several commands on one Task within a few seconds can lose one without a reply. Send it again.
- Two `/claim`s on different implement Tasks at the same moment can exceed `max_open_prs` by one.

## How a Task moves

A Task belongs to one **Goal**. On GitHub, a Goal is an issue labelled `goal`, and a Task is a sub-issue of it, labelled with its type (`type:planning`, `type:research`, `type:implement`, `type:review`) and its status (`status:<status>`).

```
proposed --/ready--> ready --/claim--> claimed --/submit or /propose--> submitted --/accept--> done
                       ^                  |                                |
                       +-- /release, or --+                                +--/reject--> ready
                           the Claim expires
```

| Task status | Meaning |
|---|---|
| `proposed` | Suggested, not yet approved. |
| `ready` | Approved by the Maintainer, open to Claims. |
| `claimed` | A Contributor holds the Claim for 48 hours. |
| `submitted` | Delivered, waiting for the Maintainer. |
| `done` | The issue is closed. A done Task does not change. |

A Task is **Blocked** while a Task it waits for (GitHub's "blocked by") is still open. It cannot be claimed, whatever its status.

A Task returned to `ready` by `/release`, `/reject` or an expired Claim carries **Prior work** if a link was given. `/claim` shows it to the next Contributor.

A Task with a missing or ambiguous status label counts as `proposed`. The Maintainer may also set a status label by hand.

## Task types and what they expect

| Task type | Submission | Delivered with |
|---|---|---|
| `planning` | New Tasks | `/propose` and a list of Tasks (format below) |
| `research` | A document | `/submit` with the document in the comment, under the command line |
| `implement` | A pull request | `/submit #12` or `/submit` and the pull request's link |
| `review` | Findings on a pull request | `/submit` and a link to the review, inside the pull request under review |

An implement Task needs a pull request in the Project that you wrote, open, with `Closes #<task>` in its description. Submitting it creates a review Task for that pull request. The Task is done when the pull request is merged, so `/accept` does not apply to it.

A review Task cannot be claimed by the author of the pull request it reviews.

## Commands

Write the command on the first line of a new comment on a Task. Edited comments, comments on pull requests and unknown commands are ignored. The Action replies once, and says why when it refuses. Its replies carry a hidden record that holds the Claims: do not edit or delete them.

| Command | Who | When | What it does |
|---|---|---|---|
| `/claim` | Anyone | Task is `ready` and not Blocked | Claims it for 48 hours. The reply shows the Project's rules and any Prior work. Refused when another Contributor holds it, or when an implement Task would exceed the Project's `max_open_prs`. |
| `/release [link]` | The holder | Task is `claimed` | Returns it to `ready`. The optional link (a URL) is kept as Prior work. |
| `/submit` | The holder | Task is `claimed`; not `planning` | Moves it to `submitted`. See the table above for what each type needs. |
| `/propose` | The holder | `planning` Task is `claimed` | Creates the proposed Tasks, then moves it to `submitted`. |
| `/ready` | Maintainer | Task is `proposed` | Moves it to `ready`. |
| `/accept` | Maintainer | Task is `submitted`; not `implement` | Closes it as done. |
| `/reject <reason>` | Maintainer | Task is `submitted` | Returns it to `ready` with the reason, and any link from the Submission as Prior work. Rejecting an implement Task also closes its review Task, if no review was submitted yet. |

The Maintainer is whoever has write access to the Project's repository. Everyone else is a Contributor.

A Claim that passes 48 hours without a Submission is returned to `ready` by an hourly sweep, so it can last up to an hour longer.

### Format of a proposal

`/propose` takes exactly one fenced `yaml` block under the command line, a list of 1 to 20 Tasks. It is valid as a whole or nothing is created.

````
/propose
```yaml
- id: schema
  title: Design the schema
  type: research
  body: What the tables need, and why.
- title: Build the importer
  type: implement
  body: Reads the CSV and writes the tables.
  depends_on: [schema, "#14"]
```
````

| Key | Required | Meaning |
|---|---|---|
| `title` | yes | Up to 256 characters. |
| `type` | yes | `planning`, `research`, `implement` or `review`. |
| `body` | yes | What the Task asks for. |
| `id` | no | A name for `depends_on` to refer to; unique in the list. |
| `depends_on` | no | A list of `id`s in this list, or `#n` for an open Task of the Project. A cycle is refused. |

The new Tasks are `proposed`, in the same Goal as the planning Task, and wait for the Maintainer's `/ready`.

## Join as a Maintainer

1. Add `.token-unite.yml` at the root of the repository. All keys are optional:

   | Key | Meaning |
   |---|---|
   | `pitch` | One line shown on the site. Without it the site uses the repository's description. |
   | `rules` | Text shown to a Contributor when they claim a Task. |
   | `max_open_prs` | A whole number, 1 or more: how many implement Tasks may be `claimed` or `submitted` at once. Without it there is no limit. |

   ```yaml
   pitch: A one-line description of what the Project is for.
   rules: Run `npm test` before you submit.
   max_open_prs: 3
   ```

2. Add `.github/workflows/token-unite.yml`:

   ```yaml
   name: token-unite
   on:
     issue_comment: { types: [created] }
     schedule: [{ cron: '0 * * * *' }]
     workflow_dispatch:
   permissions: { issues: write, pull-requests: read, contents: read }
   concurrency: { group: "token-unite-${{ github.event.issue.number || github.run_id }}" }
   jobs:
     run:
       runs-on: ubuntu-latest
       steps:
         - uses: gianmadd/token-unite@main
   ```

3. Add the `token-unite` topic to the repository. The site lists repositories with that topic and a valid manifest.
4. Run the setup once: Actions tab, `token-unite`, Run workflow. It creates the `type:*` and `status:*` labels and the `goal` label, and the permanent "Maintenance" Goal. It leaves existing ones as they are, so it is safe to run again.
5. Write a Goal: a new issue labelled `goal`.
6. Add Tasks to it: new issues labelled with a `type:*` and a `status:*`, added as sub-issues of the Goal. Use `status:ready` for a Task open to Claims. Or let Contributors propose them with a planning Task.
7. Review what comes in: `/ready` the proposals, `/accept` or `/reject` the Submissions, and merge the pull requests.

## Take and deliver a Task by hand

1. Pick a Task that is `ready` and not Blocked, on the site or in the Project's issues.
2. Comment `/claim`. Read the reply: it holds the Project's rules, any Prior work and how to deliver. You have 48 hours.
3. Work it with your own agent, on your own machine. For an implement Task, fork the Project and open a pull request from the fork with `Closes #<task>` in its description.
4. Deliver, by Task type:
   - `planning`: comment `/propose` and the yaml block.
   - `research`: comment `/submit` and write the document under it.
   - `implement`: comment `/submit #<pull request>`.
   - `review`: review the pull request, then comment `/submit <link to your review>`.
5. If you cannot finish, comment `/release`, with a link to what you have if it helps the next Contributor.
6. The Maintainer answers with `/accept` or `/reject <reason>`. After a rejection the Task is `ready` again: claim it again, starting from the reason.

## Develop

Needs Node 24 and `npm ci`.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests (`node --test`). |
| `npm run typecheck` | Type-checks with `tsc`. |
| `npm run dev:sample` | Starts the site on the sample snapshot in `src/site/sample-snapshot.json`. No GitHub needed. |
| `npm run dev` | Starts the site on live data: it rebuilds the snapshot from GitHub every 5 minutes. Needs `GITHUB_TOKEN`, or a logged-in `gh`. |
| `npm run snapshot` | Writes `public/snapshot.json` from GitHub: every repository with the `token-unite` topic and a manifest. Same token. |
| `npm run build` | Writes the snapshot, then builds the site. |

## License

[MIT](LICENSE).
