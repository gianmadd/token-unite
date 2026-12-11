// Builds public/snapshot.json from GitHub: every repo with the token-unite topic and a manifest is a Project.
// Usage: node scripts/snapshot.ts   (token from GITHUB_TOKEN, else `gh auth token`)
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';
import { GOAL_LABEL, goalFrom, type Issue, type Project, type Snapshot } from '../src/core/model.ts';

const TOPIC = 'token-unite';
const MANIFEST = '.token-unite.yml';
const OUT = new URL('../public/snapshot.json', import.meta.url);

const token = process.env.GITHUB_TOKEN || execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();

async function gh<T>(path: string, accept = 'application/vnd.github+json'): Promise<T> {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} on ${path}`);
  return accept.endsWith('raw') ? ((await res.text()) as T) : res.json();
}

interface Repo { full_name: string; html_url: string; description: string | null; stargazers_count: number }

// shortcut: reads only the first 100 of each list (repos, Goals, Tasks); paginate once a Project outgrows it.
async function project(repo: Repo): Promise<Project> {
  const manifest = parse(await gh<string>(`repos/${repo.full_name}/contents/${MANIFEST}`, 'application/vnd.github.raw'));
  const goals = await gh<Issue[]>(`repos/${repo.full_name}/issues?labels=${GOAL_LABEL}&state=all&per_page=100`);
  return {
    repo: repo.full_name,
    url: repo.html_url,
    pitch: typeof manifest?.pitch === 'string' ? manifest.pitch : (repo.description ?? ''),
    stars: repo.stargazers_count,
    goals: await Promise.all(
      goals.map(async (g) => goalFrom(g, await gh<Issue[]>(`repos/${repo.full_name}/issues/${g.number}/sub_issues?per_page=100`))),
    ),
  };
}

export async function writeSnapshot(): Promise<void> {
  const { items } = await gh<{ items: Repo[] }>(`search/repositories?q=topic:${TOPIC}&per_page=100`);
  const projects: Project[] = [];
  for (const result of await Promise.allSettled(items.map(project))) {
    // A repo without a manifest, or one GitHub fails on, is left out rather than failing the whole snapshot.
    if (result.status === 'fulfilled') projects.push(result.value);
    else console.warn(`snapshot: skipped a repo: ${result.reason.message}`);
  }
  const snapshot: Snapshot = { generatedAt: new Date().toISOString(), projects };
  mkdirSync(new URL('.', OUT), { recursive: true });
  const tmp = new URL('snapshot.json.tmp', OUT);
  writeFileSync(tmp, JSON.stringify(snapshot, null, 2));
  renameSync(tmp, OUT); // atomic, so the site never reads a half-written file
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await writeSnapshot();
  console.log(`snapshot: written to ${OUT.pathname}`);
}
