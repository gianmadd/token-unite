# Commands

Reference for the comment commands. For how a Task moves, see [Concepts](concepts.md). For use by hand, see [Contributors](contributors.md) and [Maintainers](maintainers.md).

The Maintainer is whoever has write access to the Project's repository. Everyone else is a Contributor.

## How commands are read

Write the command on the first line of a new comment on a Task. Edited comments, comments on pull requests and unknown commands are ignored. The Action replies once, and says why when it refuses. Its replies carry a hidden record that holds the Claims: do not edit or delete them.

## The commands

| Command | Who | When | What it does |
|---|---|---|---|
| `/claim` | Anyone | Task is `ready` and not Blocked | Claims it for 48 hours. The reply shows the Project's rules and any Prior work. Refused when another Contributor holds it, or when an implement Task would exceed the Project's `max_open_prs`. |
| `/release [link]` | The holder | Task is `claimed` | Returns it to `ready`. The optional link (a URL) is kept as Prior work. |
| `/submit` | The holder | Task is `claimed`; not `planning` | Moves it to `submitted`. What each Task type needs is in [Concepts](concepts.md#task-types-and-what-each-submission-is). |
| `/propose` | The holder | `planning` Task is `claimed` | Creates the proposed Tasks, then moves it to `submitted`. |
| `/ready` | Maintainer | Task is `proposed` | Moves it to `ready`. |
| `/accept` | Maintainer | Task is `submitted`; not `implement` | Closes it as done. |
| `/reject <reason>` | Maintainer | Task is `submitted` | Returns it to `ready` with the reason, and any link from the Submission as Prior work. Rejecting an implement Task also closes its review Task, if no review was submitted yet. |

## Format of a proposal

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
