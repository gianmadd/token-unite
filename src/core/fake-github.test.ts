import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeGitHub } from './fake-github.ts';
import { ACTION_LOGIN } from './github.ts';

const R = 'o/r';
const setup = () => {
  const gh = fakeGitHub();
  gh.addRepo({ full_name: R, html_url: 'u', description: null, stargazers_count: 0, owner: 'o' }, { 'a.txt': 'hi' });
  return gh;
};

test('reads: search, file, parent, blockers, permission, pull request', async () => {
  const gh = setup();
  const goal = gh.addIssue(R, { number: 1, labels: [{ name: 'goal' }] });
  const a = gh.addIssue(R, { number: 2 }, 1);
  gh.addIssue(R, { number: 3, state: 'closed' });
  gh.addIssue(R, { number: 4 });
  gh.block(R, 2, 3);
  gh.block(R, 2, 4);
  gh.grantWrite(R, 'ada');
  gh.addPullRequest(R, { number: 9, author: 'ada', open: true, closes: [2], url: 'p' });
  assert.equal((await gh.searchRepos('x')).length, 1);
  assert.equal(await gh.readFile(R, 'a.txt'), 'hi');
  assert.equal(await gh.readFile(R, 'nope'), null);
  assert.deepEqual((await gh.listGoals(R)).map((i) => i.number), [1]);
  assert.deepEqual((await gh.listTasks(R, 1)).map((i) => i.number), [2]);
  assert.equal((await gh.getParent(R, a.number))?.number, goal.number);
  assert.equal(await gh.getIssue(R, 99), null);
  assert.deepEqual(await gh.listOpenBlockers(R, 2), [4]);
  assert.equal(await gh.canWrite(R, 'ada'), true);
  assert.equal(await gh.canWrite(R, 'bob'), false);
  assert.equal((await gh.getPullRequest(R, 9))?.author, 'ada');
});

test('writes: labels, comments as the Action, issues, links, close', async () => {
  const gh = setup();
  gh.addIssue(R, { number: 1, labels: [{ name: 'goal' }] });
  await gh.ensureLabel(R, { name: 'status:ready', color: 'fff', description: '' });
  await gh.ensureLabel(R, { name: 'status:ready', color: 'fff', description: '' });
  await gh.addLabel(R, 1, 'status:ready');
  await gh.removeLabel(R, 1, 'goal');
  assert.deepEqual((await gh.getIssue(R, 1))?.labels, [{ name: 'status:ready' }]);
  await gh.comment(R, 1, 'hello');
  assert.equal((await gh.listComments(R, 1))[0].user.login, ACTION_LOGIN);
  gh.addCommentAs(R, 1, 'ada', 'hi', '2026-01-01T00:00:00Z');
  assert.equal((await gh.listComments(R, 1)).length, 2);
  const child = await gh.createIssue(R, { title: 't', body: 'b', labels: ['type:research'] });
  await gh.addSubIssue(R, 1, child);
  await gh.addBlocker(R, 1, child);
  assert.equal((await gh.listTasks(R, 1))[0].number, child.number);
  assert.deepEqual(await gh.listOpenBlockers(R, 1), [child.number]);
  await gh.closeIssue(R, child.number, 'not_planned');
  const closed = await gh.getIssue(R, child.number);
  assert.deepEqual([closed?.state, closed?.state_reason], ['closed', 'not_planned']);
  assert.deepEqual(await gh.listOpenBlockers(R, 1), []);
});
