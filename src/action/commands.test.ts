import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ACTION_LOGIN } from '../core/github.ts';
import { fakeGitHub } from '../core/fake-github.ts';
import { buildSnapshot } from '../core/snapshot.ts';
import { readRecords } from '../core/records.ts';
import { handleComment, parseCommand } from './commands.ts';
import { main } from './main.ts';

const REPO = 'o/slug';
const NOW = new Date('2026-12-11T20:40:00Z');
const labels = (...names: string[]) => names.map((name) => ({ name }));

/** A Project with Goal #1, ready Task #2, proposed #3, submitted #4, done #5, and an issue #6 that is no Task. */
function project() {
  const gh = fakeGitHub();
  gh.addRepo({ full_name: REPO, html_url: '', description: null, stargazers_count: 0, owner: 'o' }, { '.token-unite.yml': 'rules: Keep changes small.' });
  gh.addIssue(REPO, { number: 1, labels: labels('goal') });
  const task = (number: number, status: string, extra = {}) =>
    gh.addIssue(REPO, { number, labels: labels('type:implement', `status:${status}`), ...extra }, 1);
  task(2, 'ready'); task(3, 'proposed'); task(4, 'submitted'); task(5, 'done', { state: 'closed' });
  gh.addIssue(REPO, { number: 6, labels: labels('bug') });
  return gh;
}
const say = (gh: ReturnType<typeof fakeGitHub>, issue: number, author: string, body = '/claim', at = NOW) =>
  handleComment(gh, { repo: REPO, issue, onPullRequest: false, author, body, commentUrl: `https://github.com/${REPO}/issues/${issue}#c-${author}` }, at);
const statuses = async (gh: ReturnType<typeof fakeGitHub>, n: number) =>
  (await gh.getIssue(REPO, n))!.labels.map((l) => l.name).filter((l) => l.startsWith('status:'));
const replies = async (gh: ReturnType<typeof fakeGitHub>, n: number) =>
  (await gh.listComments(REPO, n)).filter((c) => c.user.login === ACTION_LOGIN);
const lastRecord = async (gh: ReturnType<typeof fakeGitHub>, n: number) => readRecords(await gh.listComments(REPO, n)).at(-1)!;

test('parseCommand reads the first line only, case-insensitively; unknown names are not commands', () => {
  assert.deepEqual(parseCommand('/CLAIM'), { name: 'claim', argument: '', payload: '' });
  assert.deepEqual(parseCommand('/release  https://x/1 \nmore'), { name: 'release', argument: 'https://x/1', payload: 'more' });
  assert.equal(parseCommand('please /claim'), null);
  assert.equal(parseCommand('/frobnicate'), null);
  assert.equal(parseCommand('/toString'), null);
});

test('/claim on a ready Task claims it for 48 hours, and the reply says so', async () => {
  const gh = project();
  await say(gh, 2, 'mira');
  assert.deepEqual(await statuses(gh, 2), ['status:claimed']);
  const [reply] = await replies(gh, 2);
  assert.match(reply.body, /^Claimed by @mira until 13 Dec, 20:40 UTC \(48 hours\)\.\nRules: Keep changes small\./);
  assert.deepEqual(await lastRecord(gh, 2), { v: 1, event: 'claimed', by: 'mira', at: NOW.toISOString(), expiresAt: '2026-12-13T20:40:00.000Z' });
});

test('/claim is refused with the reason, and changes nothing but the comments', async () => {
  const gh = project();
  await say(gh, 2, 'okonkwo-j');
  const cases: [number, string, RegExp][] = [
    [2, 'already_claimed', /@okonkwo-j holds the Claim until 13 Dec, 20:40 UTC/],
    [3, 'not_ready', /is proposed/],
    [4, 'not_ready', /is submitted/],
    [5, 'done', /is done/],
  ];
  for (const [n, reason, text] of cases) {
    const before = JSON.stringify(await gh.getIssue(REPO, n));
    await say(gh, n, 'mira');
    assert.equal(JSON.stringify(await gh.getIssue(REPO, n)), before);
    const rs = await replies(gh, n);
    assert.match(rs.at(-1)!.body, text);
    assert.deepEqual([(await lastRecord(gh, n)).event, (await lastRecord(gh, n)).reason], ['refused', reason]);
  }
});

test('a Blocked Task cannot be claimed', async () => {
  const gh = project();
  gh.block(REPO, 2, 3);
  await say(gh, 2, 'mira');
  assert.deepEqual(await statuses(gh, 2), ['status:ready']);
  assert.match((await replies(gh, 2))[0].body, /Blocked: it waits for #3/);
});

test('a refusal names every open blocker, and the same /claim is accepted once all are done', async () => {
  const gh = project();
  gh.block(REPO, 2, 3);
  gh.block(REPO, 2, 4);
  gh.block(REPO, 2, 5); // already done: not named
  await say(gh, 2, 'mira');
  assert.match((await replies(gh, 2))[0].body, /waits for #3, #4,/);
  assert.doesNotMatch((await replies(gh, 2))[0].body, /#5/);
  await gh.closeIssue(REPO, 3, 'completed');
  await say(gh, 2, 'mira');
  assert.match((await replies(gh, 2))[1].body, /waits for #4,/);
  await gh.closeIssue(REPO, 4, 'completed');
  await say(gh, 2, 'mira');
  assert.deepEqual(await statuses(gh, 2), ['status:claimed']);
  assert.equal((await lastRecord(gh, 2)).event, 'claimed');
});

test('a dependency added by hand on GitHub is honoured', async () => {
  const gh = project();
  await gh.addBlocker(REPO, 2, (await gh.getIssue(REPO, 3))!);
  await say(gh, 2, 'mira');
  assert.deepEqual(await statuses(gh, 2), ['status:ready']);
  assert.equal((await lastRecord(gh, 2)).reason, 'blocked');
});

test('/release by the holder makes the Task ready; anyone else is refused', async () => {
  const gh = project();
  await say(gh, 2, 'mira');
  await say(gh, 2, 'eve', '/release');
  assert.deepEqual(await statuses(gh, 2), ['status:claimed']);
  assert.equal((await lastRecord(gh, 2)).reason, 'not_holder');
  await say(gh, 2, 'mira', '/release');
  assert.deepEqual(await statuses(gh, 2), ['status:ready']);
  assert.equal((await lastRecord(gh, 2)).event, 'released');
  await say(gh, 2, 'mira', '/release'); // no longer claimed
  assert.equal((await lastRecord(gh, 2)).reason, 'not_holder');
});

test('a link given with /release is Prior work in the next Claim reply and in the snapshot', async () => {
  const gh = project();
  await say(gh, 2, 'mira');
  await say(gh, 2, 'mira', '/release https://github.com/o/slug/pull/11');
  const task = () => buildSnapshot(gh, NOW).then((s) => s.projects[0].goals[0].tasks[0]);
  assert.equal((await task()).priorWork, 'https://github.com/o/slug/pull/11');
  await say(gh, 2, 'ada');
  assert.match((await replies(gh, 2)).at(-1)!.body, /Prior work: https:\/\/github.com\/o\/slug\/pull\/11/);
  assert.equal((await task()).priorWork, null); // only a ready Task shows it
});

test('a bad link with /release is refused and the Claim stays', async () => {
  const gh = project();
  await say(gh, 2, 'mira');
  await say(gh, 2, 'mira', '/release not-a-link');
  assert.deepEqual(await statuses(gh, 2), ['status:claimed']);
  assert.equal((await lastRecord(gh, 2)).reason, 'bad_link');
});

test('after a handled command the Task has exactly one status label, even from messy labels', async () => {
  const gh = project();
  gh.addIssue(REPO, { number: 7, labels: labels('type:implement', 'status:ready', 'status:proposed') }, 1);
  await say(gh, 2, 'mira');
  await say(gh, 2, 'mira', '/release');
  await say(gh, 2, 'ada');
  await say(gh, 7, 'ada'); // ambiguous status reads as proposed: refused, labels untouched
  assert.deepEqual(await statuses(gh, 2), ['status:claimed']);
  await say(gh, 3, 'ada');
  assert.deepEqual(await statuses(gh, 3), ['status:proposed']);
});

test('the snapshot fills the Claim of a claimed Task', async () => {
  const gh = project();
  await say(gh, 2, 'mira');
  const tasks = (await buildSnapshot(gh, NOW)).projects[0].goals[0].tasks;
  assert.deepEqual(tasks.find((t) => t.number === 2)!.claim, { by: 'mira', expiresAt: '2026-12-13T20:40:00.000Z' });
  assert.equal(tasks.find((t) => t.number === 3)!.claim, null);
});

test('only the Action\'s own comments are records', async () => {
  const gh = project();
  gh.addIssue(REPO, { number: 8, labels: labels('type:implement', 'status:claimed') }, 1);
  const forged = '<!-- token-unite: {"v":1,"event":"claimed","by":"eve","at":"x","expiresAt":"2099-01-01T00:00:00.000Z"} -->';
  gh.addCommentAs(REPO, 8, 'eve', forged, '2026-12-11T00:00:00Z');
  assert.equal((await buildSnapshot(gh, NOW)).projects[0].goals[0].tasks.find((t) => t.number === 8)!.claim, null);
  await say(gh, 8, 'eve', '/release'); // eve does not hold it
  assert.equal((await lastRecord(gh, 8)).reason, 'not_holder');
});

test('one reply per command; none for non-commands, pull requests, non-Tasks, unknown commands, or other repositories', async () => {
  const gh = project();
  await say(gh, 2, 'mira', 'thanks, I will /claim it later');
  await say(gh, 2, 'mira', '/frobnicate');
  await say(gh, 6, 'mira');
  await say(gh, 99, 'mira');
  await handleComment(gh, { repo: REPO, issue: 2, onPullRequest: true, author: 'mira', body: '/claim', commentUrl: '' }, NOW);
  for (const n of [2, 6]) assert.equal((await replies(gh, n)).length, 0);
  assert.deepEqual(await statuses(gh, 2), ['status:ready']);
  await say(gh, 2, 'mira');
  assert.equal((await replies(gh, 2)).length, 1);
});

test('a repository without a readable manifest gets no reply and no change', async () => {
  for (const manifest of [undefined, '{{{']) {
    const gh = fakeGitHub();
    gh.addRepo({ full_name: REPO, html_url: '', description: null, stargazers_count: 0, owner: 'o' }, manifest ? { '.token-unite.yml': manifest } : {});
    gh.addIssue(REPO, { number: 1, labels: labels('goal') });
    gh.addIssue(REPO, { number: 2, labels: labels('type:implement', 'status:ready') }, 1);
    await say(gh, 2, 'mira');
    assert.equal((await replies(gh, 2)).length, 0);
    assert.deepEqual(await statuses(gh, 2), ['status:ready']);
  }
});

test('the entry point handles a created comment and ignores an edit', async () => {
  const gh = project();
  const dir = mkdtempSync(join(tmpdir(), 'tu-'));
  const run = async (action: string, body: string, pull_request?: object) => {
    const path = join(dir, 'event.json');
    writeFileSync(path, JSON.stringify({ action, issue: { number: 2, pull_request }, comment: { body, user: { login: 'mira' } } }));
    await main({ GITHUB_EVENT_NAME: 'issue_comment', GITHUB_EVENT_PATH: path, GITHUB_REPOSITORY: REPO }, gh);
  };
  await run('edited', '/claim');
  await run('created', '/claim', {});
  assert.equal((await replies(gh, 2)).length, 0);
  await run('created', '/claim');
  assert.deepEqual(await statuses(gh, 2), ['status:claimed']);
  assert.equal((await replies(gh, 2)).length, 1);
});

/** A research Task #9 and a planning Task #10, both ready, next to project()'s. */
function research() {
  const gh = project();
  gh.addIssue(REPO, { number: 9, labels: labels('type:research', 'status:ready') }, 1);
  gh.addIssue(REPO, { number: 10, labels: labels('type:planning', 'status:ready') }, 1);
  gh.grantWrite(REPO, 'gianmadd');
  return gh;
}

test('/submit on a research Task: the holder delivers the document in the comment', async () => {
  const gh = research();
  await say(gh, 9, 'mira');
  await say(gh, 9, 'mira', '/submit\nThe table has 12 gaps.');
  assert.deepEqual(await statuses(gh, 9), ['status:submitted']);
  assert.match((await replies(gh, 9)).at(-1)!.body, /^Submitted by @mira\./);
  assert.deepEqual(await lastRecord(gh, 9), { v: 1, event: 'submitted', by: 'mira', at: NOW.toISOString(), link: 'https://github.com/o/slug/issues/9#c-mira' });
});

test('/submit is refused without a document, from anyone else, and on a planning Task', async () => {
  const gh = research();
  await say(gh, 9, 'mira');
  const cases: [number, string, string, string][] = [
    [9, 'mira', '/submit\n  \n', 'missing_reason'],
    [9, 'eve', '/submit\ntext', 'not_holder'],
    [10, 'mira', '/submit\ntext', 'wrong_type'],
  ];
  await say(gh, 10, 'mira');
  for (const [n, who, body, reason] of cases) {
    const before = JSON.stringify(await gh.getIssue(REPO, n));
    await say(gh, n, who, body);
    assert.equal(JSON.stringify(await gh.getIssue(REPO, n)), before);
    assert.equal((await lastRecord(gh, n)).reason, reason);
  }
  assert.match((await replies(gh, 10)).at(-1)!.body, /\/propose/);
});

test('/ready by the Maintainer approves a proposed Task; any other status is refused', async () => {
  const gh = research();
  await say(gh, 3, 'gianmadd', '/ready');
  assert.deepEqual(await statuses(gh, 3), ['status:ready']);
  assert.equal((await lastRecord(gh, 3)).event, 'readied');
  await say(gh, 3, 'gianmadd', '/ready');
  assert.deepEqual([(await lastRecord(gh, 3)).event, (await lastRecord(gh, 3)).reason], ['refused', 'not_ready']);
});

test('/accept makes a submitted research Task done; /reject makes it ready with the Submission as Prior work', async () => {
  const gh = research();
  gh.addIssue(REPO, { number: 11, labels: labels('type:research', 'status:ready') }, 1);
  for (const n of [9, 11]) { await say(gh, n, 'mira'); await say(gh, n, 'mira', '/submit\nA document.'); }
  await say(gh, 9, 'gianmadd', '/accept');
  const done = (await gh.getIssue(REPO, 9))!;
  assert.deepEqual([done.state, done.state_reason], ['closed', 'completed']);
  assert.deepEqual(await statuses(gh, 9), []);
  assert.equal((await lastRecord(gh, 9)).event, 'accepted');

  await say(gh, 11, 'gianmadd', '/reject Too thin.');
  assert.deepEqual(await statuses(gh, 11), ['status:ready']);
  assert.match((await replies(gh, 11)).at(-1)!.body, /Rejected by @gianmadd: "Too thin\."\nThis Task is ready again\. Prior work: https:\/\/github.com\/o\/slug\/issues\/11#c-mira/);
  const task = (await buildSnapshot(gh, NOW)).projects[0].goals[0].tasks.find((t) => t.number === 11)!;
  assert.equal(task.priorWork, 'https://github.com/o/slug/issues/11#c-mira');
  await say(gh, 11, 'ada');
  assert.match((await replies(gh, 11)).at(-1)!.body, /Prior work: https:\/\/github.com\/o\/slug\/issues\/11#c-mira/);
});

test('/reject without a reason is refused; /ready, /accept and /reject from a non-Maintainer change nothing', async () => {
  const gh = research();
  await say(gh, 9, 'mira'); await say(gh, 9, 'mira', '/submit\ndoc');
  const cases: [number, string, string, string][] = [
    [9, 'gianmadd', '/reject', 'missing_reason'],
    [9, 'mira', '/accept', 'not_maintainer'],
    [9, 'mira', '/reject no', 'not_maintainer'],
    [3, 'mira', '/ready', 'not_maintainer'],
  ];
  for (const [n, who, body, reason] of cases) {
    const before = JSON.stringify(await gh.getIssue(REPO, n));
    await say(gh, n, who, body);
    assert.equal(JSON.stringify(await gh.getIssue(REPO, n)), before);
    assert.equal((await lastRecord(gh, n)).reason, reason);
  }
  assert.match((await replies(gh, 9)).at(-2)!.body, /Only the Maintainer can accept/);
});

test('/accept and /reject on a Task that is not submitted are refused; a hand-set ready label can be claimed; done is final', async () => {
  const gh = research();
  await say(gh, 2, 'gianmadd', '/accept');
  await say(gh, 2, 'gianmadd', '/reject why');
  assert.deepEqual(await statuses(gh, 2), ['status:ready']);
  assert.equal((await lastRecord(gh, 2)).reason, 'not_ready');
  await say(gh, 3, 'mira'); // proposed: refused
  gh.addIssue(REPO, { number: 3, labels: labels('type:implement', 'status:ready') }, 1); // label changed by hand
  await say(gh, 3, 'mira');
  assert.deepEqual(await statuses(gh, 3), ['status:claimed']);
  for (const cmd of ['/ready', '/accept', '/reject x', '/submit\ndoc']) {
    await say(gh, 5, 'gianmadd', cmd);
    assert.deepEqual([(await gh.getIssue(REPO, 5))!.state, (await lastRecord(gh, 5)).reason], ['closed', 'done']);
  }
});

/** Everything that exists on GitHub for the Project, as one string. */
const everything = async (gh: ReturnType<typeof fakeGitHub>) => {
  const issues = [(await gh.getIssue(REPO, 1))!, ...(await gh.listTasks(REPO, 1))];
  return JSON.stringify([issues, await Promise.all(issues.map((i) => gh.listComments(REPO, i.number)))]);
};

test('invariant: a refused /release, /propose or research /submit changes nothing but the reply', async () => {
  const gh = research();
  await say(gh, 9, 'mira');
  await say(gh, 10, 'mira');
  const cases: [number, string, string, string][] = [
    [9, 'eve', '/release', 'not_holder'],
    [9, 'mira', '/release soon', 'bad_link'],
    [9, 'mira', '/submit\n', 'missing_reason'],
    [9, 'eve', '/submit\ntext', 'not_holder'],
    [10, 'mira', '/propose\nno block', 'invalid_proposal'],
    [10, 'eve', '/propose\n```yaml\n- title: a\n  type: research\n  body: x\n```', 'not_holder'],
  ];
  for (const [n, who, body, reason] of cases) {
    const before = JSON.parse(await everything(gh));
    await say(gh, n, who, body);
    const after = JSON.parse(await everything(gh));
    assert.equal((await lastRecord(gh, n)).reason, reason);
    const at = before[0].findIndex((i: { number: number }) => i.number === n);
    assert.equal(after[1][at].length, before[1][at].length + 1); // the reply
    after[1][at].pop();
    assert.deepEqual(after, before);
  }
});

test('invariant: a Task has exactly one holder across claim, refused claim, release and claim by another', async () => {
  const gh = project();
  const holder = async () => (await buildSnapshot(gh, NOW)).projects[0].goals[0].tasks.find((t) => t.number === 2)!.claim?.by ?? null;
  const steps: [string, string, string | null][] = [
    ['mira', '/claim', 'mira'], ['eve', '/claim', 'mira'], ['eve', '/release', 'mira'],
    ['mira', '/release', null], ['eve', '/claim', 'eve'], ['mira', '/claim', 'eve'],
  ];
  for (const [who, body, expected] of steps) {
    await say(gh, 2, who, body);
    assert.equal(await holder(), expected, `${who} ${body}`);
    assert.ok((await statuses(gh, 2)).length === 1);
  }
});

test('a GitHub failure is logged, answered with a short reply, and fails the run', async () => {
  const gh = research();
  await say(gh, 9, 'mira');
  await say(gh, 9, 'mira', '/submit\ntext');
  gh.grantWrite(REPO, 'gianmadd');
  const failing = { ...gh, closeIssue: async () => { throw new Error('GitHub 500'); } };
  const log = mock.method(console, 'error', () => {});
  try {
    await assert.rejects(say(failing, 9, 'gianmadd', '/accept'), /GitHub 500/);
  } finally {
    log.mock.restore();
  }
  assert.equal(log.mock.callCount(), 1);
  assert.match((await replies(gh, 9)).at(-1)!.body, /^The command failed/);
  // The Task still has its status label: a failed close never leaves it without one.
  assert.deepEqual(await statuses(gh, 9), ['status:submitted']);
});
