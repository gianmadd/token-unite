# Task state changes go through comment commands

Contributors change a Task's status by commenting commands (`/claim`, `/submit`, `/propose`) that a GitHub Action in the Project carries out, instead of setting labels or creating issues themselves. GitHub does not let people without write access label, assign or add sub-issues in someone else's repository, and Contributors are not collaborators; the commands also leave every step on the public record of the issue.
