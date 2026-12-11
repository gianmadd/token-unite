// Domain model (see GLOSSARY.md) and how it is read from GitHub issues.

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
  claimedBy: string | null;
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
  goals: Goal[];
}

export interface Snapshot {
  generatedAt: string;
  projects: Project[];
}

/** The fields of a GitHub issue we read. */
export interface Issue {
  number: number;
  title: string;
  html_url: string;
  state: 'open' | 'closed';
  state_reason?: string | null;
  labels: { name: string }[];
  assignees?: { login: string }[];
}

export const GOAL_LABEL = 'goal';

/** Reads a Task from an issue; null when the issue is not a valid Task. */
export function taskFrom(issue: Issue): Task | null {
  const names = issue.labels.map((l) => l.name);
  const type = labelValue(names, 'type:', TASK_TYPES);
  // No single Task type, or closed without being done: not on the board.
  if (!type || issue.state_reason === 'not_planned') return null;
  // A missing or ambiguous status reads as proposed, so it is never open to Claims by mistake.
  const status = issue.state === 'closed' ? 'done' : (labelValue(names, 'status:', TASK_STATUSES) ?? 'proposed');
  return {
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    type,
    status,
    claimedBy: status === 'claimed' ? (issue.assignees?.[0]?.login ?? null) : null,
  };
}

export function goalFrom(issue: Issue, subIssues: Issue[]): Goal {
  return {
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    open: issue.state === 'open',
    tasks: subIssues.map(taskFrom).filter((t): t is Task => t !== null),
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
