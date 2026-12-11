# Concepts

Terms are defined in [GLOSSARY.md](../GLOSSARY.md): Project, Goal, Task, Task type, Task status, Blocked, Claim, Submission, Prior work. This page says how they show up on GitHub and how a Task moves.

## Goals and Tasks

A Task belongs to one **Goal**. On GitHub, a Goal is an issue labelled `goal`, and a Task is a sub-issue of it, labelled with its type (`type:planning`, `type:research`, `type:implement`, `type:review`) and its status (`status:<status>`).

## Task types and what each Submission is

| Task type | Submission | Delivered with |
|---|---|---|
| `planning` | New Tasks | `/propose` and a list of Tasks ([format](commands.md#format-of-a-proposal)) |
| `research` | A document | `/submit` with the document in the comment, under the command line |
| `implement` | A pull request | `/submit #12` or `/submit` and the pull request's link |
| `review` | Findings on a pull request | `/submit` and a link to the review, inside the pull request under review |

An implement Task needs a pull request in the Project that you wrote, open, with `Closes #<task>` in its description. Submitting it creates a review Task for that pull request. The Task is done when the pull request is merged, so `/accept` does not apply to it.

A review Task cannot be claimed by the author of the pull request it reviews.

## Task statuses and how a Task moves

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

A Task with a missing or ambiguous status label counts as `proposed`. The Maintainer may also set a status label by hand.

## Blocked

A Task is **Blocked** while a Task it waits for (GitHub's "blocked by") is still open. It cannot be claimed, whatever its status.

## Prior work

A Task returned to `ready` by `/release`, `/reject` or an expired Claim carries **Prior work** if a link was given. `/claim` shows it to the next Contributor.

## Claims and expiry

A Claim lasts 48 hours. A Claim that passes 48 hours without a Submission is returned to `ready` by an hourly sweep, so it can last up to an hour longer.

What each command does and refuses is in [Commands](commands.md).
