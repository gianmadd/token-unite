// Comment commands: parse, check, carry out, reply once.
import type { GitHub, Issue } from '../core/github.ts';
import { MANIFEST_PATH, parseManifest, type Manifest } from '../core/manifest.ts';
import { CLAIM_HOURS, type TaskType } from '../core/model.ts';
import { parseProposal } from './proposal.ts';
import { inFlight, readGoals, readTask, setStatus, type TaskContext } from '../core/project.ts';
import { neutralise, readReviewLink, submissionOf, writeRecord, writeReviewLink, type RefusalReason, type TaskRecord } from '../core/records.ts';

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
  try {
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
  } catch (e) {
    console.error(e);
    // The reply is best effort: GitHub may be what failed.
    await github.comment(event.repo, event.issue,
      `The command failed: GitHub returned an error. It may be partly done: check this Task's labels and the Tasks around it, then send the command again.`).catch(console.error);
    throw e; // the workflow run fails, so its log shows it
  }
}

const sameLogin = (a: string | undefined, b: string): boolean => a?.toLowerCase() === b.toLowerCase();

const record = (ctx: CommandContext, event: TaskRecord['event'], extra: Partial<TaskRecord> = {}): TaskRecord =>
  ({ v: 1, event, by: ctx.author, at: ctx.now.toISOString(), ...extra });

const refuse = (ctx: CommandContext, reason: RefusalReason, text: string): Outcome =>
  ({ text, record: record(ctx, 'refused', { command: ctx.command.name, reason }) });

const when = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(iso)) + ' UTC';

const DELIVERY: Record<TaskType, string> = {
  planning: 'Deliver with /propose and the list of Tasks.',
  research: 'Deliver with /submit and the document under it.',
  implement: 'Deliver with /submit <link to your pull request>.',
  review: 'Deliver with /submit <link to your review>.',
};

const claim: Handler = async (ctx) => {
  const { status, claim, blockedBy, priorWork, type } = ctx.task;
  if (status === 'claimed')
    return refuse(ctx, 'already_claimed', claim
      ? `Not claimed. @${claim.by} holds the Claim until ${when(claim.expiresAt)}.`
      : 'Not claimed. Another Contributor holds the Claim.');
  if (status !== 'ready') return refuse(ctx, 'not_ready', `Not claimed. This Task is ${status}, and only a ready Task can be claimed.`);
  if (blockedBy.length)
    return refuse(ctx, 'blocked', `Not claimed. This Task is Blocked: it waits for ${blockedBy.map((n) => `#${n}`).join(', ')}, which is still open. Try again when it is done.`);
  const cap = ctx.manifest.maxOpenPrs;
  if (type === 'implement' && cap !== null && inFlight(await readGoals(ctx.github, ctx.repo)) >= cap)
    return refuse(ctx, 'cap_reached', `Not claimed. This Project allows ${cap} implement Tasks claimed or submitted at once, and that many are. Try again when one is done.`);
  const reviewed = type === 'review' ? readReviewLink(ctx.issue.body) : null;
  const pr = reviewed && (await ctx.github.getPullRequest(ctx.repo, reviewed.pullRequest));
  if (pr && sameLogin(pr.author, ctx.author))
    return refuse(ctx, 'own_pull_request', `Not claimed. You wrote pull request #${pr.number}, and its review is for someone else.`);
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'claimed');
  const expiresAt = new Date(ctx.now.getTime() + CLAIM_HOURS * 3600_000).toISOString();
  const lines = [`Claimed by @${ctx.author} until ${when(expiresAt)} (${CLAIM_HOURS} hours).`];
  if (ctx.manifest.rules) lines.push(`Rules: ${ctx.manifest.rules}`);
  if (priorWork) lines.push(`Prior work: ${priorWork}`);
  lines.push(`${DELIVERY[type]} Give it back with /release.`);
  return { text: lines.join('\n'), record: record(ctx, 'claimed', { expiresAt }) };
};

const release: Handler = async (ctx) => {
  const holder = ctx.task.status === 'claimed' ? ctx.task.claim?.by : undefined;
  if (!sameLogin(holder, ctx.author))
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
  if (status !== 'claimed' || !sameLogin(claim?.by, ctx.author))
    return refuse(ctx, 'not_holder', 'Not submitted. Only the Contributor who holds the Claim can submit.');
  if (type === 'planning') return refuse(ctx, 'wrong_type', 'Not submitted. A planning Task is delivered with /propose, not /submit.');
  if (type === 'implement') return submitImplement(ctx);
  if (type === 'review') return submitReview(ctx);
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
  if (status !== 'claimed' || !sameLogin(claim?.by, ctx.author))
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
      const issue = await ctx.github.createIssue(ctx.repo, { title: t.title, body: neutralise(t.body), labels: [`type:${t.type}`, 'status:proposed'] });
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
  } catch (e) {
    console.error(e);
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

/** `#n` or a link to (or into) pull request n of this repository; null for anything else. */
const pullRequestLink = (ctx: CommandContext, link: string): { number: number } | null => {
  const m = /^#(\d+)$/.exec(link) ?? new RegExp(`^https://github\\.com/${ctx.repo}/pull/(\\d+)(?=$|[/?#])\\S*$`, 'i').exec(link);
  return m && { number: Number(m[1]) };
};

const submitImplement: Handler = async (ctx) => {
  const link = pullRequestLink(ctx, ctx.command.argument);
  if (!link) return refuse(ctx, 'bad_link', `Not submitted. ${ctx.command.argument ? 'The link must be a pull request in' : 'Send /submit with the link to your pull request in'} ${ctx.repo}, like #12.`);
  const pr = await ctx.github.getPullRequest(ctx.repo, link.number);
  if (!pr) return refuse(ctx, 'bad_link', `Not submitted. #${link.number} is not a pull request in ${ctx.repo}.`);
  if (!pr.open) return refuse(ctx, 'bad_link', `Not submitted. Pull request #${pr.number} is closed. Open one and send /submit again.`);
  if (!sameLogin(pr.author, ctx.author))
    return refuse(ctx, 'not_holder', `Not submitted. Pull request #${pr.number} was not written by you, and only its author can submit it.`);
  if (!pr.closes.includes(ctx.issue.number))
    return refuse(ctx, 'not_closing', `Not submitted. Pull request #${pr.number} does not close this Task when merged. Add "Closes #${ctx.issue.number}" to its description and send /submit again.`);
  const review = await ctx.github.createIssue(ctx.repo, {
    title: `Review pull request #${pr.number}: ${ctx.issue.title}`,
    body: writeReviewLink(`Review pull request #${pr.number}, which delivers #${ctx.issue.number}.`, { pullRequest: pr.number, task: ctx.issue.number }),
    labels: ['type:review', 'status:ready'],
  });
  await ctx.github.addSubIssue(ctx.repo, ctx.goal.number, review);
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'submitted'); // last: a failure before it leaves the Task claimed, so a retry works
  return {
    text: `Submitted by @${ctx.author}. Review Task #${review.number} was created for pull request #${pr.number}. This Task is done when the pull request is merged.`,
    record: record(ctx, 'submitted', { link: pr.url, reviewTask: review.number }),
  };
};

const submitReview: Handler = async (ctx) => {
  const link = ctx.command.argument;
  if (!/^https?:\/\/\S+$/.test(link)) return refuse(ctx, 'bad_link', 'Not submitted. Send /submit with the link to your review.');
  const reviewed = readReviewLink(ctx.issue.body);
  if (reviewed && pullRequestLink(ctx, link)?.number !== reviewed.pullRequest)
    return refuse(ctx, 'bad_link', `Not submitted. The link must point inside pull request #${reviewed.pullRequest}, which this Task reviews.`);
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'submitted');
  return {
    text: `Submitted by @${ctx.author}. This Task now waits for the Maintainer's /accept or /reject.`,
    record: record(ctx, 'submitted', { link }),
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
  if (ctx.task.type === 'implement')
    return refuse(ctx, 'wrong_type', 'Not accepted. An implement Task is done when its pull request is merged, so /accept does not apply.');
  // Close first: a failed close must not leave the Task without a status.
  await ctx.github.closeIssue(ctx.repo, ctx.issue.number, 'completed');
  await ctx.github.removeLabel(ctx.repo, ctx.issue.number, 'status:submitted');
  return { text: `Accepted by @${ctx.author}. This Task is done.`, record: record(ctx, 'accepted') };
};

const reject: Handler = async (ctx) => {
  const refused = refuseMaintainer(ctx, 'rejected', 'submitted');
  if (refused) return refused;
  const reason = ctx.command.argument;
  if (!reason) return refuse(ctx, 'missing_reason', 'Not rejected. Give the reason after /reject, for the next Contributor.');
  await setStatus(ctx.github, ctx.repo, ctx.issue, 'ready');
  const priorWork = submissionOf(ctx.records);
  if (ctx.task.type === 'implement') {
    // Its review Task, if nobody has submitted a review yet, no longer has anything to review.
    for (const t of await ctx.github.listTasks(ctx.repo, ctx.goal.number)) {
      const names = t.labels.map((l) => l.name);
      if (t.state === 'open' && names.includes('type:review') && !names.includes('status:submitted') && readReviewLink(t.body)?.task === ctx.issue.number)
        await ctx.github.closeIssue(ctx.repo, t.number, 'not_planned');
    }
  }
  return {
    text: `Rejected by @${ctx.author}: "${reason}"\nThis Task is ready again.${priorWork ? ` Prior work: ${priorWork}` : ''}`,
    record: record(ctx, 'rejected', { reason, ...(priorWork ? { priorWork } : {}) }),
  };
};

// Any other command name is ignored without a reply.
export const HANDLERS = { claim, release, submit, propose, ready, accept, reject };
