// The hourly sweep: returns every Task whose Claim has ended to ready.
import { ACTION_LOGIN, type GitHub } from '../core/github.ts';
import { MANIFEST_PATH, parseManifest } from '../core/manifest.ts';
import { CLAIM_HOURS } from '../core/model.ts';
import { readTask, setStatus } from '../core/project.ts';
import { writeRecord } from '../core/records.ts';

/** Number of Tasks returned to ready. A Claim with no record counts as ended. */
export async function sweep(github: GitHub, repo: string, now: Date): Promise<number> {
  if (!parseManifest(await github.readFile(repo, MANIFEST_PATH))) return 0;
  let returned = 0;
  for (const goal of await github.listGoals(repo)) {
    if (goal.pull_request) continue;
    for (const { number, state, labels } of await github.listTasks(repo, goal.number)) {
      if (state !== 'open' || !labels.some((l) => l.name === 'status:claimed')) continue;
      const ctx = await readTask(github, repo, number);
      const { status, claim } = ctx?.task ?? {};
      if (!ctx || status !== 'claimed' || (claim && new Date(claim.expiresAt) > now)) continue;
      await setStatus(github, repo, ctx.issue, 'ready');
      const text = claim
        ? `The Claim of @${claim.by} ended: no Submission within ${CLAIM_HOURS} hours. This Task is ready again.`
        : 'The Claim on this Task ended: no record says who held it. This Task is ready again.';
      await github.comment(repo, number, writeRecord(text, { v: 1, event: 'expired', by: claim?.by ?? ACTION_LOGIN, at: now.toISOString() }));
      returned++;
    }
  }
  return returned;
}
