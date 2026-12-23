import { parseManifest, MANIFEST_PATH } from './manifest.ts';
import type { GitHub } from './github.ts';
import type { Project, Snapshot } from './model.ts';

const TOPIC = 'token-unite';

export async function buildSnapshot(github: GitHub, now: Date): Promise<Snapshot> {
  const projects: Project[] = [];
  const repos = await github.searchRepos(TOPIC);
  for (const result of await Promise.allSettled(
    repos.map(async (r): Promise<Project> => {
      const [text, issues] = await Promise.all([github.readFile(r.full_name, MANIFEST_PATH), github.listLabelled(r.full_name, TOPIC)]);
      const manifest = parseManifest(text);
      return {
        repo: r.full_name,
        url: r.html_url,
        pitch: manifest.pitch ?? r.description ?? '',
        rules: manifest.rules,
        tasks: issues.filter((i) => !i.pull_request).map((i) => ({ number: i.number, title: i.title, url: i.html_url })),
      };
    }),
  )) {
    // A repo GitHub fails on is left out rather than failing the whole snapshot.
    if (result.status === 'fulfilled') projects.push(result.value);
    else console.warn(`snapshot: skipped a repo: ${result.reason.message}`);
  }
  return { version: 3, generatedAt: now.toISOString(), projects };
}
