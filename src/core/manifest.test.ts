import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseManifest } from './manifest.ts';

test('a missing or unreadable manifest means not a Project', () => {
  assert.equal(parseManifest(null), null);
  assert.equal(parseManifest('{{{ not yaml'), null);
  assert.equal(parseManifest('just a string'), null);
});

test('reads the three keys', () => {
  assert.deepEqual(parseManifest('pitch: Tiny.\nrules: Be small.\nmax_open_prs: 3'), {
    pitch: 'Tiny.',
    rules: 'Be small.',
    maxOpenPrs: 3,
  });
});

test('a key of the wrong kind is treated as absent', () => {
  assert.deepEqual(parseManifest('pitch: 5\nrules: [a]\nmax_open_prs: 0'), { pitch: null, rules: null, maxOpenPrs: null });
  assert.equal(parseManifest('max_open_prs: 1.5')?.maxOpenPrs, null);
  assert.deepEqual(parseManifest('{}'), { pitch: null, rules: null, maxOpenPrs: null });
});
