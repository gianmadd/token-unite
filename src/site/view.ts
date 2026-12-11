// Pure logic of the site: addresses, filters, counts, ordering. No React here.
import { isClaimable, type Claim, type Goal, type Project, type Task, type TaskStatus, type TaskType } from '../core/model.ts';

export type Route = { view: 'list' } | { view: 'project'; repo: string };
export interface Filters { type: TaskType | 'all'; status: TaskStatus | 'all' }

// The address lives in the URL hash so it works on static hosting with no server setup.
export const projectHref = (repo: string): string => `#/p/${repo.split('/').map(encodeURIComponent).join('/')}`;

export function parseRoute(hash: string): Route {
  const m = /^#\/p\/([^/]+)\/([^/]+)$/.exec(hash);
  if (!m) return { view: 'list' };
  try {
    return { view: 'project', repo: `${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}` };
  } catch {
    return { view: 'list' }; // malformed escape
  }
}

export const filterTasks = (tasks: Task[], f: Filters): Task[] =>
  tasks.filter((t) => (f.type === 'all' || t.type === f.type) && (f.status === 'all' || t.status === f.status));

export const claimableCount = (p: Project): number =>
  p.goals.reduce((n, g) => n + g.tasks.filter(isClaimable).length, 0);

export const orderProjects = (projects: Project[]): Project[] =>
  [...projects].sort((a, b) => claimableCount(b) - claimableCount(a) || a.repo.localeCompare(b.repo));

export const orderGoals = (goals: Goal[]): Goal[] => [...goals.filter((g) => g.open), ...goals.filter((g) => !g.open)];

export function expiresIn(claim: Claim, now: Date): string {
  const ms = Date.parse(claim.expiresAt) - now.getTime();
  if (ms <= 0) return 'expired';
  const h = Math.floor(ms / 3_600_000);
  return h < 1 ? 'expires in less than 1 h' : `expires in ${h} h`;
}
