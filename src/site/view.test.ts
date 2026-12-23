import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project } from '../core/model.ts';
import { orderProjects, parseRoute, projectHref } from './view.ts';

const project = (repo: string, tasks: number): Project => ({
  repo, url: '', pitch: '', rules: null,
  tasks: Array.from({ length: tasks }, (_, i) => ({ number: i + 1, title: 't', url: '' })),
});

test('a Project address round-trips', () => {
  assert.equal(projectHref('o/r'), '#/p/o/r');
  assert.deepEqual(parseRoute(projectHref('o/r')), { view: 'project', repo: 'o/r' });
});

test('anything else is the list', () => {
  for (const hash of ['', '#', '#/p/o', '#/p/o/r/x', '#/p/%E0%A4%A/r']) assert.deepEqual(parseRoute(hash), { view: 'list' });
});

test('Projects with more open Tasks come first, then by name', () => {
  const list = [project('o/b', 1), project('o/z', 3), project('o/a', 1)];
  assert.deepEqual(orderProjects(list).map((p) => p.repo), ['o/z', 'o/a', 'o/b']);
  assert.deepEqual(list.map((p) => p.repo), ['o/b', 'o/z', 'o/a']);
});
