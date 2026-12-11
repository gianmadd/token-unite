// Comment commands: parse, check, carry out, reply once.
import type { GitHub, Issue } from '../core/github.ts';
import { MANIFEST_PATH, parseManifest, type Manifest } from '../core/manifest.ts';
import { CLAIM_HOURS } from '../core/model.ts';
import { parseProposal } from './proposal.ts';
import { readGoals, readTask, setStatus, type TaskContext } from '../core/project.ts';
import { submissionOf, writeRecord, type RefusalReason, type TaskRecord } from '../core/records.ts';

export type CommandName = keyof typeof HANDLERS;
export interface Command { name: CommandName; argument: string; payload: string }
export interface CommentEvent { repo: string; issue: number; onPullRequest: boolean; author: string; body: string; commentUrl: string }
export interface CommandContext extends TaskContext {
  github: GitHub; repo: string; now: Date; author: string; commentUrl: string; command: Command; manifest: Manifest; isMaintainer: boolean;
}
export interface Outcome { text: string; record: TaskRecord }
export type Handler = (ctx: CommandContext) => Promise<Outcome>; // applies its own effects

/** The command on the first line of a comment, if it is one this Action carries out. */
export function parseCommand(body: string): Command | null {
  const [first, ...rest] = body.split('\n');
  const m = /^\/([a-z]+)(?: +(\S.*?))?\s*$/i.exec(first);
  const name = m?.[1].toLowerCase();
  if (!m || !name || !Object.hasOwn(HANDLERS, name)) return null;
  return { name: name as CommandName, argument: m[2] ?? '', payload: rest.join('\n') };
}

export async function handleComment(github: GitHub, event: CommentEvent, now: Date): Promise<void> {
  const command = event.onPullRequest ? null : parseCommand(event.body);
  if (!command) return;
  const manifest = parseManifest(await github.readFile(event.repo, MANIFEST_PATH));
  const task = manifest && (await readTask(github, event.repo, event.issue));
  if (!manifest || !task) return;
  const ctx: CommandContext = {
    ...task, github, repo: event.repo, now, author: event.author, commentUrl: event.commentUrl, command, manifest,
    isMaintainer: await github.canWrite(event.repo, event.author),
  };
  // done is final: the Task is closed, so no command changes it.
  const { text, record } = task.task.status === 'done'
    ? refuse(ctx, 'done', `Not carried out. This Task is done, and a done Task does not change.`)
    : await HANDLERS[command.name](ctx);
  await github.comment(event.repo, event.issue, writeRecord(text, record));
}

const record = (ctx: CommandContext, event: TaskRecord['event'], extra: Partial<TaskRecord> = {}): TaskRecord =>
  ({ v: 1, event, by: ctx.author, at: ctx.now.toISOString(), ...extra });

const refuse = (ctx: CommandContext, reason: RefusalReason, text: string): Outcome =>
  ({ text, record: record(ctx, 'refused', { command: ctx.command.name, reason }) });

const when = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(iso)) + ' UTC';

const claim: Handler = async (ctx) => {
  const { status, claim, blockedBy, priorWork } = ctx.task;
  if (status === 'claimed')
    return refuse(ctx, 'already_claimed', claim
      ? `Not claimed. @${claim.by} holds the Claim until ${when(claim.expiresAt)}.`
      : 'Not claimed. Another Contributor holds the Claim.');
  if (status !== 'ready') return refuse(ctx, 'not_ready', `Not claimed. This Task is ${status}, and only a ready Task can be claimed.`);
  if (blockedBy.length)
    return refuse(ctx, 'blocked', `Not claimed. This Task is Blocked: it waits for ${blockedBy.map((n) => `#${n}`).join(', ')}, which is still open. Try again when it is done.`);
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'claimed');
  const expiresAt = new Date(ctx.now.getTime() + CLAIM_HOURS * 3600_000).toISOString();
  const lines = [`Claimed by @${ctx.author} until ${when(expiresAt)} (${CLAIM_HOURS} hours).`];
  if (ctx.manifest.rules) lines.push(`Rules: ${ctx.manifest.rules}`);
  if (priorWork) lines.push(`Prior work: ${priorWork}`);
  lines.push('Give it back with /release.');
  return { text: lines.join('\n'), record: record(ctx, 'claimed', { expiresAt }) };
};

const release: Handler = async (ctx) => {
  const holder = ctx.task.status === 'claimed' ? ctx.task.claim?.by : undefined;
  if (holder?.toLowerCase() !== ctx.author.toLowerCase())
    return refuse(ctx, 'not_holder', holder
      ? `Not released. Only @${holder}, who holds the Claim, can release it.`
      : 'Not released. Nobody holds a Claim on this Task.');
  const link = ctx.command.argument;
  if (link && !/^https?:\/\/\S+$/.test(link)) return refuse(ctx, 'bad_link', 'Not released. The link after /release must be a URL. Send /release again with a URL, or with none.');
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'ready');
  return {
    text: `Released by @${ctx.author}. This Task is ready again.${link ? ` Prior work: ${link}` : ''}`,
    record: record(ctx, 'released', link ? { priorWork: link } : {}),
  };
};

const submit: Handler = async (ctx) => {
  const { status, claim, type } = ctx.task;
  if (status !== 'claimed' || claim?.by.toLowerCase() !== ctx.author.toLowerCase())
    return refuse(ctx, 'not_holder', 'Not submitted. Only the Contributor who holds the Claim can submit.');
  if (type === 'planning') return refuse(ctx, 'wrong_type', 'Not submitted. A planning Task is delivered with /propose, not /submit.');
  // Pull requests are submitted for implement and review Tasks by a later ticket.
  if (type !== 'research') return refuse(ctx, 'wrong_type', `Not submitted. /submit does not carry out ${type} Tasks yet.`);
  if (!ctx.command.payload.trim())
    return refuse(ctx, 'missing_reason', 'Not submitted. Write the document in the comment, under the /submit line, and send /submit again.');
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'submitted');
  return {
    text: `Submitted by @${ctx.author}. This Task now waits for the Maintainer's /accept or /reject.`,
    record: record(ctx, 'submitted', { link: ctx.commentUrl }),
  };
};

const propose: Handler = async (ctx) => {
  const { status, claim, type } = ctx.task;
  if (status !== 'claimed' || claim?.by.toLowerCase() !== ctx.author.toLowerCase())
    return refuse(ctx, 'not_holder', 'Not proposed. Only the Contributor who holds the Claim can propose.');
  if (type !== 'planning') return refuse(ctx, 'wrong_type', `Not proposed. /propose delivers a planning Task; this one is ${type}.`);
  const open = (await readGoals(ctx.github, ctx.repo)).flatMap((g) => g.tasks).filter((t) => t.status !== 'done').map((t) => t.number);
  const proposal = parseProposal(ctx.command.payload, open);
  if (!proposal.ok) return refuse(ctx, 'invalid_proposal', `Nothing was created. ${proposal.problem} Fix it and send /propose again.`);

  const created: { issue: Issue; waitsFor: number[] }[] = [];
  const line = (c: (typeof created)[number], i: number) =>
    `#${c.issue.number} ${c.issue.title} · ${proposal.tasks[i].type}${c.waitsFor.length ? ` · waits for ${[...c.waitsFor].sort((a, b) => a - b).map((n) => `#${n}`).join(', ')}` : ''}`;
  try {
    for (const t of proposal.tasks) {
      const issue = await ctx.github.createIssue(ctx.repo, { title: t.title, body: t.body, labels: [`type:${t.type}`, 'status:proposed'] });
      await ctx.github.addSubIssue(ctx.repo, ctx.goal.number, issue);
      created.push({ issue, waitsFor: [] });
    }
    // Dependencies come last: a Task can depend on one listed after it.
    for (const [i, t] of proposal.tasks.entries())
      for (const d of t.dependsOn) {
        const blocker = d.startsWith('#')
          ? await ctx.github.getIssue(ctx.repo, Number(d.slice(1)))
          : created[proposal.tasks.findIndex((x) => x.id === d)].issue;
        if (!blocker) throw new Error(`no issue ${d}`);
        await ctx.github.addBlocker(ctx.repo, created[i].issue.number, blocker);
        created[i].waitsFor.push(blocker.number);
      }
  } catch {
    const text = [
      `GitHub failed after ${created.length} of ${proposal.tasks.length} Tasks were created. Created, and still proposed${created.length ? ':' : ' (none).'}`,
      ...created.map(line), 'Their dependencies may be incomplete. Ask the Maintainer to check them. This Task stays claimed.',
    ];
    return { text: text.join('\n'), record: record(ctx, 'proposed', { tasks: created.map((c) => c.issue.number) }) };
  }
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'submitted');
  return {
    text: [`${created.length} Task${created.length === 1 ? '' : 's'} proposed in Goal #${ctx.goal.number}:`, ...created.map(line),
      "They wait for the Maintainer's /ready. This Task is now submitted."].join('\n'),
    record: record(ctx, 'proposed', { tasks: created.map((c) => c.issue.number), link: ctx.commentUrl }),
  };
};

/** Refuses unless the author is the Maintainer and the Task has the status `from`. */
const refuseMaintainer = (ctx: CommandContext, verb: string, from: string): Outcome | null =>
  !ctx.isMaintainer
    ? refuse(ctx, 'not_maintainer', `Not ${verb}. Only the Maintainer can ${ctx.command.name} ${ctx.command.name === 'ready' ? 'a Task' : 'a Submission'}.`)
    : ctx.task.status !== from
      ? refuse(ctx, 'not_ready', `Not ${verb}. This Task is ${ctx.task.status}, and only a ${from} Task can be ${verb}.`)
      : null;

const ready: Handler = async (ctx) => {
  const refused = refuseMaintainer(ctx, 'approved', 'proposed');
  if (refused) return refused;
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'ready');
  return { text: `Approved by @${ctx.author}. This Task is ready, open to Claims.`, record: record(ctx, 'readied') };
};

const accept: Handler = async (ctx) => {
  const refused = refuseMaintainer(ctx, 'accepted', 'submitted');
  if (refused) return refused;
  await ctx.github.removeLabel(ctx.repo, ctx.issue.number, 'status:submitted');
  await ctx.github.closeIssue(ctx.repo, ctx.issue.number, 'completed');
  return { text: `Accepted by @${ctx.author}. This Task is done.`, record: record(ctx, 'accepted') };
};

const reject: Handler = async (ctx) => {
  const refused = refuseMaintainer(ctx, 'rejected', 'submitted');
  if (refused) return refused;
  const reason = ctx.command.argument;
  if (!reason) return refuse(ctx, 'missing_reason', 'Not rejected. Give the reason after /reject, for the next Contributor.');
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'ready');
  const priorWork = submissionOf(ctx.records);
  return {
    text: `Rejected by @${ctx.author}: "${reason}"\nThis Task is ready again.${priorWork ? ` Prior work: ${priorWork}` : ''}`,
    record: record(ctx, 'rejected', { reason, ...(priorWork ? { priorWork } : {}) }),
  };
};

// Any other command name is ignored without a reply.
export const HANDLERS = { claim, release, submit, propose, ready, accept, reject };
