import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ACTION_LOGIN } from '../core/github.ts';
import { fakeGitHub } from '../core/fake-github.ts';
import { readGoals } from '../core/project.ts';
import { readRecords } from '../core/records.ts';
import { handleComment } from './commands.ts';
import { main } from './main.ts';
import { sweep } from './sweep.ts';

const REPO = 'o/slug';
const T0 = new Date('2026-12-11T20:40:00Z');
const hoursAfter = (h: number) => new Date(T0.getTime() + h * 3600_000);
const labels = (...names: string[]) => names.map((name) => ({ name }));

/** Goal #1 with ready Tasks #2 to #4, and #5 labelled claimed that has no Claim record. */
function project(files: Record<string, string> = { '.token-unite.yml': 'rules: x' }) {
  const gh = fakeGitHub();
  gh.addRepo({ full_name: REPO, html_url: '', description: null, stargazers_count: 0, owner: 'o' }, files);
  gh.addIssue(REPO, { number: 1, labels: labels('goal') });
  for (const n of [2, 3, 4]) gh.addIssue(REPO, { number: n, labels: labels('type:implement', 'status:ready') }, 1);
  gh.addIssue(REPO, { number: 5, labels: labels('type:implement', 'status:claimed') }, 1);
  return gh;
}
const claim = (gh: ReturnType<typeof fakeGitHub>, n: number, by: string, at: Date) =>
  handleComment(gh, { repo: REPO, issue: n, onPullRequest: false, author: by, body: '/claim', commentUrl: '' }, at);
const tasks = async (gh: ReturnType<typeof fakeGitHub>) => (await readGoals(gh, REPO)).flatMap((g) => g.tasks);

test('invariant: after a sweep, no Claim is past its expiry', async () => {
  const gh = project();
  await claim(gh, 2, 'mira', T0);
  await claim(gh, 3, 'okonkwo-j', hoursAfter(30));
  for (const h of [0, 47, 48, 49, 77, 78, 100]) {
    await sweep(gh, REPO, hoursAfter(h));
    for (const t of await tasks(gh)) if (t.status === 'claimed') assert.ok(t.claim && new Date(t.claim.expiresAt) > hoursAfter(h), `#${t.number} at ${h}h`);
  }
});

test('an expired Claim returns the Task to ready with a reply naming the Contributor; a live one is left alone', async () => {
  const gh = project();
  await claim(gh, 2, 'mira', T0);
  await claim(gh, 3, 'okonkwo-j', hoursAfter(30));
  assert.equal(await sweep(gh, REPO, hoursAfter(49)), 2); // #2 expired, #5 has no record
  const byNumber = Object.fromEntries((await tasks(gh)).map((t) => [t.number, t]));
  assert.equal(byNumber[2].status, 'ready');
  assert.equal(byNumber[3].status, 'claimed');
  const replies = (await gh.listComments(REPO, 2)).filter((c) => c.user.login === ACTION_LOGIN);
  assert.match(replies.at(-1)!.body, /^The Claim of @mira ended/);
  assert.deepEqual(readRecords(replies).at(-1), { v: 1, event: 'expired', by: 'mira', at: hoursAfter(49).toISOString() });
  assert.equal((await gh.listComments(REPO, 3)).length, 1); // only its claim reply
});

test('a Task labelled claimed with no Claim record is returned to ready, and can be claimed again', async () => {
  const gh = project();
  assert.equal(await sweep(gh, REPO, T0), 1);
  assert.equal((await tasks(gh)).find((t) => t.number === 5)!.status, 'ready');
  await claim(gh, 5, 'mira', T0);
  assert.equal((await tasks(gh)).find((t) => t.number === 5)!.claim!.by, 'mira');
  await claim(gh, 2, 'mira', T0);
  await sweep(gh, REPO, hoursAfter(49));
  await claim(gh, 2, 'okonkwo-j', hoursAfter(50));
  assert.equal((await tasks(gh)).find((t) => t.number === 2)!.claim!.by, 'okonkwo-j');
});

test('without a readable manifest the sweep does nothing', async () => {
  const gh = project({});
  assert.equal(await sweep(gh, REPO, T0), 0);
  assert.equal((await tasks(gh)).find((t) => t.number === 5)!.status, 'claimed');
});

test('the entry point sweeps on the schedule event', async () => {
  const gh = project();
  const path = join(mkdtempSync(join(tmpdir(), 'tu-')), 'event.json');
  writeFileSync(path, '{}');
  await main({ GITHUB_EVENT_NAME: 'schedule', GITHUB_EVENT_PATH: path, GITHUB_REPOSITORY: REPO }, gh);
  assert.equal((await tasks(gh)).find((t) => t.number === 5)!.status, 'ready');
});

test('the sweep reads only the Tasks labelled claimed', async () => {
  const gh = project();
  const read: number[] = [];
  const spy = { ...gh, getIssue: async (repo: string, n: number) => (read.push(n), gh.getIssue(repo, n)) };
  await sweep(spy, REPO, T0);
  assert.deepEqual(read, [5]);
});
