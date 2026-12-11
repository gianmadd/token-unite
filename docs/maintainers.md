# Maintainers

How to join a repository to token-unite as a Maintainer and run it. Terms are in [GLOSSARY.md](../GLOSSARY.md); the Task life is in [Concepts](concepts.md).

## Join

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

## Write Goals and Tasks

1. Write a Goal: a new issue labelled `goal`.
2. Add Tasks to it: new issues labelled with a `type:*` and a `status:*`, added as sub-issues of the Goal. Use `status:ready` for a Task open to Claims. Or let Contributors propose them with a planning Task ([proposal format](commands.md#format-of-a-proposal)).

## Review what comes in

`/ready` the proposals, `/accept` or `/reject` the Submissions, and merge the pull requests. Each command is in [Commands](commands.md#the-commands).
