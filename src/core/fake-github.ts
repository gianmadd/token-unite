// In-memory GitHub, used only by tests.
import { ACTION_LOGIN, type Comment, type GitHub, type Issue, type Label, type PullRequest, type Repository } from './github.ts';

export interface FakeGitHub extends GitHub {
  addRepo(repo: Repository, files?: Record<string, string>): void;
  addIssue(repo: string, issue: Partial<Issue> & { number: number }, parent?: number): Issue;
  addCommentAs(repo: string, number: number, login: string, body: string, at: string): void;
  addPullRequest(repo: string, pullRequest: PullRequest): void;
  block(repo: string, number: number, blocker: number): void;
  grantWrite(repo: string, login: string): void;
  labels(repo: string): Label[];
  /** Makes createIssue throw once `count` more issues have been created. */
  failCreateIssueAfter(count: number): void;
}

interface Store {
  repo: Repository;
  files: Record<string, string>;
  issues: Map<number, Issue>;
  parents: Map<number, number>;
  comments: Map<number, Comment[]>;
  blockers: Map<number, Set<number>>;
  pullRequests: Map<number, PullRequest>;
  writers: Set<string>;
  labels: Map<string, Label>;
}

export function fakeGitHub(): FakeGitHub {
  const stores = new Map<string, Store>();
  let nextId = 1000;
  let creationsLeft = Infinity;
  const store = (repo: string) => {
    const s = stores.get(repo);
    if (!s) throw new Error(`fake: unknown repo ${repo}`);
    return s;
  };
  const need = (repo: string, n: number) => {
    const i = store(repo).issues.get(n);
    if (!i) throw new Error(`fake: no issue ${repo}#${n}`);
    return i;
  };
  const addIssue: FakeGitHub['addIssue'] = (repo, partial, parent) => {
    const s = store(repo);
    const issue: Issue = {
      id: nextId++,
      title: `Issue ${partial.number}`,
      body: '',
      html_url: `https://github.com/${repo}/issues/${partial.number}`,
      state: 'open',
      labels: [],
      user: { login: s.repo.owner },
      ...partial,
    };
    s.issues.set(issue.number, issue);
    if (parent !== undefined) s.parents.set(issue.number, parent);
    return issue;
  };

  return {
    addRepo: (repo, files = {}) => {
      stores.set(repo.full_name, {
        repo, files, issues: new Map(), parents: new Map(), comments: new Map(),
        blockers: new Map(), pullRequests: new Map(), writers: new Set(), labels: new Map(),
      });
    },
    addIssue,
    addCommentAs: (repo, n, login, body, at) => {
      const s = store(repo);
      s.comments.set(n, [...(s.comments.get(n) ?? []), { body, user: { login }, created_at: at }]);
    },
    addPullRequest: (repo, pr) => void store(repo).pullRequests.set(pr.number, pr),
    block: (repo, n, blocker) => {
      const s = store(repo);
      s.blockers.set(n, (s.blockers.get(n) ?? new Set()).add(blocker));
    },
    grantWrite: (repo, login) => void store(repo).writers.add(login),
    labels: (repo) => [...store(repo).labels.values()],
    failCreateIssueAfter: (count) => void (creationsLeft = count),

    searchRepos: async () => [...stores.values()].map((s) => s.repo),
    readFile: async (repo, path) => store(repo).files[path] ?? null,
    // Like the REST list, goals may include pull requests; readers filter them.
    listGoals: async (repo) => [...store(repo).issues.values()].filter((i) => i.labels.some((l) => l.name === 'goal')),
    listTasks: async (repo, goal) => {
      const s = store(repo);
      return [...s.issues.values()].filter((i) => s.parents.get(i.number) === goal);
    },
    getIssue: async (repo, n) => store(repo).issues.get(n) ?? null,
    getParent: async (repo, n) => {
      const p = store(repo).parents.get(n);
      return p === undefined ? null : need(repo, p);
    },
    listComments: async (repo, n) => store(repo).comments.get(n) ?? [],
    listOpenBlockers: async (repo, n) =>
      [...(store(repo).blockers.get(n) ?? [])].filter((b) => need(repo, b).state === 'open'),
    canWrite: async (repo, login) => store(repo).writers.has(login),
    getPullRequest: async (repo, n) => store(repo).pullRequests.get(n) ?? null,
    addLabel: async (repo, n, label) => {
      const i = need(repo, n);
      if (!i.labels.some((l) => l.name === label)) i.labels.push({ name: label });
    },
    removeLabel: async (repo, n, label) => {
      const i = need(repo, n);
      i.labels = i.labels.filter((l) => l.name !== label);
    },
    // Like GitHub, an existing label is left as it is.
    ensureLabel: async (repo, label) => void (store(repo).labels.has(label.name) || store(repo).labels.set(label.name, label)),
    comment: async (repo, n, body) => {
      const s = store(repo);
      s.comments.set(n, [...(s.comments.get(n) ?? []), { body, user: { login: ACTION_LOGIN }, created_at: new Date().toISOString() }]);
    },
    createIssue: async (repo, { title, body, labels }) => {
      if (creationsLeft-- <= 0) throw new Error('fake: createIssue failed on demand');
      const s = store(repo);
      const number = Math.max(0, ...s.issues.keys(), ...s.pullRequests.keys()) + 1;
      return addIssue(repo, { number, title, body, labels: labels.map((name) => ({ name })), user: { login: ACTION_LOGIN } });
    },
    addSubIssue: async (repo, parent, child) => void store(repo).parents.set(child.number, parent),
    addBlocker: async (repo, n, blocker) => {
      const s = store(repo);
      s.blockers.set(n, (s.blockers.get(n) ?? new Set()).add(blocker.number));
    },
    closeIssue: async (repo, n, reason) => {
      const i = need(repo, n);
      i.state = 'closed';
      i.state_reason = reason;
    },
  };
}
