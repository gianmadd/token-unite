import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseManifest } from './manifest.ts';

test('a missing or unreadable manifest is an empty one', () => {
  const none = { pitch: null, rules: null };
  assert.deepEqual(parseManifest(null), none);
  assert.deepEqual(parseManifest('{{{ not yaml'), none);
  assert.deepEqual(parseManifest('just a string'), none);
});

test('reads pitch and rules', () => {
  assert.deepEqual(parseManifest('pitch: Tiny.\nrules: Be small.'), { pitch: 'Tiny.', rules: 'Be small.' });
});

test('a key of the wrong kind is treated as absent', () => {
  assert.deepEqual(parseManifest('pitch: 5\nrules: [a]'), { pitch: null, rules: null });
});
