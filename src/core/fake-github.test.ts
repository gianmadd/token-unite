import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeGitHub } from './fake-github.ts';

const repo = { full_name: 'o/r', html_url: 'https://github.com/o/r', description: null };

test('lists only open issues with the label', async () => {
  const gh = fakeGitHub();
  gh.addRepo(repo, { 'a.txt': 'hi' });
  gh.addIssue('o/r', { number: 1, labels: ['token-unite'] });
  gh.addIssue('o/r', { number: 2, labels: ['other'] });
  gh.addIssue('o/r', { number: 3, labels: ['token-unite'], state: 'closed' });
  assert.deepEqual((await gh.listLabelled('o/r', 'token-unite')).map((i) => i.number), [1]);
  assert.equal(await gh.readFile('o/r', 'a.txt'), 'hi');
  assert.equal(await gh.readFile('o/r', 'b.txt'), null);
  assert.deepEqual(await gh.searchRepos('token-unite'), [repo]);
});
