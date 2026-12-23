---
status: superseded by the baseline restart; archived with the first attempt (tag `archive/first-attempt`)
---

# Task state changes go through comment commands

Contributors change a Task's status by commenting commands (`/claim`, `/submit`, `/propose`) that a GitHub Action in the Project carries out, instead of setting labels or creating issues themselves. GitHub does not let people without write access label, assign or add sub-issues in someone else's repository, and Contributors are not collaborators; the commands also leave every step on the public record of the issue.

The Maintainer's commands (`/ready`, `/accept`, `/reject`) go the same way, and the Action checks who wrote each command before acting on it. The Maintainer may also set a status label by hand, so the Action has to cope with any status it finds.

## Consequences

Who holds a Claim is read from the author of the `/claim` comment, not from the issue's assignee: GitHub does not reliably let an Action assign someone who is not a collaborator, and fails silently when it cannot.
