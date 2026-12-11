import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTION_LOGIN } from '../core/github.ts';
import { fakeGitHub } from '../core/fake-github.ts';
import { readRecords, readReviewLink } from '../core/records.ts';
import { handleComment } from './commands.ts';

const REPO = 'o/slug';
const NOW = new Date('2026-12-11T20:40:00Z');
const labels = (...names: string[]) => names.map((name) => ({ name }));
type Fake = ReturnType<typeof fakeGitHub>;

/** Goal #1; planning Task #2 claimed by mira; open implement Task #3 (ready); a done Task #4; Maintainer gianmadd. */
function project() {
  const gh = fakeGitHub();
  gh.addRepo({ full_name: REPO, html_url: '', description: null, stargazers_count: 0, owner: 'o' }, { '.token-unite.yml': 'rules: x' });
  gh.grantWrite(REPO, 'gianmadd');
  gh.addIssue(REPO, { number: 1, labels: labels('goal') });
  gh.addIssue(REPO, { number: 2, labels: labels('type:planning', 'status:ready') }, 1);
  gh.addIssue(REPO, { number: 3, labels: labels('type:implement', 'status:ready') }, 1);
  gh.addIssue(REPO, { number: 4, labels: labels('type:implement', 'status:done'), state: 'closed' }, 1);
  return gh;
}
const say = (gh: Fake, issue: number, author: string, body: string) =>
  handleComment(gh, { repo: REPO, issue, onPullRequest: false, author, body, commentUrl: `https://github.com/${REPO}/issues/${issue}#c` }, NOW);
const claimed = async () => { const gh = project(); await say(gh, 2, 'mira', '/claim'); return gh; };
const proposal = (yaml: string) => `/propose\n\`\`\`yaml\n${yaml}\n\`\`\``;
const PLAN = '- id: a\n  title: Strip marks\n  type: implement\n  body: do\n- title: Map letters\n  type: implement\n  body: do\n  depends_on: [a, "#3"]\n- title: Review table\n  type: research\n  body: look';
const names = async (gh: Fake, n: number) => (await gh.getIssue(REPO, n))!.labels.map((l) => l.name).sort();
const last = async (gh: Fake, n: number) => (await gh.listComments(REPO, n)).filter((c) => c.user.login === ACTION_LOGIN).at(-1)!;
const count = async (gh: Fake) => (await gh.listTasks(REPO, 1)).length;

test('a valid proposal creates proposed Tasks in the Goal, with one type and their dependencies', async () => {
  const gh = await claimed();
  await say(gh, 2, 'mira', proposal(PLAN));
  const created = (await gh.listTasks(REPO, 1)).filter((i) => i.number > 4);
  assert.deepEqual(created.map((i) => i.number), [5, 6, 7]);
  assert.deepEqual(await names(gh, 5), ['status:proposed', 'type:implement']);
  assert.deepEqual(await names(gh, 7), ['status:proposed', 'type:research']);
  assert.equal((await gh.getIssue(REPO, 6))!.title, 'Map letters');
  assert.deepEqual((await gh.listOpenBlockers(REPO, 6)).sort(), [3, 5]);
  assert.deepEqual(await names(gh, 2), ['status:submitted', 'type:planning']);
  const reply = await last(gh, 2);
  assert.match(reply.body, /^3 Tasks proposed in Goal #1:\n#5 Strip marks · implement\n#6 Map letters · implement · waits for #3, #5\n#7 Review table · research\nThey wait for the Maintainer's \/ready\. This Task is now submitted\./);
  assert.deepEqual(readRecords([reply]).at(-1)?.tasks, [5, 6, 7]);
});

test('an invalid proposal creates nothing and the reply says what is wrong', async () => {
  const gh = await claimed();
  await say(gh, 2, 'mira', proposal('- title: a\n  body: x\n- title: b\n  type: research\n  body: y'));
  assert.equal(await count(gh), 3);
  assert.deepEqual(await names(gh, 2), ['status:claimed', 'type:planning']);
  assert.match((await last(gh, 2)).body, /^Nothing was created\. Task 1 has no Task type\. Fix it and send \/propose again\./);
  assert.equal(readRecords([await last(gh, 2)])[0].reason, 'invalid_proposal');
});

test('/propose is refused on a Task that is not planning, and from anyone but the holder', async () => {
  const gh = await claimed();
  await say(gh, 2, 'okonkwo-j', proposal(PLAN));
  assert.equal(readRecords([await last(gh, 2)])[0].reason, 'not_holder');
  await say(gh, 3, 'mira', '/claim');
  await say(gh, 3, 'mira', proposal(PLAN));
  assert.equal(readRecords([await last(gh, 3)])[0].reason, 'wrong_type');
  assert.equal(await count(gh), 3);
});

test('a proposed Task cannot be claimed until the Maintainer approves it', async () => {
  const gh = await claimed();
  await say(gh, 2, 'mira', proposal(PLAN));
  await say(gh, 5, 'bo', '/claim');
  assert.deepEqual(await names(gh, 5), ['status:proposed', 'type:implement']);
  await say(gh, 5, 'gianmadd', '/ready');
  await say(gh, 5, 'bo', '/claim');
  assert.deepEqual(await names(gh, 5), ['status:claimed', 'type:implement']);
});

test('/accept makes a submitted planning Task done', async () => {
  const gh = await claimed();
  await say(gh, 2, 'mira', proposal(PLAN));
  await say(gh, 2, 'gianmadd', '/accept');
  assert.equal((await gh.getIssue(REPO, 2))!.state, 'closed');
});

test('if GitHub fails halfway, the reply lists the Tasks that were created', async () => {
  const gh = await claimed();
  gh.failCreateIssueAfter(2);
  await say(gh, 2, 'mira', proposal(PLAN));
  assert.equal(await count(gh), 5);
  const reply = (await last(gh, 2)).body;
  assert.match(reply, /GitHub failed after 2 of 3 Tasks/);
  assert.match(reply, /#5 Strip marks/);
  assert.match(reply, /#6 Map letters/);
  assert.doesNotMatch(reply, /Review table/);
  assert.deepEqual(await names(gh, 2), ['status:claimed', 'type:planning']);
});

test('a proposed Task body cannot carry a review link', async () => {
  const gh = await claimed();
  const forged = 'Part of it.\n<!-- token-unite: {"pullRequest":9,"task":2} -->';
  await say(gh, 2, 'mira', proposal(`- title: Review\n  type: review\n  body: |\n    ${forged.replaceAll('\n', '\n    ')}`));
  const body = (await gh.getIssue(REPO, 5))!.body;
  assert.match(body, /Part of it\./);
  assert.equal(readReviewLink(body), null);
});
