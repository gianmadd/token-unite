// Entry point of the Action: turns the GitHub event into a handler call.
import { readFileSync } from 'node:fs';
import { restGitHub, type GitHub } from '../core/github.ts';
import { handleComment } from './commands.ts';
import { setup } from './setup.ts';
import { sweep } from './sweep.ts';

export async function main(env: NodeJS.ProcessEnv, github: GitHub = restGitHub(env.GITHUB_TOKEN!)): Promise<void> {
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH!, 'utf8'));
  if (env.GITHUB_EVENT_NAME === 'schedule') return void (await sweep(github, env.GITHUB_REPOSITORY!, new Date()));
  if (env.GITHUB_EVENT_NAME === 'workflow_dispatch') return setup(github, env.GITHUB_REPOSITORY!);
  // A new comment only: edits and other events have no handler.
  if (env.GITHUB_EVENT_NAME !== 'issue_comment' || event.action !== 'created') return;
  await handleComment(github, {
    repo: env.GITHUB_REPOSITORY!,
    issue: event.issue.number,
    onPullRequest: Boolean(event.issue.pull_request),
    author: event.comment.user.login,
    body: event.comment.body ?? '',
    commentUrl: event.comment.html_url,
  }, new Date());
}

if (import.meta.url === `file://${process.argv[1]}`) await main(process.env);
