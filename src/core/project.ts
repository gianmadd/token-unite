// Reads a Project's Goals and Tasks through the GitHub interface.
import { goalFrom, type Goal } from './model.ts';
import type { GitHub } from './github.ts';

export async function readGoals(github: GitHub, repo: string): Promise<Goal[]> {
  // A pull request is never a Goal, whatever its labels say (taskFrom drops them as Tasks).
  const goals = (await github.listGoals(repo)).filter((i) => !i.pull_request);
  return Promise.all(goals.map(async (g) => goalFrom(g, await github.listTasks(repo, g.number))));
}
