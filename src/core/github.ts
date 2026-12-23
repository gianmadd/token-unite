// The one seam to GitHub: the interface and its REST implementation, cut to what the snapshot reads.

export interface Issue {
  number: number;
  title: string;
  html_url: string;
  pull_request?: unknown; // present when the "issue" is a pull request
}
export interface Repository { full_name: string; html_url: string; description: string | null }

export interface GitHub {
  searchRepos(topic: string): Promise<Repository[]>;
  /** The file's text; null when it does not exist. */
  readFile(repo: string, path: string): Promise<string | null>;
  /** Open issues with the label, pull requests included (GitHub lists them as issues). */
  listLabelled(repo: string, label: string): Promise<Issue[]>;
}

// shortcut: lists read only the first 100 items; paginate once a Project outgrows it.
export function restGitHub(token: string): GitHub {
  async function call(path: string, accept = 'application/vnd.github+json'): Promise<Response> {
    const res = await fetch(`https://api.github.com/${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' },
    });
    if (!res.ok && res.status !== 404) throw new Error(`GitHub ${res.status} on GET ${path}`);
    return res;
  }

  return {
    async searchRepos(topic) {
      const res = await call(`search/repositories?q=topic:${encodeURIComponent(topic)}&per_page=100`);
      return ((await res.json()) as { items: Repository[] }).items;
    },
    async readFile(repo, path) {
      const res = await call(`repos/${repo}/contents/${path}`, 'application/vnd.github.raw');
      return res.status === 404 ? null : res.text();
    },
    async listLabelled(repo, label) {
      const res = await call(`repos/${repo}/issues?state=open&labels=${encodeURIComponent(label)}&per_page=100`);
      return res.status === 404 ? [] : res.json();
    },
  };
}
