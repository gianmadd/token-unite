# token-unite

People spend the AI subscription capacity they would otherwise waste on open source projects that asked for help, each with their own agent on their own machine.

## Language

### People

**Maintainer**:
The person who owns a Project and has the final say on everything submitted to it.
_Avoid_: owner, author

**Contributor**:
A person who claims Tasks and works them with their own agent and their own subscription.
_Avoid_: worker, donor, volunteer

### Work

**Project**:
A GitHub repository that has joined token-unite.
_Avoid_: repo, campaign

**Goal**:
An outcome the Maintainer wants for a Project, broken down into Tasks. Every Project has a permanent "maintenance" Goal for work that belongs to no other.
_Avoid_: epic, milestone, objective

**Task**:
A self-contained, typed unit of work that belongs to exactly one Goal.
_Avoid_: issue, ticket, job

**Task type**:
The kind of a Task, which decides what its Submission is: `planning` (new Tasks), `research` (a document), `implement` (a pull request), `review` (findings on a pull request).
_Avoid_: category, kind

**Task status**:
Where a Task stands: `proposed` (suggested, not yet approved), `ready` (approved by the Maintainer, open to Claims), `claimed`, `submitted`, `done`. Only the Maintainer moves a Task from `proposed` to `ready`, accepts a Submission, or rejects it, which returns the Task to `ready`.
_Avoid_: state, stage

**Blocked**:
Said of a Task that depends on another Task that is not yet `done`. A blocked Task cannot be claimed, whatever its status.
_Avoid_: waiting, on hold

**Claim**:
A Contributor's exclusive, time-limited hold on a Task.
_Avoid_: lock, assignment, reservation

**Submission**:
What a Contributor delivers for a claimed Task.
_Avoid_: deliverable, output, result

**Prior work**:
What an earlier Contributor published for a Task that has returned to `ready`, after a rejected Submission or an expired Claim. The next Contributor starts from it instead of from scratch.
_Avoid_: leftover, draft, WIP
