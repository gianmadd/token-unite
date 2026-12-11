import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProposal } from './proposal.ts';

const fence = (yaml: string) => `Here is the plan.\n\`\`\`yaml\n${yaml}\n\`\`\`\n`;
const item = (extra = '') => `- title: T\n  type: implement\n  body: do it\n${extra}`;
const problem = (payload: string, open: number[] = []) => {
  const p = parseProposal(payload, open);
  assert.equal(p.ok, false);
  return p.ok ? '' : p.problem;
};

test('a valid proposal is read, with ids and dependencies', () => {
  const p = parseProposal(fence(`- id: a\n  title: First\n  type: implement\n  body: x\n- title: Second\n  type: research\n  body: y\n  depends_on: [a, "#6"]`), [6]);
  assert.deepEqual(p, { ok: true, tasks: [
    { id: 'a', title: 'First', type: 'implement', body: 'x', dependsOn: [] },
    { id: null, title: 'Second', type: 'research', body: 'y', dependsOn: ['a', '#6'] },
  ] });
});

test('no fenced yaml block, or more than one, or unreadable yaml', () => {
  assert.match(problem('just text'), /one fenced yaml block/);
  assert.match(problem(fence(item()) + fence(item())), /one fenced yaml block/);
  assert.match(problem(fence('- [unclosed')), /not valid YAML/);
});

test('the list must hold 1 to 20 Tasks', () => {
  assert.match(problem(fence('[]')), /1 to 20/);
  assert.match(problem(fence('title: alone')), /list/);
  assert.match(problem(fence(Array.from({ length: 21 }, () => item()).join(''))), /1 to 20/);
  assert.equal(parseProposal(fence(Array.from({ length: 20 }, () => item()).join('')), []).ok, true);
});

test('a missing or wrong field names the Task and the field', () => {
  assert.match(problem(fence('- type: implement\n  body: x')), /Task 1 has no title/);
  assert.match(problem(fence(`${item()}- title: ${'x'.repeat(257)}\n  type: research\n  body: y`)), /Task 2 has a title longer than 256/);
  assert.match(problem(fence('- title: a\n  body: x')), /Task 1 has no Task type/);
  assert.match(problem(fence('- title: a\n  type: epic\n  body: x')), /Task 1 has a Task type that is not one of planning, research, implement, review/);
  assert.match(problem(fence('- title: a\n  type: research')), /Task 1 has no body/);
  assert.match(problem(fence('- title: a\n  type: research\n  body: "  "')), /Task 1 has no body/);
  assert.match(problem(fence(item('  depends_on: a'))), /Task 1 has a depends_on that is not a list/);
  assert.match(problem(fence(item('  id: 5'))), /Task 1 has an id that is not text/);
  assert.match(problem(fence('- just text')), /Task 1 is not a mapping/);
});

test('ids are unique', () => {
  assert.match(problem(fence(item('  id: a\n') + item('  id: a\n'))), /id "a" is used by more than one Task/);
});

test('a dependency must be an id in the list or an open Task', () => {
  assert.match(problem(fence(item('  depends_on: [nope]'))), /Task 1 depends on "nope", which is not in the list/);
  assert.match(problem(fence(item('  depends_on: ["#9"]')), [6]), /Task 1 depends on "#9", which is not an open Task of this Project/);
  assert.equal(parseProposal(fence(item('  depends_on: ["#9"]')), [9]).ok, true);
});

test('a cycle among the Tasks is refused, a self-dependency included', () => {
  assert.match(problem(fence(item('  id: a\n  depends_on: [b]\n') + item('  id: b\n  depends_on: [a]\n'))), /cycle/);
  assert.match(problem(fence(item('  id: a\n  depends_on: [a]\n'))), /cycle/);
});
