import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeGitHub } from './fake-github.ts';
import { buildSnapshot } from './snapshot.ts';

const repo = (name: string, description: string | null = null) => ({
  full_name: name,
  html_url: `https://github.com/${name}`,
  description,
});
const NOW = new Date('2026-12-11T00:00:00Z');
const label = ['token-unite'];

function sandbox() {
  const gh = fakeGitHub();
  gh.addRepo(repo('o/slug', 'From description'), { '.token-unite.yml': 'rules: Small.' });
  gh.addIssue('o/slug', { number: 2, title: 'Strip', labels: label });
  return gh;
}

test('a Project with its open Tasks', async () => {
  const s = await buildSnapshot(sandbox(), NOW);
  assert.equal(s.version, 3);
  assert.equal(s.generatedAt, NOW.toISOString());
  assert.deepEqual(s.projects, [
    {
      repo: 'o/slug',
      url: 'https://github.com/o/slug',
      pitch: 'From description',
      rules: 'Small.',
      tasks: [{ number: 2, title: 'Strip', url: 'https://github.com/o/slug/issues/2' }],
    },
  ]);
});

test('the manifest is optional and its pitch wins over the description', async () => {
  const gh = sandbox();
  gh.addRepo(repo('o/bare'));
  gh.addRepo(repo('o/pitched', 'Ignored'), { '.token-unite.yml': 'pitch: Mine.' });
  const [, bare, pitched] = (await buildSnapshot(gh, NOW)).projects;
  assert.deepEqual([bare.pitch, bare.rules, bare.tasks], ['', null, []]);
  assert.equal(pitched.pitch, 'Mine.');
});

test('a pull request is never a Task', async () => {
  const gh = sandbox();
  gh.addIssue('o/slug', { number: 3, labels: label, pull_request: {} });
  assert.deepEqual((await buildSnapshot(gh, NOW)).projects[0].tasks.map((t) => t.number), [2]);
});

test('a repo GitHub fails on is left out', async () => {
  const gh = sandbox();
  gh.addRepo(repo('o/broken'));
  const broken = { ...gh, listLabelled: async (r: string, l: string) => (r === 'o/broken' ? Promise.reject(new Error('boom')) : gh.listLabelled(r, l)) };
  assert.deepEqual((await buildSnapshot(broken, NOW)).projects.map((p) => p.repo), ['o/slug']);
});
