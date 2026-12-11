import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeGitHub } from '../core/fake-github.ts';
import { LABELS, MAINTENANCE_GOAL } from '../core/model.ts';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from './main.ts';
import { setup } from './setup.ts';

const REPO = 'o/slug';
const fresh = () => {
  const gh = fakeGitHub();
  gh.addRepo({ full_name: REPO, html_url: '', description: null, stargazers_count: 0, owner: 'o' });
  return gh;
};

test('setup creates the labels and the maintenance Goal; a second run changes nothing', async () => {
  const gh = fresh();
  await setup(gh, REPO);
  const after1 = { labels: gh.labels(REPO), goals: await gh.listGoals(REPO) };
  assert.deepEqual(after1.labels, LABELS);
  assert.equal(LABELS.length, 9);
  assert.deepEqual(after1.goals.map((g) => g.title), [MAINTENANCE_GOAL]);
  await setup(gh, REPO);
  assert.deepEqual({ labels: gh.labels(REPO), goals: await gh.listGoals(REPO) }, after1);
});

test('setup leaves labels and a maintenance Goal that already exist as they are', async () => {
  const gh = fresh();
  const mine = { name: 'goal', color: '000000', description: 'mine' };
  await gh.ensureLabel(REPO, mine);
  gh.addIssue(REPO, { number: 7, title: MAINTENANCE_GOAL, state: 'closed', labels: [{ name: 'goal' }] });
  await setup(gh, REPO);
  assert.deepEqual(gh.labels(REPO).find((l) => l.name === 'goal'), mine);
  assert.equal(gh.labels(REPO).length, LABELS.length);
  assert.equal((await gh.listGoals(REPO)).length, 1);
});

test('the entry point runs setup on a manual run', async () => {
  const gh = fresh();
  const path = join(mkdtempSync(join(tmpdir(), 'tu-')), 'event.json');
  writeFileSync(path, '{}');
  await main({ GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_EVENT_PATH: path, GITHUB_REPOSITORY: REPO }, gh);
  assert.equal(gh.labels(REPO).length, LABELS.length);
  assert.equal((await gh.listGoals(REPO)).length, 1);
});
