# Contributors

How to take and deliver a Task by hand. There is no Contributor's CLI yet. Task types and statuses are in [Concepts](concepts.md); every command is in [Commands](commands.md).

1. Pick a Task that is `ready` and not Blocked, on the site or in the Project's issues.
2. Comment `/claim`. Read the reply: it holds the Project's rules, any Prior work and how to deliver. You have 48 hours.
3. Work it with your own agent, on your own machine. For an implement Task, fork the Project and open a pull request from the fork with `Closes #<task>` in its description.
4. Deliver, by Task type:
   - `planning`: comment `/propose` and the yaml block ([format](commands.md#format-of-a-proposal)).
   - `research`: comment `/submit` and write the document under it.
   - `implement`: comment `/submit #<pull request>`.
   - `review`: review the pull request, then comment `/submit <link to your review>`.
5. If you cannot finish, comment `/release`, with a link to what you have if it helps the next Contributor.
6. The Maintainer answers with `/accept` or `/reject <reason>`. After a rejection the Task is `ready` again: claim it again, starting from the reason.
