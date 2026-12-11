// Domain model (see GLOSSARY.md) and how it is read from GitHub issues.
import type { Issue, Label } from './github.ts';
import { claimOf, priorWorkOf, type TaskRecord } from './records.ts';

export const TASK_TYPES = ['planning', 'research', 'implement', 'review'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_STATUSES = ['proposed', 'ready', 'claimed', 'submitted', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface Task {
  number: number;
  title: string;
  url: string;
  type: TaskType;
  status: TaskStatus;
  claim: Claim | null; // non-null only when claimed
  blockedBy: number[]; // open Tasks this one waits for
  priorWork: string | null; // link, only when ready
}

export interface Claim {
  by: string;
  expiresAt: string;
}

export interface Goal {
  number: number;
  title: string;
  url: string;
  open: boolean;
  tasks: Task[];
}

export interface Project {
  repo: string;
  url: string;
  pitch: string;
  stars: number;
  maintainer: string;
  rules: string | null;
  maxOpenPrs: number | null;
  goals: Goal[];
}

export interface Snapshot {
  version: 2;
  generatedAt: string;
  projects: Project[];
}

export const GOAL_LABEL = 'goal';
export const CLAIM_HOURS = 48;
export const MAINTENANCE_GOAL = 'Maintenance';

/** The labels of the contract, with the glossary's definitions shortened. */
export const LABELS: Label[] = [
  { name: GOAL_LABEL, color: '5319e7', description: 'An outcome the Maintainer wants, broken down into Tasks' },
  { name: 'type:planning', color: '0e8a16', description: 'Task type: the Submission is new Tasks' },
  { name: 'type:research', color: '1d76db', description: 'Task type: the Submission is a document' },
  { name: 'type:implement', color: 'fbca04', description: 'Task type: the Submission is a pull request' },
  { name: 'type:review', color: 'd93f0b', description: 'Task type: the Submission is findings on a pull request' },
  { name: 'status:proposed', color: 'c5def5', description: 'Suggested, not yet approved by the Maintainer' },
  { name: 'status:ready', color: '0e8a16', description: 'Approved by the Maintainer, open to Claims' },
  { name: 'status:claimed', color: 'fbca04', description: 'A Contributor holds the Claim' },
  { name: 'status:submitted', color: '1d76db', description: 'Submission delivered, waiting for the Maintainer' },
];

/** Reads a Task from an issue; null when the issue is not a valid Task. */
export function taskFrom(issue: Issue, records: TaskRecord[], blockedBy: number[]): Task | null {
  const names = issue.labels.map((l) => l.name);
  const type = labelValue(names, 'type:', TASK_TYPES);
  // A pull request, no single Task type, or closed without being done: not on the board.
  if (issue.pull_request || !type || issue.state_reason === 'not_planned') return null;
  // A missing or ambiguous status reads as proposed, so it is never open to Claims by mistake.
  const status = issue.state === 'closed' ? 'done' : (labelValue(names, 'status:', TASK_STATUSES) ?? 'proposed');
  return {
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    type,
    status,
    claim: status === 'claimed' ? claimOf(records) : null,
    blockedBy,
    priorWork: status === 'ready' ? priorWorkOf(records) : null,
  };
}

/** Claimable: ready and not Blocked. */
export const isClaimable = (task: Task): boolean => task.status === 'ready' && task.blockedBy.length === 0;

export function goalFrom(issue: Issue, tasks: Task[]): Goal {
  return {
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    open: issue.state === 'open',
    tasks,
  };
}

/** The value of the one label with this prefix, if exactly one valid one exists. */
function labelValue<T extends string>(names: string[], prefix: string, allowed: readonly T[]): T | null {
  const values = names
    .filter((n) => n.startsWith(prefix))
    .map((n) => n.slice(prefix.length))
    .filter((v): v is T => (allowed as readonly string[]).includes(v));
  return values.length === 1 ? values[0] : null;
}
