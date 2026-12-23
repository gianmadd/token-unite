// In-memory GitHub, used only by tests.
import type { GitHub, Issue, Repository } from './github.ts';

export interface FakeGitHub extends GitHub {
  addRepo(repo: Repository, files?: Record<string, string>): void;
  /** `labels` and `state` are what GitHub filters on; only the Issue fields are returned. */
  addIssue(repo: string, issue: Partial<Issue> & { number: number; labels?: string[]; state?: 'open' | 'closed' }): void;
}

interface Stored extends Issue { labels: string[]; state: 'open' | 'closed' }
interface Store { repo: Repository; files: Record<string, string>; issues: Stored[] }

export function fakeGitHub(): FakeGitHub {
  const stores = new Map<string, Store>();
  const store = (repo: string) => {
    const s = stores.get(repo);
    if (!s) throw new Error(`fake: unknown repo ${repo}`);
    return s;
  };
  return {
    addRepo: (repo, files = {}) => void stores.set(repo.full_name, { repo, files, issues: [] }),
    addIssue: (repo, { labels = [], state = 'open', ...issue }) =>
      void store(repo).issues.push({
        title: `Issue ${issue.number}`,
        html_url: `https://github.com/${repo}/issues/${issue.number}`,
        ...issue,
        labels,
        state,
      }),
    searchRepos: async () => [...stores.values()].map((s) => s.repo),
    readFile: async (repo, path) => store(repo).files[path] ?? null,
    listLabelled: async (repo, label) =>
      store(repo).issues.filter((i) => i.state === 'open' && i.labels.includes(label)).map(({ labels, state, ...i }) => i),
  };
}
