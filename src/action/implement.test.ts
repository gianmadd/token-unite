import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeGitHub } from '../core/fake-github.ts';
import { buildSnapshot } from '../core/snapshot.ts';
import { readRecords, readReviewLink } from '../core/records.ts';
import { ACTION_LOGIN } from '../core/github.ts';
import { handleComment } from './commands.ts';

const REPO = 'o/slug';
const NOW = new Date('2026-12-11T20:40:00Z');
const PR = 'https://github.com/o/slug/pull/11';
const labels = (...names: string[]) => names.map((name) => ({ name }));

/** Goal #1; ready implement Tasks #2 and #3; pull request #11 by mira that closes #2; Maintainer gianmadd. */
function project(manifest = 'rules: Keep changes small.') {
  const gh = fakeGitHub();
  gh.addRepo({ full_name: REPO, html_url: '', description: null, stargazers_count: 0, owner: 'o' }, { '.token-unite.yml': manifest });
  gh.addIssue(REPO, { number: 1, labels: labels('goal') });
  for (const n of [2, 3]) gh.addIssue(REPO, { number: n, labels: labels('type:implement', 'status:ready') }, 1);
  gh.addPullRequest(REPO, { number: 11, author: 'mira', open: true, closes: [2], url: PR });
  gh.grantWrite(REPO, 'gianmadd');
  return gh;
}
type Gh = ReturnType<typeof fakeGitHub>;
const say = (gh: Gh, issue: number, author: string, body: string) =>
  handleComment(gh, { repo: REPO, issue, onPullRequest: false, author, body, commentUrl: `https://github.com/${REPO}/issues/${issue}#c` }, NOW);
const statuses = async (gh: Gh, n: number) => (await gh.getIssue(REPO, n))!.labels.map((l) => l.name).filter((l) => l.startsWith('status:'));
const lastReply = async (gh: Gh, n: number) => (await gh.listComments(REPO, n)).filter((c) => c.user.login === ACTION_LOGIN).at(-1)!.body;
const lastRecord = async (gh: Gh, n: number) => readRecords(await gh.listComments(REPO, n)).at(-1)!;
const submitted = async (gh: Gh) => { await say(gh, 2, 'mira', '/claim'); await say(gh, 2, 'mira', `/submit ${PR}`); };

test('/submit on an implement Task with its open pull request submits it and creates a ready review Task in the same Goal', async () => {
  const gh = project();
  await submitted(gh);
  assert.deepEqual(await statuses(gh, 2), ['status:submitted']);
  const review = (await gh.getIssue(REPO, 12))!;
  assert.deepEqual(review.labels.map((l) => l.name).sort(), ['status:ready', 'type:review']);
  assert.equal((await gh.getParent(REPO, 12))!.number, 1);
  assert.deepEqual(readReviewLink(review.body), { pullRequest: 11, task: 2 });
  assert.match(await lastReply(gh, 2), /Review Task #12/);
  assert.deepEqual(await lastRecord(gh, 2), { v: 1, event: 'submitted', by: 'mira', at: NOW.toISOString(), link: PR, reviewTask: 12 });
});

test('/submit on an implement Task is refused, changing nothing, unless the pull request is open, here, the holder\'s and closes the Task', async () => {
  const gh = project();
  gh.addPullRequest(REPO, { number: 12, author: 'mira', open: false, closes: [2], url: '' });
  gh.addPullRequest(REPO, { number: 13, author: 'eve', open: true, closes: [2], url: '' });
  gh.addPullRequest(REPO, { number: 14, author: 'mira', open: true, closes: [3], url: '' });
  await say(gh, 2, 'mira', '/claim');
  const cases: [string, string, RegExp][] = [
    ['', 'bad_link', /link to your pull request/],
    ['soon', 'bad_link', /pull request in o\/slug/],
    ['https://github.com/x/y/pull/11', 'bad_link', /pull request in o\/slug/],
    ['#99', 'bad_link', /#99/],
    ['#12', 'bad_link', /#12 is closed/],
    ['#13', 'not_holder', /not written by you/],
    ['#14', 'not_closing', /Add "Closes #2"/],
  ];
  for (const [arg, reason, text] of cases) {
    const before = JSON.stringify([await gh.getIssue(REPO, 2), await gh.getIssue(REPO, 12)]);
    await say(gh, 2, 'mira', `/submit ${arg}`);
    assert.equal(JSON.stringify([await gh.getIssue(REPO, 2), await gh.getIssue(REPO, 12)]), before);
    assert.equal((await lastRecord(gh, 2)).reason, reason);
    assert.match(await lastReply(gh, 2), text);
  }
  await say(gh, 2, 'mira', '/submit #11');
  assert.deepEqual(await statuses(gh, 2), ['status:submitted']);
});

test('a Task closed by the merge of its pull request reads as done', async () => {
  const gh = project();
  await submitted(gh);
  await gh.closeIssue(REPO, 2, 'completed');
  const tasks = (await buildSnapshot(gh, NOW)).projects[0].goals[0].tasks;
  assert.equal(tasks.find((t) => t.number === 2)!.status, 'done');
});

test('/accept on an implement Task is refused: it becomes done by merge', async () => {
  const gh = project();
  await submitted(gh);
  await say(gh, 2, 'gianmadd', '/accept');
  assert.deepEqual([(await gh.getIssue(REPO, 2))!.state, (await lastRecord(gh, 2)).reason], ['open', 'wrong_type']);
});

test('the author of a pull request cannot claim its review Task, made by the Action or by hand', async () => {
  const gh = project();
  await submitted(gh);
  gh.addIssue(REPO, { number: 20, body: 'Please review pull request #11.', labels: labels('type:review', 'status:ready') }, 1);
  gh.addIssue(REPO, { number: 21, body: 'Review the parser, no pull request yet.', labels: labels('type:review', 'status:ready') }, 1);
  for (const n of [12, 20]) {
    await say(gh, n, 'MIRA', '/claim');
    assert.deepEqual([await statuses(gh, n), (await lastRecord(gh, n)).reason], [['status:ready'], 'own_pull_request']);
  }
  await say(gh, 21, 'mira', '/claim'); // no pull request referred to: check skipped
  assert.deepEqual(await statuses(gh, 21), ['status:claimed']);
  await say(gh, 12, 'ada', '/claim');
  assert.deepEqual(await statuses(gh, 12), ['status:claimed']);
  assert.match(await lastReply(gh, 12), /Deliver with \/submit <link to your review>\. Give it back with \/release\./);
});

test('/submit on a review Task takes a link inside the pull request under review; /accept makes it done', async () => {
  const gh = project();
  await submitted(gh);
  await say(gh, 12, 'ada', '/claim');
  for (const link of ['https://github.com/o/slug/pull/110', 'https://github.com/o/slug/pull/12#c1', 'https://example.com/pull/11', '']) {
    await say(gh, 12, 'ada', `/submit ${link}`);
    assert.deepEqual([await statuses(gh, 12), (await lastRecord(gh, 12)).reason], [['status:claimed'], 'bad_link']);
  }
  const link = `${PR}#pullrequestreview-5`;
  await say(gh, 12, 'ada', `/submit ${link}`);
  assert.deepEqual(await statuses(gh, 12), ['status:submitted']);
  assert.equal((await lastRecord(gh, 12)).link, link);
  await say(gh, 12, 'gianmadd', '/accept');
  assert.equal((await gh.getIssue(REPO, 12))!.state, 'closed');
});

test('/reject on an implement Task makes the pull request its Prior work and closes its review Task unless that is submitted', async () => {
  for (const reviewSubmitted of [false, true]) {
    const gh = project();
    await submitted(gh);
    if (reviewSubmitted) { await say(gh, 12, 'ada', '/claim'); await say(gh, 12, 'ada', `/submit ${PR}/files`); }
    await say(gh, 2, 'gianmadd', '/reject Needs tests.');
    assert.deepEqual(await statuses(gh, 2), ['status:ready']);
    assert.match(await lastReply(gh, 2), new RegExp(`Prior work: ${PR}$`, 'm'));
    const review = (await gh.getIssue(REPO, 12))!;
    assert.deepEqual([review.state, review.state_reason ?? null], reviewSubmitted ? ['open', null] : ['closed', 'not_planned']);
  }
});

test('with max_open_prs, /claim on an implement Task is refused while claimed plus submitted are at the cap; with none there is no limit', async () => {
  const gh = project('max_open_prs: 1');
  gh.addIssue(REPO, { number: 7, labels: labels('type:research', 'status:ready') }, 1);
  await say(gh, 2, 'mira', '/claim');
  await say(gh, 3, 'ada', '/claim');
  assert.deepEqual([await statuses(gh, 3), (await lastRecord(gh, 3)).reason], [['status:ready'], 'cap_reached']);
  await say(gh, 7, 'ada', '/claim');
  assert.deepEqual(await statuses(gh, 7), ['status:claimed']);
  await say(gh, 2, 'mira', `/submit ${PR}`); // submitted still counts
  await say(gh, 3, 'ada', '/claim');
  assert.equal((await lastRecord(gh, 3)).reason, 'cap_reached');
  await say(gh, 2, 'gianmadd', '/reject no');
  await say(gh, 3, 'ada', '/claim');
  assert.deepEqual(await statuses(gh, 3), ['status:claimed']);

  const free = project();
  for (const [n, who] of [[2, 'mira'], [3, 'ada']] as const) await say(free, n, who, '/claim');
  assert.deepEqual(await statuses(free, 3), ['status:claimed']);
});

test('the /claim reply says how to deliver, by Task type', async () => {
  const gh = project();
  gh.addIssue(REPO, { number: 7, labels: labels('type:research', 'status:ready') }, 1);
  gh.addIssue(REPO, { number: 8, labels: labels('type:planning', 'status:ready') }, 1);
  const want: [number, RegExp][] = [
    [2, /\nDeliver with \/submit <link to your pull request>\. Give it back with \/release\.$/m],
    [7, /\nDeliver with \/submit and the document under it\. Give it back with \/release\.$/m],
    [8, /\nDeliver with \/propose and the list of Tasks\. Give it back with \/release\.$/m],
  ];
  for (const [n, text] of want) { await say(gh, n, 'mira', '/claim'); assert.match(await lastReply(gh, n), text); }
});

test('a hand-written review Task refers to a pull request only explicitly, never by a bare #n', async () => {
  const body = (text: string) => readReviewLink(text)?.pullRequest ?? null;
  assert.equal(body('Part of #5. Review the parser.'), null);
  assert.equal(body('Review https://github.com/o/slug/pull/11'), 11);
  assert.equal(body('Please review pull request #11.'), 11);
  assert.equal(body('Please review Pull Request #7'), 7);
});

test('/submit on an implement Task creates the review Task before the Task is submitted', async () => {
  const gh = project();
  await say(gh, 2, 'mira', '/claim');
  const failing = { ...gh, addSubIssue: async () => { throw new Error('GitHub 500'); } };
  const log = mock.method(console, 'error', () => {});
  try {
    await assert.rejects(say(failing, 2, 'mira', `/submit ${PR}`), /GitHub 500/);
  } finally {
    log.mock.restore();
  }
  assert.deepEqual(await statuses(gh, 2), ['status:claimed']); // a retry can still succeed
});
