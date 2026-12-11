// Parse and validate the payload of /propose: one fenced yaml block, valid as a whole or not at all.
import { parse } from 'yaml';
import { TASK_TYPES, type TaskType } from '../core/model.ts';

export interface ProposedTask { id: string | null; title: string; type: TaskType; body: string; dependsOn: string[] }
export type Proposal = { ok: true; tasks: ProposedTask[] } | { ok: false; problem: string };

const MAX_TASKS = 20;
const fail = (problem: string): Proposal => ({ ok: false, problem });
const text = (v: unknown): v is string => typeof v === 'string';

export function parseProposal(payload: string, openTasks: number[]): Proposal {
  const blocks = [...payload.matchAll(/^```ya?ml[ \t]*\n([\s\S]*?)^```[ \t]*$/gim)];
  if (blocks.length !== 1) return fail('The comment must hold exactly one fenced yaml block with the list of Tasks.');
  let list: unknown;
  try {
    list = parse(blocks[0][1]);
  } catch {
    return fail('The yaml block is not valid YAML.');
  }
  if (!Array.isArray(list)) return fail('The yaml block must be a list of Tasks.');
  if (list.length < 1 || list.length > MAX_TASKS) return fail(`A proposal holds 1 to ${MAX_TASKS} Tasks; this one has ${list.length}.`);

  const tasks: ProposedTask[] = [];
  for (const [i, raw] of list.entries()) {
    const at = `Task ${i + 1}`;
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return fail(`${at} is not a mapping of title, type, body and depends_on.`);
    const { id, title, type, body, depends_on } = raw as Record<string, unknown>;
    if (id !== undefined && !text(id)) return fail(`${at} has an id that is not text.`);
    if (!text(title) || !title.trim()) return fail(`${at} has no title.`);
    if (title.length > 256) return fail(`${at} has a title longer than 256 characters.`);
    if (type === undefined) return fail(`${at} has no Task type.`);
    if (!TASK_TYPES.includes(type as TaskType)) return fail(`${at} has a Task type that is not one of ${TASK_TYPES.join(', ')}.`);
    if (!text(body) || !body.trim()) return fail(`${at} has no body.`);
    if (depends_on !== undefined && (!Array.isArray(depends_on) || !depends_on.every(text))) return fail(`${at} has a depends_on that is not a list of ids.`);
    tasks.push({ id: id ?? null, title, type: type as TaskType, body, dependsOn: depends_on ?? [] });
  }

  const ids = tasks.flatMap((t) => (t.id === null ? [] : [t.id]));
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup !== undefined) return fail(`The id "${dup}" is used by more than one Task.`);
  for (const [i, t] of tasks.entries())
    for (const d of t.dependsOn) {
      const n = /^#(\d+)$/.exec(d);
      if (n ? !openTasks.includes(Number(n[1])) : !ids.includes(d))
        return fail(`Task ${i + 1} depends on "${d}", which is not ${n ? 'an open Task of this Project' : 'in the list'}.`);
    }

  // A cycle exists when repeatedly removing Tasks with no unresolved dependency cannot remove them all.
  const left = new Map(tasks.map((t, i) => [t.id ?? `#${i}`, t.dependsOn.filter((d) => ids.includes(d))]));
  for (let removed = true; removed && left.size; ) {
    removed = false;
    for (const [id, deps] of left) if (deps.every((d) => !left.has(d))) removed = left.delete(id) || removed;
  }
  if (left.size) return fail('The Tasks depend on each other in a cycle.');
  return { ok: true, tasks };
}
