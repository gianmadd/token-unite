import { parseManifest, MANIFEST_PATH } from './manifest.ts';
import type { GitHub } from './github.ts';
import type { Project, Snapshot } from './model.ts';
import { readGoals } from './project.ts';

const TOPIC = 'token-unite';

export async function buildSnapshot(github: GitHub, now: Date): Promise<Snapshot> {
  const projects: Project[] = [];
  const repos = await github.searchRepos(TOPIC);
  for (const result of await Promise.allSettled(
    repos.map(async (r): Promise<Project | null> => {
      const manifest = parseManifest(await github.readFile(r.full_name, MANIFEST_PATH));
      if (!manifest) return null;
      return {
        repo: r.full_name,
        url: r.html_url,
        pitch: manifest.pitch ?? r.description ?? '',
        stars: r.stargazers_count,
        maintainer: r.owner,
        rules: manifest.rules,
        maxOpenPrs: manifest.maxOpenPrs,
        goals: await readGoals(github, r.full_name),
      };
    }),
  )) {
    // A repo GitHub fails on is left out rather than failing the whole snapshot.
    if (result.status === 'fulfilled') {
      if (result.value) projects.push(result.value);
    } else console.warn(`snapshot: skipped a repo: ${result.reason.message}`);
  }
  return { version: 2, generatedAt: now.toISOString(), projects };
}
