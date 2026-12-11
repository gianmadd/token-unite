// Reads a Project's Goals and Tasks through the GitHub interface, and sets a Task's status.
import { GOAL_LABEL, goalFrom, taskFrom, type Goal, type Task, type TaskStatus } from './model.ts';
import type { GitHub, Issue } from './github.ts';
import { readRecords, type TaskRecord } from './records.ts';

export interface TaskContext { issue: Issue; task: Task; goal: Issue; records: TaskRecord[] }

/** A Task with its details; only a Task with one of the `detailed` statuses has its comments and blockers read. */
async function readIssue(github: GitHub, repo: string, issue: Issue, detailed: TaskStatus[]): Promise<{ task: Task; records: TaskRecord[] } | null> {
  const bare = taskFrom(issue, [], []);
  if (!bare || !detailed.includes(bare.status)) return bare && { task: bare, records: [] };
  const [comments, blockedBy] = await Promise.all([github.listComments(repo, issue.number), github.listOpenBlockers(repo, issue.number)]);
  const records = readRecords(comments);
  return { task: taskFrom(issue, records, blockedBy)!, records };
}

export async function readGoals(github: GitHub, repo: string): Promise<Goal[]> {
  // The board needs the comments of ready and claimed Tasks only. A pull request is never a Goal, whatever its labels say (a pull request is never a Task either).
  const goals = (await github.listGoals(repo)).filter((i) => !i.pull_request);
  return Promise.all(
    goals.map(async (g) => {
      const read = await Promise.all((await github.listTasks(repo, g.number)).map((i) => readIssue(github, repo, i, ['ready', 'claimed'])));
      return goalFrom(g, read.flatMap((r) => (r ? [r.task] : [])));
    }),
  );
}

/** null: the issue does not exist, or is not a Task of a Goal. */
export async function readTask(github: GitHub, repo: string, number: number): Promise<TaskContext | null> {
  const issue = await github.getIssue(repo, number);
  const goal = issue && !issue.pull_request ? await github.getParent(repo, number) : null;
  if (!issue || !goal || goal.pull_request || !goal.labels.some((l) => l.name === GOAL_LABEL)) return null;
  const read = await readIssue(github, repo, issue, ['ready', 'claimed', 'submitted']);
  return read && { issue, goal, ...read };
}

/** Leaves exactly one status label, whatever labels the issue had. */
export async function setStatus(github: GitHub, repo: string, issue: Issue, status: Exclude<TaskStatus, 'done'>): Promise<void> {
  const wanted = `status:${status}`;
  const names = issue.labels.map((l) => l.name);
  for (const name of names.filter((n) => n.startsWith('status:') && n !== wanted)) await github.removeLabel(repo, issue.number, name);
  if (!names.includes(wanted)) await github.addLabel(repo, issue.number, wanted);
}

/** Implement Tasks that are claimed or submitted. */
export const inFlight = (goals: Goal[]): number =>
  goals.flatMap((g) => g.tasks).filter((t) => t.type === 'implement' && (t.status === 'claimed' || t.status === 'submitted')).length;
