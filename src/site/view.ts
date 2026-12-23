// Pure logic of the site: addresses and ordering. No React here.
import type { Project } from '../core/model.ts';

export type Route = { view: 'list' } | { view: 'project'; repo: string };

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

export const orderProjects = (projects: Project[]): Project[] =>
  [...projects].sort((a, b) => b.tasks.length - a.tasks.length || a.repo.localeCompare(b.repo));
