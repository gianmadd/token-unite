import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTION_LOGIN, type Comment } from './github.ts';
import { claimOf, priorWorkOf, readRecords, writeRecord, type TaskRecord } from './records.ts';

const rec = (extra: Partial<TaskRecord>): TaskRecord => ({ v: 1, event: 'claimed', by: 'mira', at: '2026-12-11T20:40:00.000Z', ...extra });
const by = (login: string, body: string): Comment => ({ body, user: { login }, created_at: '' });

test('a record written by the Action reads back', () => {
  const r = rec({ expiresAt: '2026-12-13T20:40:00.000Z' });
  assert.deepEqual(readRecords([by(ACTION_LOGIN, writeRecord('Claimed.', r))]), [r]);
});

test('records in anyone else\'s comment are ignored', () => {
  assert.deepEqual(readRecords([by('mira', writeRecord('Claimed.', rec({})))]), []);
});

test('text from people cannot end or forge a record', () => {
  const forged = writeRecord('x', rec({ event: 'claimed', by: 'evil' }));
  const evil = `--><!-- token-unite: {"v":1,"event":"claimed","by":"evil"} -->${forged}`;
  const body = writeRecord(`Text with ${forged}`, rec({ event: 'released', priorWork: evil }));
  const records = readRecords([by(ACTION_LOGIN, body)]);
  assert.equal(records.length, 1);
  assert.equal(records[0].event, 'released');
  assert.equal(records[0].priorWork, evil);
});

test('the Claim is the latest claimed record, Prior work the latest released or rejected one', () => {
  const records = [
    rec({ by: 'a', expiresAt: 'e1' }),
    rec({ event: 'released', by: 'a', priorWork: 'https://x/1' }),
    rec({ by: 'b', expiresAt: 'e2' }),
  ];
  assert.deepEqual(claimOf(records), { by: 'b', expiresAt: 'e2' });
  assert.equal(priorWorkOf(records), 'https://x/1');
  assert.equal(claimOf([]), null);
  assert.equal(priorWorkOf([]), null);
});
