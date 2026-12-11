import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taskFrom, goalFrom, isClaimable } from './model.ts';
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
  const t = taskFrom(issue(['type:implement', 'status:ready']), [], []);
  assert.equal(t?.type, 'implement');
  assert.equal(t?.status, 'ready');
});

test('an issue without exactly one Task type is not a Task', () => {
  assert.equal(taskFrom(issue(['status:ready']), [], []), null);
  assert.equal(taskFrom(issue(['type:implement', 'type:review']), [], []), null);
  assert.equal(taskFrom(issue(['type:bogus']), [], []), null);
});

test('missing or ambiguous status reads as proposed', () => {
  assert.equal(taskFrom(issue(['type:research']), [], [])?.status, 'proposed');
  assert.equal(taskFrom(issue(['type:research', 'status:ready', 'status:claimed']), [], [])?.status, 'proposed');
});

test('closed is done, closed as not planned is dropped', () => {
  assert.equal(taskFrom(issue(['type:review', 'status:submitted'], { state: 'closed' }), [], [])?.status, 'done');
  assert.equal(taskFrom(issue(['type:review'], { state: 'closed', state_reason: 'not_planned' }), [], []), null);
});

test('the Claim and Prior work come from the records, and only for the status they belong to', () => {
  const claimed = { v: 1, event: 'claimed', by: 'ada', at: 'a', expiresAt: 'e' } as const;
  const released = { v: 1, event: 'released', by: 'ada', at: 'a', priorWork: 'https://x/1' } as const;
  const c = taskFrom(issue(['type:research', 'status:claimed']), [claimed], [3]);
  assert.deepEqual(c?.claim, { by: 'ada', expiresAt: 'e' });
  assert.equal(c?.priorWork, null);
  assert.deepEqual(c?.blockedBy, [3]);
  const r = taskFrom(issue(['type:research', 'status:ready']), [claimed, released], []);
  assert.equal(r?.claim, null);
  assert.equal(r?.priorWork, 'https://x/1');
});

test('only a ready Task that is not Blocked is claimable', () => {
  const task = taskFrom(issue(['type:implement', 'status:ready']), [], [])!;
  assert.equal(isClaimable(task), true);
  assert.equal(isClaimable({ ...task, blockedBy: [3] }), false);
  assert.equal(isClaimable({ ...task, status: 'proposed' }), false);
});

test('a Goal is open while its issue is', () => {
  const g = goalFrom(issue(['goal'], { number: 2 }), []);
  assert.equal(g.number, 2);
  assert.equal(g.open, true);
});
