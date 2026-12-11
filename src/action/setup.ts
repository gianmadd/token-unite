// The manual setup run: the labels and the maintenance Goal, created when missing.
import type { GitHub } from '../core/github.ts';
import { GOAL_LABEL, LABELS, MAINTENANCE_GOAL } from '../core/model.ts';

export async function setup(github: GitHub, repo: string): Promise<void> {
  for (const label of LABELS) await github.ensureLabel(repo, label); // an existing label is left as it is
  const goals = await github.listGoals(repo);
  if (goals.some((g) => g.title === MAINTENANCE_GOAL && !g.pull_request)) return;
  await github.createIssue(repo, {
    title: MAINTENANCE_GOAL,
    body: 'The permanent Goal for work that belongs to no other Goal.',
    labels: [GOAL_LABEL],
  });
}
