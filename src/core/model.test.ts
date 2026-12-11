import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taskFrom, goalFrom } from './model.ts';
import type { Issue } from './github.ts';

const issue = (labels: string[], extra: Partial<Issue> = {}): Issue => ({
  id: 1006,
  number: 6,
  body: '',
  user: { login: 'o' },
  title: 'Strip diacritics',
  html_url: 'https://github.com/o/r/issues/6',
  state: 'open',
  labels: labels.map((name) => ({ name })),
  ...extra,
});

test('reads type and status from labels', () => {
  const t = taskFrom(issue(['type:implement', 'status:ready']));
  assert.equal(t?.type, 'implement');
  assert.equal(t?.status, 'ready');
});

test('an issue without exactly one Task type is not a Task', () => {
  assert.equal(taskFrom(issue(['status:ready'])), null);
  assert.equal(taskFrom(issue(['type:implement', 'type:review'])), null);
  assert.equal(taskFrom(issue(['type:bogus'])), null);
});

test('missing or ambiguous status reads as proposed', () => {
  assert.equal(taskFrom(issue(['type:research']))?.status, 'proposed');
  assert.equal(taskFrom(issue(['type:research', 'status:ready', 'status:claimed']))?.status, 'proposed');
});

test('closed is done, closed as not planned is dropped', () => {
  assert.equal(taskFrom(issue(['type:review', 'status:submitted'], { state: 'closed' }))?.status, 'done');
  assert.equal(taskFrom(issue(['type:review'], { state: 'closed', state_reason: 'not_planned' })), null);
});

test('claimedBy is the assignee, only while claimed', () => {
  const by = [{ login: 'ada' }];
  assert.equal(taskFrom(issue(['type:research', 'status:claimed'], { assignees: by }))?.claimedBy, 'ada');
  assert.equal(taskFrom(issue(['type:research', 'status:ready'], { assignees: by }))?.claimedBy, null);
});

test('a Goal keeps only its valid Tasks', () => {
  const g = goalFrom(issue(['goal'], { number: 2 }), [issue(['type:planning', 'status:ready']), issue(['bug'])]);
  assert.equal(g.tasks.length, 1);
  assert.equal(g.open, true);
});
