// The one seam to GitHub: the interface and its REST implementation.

export interface Issue {
  id: number;
  number: number;
  title: string;
  body: string;
  html_url: string;
  state: 'open' | 'closed';
  state_reason?: string | null;
  labels: { name: string }[];
  user: { login: string };
  assignees?: { login: string }[]; // read only until Claims come from records
  pull_request?: unknown; // present when the "issue" is a pull request
}
export interface Comment { body: string; user: { login: string }; created_at: string }
export interface PullRequest { number: number; author: string; open: boolean; closes: number[]; url: string }
export interface Repository { full_name: string; html_url: string; description: string | null; stargazers_count: number; owner: string }
export interface Label { name: string; color: string; description: string }
export interface NewIssue { title: string; body: string; labels: string[] }

export interface GitHub {
  searchRepos(topic: string): Promise<Repository[]>;
  readFile(repo: string, path: string): Promise<string | null>;
  listGoals(repo: string): Promise<Issue[]>;
  listTasks(repo: string, goal: number): Promise<Issue[]>;
  getIssue(repo: string, number: number): Promise<Issue | null>;
  getParent(repo: string, number: number): Promise<Issue | null>;
  listComments(repo: string, number: number): Promise<Comment[]>;
  listOpenBlockers(repo: string, number: number): Promise<number[]>;
  canWrite(repo: string, login: string): Promise<boolean>;
  getPullRequest(repo: string, number: number): Promise<PullRequest | null>;
  addLabel(repo: string, number: number, label: string): Promise<void>;
  removeLabel(repo: string, number: number, label: string): Promise<void>;
  ensureLabel(repo: string, label: Label): Promise<void>;
  comment(repo: string, number: number, body: string): Promise<void>;
  createIssue(repo: string, issue: NewIssue): Promise<Issue>;
  addSubIssue(repo: string, parent: number, child: Issue): Promise<void>;
  addBlocker(repo: string, number: number, blocker: Issue): Promise<void>;
  closeIssue(repo: string, number: number, reason: 'completed' | 'not_planned'): Promise<void>;
}

export const ACTION_LOGIN = 'github-actions[bot]';

const CLOSING = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi;

// shortcut: lists read only the first 100 items; paginate once a Project outgrows it.
export function restGitHub(token: string): GitHub {
  async function call(method: string, path: string, body?: unknown, accept = 'application/vnd.github+json'): Promise<Response> {
    const res = await fetch(`https://api.github.com/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok && res.status !== 404 && res.status !== 422) throw new Error(`GitHub ${res.status} on ${method} ${path}`);
    return res;
  }
  /** JSON of a read; null on 404. */
  async function get<T>(path: string): Promise<T | null> {
    const res = await call('GET', path);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub ${res.status} on GET ${path}`);
    return res.json();
  }
  async function list<T>(path: string): Promise<T[]> {
    return (await get<T[]>(`${path}${path.includes('?') ? '&' : '?'}per_page=100`)) ?? [];
  }
  /** A write that must succeed. */
  async function write(method: string, path: string, body?: unknown): Promise<Response> {
    const res = await call(method, path, body);
    if (!res.ok) throw new Error(`GitHub ${res.status} on ${method} ${path}`);
    return res;
  }

  return {
    async searchRepos(topic) {
      const r = await get<{ items: (Omit<Repository, 'owner'> & { owner: { login: string } })[] }>(
        `search/repositories?q=topic:${encodeURIComponent(topic)}&per_page=100`,
      );
      return (r?.items ?? []).map((x) => ({ ...x, owner: x.owner.login }));
    },
    async readFile(repo, path) {
      const res = await call('GET', `repos/${repo}/contents/${path}`, undefined, 'application/vnd.github.raw');
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`GitHub ${res.status} on ${path}`);
      return res.text();
    },
    listGoals: (repo) => list(`repos/${repo}/issues?labels=goal&state=all`),
    listTasks: (repo, goal) => list(`repos/${repo}/issues/${goal}/sub_issues`),
    getIssue: (repo, n) => get(`repos/${repo}/issues/${n}`),
    getParent: (repo, n) => get(`repos/${repo}/issues/${n}/parent`),
    listComments: (repo, n) => list(`repos/${repo}/issues/${n}/comments`),
    async listOpenBlockers(repo, n) {
      const blockers = await list<Issue>(`repos/${repo}/issues/${n}/dependencies/blocked_by`);
      return blockers.filter((b) => b.state === 'open').map((b) => b.number);
    },
    async canWrite(repo, login) {
      const r = await get<{ permission: string }>(`repos/${repo}/collaborators/${login}/permission`);
      return r !== null && ['admin', 'maintain', 'write'].includes(r.permission);
    },
    async getPullRequest(repo, n) {
      const pr = await get<{ number: number; user: { login: string }; state: string; body: string | null; html_url: string }>(
        `repos/${repo}/pulls/${n}`,
      );
      if (!pr) return null;
      // shortcut: reads closing keywords from the description; GraphQL closingIssuesReferences is exact.
      const closes = [...(pr.body ?? '').matchAll(CLOSING)].map((m) => Number(m[1]));
      return { number: pr.number, author: pr.user.login, open: pr.state === 'open', closes, url: pr.html_url };
    },
    async addLabel(repo, n, label) {
      await write('POST', `repos/${repo}/issues/${n}/labels`, { labels: [label] });
    },
    async removeLabel(repo, n, label) {
      const res = await call('DELETE', `repos/${repo}/issues/${n}/labels/${encodeURIComponent(label)}`);
      if (!res.ok && res.status !== 404) throw new Error(`GitHub ${res.status} removing label`);
    },
    async ensureLabel(repo, label) {
      const res = await call('POST', `repos/${repo}/labels`, label); // 422: already exists
      if (!res.ok && res.status !== 422) throw new Error(`GitHub ${res.status} creating label`);
    },
    async comment(repo, n, body) {
      await write('POST', `repos/${repo}/issues/${n}/comments`, { body });
    },
    async createIssue(repo, issue) {
      return (await write('POST', `repos/${repo}/issues`, issue)).json();
    },
    async addSubIssue(repo, parent, child) {
      await write('POST', `repos/${repo}/issues/${parent}/sub_issues`, { sub_issue_id: child.id });
    },
    async addBlocker(repo, n, blocker) {
      await write('POST', `repos/${repo}/issues/${n}/dependencies/blocked_by`, { issue_id: blocker.id });
    },
    async closeIssue(repo, n, reason) {
      await write('PATCH', `repos/${repo}/issues/${n}`, { state: 'closed', state_reason: reason });
    },
  };
}
