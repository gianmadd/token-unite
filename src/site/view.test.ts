import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Goal, Project, Task } from '../core/model.ts';
import { claimableCount, expiresIn, filterTasks, orderGoals, orderProjects, parseRoute, projectHref } from './view.ts';

const task = (number: number, extra: Partial<Task> = {}): Task => ({
  number, title: `T${number}`, url: '', type: 'implement', status: 'ready', claim: null, blockedBy: [], priorWork: null, ...extra,
});
const goal = (number: number, tasks: Task[], open = true): Goal => ({ number, title: `G${number}`, url: '', open, tasks });
const project = (repo: string, goals: Goal[]): Project => ({
  repo, url: '', pitch: '', stars: 0, maintainer: 'o', rules: null, maxOpenPrs: null, goals,
});

test('an address opens the Project it names; anything else is the list', () => {
  assert.deepEqual(parseRoute('#/p/o/slug'), { view: 'project', repo: 'o/slug' });
  assert.deepEqual(parseRoute(projectHref('o/my.repo')), { view: 'project', repo: 'o/my.repo' });
  for (const h of ['', '#', '#/', '#how', '#/p/o', '#/p/o/a/b', '#/p/%E0%A4%A']) assert.deepEqual(parseRoute(h), { view: 'list' });
});

test('filters combine, and "all" lets everything through', () => {
  const tasks = [task(1, { type: 'review' }), task(2), task(3, { status: 'claimed' }), task(4, { type: 'review', status: 'claimed' })];
  const nums = (type: Parameters<typeof filterTasks>[1]['type'], status: Parameters<typeof filterTasks>[1]['status']) =>
    filterTasks(tasks, { type, status }).map((t) => t.number);
  assert.deepEqual(nums('all', 'all'), [1, 2, 3, 4]);
  assert.deepEqual(nums('review', 'all'), [1, 4]);
  assert.deepEqual(nums('all', 'claimed'), [3, 4]);
  assert.deepEqual(nums('review', 'claimed'), [4]);
  assert.deepEqual(nums('planning', 'done'), []);
});

test('claimable counts ready Tasks that are not Blocked, across Goals', () => {
  const p = project('o/a', [
    goal(1, [task(2), task(3, { blockedBy: [2] }), task(4, { status: 'proposed' })]),
    goal(5, [task(6)], false),
  ]);
  assert.equal(claimableCount(p), 2);
});

test('Projects with more claimable Tasks come first; ties keep a stable order by name', () => {
  const few = project('o/few', [goal(1, [task(2)])]);
  const many = project('o/many', [goal(1, [task(2), task(3)])]);
  const none = project('o/aaa', []);
  const tie = project('o/tie', [goal(1, [task(2)])]);
  assert.deepEqual(orderProjects([none, tie, few, many]).map((p) => p.repo), ['o/many', 'o/few', 'o/tie', 'o/aaa']);
});

test('open Goals come before closed ones, each keeping its order', () => {
  const goals = [goal(1, [], false), goal(2, []), goal(3, [], false), goal(4, [])];
  assert.deepEqual(orderGoals(goals).map((g) => g.number), [2, 4, 1, 3]);
});

test('a Claim says how long it has left', () => {
  const now = new Date('2026-12-11T00:00:00Z');
  const at = (h: number) => ({ by: 'a', expiresAt: new Date(now.getTime() + h * 3_600_000).toISOString() });
  assert.equal(expiresIn(at(31.5), now), 'expires in 31 h');
  assert.equal(expiresIn(at(0.5), now), 'expires in less than 1 h');
  assert.equal(expiresIn(at(-1), now), 'expired');
});
