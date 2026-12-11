import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeGitHub } from './fake-github.ts';
import { buildSnapshot } from './snapshot.ts';

const repo = (name: string, description: string | null = null) => ({
  full_name: name,
  html_url: `https://github.com/${name}`,
  description,
  stargazers_count: 3,
  owner: name.split('/')[0],
});
const NOW = new Date('2026-12-11T00:00:00Z');

function sandbox() {
  const gh = fakeGitHub();
  gh.addRepo(repo('o/slug', 'From description'), { '.token-unite.yml': 'rules: Small.\nmax_open_prs: 2' });
  const goal = gh.addIssue('o/slug', { number: 1, title: 'Ship', labels: [{ name: 'goal' }] });
  gh.addIssue('o/slug', { number: 2, title: 'Strip', labels: [{ name: 'type:implement' }, { name: 'status:ready' }] }, goal.number);
  return gh;
}

test('a Project with its Goals and Tasks', async () => {
  const s = await buildSnapshot(sandbox(), NOW);
  assert.equal(s.generatedAt, NOW.toISOString());
  assert.equal(s.projects.length, 1);
  const p = s.projects[0];
  assert.equal(p.repo, 'o/slug');
  assert.equal(p.pitch, 'From description');
  assert.equal(p.stars, 3);
  assert.equal(s.version, 2);
  assert.equal(p.maintainer, 'o');
  assert.equal(p.rules, 'Small.');
  assert.equal(p.maxOpenPrs, 2);
  assert.equal(p.goals[0].title, 'Ship');
  assert.deepEqual(p.goals[0].tasks.map((t) => [t.number, t.type, t.status]), [[2, 'implement', 'ready']]);
});

test('a repository without a readable manifest is not in the snapshot', async () => {
  const gh = sandbox();
  gh.addRepo(repo('o/bare'));
  gh.addRepo(repo('o/broken'), { '.token-unite.yml': '{{{' });
  assert.deepEqual((await buildSnapshot(gh, NOW)).projects.map((p) => p.repo), ['o/slug']);
});

test('a pull request labelled goal is not a Goal, and a pull request is never a Task', async () => {
  const gh = sandbox();
  gh.addIssue('o/slug', { number: 3, labels: [{ name: 'goal' }], pull_request: {} });
  gh.addIssue('o/slug', { number: 4, labels: [{ name: 'type:review' }], pull_request: {} }, 1);
  const goals = (await buildSnapshot(gh, NOW)).projects[0].goals;
  assert.deepEqual(goals.map((g) => g.number), [1]);
  assert.deepEqual(goals[0].tasks.map((t) => t.number), [2]);
});

test('a Task lists only its open blockers', async () => {
  const gh = sandbox();
  gh.addIssue('o/slug', { number: 3, labels: [{ name: 'type:research' }, { name: 'status:ready' }] }, 1);
  gh.addIssue('o/slug', { number: 4, state: 'closed', labels: [{ name: 'type:research' }, { name: 'status:done' }] }, 1);
  gh.block('o/slug', 2, 3);
  gh.block('o/slug', 2, 4);
  const tasks = (await buildSnapshot(gh, NOW)).projects[0].goals[0].tasks;
  assert.deepEqual(tasks.find((t) => t.number === 2)!.blockedBy, [3]);
  assert.deepEqual(tasks.find((t) => t.number === 3)!.blockedBy, []);
});

test('the snapshot reads comments and blockers only of ready and claimed Tasks', async () => {
  const gh = sandbox();
  for (const [n, s] of [[3, 'claimed'], [4, 'submitted'], [5, 'proposed']] as const)
    gh.addIssue('o/slug', { number: n, labels: [{ name: 'type:implement' }, { name: `status:${s}` }] }, 1);
  const read: number[] = [];
  const spy = { ...gh, listComments: async (r: string, n: number) => (read.push(n), gh.listComments(r, n)) };
  await buildSnapshot(spy, NOW);
  assert.deepEqual(read.sort(), [2, 3]);
});
